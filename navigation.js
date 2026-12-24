const panel=canvas.parentElement, pointers=new Map(), photos=new Map();
let fitNorth=true;
let width=1200,height=1200, scale=1, preview=false, settle;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
// Estimate the pixel budget from measured render time. Resize in steps to
// avoid reallocating the canvas on every frame or every small wheel movement.
const targetFPS=()=>Number($('fps').value)||30;
const period=()=>1000/targetFPS();
let panBudget=600*600,panCost=0,panResize=0;
let overBudget=0,underBudget=0;
let budget=1152*1152,averageCost=0,lastPaint=0,sampleStart=0,paintCount=0,measured=0,lastResize=0;
function edgeLimit(w,h){
 const cap=Number($('limit').value)||1920;
 if(!$('auto').checked)return cap;
 const aspect=Math.max(w,h)/Math.min(w,h);
 // Each source cell is one metre. Allow oversampling for smooth panning.
 const detail=Math.max(480,Math.ceil(span*aspect*1.25/32)*32);
 const screen=Math.ceil(Math.max(w,h)*(globalThis.devicePixelRatio||1)/32)*32;
 const limit=Math.min(cap,detail,Math.max(480,screen));
 if(!preview&&!timer)return limit;
 return Math.min(limit,Math.max(320,Math.round(Math.sqrt((preview?panBudget:budget)*aspect)/32)*32))
}
function adapt(ms,now){
 if(!preview&&!timer||!$('auto').checked||ms<=0)return;
 const cost=ms/(width*height);
 if(preview){
  panCost=panCost?panCost*.75+cost*.25:cost;
  if(now-panResize>320){panBudget=clamp(period()*.75/panCost,320*320,2048*2048);panResize=now}
  return
 }
 // Resize only under sustained pressure or sustained headroom. A single
 // slow frame should never trigger another expensive viewport rebuild.
 const dt=period();
 averageCost=averageCost?averageCost*.9+cost*.1:cost;
 overBudget=ms>dt*.9?overBudget+1:Math.max(0,overBudget-1);
 underBudget=ms<dt*.50?underBudget+1:0;
 if(now-lastResize<1500)return;
 const ideal=dt*.73/averageCost;
 if((overBudget>=6&&ideal<budget*.84)||(underBudget>=24&&ideal>budget*1.35)){
  budget=clamp(clamp(ideal,budget*.5,budget*1.65),320*320,2048*2048);
  lastResize=now;overBudget=underBudget=0
 }
}
function report(start,initial=false){
 const now=performance.now();
 if(!lastPaint||now-lastPaint>800||(!preview&&!timer)){
  sampleStart=now;paintCount=0;measured=0
 }else if(++paintCount && now-sampleStart>=500){
  measured=1000*paintCount/(now-sampleStart);sampleStart=now;paintCount=0
 }
 lastPaint=now;
 if(!initial)adapt(now-start,now);
 const rate=timer||preview?(measured?measured.toFixed(1)+' FPS':'… FPS'):'';
 $('stats').textContent=width+' × '+height+' px · '+metres+' m · '+engine+(rate?' · '+rate:'');
}
function settings(){
 $('goal').textContent=targetFPS()+' FPS';
 $('cap').textContent=($('auto').checked?'Maximum':'Résolution fixe')+' · '+$('limit').value+' px';
 measured=0;lastPaint=0;lastResize=0;draw()
}
for(const id of ['auto','limit','fps'])$(id).oninput=settings;
settings();
function resize(){
 const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
 if(fitNorth)span=5000*Math.min(w,h)/w;
 const factor=edgeLimit(w,h)/Math.max(w,h);
 const W=Math.round(w*factor),H=Math.round(h*factor);
 if(W!==width||H!==height){
  canvas.width=width=W;canvas.height=height=H;
  img=ctx.createImageData(W,H)
 }
 // Fit the surveyed width and anchor its north edge until the first pan or zoom.
 if(fitNorth){
  scale=5000/width;span=scale*Math.min(width,height);
  cx=2500;cy=scale*height/2
 }else scale=span/Math.min(width,height);
 cx=clamp(cx,-5000,10000);cy=clamp(cy,-5000,10000)
}
function move(){
 fitNorth=false;
 preview=true;clearTimeout(settle);draw();
 settle=setTimeout(()=>{preview=false;draw()},130)
}
function point(e){
 const b=canvas.getBoundingClientRect(),d=Math.min(b.width,b.height);
 return [(e.clientX-b.left-b.width/2)/d,(e.clientY-b.top-b.height/2)/d]
}
function zoom(f,[x,y]=[0,0]){
 const next=clamp(span*f,120,15000);
 cx+=x*(span-next);cy+=y*(span-next);span=next;move()
}
canvas.onwheel=e=>{
 e.preventDefault();
 const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?500:1);
 zoom(Math.exp(clamp(pixels*(e.ctrlKey ? .009 : .002),-.45,.45)),point(e))
};
canvas.ondblclick=e=>zoom(e.shiftKey?2:.5,point(e));
function gesture(){
 const [a,b]=pointers.values();
 if(!b)return [...a,0];
 return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]
}
canvas.onpointerdown=e=>{
 if(e.button!==0)return;
 pointers.set(e.pointerId,point(e));canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing'
};
canvas.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return;
 const [x,y,d]=gesture();pointers.set(e.pointerId,point(e));
 const [u,v,r]=gesture(),next=d&&r?clamp(span*d/r,120,15000):span;
 cx+=x*span-u*next;cy+=y*span-v*next;span=next;move()
};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
 pointers.delete(e.pointerId);if(!pointers.size)canvas.style.cursor='grab'
};
const timeline=$('timeline');
let hideTimeline;
function revealTimeline(){
 if(!document.fullscreenElement&&!panel.classList.contains('expanded'))return;
 timeline.classList.add('visible');
 clearTimeout(hideTimeline);
 hideTimeline=setTimeout(()=>timeline.classList.remove('visible'),2600)
}
panel.addEventListener('pointermove',revealTimeline);
panel.addEventListener('pointerdown',revealTimeline);
timeline.onpointerdown=e=>{e.stopPropagation();clearTimeout(hideTimeline)};
timeline.onpointerup=timeline.onpointercancel=revealTimeline;
timeline.onkeydown=e=>{
 if(e.key==='f'||e.key==='Escape')$('scrub').blur()
};
function screenState(){
 const full=!!document.fullscreenElement||panel.classList.contains('expanded');
 if(full)revealTimeline();else timeline.classList.remove('visible');
 $('screen').textContent=full?'↙ Quitter':'⛶ Plein écran';draw()
}
$('screen').onclick=async()=>{
 if(document.fullscreenElement)await document.exitFullscreen();
 else if(panel.classList.contains('expanded'))panel.classList.remove('expanded');
 else try{await panel.requestFullscreen()}catch{panel.classList.add('expanded')}
 screenState()
};
document.addEventListener('fullscreenchange',screenState);
new ResizeObserver(draw).observe(panel);
document.addEventListener('keydown',e=>{
 if(e.key===' '){
  if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.target.isContentEditable)return;
  if(e.target.matches('textarea,select,input:not([type="range"])'))return;
  e.preventDefault();
  if(!e.repeat)togglePlayback();
  return
 }
 if(e.key==='Escape'){panel.classList.remove('expanded');screenState()}
 if(['INPUT','SELECT'].includes(e.target.tagName)&&!(e.target===$('scrub')&&e.key==='f'))return;
 const n=span*.1,actions={ArrowLeft:()=>cx-=n,ArrowRight:()=>cx+=n,ArrowDown:()=>cy+=n,ArrowUp:()=>cy-=n,
 '+':()=>zoom(.8),'=':()=>zoom(.8),'-':()=>zoom(1.25),f:()=>$('screen').click()};
 if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]();if(e.key.startsWith('Arrow'))move()}
});
$('opacity').oninput=()=>{
 $('opacityText').textContent=$('opacity').value+' %';draw()
};
function photo(x,y,size=2500,plan=false){
 const key=(plan?'plan/'+size+'/':'')+x+','+y;
 if(photos.has(key)){
  const cached=photos.get(key);
  photos.delete(key);photos.set(key,cached);
  return cached
 }
 if(preview)return;
 const west=220000+x*size,north=6880000-y*size;
 const image=new Image();
 if(photos.size>=64)photos.delete(photos.keys().next().value);
 photos.set(key,image);
 image.onload=draw;image.onerror=()=>{if(photos.get(key)===image)photos.set(key,null);draw()};
 image.src='https://data.geopf.fr/wms-r/ows?'+new URLSearchParams({
  SERVICE:'WMS',VERSION:'1.3.0',REQUEST:'GetMap',LAYERS:plan?'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2':'ORTHOIMAGERY.ORTHOPHOTOS',
  STYLES:'',CRS:'EPSG:2154',BBOX:[west,north-size,west+size,north].join(','),
  FORMAT:plan?'image/png':'image/jpeg',WIDTH:1024,HEIGHT:1024
 });
 return image
}
function surroundings(left,top){
 let outside=false,failed=false,shown=false;
 for(let y=-2;y<4;y++)for(let x=-2;x<4;x++){

  const u=(x*2500-left)/scale,v=(y*2500-top)/scale,d=2500/scale;
  if(u>=width||v>=height||u+d<=0||v+d<=0)continue;
  const inside=grid.has(Math.floor(x/2)+','+Math.floor(y/2));
  if(inside&&$('missing').checked)continue;
  outside=true;
  const im=photo(x,y);
  if(im===null)failed=true;
  if(im?.naturalWidth){
   ctx.save();
   if(inside)ctx.globalCompositeOperation='destination-over';
   const x0=Math.round(u),y0=Math.round(v);
   ctx.drawImage(im,x0,y0,Math.round(u+d)-x0,Math.round(v+d)-y0);
   ctx.restore();
   shown=true
  }
 }
 if(!$('missing').checked){
  ctx.save();
  ctx.globalCompositeOperation='destination-over';
  ctx.fillStyle='#3b434c';
  ctx.fillRect(0,0,width,height);
  ctx.restore()
 }
 const credits=[];
 if(shown)credits.push('Photos hors simulation');
 if(failed)credits.push('Photos indisponibles');
 if(outside&&!shown&&!failed)credits.push('Chargement des photos…');
 const alpha=Number($('opacity').value)/100;
 if(alpha>0){
  const size=scale<.8?625:scale<1.6?1250:scale<4?2500:5000;
  let loaded=false,error=false;
  ctx.save();ctx.clip(planClip);ctx.globalAlpha=alpha;
  for(let y=Math.floor(top/size);y*size<top+height*scale;y++){
   for(let x=Math.floor(left/size);x*size<left+width*scale;x++){
    const im=photo(x,y,size,true);
    if(im===null)error=true;
    if(!im?.naturalWidth)continue;
    const u=Math.round((x*size-left)/scale),v=Math.round((y*size-top)/scale);
    ctx.drawImage(im,u,v,Math.round(((x+1)*size-left)/scale)-u,Math.round(((y+1)*size-top)/scale)-v);
    loaded=true
   }
  }
  ctx.restore();
  if(loaded)credits.push('Plan IGN');
  if(error)credits.push('Plan indisponible');
  else if(!loaded)credits.push('Chargement du plan…')
 }
 $('pageCredit').textContent=$('credit').textContent=credits.length?'© IGN · '+credits.join(' · '):''
}
$('nativeGrid').onchange=draw;
canvas.onmouseleave=()=>{$('alt').textContent=''};
canvas.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'||pointers.size){$('alt').textContent='';return}
 const [x,y]=point(e),z=elevation(cx+x*span,cy+y*span);
 $('alt').textContent=z===null?'':('Terrain · '+z.toFixed(2).replace('.',',')+' m')
});
