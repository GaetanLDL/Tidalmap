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
function sampleView(left,top,a){
 const total=width*height,n=1000/metres;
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
  for(let i=0;i<width;i++){
   const raw=cols[i],bx=Math.floor(raw/(5*n)),x=raw-bx*5*n;
   if(bx!==last){last=bx;block=grid.get(bx+','+by)?.[metres]}
   if(!block){shoreMask[p>>2]=255;a[p++]=29;a[p++]=54;a[p++]=65;a[p++]=255;continue}
   const tile=block[row+Math.floor(x/n)],q=(off+x%n)*4;
   const z=tile[q]*256+tile[q+1],shade=tile[q+2];
   if(z===65535){shoreMask[p>>2]=255;a[p++]=59;a[p++]=67;a[p++]=76;a[p++]=255;continue}
   const sill=tile.spill[q>>2];
   if(level!==null&&sill<=1200){
    samples[count]=z|(shade<<16)|(tile[q+3]<<24);
    addresses[count]=p>>2;spills[count++]=sill;p+=4;continue
   }
   const c=z*3,l=shade/128;
   a[p++]=dryColor[c]*l;a[p++]=dryColor[c+1]*l;a[p++]=dryColor[c+2]*l;a[p++]=255
  }
 }
}
function paintTide(a,fresh,progressive,retained,minimum){
 const tide=level*100+600,active=fresh?1200:Math.max(lastSea,tide)+5;
 lastSea=tide;
 for(let i=0;i<count;i++){
  const sample=samples[i],code=sample&65535,z=code-32168,sill=spills[i];
  if(sill>active&&sill<=z)continue;
  const l=((sample>>>16)&255)/128,p=addresses[i]*4,c=code*3;
  let amount=0,depth=tide-z;
  if(retained&&sill>0&&sill-z>=minimum&&retained[sill]-z>=minimum){
   depth=retained[sill]-z;amount=1
  }else if(!sill)amount=1;
  else if(progressive)amount=coverage(tide/5,sill/5,sample>>>24);
  else amount=tide>=sill?1:0;
  shoreMask[addresses[i]]=Math.round(amount*254);
  if(amount===0){
   a[p]=dryColor[c]*l;a[p+1]=dryColor[c+1]*l;a[p+2]=dryColor[c+2]*l
  }else{
   const d=Math.min(599,Math.max(0,depth*amount*.2)),n=Math.floor(d);
   const from=water[n],to=water[n+1],wl=(.55+.45*l)*amount,t=(d-n)*wl,f=wl-t,dry=(1-amount)*l;
   a[p]=dryColor[c]*dry+from[0]*f+to[0]*t;
   a[p+1]=dryColor[c+1]*dry+from[1]*f+to[1]*t;
   a[p+2]=dryColor[c+2]*dry+from[2]*f+to[2]*t
  }
  a[p+3]=255
 }
}

// Antialias only mixed land/water neighborhoods. The original terrain pixels
// stay intact, so the filter never builds up across frames.
let shoreMask,shoreImage;
function rgb(src,i){const p=i*4;return src[p]|(src[p+1]<<8)|(src[p+2]<<16)}
function shoreline(source=img,mask=shoreMask){
 if(!shoreImage||shoreImage.width!==width||shoreImage.height!==height)
  shoreImage=ctx.createImageData(width,height);
 const src=source.data,dst=shoreImage.data,m=mask;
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
$('outline').onchange=draw;
$('softness').oninput=()=>{
 $('radiusText').textContent=$('softness').value+' px';draw()
};
$('clean').onchange=()=>{
 $('softness').disabled=$('outline').disabled=!$('clean').checked;
 draw()
};

// Supersample mixed shoreline pixels from the source grid. Keep the cached
// overview and its wet mask untouched so moving water cannot leave trails.
let fineImage,fineMask,edgeCount=0;
function refineShore(left,top,progressive,retained,minimum){
 if(!fineImage||fineImage.width!==width||fineImage.height!==height){
  fineImage=ctx.createImageData(width,height);
  fineMask=new Uint8Array(width*height)
 }
 const dst=fineImage.data,m=shoreMask,tide=level*100+600;
 dst.set(img.data);fineMask.set(m);edgeCount=0;
 const main=grid.get('0,0')[1];
 // Precompute source column lookups once for each view.
 const moving=!!timer,passes=moving?1:4;
 const quarter=scale*.25;
 const cols=new Int32Array(width*2),blocks=new Int32Array(width*2);
 for(let i=0;i<cols.length;i++){
  const sx=Math.floor(left+(i+(moving?1:.5))*quarter*2);
  blocks[i]=Math.floor(sx/5000);cols[i]=sx-blocks[i]*5000
 }
 for(let y=1;y<height-1;y++){
  const end=(y+1)*width-1;
  const north=top+(y+(moving ? .5 : .25))*scale;
  for(let i=y*width+1;i<end;i++){
   const v=m[i];
   if(v===255)continue;
   if(v<127){
    if(m[i-1]<127&&m[i+1]<127&&m[i-width]<127&&m[i+width]<127)continue
   }else if(m[i-1]>=127&&m[i+1]>=127&&m[i-width]>=127&&m[i+width]>=127)continue;
   const col=(i-y*width)*2;
   let red=0,green=0,blue=0,wet=0,valid=0;
   for(let j=0;j<passes;j++){
    const x=col+(j&1),sy=Math.floor(north+(j>>1)*quarter*2);
    const bx=blocks[x],by=Math.floor(sy/5000);
    const native=bx===0&&by===0?main:grid.get(bx+','+by)?.[1];
    if(!native)continue;
    const u=cols[x],w=sy-5000*by;
    const tile=native[Math.floor(w/1000)*5+Math.floor(u/1000)];
    const cell=(w%1000)*1000+u%1000,q=cell*4;
    const code=tile[q]*256+tile[q+1];
    if(code===65535)continue;
    const z=code-32168,sill=tile.spill[cell],l=tile[q+2]/128;
    let amount=0,depth=tide-z;
    if(sill<=1200){
     if(retained&&sill>0&&sill-z>=minimum&&retained[sill]-z>=minimum){
      depth=retained[sill]-z;amount=1
     }else if(!sill)amount=1;
     else if(progressive)amount=coverage(tide/5,sill/5,tile[q+3]);
     else amount=tide>=sill?1:0
    }
    const c=code*3,dry=(1-amount)*l;
    red+=dryColor[c]*dry;green+=dryColor[c+1]*dry;blue+=dryColor[c+2]*dry;
    if(amount>0){
     const depthIndex=Math.min(599,Math.max(0,depth*amount*.2)),n=Math.floor(depthIndex);
     const low=water[n],high=water[n+1],wl=(.55+.45*l)*amount,t=(depthIndex-n)*wl,f=wl-t;
     red+=low[0]*f+high[0]*t;green+=low[1]*f+high[1]*t;blue+=low[2]*f+high[2]*t;
    }
    wet+=amount;valid++
   }
   if(valid===passes){
    dst[i*4]=red/passes;dst[i*4+1]=green/passes;dst[i*4+2]=blue/passes;
    fineMask[i]=Math.round(wet*254/passes);edgeCount++
   }
  }
 }
 return fineImage
}
$('fineShore').onchange=draw;
