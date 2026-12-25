// Pleubian rasters stack terrain above the corresponding spill thresholds.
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
async function overview(blocks){
 let count=0;
 for(const [key,urls] of Object.entries(blocks)){
  if(document.hidden)await whenVisible();
  const ctx=await rasterContext(urls[25]);
  const tiles=Array.from({length:25},(_,i)=>unpack(ctx,i%5*250,Math.floor(i/5)*250,250,1250));
  grid.set(key,{1:[],2:[],4:tiles,8:tiles.map(t=>coarsen(t,250)),urls});
  ctx.canvas.width=0;
  $('progress').textContent='Vue d’ensemble · '+(++count)+' / '+Object.keys(blocks).length
 }
}
const pending=new Set();
function pumpDetails(){
 if(document.hidden)return;
 for(const [url,item] of wanted){
  if(activeLoads>=3)break;
  if(pending.has(url)||detailErrors.has(url)||detailCache.has(url))continue;
  const {group,index}=item;
  pending.add(url);activeLoads++;
  rasterContext(url).then(ctx=>{
   if(wanted.has(url)){
    const tile=unpack(ctx,0,0,1000,1000);
    group[1][index]=tile;group[2][index]=coarsen(tile,1000);
    detailCache.set(url,item)
   }
   ctx.canvas.width=0
  }).catch(()=>detailErrors.add(url)).finally(()=>{
   pending.delete(url);activeLoads--;pumpDetails();
   if(!activeLoads)draw()
  })
 }
}
// Keep the complete 4 m view until every visible detailed grid is ready.
function availableResolution(step,left,top){
 const id=[left,top,width,height,scale,step,preview].join('/');
 if(id!==detailKey){
  detailKey=id;wanted=new Map();detailMessage='';
  if(step<4&&!preview){
   for(let y=Math.floor(top/1000);y*1000<top+height*scale;y++){
    for(let x=Math.floor(left/1000);x*1000<left+width*scale;x++){
     const bx=Math.floor(x/5),by=Math.floor(y/5);
     const group=grid.get(bx+','+by);
     if(!group)continue;
     const index=(y-5*by)*5+x-5*bx;
     wanted.set(group.urls[index],{group,index})
    }
   }
   if(wanted.size>64){wanted.clear();detailMessage='Zoomer pour les détails'}
   let needed=wanted.size;
   for(const url of detailCache.keys())if(!wanted.has(url))needed++;
   for(const [url,{group,index}] of detailCache){
    if(needed<=64)break;
    if(wanted.has(url))continue;
    delete group[1][index];delete group[2][index];detailCache.delete(url);needed--
   }
  }
 }
 if(step>=4)return step;
 if(preview||!wanted.size)return 4;
 pumpDetails();
 for(const url of wanted.keys())if(!detailCache.has(url)){
  detailMessage=detailErrors.has(url)?'Détail indisponible':'Chargement du détail…';
  return 4
 }
 detailMessage='';return step
}
