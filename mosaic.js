// Terrain rasters stack terrain above the corresponding spill thresholds.
const detailCache=new Map(),detailErrors=new Set();
let wanted=new Map(),activeLoads=0,detailKey='',detailMessage='';
function unpack(ctx,x,y,n,offset){
 const tile=ctx.getImageData(x,y,n,n).data;
 const pixels=ctx.getImageData(x,y+offset,n,n).data;
 tile.spill=new Uint16Array(n*n);
 for(let i=0;i<n*n;i++)tile.spill[i]=pixels[i*4+1]*256+pixels[i*4+2];
 return tile
}
async function rasterContext(url){
 const image=await loadRaster(url);
 const buf=document.createElement('canvas');
 buf.width=image.naturalWidth;buf.height=image.naturalHeight;
 const ctx=buf.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(image,0,0);image.removeAttribute('src');
 return ctx
}
function splitBlock(ctx,n){
 return Array.from({length:25},(_,i)=>unpack(ctx,i%5*n,Math.floor(i/5)*n,n,5*n))
}
async function overview(blocks){
 const entries=Object.entries(blocks),failed=[];
 let count=0;
 for(const [key,urls] of entries){
  count++;
  if(grid.has(key))continue;
  if(document.hidden)await whenVisible();
  $('progress').textContent='Vue d’ensemble · '+count+' / '+entries.length;
  if(!urls[25].endsWith('.js')&&navigator.onLine===false){failed.push(key);continue}
  let ctx;
  try{
   ctx=await rasterContext(urls[mobile?26:25]);
   const n=mobile?125:250;
   if(ctx.canvas.width!==5*n||ctx.canvas.height!==10*n)throw new Error('Dimensions de grille invalides');
   const tiles=splitBlock(ctx,n);
   grid.set(key,{1:[],2:[],4:mobile?[]:tiles,8:mobile?tiles:tiles.map(t=>coarsen(t,250)),urls})
  }catch(error){
   console.warn('Dalle indisponible',key,error);
   failed.push(key)
  }finally{if(ctx)ctx.canvas.width=0}
 }
 return failed
}
const pending=new Set();
function pumpDetails(){
 if(document.hidden)return;
 for(const [url,item] of wanted){
  if(activeLoads>=(mobile?2:3))break;
  if(pending.has(url)||detailErrors.has(url)||detailCache.has(url))continue;
  const {group,index}=item;
  pending.add(url);activeLoads++;
  rasterContext(url).then(ctx=>{
   if(wanted.has(url)){
    if(index===25)group[4]=splitBlock(ctx,250);
    else{
     const tile=unpack(ctx,0,0,1000,1000);
     group[1][index]=tile;group[2][index]=coarsen(tile,1000);
    }
    detailCache.set(url,item)
   }
   ctx.canvas.width=0
  }).catch(()=>detailErrors.add(url)).finally(()=>{
   pending.delete(url);activeLoads--;pumpDetails();
   if(!activeLoads)draw()
  })
 }
}
// Keep a complete overview while the next level loads.
let targetStep;
function availableResolution(step,left,top){
 const base=mobile?8:4,capacity=mobile?16:64;
 const id=[left,top,width,height,scale,step,preview].join('/');
 if(id!==detailKey){
  detailKey=id;wanted=new Map();detailMessage='';targetStep=step;
  function collect(size){
   for(let y=Math.floor(top/size);y*size<top+height*scale;y++){
    for(let x=Math.floor(left/size);x*size<left+width*scale;x++){
     const bx=Math.floor(x*size/5000),by=Math.floor(y*size/5000);
     const group=grid.get(bx+','+by);
     if(!group)continue;
     const index=size===5000?25:(y-5*by)*5+x-5*bx;
     wanted.set(group.urls[index],{group,index})
    }
   }
  }
  if(step<base&&!preview){
   collect(step===4?5000:1000);
   if(mobile&&wanted.size>capacity&&step<4){
    wanted.clear();targetStep=4;collect(5000)
   }
   if(wanted.size>capacity){wanted.clear();detailMessage='Zoomer pour les détails'}
   let needed=wanted.size;
   for(const url of detailCache.keys())if(!wanted.has(url))needed++;
   for(const [url,{group,index}] of detailCache){
    if(needed<=capacity)break;
    if(wanted.has(url))continue;
    if(index===25)group[4]=[];
    else{delete group[1][index];delete group[2][index]}
    detailCache.delete(url);needed--
   }
  }
 }
 if(step>=base)return step;
 if(preview||!wanted.size)return base;
 pumpDetails();
 for(const url of wanted.keys())if(!detailCache.has(url)){
  detailMessage=detailErrors.has(url)?'Détail indisponible':'Chargement du détail…';
  return base
 }
 detailMessage='';return targetStep
}
