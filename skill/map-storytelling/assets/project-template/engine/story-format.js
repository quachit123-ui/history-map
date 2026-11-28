/* Định dạng story.json cho dễ đọc / dễ so sánh trên GitHub (dùng chung cho Studio và tools/). */
(function(root){
  const isPair=x=>Array.isArray(x)&&x.length===2&&typeof x[0]==='number'&&typeof x[1]==='number';
  function fmt(v,ind){
    if(Array.isArray(v)){
      const one=JSON.stringify(v);
      if(v.every(isPair)||(one.length<=100&&!one.includes('{')))return one;
      return '[\n'+v.map(x=>ind+'  '+fmt(x,ind+'  ')).join(',\n')+'\n'+ind+']';
    }
    if(v&&typeof v==='object'){
      const keys=Object.keys(v).filter(k=>v[k]!==undefined&&!k.startsWith('_'));
      const one=JSON.stringify(Object.fromEntries(keys.map(k=>[k,v[k]])));
      if(one.length<=90)return one;
      return '{\n'+keys.map(k=>ind+'  '+JSON.stringify(k)+': '+fmt(v[k],ind+'  ')).join(',\n')+'\n'+ind+'}';
    }
    return JSON.stringify(v);
  }
  const formatStory=o=>fmt(o,'')+'\n';
  if(typeof module!=='undefined')module.exports={formatStory}; else root.formatStory=formatStory;
})(this);
