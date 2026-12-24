const panel=canvas.parentElement, pointers=new Map(), photos=new Map();
let width=1200,height=1200, scale=1, preview=false, settle;
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 const factor=(preview?600:1440)/Math.max(w,h);
 const W=Math.round(w*factor),H=Math.round(h*factor);
 if(W!==width||H!==height){
  canvas.width=width=W;canvas.height=height=H;
  img=ctx.createImageData(W,H)
 }
 scale=span/Math.min(width,height);
 cx=clamp(cx,-5000,10000);cy=clamp(cy,-5000,10000)
}
function move(){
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
function center(x,y,s){cx=x;cy=y;span=s;move()}
$('whole').onclick=()=>center(2500,2500,5000);
$('island').onclick=()=>center(2970,930,1830);
$('around').onclick=()=>center(2500,2500,15000);
$('plus').onclick=()=>zoom(.75);$('minus').onclick=()=>zoom(4/3);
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
function screenState(){
 const full=!!document.fullscreenElement||panel.classList.contains('expanded');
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
 if(e.key==='Escape'){panel.classList.remove('expanded');screenState()}
 if(['INPUT','SELECT'].includes(e.target.tagName))return;
 const n=span*.1,actions={ArrowLeft:()=>cx-=n,ArrowRight:()=>cx+=n,ArrowDown:()=>cy+=n,ArrowUp:()=>cy-=n,
 '+':()=>zoom(.8),'=':()=>zoom(.8),'-':()=>zoom(1.25),Home:()=>$('whole').click(),f:()=>$('screen').click()};
 if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]();move()}
});
$('quick').onclick=()=>$('play').click();
$('zin').onclick=()=>$('plus').click();$('zout').onclick=()=>$('minus').click();
$('reset').onclick=()=>$('whole').click();
function photo(x,y){
 const key=x+','+y;
 if(photos.has(key))return photos.get(key);
 if(preview)return;
 const west=220000+x*2500,north=6880000-y*2500;
 const image=new Image();
 photos.set(key,image);
 image.onload=draw;image.onerror=()=>{photos.set(key,null);draw()};
 image.src='https://data.geopf.fr/wms-r/ows?'+new URLSearchParams({
  SERVICE:'WMS',VERSION:'1.3.0',REQUEST:'GetMap',LAYERS:'ORTHOIMAGERY.ORTHOPHOTOS',
  STYLES:'',CRS:'EPSG:2154',BBOX:[west,north-2500,west+2500,north].join(','),
  FORMAT:'image/jpeg',WIDTH:1024,HEIGHT:1024
 });
 return image
}
function surroundings(left,top){
 let outside=false,failed=false,shown=false;
 for(let y=-2;y<4;y++)for(let x=-2;x<4;x++){
  if(x>=0&&x<2&&y>=0&&y<2)continue;
  const u=(x*2500-left)/scale,v=(y*2500-top)/scale,d=2500/scale;
  if(u>=width||v>=height||u+d<=0||v+d<=0)continue;
  if(grid.has(Math.floor(x/2)+','+Math.floor(y/2)))continue;
  outside=true;
  const im=photo(x,y);
  if(im===null)failed=true;
  if(im?.naturalWidth){ctx.drawImage(im,Math.floor(u),Math.floor(v),Math.ceil(d)+1,Math.ceil(d)+1);shown=true}
 }
 $('credit').textContent=outside?((shown?'© IGN · photos hors simulation':'')+(failed?' · IGN indisponible':shown?'':'Chargement IGN…')):'';
}
