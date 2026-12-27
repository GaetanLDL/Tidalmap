// One conditional catalog request per page. Cache only the grids actually viewed.
let terrainCatalog;
async function openTerrainCache(base){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),5000);
 try{
  const response=await fetch(new URL('../catalog.json',base),{cache:'no-cache',signal:controller.signal});
  if(!response.ok)return null;
  const hashes=await response.json();
  // The same compressed grid may occur in multiple coastal mosaics.
  const paths=new Map();
  for(const [path,hash] of Object.entries(hashes))if(!paths.has(hash))paths.set(hash,path);
  return {hashes,paths,cache:await caches.open('tidalmap-terrain-v1')}
 }catch{return null}
 finally{clearTimeout(timeout)}
}
async function rememberTerrain(cache,url,hash,blob){
 const bytes=await blob.arrayBuffer();
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==hash)return;
 await cache.put(url,new Response(blob,{headers:{'X-Terrain-Version':hash}}));
 // Bound persistent storage even when exploring the whole coast.
 const keys=await cache.keys();
 for(const key of keys.slice(0,Math.max(0,keys.length-96)))await cache.delete(key)
}
async function cachedTerrain(url){
 if(!window.isSecureContext||!url.includes('/tiles/'))return url;
 const base=url.slice(0,url.indexOf('/tiles/')+7);
 terrainCatalog??=openTerrainCache(base);
 const catalog=await terrainCatalog;
 if(!catalog)return url;
 const {cache,hashes}=catalog;
 const hash=hashes[url.slice(base.length)];
 if(!/^[a-f0-9]{64}$/.test(hash))return url;
 const key=base+catalog.paths.get(hash);
 const hit=await cache.match(key);
 if(hit?.headers.get('X-Terrain-Version')===hash)return URL.createObjectURL(await hit.blob());
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),25000);
 try{
  const response=await fetch(url+'?v='+hash,{signal:controller.signal});
  if(!response.ok)throw new Error('HTTP '+response.status);
  const blob=await response.blob();
  rememberTerrain(cache,key,hash,blob).catch(()=>{});
  return URL.createObjectURL(blob)
 }finally{clearTimeout(timeout)}
}
