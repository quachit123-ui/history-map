/* =====================================================================
   Map engine — vẽ một "story" thành khung hình bản đồ 1920x1080.
   Dùng chung cho player.html (xuất ảnh/video) và Studio (index.html, chỉnh sửa).
   Cần: d3, topojson-client, lib/world-50m.js (WORLD_TOPO). Dữ liệu chi tiết tải khi cần từ lib/:
   world-10m.json (biên giới Natural Earth 1:10m), water-50m.json / water-10m.json (sông, hồ Natural Earth).
   Toạ độ luôn là [lon, lat].
   ===================================================================== */
(function(){
const W=1920,H=1080;
const ENGINE_DIR=((document.currentScript&&document.currentScript.src)||'').replace(/[^/]*$/,'');
const LIB=ENGINE_DIR+'lib/', FLAGS=ENGINE_DIR+'flags/';
// Cờ quốc gia: một file gộp flags.json {mã: "<svg…>"} (ít file, tải một lần), dùng dưới dạng data URI
let FLAG_URI=null, flagsLoading=null;
function ensureFlags(){return flagsLoading||(flagsLoading=fetch(FLAGS+'flags.json').then(r=>r.json())
  .then(d=>{FLAG_URI={};for(const k in d)FLAG_URI[k]='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(d[k]);})
  .catch(e=>{FLAG_URI={};console.warn('Không tải được cờ quốc gia:',e.message);}));}
// Chữ đa ngôn ngữ: một trường chữ có thể là chuỗi, hoặc {vi:"…", en:"…"}
function txIn(v,lang){if(v==null)return '';if(typeof v!=='object')return String(v);return v[lang]??v.vi??v.en??Object.values(v)[0]??'';}
function fixWinding(g){if(g.type==='Polygon')return d3.geoArea(g)>2*Math.PI?{type:'Polygon',coordinates:g.coordinates.map(r=>r.slice().reverse())}:g;
  return {type:'MultiPolygon',coordinates:g.coordinates.map(c=>fixWinding({type:'Polygon',coordinates:c}).coordinates)};}
function close(r){const a=r.slice();const f=a[0],l=a[a.length-1];if(f[0]!==l[0]||f[1]!==l[1])a.push(f);return a;}
function smallPoly(r){return fixWinding({type:'Polygon',coordinates:[close(r)]});}
/* ---------- dữ liệu nền: 1:50m cho cảnh xa, 1:10m cho cảnh gần (tải khi cần) ---------- */
function mkCountries(topo){const fs=topojson.feature(topo,topo.objects.countries).features;
  // fixWinding: một số vòng sau khi gộp bị đảo chiều -> d3 hiểu là "cả địa cầu trừ vùng này" và tô kín biển
  return {features:fs,byName:new Map(fs.map(f=>[f.properties.name,f])),land:fixWinding(topojson.merge(topo,topo.objects.countries.geometries))};}
function mkWater(topo){return {
  lakes:topojson.feature(topo,topo.objects.lakes).features.filter(f=>f.geometry).map(f=>({r:+f.properties.r||0,g:fixWinding(f.geometry)})),
  rivers:topojson.feature(topo,topo.objects.rivers).features.filter(f=>f.geometry).map(f=>({r:+f.properties.r||0,n:f.properties.n,g:f.geometry}))};}
const DATA={50:mkCountries(window.WORLD_TOPO),10:null};
const loading={};
const loadJSON=u=>fetch(u).then(r=>{if(!r.ok)throw new Error(u+' '+r.status);return r.json();});
function ensureWater50(){return loading.w50||(loading.w50=loadJSON(LIB+'water-50m.json').then(t=>{DATA[50].water=mkWater(t);}).catch(e=>console.warn('Không tải được water-50m:',e.message)));}
function ensure10(){return loading.d10||(loading.d10=Promise.all([loadJSON(LIB+'world-10m.json'),loadJSON(LIB+'water-10m.json')])
  .then(([c,w])=>{DATA[10]={...mkCountries(c),water:mkWater(w)};}).catch(e=>console.warn('Không tải được dữ liệu 1:10m:',e.message)));}
const LOD10_SCALE=2600; // bán kính địa cầu (px) từ đó chuyển sang dữ liệu 1:10m
const LISTS=['places','arrows','battles','armies','terrain'];
const CLUSTER=[[0,0],[1,0],[.5,.87],[-.5,.87],[-1,0],[-.5,-.87],[.5,-.87],[1.5,.87],[-1.5,.87],[2,0]];
const initials=n=>String(n||'?').split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase();
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

function create(container,opts){
  opts=opts||{};
  let S=opts.story||{scenes:[]};
  let LANG=opts.lang||'vi';
  let flagsMissing=false; // vẽ trước khi bộ cờ tải xong -> vẽ lại khi xong
  ensureFlags().then(()=>{if(flagsMissing&&cam){flagsMissing=false;refresh();}});
  const tx=v=>txIn(v,LANG);
  const STATIC=!!opts.static, EDIT=!!opts.editable;
  let base=opts.base||'';
  const url=p=>!p?p:(/^(https?:|data:|blob:|\/)/.test(p)?p:base+p);
  const F=()=>S.factions||{}, T=()=>S.territories||{}, PEOPLE=()=>S.people||{};
  const shapeOf=r=>typeof r==='string'?((S.shapes||{})[r]||null):r;

  container.classList.add('ms-stage'); if(STATIC)container.classList.add('ms-static'); if(EDIT)container.classList.add('ms-edit');
  container.innerHTML='<svg class="ms-map" width="1920" height="1080" viewBox="0 0 1920 1080"></svg><svg class="ms-over" width="1920" height="1080" viewBox="0 0 1920 1080"></svg><div class="ms-heading"></div><div class="ms-card"></div><div class="ms-year"></div><div class="ms-scale"><div class="bar"></div><span></span></div>';
  // 2 lớp SVG: bản đồ (nặng, chỉ vẽ lại khi camera đổi) và lớp phủ (mũi tên, quân, nhãn…) — tách để trình duyệt
  // không phải vẽ lại bản đồ mỗi khi lớp phủ chuyển động
  const svg=d3.select(container).select('svg.ms-map'), svgO=d3.select(container).select('svg.ms-over');
  const elHeading=container.querySelector('.ms-heading'), elCard=container.querySelector('.ms-card'), elYear=container.querySelector('.ms-year'), elScale=container.querySelector('.ms-scale');
  // Phép chiếu ĐỒNG DIỆN TÍCH (diện tích mọi vùng đúng tỉ lệ thật):
  //  - cảnh khu vực: Lambert Azimuthal Equal-Area đặt tâm ở giữa cảnh (hình dạng gần như đúng quanh tâm)
  //  - cảnh toàn cầu (bbox rộng ≥ 140° kinh độ): Equal Earth
  // clipExtent: chỉ sinh đường vẽ trong khung hình (+lề) — giảm mạnh khối lượng vẽ ở cảnh cận
  const CLIP=[[-60,-60],[W+60,H+60]];
  const makeProj=type=>(type==='world'?d3.geoEqualEarth():d3.geoAzimuthalEqualArea().clipAngle(90)).precision(.3).clipExtent(CLIP);
  let proj=makeProj('region'), projType='region';
  const path=d3.geoPath(proj);
  let uid=0; const nid=p=>'ms'+p+(++uid);
  const U=nid('u'); // unique prefix for ids in this engine
  const id=n=>U+n;

  svg.append('defs').html(`
   <filter id="${id('edge')}" x="-3%" y="-3%" width="106%" height="106%">
     <feMorphology in="SourceAlpha" operator="dilate" radius="3" result="d"/>
     <feFlood flood-color="#efe3c8"/><feComposite in2="d" operator="in" result="c"/>
     <feMerge><feMergeNode in="c"/><feMergeNode in="SourceGraphic"/></feMerge>
   </filter>
   <filter id="${id('halo')}" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="3" stdDeviation="7" flood-color="#000" flood-opacity=".55"/></filter>
   <filter id="${id('shadow')}" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="5" stdDeviation="6" flood-color="#000" flood-opacity=".6"/></filter>
   <filter id="${id('tshadow')}" x="-20%" y="-50%" width="140%" height="200%"><feDropShadow dx="0" dy="4" stdDeviation="7" flood-color="#000" flood-opacity=".75"/></filter>
   <filter id="${id('glow')}" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="9"/></filter>
   <clipPath id="${id('landClip')}"><path class="landClipPath"/></clipPath>
   <mask id="${id('landMask')}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><path class="landMaskPath" fill="#fff"/></mask>
   <radialGradient id="${id('boom')}" r="0.6"><stop offset="0" stop-color="#fff6c8"/><stop offset=".45" stop-color="#f7c236"/><stop offset="1" stop-color="#c9781a"/></radialGradient>
   <pattern id="${id('trees')}" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="#24452b"/><circle cx="6" cy="7" r="5" fill="#3d6b43"/><circle cx="17" cy="17" r="5" fill="#3d6b43"/></pattern>
   <pattern id="${id('marsh')}" width="26" height="14" patternUnits="userSpaceOnUse"><rect width="26" height="14" fill="#3b5257"/><path d="M3 9h9M15 4h8" stroke="#9fc3c4" stroke-width="2"/></pattern>
   <radialGradient id="${id('vign')}" r="0.75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>`);
  const ref=n=>`url(#${id(n)})`;

  svg.append('rect').attr('width',W).attr('height',H).attr('fill','var(--sea)');
  const gLand=svg.append('path').attr('fill','var(--land)').attr('stroke','var(--coast)').attr('stroke-width',1.2);
  // (đã bỏ bóng mờ quanh lãnh thổ: tốn nhiều thời gian vẽ mà gần như không thấy khác biệt)
  const gTerr=svg.append('g').append('g').attr('clip-path',ref('landClip'));
  const gRivers=svg.append('g').attr('fill','none').attr('stroke','var(--sea)').attr('stroke-linecap','round').attr('stroke-linejoin','round').attr('pointer-events','none');
  const gRiverMajor=gRivers.append('path'), gRiverMinor=gRivers.append('path');
  const gLakes=svg.append('path').attr('fill','var(--sea)').attr('stroke','#efe3c855').attr('stroke-width',1.5).attr('pointer-events','none');
  // Relief texture (decorative): rendered once as an image, masked to land
  const reliefSVG=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><filter id="r" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.0045" numOctaves="6" seed="11" result="n"/><feDiffuseLighting in="n" surfaceScale="5.5" lighting-color="#fff" diffuseConstant="1.1"><feDistantLight azimuth="300" elevation="42"/></feDiffuseLighting></filter><rect width="100%" height="100%" filter="url(#r)"/></svg>`;
  const relief=svg.append('image').attr('href',URL.createObjectURL(new Blob([reliefSVG],{type:'image/svg+xml'})))
    .attr('width',W).attr('height',H).attr('mask',ref('landMask')).style('mix-blend-mode','soft-light').attr('opacity',.85).attr('pointer-events','none');
  svg.append('rect').attr('width',W).attr('height',H).attr('fill',ref('vign')).attr('pointer-events','none');
  const gTerrain=svgO.append('g'), gArrows=svgO.append('g'), gPlaces=svgO.append('g'), gTerrLabels=svgO.append('g'), gBattles=svgO.append('g'), gArmies=svgO.append('g'), gPeople=svgO.append('g');
  const OVER=[gTerrain,gArrows,gPlaces,gTerrLabels,gBattles,gArmies,gPeople];
  const gEdit=svgO.append('g').attr('class','ms-edit-layer');

  /* ---------- geometry ---------- */
  let geomCache={}, lod=50, terrLod=50;
  const D=()=>DATA[lod]||DATA[50];
  function territoryParts(tid){
    const key=lod+':'+tid; if(geomCache[key])return geomCache[key];
    const byName=D().byName;
    const t=T()[tid]; if(!t){console.warn('Unknown territory',tid);return {fill:[],rem:[]};}
    const fill=[];
    (t.countries||[]).forEach(n=>{const f=byName.get(n); if(!f)console.warn('Không tìm thấy nước:',n); else fill.push(f.geometry);});
    // một vùng có thể là vòng toạ độ [[lon,lat],…] hoặc hình GeoJSON {type:'Polygon'|'MultiPolygon'} (vd nhập từ Cliopatria)
    const toGeom=r=>!r?null:Array.isArray(r)?(r.length>2?smallPoly(r):null):(r.type&&r.coordinates?fixWinding(r):null);
    (t.add||[]).map(shapeOf).map(toGeom).filter(Boolean).forEach(g=>fill.push(g));
    return geomCache[key]={fill,rem:(t.remove||[]).map(shapeOf).map(toGeom).filter(Boolean)};
  }

  /* ---------- camera ---------- */
  let cam=null;
  function extentFor(scene){const card=(scene.people||[]).some(p=>p.card);return card?[[70,70],[W-560-70-50,H-150]]:[[90,80],[W-90,H-150]];}
  function cameraFor(scene){
    const b=scene.bbox||[-180,-60,180,80];
    let span=b[2]-b[0]; if(span<0)span+=360;
    let cl=b[0]+span/2; if(cl>180)cl-=360;
    const cLat=(b[1]+b[3])/2, pts=[], type=scene.projection||(span>=140?'world':'region');
    for(let i=0;i<=20;i++){const t=i/20;const lo=b[0]+span*t,la=b[1]+(b[3]-b[1])*t;pts.push([lo,b[1]],[lo,b[3]],[b[0],la],[b[0]+span,la]);}
    const p=makeProj(type).rotate(type==='world'?[-cl,0]:[-cl,-cLat]).fitExtent(extentFor(scene),{type:'MultiPoint',coordinates:pts});
    return {type,lon:cl,lat:type==='world'?0:cLat,scale:p.scale(),tx:p.translate()[0],ty:p.translate()[1]};
  }
  function setCam(c){
    const type=c.type||'region';
    if(type!==projType){projType=type;proj=makeProj(type);path.projection(proj);}
    cam={...c,type};proj.rotate(type==='world'?[-c.lon,0]:[-c.lon,-c.lat]).scale(c.scale).translate([c.tx,c.ty]);
  }
  function lerpCam(a,b,t){
    if((a.type||'region')!==(b.type||'region'))return t<.5?a:b; // khác loại phép chiếu: chuyển thẳng
    let dl=b.lon-a.lon; if(dl>180)dl-=360; if(dl<-180)dl+=360;
    return {type:b.type,lon:a.lon+dl*t,lat:a.lat+(b.lat-a.lat)*t,scale:a.scale*Math.pow(b.scale/a.scale,t),tx:a.tx+(b.tx-a.tx)*t,ty:a.ty+(b.ty-a.ty)*t};}
  const visible=ll=>ll&&(projType==='world'||d3.geoDistance(ll,[cam.lon,cam.lat])<Math.PI/2-0.02);
  // bbox [w,s,e,n] covering what the current camera shows inside the scene's framing extent
  function viewBBox(scene){
    const [[x0,y0],[x1,y1]]=extentFor(scene||{}), pts=[];
    for(let i=0;i<=8;i++){const t=i/8;pts.push([x0+(x1-x0)*t,y0],[x0+(x1-x0)*t,y1],[x0,y0+(y1-y0)*t],[x1,y0+(y1-y0)*t]);}
    const ll=pts.map(p=>proj.invert(p)).filter(Boolean);
    const r=v=>Math.round(v*1000)/1000;
    return [r(d3.min(ll,d=>d[0])),r(d3.min(ll,d=>d[1])),r(d3.max(ll,d=>d[0])),r(d3.max(ll,d=>d[1]))];
  }

  /* ---------- flags ---------- */
  function drawFlag(g,flag,s){
    flag=flag||{type:'solid',bg:'#888'};const h=s/2;
    const R=(x,y,w,hh,c)=>g.append('rect').attr('x',x).attr('y',y).attr('width',w).attr('height',hh).attr('fill',c);
    const cols=v=>Array.isArray(v)?v:String(v||'#fff,#888').split(',').map(x=>x.trim());
    switch(flag.type){
      case 'country': R(-h,-h,s,s,'#ddd');
        if(!FLAG_URI){flagsMissing=true;ensureFlags();break;}
        g.append('image').attr('href',FLAG_URI[String(flag.code||'').toLowerCase()]||'').attr('x',-h).attr('y',-h).attr('width',s).attr('height',s).attr('preserveAspectRatio','xMidYMid slice'); break;
      case 'image': {const z=flag.zoom||1;R(-h,-h,s,s,flag.bg||'#ddd'); g.append('image').attr('href',url(flag.src)).attr('x',-h*z).attr('y',-h*z).attr('width',s*z).attr('height',s*z).attr('preserveAspectRatio','xMidYMid slice'); break;}
      case 'stripes-h': {const c=cols(flag.colors);c.forEach((col,i)=>R(-h,-h+i*s/c.length,s,s/c.length+.5,col));break;}
      case 'stripes-v': {const c=cols(flag.colors);c.forEach((col,i)=>R(-h+i*s/c.length,-h,s/c.length+.5,s,col));break;}
      case 'nordic': R(-h,-h,s,s,flag.bg); R(-h,-s*.1,s,s*.2,flag.cross); R(-s*.22,-h,s*.2,s,flag.cross); break;
      case 'cross': R(-h,-h,s,s,flag.bg); R(-h,-s*.1,s,s*.2,flag.cross); R(-s*.1,-h,s*.2,s,flag.cross); break;
      case 'saltire': R(-h,-h,s,s,flag.bg); g.append('path').attr('d',`M${-h},${-h}L${h},${h}M${h},${-h}L${-h},${h}`).attr('stroke',flag.cross).attr('stroke-width',s*.2); break;
      case 'circle': R(-h,-h,s,s,flag.bg); g.append('circle').attr('r',s*.24).attr('fill',flag.fg); break;
      case 'star': R(-h,-h,s,s,flag.bg); g.append('path').attr('d',d3.symbol(d3.symbolStar,s*s*.18)()).attr('fill',flag.fg); break;
      case 'crescent': R(-h,-h,s,s,flag.bg); g.append('circle').attr('r',s*.26).attr('cx',-s*.04).attr('fill',flag.fg); g.append('circle').attr('r',s*.21).attr('cx',s*.04).attr('fill',flag.bg); break;
      case 'letter': R(-h,-h,s,s,flag.bg); g.append('text').attr('text-anchor','middle').attr('dominant-baseline','central').attr('font-weight',800).attr('font-size',s*.55).attr('fill',flag.fg||'#fff').text(tx(flag.text)); break;
      default: R(-h,-h,s,s,flag.bg||'#888');
    }
  }
  const flagOf=fid=>(F()[fid]&&F()[fid].flag)||{type:'solid',bg:(F()[fid]&&F()[fid].color)||'#888'};
  const colorOf=fid=>(F()[fid]&&F()[fid].color)||'#888';

  /* ---------- overlays (screen space; repositioned every frame) ---------- */
  let items=[], arrowsList=[], terrainList=[], refs=new Map(), ANIM=false;
  const srcOf=x=>x._src||x;
  function place(sel,at,refKey,obj){items.push({sel,at:()=>srcOf(obj)[refKey==='terr'?'labelAt':'at']});return sel;}
  function tag(sel,key,obj,extra){if(EDIT){sel.attr('data-ref',key);refs.set(key,{obj:srcOf(obj),inherited:!!obj._inherited,...(extra||{})});}return sel;}
  function positionAll(){
    items.forEach(it=>{const at=it.at();const p=at&&proj(at);const ok=p&&visible(at);
      it.sel.style('display',ok?null:'none'); if(ok) it.sel.attr('transform',`translate(${p[0]},${p[1]})`);});
    arrowsList.forEach(a=>a.update()); terrainList.forEach(f=>f());
  }
  function pop(sel,delay,it){ if(!ANIM||(it&&it._inherited))return; sel.select('.popper').attr('transform','scale(0)').transition().delay(delay).duration(450).ease(d3.easeBackOut.overshoot(1.6)).attr('transform','scale(1)'); }
  function token(g,fid,r,flag){
    const cid=nid('tc');
    g.append('clipPath').attr('id',cid).append('circle').attr('r',r);
    g.append('circle').attr('r',r+4).attr('fill','#efe3c8').attr('filter',ref('shadow'));
    g.append('circle').attr('r',r+1.5).attr('fill',colorOf(fid));
    drawFlag(g.append('g').attr('clip-path',`url(#${cid})`),flag||flagOf(fid),r*2);
  }
  function labelBox(g,text,cls,x,y,anchor){
    const t=g.append('text').attr('class',cls).text(text);
    const bb=t.node().getBBox(), px=14, py=6, w=bb.width+px*2, h=Math.max(bb.height,30)+py*2;
    let bx=x, by=y-h/2; if(anchor==='left')bx=x-w; else if(anchor==='middle')bx=x-w/2;
    if(anchor==='top'){bx=x-w/2;by=y-h;} if(anchor==='bottom'){bx=x-w/2;by=y;}
    g.insert('rect','text').attr('x',bx).attr('y',by).attr('width',w).attr('height',h).attr('rx',3).attr('fill','#fff').attr('filter',ref('shadow'));
    t.attr('x',bx+px).attr('y',by+h/2).attr('text-anchor','start');
  }
  function placeIcon(g,type){
    if(type==='fort'){
      const pts=[];for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?13:22;pts.push([Math.cos(a)*r,Math.sin(a)*r]);}
      g.append('path').attr('d','M'+pts.join('L')+'Z').attr('fill','#c99a4b').attr('stroke','#3d2a0c').attr('stroke-width',3).attr('stroke-linejoin','round').attr('filter',ref('shadow'));
      g.append('path').attr('d',d3.symbol(d3.symbolSquare,70)()).attr('fill','#f3e3c0').attr('stroke','#3d2a0c').attr('stroke-width',2);
    }else if(type==='capital'){
      g.append('circle').attr('r',14).attr('fill','#fff').attr('stroke','#111').attr('stroke-width',3).attr('filter',ref('shadow'));
      g.append('path').attr('d',d3.symbol(d3.symbolStar,150)()).attr('fill','#111');
    }else if(type!=='none'){
      g.append('circle').attr('r',8).attr('fill','#fff').attr('stroke','#111').attr('stroke-width',3).attr('filter',ref('shadow'));
    }else if(EDIT){ g.append('circle').attr('r',10).attr('fill','transparent'); }
  }
  function buildPlaces(list){
    (list||[]).forEach((p,i)=>{
      const g=tag(place(gPlaces.append('g'),p.at,'at',p),'places:'+i,p); const inner=g.append('g').attr('class','popper');
      placeIcon(inner,p.type||'city');
      const off=p.type==='fort'?32:p.type==='capital'?24:18, a=p.anchor||'right';
      const pos={right:[off,0],left:[-off,0],top:[0,-off],bottom:[0,off]}[a]||[off,0];
      if(p.name) labelBox(inner,tx(p.name),'place-text',pos[0],pos[1],a);
      pop(g,300+i*90,p);
    });
  }
  function buildArmies(list){
    (list||[]).forEach((a,i)=>{
      const g=tag(place(gArmies.append('g'),a.at,'at',a),'armies:'+i,a); const inner=g.append('g').attr('class','popper');
      const r=+a.size||26, n=Math.max(1,Math.min(12,+a.n||1)), gap=r*2.25, ang=(+a.angle||0)*Math.PI/180, offs=[];
      for(let k=0;k<n;k++){
        if(a.formation==='line'){const t=(k-(n-1)/2)*gap;offs.push([Math.cos(ang)*t,Math.sin(ang)*t]);}
        else if(a.formation==='arc'){const span=Math.min(Math.PI*1.1,(n-1)*0.42),t=n>1?-span/2+span*k/(n-1):0,R=gap*n/2.2;offs.push([Math.cos(ang+t)*R-Math.cos(ang)*R,Math.sin(ang+t)*R-Math.sin(ang)*R]);}
        else {const c=CLUSTER[k%CLUSTER.length];offs.push([c[0]*gap,c[1]*gap]);}
      }
      offs.forEach((o,k)=>{const t=inner.append('g').attr('transform',`translate(${o})`);token(t,a.faction,r,a.flag);
        if(ANIM&&!a._inherited)t.attr('opacity',0).transition().delay(500+i*200+k*90).duration(300).attr('opacity',1);});
      if(a.label){const ys=offs.map(o=>o[1]),xs=offs.map(o=>o[0]);
        const lp=a.labelAt==='below'?[d3.mean(xs),d3.max(ys)+r+14,'bottom']:[d3.mean(xs),d3.min(ys)-r-14,'top'];
        const lg=inner.append('g');labelBox(lg,tx(a.label),'count-text',lp[0],lp[1],lp[2]);
        if(ANIM&&!a._inherited)lg.attr('opacity',0).transition().delay(500+i*200+n*90).duration(350).attr('opacity',1);}
    });
  }
  function buildBattles(list){
    (list||[]).forEach((b,i)=>{
      const g=tag(place(gBattles.append('g'),b.at,'at',b),'battles:'+i,b); const inner=g.append('g').attr('class','popper');
      const s=(+b.size||1),pts=[];for(let k=0;k<24;k++){const a=k*Math.PI/12,r=(k%2?17:34)*s*(k%4===0?1.15:1);pts.push([Math.cos(a)*r,Math.sin(a)*r]);}
      inner.append('circle').attr('r',38*s).attr('fill','#ffb020').attr('opacity',.55).attr('filter',ref('glow'));
      inner.append('path').attr('d','M'+pts.join('L')+'Z').attr('fill',ref('boom')).attr('stroke','#5a3608').attr('stroke-width',2.5);
      if(b.label) labelBox(inner,tx(b.label),'place-text',0,-46*s,'top');
      pop(g,900+i*150,b);
      if(ANIM&&!b._inherited) inner.select('circle').transition().delay(1400).duration(900).attr('opacity',.9).transition().duration(900).attr('opacity',.55);
    });
  }
  const curve=d3.line().curve(d3.curveCatmullRom.alpha(.5));
  function buildTerrain(list){
    (list||[]).forEach((t,i)=>{
      const g=tag(gTerrain.append('g'),'terrain:'+i,t,{kind:'terrain'}), src=srcOf(t);
      if(t.type==='river'){
        const a=g.append('path').attr('fill','none').attr('stroke','#efe3c8').attr('stroke-opacity',.55).attr('stroke-linecap','round');
        const b=g.append('path').attr('fill','none').attr('stroke','#0d1016').attr('stroke-linecap','round');
        const w=+t.width||11, lbl=t.label?g.append('text').attr('class','arrow-label').style('font-size','24px').attr('fill','#bcd3e6').text(tx(t.label)):null;
        // `path` = một đường (tự làm mượt); `paths` = nhiều đoạn chi tiết (vd nhập từ OpenStreetMap), vẽ thẳng
        terrainList.push(()=>{let d='';
          if(src.paths)d=src.paths.map(pp=>path({type:'LineString',coordinates:pp})||'').join('');
          else{const pts=(src.path||[]).map(proj);if(pts.length<2||pts.some(p=>!p))return;d=curve(pts);}
          a.attr('d',d).attr('stroke-width',w+5);b.attr('d',d).attr('stroke-width',w);
          if(lbl&&d){const longest=src.paths?src.paths.reduce((m,pp)=>pp.length>m.length?pp:m,[]):src.path;const mid=longest[Math.floor(longest.length*(t.labelPos??.5))]||longest[0];const m=mid&&proj(mid);
            if(m)lbl.attr('x',m[0]+14).attr('y',m[1]).style('text-anchor','start');}});
      }else if(t.type==='redoubts'){
        terrainList.push(()=>{g.selectAll('*').remove();(src.points||src.path||[]).forEach(p=>{const q=proj(p);if(!q)return;g.append('rect').attr('x',q[0]-13).attr('y',q[1]-13).attr('width',26).attr('height',26).attr('transform',`rotate(45 ${q[0]} ${q[1]})`)
          .attr('fill',colorOf(t.faction)).attr('stroke','#efe3c8').attr('stroke-width',3).attr('filter',ref('shadow'));});});
      }else{
        const fill=t.type==='forest'?ref('trees'):t.type==='marsh'?ref('marsh'):(t.color||'#ffffff');
        const a=g.append('path').attr('fill',fill).attr('fill-opacity',t.type==='zone'?(t.opacity??.25):.9).attr('stroke',t.type==='zone'?(t.color||'#fff'):'#0d1016')
          .attr('stroke-width',t.type==='zone'?3:2).attr('stroke-dasharray',t.type==='zone'?'10 7':null).attr('stroke-opacity',.7);
        const lbl=t.label?g.append('text').attr('class','arrow-label').style('font-size','24px').text(tx(t.label)):null;
        terrainList.push(()=>{const ar=src.area||[];if(ar.length<3)return;a.attr('d',path(smallPoly(ar)));if(lbl){const c=proj(d3.geoCentroid(smallPoly(ar)));if(c)lbl.attr('x',c[0]).attr('y',c[1]);}});
      }
    });
  }
  function buildArrows(list){
    (list||[]).forEach((a,i)=>{
      const src=srcOf(a), col=a.color||colorOf(a.faction), w=+a.width||14, g=tag(gArrows.append('g'),'arrows:'+i,a,{kind:'arrow'});
      const under=g.append('path').attr('fill','none').attr('stroke','#07090c').attr('stroke-opacity',.85).attr('stroke-width',w+8).attr('stroke-linecap','round').attr('stroke-linejoin','round');
      const body=g.append('path').attr('fill','none').attr('stroke',col).attr('stroke-width',w).attr('stroke-linecap','round').attr('stroke-linejoin','round');
      const head=g.append('path').attr('fill',col).attr('stroke','#07090c').attr('stroke-width',4).attr('stroke-linejoin','round');
      const lbl=a.label?g.append('text').attr('class','arrow-label').text(tx(a.label)):null;
      const anim=ANIM&&!a._inherited;
      const obj={drawn:!anim,update(){
        const P=src.path||[];const pts=P.map(p=>visible(p)?proj(p):null); if(pts.length<2||pts.some(p=>!p)){g.style('display','none');return;} g.style('display',null);
        const d=curve(pts); body.attr('d',d); under.attr('d',d);
        const n=body.node(), L=n.getTotalLength(), hl=w*2.4, e=n.getPointAtLength(L), b=n.getPointAtLength(Math.max(0,L-hl));
        const ang=Math.atan2(e.y-b.y,e.x-b.x), hw=w*1.6, bx=e.x-Math.cos(ang)*hl, by=e.y-Math.sin(ang)*hl, nx=-Math.sin(ang), ny=Math.cos(ang);
        head.attr('d',`M${e.x},${e.y}L${bx+nx*hw},${by+ny*hw}L${bx-nx*hw},${by-ny*hw}Z`);
        const vis=Math.max(0,L-hl+2);
        if(a.style==='dashed'){const dash=`${w*1.4} ${w*1.1}`;body.attr('stroke-dasharray',dash);under.attr('stroke-dasharray',dash).attr('stroke-linecap','butt');}
        else if(obj.drawn){body.attr('stroke-dasharray',`${vis} ${L+50}`);under.attr('stroke-dasharray',`${vis} ${L+50}`);}
        if(lbl){const m=n.getPointAtLength(L*(a.labelPos??.3));lbl.attr('x',m.x).attr('y',m.y-w-14);}
        obj.L=L;obj.vis=vis;
      }};
      arrowsList.push(obj);
      if(anim){
        g.attr('opacity',0);
        obj.start=()=>{obj.update(); g.attr('opacity',1); head.attr('opacity',0); if(lbl)lbl.attr('opacity',0);
          const dl=1000+i*450;
          if(a.style==='dashed'){g.attr('opacity',0).transition().delay(dl).duration(700).attr('opacity',1);head.attr('opacity',1);if(lbl)lbl.attr('opacity',1);obj.drawn=true;return;}
          [body,under].forEach(s=>s.attr('stroke-dasharray',`0 ${obj.L+50}`).transition().delay(dl).duration(1300).ease(d3.easeSinInOut)
            .attrTween('stroke-dasharray',()=>t=>`${obj.vis*t} ${obj.L+50}`));
          head.transition().delay(dl+1250).duration(250).attr('opacity',1);
          if(lbl)lbl.transition().delay(dl+600).duration(500).attr('opacity',1);
          setTimeout(()=>{obj.drawn=true;},dl+1350);
        };
      }
    });
  }
  function buildPeople(list){
    let card=null;
    (list||[]).forEach((p,i)=>{
      const P0=PEOPLE()[p.id]||{name:p.id}, P={...P0,name:tx(P0.name),years:tx(P0.years),credit:tx(P0.credit)}; if(p.card&&!card)card=P;
      if(!p.at)return;
      const g=tag(place(gPeople.append('g'),p.at,'at',p),'people:'+i,p); const inner=g.append('g').attr('class','popper');
      const s=+p.size||118, h=s/2, cid=nid('pc');
      inner.append('clipPath').attr('id',cid).append('rect').attr('x',-h).attr('y',-h).attr('width',s).attr('height',s).attr('transform','rotate(45)');
      inner.append('rect').attr('x',-h-7).attr('y',-h-7).attr('width',s+14).attr('height',s+14).attr('transform','rotate(45)').attr('fill','#f4ede2').attr('filter',ref('shadow'));
      const c=inner.append('g').attr('clip-path',`url(#${cid})`);
      c.append('rect').attr('x',-s).attr('y',-s).attr('width',s*2).attr('height',s*2).attr('fill',colorOf(P.faction));
      c.append('text').attr('text-anchor','middle').attr('dominant-baseline','central').attr('font-weight',800).attr('font-size',s*.42).attr('fill','#fffc').text(initials(tx(P.name)));
      if(P.image) c.append('image').attr('href',url(P.image)).attr('x',-s*.72).attr('y',-s*.72).attr('width',s*1.44).attr('height',s*1.44).attr('preserveAspectRatio','xMidYMin slice')
        .on('error',function(){d3.select(this).remove();});
      pop(g,700+i*150,p);
    });
    if(card){
      if(!(elCard.dataset.who===card.name&&elCard.dataset.on==='1'))elCard.innerHTML=`<div class="ph" style="background:linear-gradient(160deg,${colorOf(card.faction)},#111)">${esc(initials(card.name))}</div>`+
        (card.image?`<img src="${esc(url(card.image))}" alt="" onerror="this.remove()">`:'')+
        `<div class="fade"></div>${card.credit?`<div class="credit">${esc(card.credit)}</div>`:''}<div class="name">${esc(card.name)}</div>${card.years?`<div class="years">${esc(card.years)}</div>`:''}`;
      const same=elCard.dataset.who===card.name&&elCard.dataset.on==='1'; elCard.dataset.who=card.name; elCard.dataset.on='1';
      const c=d3.select(elCard).interrupt();
      if(ANIM&&!same) c.style('opacity',0).style('transform','translateX(70px)').transition().delay(250).duration(750).ease(d3.easeCubicOut)
        .style('opacity',1).style('transform','translateX(0px)');
      else c.style('opacity',1).style('transform','translateX(0px)');
    } else {elCard.dataset.who='';elCard.dataset.on='';
      const c=d3.select(elCard).interrupt(); if(ANIM) c.transition().duration(350).style('opacity',0).style('transform','translateX(70px)'); else c.style('opacity',0);}
  }
  function buildTerrLabels(ids){
    (ids||[]).forEach((tid,i)=>{
      const t=T()[tid]; if(!t||!t.label||!t.labelAt)return;
      const g=tag(place(gTerrLabels.append('g'),t.labelAt,'terr',t),'terr:'+tid,t,{kind:'terrLabel',tid}); const inner=g.append('g').attr('class','popper').attr('filter',ref('tshadow'));
      const fs=+t.labelSize||64;
      inner.append('text').attr('class','terr-label').attr('font-size',fs).text(tx(t.label));
      const fl=F()[t.faction]&&F()[t.faction].flag;
      if(t.emblem!==false&&fl){
        const e=inner.append('g').attr('transform',`translate(0,${-fs*1.35})`), s=fs*.95, cid=nid('ec');
        e.append('rect').attr('x',-s/2-5).attr('y',-s/2-5).attr('width',s+10).attr('height',s+10).attr('transform','rotate(45) scale(.72)').attr('fill','#4a3a22');
        e.append('clipPath').attr('id',cid).append('rect').attr('x',-s/2).attr('y',-s/2).attr('width',s).attr('height',s).attr('transform','rotate(45) scale(.72)');
        drawFlag(e.append('g').attr('clip-path',`url(#${cid})`),fl,s);
      }
      if(ANIM) inner.attr('opacity',0).transition().delay(900+i*150).duration(600).attr('opacity',1);
    });
  }

  /* ---------- territories ---------- */
  // territory = fill shapes (modern countries + `add` polygons) minus `remove` polygons (mask), clipped to land;
  // the edge filter draws the cream outline around what remains.
  function drawTerritories(ids,animate){
    terrLod=lod;
    const data=(ids||[]).filter(tid=>T()[tid]).map(tid=>({id:tid,...territoryParts(tid)}));
    const sel=gTerr.selectAll('g.terr').data(data,d=>d.id);
    sel.exit().transition().duration(animate?700:0).attr('opacity',0).remove();
    const ent=sel.enter().append('g').attr('class','terr').attr('filter',ref('edge'));
    ent.each(function(d){
      const g=d3.select(this), inner=g.append('g').attr('clip-path',ref('landClip'));
      if(d.rem.length){const mid=nid('rm');
        const m=g.append('mask').attr('id',mid).attr('maskUnits','userSpaceOnUse').attr('x',0).attr('y',0).attr('width',W).attr('height',H);
        m.append('rect').attr('width',W).attr('height',H).attr('fill','#fff');
        d.rem.forEach(r=>m.append('path').attr('class','geo').datum(r).attr('fill','#000'));
        inner.attr('mask',`url(#${mid})`);}
      d.fill.forEach(f=>inner.append('path').attr('class','geo tf').datum(f));
    });
    ent.attr('opacity',animate?0:1);
    if(animate) ent.transition().delay(800).duration(900).attr('opacity',1);
    const all=sel.merge(ent); all.each(function(d){const c=colorOf(T()[d.id].faction);d3.select(this).selectAll('path.tf').attr('fill',c).attr('stroke',c).attr('stroke-width',1.5).attr('stroke-linejoin','round');});
    all.order();
  }
  // chọn mức chi tiết theo độ phóng; tải 1:10m khi cần rồi vẽ lại
  let lodLock=null; // khi camera đang bay: giữ cố định mức chi tiết để bờ biển không "nhảy" giữa chừng
  const needs10=c=>c&&c.scale>LOD10_SCALE;
  function pickLod(){
    const want=lodLock||(needs10(cam)?10:50);
    // chỉ vẽ lại một lần khi tải xong (nếu tải lỗi thì giữ dữ liệu cũ, không lặp lại)
    if(want===10&&!DATA[10]&&!loading.d10)ensure10().then(()=>{if(DATA[10]&&cam&&cam.scale>LOD10_SCALE)redraw();});
    if(!DATA[50].water&&!loading.w50)ensureWater50().then(()=>{if(DATA[50].water)redraw();});
    lod=want===10&&DATA[10]?10:50;
    if(lod!==terrLod){terrLod=lod;gTerr.selectAll('*').remove();drawTerritories(current.territories,false);}
  }
  // km trên mỗi pixel ở giữa khung hình (khoảng cách thật trên mặt cầu, bán kính 6371 km)
  function kmPerPx(){
    const [[x0,y0],[x1,y1]]=extentFor(current),cx=(x0+x1)/2,cy=(y0+y1)/2;
    const a=proj.invert([cx-50,cy]),b=proj.invert([cx+50,cy]); return a&&b?d3.geoDistance(a,b)*6371/100:null;
  }
  // Natural Earth 1:10m chỉ chính xác cỡ 1–2 km: khi phóng gần hơn mức đó thì ẩn sông dữ liệu (dùng sông vẽ tay/OSM)
  const PRECISE_KM_PER_PX=0.06;
  function drawWater(){
    const w=D().water||DATA[50].water, sc=cam.scale, k=kmPerPx();
    // sông của dữ liệu nền: TẮT mặc định cho bản đồ gọn; bật bằng dataRivers:true (story hoặc cảnh)
    const showRivers=(current.dataRivers??S.dataRivers??false)&&(k==null||k>=PRECISE_KM_PER_PX);
    const maxR=sc<1200?3:sc<2500?5:sc<6000?7:sc<15000?9:13, maxLake=sc<1200?3:sc<2500?6:13;
    const wMaj=Math.max(1.6,Math.min(4.5,1+Math.log2(sc/600))), wMin=wMaj*.6;
    if(w&&showRivers){
      const riv=w.rivers.filter(x=>x.r<=maxR);
      gRiverMajor.attr('stroke-width',wMaj).attr('d',riv.filter(x=>x.r<=4).map(x=>path(x.g)||'').join(''));
      gRiverMinor.attr('stroke-width',wMin).attr('d',riv.filter(x=>x.r>4).map(x=>path(x.g)||'').join(''));
    } else {gRiverMajor.attr('d',null);gRiverMinor.attr('d',null);}
    // hồ hiện đại bị ẩn (vd hồ chứa xây sau thời điểm câu chuyện): S.hiddenLakes = [[lon,lat],...]
    const hid=S.hiddenLakes||[];
    const lakes=[...(w?w.lakes.filter(x=>x.r<=maxLake&&!(hid.length&&hid.some(p=>lakeHas(x,p)))).map(x=>x.g):[]),...(S.lakes||[]).map(smallPoly)];
    gLakes.attr('d',lakes.map(g=>path(g)||'').join(''));
  }
  function lakeHas(x,p){if(!x.b)x.b=d3.geoBounds(x.g);const b=x.b;return p[0]>=b[0][0]&&p[0]<=b[1][0]&&p[1]>=b[0][1]&&p[1]<=b[1][1]&&d3.geoContains(x.g,p);}
  function lakeAt(ll){const w=D().water||DATA[50].water;if(!w||!ll)return null;return w.lakes.find(x=>lakeHas(x,ll))||null;}
  // thước tỉ lệ: khoảng cách thật trên mặt cầu (bán kính 6371 km) giữa hai điểm ở giữa khung hình
  function drawScale(){
    const on=current.scaleBar??S.scaleBar; elScale.style.display=on?'':'none'; if(!on)return;
    const kpp=kmPerPx(); if(!kpp){elScale.style.display='none';return;}
    const nice=[1,2,5,10,20,25,50,100,200,250,500,1000,2000,5000];
    const km=nice.find(k=>k/kpp>=140)||nice[nice.length-1];
    elScale.querySelector('.bar').style.width=Math.round(km/kpp)+'px';
    elScale.querySelector('span').textContent=km+' km';
  }
  function redraw(){
    pickLod();
    const l=path(D().land);
    gLand.attr('d',l); svg.select('.landClipPath').attr('d',l); svg.select('.landMaskPath').attr('d',l);
    gTerr.selectAll('path.geo').attr('d',d=>path(d));
    drawWater(); drawScale();
    positionAll();
    if(api.onRedraw)api.onRedraw();
  }

  /* ---------- scenes ---------- */
  // `extends: "<id>"`: list fields are appended to the parent's (inherited items are not re-animated); other fields override.
  function resolveScene(sc,depth=0){
    if(!sc||!sc.extends||depth>20)return sc||{};
    const parent=resolveScene(S.scenes.find(x=>x.id===sc.extends)||{},depth+1), out={...parent,...sc};
    LISTS.forEach(k=>{ out[k]=[...(sc['replace_'+k]?[]:(parent[k]||[]).map(x=>({...x,_inherited:true,_src:srcOf(x)}))),...(sc[k]||[])]; });
    if(sc.people===undefined) out.people=(parent.people||[]).map(x=>({...x,_inherited:true,_src:srcOf(x)}));
    delete out.extends; return out;
  }
  let idx=0, current={};
  function build(sc,anim,opt){
    ANIM=anim; if(!(opt&&opt.keepTransitions)){svg.interrupt(); svg.selectAll('*').interrupt(); svgO.selectAll('*').interrupt();}
    OVER.forEach(g=>g.selectAll('*').remove()); items=[]; arrowsList=[]; terrainList=[]; refs=new Map();
    if(!(opt&&opt.skipTerritories))drawTerritories(sc.territories,ANIM);
    buildTerrLabels((sc.territories||[]).filter(t=>!(sc.hideLabels||[]).includes(t)));
    buildTerrain(sc.terrain); buildPlaces(sc.places); buildArrows(sc.arrows); buildBattles(sc.battles); buildArmies(sc.armies); buildPeople(sc.people);
    if(!(opt&&opt.skipText)){elYear.textContent=tx(sc.year); elHeading.textContent=tx(sc.heading);}
    // edit mode: a transparent hit area so the gaps between tokens/labels are still grabbable
    if(EDIT) svgO.selectAll('[data-ref]').each(function(){const k=this.getAttribute('data-ref');if(/^(arrows|terrain):/.test(k))return;
      const bb=this.getBBox();d3.select(this).insert('rect',':first-child').attr('x',bb.x-6).attr('y',bb.y-6).attr('width',bb.width+12).attr('height',bb.height+12).attr('fill','transparent');});
  }
  // ----- chuyển cảnh mượt -----
  // 1) lớp phủ cũ mờ dần; 2) camera bay theo đường "lùi ra – tiến vào" (d3.interpolateZoom, van Wijk & Nuij);
  // 3) lãnh thổ đổi màu mờ dần trong lúc bay; 4) số năm chạy dần; 5) lớp phủ mới hiện sau khi camera tới nơi.
  let animEnd=0;
  const now=()=>performance.now();
  function ghostOut(){
    const ghost=svgO.insert('g','.ms-edit-layer').attr('class','ms-ghost').attr('pointer-events','none');
    OVER.forEach(g=>{for(const n of [...g.node().childNodes])ghost.node().appendChild(n);});
    ghost.transition().duration(320).ease(d3.easeCubicIn).attr('opacity',0).remove();
  }
  function animateYear(from,to,dur){
    const a=parseInt(from,10),b=parseInt(to,10);
    const plain=v=>String(v||'').trim()===String(parseInt(v,10));
    d3.select(elYear).interrupt();
    if(!to){elYear.textContent='';return;}
    if(plain(from)&&plain(to)&&a!==b&&dur>0){
      d3.select(elYear).transition().duration(dur).ease(d3.easeCubicInOut).tween('y',()=>t=>{elYear.textContent=String(Math.round(a+(b-a)*t));});
    } else if(from!==to&&dur>0){
      d3.select(elYear).style('opacity',1).transition().duration(220).style('opacity',0).on('end',()=>{elYear.textContent=to;})
        .transition().duration(320).style('opacity',1);
    } else elYear.textContent=to;
  }
  function headingTo(h,anim){
    d3.select(elHeading).interrupt();
    if((elHeading.textContent||'')===(h||''))return;
    if(!anim){elHeading.textContent=h||'';d3.select(elHeading).style('opacity',1);return;}
    d3.select(elHeading).transition().duration(250).style('opacity',0).on('end',()=>{elHeading.textContent=h||'';})
      .transition().delay(200).duration(450).style('opacity',1);
  }
  function overlaysDuration(sc){
    const nA=(sc.arrows||[]).filter(a=>!a._inherited).length;
    return Math.max(2600, 1000+Math.max(0,nA-1)*450+1700);
  }
  function show(i,animate){
    idx=Math.max(0,Math.min(S.scenes.length-1,i));
    const prevYear=current&&current.year, sc=current=resolveScene(S.scenes[idx]); const anim=!!animate&&!STATIC;
    const target=cameraFor(sc);
    if(!anim||!cam){
      lodLock=null; build(sc,false); setCam(target); redraw(); OVER.forEach(g=>g.attr('opacity',1)); arrowsList.forEach(a=>{a.drawn=true;a.update();});
      d3.select(elYear).interrupt().style('opacity',1); d3.select(elHeading).interrupt().style('opacity',1); relief.interrupt().attr('opacity',.85);
      animEnd=now(); return;
    }
    svg.interrupt('cam'); svg.selectAll('*').interrupt(); svgO.selectAll('*').interrupt();
    const from={...cam};
    const moving=Math.abs(from.scale-target.scale)/target.scale+Math.abs(from.lon-target.lon)+Math.abs(from.lat-target.lat)>1e-3;
    if(!moving){
      // cùng khung nhìn (vd bước tiếp của một trận): chỉ thêm phần mới
      build(sc,true,{skipText:true}); setCam(target); redraw(); arrowsList.forEach(a=>a.start?a.start():(a.drawn=true,a.update()));
      animateYear(tx(prevYear),tx(sc.year),700); headingTo(tx(sc.heading),true);
      animEnd=now()+overlaysDuration(sc); return;
    }
    ghostOut();
    // lãnh thổ: đổi ngay từ đầu chuyến bay (mờ dần); lớp phủ dựng sau khi tới nơi
    ANIM=true; drawTerritories(sc.territories,true);
    OVER.forEach(g=>g.selectAll('*').remove()); items=[]; arrowsList=[]; terrainList=[]; refs=new Map();
    buildPeople([]); // ẩn thẻ cũ
    // đường bay
    const wdeg=c=>W/c.scale*180/Math.PI;
    let dl=target.lon-from.lon; if(dl>180)dl-=360; if(dl<-180)dl+=360;
    const sameType=(from.type||'region')===(target.type||'region');
    const zi=d3.interpolateZoom([from.lon,from.lat,wdeg(from)],[from.lon+dl,target.lat,wdeg(target)]);
    const dur=Math.round(Math.max(1400,Math.min(3200,zi.duration*0.9)));
    lodLock=(needs10(from)||needs10(target))&&DATA[10]?10:null;
    animateYear(tx(prevYear),tx(sc.year),dur); headingTo(tx(sc.heading),true);
    relief.interrupt().transition().duration(dur*0.4).attr('opacity',.25).transition().delay(dur*0.2).duration(dur*0.4).attr('opacity',.85);
    svg.transition('cam').duration(dur).ease(d3.easeCubicInOut).tween('cam',()=>t=>{
      let c;
      if(sameType){const [lo,la,w]=zi(t);c={type:target.type,lon:lo,lat:la,scale:W/(w*Math.PI/180),tx:from.tx+(target.tx-from.tx)*t,ty:from.ty+(target.ty-from.ty)*t};}
      else c=lerpCam(from,target,t);
      setCam(c); redraw();
    }).on('end',()=>{
      lodLock=null; setCam(target); redraw();
      build(sc,true,{skipTerritories:true,skipText:true,keepTransitions:true});
      OVER.forEach(g=>g.attr('opacity',1)); redraw(); arrowsList.forEach(a=>a.start&&a.start());
    });
    animEnd=now()+dur+overlaysDuration(sc);
  }
  // chuẩn bị dữ liệu cần cho cảnh i (dùng trước khi quay video để không bị giật vì tải dữ liệu)
  async function prepare(i){
    const sc=resolveScene(S.scenes[Math.max(0,Math.min(S.scenes.length-1,i))]);
    await ensureWater50(); if(needs10(cameraFor(sc)))await ensure10();
    await preloadImages();
  }
  // tải trước cờ + chân dung để khung hình đầu tiên đã có ảnh
  let preloaded=null;
  function preloadImages(){
    if(preloaded)return preloaded;
    const urls=new Set();
    const addFlag=f=>{if(!f)return;if(f.type==='image'&&f.src)urls.add(url(f.src));};
    Object.values(F()).forEach(f=>addFlag(f.flag));
    S.scenes.forEach(sc=>(sc.armies||[]).forEach(a=>addFlag(a.flag)));
    Object.values(PEOPLE()).forEach(p=>{if(p.image)urls.add(url(p.image));});
    return preloaded=Promise.all([ensureFlags(),...[...urls].map(u=>new Promise(r=>{const im=new Image();im.onload=im.onerror=()=>r();im.src=u;}))]);
  }
  // Rebuild the current scene after edits, keeping the camera where it is.
  function refresh(opt){
    if(opt&&opt.territories){geomCache={};gTerr.selectAll('*').remove();}
    current=resolveScene(S.scenes[idx]); build(current,false); if(!cam)setCam(cameraFor(current)); redraw();
    OVER.forEach(g=>g.attr('opacity',1)); arrowsList.forEach(a=>{a.drawn=true;a.update();});
  }
  async function whenReady(){
    await document.fonts.ready;
    await ensureFlags(); await ensureWater50(); if(cam&&cam.scale>LOD10_SCALE)await ensure10(); redraw();
    const imgs=[...container.querySelectorAll('img')].map(im=>im.complete?null:new Promise(r=>{im.onload=im.onerror=r;}));
    const svgImgs=[...container.querySelectorAll('image')].map(im=>new Promise(r=>{const x=new Image();x.onload=x.onerror=r;x.src=im.getAttribute('href');}));
    await Promise.all([...imgs,...svgImgs].filter(Boolean));
    await new Promise(r=>setTimeout(r,200));
  }
  const api={
    W,H,svg,svgOver:svgO,editLayer:gEdit,container,
    show, refresh, redraw, whenReady, resolveScene, prepare, animEnd:()=>animEnd,
    reposition:positionAll,
    setStory(s,b){S=s;if(b!==undefined)base=b;geomCache={};preloaded=null;gTerr.selectAll('*').remove();},
    lang:()=>LANG, setLang(l){LANG=l||'vi';}, tx, FLAGS,
    story:()=>S, index:()=>idx, scene:()=>current, count:()=>S.scenes.length,
    camera:()=>cam, setCamera(c){setCam(c);redraw();}, cameraFor, viewBBox,
    project:ll=>proj(ll), invert:xy=>proj.invert(xy), visible, geoPath:path,
    refs:()=>refs, territoryParts, invalidate(){geomCache={};},
    countryAt:ll=>{const f=D().features.find(f=>d3.geoContains(f,ll));return f?f.properties.name:null;},
    countryNames:()=>[...DATA[50].byName.keys()].sort(), lod:()=>lod, kmPerPx, PRECISE_KM_PER_PX, lakeAt, lakeHas,
    smallPoly, fixWinding, colorOf, url
  };
  return api;
}
window.MapEngine={create};
})();
