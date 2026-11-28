/* History Map Studio — trình chỉnh sửa trực quan cho story.json.
   Mọi thay đổi ghi thẳng vào object `story`; MapEngine vẽ lại. Lưu = tải story.json về máy (và tự lưu nháp trong trình duyệt). */
(function(){
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LISTS=['places','arrows','battles','armies','terrain'];
const r3=v=>Math.round(v*1000)/1000;

let story=null, storyPath='', base='', eng=null, idx=0;
let sel=null;            // {key} — ref của đối tượng đang chọn (vd "armies:2", "terr:russia1700")
let mode='select';       // select | add-* | draw-* | pick-country
let tab='scene';
let terrSel=null;        // id lãnh thổ đang sửa (tab Lãnh thổ)
let shapeSel=null;       // {tid, list:'add'|'remove', i}
let drawing=null;        // {kind, pts:[[lon,lat]...]}
let undo=[], redo=[];
let playTimer=null;

/* ---------------- tải / lưu ---------------- */
function blankStory(){return {title:'Câu chuyện mới',holdSeconds:7,
  factions:{a:{name:'Phe A',color:'#2f6bc8',flag:{type:'stripes-h',colors:['#ffffff','#2f6bc8']}},b:{name:'Phe B',color:'#d6423a',flag:{type:'stripes-h',colors:['#ffffff','#d6423a']}}},
  territories:{},people:{},shapes:{},lakes:[],
  scenes:[{id:'canh-1',year:'',bbox:[-20,25,60,65],territories:[],narration:''}]};}
function normalize(s){
  ['factions','territories','people','shapes'].forEach(k=>{if(!s[k]||typeof s[k]!=='object')s[k]={};});
  if(!Array.isArray(s.scenes)||!s.scenes.length)s.scenes=blankStory().scenes;
  s.scenes.forEach((sc,i)=>{if(!sc.id)sc.id='canh-'+(i+1);});
  return s;
}
function draftKey(){return 'hms:draft:'+(storyPath||'local');}
function saveDraft(){try{localStorage.setItem(draftKey(),JSON.stringify({t:Date.now(),story}));}catch(e){}}
function loadStory(s,path,b,opt){
  story=normalize(s); storyPath=path||''; base=b||''; idx=0; sel=null; terrSel=null; shapeSel=null; drawing=null; undo=[]; redo=[];
  if(!(opt&&opt.skipDraft)){
    try{const d=JSON.parse(localStorage.getItem(draftKey())||'null');
      if(d&&d.story&&JSON.stringify(d.story)!==JSON.stringify(story)&&confirm('Có bản nháp chưa lưu của câu chuyện này ('+new Date(d.t).toLocaleString()+'). Khôi phục?'))story=normalize(d.story);}catch(e){}
  }
  eng.setStory(story,base); showScene(0); renderAll();
  document.title=(story.title||'Câu chuyện')+' — History Map Studio';
}
async function loadFromRepo(path){
  try{const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw new Error(r.status);
    loadStory(await r.json(),path,path.replace(/[^/]*$/,''));}
  catch(e){toast('Không tải được '+path+' ('+e.message+')');}
}
function download(name,text){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);}

/* ---------------- lịch sử (hoàn tác) ---------------- */
function snapshot(){undo.push(JSON.stringify(story));if(undo.length>150)undo.shift();redo=[];updateUndo();}
function changed(opt){saveDraft();eng.refresh(opt);drawEdit();if(!(opt&&opt.keepInspector))renderInspector();renderScenes();}
function restore(json){story=JSON.parse(json);eng.setStory(story);idx=Math.min(idx,story.scenes.length-1);sel=null;shapeSel=null;eng.refresh({territories:true});drawEdit();renderAll();saveDraft();}
function doUndo(){if(!undo.length)return;redo.push(JSON.stringify(story));restore(undo.pop());updateUndo();}
function doRedo(){if(!redo.length)return;undo.push(JSON.stringify(story));restore(redo.pop());updateUndo();}
function updateUndo(){$('#btnUndo').disabled=!undo.length;$('#btnRedo').disabled=!redo.length;}

/* ---------------- tiện ích dữ liệu ---------------- */
const scene=()=>story.scenes[idx];
const resolved=()=>eng.scene();
const facIds=()=>Object.keys(story.factions);
const shapeArr=r=>typeof r==='string'?story.shapes[r]:r;
const geomParts=g=>g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
const shapePoints=a=>!a?0:Array.isArray(a)?a.length:geomParts(a).reduce((s,p)=>s+p.reduce((t,r)=>t+r.length,0),0);
function uniqueId(prefix,exists){let i=1,id=prefix;while(exists(id)){i++;id=prefix+'-'+i;}return id;}
function ownerOf(obj){ // tìm cảnh + danh sách đang chứa object (kể cả đối tượng kế thừa)
  for(const sc of story.scenes){for(const k of [...LISTS,'people']){const a=sc[k];if(Array.isArray(a)){const i=a.indexOf(obj);if(i>=0)return {sc,k,i};}}}
  return null;
}
function selInfo(){if(!sel)return null;const r=eng.refs().get(sel.key);if(!r)return null;const [kind]=sel.key.split(':');return {...r,kind:r.kind==='terrLabel'?'terrLabel':kind};}

/* ---------------- sân khấu ---------------- */
let scale=1;
function fit(){
  const vp=$('#viewport'),w=vp.clientWidth,h=vp.clientHeight;scale=Math.min(w/1920,h/1080);
  const st=$('#stage');st.style.transform=`translate(${(w-1920*scale)/2}px,${(h-1080*scale)/2}px) scale(${scale})`;
}
function toStage(e){const r=$('#stage').getBoundingClientRect();return [(e.clientX-r.left)/scale,(e.clientY-r.top)/scale];}
function showScene(i){idx=Math.max(0,Math.min(story.scenes.length-1,i));sel=null;shapeSel=shapeSel&&tab==='terr'?shapeSel:null;drawing=null;eng.show(idx,false);drawEdit();renderScenes();renderInspector();}

/* ---------------- lớp chỉnh sửa (tay cầm, khung chọn, xem trước) ---------------- */
function drawEdit(){
  const L=eng.editLayer; L.selectAll('*').remove();
  const P=ll=>eng.visible(ll)?eng.project(ll):null;
  drawReference(L);
  if(tab==='terr'&&clioPreview)L.append('path').attr('d',eng.geoPath(clioPreview.g)).attr('fill','#ffffff22').attr('stroke','#fff').attr('stroke-width',3).attr('stroke-dasharray','10 6').style('pointer-events','none');
  // viền lãnh thổ đang sửa
  if(tab==='terr'&&terrSel&&story.territories[terrSel]){
    const parts=eng.territoryParts(terrSel);
    L.append('path').attr('class','terrOutline').attr('d',parts.fill.map(g=>eng.geoPath(g)||'').join(''));
    if(parts.rem.length)L.append('path').attr('class','terrOutline rem').attr('d',parts.rem.map(g=>eng.geoPath(g)||'').join(''));
  }
  // tay cầm cho đường/đa giác
  const ring=editableRing();
  if(ring){
    const closed=ring.closed, pts=ring.pts;
    if(closed&&pts.length>2)L.append('path').attr('class','drawPrev').attr('d',eng.geoPath(eng.smallPoly(ring.dupLast?pts.slice(0,-1):pts)));
    const n=ring.dupLast?pts.length-1:pts.length, segs=closed?n:n-1;
    for(let i=0;i<segs;i++){const a=P(pts[i]),b=P(pts[(i+1)%n]);if(!a||!b)continue;
      L.append('circle').attr('class','h mid').attr('r',7).attr('cx',(a[0]+b[0])/2).attr('cy',(a[1]+b[1])/2).attr('data-h','mid:'+i);}
    pts.slice(0,n).forEach((p,i)=>{const q=P(p);if(q)L.append('circle').attr('class','h').attr('r',n>400?6:10).attr('cx',q[0]).attr('cy',q[1]).attr('data-h','v:'+i);});
  }
  // khung chọn
  if(sel){const el=eng.container.querySelector(`[data-ref="${CSS.escape(sel.key)}"]`);
    if(el&&el.style.display!=='none'){const r=el.getBoundingClientRect(),s=$('#stage').getBoundingClientRect();
      if(r.width||r.height)L.append('rect').attr('class','selbox').attr('x',(r.left-s.left)/scale-8).attr('y',(r.top-s.top)/scale-8).attr('width',r.width/scale+16).attr('height',r.height/scale+16).attr('rx',8);}}
  // xem trước khi đang vẽ
  if(drawing&&drawing.pts.length){
    const q=drawing.pts.map(P).filter(Boolean);const area=['add-forest','add-marsh','add-zone','draw-add','draw-remove'].includes(drawing.kind);
    L.append('path').attr('class','drawPrev').attr('d','M'+q.join('L')+(area?'Z':'')).style('fill',area?null:'none');
    q.forEach(p=>L.append('circle').attr('class','h').attr('r',7).attr('cx',p[0]).attr('cy',p[1]).style('pointer-events','none'));
  }
}
// điểm có thể sửa của đối tượng đang chọn: mũi tên/sông/đồn luỹ (đường) hoặc rừng/vùng/ranh giới (đa giác)
function editableRing(){
  if(tab==='terr'&&shapeSel){const t=story.territories[shapeSel.tid];const r=t&&t[shapeSel.list]&&shapeArr(t[shapeSel.list][shapeSel.i]);if(!r)return null;
    if(Array.isArray(r))return {pts:r,closed:true,shape:true};
    // hình GeoJSON (Cliopatria): sửa vòng ngoài của một phần; vòng GeoJSON có điểm cuối trùng điểm đầu
    const parts=geomParts(r);const ring=parts[shapeSel.part??0]&&parts[shapeSel.part??0][0];return ring?{pts:ring,closed:true,shape:true,dupLast:true}:null;}
  const s=selInfo(); if(!s)return null;
  if(s.kind==='arrows')return {pts:s.obj.path,closed:false};
  if(s.kind==='terrain'){const t=s.obj;if(t.area)return {pts:t.area,closed:true};if(t.paths)return null;return {pts:t.path||t.points,closed:false,dots:t.type==='redoubts'};}
  return null;
}

/* ---------------- chuột ---------------- */
let drag=null;
function onDown(e){
  if(e.button!==0||playTimer)return;
  const p=toStage(e), ll=eng.invert(p);
  const h=e.target.closest&&e.target.closest('[data-h]');
  // tay cầm điểm
  if(h){const ring=editableRing();if(!ring)return;const [t,i]=h.dataset.h.split(':');
    snapshot();
    if(t==='mid'){ring.pts.splice(+i+1,0,ll.slice());drag={type:'vertex',i:+i+1,ring};}
    else if(e.shiftKey||e.altKey){const min=(ring.closed?3:2)+(ring.dupLast?1:0);if(ring.pts.length>min){ring.pts.splice(+i,1);if(ring.dupLast)ring.pts[ring.pts.length-1]=ring.pts[0].slice();afterGeomEdit(ring,true);}return;}
    else drag={type:'vertex',i:+i,ring};
    capture(e);return;}
  if(mode==='pick-country'){pickCountry(ll);return;}
  if(mode==='hide-lake'){toggleLake(ll);return;}
  if(mode.startsWith('add-')||mode.startsWith('draw-')){addAt(ll,e);return;}
  const el=e.target.closest&&e.target.closest('[data-ref]');
  if(el){sel={key:el.getAttribute('data-ref')};
    const s=selInfo();
    if(s&&s.kind==='terrLabel'&&tab!=='terr'){/* giữ tab */}
    if(tab!=='scene'&&tab!=='terr')tab='scene';
    renderInspector();drawEdit();
    snapshot();
    if(s&&(s.kind==='arrows'||s.kind==='terrain')){const rg=editableRing();drag=rg?{type:'whole',last:ll,pts:rg.pts,moved:false}:null;if(!drag){undo.pop();updateUndo();}}
    else if(s){const key=s.kind==='terrLabel'?'labelAt':'at';const q=eng.project(s.obj[key]);drag={type:'point',arr:s.obj[key],off:[p[0]-q[0],p[1]-q[1]],moved:false,terr:s.kind==='terrLabel'};}
    capture(e);return;}
  // nền: bỏ chọn + kéo để di chuyển khung nhìn
  if(sel){sel=null;renderInspector();drawEdit();}
  drag={type:'pan',start:p,cam:{...eng.camera()}};capture(e);
}
function capture(e){$('#stage').setPointerCapture(e.pointerId);}
function onMove(e){
  const p=toStage(e),ll=eng.invert(p);
  if(ll){const k=eng.kmPerPx();$('#stPos').innerHTML=`<b>${ll[0].toFixed(3)}, ${ll[1].toFixed(3)}</b> (lon, lat)`+(k?` · 1 px ≈ ${k<1?Math.round(k*1000)+' m':k.toFixed(1)+' km'}`+(k<eng.PRECISE_KM_PER_PX?' · <span style="color:#e0a33a">phóng gần hơn độ chính xác bản đồ nền (~1–2 km) — dùng 🌊 OSM cho sông/hồ</span>':''):'');
    if(mode==='pick-country'||!drag){const c=eng.countryAt(ll),rf=refAt(ll);
      $('#stCountry').innerHTML=(c?'Nước hiện đại: <b>'+esc(c)+'</b>':'')+(rf?' &nbsp;·&nbsp; Tham khảo '+esc(refYear)+': <b>'+esc(rf)+'</b>':'');}}
  if(!drag)return;
  if(drag.type==='pan'){const c=drag.cam,k=180/Math.PI/c.scale;
    if(c.type==='world')eng.setCamera({...c,lon:c.lon-(p[0]-drag.start[0])*k,ty:c.ty+(p[1]-drag.start[1])});
    else eng.setCamera({...c,lon:c.lon-(p[0]-drag.start[0])*k/Math.max(.2,Math.cos(c.lat*Math.PI/180)),lat:Math.max(-85,Math.min(85,c.lat+(p[1]-drag.start[1])*k))});
    drawEdit();return;}
  if(!ll)return;
  if(drag.type==='point'){const q=eng.invert([p[0]-drag.off[0],p[1]-drag.off[1]]);if(!q)return;drag.arr[0]=r3(q[0]);drag.arr[1]=r3(q[1]);drag.moved=true;eng.reposition();drawEdit();}
  else if(drag.type==='vertex'){const q=[r3(ll[0]),r3(ll[1])];drag.ring.pts[drag.i]=q;if(drag.ring.dupLast&&drag.i===0)drag.ring.pts[drag.ring.pts.length-1]=q.slice();afterGeomEdit(drag.ring,false);}
  else if(drag.type==='whole'){const dl=ll[0]-drag.last[0],dt=ll[1]-drag.last[1];drag.last=ll;drag.pts.forEach(q=>{q[0]=r3(q[0]+dl);q[1]=r3(q[1]+dt);});drag.moved=true;eng.reposition();drawEdit();}
}
function afterGeomEdit(ring,final){
  if(ring.shape){eng.invalidate();if(final)changed({territories:true,keepInspector:true});else drawEdit();}
  else {eng.reposition();drawEdit();if(final){saveDraft();}}
}
function onUp(){
  if(!drag)return;const d=drag;drag=null;
  if(d.type==='pan'){return;}
  if(d.type==='vertex'){afterGeomEdit(d.ring,true);saveDraft();renderInspector();return;}
  if(!d.moved){undo.pop();updateUndo();return;}
  saveDraft();renderInspector();drawEdit();
}
function onWheel(e){
  e.preventDefault();if(playTimer)return;
  const p=toStage(e),c=eng.camera(),k=Math.exp(-e.deltaY*0.0015);
  eng.setCamera({...c,scale:Math.max(150,Math.min(400000,c.scale*k)),tx:p[0]-(p[0]-c.tx)*k,ty:p[1]-(p[1]-c.ty)*k});drawEdit();
}
function onDbl(){if(drawing)finishDrawing();}

/* ---------------- thêm đối tượng ---------------- */
const ADD_LABEL={'add-place':'Địa danh','add-army':'Đạo quân','add-battle':'Trận đánh','add-person':'Nhân vật','add-arrow':'Mũi tên','add-river':'Sông',
  'add-redoubts':'Đồn luỹ','hide-lake':'Ẩn hồ hiện đại','add-forest':'Rừng','add-marsh':'Đầm lầy','add-zone':'Vùng','draw-add':'Vẽ vùng thêm','draw-remove':'Vẽ vùng bớt','pick-country':'Chọn nước'};
function own(list){const sc=scene();if(!Array.isArray(sc[list]))sc[list]=[];return sc[list];}
function selectNew(list,obj){eng.refresh();const r=[...eng.refs().entries()].find(([k,v])=>v.obj===obj);sel=r?{key:r[0]}:null;}
function addAt(ll,e){
  if(!ll)return; const pt=[r3(ll[0]),r3(ll[1])];
  const single={'add-place':()=>({list:'places',o:{name:'Địa danh',at:pt,type:'city',anchor:'right'}}),
    'add-army':()=>({list:'armies',o:{faction:facIds()[0]||'',at:pt,n:3,formation:'cluster',label:''}}),
    'add-battle':()=>({list:'battles',o:{at:pt}}),
    'add-person':()=>{const ids=Object.keys(story.people);if(!ids.length){toast('Chưa có nhân vật — thêm ở tab "Nhân vật" trước.');return null;}return {list:'people',o:{id:ids[0],at:pt,card:true}};}}[mode];
  if(single){const r=single();if(!r)return;snapshot();own(r.list).push(r.o);setMode('select');changed();selectNew(r.list,r.o);renderInspector();drawEdit();return;}
  if(!drawing)drawing={kind:mode,pts:[]};
  drawing.pts.push(pt);drawEdit();
  if(e.detail>=2)finishDrawing();
}
function finishDrawing(){
  const d=drawing;drawing=null;if(!d){return;}
  // nhấp đúp tạo 2 điểm trùng nhau — bỏ điểm thừa
  const pts=d.pts.filter((p,i,a)=>i===0||Math.abs(p[0]-a[i-1][0])+Math.abs(p[1]-a[i-1][1])>1e-6);
  const area=['add-forest','add-marsh','add-zone','draw-add','draw-remove'].includes(d.kind);
  if(pts.length<(area?3:2)){toast(area?'Cần ít nhất 3 điểm.':'Cần ít nhất 2 điểm.');drawEdit();return;}
  snapshot();
  if(d.kind==='draw-add'||d.kind==='draw-remove'){const t=story.territories[terrSel];const k=d.kind==='draw-add'?'add':'remove';(t[k]=t[k]||[]).push(pts);
    shapeSel={tid:terrSel,list:k,i:t[k].length-1};setMode('select');changed({territories:true});return;}
  let o;
  if(d.kind==='add-arrow')o={list:'arrows',v:{faction:facIds()[0]||'',path:pts}};
  else if(d.kind==='add-river')o={list:'terrain',v:{type:'river',path:pts,label:''}};
  else if(d.kind==='add-redoubts')o={list:'terrain',v:{type:'redoubts',faction:facIds()[0]||'',points:pts}};
  else o={list:'terrain',v:{type:d.kind.replace('add-',''),area:pts}};
  own(o.list).push(o.v);setMode('select');changed();selectNew(o.list,o.v);renderInspector();drawEdit();
}
function pickCountry(ll){
  if(!ll||!terrSel)return;const c=eng.countryAt(ll);if(!c)return;const t=story.territories[terrSel];
  snapshot();t.countries=t.countries||[];const i=t.countries.indexOf(c);if(i>=0)t.countries.splice(i,1);else t.countries.push(c);
  ensureTerrInScene(terrSel);changed({territories:true});toast((i>=0?'Bỏ ':'Thêm ')+c);
}
// ẩn/hiện một hồ của dữ liệu nền (hồ chứa hiện đại không tồn tại ở thời điểm câu chuyện)
function toggleLake(ll){
  const lk=eng.lakeAt(ll), hid=story.hiddenLakes||[];
  if(!lk){toast('Không có hồ nào ở điểm này.');return;}
  const i=hid.findIndex(p=>eng.lakeHas(lk,p));
  snapshot();
  if(i>=0){hid.splice(i,1);if(hid.length)story.hiddenLakes=hid;else delete story.hiddenLakes;changed();toast('Đã hiện lại hồ.');return;}
  story.hiddenLakes=[...hid,[r3(ll[0]),r3(ll[1])]];changed();toast('Đã ẩn hồ này trong cả câu chuyện. Nhấp lại chỗ đó để hiện lại.');
}
function ensureTerrInScene(tid){const sc=scene();sc.territories=sc.territories||[];if(!resolved().territories||!resolved().territories.includes(tid))sc.territories.push(tid);}
function deleteSelected(){
  const s=selInfo();if(!s)return;
  if(s.kind==='terrLabel'){toast('Nhãn lãnh thổ: xoá chữ ở ô "Tên trên bản đồ" để ẩn.');return;}
  const own=ownerOf(s.obj);if(!own)return;
  if(own.sc!==scene()&&!confirm('Đối tượng này thuộc cảnh "'+own.sc.id+'" (được kế thừa). Xoá ở cảnh gốc?'))return;
  snapshot();own.sc[own.k].splice(own.i,1);sel=null;changed();
}

/* ---------------- công cụ ---------------- */
const TOOLS=[['select','✋ Chọn / kéo'],null,['add-place','📍 Địa danh'],['add-army','⬤ Quân'],['add-battle','💥 Trận'],['add-person','◆ Nhân vật'],['add-arrow','➜ Mũi tên'],null,
  ['add-river','〰 Sông'],['add-forest','🌲 Rừng'],['add-marsh','≋ Đầm'],['add-zone','▭ Vùng'],['add-redoubts','◇ Đồn luỹ'],null,['cam-set','📷 Chốt khung nhìn'],['cam-reset','↺ Khung đã chốt'],null,['osm-rivers','🌊 Sông thật (OSM)'],['hide-lake','🚫 Ẩn hồ hiện đại']];
function renderTools(){
  $('#tools').innerHTML=TOOLS.map(t=>t?`<button data-mode="${t[0]}" class="${mode===t[0]?'on':''}">${t[1]}</button>`:'<span class="sep"></span>').join('')+
    `<select id="refYear" title="Lớp tham khảo ranh giới lịch sử (historical-basemaps, GPL-3.0) — chỉ hiển thị để đối chiếu, không lưu vào story" style="width:auto">${refOptions()}</select>`;
  $('#refYear').onchange=e=>setReference(e.target.value);
  $('#tools').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    const m=b.dataset.mode;
    if(m==='cam-set'){snapshot();scene().bbox=eng.viewBBox(resolved());changed();toast('Đã chốt khung nhìn cho cảnh '+scene().id);return;}
    if(m==='cam-reset'){eng.show(idx,false);drawEdit();return;}
    if(m==='osm-rivers'){importOsmRivers();return;}
    setMode(mode===m&&m!=='select'?'select':m);
  });
}
const HINT={select:'Kéo đối tượng để di chuyển · kéo nền để xoay bản đồ · lăn chuột để phóng to/thu nhỏ · Delete để xoá · Shift+nhấp vào điểm để xoá điểm',
  single:'Nhấp lên bản đồ để đặt.',line:'Nhấp từng điểm, nhấp đúp hoặc Enter để kết thúc, Esc để huỷ.',
  'pick-country':'Nhấp vào một nước hiện đại để thêm/bỏ khỏi lãnh thổ đang chọn. Nhấp lại nút để thoát.',
  'hide-lake':'Nhấp vào một hồ để ẩn nó (vd hồ chứa xây sau thời điểm câu chuyện). Nhấp lại chỗ đó để hiện lại.'};
function setMode(m){mode=m;drawing=null;renderTools();drawEdit();
  const h=m==='select'?HINT.select:HINT[m]?HINT[m]:['add-place','add-army','add-battle','add-person'].includes(m)?HINT.single:HINT.line;
  $('#stMode').innerHTML=`<b>${esc(ADD_LABEL[m]||'Chọn')}</b> — ${esc(h)}`;
  if(tab==='terr')renderInspector();
}

/* ---------------- lớp tham khảo ranh giới lịch sử ---------------- */
// Nguồn: github.com/aourednik/historical-basemaps (GPL-3.0). Tải trực tiếp khi xem, KHÔNG lưu vào story/repo.
const REF_BASE='https://raw.githubusercontent.com/aourednik/historical-basemaps/master/';
let refIndex=null, refYear='', refFeatures=null;
function refOptions(){
  const ys=refIndex?refIndex.map(x=>x.year):[];
  return `<option value="">Tham khảo ranh giới: tắt</option>`+(refIndex?'':`<option value="load">Tải danh sách năm…</option>`)+
    ys.map(y=>`<option value="${y}" ${String(y)===refYear?'selected':''}>Tham khảo năm ${y<0?(-y)+' TCN':y}</option>`).join('');
}
async function setReference(v){
  if(v==='load'){try{refIndex=(await (await fetch(REF_BASE+'index.json')).json()).years;}catch(e){toast('Không tải được danh sách năm tham khảo.');refIndex=null;}renderTools();return;}
  refYear=v;refFeatures=null;drawEdit();if(!v){renderTools();return;}
  const it=refIndex.find(x=>String(x.year)===v);toast('Đang tải ranh giới tham khảo năm '+v+'…');
  try{const g=await (await fetch(REF_BASE+'geojson/'+it.filename)).json();
    refFeatures=g.features.filter(f=>f.geometry).map(f=>({name:f.properties.NAME||'',sub:f.properties.SUBJECTO||'',prec:f.properties.BORDERPRECISION,g:eng.fixWinding(f.geometry)}));
    toast('Lớp tham khảo '+v+': '+refFeatures.length+' vùng. Rê chuột để xem tên. Nguồn historical-basemaps (GPL-3.0) — chỉ để đối chiếu.');}
  catch(e){toast('Không tải được lớp tham khảo: '+e.message);}
  drawEdit();
}
function drawReference(L){
  if(!refFeatures)return;
  L.append('path').attr('d',refFeatures.map(f=>eng.geoPath(f.g)||'').join('')).attr('fill','none').attr('stroke','#5ee0ff').attr('stroke-width',2).attr('stroke-dasharray','6 5').attr('opacity',.85).style('pointer-events','none');
}
function refAt(ll){if(!refFeatures||!ll)return null;const f=refFeatures.find(f=>d3.geoContains(f.g,ll));return f?(f.name+(f.sub&&f.sub!==f.name?' ('+f.sub+')':'')+(f.prec?' · độ chính xác '+f.prec+'/3':'')):null;}

/* ---------------- nhập sông thật từ OpenStreetMap ---------------- */
function simplifyLine(pts,tol){ // Douglas–Peucker (độ)
  if(pts.length<3)return pts;const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;const st=[[0,pts.length-1]];
  while(st.length){const [a,b]=st.pop();let md=0,mi=-1;const [x1,y1]=pts[a],[x2,y2]=pts[b],dx=x2-x1,dy=y2-y1,L=dx*dx+dy*dy||1e-12;
    for(let i=a+1;i<b;i++){const t=Math.max(0,Math.min(1,((pts[i][0]-x1)*dx+(pts[i][1]-y1)*dy)/L));const ex=x1+t*dx-pts[i][0],ey=y1+t*dy-pts[i][1];const d=ex*ex+ey*ey;if(d>md){md=d;mi=i;}}
    if(mi>0&&md>tol*tol){keep[mi]=1;st.push([a,mi],[mi,b]);}}
  return pts.filter((p,i)=>keep[i]);
}
async function importOsmRivers(){
  const b=eng.viewBBox(resolved()),w=b[2]-b[0],h=b[3]-b[1];
  if(w*h>12){toast('Khung nhìn quá rộng — hãy phóng gần vùng trận đánh (dưới khoảng 3°×3°) rồi thử lại.');return;}
  const small=w*h<0.3, types=small?'river|canal|stream':'river|canal';
  if(!confirm(`Tải sông${small?', suối':''} và kênh từ OpenStreetMap trong khung nhìn hiện tại?\n\nDữ liệu © OpenStreetMap contributors (ODbL): khi đăng video cần ghi nguồn này.`))return;
  toast('Đang tải từ OpenStreetMap…');
  const q=`[out:json][timeout:60];way["waterway"~"^(${types})$"](${b[1]},${b[0]},${b[3]},${b[2]});out geom;`;
  let data;try{const r=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:'data='+encodeURIComponent(q),headers:{'Content-Type':'application/x-www-form-urlencoded'}});
    if(!r.ok)throw new Error('HTTP '+r.status);data=await r.json();}catch(e){toast('Không tải được dữ liệu OSM: '+e.message);return;}
  const groups=new Map(), tol=Math.max(w,h)/2500;
  for(const el of data.elements||[]){if(!el.geometry)continue;const tg=el.tags||{};const name=tg['name:vi']||tg['name:en']||tg.name||'';const kind=tg.waterway;
    const key=kind+'|'+name;if(!groups.has(key))groups.set(key,{name,kind,paths:[]});
    groups.get(key).paths.push(simplifyLine(el.geometry.map(g=>[r3(g.lon),r3(g.lat)]),tol));}
  let list=[...groups.values()].map(g=>({...g,len:g.paths.reduce((s,p)=>s+p.length,0)})).sort((a,b)=>b.len-a.len).slice(0,60);
  if(!list.length){toast('Không có sông/kênh nào trong khung nhìn.');return;}
  snapshot();const sc=scene();sc.terrain=sc.terrain||[];
  list.forEach(g=>sc.terrain.push({type:'river',paths:g.paths,label:g.kind==='river'&&g.name?g.name:'',width:g.kind==='river'?9:g.kind==='canal'?6:4,source:'© OpenStreetMap contributors (ODbL)'}));
  changed();toast('Đã thêm '+list.length+' sông/kênh từ OSM vào cảnh. Có thể xoá nhãn hoặc xoá đoạn không cần.');
}

/* ---------------- danh sách cảnh ---------------- */
function renderScenes(){
  $('#sceneList').innerHTML=story.scenes.map((s,i)=>{const r=eng.resolveScene(s);
    return `<div class="scene ${i===idx?'on':''}" data-i="${i}"><span class="n">${i+1}</span>${esc(txAny(s.heading)||s.id)}<span class="y">${esc(txAny(r.year))}</span>${s.extends?`<span class="ext">↳ bước tiếp của ${esc(s.extends)}</span>`:''}</div>`;}).join('');
  $('#sceneList').querySelectorAll('.scene').forEach(el=>el.onclick=()=>showScene(+el.dataset.i));
}
function sceneOps(){
  const ids=()=>story.scenes.map(s=>s.id);
  $('#scNew').onclick=()=>{snapshot();const r=resolved();const s={id:uniqueId('canh-'+(story.scenes.length+1),x=>ids().includes(x)),year:r.year||'',bbox:eng.viewBBox(r),territories:[...(r.territories||[])],narration:''};
    story.scenes.splice(idx+1,0,s);saveDraft();showScene(idx+1);};
  $('#scStep').onclick=()=>{snapshot();const cur=scene();const s={id:uniqueId(cur.id+'-buoc',x=>ids().includes(x)),extends:cur.id,narration:''};
    story.scenes.splice(idx+1,0,s);saveDraft();showScene(idx+1);toast('Cảnh mới kế thừa mọi thứ của "'+cur.id+'" — chỉ cần thêm phần mới.');};
  $('#scDup').onclick=()=>{snapshot();const c=JSON.parse(JSON.stringify(scene()));c.id=uniqueId(c.id+'-copy',x=>ids().includes(x));story.scenes.splice(idx+1,0,c);saveDraft();showScene(idx+1);};
  $('#scDel').onclick=()=>{if(story.scenes.length<2)return;const id=scene().id;const kids=story.scenes.filter(s=>s.extends===id);
    if(!confirm('Xoá cảnh "'+id+'"?'+(kids.length?' Có '+kids.length+' cảnh kế thừa cảnh này — chúng sẽ được tách ra (giữ nguyên nội dung).':'')))return;
    snapshot();kids.forEach(k=>{const full=eng.resolveScene(k);Object.keys(k).forEach(x=>delete k[x]);Object.assign(k,stripInternal(full));});
    story.scenes.splice(idx,1);saveDraft();showScene(Math.min(idx,story.scenes.length-1));};
  $('#scUp').onclick=()=>{if(idx<1)return;snapshot();const s=story.scenes;[s[idx-1],s[idx]]=[s[idx],s[idx-1]];saveDraft();showScene(idx-1);};
  $('#scDown').onclick=()=>{const s=story.scenes;if(idx>=s.length-1)return;snapshot();[s[idx+1],s[idx]]=[s[idx],s[idx+1]];saveDraft();showScene(idx+1);};
}
function stripInternal(o){return JSON.parse(JSON.stringify(o,(k,v)=>k.startsWith('_')?undefined:v));}

/* ---------------- form helpers ---------------- */
let pane;
function out(html){pane.insertAdjacentHTML('beforeend',html);return pane.lastElementChild;}
function field(lbl,val,on,type='text',opts){
  const id='f'+Math.random().toString(36).slice(2,8);let input;
  if(type==='select')input=`<select id="${id}">${opts.map(o=>{const [v,t]=Array.isArray(o)?o:[o,o];return `<option value="${esc(v)}" ${String(val??'')===String(v)?'selected':''}>${esc(t)}</option>`;}).join('')}</select>`;
  else if(type==='textarea')input=`<textarea id="${id}">${esc(val??'')}</textarea>`;
  else if(type==='checkbox'){out(`<label class="check"><input type="checkbox" id="${id}" ${val?'checked':''}> ${esc(lbl)}</label>`);$('#'+id).onchange=e=>{snapshot();on(e.target.checked);};return;}
  else input=`<input id="${id}" type="${type}" value="${esc(val??'')}" ${type==='number'?'step="any"':''}>`;
  out(`<div><label for="${id}">${esc(lbl)}</label>${input}</div>`);
  const el=$('#'+id);let snap=false;
  el.addEventListener(type==='select'||type==='color'?'change':'input',e=>{if(!snap){snapshot();snap=true;}let v=e.target.value;if(type==='number')v=v===''?undefined:+v;on(v);});
  el.addEventListener('blur',()=>{snap=false;});
}
function setOrDel(o,k,v){if(v===''||v===undefined||v===null)delete o[k];else o[k]=v;}
/* ---- chữ song ngữ: trường chữ là chuỗi (chỉ tiếng Việt) hoặc {vi,en}; sửa theo ngôn ngữ đang chọn ---- */
let LANG='vi';
const LANG_NAME={vi:'VI',en:'EN'};
const tx=v=>v==null?'':typeof v==='object'?(v[LANG]??''):(LANG==='vi'?String(v):'');
const txAny=v=>v==null?'':typeof v==='object'?(v[LANG]??v.vi??v.en??''):String(v);
function setTx(o,k,val){
  const cur=o[k];
  if(LANG==='vi'&&(cur==null||typeof cur!=='object')){setOrDel(o,k,val);return;}
  const obj=(cur&&typeof cur==='object')?{...cur}:(cur!=null&&cur!==''?{vi:String(cur)}:{});
  if(val===''||val==null)delete obj[LANG];else obj[LANG]=val;
  const keys=Object.keys(obj);
  if(!keys.length)delete o[k]; else if(keys.length===1&&keys[0]==='vi')o[k]=obj.vi; else o[k]=obj;
}
function tfield(lbl,o,k,after,type){
  const other=LANG==='vi'?'en':'vi', ov=o[k]&&typeof o[k]==='object'?o[k][other]:(other==='vi'?o[k]:'');
  field(`${lbl} [${LANG_NAME[LANG]}]`,tx(o[k]),v=>{setTx(o,k,v);after&&after(v);},type);
  if(ov)out(`<div class="muted" style="margin-top:2px">${LANG_NAME[other]}: ${esc(ov)}</div>`);
  else if(LANG==='en'&&o[k])out(`<div class="muted" style="margin-top:2px;color:#e0a33a">Chưa có bản tiếng Anh — đang hiện tiếng Việt.</div>`);
}
function btns(list){const d=out('<div class="btns"></div>');list.forEach(([t,f,cls])=>{const b=document.createElement('button');b.textContent=t;if(cls)b.className=cls;b.onclick=f;d.appendChild(b);});}

/* ---------------- inspector ---------------- */
const TABS=[['scene','Cảnh'],['terr','Lãnh thổ'],['fac','Phe'],['ppl','Nhân vật'],['json','JSON']];
function renderTabs(){$('#tabs').innerHTML=TABS.map(([k,t])=>`<button data-t="${k}" class="${tab===k?'on':''}">${t}</button>`).join('');
  $('#tabs').querySelectorAll('button').forEach(b=>b.onclick=()=>{tab=b.dataset.t;if(tab!=='terr'){shapeSel=null;if(mode.startsWith('draw-')||mode==='pick-country')setMode('select');}renderTabs();renderInspector();drawEdit();});}
function renderInspector(){
  pane=$('#pane');pane.innerHTML='';renderTabs();
  ({scene:paneScene,terr:paneTerr,fac:paneFac,ppl:panePeople,json:paneJson})[tab]();
}
function paneScene(){
  const s=selInfo();
  if(s){paneObject(s);return;}
  const sc=scene(), r=resolved();
  out(`<h3>Cảnh ${idx+1} / ${story.scenes.length}</h3>`);
  field('Mã cảnh (id)',sc.id,v=>{const old=sc.id;v=String(v).trim()||old;story.scenes.forEach(x=>{if(x.extends===old)x.extends=v;});sc.id=v;saveDraft();renderScenes();});
  field('Kế thừa từ cảnh (bước tiếp)',sc.extends||'',v=>{setOrDel(sc,'extends',v);changed();},'select',[['','— không —'],...story.scenes.slice(0,idx).map(x=>x.id)]);
  if(sc.extends)out(`<div class="note">Cảnh này hiện mọi thứ của "${esc(sc.extends)}" cộng thêm những gì bạn thêm ở đây. Các trường để trống sẽ lấy theo cảnh gốc.</div>`);
  out('<div class="row"></div>');const row=pane.lastElementChild;const keep=pane;pane=row;
  tfield('Năm (nhãn dưới)',sc,'year',()=>changed({keepInspector:true}));
  tfield('Tiêu đề góc trái',sc,'heading',()=>changed({keepInspector:true}));
  pane=keep;
  tfield('Lời dẫn (voice-over)',sc,'narration',()=>saveDraft(),'textarea');
  field('Hiện thước tỉ lệ (km) — nên bật cho cảnh cận trận đánh',!!r.scaleBar,v=>{sc.scaleBar=v;changed({keepInspector:true});},'checkbox');
  out('<h3>Lãnh thổ tô màu trong cảnh</h3>');
  const terrIds=Object.keys(story.territories);
  if(!terrIds.length)out('<div class="muted">Chưa có lãnh thổ — tạo ở tab "Lãnh thổ".</div>');
  const cur=r.territories||[];
  terrIds.forEach(tid=>{const t=story.territories[tid];const on=cur.includes(tid);
    const el=out(`<label class="check"><input type="checkbox" ${on?'checked':''}><span class="sw" style="background:${esc(eng.colorOf(t.faction))}"></span>${esc(txAny(t.label)||tid)} <span class="muted">${esc(tid)}</span></label>`);
    el.querySelector('input').onchange=e=>{snapshot();const list=[...(r.territories||[])];
      if(e.target.checked)list.push(tid);else list.splice(list.indexOf(tid),1);
      // giữ thứ tự vẽ theo thứ tự khai báo lãnh thổ
      sc.territories=terrIds.filter(x=>list.includes(x));changed();};
  });
  if(cur.length){out('<h3>Ẩn tên lãnh thổ</h3>');cur.forEach(tid=>{const hid=(r.hideLabels||[]).includes(tid);
    const el=out(`<label class="check"><input type="checkbox" ${hid?'checked':''}>${esc(txAny(story.territories[tid]?.label)||tid)}</label>`);
    el.querySelector('input').onchange=e=>{snapshot();const h=new Set(r.hideLabels||[]);e.target.checked?h.add(tid):h.delete(tid);sc.hideLabels=[...h];if(!sc.hideLabels.length)delete sc.hideLabels;changed();};});}
  out('<h3>Khung nhìn</h3>');
  out(`<div class="muted">bbox [tây, nam, đông, bắc]: <b>${esc(JSON.stringify(r.bbox||'(chưa có)'))}</b><br>Kéo nền để xoay, lăn chuột để phóng, rồi bấm "📷 Chốt khung nhìn".</div>`);
  out('<h3>Thêm vào cảnh</h3><div class="muted">Dùng các nút trên thanh công cụ: địa danh, quân, trận, nhân vật, mũi tên, sông, rừng… Nhấp vào đối tượng trên bản đồ để sửa.</div>');
}
const KIND_NAME={places:'Địa danh',armies:'Đạo quân',battles:'Trận đánh',arrows:'Mũi tên',terrain:'Địa hình',people:'Nhân vật',terrLabel:'Tên lãnh thổ'};
function paneObject(s){
  const o=s.obj, re=()=>changed({keepInspector:true});
  out(`<h3>${KIND_NAME[s.kind]||s.kind}</h3>`);
  if(s.inherited){const ow=ownerOf(o);out(`<div class="note">Đối tượng kế thừa từ cảnh "${esc(ow?ow.sc.id:'?')}". Sửa ở đây sẽ đổi cả ở cảnh gốc.</div>`);}
  const facOpts=[['','—'],...facIds().map(f=>[f,txAny(story.factions[f].name)||f])];
  if(s.kind==='places'){
    tfield('Tên',o,'name',re);
    field('Biểu tượng',o.type||'city',v=>{o.type=v;re();},'select',[['city','● Thành phố'],['capital','★ Thủ đô'],['fort','✦ Pháo đài'],['none','(chỉ nhãn)']]);
    field('Vị trí nhãn',o.anchor||'right',v=>{o.anchor=v;re();},'select',[['right','Phải'],['left','Trái'],['top','Trên'],['bottom','Dưới']]);
  }else if(s.kind==='armies'){
    field('Phe',o.faction,v=>{o.faction=v;re();},'select',facOpts);
    out('<div class="row"></div>');const keep=pane;pane=pane.lastElementChild;
    field('Số token',o.n||1,v=>{setOrDel(o,'n',v);re();},'number');
    field('Cỡ token',o.size||26,v=>{setOrDel(o,'size',v);re();},'number');
    field('Đội hình',o.formation||'cluster',v=>{o.formation=v;re();},'select',[['cluster','Cụm'],['line','Hàng'],['arc','Vòng cung']]);
    field('Góc (độ)',o.angle||0,v=>{setOrDel(o,'angle',v);re();},'number');
    pane=keep;
    tfield('Quân số / nhãn',o,'label',re);
    field('Vị trí nhãn',o.labelAt||'',v=>{setOrDel(o,'labelAt',v);re();},'select',[['','Trên'],['below','Dưới']]);
  }else if(s.kind==='battles'){
    field('Cỡ',o.size||1,v=>{setOrDel(o,'size',v);re();},'number');
    tfield('Nhãn (tuỳ chọn)',o,'label',re);
  }else if(s.kind==='arrows'){
    field('Phe (màu)',o.faction||'',v=>{setOrDel(o,'faction',v);re();},'select',facOpts);
    field('Kiểu',o.style||'solid',v=>{o.style=v;re();},'select',[['solid','Liền — tấn công/hành quân'],['dashed','Nét đứt — rút lui/phản công/kế hoạch']]);
    tfield('Nhãn',o,'label',re);
    out('<div class="row"></div>');const keep=pane;pane=pane.lastElementChild;
    field('Vị trí nhãn (0–1)',o.labelPos??.3,v=>{setOrDel(o,'labelPos',v);re();},'number');
    field('Độ dày',o.width||14,v=>{setOrDel(o,'width',v);re();},'number');
    pane=keep;
    field('Màu riêng (tuỳ chọn)',o.color||'',v=>{setOrDel(o,'color',v);re();});
    out('<div class="muted">Kéo chấm trắng để chỉnh điểm, chấm cam để thêm điểm, Shift+nhấp để xoá điểm. Kéo thân mũi tên để dời cả mũi tên.</div>');
    btns([['Đảo chiều',()=>{snapshot();o.path.reverse();re();}]]);
  }else if(s.kind==='terrain'){
    out(`<div class="muted">Loại: <b>${esc(o.type)}</b>${o.source?' · nguồn: '+esc(o.source):''}</div>`);
    tfield('Nhãn',o,'label',re);
    if(o.type==='river')field('Độ rộng',o.width||11,v=>{setOrDel(o,'width',v);re();},'number');
    if(o.type==='redoubts')field('Phe',o.faction,v=>{o.faction=v;re();},'select',facOpts);
    if(o.type==='zone'){field('Màu',o.color||'#ffffff',v=>{o.color=v;re();},'color');field('Độ đậm (0–1)',o.opacity??.25,v=>{setOrDel(o,'opacity',v);re();},'number');}
  }else if(s.kind==='people'){
    field('Nhân vật',o.id,v=>{o.id=v;re();},'select',Object.keys(story.people).map(k=>[k,txAny(story.people[k].name)||k]));
    field('Hiện thẻ chân dung lớn bên phải',!!o.card,v=>{setOrDel(o,'card',v||undefined);re();},'checkbox');
    field('Cỡ ảnh hình thoi',o.size||118,v=>{setOrDel(o,'size',v);re();},'number');
  }else if(s.kind==='terrLabel'){
    const t=o;tfield('Tên trên bản đồ',t,'label',re);
    field('Cỡ chữ',t.labelSize||64,v=>{setOrDel(t,'labelSize',v);re();},'number');
    field('Hiện biểu tượng cờ',t.emblem!==false,v=>{t.emblem=v?undefined:false;if(v)delete t.emblem;re();},'checkbox');
    btns([['Sửa lãnh thổ này →',()=>{terrSel=s.tid;tab='terr';sel=null;renderInspector();drawEdit();}]]);
  }
  btns([['Xoá (Delete)',deleteSelected,'danger'],['Bỏ chọn',()=>{sel=null;renderInspector();drawEdit();}]]);
}
function paneTerr(){
  const ids=Object.keys(story.territories);
  out('<h3>Thư viện lãnh thổ</h3>');
  const list=out('<div class="list"></div>');
  ids.forEach(id=>{const t=story.territories[id];const d=document.createElement('div');d.className='it'+(id===terrSel?' on':'');
    d.innerHTML=`<span class="sw" style="background:${esc(eng.colorOf(t.faction))}"></span>${esc(txAny(t.label)||id)} <span class="muted">${esc(id)}</span>`;
    d.onclick=()=>{terrSel=id;shapeSel=null;renderInspector();drawEdit();};list.appendChild(d);});
  btns([['+ Lãnh thổ mới',()=>{snapshot();const id=uniqueId('lanh-tho',x=>story.territories[x]);story.territories[id]={faction:facIds()[0]||'',label:'',countries:[],add:[],remove:[]};terrSel=id;ensureTerrInScene(id);changed({territories:true});}],
    ['Nhân bản',()=>{if(!terrSel)return;snapshot();const id=uniqueId(terrSel+'-b',x=>story.territories[x]);story.territories[id]=JSON.parse(JSON.stringify(story.territories[terrSel]));terrSel=id;changed({territories:true});}],
    ['Xoá',()=>{if(!terrSel||!confirm('Xoá lãnh thổ "'+terrSel+'" khỏi thư viện và mọi cảnh?'))return;snapshot();delete story.territories[terrSel];
      story.scenes.forEach(s=>{['territories','hideLabels'].forEach(k=>{if(s[k])s[k]=s[k].filter(x=>x!==terrSel);});});terrSel=null;shapeSel=null;changed({territories:true});},'danger']]);
  const t=story.territories[terrSel];if(!t){out('<div class="muted" style="margin-top:12px">Chọn một lãnh thổ để sửa. Lãnh thổ = các nước hiện đại + vùng vẽ thêm − vùng vẽ bớt, tự cắt theo bờ biển.</div>');return;}
  const re=o=>changed({territories:true,keepInspector:!(o&&o.full)});
  out('<h3>Thông tin</h3>');
  field('Mã (id)',terrSel,v=>{v=String(v).trim();if(!v||story.territories[v])return;story.territories[v]=t;delete story.territories[terrSel];
    story.scenes.forEach(s=>{['territories','hideLabels'].forEach(k=>{if(s[k])s[k]=s[k].map(x=>x===terrSel?v:x);});});terrSel=v;saveDraft();});
  field('Phe (màu)',t.faction,v=>{t.faction=v;re();},'select',[['','—'],...facIds().map(f=>[f,txAny(story.factions[f].name)||f])]);
  tfield('Tên trên bản đồ',t,'label',v=>{if(v&&!t.labelAt){const c=d3.geoCentroid({type:'GeometryCollection',geometries:eng.territoryParts(terrSel).fill});t.labelAt=[r3(c[0]),r3(c[1])];}re();});
  field('Cỡ chữ',t.labelSize||64,v=>{setOrDel(t,'labelSize',v);re();},'number');
  const inScene=(resolved().territories||[]).includes(terrSel);
  field('Hiện trong cảnh hiện tại',inScene,v=>{const sc=scene();const list=[...(resolved().territories||[])];if(v)list.push(terrSel);else list.splice(list.indexOf(terrSel),1);sc.territories=Object.keys(story.territories).filter(x=>list.includes(x));re();},'checkbox');
  out('<div class="muted">Kéo tên lãnh thổ trên bản đồ để đổi vị trí nhãn.</div>');
  if(t.source)out(`<div class="muted">Nguồn ranh giới: <b>${esc(t.source)}</b></div>`);
  clioPanel(t);
  out('<h3>Nước hiện đại ghép vào</h3>');
  const chips=out('<div class="chips"></div>');
  (t.countries||[]).forEach((c,i)=>{const el=document.createElement('span');el.className='chip';el.innerHTML=`${esc(c)}<button title="Bỏ">×</button>`;
    el.querySelector('button').onclick=()=>{snapshot();t.countries.splice(i,1);re({full:true});};chips.appendChild(el);});
  btns([[mode==='pick-country'?'✓ Xong chọn nước':'🖱 Chọn nước trên bản đồ',()=>setMode(mode==='pick-country'?'select':'pick-country'),mode==='pick-country'?'on':'']]);
  const shapeList=(k,title,hint)=>{
    out(`<h3>${title}</h3>`);const L=out('<div class="list"></div>');
    (t[k]||[]).forEach((r,i)=>{const arr=shapeArr(r);const on=shapeSel&&shapeSel.tid===terrSel&&shapeSel.list===k&&shapeSel.i===i;
      const d=document.createElement('div');d.className='it'+(on?' on':'');
      const np=arr&&!Array.isArray(arr)?geomParts(arr).length:0;
      d.innerHTML=`<span style="flex:1">${typeof r==='string'?(r.startsWith('CLIO:')?'🏛 ':'🔗 ')+'<b>'+esc(r.replace(/^CLIO:/,''))+'</b>':'Đa giác '+(i+1)} <span class="muted">${shapePoints(arr)} điểm${np>1?', '+np+' phần':''}</span></span>`+
        `<button data-a="name" title="Đặt tên để dùng chung cho nhiều lãnh thổ">🔗</button><button data-a="del" class="danger" title="Bỏ khỏi lãnh thổ">×</button>`;
      d.onclick=e=>{const a=e.target.dataset.a;
        if(a==='del'){snapshot();t[k].splice(i,1);shapeSel=null;re({full:true});return;}
        if(a==='name'){const name=prompt('Tên vùng dùng chung (vd INGRIA). Các lãnh thổ khác có thể dùng lại tên này:',typeof r==='string'?r:'');if(!name)return;
          snapshot();if(typeof r!=='string'){if(story.shapes[name]&&!confirm('Đã có vùng "'+name+'". Dùng vùng có sẵn đó?'))return;if(!story.shapes[name])story.shapes[name]=r;}
          t[k][i]=name;re({full:true});return;}
        let part=0;if(np>1){const ps=geomParts(arr);ps.forEach((p,j)=>{if(p[0].length>ps[part][0].length)part=j;});}
        shapeSel={tid:terrSel,list:k,i,part};renderInspector();drawEdit();};
      L.appendChild(d);
      if(on&&np>1){const sel_=document.createElement('select');sel_.style.margin='2px 0 6px';
        sel_.innerHTML=geomParts(arr).map((p,j)=>`<option value="${j}" ${j===shapeSel.part?'selected':''}>Sửa phần ${j+1} (${p[0].length} điểm)</option>`).join('');
        sel_.onchange=e=>{shapeSel.part=+e.target.value;drawEdit();};L.appendChild(sel_);}
    });
    const named=Object.keys(story.shapes).filter(n=>!(t[k]||[]).includes(n));
    const b=[[`✏ ${hint}`,()=>{if(!terrSel)return;setMode(k==='add'?'draw-add':'draw-remove');}]];
    if(named.length)b.push(['+ Dùng vùng có tên',()=>{const n=prompt('Nhập tên vùng dùng chung:\n'+named.join(', '));if(!n||!story.shapes[n])return;snapshot();(t[k]=t[k]||[]).push(n);re({full:true});}]);
    btns(b);
  };
  shapeList('add','Vùng vẽ thêm (+)','Vẽ vùng thêm');
  shapeList('remove','Vùng vẽ bớt (−)','Vẽ vùng bớt');
  if(shapeSel)out('<div class="note">Đang sửa điểm của vùng: kéo chấm trắng, chấm cam để thêm điểm, Shift+nhấp để xoá điểm. Vùng có tên 🔗 được dùng chung — sửa một chỗ, mọi lãnh thổ dùng nó đều đổi.</div>');
  out('<div class="muted" style="margin-top:10px">Viền vàng nét đứt = vùng của lãnh thổ; viền đỏ = vùng bị trừ. Phần nằm ngoài biển tự bị cắt nên không cần vẽ sát bờ biển.</div>');
}
let COUNTRIES={};
const COUNTRY_OPTS=()=>[['','— chọn —'],...Object.entries(COUNTRIES).sort((a,b)=>a[1].localeCompare(b[1])).map(([c,n])=>[c,n+' ('+c+')'])];
/* ---------------- ranh giới lịch sử Cliopatria (CC BY 4.0) ---------------- */
const CLIO_SRC='Cliopatria (Seshat Global History Databank), CC BY 4.0';
let clioIndex=null, clioTopo=null, clioYear=null, clioQuery='', clioPreview=null;
async function clioLoadIndex(){if(!clioIndex){clioIndex=await (await fetch('data/cliopatria/index.json')).json();}return clioIndex;}
async function clioGeom(i){
  if(!clioTopo){toast('Đang tải dữ liệu ranh giới lịch sử (lần đầu, vài MB)…');clioTopo=await (await fetch('data/cliopatria/polities.topo.json')).json();}
  const g=topojson.feature(clioTopo,clioTopo.objects.polities.geometries[i]).geometry;
  const rd=c=>typeof c[0]==='number'?[Math.round(c[0]*1e4)/1e4,Math.round(c[1]*1e4)/1e4]:c.map(rd);
  return {type:g.type,coordinates:rd(g.coordinates)};
}
const normTxt=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
function clioPanel(t){
  out('<h3>🏛 Ranh giới lịch sử (Cliopatria)</h3>');
  if(clioYear==null){const y=parseInt(resolved().year);clioYear=isNaN(y)?1700:y;}
  out('<div class="row"></div>');const keep=pane;pane=pane.lastElementChild;
  field('Năm (âm = TCN)',clioYear,v=>{clioYear=v;renderClio();},'number');
  field('Tìm tên (vd: Swed, Đại Việt)',clioQuery,v=>{clioQuery=v;renderClio();});
  pane=keep;
  out('<div class="list" id="clioList"><div class="muted">Đang tải danh sách…</div></div>');
  out('<div class="muted">Nhấp một tên để xem trước (viền trắng nét đứt) → "Dùng" để thay ranh giới của lãnh thổ này. Sau đó vẫn sửa được từng điểm. Khi đăng video ghi nguồn: Cliopatria, Seshat (CC BY 4.0).</div>');
  renderClio();
}
async function renderClio(){
  const el=document.getElementById('clioList');if(!el)return;
  let idx;try{idx=await clioLoadIndex();}catch(e){el.innerHTML='<div class="muted">Không tải được data/cliopatria/index.json</div>';return;}
  const y=+clioYear, q=normTxt(clioQuery);
  const list=idx.map((r,i)=>({i,name:r[0],from:r[1],to:r[2],wiki:r[3]})).filter(r=>r.from<=y&&y<=r.to&&(!q||normTxt(r.name).includes(q)||normTxt(r.wiki).includes(q)));
  el.innerHTML='';
  list.slice(0,60).forEach(r=>{const d=document.createElement('div');d.className='it'+(clioPreview&&clioPreview.i===r.i?' on':'');
    d.innerHTML=`<span style="flex:1">${esc(r.name)} <span class="muted">${r.from}–${r.to}</span></span><button data-a="use">Dùng</button><button data-a="new" title="Tạo lãnh thổ mới từ ranh giới này">+ Mới</button>`;
    d.onclick=async e=>{const a=e.target.dataset.a;
      try{const g=await clioGeom(r.i);
        if(!a){clioPreview={i:r.i,g:eng.fixWinding(g)};renderClio();drawEdit();return;}
        snapshot();const key=`CLIO:${r.name}@${y}`;story.shapes[key]=g;
        let tid=terrSel;
        if(a==='new'||!tid){tid=uniqueId(normTxt(r.name).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'-'+y,x=>story.territories[x]);
          story.territories[tid]={faction:facIds()[0]||'',label:r.name};}
        const tt=story.territories[tid];delete tt.countries;tt.add=[key];delete tt.remove;tt.source=CLIO_SRC;
        if(!tt.labelAt){const c=d3.geoCentroid(eng.fixWinding(g));tt.labelAt=[r3(c[0]),r3(c[1])];}
        terrSel=tid;clioPreview=null;shapeSel=null;ensureTerrInScene(tid);changed({territories:true});toast('Đã dùng ranh giới '+r.name+' ('+y+') cho lãnh thổ '+tid+'.');
      }catch(err){toast('Lỗi tải ranh giới: '+err.message);}};
    el.appendChild(d);});
  if(!list.length)el.innerHTML=`<div class="muted">Không có chính thể nào khớp ở năm ${y}.</div>`;
  else if(list.length>60)el.insertAdjacentHTML('beforeend',`<div class="muted">… còn ${list.length-60} kết quả, hãy gõ thêm để lọc.</div>`);
}

const FLAG_TYPES=[['country','🏳 Cờ quốc gia hiện đại'],['nordic','Chữ thập Bắc Âu'],['cross','Chữ thập giữa'],['saltire','Chữ X'],['stripes-h','Sọc ngang'],['stripes-v','Sọc dọc'],['circle','Hình tròn'],['star','Ngôi sao'],['crescent','Trăng lưỡi liềm'],['letter','Chữ cái'],['image','Ảnh (huy hiệu)'],['solid','Một màu']];
const FLAG_PARAMS={country:['code'],nordic:['bg','cross'],cross:['bg','cross'],saltire:['bg','cross'],'stripes-h':['colors'],'stripes-v':['colors'],circle:['bg','fg'],star:['bg','fg'],crescent:['bg','fg'],letter:['bg','fg','text'],image:['src','zoom','bg'],solid:['bg']};
const PARAM_NAME={code:'Quốc gia',bg:'Màu nền',cross:'Màu chữ thập',fg:'Màu hình',colors:'Các màu sọc (cách nhau dấu phẩy)',text:'Chữ',src:'Đường dẫn ảnh (vd images/eagle.png)',zoom:'Phóng ảnh'};
function paneFac(){
  out('<h3>Các phe</h3>');const L=out('<div class="list"></div>');
  const re=()=>changed({territories:true,keepInspector:true});
  facIds().forEach(id=>{const f=story.factions[id];
    const d=document.createElement('div');d.style.cssText='border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin-bottom:8px';
    L.appendChild(d);const keep=pane;pane=d;
    out(`<div style="display:flex;align-items:center;gap:8px"><span class="sw" style="background:${esc(f.color)}"></span><b style="flex:1">${esc(txAny(f.name)||id)}</b><span class="muted">${esc(id)}</span></div>`);
    tfield('Tên',f,'name',()=>saveDraft());
    field('Màu lãnh thổ',f.color||'#888888',v=>{f.color=v;re();},'color');
    f.flag=f.flag||{type:'solid',bg:f.color};
    field('Kiểu cờ',f.flag.type,v=>{f.flag={type:v,bg:f.flag.bg||'#ffffff',cross:f.flag.cross||'#1f5fae',fg:f.flag.fg||'#d6423a',colors:f.flag.colors||['#ffffff','#d6423a']};
      Object.keys(f.flag).forEach(k=>{if(k!=='type'&&!(FLAG_PARAMS[v]||[]).includes(k))delete f.flag[k];});changed({territories:true});},'select',FLAG_TYPES);
    (FLAG_PARAMS[f.flag.type]||[]).forEach(k=>{
      if(k==='code'){field(PARAM_NAME[k],f.flag.code||'',v=>{f.flag.code=v;re();},'select',COUNTRY_OPTS());return;}
      if(k==='colors')field(PARAM_NAME[k],(f.flag.colors||[]).join(', '),v=>{f.flag.colors=String(v).split(',').map(x=>x.trim()).filter(Boolean);re();});
      else if(k==='src'||k==='text')field(PARAM_NAME[k],f.flag[k]||'',v=>{f.flag[k]=v;re();});
      else if(k==='zoom')field(PARAM_NAME[k],f.flag.zoom||1,v=>{setOrDel(f.flag,'zoom',v);re();},'number');
      else field(PARAM_NAME[k],f.flag[k]||'#ffffff',v=>{f.flag[k]=v;re();},'color');
    });
    btns([['Xoá phe',()=>{if(!confirm('Xoá phe "'+id+'"?'))return;snapshot();delete story.factions[id];changed({territories:true});},'danger']]);
    pane=keep;
  });
  btns([['+ Phe mới',()=>{const id=prompt('Mã phe (không dấu, vd: dai-viet, mongol):');if(!id||story.factions[id])return;snapshot();story.factions[id]={name:id,color:'#3f9a54',flag:{type:'stripes-h',colors:['#ffffff','#3f9a54']}};changed();}]]);
  out('<div class="muted" style="margin-top:8px">Gợi ý màu dễ phân biệt trên nền tối: đỏ #d6423a, xanh #2f6bc8, cam #e3932f, tím #9a5cc6, xanh lá #3f9a54, vàng #d8b23a, ngọc #2aa198, nâu #9c6b3f.</div>');
}
function panePeople(){
  out('<h3>Danh nhân</h3>');
  const re=()=>changed({keepInspector:true});
  Object.keys(story.people).forEach(id=>{const p=story.people[id];
    const d=document.createElement('div');d.style.cssText='border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin-bottom:8px';pane.appendChild(d);const keep=pane;pane=d;
    out(`<div style="display:flex;align-items:center;gap:8px"><b style="flex:1">${esc(txAny(p.name)||id)}</b><span class="muted">${esc(id)}</span></div>`);
    tfield('Tên hiển thị',p,'name',re);
    tfield('Năm (sinh–mất hoặc trị vì)',p,'years',re);
    field('Phe',p.faction||'',v=>{setOrDel(p,'faction',v);re();},'select',[['','—'],...facIds()]);
    field('Ảnh (đường dẫn trong thư mục câu chuyện, vd images/ten.jpg)',p.image||'',v=>{setOrDel(p,'image',v);re();renderInspector();});
    field('Credit (tác giả – giấy phép)',p.credit||'',v=>{setOrDel(p,'credit',v);re();});
    if(p.image)out(`<img class="thumb" src="${esc(eng.url(p.image))}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'muted',textContent:'(không tải được ảnh — kiểm tra đường dẫn)'}))">`);
    btns([['Xoá',()=>{if(!confirm('Xoá nhân vật "'+id+'"?'))return;snapshot();delete story.people[id];story.scenes.forEach(s=>{if(s.people)s.people=s.people.filter(x=>x.id!==id);});changed();},'danger']]);
    pane=keep;});
  btns([['+ Nhân vật mới',()=>{const id=prompt('Mã nhân vật (không dấu, vd: tran-hung-dao):');if(!id||story.people[id])return;snapshot();story.people[id]={name:id,years:'',faction:facIds()[0]||''};changed();}]]);
  out('<div class="muted" style="margin-top:8px">Ảnh chân dung: đặt file vào thư mục <b>images/</b> của câu chuyện trong repo. Claude có thể tải tranh Public domain từ Wikimedia Commons kèm credit.</div>');
}
function paneJson(){
  out('<h3>Toàn bộ story.json</h3><div class="muted">Sửa trực tiếp rồi bấm Áp dụng. Dùng khi cần thay đổi hàng loạt.</div>');
  const ta=out(`<textarea style="min-height:60vh;font:12px/1.4 ui-monospace,monospace">${esc(formatStory(story))}</textarea>`);
  btns([['Áp dụng',()=>{try{const s=normalize(JSON.parse(ta.value));snapshot();story=s;eng.setStory(story);idx=Math.min(idx,story.scenes.length-1);sel=null;eng.show(idx,false);renderAll();saveDraft();toast('Đã áp dụng.');}catch(e){alert('JSON lỗi: '+e.message);}},'primary']]);
}
function renderAll(){renderTools();renderScenes();renderInspector();updateUndo();setMode(mode);}

/* ---------------- xem thử ---------------- */
function stopPlay(){clearTimeout(playTimer);playTimer=null;$('#btnPlayAll').classList.remove('on');eng.show(idx,false);drawEdit();}
function playFrom(i,all){
  eng.editLayer.selectAll('*').remove();
  if(i>0&&!playTimer)eng.show(i-1,false);
  eng.show(i,true);idx=i;renderScenes();
  playTimer=setTimeout(()=>{if(all&&i<story.scenes.length-1)playFrom(i+1,true);else stopPlay();},(story.holdSeconds||7)*1000);
}

/* ---------------- toast ---------------- */
let toastT;function toast(msg){let t=$('.toast');if(!t){t=document.createElement('div');t.className='toast';document.body.appendChild(t);}t.textContent=msg;t.style.opacity=1;clearTimeout(toastT);toastT=setTimeout(()=>t.style.opacity=0,2600);}

/* ---------------- khởi động ---------------- */
async function init(){
  await document.fonts.load("italic 800 40px 'Be Vietnam Pro'");await document.fonts.load("800 40px 'Be Vietnam Pro'");
  eng=MapEngine.create($('#stage'),{story:blankStory(),editable:true});
  eng.onRedraw=()=>{if(!drag||drag.type==='pan')drawEdit();};
  fit();addEventListener('resize',fit);new ResizeObserver(fit).observe($('#viewport'));
  const st=$('#stage');
  st.addEventListener('pointerdown',onDown);st.addEventListener('pointermove',onMove);st.addEventListener('pointerup',onUp);st.addEventListener('pointercancel',onUp);
  st.addEventListener('wheel',onWheel,{passive:false});st.addEventListener('dblclick',onDbl);
  addEventListener('keydown',e=>{
    const typing=/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!typing){e.preventDefault();e.shiftKey?doRedo():doUndo();return;}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'&&!typing){e.preventDefault();doRedo();return;}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();$('#btnSave').click();return;}
    if(typing)return;
    if(e.key==='Escape'){if(playTimer)stopPlay();else if(drawing){drawing=null;drawEdit();}else if(mode!=='select')setMode('select');else{sel=null;shapeSel=null;renderInspector();drawEdit();}}
    if(e.key==='Enter'&&drawing)finishDrawing();
    if((e.key==='Delete'||e.key==='Backspace')&&sel){e.preventDefault();deleteSelected();}
    if(e.key==='PageDown')showScene(idx+1); if(e.key==='PageUp')showScene(idx-1);
  });
  $('#langPick').onchange=e=>{LANG=e.target.value;eng.setLang(LANG);eng.refresh();renderAll();toast(LANG==='en'?'Đang sửa chữ tiếng Anh. Chỗ nào chưa dịch sẽ hiện tiếng Việt.':'Đang sửa chữ tiếng Việt.');};
  $('#btnUndo').onclick=doUndo;$('#btnRedo').onclick=doRedo;
  $('#btnSave').onclick=()=>{download('story.json',formatStory(story));toast('Đã tải story.json — đưa file này vào thư mục câu chuyện trong repo (hoặc gửi cho Claude).');};
  $('#btnOpen').onclick=()=>$('#fileInput').click();
  $('#fileInput').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const s=JSON.parse(await f.text());loadStory(s,'local:'+f.name,base);toast('Đã mở '+f.name+'. Ảnh được tìm theo thư mục câu chuyện đang chọn.');}catch(err){alert('Không đọc được file: '+err.message);}e.target.value='';};
  $('#btnNew').onclick=()=>{if(!confirm('Tạo câu chuyện mới? (Câu chuyện hiện tại vẫn còn bản nháp trong trình duyệt.)'))return;loadStory(blankStory(),'local:new','',{skipDraft:true});};
  $('#btnPlayScene').onclick=()=>{if(playTimer){stopPlay();return;}playFrom(idx,false);};
  $('#btnPlayAll').onclick=()=>{if(playTimer){stopPlay();return;}$('#btnPlayAll').classList.add('on');playFrom(idx,true);};
  $('#btnPlayer').onclick=()=>{if(!storyPath||storyPath.startsWith('local:')){toast('Trình chiếu mở câu chuyện trong repo. Hãy lưu file vào repo trước.');return;}open('player.html?story='+encodeURIComponent(storyPath)+'&lang='+LANG+'#'+(idx+1),'_blank');};
  sceneOps();
  try{COUNTRIES=await (await fetch(eng.FLAGS+'countries.json')).json();}catch(e){}
  let list=[];try{list=await (await fetch('stories/index.json',{cache:'no-store'})).json();}catch(e){}
  const pick=$('#storyPick');pick.innerHTML=list.map(s=>`<option value="${esc(s.path)}">${esc(s.title)}</option>`).join('')+'<option value="">— câu chuyện đang mở —</option>';
  pick.onchange=()=>{if(pick.value)loadFromRepo(pick.value);};
  const q=new URLSearchParams(location.search).get('story');
  if(q)loadFromRepo(q); else if(list[0])loadFromRepo(list[0].path); else loadStory(blankStory(),'local:new','');
}
init();
})();
