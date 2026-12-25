// make.py prepends the vendored Zstandard module. Limit output to the
// expected size even when a corrupt frame advertises a larger allocation.
let decoder;
async function initDecoder(){
 const embedded=/*BINARY*/null;
 const wasmBinary=embedded?Uint8Array.from(atob(embedded),c=>c.charCodeAt(0)):
  new Uint8Array(await (await fetch('zstd-028.wasm')).arrayBuffer());
 return createZstdModule({wasmBinary})
}
function decompress(mod,raw,length){
 const src=mod._malloc(raw.length),dest=mod._malloc(length);
 try{
  if(!src||!dest)throw Error('Mémoire insuffisante');
  mod.HEAPU8.set(raw,src);
  const size=mod._ZSTD_decompress(dest,length,src,raw.length);
  if(size!==length)throw Error('Grille Zstandard invalide');
  return mod.HEAPU8.slice(dest,dest+length)
 }finally{mod._free(dest);mod._free(src)}
}
function decodeGrid(a,n,step){
 const m=n*n,z=new Uint16Array(m),r=new Uint16Array(m);
 // Four byte planes, horizontal zigzag deltas reset at each row.
 for(let i=0;i<m;){
  let h=0,v=0;
  for(let j=0;j<n;j++,i++){
   const d=a[i]|a[i+m]<<8,e=a[i+2*m]|a[i+3*m]<<8;
   z[i]=h+=(d>>>1)^-(d&1);
   v+=(e>>>1)^-(e&1);
   r[i]=v+Math.min(1201,Math.max(0,z[i]-32168))
  }
 }
 const k=step===1?n:n/5,tiles=[];
 for(let row=0;row<n;row+=k)for(let col=0;col<n;col+=k){
  const tile=new Uint8ClampedArray(k*k*4),spill=new Uint16Array(k*k);
  tiles.push({tile,spill});
  for(let y=row,p=0;y<row+k;y++)for(let x=col;x<col+k;x++,p++){
   const i=y*n+x,l=z[x?i-1:i],u=z[y?i-n:i],b=z[y<n-1?i+n:i],h=z[x<n-1?i+1:i];
   tile[p*4]=z[i]>>>8;tile[p*4+1]=z[i]&255;tile[p*4+3]=255;spill[p]=r[i];
   if(Math.max(l,u,b,h,z[i])===65535){tile[4*p+2]=128;continue}
   const dx=(h-l)/((x&&x<n-1?200:100)*step),dy=(b-u)/((y&&y<n-1?200:100)*step);
   tile[4*p+2]=128*Math.min(1.42,Math.max(.38,(1+.75*dx+.9*dy)/Math.sqrt(1+dx*dx+dy*dy)))
  }
 }
 return tiles
}
self.onmessage=async({data:{id,raw,step}})=>{
 try{
  const n=step===1?1000:5000/step;
  decoder??=initDecoder().catch(e=>{decoder=null;throw e});
  const mod=await decoder;
  if(typeof raw==='string')raw=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
  const tiles=decodeGrid(decompress(mod,raw,4*n*n),n,step);
  self.postMessage({id,tiles},tiles.flatMap(({tile,spill})=>[tile.buffer,spill.buffer]))
 }catch(error){self.postMessage({id,error:String(error)})}
};
