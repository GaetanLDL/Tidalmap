// make.py prepends the vendored Zstandard module. Limit output to the
// expected size even when a corrupt frame advertises a larger allocation.
let decoder;
async function initDecoder(){
 const embedded=/*BINARY*/null;
 const wasmBinary=embedded?Uint8Array.from(atob(embedded),c=>c.charCodeAt(0)):
  new Uint8Array(await (await fetch('zstd-028.wasm')).arrayBuffer());
 return createZstdModule({wasmBinary})
}
function decompress(mod,raw,length,variable=false){
 const src=mod._malloc(raw.length),dest=mod._malloc(length);
 try{
  if(!src||!dest)throw Error('Mémoire insuffisante');
  mod.HEAPU8.set(raw,src);
  const size=mod._ZSTD_decompress(dest,length,src,raw.length);
  if(size<0||size>length||(!variable&&size!==length))throw Error('Grille Zstandard invalide');
  return mod.HEAPU8.slice(dest,dest+size)
 }finally{mod._free(dest);mod._free(src)}
}
// Temporary square height buffers allow shading across 1 km boundaries.
// Only retained 8 m cells are transferred to the renderer.
function decodeGrid(a,n,step,packed=false){
 const side=8/step,cols=n/side,header=packed?cols*cols:0;
 const present=packed?a.subarray(0,header):null;
 if(packed)a=a.subarray(header);
 const m=a.length/4,z=new Uint16Array(n*n),r=new Uint16Array(n*n);
 if(packed){
  if(present.length!==header)throw Error('Masque tronqué');
  let cells=0;
  for(const flag of present){
   if(flag>1)throw Error('Masque invalide');
   cells+=flag
  }
  if(m!==cells*side*side)throw Error('Grille côtière invalide');
  z.fill(65535)
 }
 // Four byte planes, horizontal zigzag deltas reset at each row.
 let h=0,v=0,pos=0;
 for(let y=0;y<n;y++){
  if(!packed)h=v=0;
  for(let x=0;x<n;x++){
   if(packed&&!present[Math.floor(y/side)*cols+Math.floor(x/side)])continue;
   const i=y*n+x,d=a[pos]|a[pos+m]<<8,e=a[pos+2*m]|a[pos+3*m]<<8;
   pos++;
   z[i]=h+=(d>>>1)^-(d&1);
   v+=(e>>>1)^-(e&1);
   r[i]=v+Math.min(1201,Math.max(0,z[i]-32168))
  }
 }
 const k=step===1||step>8?n:n/5,tiles=[];
 for(let row=0;row<n;row+=k)for(let col=0;col<n;col+=k){
  let offsets=null,length=k*k;
  if(packed){
   const b=k/side;
   offsets=new Uint16Array(b*b);
   let count=0;
   for(let y=0;y<b;y++)for(let x=0;x<b;x++){
    offsets[y*b+x]=present[(row/side+y)*cols+col/side+x]?count++:65535
   }
   length=count*side*side;
   if(!length||length===k*k)offsets=null
  }
  const tile=new Uint8ClampedArray(length*4),spill=new Uint16Array(length);
  tiles.push({tile,spill,offsets});
  if(!length)continue;
  for(let y=row;y<row+k;y++)for(let x=col;x<col+k;x++){
   const u0=x-col,v0=y-row;
   let p=v0*k+u0;
   if(offsets){
    const patch=offsets[Math.floor(v0/side)*(k/side)+Math.floor(u0/side)];
    if(patch===65535)continue;
    p=(patch*side+v0%side)*side+u0%side
   }
   const i=y*n+x,l=z[x?i-1:i],u=z[y?i-n:i],b=z[y<n-1?i+n:i],h=z[x<n-1?i+1:i];
   tile[p*4]=z[i]>>>8;tile[p*4+1]=z[i]&255;tile[p*4+3]=255;spill[p]=r[i];
   if(Math.max(l,u,b,h,z[i])===65535){tile[4*p+2]=128;continue}
   const dx=(h-l)/((x&&x<n-1?200:100)*step),dy=(b-u)/((y&&y<n-1?200:100)*step);
   tile[4*p+2]=128*Math.min(1.42,Math.max(.38,(1+.75*dx+.9*dy)/Math.sqrt(1+dx*dx+dy*dy)))
  }
 }
 return tiles
}
self.onmessage=async({data:{id,raw,step,packed}})=>{
 try{
  const n=step===1?1000:Math.ceil(5000/step);
  decoder??=initDecoder().catch(e=>{decoder=null;throw e});
  const mod=await decoder;
  if(typeof raw==='string')raw=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
  const header=step>8?Math.ceil(625*625/8):0;
  const limit=header+4*n*n+(packed?(n*step/8)**2:0);
  const data=decompress(mod,raw,limit,packed);
  const tiles=decodeGrid(data.subarray(header),n,step,packed);
  if(header)tiles[0].coverage=data.slice(0,header);
  self.postMessage({id,tiles},tiles.flatMap(({tile,spill,offsets,coverage})=>
   [tile,spill,offsets,coverage].filter(Boolean).map(a=>a.buffer)))
 }catch(error){self.postMessage({id,error:String(error)})}
};
