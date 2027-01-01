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
const [areaWest,areaNorth,areaSize,areaHeight]=views[activeView];
const areaEast=areaWest+areaSize,areaSouth=areaNorth+areaHeight;
function resize(){
 const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
 const [west,north,extent,fitHeight=0]=views[activeView];
 if(fitNorth)span=extent*Math.min(w,h)/w;
 const factor=edgeLimit(w,h)/Math.max(w,h);
 const W=Math.round(w*factor),H=Math.round(h*factor);
 if(W!==width||H!==height){
  canvas.width=width=W;canvas.height=height=H;
  img=ctx.createImageData(W,H)
 }
 // Fit the surveyed width and anchor its north edge until the first pan or zoom.
 if(fitNorth){
  scale=Math.max(extent/width,fitHeight/height);span=scale*Math.min(width,height);
  cx=west+extent/2;cy=north+(fitHeight||scale*height)/2
 }else scale=span/Math.min(width,height);
 // On tall screens the centre can lie beyond the last tile when fitting the width.
 const maxY=mobile||fitNorth?Math.max(areaSouth,north+scale*height/2):areaSouth;
 cx=clamp(cx,areaWest,areaEast);cy=clamp(cy,areaNorth,maxY)
}
// Keep the expensive terrain render out of the entire drag. Fill newly
// exposed edges from cached orthophotos only, without starting any requests.
let paintedView=null, translated=false, panBackdrop;
function panEdges(v,px){
 if(!panBackdrop){
  panBackdrop=document.createElement('canvas');
  panBackdrop.className='panBackdrop';
  panBackdrop.setAttribute('aria-hidden','true');
  canvas.after(panBackdrop)
 }
 const ratio=Math.min(1,600/Math.max(v.w,v.h));
 const w=Math.round(v.w*ratio),h=Math.round(v.h*ratio);
 if(panBackdrop.width!==w||panBackdrop.height!==h){
  panBackdrop.width=w;panBackdrop.height=h
 }
 const c=panBackdrop.getContext('2d');
 c.fillStyle=offshoreFill;c.fillRect(0,0,w,h);
 // Paint the finest available photos last.
 for(const size of [10000,5000,2500])for(const [key,im] of photos){
  if(!im?.width||!key.startsWith(size+'/'))continue;
  const [x,y]=key.split('/')[1].split(',').map(Number);
  const k=px*ratio,u=w/2+(x*size-cx)*k,t=h/2+(y*size-cy)*k,d=size*k;
  if(u<w&&t<h&&u+d>0&&t+d>0)c.drawImage(im,u,t,d,d)
 }
 panBackdrop.hidden=false
}
function reusePanFrame(){
 const v=paintedView;
 if(preview&&pointers.size===1&&v&&span===v.span&&
    canvas.clientWidth===v.w&&canvas.clientHeight===v.h){
  cx=clamp(cx,areaWest,areaEast);
  cy=clamp(cy,areaNorth,mobile?Math.max(areaSouth,areaNorth+scale*height/2):areaSouth);
  const px=Math.min(v.w,v.h)/span,dx=(v.x-cx)*px,dy=(v.y-cy)*px;
  panEdges(v,px);
  panel.style.setProperty('--pan-offset',dx+'px '+dy+'px');
  translated=true;
  return true
 }
 if(translated){
  panel.style.removeProperty('--pan-offset');
  panBackdrop.hidden=true;
  translated=false
 }
 return false
}
function finishPan(){
 if(preview){clearTimeout(settle);preview=false;draw()}
}
function move(){
 fitNorth=false;
 preview=true;clearTimeout(settle);draw();
 if(pointers.size===1&&paintedView?.span===span)return;
 settle=setTimeout(()=>{preview=false;draw()},130)
}
function point(e){
 const b=(translated?panel:canvas).getBoundingClientRect(),d=Math.min(b.width,b.height);
 return [(e.clientX-b.left-b.width/2)/d,(e.clientY-b.top-b.height/2)/d]
}
function zoom(f,[x,y]=[0,0]){
 const next=clamp(span*f,120,60000);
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
 tapStart=!pointers.size?[e.clientX,e.clientY]:null;
 pointers.set(e.pointerId,point(e));canvas.setPointerCapture(e.pointerId);clearProbe();
 if(e.pointerType==='mouse')canvas.dataset.pan='pressed'
};
canvas.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return;
 const [x,y,d]=gesture();pointers.set(e.pointerId,point(e));
 if(e.pointerType==='mouse'&&canvas.dataset.pan==='pressed'){
  const [nx,ny]=pointers.get(e.pointerId);
  if(nx!==x||ny!==y)canvas.dataset.pan='moving'
 }
 const [u,v,r]=gesture(),next=d&&r?clamp(span*d/r,120,60000):span;
 cx+=x*span-u*next;cy+=y*span-v*next;span=next;move()
};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
 if(!pointers.delete(e.pointerId))return;
 if(!pointers.size)finishPan();
 if(tapStart&&e.type==='pointerup'&&Math.hypot(e.clientX-tapStart[0],e.clientY-tapStart[1])<8){
  if(marineMode())selectMarinePoint(...point(e));
  if(e.pointerType==='touch'){probe=point(e);updateProbe()}
 }
 if(e.pointerType!=='mouse')return;
 delete canvas.dataset.pan;
 if(e.type==='pointerup'&&!pointers.size&&canvas.matches(':hover')){
  probe=point(e);updateProbe()
 }
};
window.addEventListener('blur',()=>{
 pointers.clear();finishPan();delete canvas.dataset.pan;clearProbe()
});
const timeline=$('timeline');
timeline.onkeydown=e=>{
 if(e.key==='f'||e.key==='Escape')$('scrub').blur()
};
const nativePanel=()=>document.fullscreenElement||document.webkitFullscreenElement;
$('nativeScreenRow').hidden=!mobile||!(panel.requestFullscreen||panel.webkitRequestFullscreen);
const fadeInfo=$('fadeInfo');
let fadeEnabled=true,fadeTimer,fullView=false;
try{fadeEnabled=localStorage.getItem('tidalmap.fadeInfo')!=='0'}catch{}
function revealInfo(){
 clearTimeout(fadeTimer);
 panel.classList.remove('infoHidden');
 if(fullView&&fadeEnabled)fadeTimer=setTimeout(()=>{
  if(!panel.querySelector(':active:is(button,input)'))panel.classList.add('infoHidden')
 },1000)
}
fadeInfo.checked=fadeEnabled;
fadeInfo.onchange=()=>{
 fadeEnabled=fadeInfo.checked;
 try{localStorage.setItem('tidalmap.fadeInfo',fadeEnabled?'1':'0')}catch{}
 revealInfo()
};
for(const type of ['pointermove','pointerdown','pointerup','pointercancel','wheel','focusin']){
 panel.addEventListener(type,()=>{if(fullView&&fadeEnabled)revealInfo()},{passive:true,capture:true})
}
document.addEventListener('keydown',()=>{if(fullView&&fadeEnabled)revealInfo()},true);
function screenState(){
 panel.classList.toggle('webkitFull',document.webkitFullscreenElement===panel);
 const full=!!nativePanel()||panel.classList.contains('expanded');
 fullView=full;revealInfo();
 $('screen').textContent=full?'×':(mobile?'⛶':'⛶ Plein écran');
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
 if((e.code!=='Space'&&e.key!==' ')||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
 // Reserve Space before the focused control can activate or scroll.
 e.preventDefault();
 e.stopPropagation();
 if(!e.repeat)togglePlayback()
},true);
document.addEventListener('keydown',e=>{
 if(e.target===$('openOverview'))return;
 if(e.key==='Escape'){panel.classList.remove('expanded');screenState()}
 if(['INPUT','SELECT'].includes(e.target.tagName)&&!(e.target===$('scrub')&&e.key==='f'))return;
 const n=span*.1,actions={ArrowLeft:()=>cx-=n,ArrowRight:()=>cx+=n,ArrowDown:()=>cy+=n,ArrowUp:()=>cy-=n,
 '+':()=>zoom(.8),'=':()=>zoom(.8),'-':()=>zoom(1.25),f:()=>$('screen').click()};
 if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&Object.prototype.hasOwnProperty.call(actions,e.key)){e.preventDefault();actions[e.key]();if(e.key.startsWith('Arrow'))move()}
});
/*PLAN*/
// Mean RGB sampled on IGN orthophotos over Litto3D depths below −4 m IGN69.
// Use a fixed colour per area to avoid seams between neighbouring WMS images.
const offshoreRGB=[45,66,78];
const offshoreFill='rgb('+offshoreRGB.join(',')+')';
function fillPhotoGaps(data,w,h){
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
   data[p+3]=fill?0:255
  }
  if(fill)changed=true
 }
 for(let x=0;x<w;x++){patch(x);patch((h-1)*w+x)}
 for(let y=1;y<h-1;y++){patch(y*w);patch(y*w+w-1)}
 if(!changed)return false;
 // The JPEG boundary around the white offshore mask contains mixed pixels.
 // Grow only from confirmed gaps, then feather into the original water.
 // Leave these gaps transparent until all visible photos are assembled.
 let end=0;
 for(let i=0;i<w*h;i++){
  if(data[4*i+3]!==0)continue;
  if((i>=w&&data[4*(i-w)+3]===255)||(i+w<w*h&&data[4*(i+w)+3]===255)||
     (i%w&&data[4*i-1]===255)||(i%w!==w-1&&data[4*i+7]===255))queue[end++]=i
 }
 let head=0;
 const radius=Math.min(24,Math.floor(Math.min(w,h)/40));
 for(let d=1;d<=radius&&head<end;d++){
  const stop=end,t=Math.max(0,(d-2)/Math.max(1,radius-1)),keep=t*t*(3-2*t);
  function blend(i){
   const p=i*4;
   if(data[p+3]!==255)return;
   data[p+3]=Math.min(254,Math.round(255*keep));
   queue[end++]=i
  }
  while(head<stop){
   const i=queue[head++];
   if(i>=w)blend(i-w);
   if(i+w<w*h)blend(i+w);
   if(i%w)blend(i-1);
   if(i%w!==w-1)blend(i+1)
  }
 }

 return true
}
function preparePhoto(image){
 const w=image.naturalWidth,h=image.naturalHeight;
 const surface=document.createElement('canvas');
 surface.width=w;surface.height=h;
 const context=surface.getContext('2d',{willReadFrequently:true});
 context.drawImage(image,0,0);
 const pixels=context.getImageData(0,0,w,h);
 if(!fillPhotoGaps(pixels.data,w,h)){surface.width=0;return image}
 context.putImageData(pixels,0,0);
 return surface
}
let photoRevision=0,photoCache;
function photo(x,y,size=2500){
 const key=size+'/'+x+','+y;
 if(photos.has(key)){
  const cached=photos.get(key);
  photos.delete(key);photos.set(key,cached);
  return cached
 }
 if(preview)return;
 const west=zoneWest+x*size,north=zoneNorth-y*size;
 const image=new Image();
 image.crossOrigin="anonymous";
 if(photos.size>=64)photos.delete(photos.keys().next().value);
 photos.set(key,image);
 image.onload=()=>{
  if(photos.get(key)!==image)return;
  photoRevision++;
  try{photos.set(key,preparePhoto(image))}
  catch(error){console.warn('Photo IGN conservée sans correction',error)}
  draw()
 };
 image.onerror=()=>{if(photos.get(key)===image)photos.set(key,null);photoRevision++;draw()};
 image.src='https://data.geopf.fr/wms-r/ows?'+new URLSearchParams({
  SERVICE:'WMS',VERSION:'1.3.0',REQUEST:'GetMap',LAYERS:'ORTHOIMAGERY.ORTHOPHOTOS',
  STYLES:'',CRS:'EPSG:2154',BBOX:[west,north-size,west+size,north].join(','),
  FORMAT:'image/jpeg',WIDTH:1024,HEIGHT:1024
 });
 return image
}
// Extrapolate the colour of the nearest photographed water across the whole
// mosaic, so the join can cross a WMS tile edge. Work on a small grid only.
function extendSea(data,w,h,rgb){
 let src=data,dst=new Uint8ClampedArray(data.length);
 const gaps=new Uint32Array(w*h);let count=0;
 for(let p=0;p<data.length;p+=4){
  const r=data[p],g=data[p+1],b=data[p+2];
  // Reject land, bright surf and JPEG fringes.
  if(data[p+3]>16&&r<110&&g<155&&b<175&&g>r+3&&b>r+5&&b>=g-14){
   data[p+3]=255
  }else{
   data[p]=rgb[0];data[p+1]=rgb[1];data[p+2]=rgb[2];data[p+3]=0;
   gaps[count++]=p
  }
 }
 dst.set(src);
 const stride=w*4;
 for(let pass=0;pass<20;pass++){
  for(let i=0;i<count;i++){
   const p=gaps[i],x=p%stride;
   const l=x?p-4:p,r=x+4<stride?p+4:p,u=p>=stride?p-stride:p,d=p+stride<src.length?p+stride:p;
   const weight=src[l+3]+src[r+3]+src[u+3]+src[d+3];
   if(!weight)continue;
   for(let c=0;c<3;c++){
    const v=(src[l+c]*src[l+3]+src[r+c]*src[r+3]+src[u+c]*src[u+3]+src[d+c]*src[d+3])/weight;
    dst[p+c]=v
   }
   dst[p+3]=Math.max(src[l+3],src[r+3],src[u+3],src[d+3])-13
  }
  const swap=src;src=dst;dst=swap
 }
 // Fade the extension smoothly with distance rather than ending it abruptly.
 for(let i=0;i<count;i++){
  const p=gaps[i],t=Math.min(1,data[p+3]/230);
  data[p+3]=255*t*t*(3-2*t)
 }
}
let seaGrid;
function paintSea(ctx){
 seaGrid??=document.createElement('canvas');
 const step=preview?12:6,w=Math.ceil(width/step),h=Math.ceil(height/step);
 seaGrid.width=w;seaGrid.height=h;
 const small=seaGrid.getContext('2d',{willReadFrequently:true});
 small.drawImage(ctx.canvas,0,0,w,h);
 const pixels=small.getImageData(0,0,w,h);
 extendSea(pixels.data,w,h,offshoreRGB);
 small.putImageData(pixels,0,0);
 ctx.drawImage(seaGrid,0,0,width,height)
}
function paintBackground(ctx,left,top){
 let outside=false,failed=false,shown=false;
 // At overview scale one orthophoto per 5 km block keeps the visible
 // imagery and plan within the cache, even when all blocks are shown.
 const sizePhoto=Math.max(width,height)*scale>30000?10000:Math.max(width,height)*scale>12500?5000:2500;
 const first=areaWest/sizePhoto,end=areaSouth/sizePhoto;
 const south=end;
 for(let y=areaNorth/sizePhoto;y<south;y++)for(let x=first;x<areaEast/sizePhoto;x++){
  const u=(x*sizePhoto-left)/scale,v=(y*sizePhoto-top)/scale,d=sizePhoto/scale;
  if(u>=width||v>=height||u+d<=0||v+d<=0)continue;
  outside=true;
  const im=photo(x,y,sizePhoto);
  if(im===null)failed=true;
  if(im?.width){
   ctx.save();
   ctx.globalCompositeOperation='destination-over';
   const x0=Math.round(u),y0=Math.round(v);
   ctx.drawImage(im,x0,y0,Math.round(u+d)-x0,Math.round(v+d)-y0);
   ctx.restore();
   shown=true
  }
 }
 {
  ctx.save();
  ctx.globalCompositeOperation='destination-over';
  if(shown)paintSea(ctx);
  ctx.fillStyle=offshoreFill;
  ctx.fillRect(0,0,width,height);
  ctx.restore()
 }
 const credits=[];
 if(shown)credits.push('Photos hors simulation');
 if(failed)credits.push('Photos indisponibles');
 if(outside&&!shown&&!failed)credits.push('Chargement des photos…');
 return credits
}
const renderLayers={};
function setLayer(name,image,z){
 const old=renderLayers[name];
 if(image===old)return;
 old?.remove();
 renderLayers[name]=image;
 if(image){
  image.className='renderLayer';image.style.zIndex=z;
  image.setAttribute('aria-hidden','true');
  canvas.after(image)
 }
}
function surroundings(left,top){
 const key=[left,top,width,height,scale,photoRevision,activeView,preview].join('/');
 if(photoCache?.key!==key){
  const image=photoCache?.image||document.createElement('canvas');
  if(image.width!==width)image.width=width;
  if(image.height!==height)image.height=height;
  const background=image.getContext('2d');
  background.clearRect(0,0,width,height);
  photoCache={key,image,credits:paintBackground(background,left,top)}
 }
 setLayer('photo',photoCache.image,-3);
 const credits=photoCache.credits.slice();
 const plan=$('plan').checked&&drawPlan(credits);
 setLayer('plan',plan?planFrame:null,-1);
 const sourceNotes=credits.length?['© IGN · '+credits.join(' · ')]:[];
 if(riverData&&($('riverOsm').checked||($('osmFeed').checked&&($('riverTrace').checked||$('riverFill').checked)))){
  sourceNotes.push('© contributeurs OpenStreetMap · ODbL')
 }
 const label=sourceNotes.join(' · ');
 if($('pageCredit').textContent!==label)$('pageCredit').textContent=label
}
$('nativeGrid').onchange=draw;
// Normal speed of the sea-level contour. Elevations and vertical rate
// use centimetres, so dividing by a gradient in cm/m gives metres/hour.
function shorelineSpeed(x,y,step,sea,rate,radius,sample=terrainAt){
 if(sea===null||!Number.isFinite(rate))return null;
 const h=600+100*sea;
 let best=radius*radius,result=null;
 const x0=(Math.floor(x/step)+.5)*step,y0=(Math.floor(y/step)+.5)*step;
 const n=Math.ceil(radius/step),size=2*n+1;
 const cells=Array.from({length:size*size},(_,i)=>
  sample(x0+(i%size-n)*step,y0+(Math.floor(i/size)-n)*step));
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const k=j*size+i,a=cells[k];
  if(!a||a.z>=h||a.sill>h)continue;
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
   if(i+dx<0||i+dx>=size||j+dy<0||j+dy>=size)continue;
   const b=cells[k+dx+dy*size];
   if(!b||b.z<h)continue;
   const f=(h-a.z)/(b.z-a.z);
   const d2=(x0+(i-n+dx*f)*step-x)**2+(y0+(j-n+dy*f)*step-y)**2;
   if(d2>best)continue;
   // Interpolate the transverse central difference at the crossing.
   const t=dx?size:1;
   if(dx?(j===0||j===size-1):(i===0||i===size-1))continue;
   const l=k+dx+dy*size;
   if(!cells[k+t]||!cells[k-t]||!cells[l+t]||!cells[l-t])continue;
   const cross=((1-f)*(cells[k+t].z-cells[k-t].z)+f*(cells[l+t].z-cells[l-t].z))/2;
   best=d2;
   result=Math.abs(rate)*step/Math.hypot(b.z-a.z,cross)
  }
 }
 return result
}
let verticalRate=null,tapStart=null;
let probe=null,probePools=null,probeMinimum=0;
function clearProbe(){
 probe=null;$('alt').textContent=''
}
function updateProbe(){
 if(!probe)return;
 const [x,y]=probe,cell=terrainAt(cx+x*span,cy+y*span);
 let text='';
 if(cell){
  const format=m=>m.toFixed(2).replace('.',',')+' m';
  const local=localWater(cx+x*span,cy+y*span,cell);
  const depth=local?.depth??waterDepth(cell,level,probePools,probeMinimum);
  text='Terrain · '+format((cell.z-600)/100)+' · Hauteur d’eau · '+(depth===null?'—':format(depth))
  if(local)text+='\nMarée locale · '+format(local.sea)+' IGN69';
  if(local?.range!=null)text+='\nMarnage max · '+format(local.range);
  const radius=clamp(10*span/Math.min(canvas.clientWidth,canvas.clientHeight),metres,6*metres);
  const velocity=$('speedCoast').checked?
   nearestSpeed(width/2+x*span/scale,height/2+y*span/scale,radius/scale):
   shorelineSpeed(cx+x*span,cy+y*span,metres,local?.sea??level,local?.rate??verticalRate,radius);
  if(velocity!==null)text+='\nLigne d’eau · ≈ '+velocity.toLocaleString('fr',{maximumFractionDigits:1})+' m/h'
 }
 if(marineMode()&&field){
  const sample=marinePoint(cx+x*span,cy+y*span);
  text=sample?sample.borrowed?'Interpolation extrapolée':$('phaseMap').checked?'M2 · '+phaseText(sample.delay):'Distance pondérée · '+pathLength(sample.distance):''
 }
 if($('alt').textContent!==text)$('alt').textContent=text
}
canvas.onpointerleave=e=>{if(e.pointerType!=='touch')clearProbe()};
canvas.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'||pointers.size)return clearProbe();
 probe=point(e);updateProbe()
});

// Keep labels in CSS pixels, independent of the terrain rendering resolution.
let tileView='';
$('tileGrid').onchange=draw;
function updateTileGrid(left,top){
 const layer=$('tileLayer'),enabled=$('tileGrid').checked;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 const key=[enabled,left,top,scale,width,height,w,h,activeView].join('/');
 if(tileView===key)return;
 tileView=key;
 layer.hidden=!enabled;
 if(!enabled)return;
 const sx=w/(width*scale),sy=h/(height*scale);
 const boxes=[];
 for(const id of Object.keys(blockSources)){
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

// WGS84 to Lambert-93 (EPSG:2154), independent of the optional IGN layer.
function lambert93(lat,lon){
 const e=.0818191910428158,n=.725607765053267,s=Math.sin(lat*Math.PI/180);
 const r=11754255.426096*Math.exp(-n*(Math.atanh(s)-e*Math.atanh(e*s)));
 const angle=n*(lon-3)*Math.PI/180;
 return [700000+r*Math.sin(angle),12655612.049876-r*Math.cos(angle)]
}
const locateButton=$('locate'),marker=$('gpsMarker');
let tracking=null,fix=null,gpsTimeout;
function gpsNotice(message){
 clearTimeout(gpsTimeout);
 $('gpsMessage').textContent=message;
 if(message)gpsTimeout=setTimeout(()=>{$('gpsMessage').textContent=''},6000)
}
function stopLocation(message=''){
 if(tracking)navigator.geolocation.clearWatch(tracking.id);
 tracking=fix=null;
 marker.hidden=true;
 locateButton.setAttribute('aria-pressed','false');
 locateButton.title='Ma position';
 gpsNotice(message)
}
function placeLocation(left,top){
 if(!fix||tracking.lost)return;
 const w=width*scale,h=height*scale;
 Object.assign(marker.style,{left:100*(fix.x-left)/w+'%',top:100*(fix.y-top)/h+'%',
  width:200*fix.radius/w+'%',height:200*fix.radius/h+'%'});
 marker.hidden=false
}
locateButton.onclick=()=>{
 if(tracking)return stopLocation();
 if(!ready)return gpsNotice('Carte en cours de chargement…');
 if(!navigator.geolocation)return gpsNotice('Localisation indisponible dans ce navigateur.');
 const session=tracking={};
 locateButton.setAttribute('aria-pressed','true');
 locateButton.title='Arrêter la localisation';
 gpsNotice('Recherche de votre position…');
 try{
  session.id=navigator.geolocation.watchPosition(({coords})=>{
   if(tracking!==session)return;
   const [east,north]=lambert93(coords.latitude,coords.longitude);
   const x=east-zoneWest,y=zoneNorth-north,radius=coords.accuracy;
   if(!blockSources[Math.floor(x/5000)+','+Math.floor(y/5000)])
    return stopLocation('Votre position est hors de la zone sélectionnée.');
   if(session.lost){session.lost=false;gpsNotice("")}
   if(!fix){
    fitNorth=false;cx=x;cy=y;span=Math.min(span,Math.max(800,6*radius));
    gpsNotice('Précision estimée ± '+Math.ceil(radius)+' m');
    draw()
   }
   fix={x,y,radius};
   placeLocation(cx-width*scale/2,cy-height*scale/2)
  },error=>{
   if(tracking!==session)return;
   if(error.code===2&&fix){
    session.lost=true;
    marker.hidden=true;
    gpsNotice('Signal perdu. Recherche en cours…');
    return
   }
   stopLocation(error.code===1?'Accès à la position refusé.':
    error.code===3?'Délai de localisation dépassé.':'Position indisponible.')
  },{enableHighAccuracy:true,timeout:20000,maximumAge:5000})
 }catch{stopLocation('Localisation indisponible.')}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopLocation()});
window.addEventListener('pagehide',()=>stopLocation());
