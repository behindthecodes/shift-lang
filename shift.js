// Shift compiler: .shift source -> HTML
function shiftCompile(src){
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  const unq=s=>s[0]==='"'?s.slice(1,-1).replace(/\\(["\\])/g,'$1'):s;
  const VOID=/^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
  const lines=src.replace(/\r/g,'').split('\n'), head=[], body=[], open=[];
  let title='Shift', swarm=false;
  const close=n=>{while(open.length&&open[open.length-1].n>=n){const o=open.pop();o.out.push('</'+o.tag+'>')}};
  for(let i=0;i<lines.length;i++){
    const line=lines[i].trim(); if(!line||line.startsWith('//'))continue;
    const n=lines[i].search(/\S/); close(n);
    if(line==='js'||line==='css'){
      const raw=[];
      while(i+1<lines.length&&(!lines[i+1].trim()||lines[i+1].search(/\S/)>n))raw.push(lines[++i]);
      if(line==='css')head.push('<style>'+raw.join('\n')+'</style>');
      else body.push('<script>'+raw.join('\n')+'</scr'+'ipt>');
      continue;
    }
    const t=line.match(/[^\s="]+=(?:"(?:\\.|[^"\\])*"|\S+)|"(?:\\.|[^"\\])*"|\S+/g);
    let h=t.shift();
    if(h[0]==='"'){body.push(esc(unq(h)));continue}
    if(h==='page'){title=unq(t[0]||'"Shift"');continue}
    if(h==='swarm'){swarm=true;body.push('<canvas data-swarm="'+(parseInt(t[0])||10000)+'" width="800" height="450" style="max-width:100%;background:#000"></canvas>');continue}
    const tag=h.match(/^[\w-]*/)[0]||'div', id=h.match(/#([\w-]+)/), cls=(h.match(/\.[\w-]+/g)||[]).map(c=>c.slice(1));
    let a=(id?' id="'+id[1]+'"':'')+(cls.length?' class="'+cls.join(' ')+'"':''), text='';
    for(const k of t){
      if(k[0]==='"'){text+=esc(unq(k));continue}
      const eq=k.indexOf('=');
      const name=(eq<0?k:k.slice(0,eq)).replace(/^@/,'on');
      a+=' '+name+(eq<0?'':'="'+esc(unq(k.slice(eq+1)))+'"');
    }
    const out=/^(meta|link|base)$/.test(tag)?head:body;
    out.push('<'+tag+a+'>'+text);
    if(!VOID.test(tag))open.push({n,tag,out});
  }
  close(0);
  if(swarm)body.push('<script>('+shiftSwarm.toString()+')()</scr'+'ipt>');
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title>'+head.join('')+'</head><body>'+body.join('')+'</body></html>';
}
// GPU particles: any number of points in one draw call
function shiftSwarm(){
  document.querySelectorAll('canvas[data-swarm]').forEach(c=>{
    const g=c.getContext('webgl'), N=+c.dataset.swarm, p=g.createProgram();
    [[g.VERTEX_SHADER,'attribute vec3 s;uniform float t;void main(){float a=s.x*6.283+t*(.1+s.z*.4);gl_Position=vec4(cos(a)*s.y,sin(a*1.3)*s.y,0,1);gl_PointSize=2.;}'],
     [g.FRAGMENT_SHADER,'void main(){gl_FragColor=vec4(.3,.9,1,1);}']].forEach(([type,code])=>{const s=g.createShader(type);g.shaderSource(s,code);g.compileShader(s);g.attachShader(p,s)});
    g.linkProgram(p);g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER,Float32Array.from({length:N*3},Math.random),g.STATIC_DRAW);
    g.enableVertexAttribArray(0);g.vertexAttribPointer(0,3,g.FLOAT,false,0,0);
    const u=g.getUniformLocation(p,'t');
    (function f(ms){g.uniform1f(u,(ms||0)/1000);g.clear(g.COLOR_BUFFER_BIT);g.drawArrays(g.POINTS,0,N);requestAnimationFrame(f)})();
  });
}
// Compressed single-file page that unpacks itself on open
async function shiftPack(html){
  const zip=new Blob([html]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes=new Uint8Array(await new Response(zip).arrayBuffer());
  let bin='';bytes.forEach(b=>bin+=String.fromCharCode(b));
  return '<meta charset="utf-8"><script>(async()=>{const b=Uint8Array.from(atob("'+btoa(bin)+'"),c=>c.charCodeAt(0));const h=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text();document.open();document.write(h);document.close()})()</scr'+'ipt>';
}
if(typeof module!=='undefined')module.exports={shiftCompile,shiftPack,shiftSwarm};
