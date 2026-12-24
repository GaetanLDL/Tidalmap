// RGB terrain tiles store offset centimetres in RG, hillshade in B.
// A sample and its spill threshold always travel together.
function coarsen(src,n){
 const dst=new Uint8ClampedArray(n*n);
 dst.spill=new Uint16Array(n*n/4);
 let out=0;
 for(let y=0;y<n;y+=2)for(let x=0;x<n;x+=2){
  const first=y*n+x;
  let sum=0,light=0,count=0;
  for(let i=0;i<4;i++){
   const p=(first+(i&1)+(i>>1)*n)*4;
   const z=src[p]*256+src[p+1];
   if(z===65535)continue;
   sum+=z;light+=src[p+2];count++;
  }
  if(count<2){dst[out]=dst[out+1]=255;out+=4;continue}
  // Use the real cell nearest the mean instead of inventing a sill by
  // averaging land and water. Average light to suppress distant speckle.
  let best=Infinity,chosen=0;
  for(let i=0;i<4;i++){
   const p=(first+(i&1)+(i>>1)*n)*4;
   const z=src[p]*256+src[p+1],distance=Math.abs(z*count-sum);
   if(z!==65535&&distance<best){best=distance;chosen=p}
  }
  dst[out]=src[chosen];dst[out+1]=src[chosen+1];
  dst[out+2]=light/count;dst[out+3]=src[chosen+3];
  dst.spill[out>>2]=src.spill[chosen>>2];out+=4
 }
 return dst
}
function pyramid(tiles){
 const levels={1:tiles};
 for(let metres=2;metres<=8;metres*=2){
  levels[metres]=levels[metres/2].map(tile=>coarsen(tile,2000/metres))
 }
 return levels
}
function resolution(mpp){
 return mpp>=8?8:mpp>=4?4:mpp>=2?2:1
}
function elevation(x,y){
 x=Math.floor(x);y=Math.floor(y);
 const bx=Math.floor(x/5000),by=Math.floor(y/5000);
 const group=grid.get(bx+','+by);
 if(!group)return null;
 x-=bx*5000;y-=by*5000;
 const t=group[1][Math.floor(y/1000)*5+Math.floor(x/1000)];
 const p=(y%1000*1000+x%1000)*4,z=t[p]*256+t[p+1];
 return z===65535?null:(z-32768)/100
}
// Interpolate the original colour stops directly at centimetre precision.
const dryColor=new Uint8ClampedArray(65536*3);
const altitudes=[-2000,-600,0,380,550,1000,1800,6000];
for(let code=0,i=1;code<65535;code++){
 const z=code-32768;
 while(i<altitudes.length-1&&z>altitudes[i])i++;
 const w=Math.min(1,Math.max(0,(z-altitudes[i-1])/(altitudes[i]-altitudes[i-1])));
 for(let ch=0;ch<3;ch++)dryColor[code*3+ch]=terrain[i-1][ch+1]*(1-w)+terrain[i][ch+1]*w
}
let viewKey='',samples,addresses,spills,count=0,lastSea=0,metres=1;
// Renote harmonic maximum, 2033-03-03 06:51:27 UTC (2020–2035).
// Spill values are centimetres above -6 m IGN69.
const highestTide=5.281555244647195;
let planClip;
function planThreshold(){
 return +$('opacity').value>0?Math.floor(600+100*Math.max(highestTide,level??0)):0
}
function sampleView(left,top,a){
 const threshold=planThreshold();
 planClip=threshold?new Path2D():null;
 const land=threshold?new Uint8Array(width):null;
 const total=width*height,n=1000/metres,highlight=$('missing').checked;
 shoreMask=new Uint8Array(total);
 if(!samples||samples.length<total){
  samples=new Uint32Array(total);addresses=new Uint32Array(total);spills=new Uint16Array(total)
 }
 count=0;
 const cols=new Int32Array(width);
 for(let i=0;i<width;i++)cols[i]=Math.floor((left+(i+.5)*scale)/metres);
 let p=0;
 for(let j=0;j<height;j++){
  const y=Math.floor((top+(j+.5)*scale)/metres),by=Math.floor(y/(5*n)),localY=y-by*5*n;
  const row=Math.floor(localY/n)*5,off=localY%n*n;
  let last=-99,block;
  if(land)land.fill(0);
  for(let i=0;i<width;i++){
   const raw=cols[i],bx=Math.floor(raw/(5*n)),x=raw-bx*5*n;
   if(bx!==last){last=bx;block=grid.get(bx+','+by)?.[metres]}
   if(!block){shoreMask[p>>2]=255;a[p++]=29;a[p++]=54;a[p++]=65;a[p++]=255;continue}
   const tile=block[row+Math.floor(x/n)],q=(off+x%n)*4;
   const z=tile[q]*256+tile[q+1],shade=tile[q+2];
   if(z===65535){
    shoreMask[p>>2]=255;
    a[p++]=highlight?255:59;
    a[p++]=highlight?255:67;
    a[p++]=highlight?255:76;
    a[p++]=highlight?255:0;continue
   }
   const sill=tile.spill[q>>2];
   if(land&&sill>threshold)land[i]=1;
   if(level!==null&&sill<=1200){
    samples[count]=z|(shade<<16);
    addresses[count]=p>>2;spills[count++]=sill;p+=4;continue
   }
   const c=z*3,l=shade/128;
   a[p++]=dryColor[c]*l;a[p++]=dryColor[c+1]*l;a[p++]=dryColor[c+2]*l;a[p++]=255
  }
  // Combine consecutive land pixels into one horizontal clip per run.
  if(land)for(let x=0;x<width;){
   if(!land[x]){x++;continue}
   const start=x++;
   while(x<width&&land[x])x++;
   planClip.rect(start,j,x-start,1)
  }
 }
}
function paintTide(a,fresh,retained,minimum){
 const tide=level*100+600,active=fresh?1200:Math.max(lastSea,tide)+5;
 lastSea=tide;
 for(let i=0;i<count;i++){
  const sample=samples[i],code=sample&65535,z=code-32168,sill=spills[i];
  if(sill>active&&sill<=z)continue;
  const l=((sample>>>16)&255)/128,p=addresses[i]*4,c=code*3;
  const held=retained&&sill>0&&sill-z>minimum&&retained[sill]-z>minimum+1e-8;
  const wet=held||tide>=sill;
  shoreMask[addresses[i]]=wet?254:0;
  if(!wet){
   a[p]=dryColor[c]*l;a[p+1]=dryColor[c+1]*l;a[p+2]=dryColor[c+2]*l
  }else{
   const depth=(held?retained[sill]:tide)-z;
   const d=Math.min(599,Math.max(0,depth*.2)),n=Math.floor(d);
   const from=water[n],to=water[n+1],wl=.55+.45*l,t=(d-n)*wl,f=wl-t;
   a[p]=from[0]*f+to[0]*t;
   a[p+1]=from[1]*f+to[1]*t;
   a[p+2]=from[2]*f+to[2]*t
  }
  a[p+3]=255
 }
}

// Antialias only mixed land/water neighborhoods. The original terrain pixels
// stay intact, so the filter never builds up across frames.
let shoreMask,shoreImage;
function rgb(src,i){const p=i*4;return src[p]|(src[p+1]<<8)|(src[p+2]<<16)}
function shoreline(){
 if(!shoreImage||shoreImage.width!==width||shoreImage.height!==height)
  shoreImage=ctx.createImageData(width,height);
 const src=img.data,dst=shoreImage.data,m=shoreMask;
 const outline=$('outline').checked;
 dst.set(src);
 // Filter only where the visible water coverage changes. The high bits of
 // each rolling column sum flag missing data, which must never bleed in.
 const radius=Math.min(7,Math.max(1,Math.round((+$('softness').value||3)*width/(canvas.clientWidth||width))));
 const diameter=radius*2+1,area=diameter*diameter;
 const columns=new Int32Array(width),redBlue=new Uint32Array(width),green=new Int32Array(width);
 const colors=new Uint32Array(src.buffer);
 const little=new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
 const missing=65536;
 for(let j=0;j<diameter;j++){
  const start=j*width;
  for(let x=0;x<width;x++){
   const color=little?colors[start+x]:rgb(src,start+x);
   redBlue[x]+=color&0xff00ff;green[x]+=(color>>>8)&255;
   const v=m[start+x];columns[x]+=v===255?missing:v
  }
 }
 for(let y=radius;y<height-radius;y++){
  const base=y*width;
  if(y>radius){
   const add=base+radius*width,remove=base-(radius+1)*width;
   for(let x=0;x<width;x++){
    const hi=little?colors[add+x]:rgb(src,add+x),lo=little?colors[remove+x]:rgb(src,remove+x);
    redBlue[x]+=(hi&0xff00ff)-(lo&0xff00ff);
    green[x]+=((hi>>>8)&255)-((lo>>>8)&255);
    const u=m[add+x],v=m[remove+x];
    columns[x]+=(u===255?missing:u)-(v===255?missing:v)
   }
  }
  let sum=0,rb=0,g=0;
  for(let x=0;x<diameter;x++){sum+=columns[x];rb+=redBlue[x];g+=green[x]}
  for(let x=radius;x<width-radius;x++){
   if(x>radius){
    const hi=x+radius,lo=x-radius-1;
    sum+=columns[hi]-columns[lo];rb+=redBlue[hi]-redBlue[lo];g+=green[hi]-green[lo]
   }
   if(sum===0||sum===254*area||sum>=missing)continue;
   const i=base+x,v=m[i],mean=sum/area;
   const blend=Math.min(.94,Math.abs(mean-v)/87);
   const ink=outline ? .55*Math.max(0,Math.min(1,(v-mean)/90))*Math.min(1,mean/32):0;
   const from=(1-blend)*(1-ink),to=blend*(1-ink)/area,p=i*4;
   dst[p]=src[p]*from+(rb&65535)*to+10*ink;
   dst[p+1]=src[p+1]*from+g*to+101*ink;
   dst[p+2]=src[p+2]*from+(rb>>>16)*to+109*ink
  }
 }
 return shoreImage
}
$('missing').onchange=draw;
$('outline').onchange=draw;
$('softness').oninput=()=>{
 $('radiusText').textContent=$('softness').value+' px';draw()
};
$('clean').onchange=()=>{
 $('softness').disabled=$('outline').disabled=!$('clean').checked;
 draw()
};
