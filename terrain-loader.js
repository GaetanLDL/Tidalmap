let terrainWorker,workId=0;
const workQueue=new Map();
function decodeTerrain(raw,step,packed=false){
 if(!terrainWorker){
  const embedded=/*WORKER*/null;
  const src=embedded?URL.createObjectURL(new Blob([embedded],{type:'text/javascript'})):'terrain-worker-v4.js';
  try{terrainWorker=new Worker(src)}finally{if(embedded)URL.revokeObjectURL(src)}
  terrainWorker.onmessage=({data:{id,tiles,error}})=>{
   const task=workQueue.get(id);
   workQueue.delete(id);
   if(error)task.reject(Error(error));
   else task.resolve(tiles.map(({tile,spill,offsets,coverage})=>{if(coverage)tile.coverage=coverage;tile.spill=spill;if(offsets)tile.offsets=offsets;return tile}))
  };
  terrainWorker.onerror=()=>{
   terrainWorker.terminate();terrainWorker=null;
   for(const task of workQueue.values())task.reject(Error('Décodeur indisponible'));
   workQueue.clear()
  }
 }
 return new Promise((resolve,reject)=>{
  const id=++workId;
  workQueue.set(id,{resolve,reject});
  terrainWorker.postMessage({id,raw,step,packed},typeof raw==='string'?[]:[raw.buffer])
 })
}
async function terrainBytes(url){
 let source=url;
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),30000);
 try{
  try{source=await cachedTerrain(url)}catch{}
  const response=await fetch(source,{signal:controller.signal});
  if(!response.ok)throw Error('HTTP '+response.status);
  return new Uint8Array(await response.arrayBuffer())
 }finally{
  clearTimeout(timeout);
  if(source.startsWith('blob:'))URL.revokeObjectURL(source)
 }
}
async function readGrid(url,step){
 const packed=url.endsWith('.coast.zst')||url.endsWith('.coast.zst.js');
 if(url.endsWith('.zst.js')){
  const script=document.createElement('script');
  script.src=url;
  try{
   await new Promise((ok,fail)=>{script.onload=ok;script.onerror=fail;document.head.append(script)});
   return decodeTerrain(script.terrain,step,packed)
  }finally{script.remove()}
 }
 if(packed||step>8)return decodeTerrain(await terrainBytes(url),step,packed);
 if(url.endsWith('.zst')){
  const png=url.slice(0,-4)+'.png';
  // During the two Pages deployments the catalogue can still list PNGs.
  const base=url.slice(0,url.indexOf('/tiles/')+7);
  terrainCatalog??=openTerrainCache(base);
  const catalog=await terrainCatalog;
  const legacy=catalog?.hashes[png.slice(base.length)];
  if(!legacy){
   try{return await decodeTerrain(await terrainBytes(url),step)}
   catch(error){
    if(catalog?.hashes[url.slice(base.length)]){
     console.warn(error);
     return decodeTerrain(await terrainBytes(url+'?retry='+Date.now()),step)
    }
   }
  }
  try{return await readGrid(png,step)}
  catch{return decodeTerrain(await terrainBytes(url),step)}
 }
 const ctx=await rasterContext(url);
 try{
  const n=step===1?1000:5000/step;
  if(ctx.canvas.width!==n||ctx.canvas.height!==2*n)throw Error('Dimensions de grille invalides');
  return step===1?[unpack(ctx,0,0,n,n)]:splitBlock(ctx,n/5)
 }finally{ctx.canvas.width=0}
}
