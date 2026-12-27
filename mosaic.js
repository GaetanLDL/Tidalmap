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
// The manifest is kept for navigation. Only the viewport and a small
// look-ahead band own decoded grids. Queue visible tiles before neighbours.
let blockSources={},baseStep=8,targetStep;
const pending=new Set();
const frameIndex=step=>23+Math.log2(step);
function viewTiles(blocks,left,top,w,h){
 const margin=Math.max(200,Math.min(1500,.12*Math.min(w,h)));
 const visible=[],near=[];
 for(const [key,urls] of Object.entries(blocks)){
  const [x,y]=key.split(',').map(Number);
  const dx=Math.max(left-x*5000-5000,x*5000-left-w);
  const dy=Math.max(top-y*5000-5000,y*5000-top-h);
  const gap=Math.max(dx,dy);
  if(gap<margin)(gap<0?visible:near).push({key,urls})
 }
 return {visible,near,margin}
}
function selectTiles(left,top){
 const view=viewTiles(blockSources,left,top,width*scale,height*scale);
 const keep=new Set();
 for(const {key,urls} of [...view.visible,...view.near]){
  keep.add(key);
  if(!grid.has(key))grid.set(key,{1:[],2:[],urls})
 }
 for(const key of grid.keys())if(!keep.has(key))grid.delete(key);
 return view
}
async function overview(blocks){
 blockSources=blocks;detailErrors.clear();
 resize();
 baseStep=Math.max(8,resolution(scale));
 const left=cx-width*scale/2,top=cy-height*scale/2;
 const {visible,near}=selectTiles(left,top);
 const entries=visible.length?visible:near,failed=[];
 let next=0;
 async function load(){
  while(next<entries.length){
   const {key,urls}=entries[next++],group=grid.get(key);
   if(group[baseStep])continue;
   if(document.hidden)await whenVisible();
   $('progress').textContent='Vue d’ensemble · '+next+' / '+entries.length;
   const url=urls[frameIndex(baseStep)];
   try{group[baseStep]=await readBase(key,urls,baseStep)}
   catch(error){
    console.warn('Dalle indisponible',key,error);
    failed.push(key);detailErrors.add(url)
   }
  }
 }
 await Promise.all(Array.from({length:mobile?2:4},load));
 return failed
}
function pumpDetails(){
 if(document.hidden)return;
 for(const [url,item] of wanted){
  if(activeLoads>=(mobile?2:3))break;
  const {group,index,step,key}=item;
  if(pending.has(url)||detailErrors.has(url)||detailCache.has(url)||step>=8&&group[step])continue;
  pending.add(url);activeLoads++;
  const task=step>=8?readBase(key,group.urls,step):readGrid(url,step);
  task.then(tiles=>{
   if(wanted.get(url)?.group!==group)return;
   if(step===1){
    const tile=tiles[0];
    group[1][index]=tile;group[2][index]=coarsen(tile,1000)
   }else group[step]=tiles;
   if(step<8)detailCache.set(url,item);
   if(step===baseStep&&visibleGroups.includes(group))viewKey=''
  }).catch(()=>detailErrors.add(url)).finally(()=>{
   pending.delete(url);activeLoads--;pumpDetails();
   // Do not repaint the previous level for each of the 48 incoming tiles.
   if(!activeLoads||ready&&step>=8&&baseStep!==requestedBase&&
      visibleGroups.every(g=>g[requestedBase]))draw()
  })
 }
}
let visibleGroups=[],requestedBase,required=[];
function availableResolution(step,left,top){
 const capacity=mobile?16:64;
 const id=[left,top,width,height,scale,step,preview].join('/');
 if(id!==detailKey){
  detailKey=id;wanted=new Map();detailMessage='';targetStep=step;
  const {visible,near,margin}=selectTiles(left,top);
  visibleGroups=visible.map(({key})=>grid.get(key));
  requestedBase=Math.max(8,step);
  function queueBase(entries){
   const index=frameIndex(requestedBase);
   for(const {key,urls} of entries)wanted.set(urls[index],{key,group:grid.get(key),index,step:requestedBase})
  }
  queueBase(visible);
  const mask=coastalMask();
  function collect(size){
   const items=new Map();
   for(let y=Math.floor(top/size);y*size<top+height*scale;y++){
    for(let x=Math.floor(left/size);x*size<left+width*scale;x++){
     const bx=Math.floor(x*size/5000),by=Math.floor(y*size/5000);
     const group=grid.get(bx+','+by);
     if(!group)continue;
     if(mask&&size===1000&&!mask.details[(y+5)*10+x+10])continue;
     const index=size===5000?25:(y-5*by)*5+x-5*bx;
     const url=group.urls[index];
     if(url)items.set(url,{group,index,step:size===5000?4:1,x:x*size,y:y*size,size})
    }
   }
   return items
  }
  required=[];
  if(step<8&&!preview){
   let items=collect(step===4?5000:1000);
   if(items.size>capacity&&step<4){targetStep=4;items=collect(5000)}
   if(items.size>capacity)detailMessage='Zoomer pour les détails';
   else for(const [url,item] of items){wanted.set(url,item);required.push(url)}
  }
  queueBase(near);
  const groups=new Set(grid.values());
  let needed=required.length;
  for(const [url,item] of detailCache){
   if(wanted.get(url)?.group===item.group)continue;
   const {group,index,x,y,size}=item;
   if(step<8&&(preview||item.step===(targetStep===4?4:1))&&groups.has(group)&&needed<capacity&&x+size>left-margin&&y+size>top-margin&&
      x<left+width*scale+margin&&y<top+height*scale+margin){needed++;continue}
   if(index===25)delete group[4];
   else{delete group[1][index];delete group[2][index]}
   detailCache.delete(url)
  }
  // Release obsolete intermediate levels even during continuous zoom.
  for(const group of grid.values())for(const s of [8,16,32,64])
   if(s!==baseStep&&s!==requestedBase)delete group[s]
 }
 pumpDetails();
 if(visibleGroups.every(g=>g[requestedBase])){
  if(baseStep!==requestedBase){
   for(const group of grid.values())delete group[baseStep];
   baseStep=requestedBase
  }
 }else if(visibleGroups.some(g=>detailErrors.has(g.urls[frameIndex(requestedBase)]))){
  detailMessage='Aperçu indisponible';
  if(!visibleGroups.some(g=>g[baseStep]))return requestedBase
 }
 if(!required.length)return baseStep;
 for(const url of required)if(!detailCache.has(url)){
  detailMessage=detailErrors.has(url)?'Détail indisponible':'Chargement du détail…';
  return baseStep
 }
 detailMessage='';return targetStep
}
