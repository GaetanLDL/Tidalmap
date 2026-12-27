// Screen-space tiles. Thresholds, colours and the physical grid are unchanged.
const side=32;
let regions,previousTide,previousPools,previousMin,previousStyle;
function indexRegions(){
 const nx=Math.ceil(width/side),ny=Math.ceil(height/side);
 const blocks=Array.from({length:nx*ny},()=>({first:1201,low:1201,high:0}));
 // Samples are in scan order. Index the first sample in each row segment.
 const offsets=new Uint32Array(height*nx+1);
 let next=0;
 for(let k=0;k<count;k++){
  const p=addresses[k],y=Math.floor(p/width),x=Math.floor((p-y*width)/side);
  const b=blocks[Math.floor(y/side)*nx+x],s=spills[k];
  while(next<=y*nx+x)offsets[next++]=k;
  if(s<b.first)b.first=s;
  if(s>0&&s>(samples[k]&65535)-32168){
   b.low=Math.min(b.low,s);b.high=Math.max(b.high,s)
  }
 }
 offsets.fill(count,next);
 regions={nx,ny,blocks,offsets};
 previousStyle=null
}
function changes(retained,minimum,style){
 const {nx,ny,blocks}=regions,tide=field?field.maximum:level*100+600;
 const full=style!==previousStyle;
 const changed=new Int32Array(1202);
 for(let s=1;s<=1200;s++){
  const diff=previousMin!==minimum||!Object.is(retained?.[s],previousPools?.[s]);
  changed[s+1]=changed[s]+Number(diff)
 }
 const dirty=new Uint8Array(blocks.length);
 // Expand beyond changed tiles for the neighbouring shoreline samples.
 const halo=Math.ceil(Math.ceil(metres/scale+1)/side);
 for(let i=0;i<blocks.length&&!full;i++){
  const b=blocks[i];
  const seaChanged=(field||tide!==previousTide)&&b.first<=Math.max(tide,previousTide);
  if(!seaChanged&&!(b.high&&(field||changed[b.high+1]!==changed[b.low])))continue;
  const x=i%nx,y=Math.floor(i/nx);
  for(let row=Math.max(0,y-halo);row<=Math.min(ny-1,y+halo);row++)
   dirty.fill(1,row*nx+Math.max(0,x-halo),row*nx+Math.min(nx,x+halo+1))
 }
 previousTide=tide;previousPools=retained;previousMin=minimum;previousStyle=style;
 if(full)return null;
 const runs=[];
 for(let y=0;y<ny;y++)for(let x=0;x<nx;){
  if(!dirty[y*nx+x]){x++;continue}
  const start=x++;
  while(x<nx&&dirty[y*nx+x])x++;
  runs.push([start*side,y*side,Math.min(width,x*side),Math.min(height,(y+1)*side)])
 }
 return runs
}
function cpuFrame(runs,retained,minimum,left,top){
 if(!runs)paintTide(img.data,true,retained,minimum);
 else{
  const {offsets,nx}=regions;
  for(const [x,y,right,bottom] of runs)for(let row=y;row<bottom;row++){
   const k=row*nx;
   paintTide(img.data,false,retained,minimum,offsets[k+x/side],offsets[k+Math.ceil(right/side)])
  }
 }
 return preview?img:shoreline(left,top,runs)
}
