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
 $('stats').textContent=width+' × '+height+' px · '+metres+' m · '+engine+(rate?' · '+rate:'')+(detailMessage?' · '+detailMessage:'');
}
function settings(){
 $('goal').textContent=targetFPS()+' FPS';
 $('cap').textContent=($('auto').checked?'Maximum':'Résolution fixe')+' · '+$('limit').value+' px';
 measured=0;lastPaint=0;lastResize=0;draw()
}
for(const id of ['auto','limit','fps'])$(id).oninput=settings;
settings();
const areaMin=isPleubian?views.pleubian[0]:-5000;
const areaMax=isPleubian?areaMin+views.pleubian[2]:10000;
function resize(){
 const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
 const [west,north,extent]=views[activeView];
 if(fitNorth)span=extent*Math.min(w,h)/w;
 const factor=edgeLimit(w,h)/Math.max(w,h);
 const W=Math.round(w*factor),H=Math.round(h*factor);
 if(W!==width||H!==height){
  canvas.width=width=W;canvas.height=height=H;
  img=ctx.createImageData(W,H)
 }
 // Fit the surveyed width and anchor its north edge until the first pan or zoom.
 if(fitNorth){
  scale=extent/width;span=scale*Math.min(width,height);
  cx=west+extent/2;cy=north+scale*height/2
 }else scale=span/Math.min(width,height);
 // On tall screens the centre can lie beyond the last tile when fitting the width.
 const maxY=mobile?Math.max(areaMax,areaMin+scale*height/2):areaMax;
 cx=clamp(cx,areaMin,areaMax);cy=clamp(cy,areaMin,maxY)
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
 const next=clamp(span*f,120,isPleubian?30000:15000);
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
 const [u,v,r]=gesture(),next=d&&r?clamp(span*d/r,120,isPleubian?30000:15000):span;
 cx+=x*span-u*next;cy+=y*span-v*next;span=next;move()
};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
 pointers.delete(e.pointerId);if(!pointers.size)canvas.style.cursor='grab'
};
const timeline=$('timeline');
timeline.onkeydown=e=>{
 if(e.key==='f'||e.key==='Escape')$('scrub').blur()
};
const nativePanel=()=>document.fullscreenElement||document.webkitFullscreenElement;
$('nativeScreenRow').hidden=!mobile||!(panel.requestFullscreen||panel.webkitRequestFullscreen);
function screenState(){
 panel.classList.toggle('webkitFull',document.webkitFullscreenElement===panel);
 const full=!!nativePanel()||panel.classList.contains('expanded');
 $('screen').textContent=full?(mobile?'×':'↙ Quitter'):(mobile?'⛶':'⛶ Plein écran');
 $('screen').setAttribute('aria-label',full?'Quitter le plein écran':'Plein écran');
 draw()
}
$('screen').onclick=async()=>{
 if(nativePanel()){
  const exit=document.exitFullscreen||document.webkitExitFullscreen;
  if(exit)await exit.call(document)
 }else if(panel.classList.contains('expanded')){
  panel.classList.remove('expanded')
 }else if(mobile&&!$('nativeScreen').checked){
  panel.classList.add('expanded')
 }else{
  try{
   if(panel.requestFullscreen)await panel.requestFullscreen(mobile?{navigationUI:'hide'}:undefined);
   else if(panel.webkitRequestFullscreen)panel.webkitRequestFullscreen();
   else panel.classList.add('expanded')
  }catch{panel.classList.add('expanded')}
 }
 screenState()
};
document.addEventListener('fullscreenchange',screenState);
document.addEventListener('webkitfullscreenchange',screenState);
panel.addEventListener('webkitfullscreenerror',()=>{
 if(!nativePanel()){panel.classList.add('expanded');screenState()}
});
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
 if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&Object.prototype.hasOwnProperty.call(actions,e.key)){e.preventDefault();actions[e.key]();if(e.key.startsWith('Arrow'))move()}
});
$('opacity').oninput=()=>{
 $('opacityText').textContent=$('opacity').value+' %';draw()
};
// Mean RGB sampled on IGN orthophotos over Litto3D depths below −4 m IGN69.
// Use a fixed colour per area to avoid seams between neighbouring WMS images.
const offshoreRGB=isPleubian?[45,66,78]:[44,65,75];
const offshoreFill='rgb('+offshoreRGB.join(',')+')';
function fillPhotoGaps(data,w,h,rgb){
 // IGN returns opaque white offshore. Require a large edge-connected patch
 // with a pure white core, preserving isolated highlights and pale beaches.
 let queue,changed=false;
 function enqueue(i,end){
  const p=i*4;
  if(data[p+3]!==255||data[p]<244||data[p+1]<244||data[p+2]<244)return end;
  if(!queue)queue=new Int32Array(w*h);
  queue[end]=i;data[p+3]=254;
  return end+1
 }
 function patch(start){
  let end=enqueue(start,0),white=0;
  if(!end)return;
  for(let j=0;j<end;j++){
   const i=queue[j],p=i*4;
   if(data[p]===255&&data[p+1]===255&&data[p+2]===255)white++;
   if(i>=w)end=enqueue(i-w,end);
   if(i+w<w*h)end=enqueue(i+w,end);
   if(i%w)end=enqueue(i-1,end);
   if(i%w!==w-1)end=enqueue(i+1,end)
  }
  const fill=end>=256&&white>=32;
  for(let j=0;j<end;j++){
   const p=queue[j]*4;
   if(fill){data[p]=rgb[0];data[p+1]=rgb[1];data[p+2]=rgb[2]}
   data[p+3]=255
  }
  if(fill)changed=true
 }
 for(let x=0;x<w;x++){patch(x);patch((h-1)*w+x)}
 for(let y=1;y<h-1;y++){patch(y*w);patch(y*w+w-1)}
 return changed
}
function preparePhoto(image){
 const w=image.naturalWidth,h=image.naturalHeight;
 const surface=document.createElement('canvas');
 surface.width=w;surface.height=h;
 const context=surface.getContext('2d',{willReadFrequently:true});
 context.drawImage(image,0,0);
 const pixels=context.getImageData(0,0,w,h);
 if(!fillPhotoGaps(pixels.data,w,h,offshoreRGB)){surface.width=0;return image}
 context.putImageData(pixels,0,0);
 return surface
}
function photo(x,y,size=2500,plan=false){
 const key=(plan?'plan/':'photo/')+size+'/'+x+','+y;
 if(photos.has(key)){
  const cached=photos.get(key);
  photos.delete(key);photos.set(key,cached);
  return cached
 }
 if(preview)return;
 const west=zoneWest+x*size,north=zoneNorth-y*size;
 const image=new Image();
 if(!plan)image.crossOrigin="anonymous";
 if(photos.size>=64)photos.delete(photos.keys().next().value);
 photos.set(key,image);
 image.onload=()=>{
  if(photos.get(key)!==image)return;
  if(!plan){
   try{photos.set(key,preparePhoto(image))}
   catch(error){console.warn('Photo IGN conservée sans correction',error)}
  }
  draw()
 };
 image.onerror=()=>{if(photos.get(key)===image)photos.set(key,null);draw()};
 image.src='https://data.geopf.fr/wms-r/ows?'+new URLSearchParams({
  SERVICE:'WMS',VERSION:'1.3.0',REQUEST:'GetMap',LAYERS:plan?'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2':'ORTHOIMAGERY.ORTHOPHOTOS',
  STYLES:'',CRS:'EPSG:2154',BBOX:[west,north-size,west+size,north].join(','),
  FORMAT:plan?'image/png':'image/jpeg',WIDTH:1024,HEIGHT:1024
 });
 return image
}
function surroundings(left,top){
 let outside=false,failed=false,shown=false;
 // At overview scale one orthophoto per 5 km block keeps the visible
 // imagery and plan within the cache, even when all 25 blocks are shown.
 const sizePhoto=isPleubian&&Math.max(width,height)*scale>12500?5000:2500;
 const first=areaMin/sizePhoto,end=areaMax/sizePhoto;
 const south=mobile&&height>width?Math.max(end,Math.min(end+(+$('opacity').value>0?2:6),Math.ceil((top+height*scale)/sizePhoto))):end;
 for(let y=first;y<south;y++)for(let x=first;x<end;x++){
  const u=(x*sizePhoto-left)/scale,v=(y*sizePhoto-top)/scale,d=sizePhoto/scale;
  if(u>=width||v>=height||u+d<=0||v+d<=0)continue;
  const inside=grid.has(Math.floor(x*sizePhoto/5000)+','+Math.floor(y*sizePhoto/5000));
  if(inside&&$('missing').checked)continue;
  outside=true;
  const im=photo(x,y,sizePhoto);
  if(im===null)failed=true;
  if(im?.width){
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
  ctx.fillStyle=offshoreFill;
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
  for(let y=Math.floor(Math.max(areaMin,top)/size);y*size<Math.min(areaMax,top+height*scale);y++){
   for(let x=Math.floor(Math.max(areaMin,left)/size);x*size<Math.min(areaMax,left+width*scale);x++){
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
 $('pageCredit').textContent=credits.length?'© IGN · '+credits.join(' · '):''
}
$('nativeGrid').onchange=draw;
canvas.onmouseleave=()=>{$('alt').textContent=''};
canvas.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'||pointers.size){$('alt').textContent='';return}
 const [x,y]=point(e),z=elevation(cx+x*span,cy+y*span);
 $('alt').textContent=z===null?'':('Terrain · '+z.toFixed(2).replace('.',',')+' m')
});

// Keep labels in CSS pixels, independent of the terrain rendering resolution.
let tileView='';
$('tileGrid').onchange=draw;
function updateTileGrid(left,top){
 const layer=$('tileLayer'),enabled=$('tileGrid').checked;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 const key=[enabled,left,top,scale,width,height,w,h,grid.size].join('/');
 if(tileView===key)return;
 tileView=key;
 layer.hidden=!enabled;
 if(!enabled)return;
 const sx=w/(width*scale),sy=h/(height*scale);
 const boxes=[];
 for(const id of grid.keys()){
  const [bx,by]=id.split(',').map(Number);
  const x=(bx*5000-left)*sx,y=(by*5000-top)*sy;
  const x0=Math.max(0,x),x1=Math.min(w,x+5000*sx);
  const y0=Math.max(0,y),y1=Math.min(h,y+5000*sy);
  if(x1<=x0||y1<=y0)continue;
  const box=document.createElement('div');
  box.style.cssText='left:'+x+'px;top:'+y+'px;width:'+5000*sx+'px;height:'+5000*sy+'px';
  const name=String(zoneWest/1000+5*bx).padStart(4,'0')+'_'+(zoneNorth/1000-5*by);
  const label=document.createElement('span');
  label.textContent=name;
  const minY=mobile?(x1>w-64?61:47):0;
  const labelY=Math.max(minY,y0+18,Math.min(y0+(y1-y0)/2,y0+72));
  label.style.left=((x0+x1)/2-x)+'px';
  label.style.top=(labelY-y)+'px';
  label.hidden=x1-x0<(w<600?57:85)||y1-y0<38||labelY>y1-8;
  box.append(label);boxes.push(box)
 }
 layer.replaceChildren(...boxes)
}
