// RGB terrain tiles store offset centimetres in RG, hillshade in B.
// A sample and its spill threshold always travel together.
function coarsen(src,n){
 // Packed grids are contiguous 8 x 8 patches. Reduce each patch in place
 // in the ordering, retaining the shared patch index at the 2 m level.
 if(src.offsets)n=n/125;
 const dst=new Uint8ClampedArray(src.length/4);
 if(src.offsets)dst.offsets=src.offsets;
 dst.spill=new Uint16Array(dst.length/4);
 let out=0;
 for(let y=0;y<src.length/(4*n);y+=2)for(let x=0;x<n;x+=2){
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
// Switch between the two coarsest grids at their geometric midpoint.
const overviewThreshold=Math.sqrt(32*64);
function resolution(mpp){
 return mpp>=overviewThreshold?64:mpp>=32?32:mpp>=16?16:mpp>=8?8:mpp>=4?4:mpp>=2?2:1
}
function patchIndex(offsets,x,y,side){
 const patch=offsets[Math.floor(y/side)*125+Math.floor(x/side)];
 return patch===65535?-1:(patch*side+y%side)*side+x%side
}
// A 5 km tile does not divide evenly by 16, 32 or 64. Use local metre
// coordinates so the short last row and column never shift the next tile.
function overviewIndex(tile,x,y,step){
 const bit=Math.floor(y/8)*625+Math.floor(x/8);
 if(!(tile.coverage[bit>>3]&(1<<(bit&7))))return -1;
 return Math.floor(y/step)*Math.ceil(5000/step)+Math.floor(x/step)
}
function terrainAt(x,y){
 x=Math.floor(x);y=Math.floor(y);
 const bx=Math.floor(x/5000),by=Math.floor(y/5000);
 const group=grid.get(bx+','+by);
 if(!group)return null;
 const mask=coastalMask();
 if(mask&&!maskContains(mask,(Math.floor(y/8)+625)*1250+Math.floor(x/8)+1250))return null;
 x-=bx*5000;y-=by*5000;
 const index=Math.floor(y/1000)*5+Math.floor(x/1000);
 const step=metres,t=group[step]?.[step>8?0:index];
 if(!t)return null;
 const u=Math.floor(x%1000/step),v=Math.floor(y%1000/step);
 const i=step>8?overviewIndex(t,x,y,step):t.offsets?patchIndex(t.offsets,u,v,8/step):v*(1000/step)+u;
 if(i<0||!t.length)return null;
 const code=t[i*4]*256+t[i*4+1];
 return code===65535?null:{z:code-32168,sill:t.spill[i]}
}
function waterDepth({z,sill},sea,retained,minimum){
 if(sea===null)return null;
 if(sill>1200)return 0;
 const tide=sea*100+600;
 const held=retained&&sill>0&&sill-z>minimum&&retained[sill]-z>minimum+1e-8;
 const surface=held?retained[sill]:tide>=sill?tide:z;
 return Math.max(0,surface-z)/100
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
let viewKey='',samples,addresses,spills,count=0,metres=1;
// Harmonic maxima over 2020–2035 from analysis/tides/peak.cjs.
// Spill values are centimetres above -6 m IGN69.
const highestTide=isGrande?5.132892479235093:isPerros?5.4204432465986105:isPortBlanc?5.38982366541876:isMilliau?5.173523599006628:isPleubian?5.690681487465287:5.281555244647195;
if(isGrande)$('peakInfo').textContent='à l’Île-Grande de 2020 à 2035 (+5,13 m IGN69)';
if(isPerros)$('peakInfo').textContent='à Perros-Guirec de 2020 à 2035 (+5,42 m IGN69)';
if(isPortBlanc)$('peakInfo').textContent='à Port-Blanc de 2020 à 2035 (+5,39 m IGN69)';
if(isMilliau)$('peakInfo').textContent='à Milliau de 2020 à 2035 (+5,17 m IGN69)';
if(isPleubian)$('peakInfo').textContent='à Pleubian de 2020 à 2035 (+5,69 m IGN69)';
let planClip,ground,poolSurface;
function planThreshold(){
 return $('plan').checked&&$('planMask').checked?Math.floor(600+100*Math.max(highestTide,level??0)):0
}
function sampleView(left,top,a){
 const mask=coastalMask();
 const threshold=planThreshold();
 planClip=threshold?new Path2D():null;
 const land=threshold?new Uint8Array(width):null;
 const unit=metres>8?1:metres;
 const total=width*height,n=1000/unit,highlight=$('missing').checked,shaded=$('hillshade').checked;
 shoreMask=new Uint8Array(total);
 ground=new Int32Array(total);poolSurface=new Float32Array(total);
 if(!samples||samples.length<total){
  samples=new Uint32Array(total);addresses=new Uint32Array(total);spills=new Uint16Array(total)
 }
 count=0;
 const cols=new Int32Array(width);
 for(let i=0;i<width;i++)cols[i]=Math.floor((left+(i+.5)*scale)/unit);
 let p=0;
 for(let j=0;j<height;j++){
  const y=Math.floor((top+(j+.5)*scale)/unit),by=Math.floor(y/(5*n)),localY=y-by*5*n;
  const row=Math.floor(localY/n)*5,off=localY%n*n;
  const maskRow=mask?(Math.floor(y*unit/8)+625)*1250:0;
  let last=-99,block;
  if(land)land.fill(0);
  for(let i=0;i<width;i++){
   const raw=cols[i],bx=Math.floor(raw/(5*n)),x=raw-bx*5*n;
   if(bx!==last){last=bx;block=grid.get(bx+','+by)?.[metres]}
   if(!block){shoreMask[p>>2]=255;a.fill(0,p,p+4);p+=4;continue}
   // WebGL composites premultiplied colors over the orthophoto. Transparent RGB must be zero.
   if(mask&&!maskContains(mask,maskRow+Math.floor(raw*unit/8)+1250)){
    shoreMask[p>>2]=255;a.fill(0,p,p+4);p+=4;continue
   }
   const tile=block[metres>8?0:row+Math.floor(x/n)];
   const q=!tile?.length?-1:metres>8?4*overviewIndex(tile,x,localY,metres):(tile.offsets?patchIndex(tile.offsets,x%n,localY%n,8/metres):off+x%n)*4;
   if(q<0){shoreMask[p>>2]=255;a.fill(0,p,p+4);p+=4;continue}
   const z=tile[q]*256+tile[q+1],shade=shaded?tile[q+2]:128;
   if(z===65535){
    shoreMask[p>>2]=255;
    a.fill(highlight?255:0,p,p+4);p+=4;continue
   }
   ground[p>>2]=z-32168;
   const sill=tile.spill[q>>2];
   if(land&&sill>threshold)land[i]=1;
   if(level!==null&&sill<=1200){
    samples[count]=z|(shade<<16);
    addresses[count]=p>>2;spills[count++]=sill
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
function paintTide(a,fresh,retained,minimum,start=0,end=count){
 const tide=level*100+600;
 for(let i=start;i<end;i++){
  const sample=samples[i],code=sample&65535,z=code-32168,sill=spills[i];
  if(!field&&!fresh&&sill>tide&&sill<=z&&!shoreMask[addresses[i]])continue;
  const l=((sample>>>16)&255)/128,p=addresses[i]*4,c=code*3;
  const held=retained&&sill>0&&sill-z>minimum&&retained[sill]-z>minimum+1e-8;
  const local=field?field.rows[addresses[i]]:-1;
  const wet=field?local>=0:held||tide>=sill;
  poolSurface[addresses[i]]=field?(wet?local:0):held?retained[sill]:0;
  shoreMask[addresses[i]]=wet?254:0;
  if(!wet){
   a[p]=dryColor[c]*l;a[p+1]=dryColor[c+1]*l;a[p+2]=dryColor[c+2]*l
  }else{
   const depth=(field?local:held?retained[sill]:tide)-z;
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
// Align subpixels with cell centres when several screen pixels share a cell.
// At overview scales the visible samples themselves form the interpolation grid.
function edgeAxis(length,origin,stride,factor){
 const step=Math.min(1,scale/metres),negative=new Uint8Array(length*factor),central=new Uint8Array(length);
 const weight=new Float32Array(length*factor),before=new Int32Array(length),after=new Int32Array(length);
 for(let i=0;i<length;i++){
  const pos=(origin+(i+.5)*scale)/metres;
  const phase=step===1?0:pos-Math.floor(pos)-.5;
  central[i]=Math.abs(phase)<=step/2;
  before[i]=Math.max(-i,Math.round((-1-phase)/step))*stride;
  after[i]=Math.min(length-1-i,Math.round((1-phase)/step))*stride;
  for(let k=0;k<factor;k++){
   const delta=phase+step*((k+.5)/factor-.5),j=i*factor+k;
   negative[j]=delta<0;
   weight[j]=Math.abs(delta)
  }
 }
 return {before,after,negative,weight,central}
}
function refinedShore(factor,left,top,runs){
 const X=edgeAxis(width,left,1,factor),Y=edgeAxis(height,top,width,factor);
 const src=img.data,dst=shoreImage.data,m=shoreMask,outline=$('outline').checked;
 const order=[1,3,5,7,0,2,6,8];
 const tide=level*100+600,heights=new Float64Array(9),neighbors=new Int32Array(9);
 for(const [x0,y0,x1,y1] of runs)for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const i=y*width+x,v=m[i];
  if(v===255)continue;
  const l=i+X.before[x],r=i+X.after[x],u=Y.before[y],d=Y.after[y];
  if(v===m[l]&&v===m[r]&&v===m[i+u]&&v===m[i+d]&&
     v===m[l+u]&&v===m[r+u]&&v===m[l+d]&&v===m[r+d])continue;
  neighbors[0]=l+u;neighbors[1]=i+u;neighbors[2]=r+u;
  neighbors[3]=l;neighbors[4]=i;neighbors[5]=r;
  neighbors[6]=l+d;neighbors[7]=i+d;neighbors[8]=r+d;
  let other=-1,wet=v?i:-1,missing=false;
  for(let k=0;k<8;k++){
   const j=neighbors[order[k]];
   if(m[j]===255){missing=true;break}
   if(m[j]!==v&&other<0)other=j;
   if(m[j]&&wet<0)wet=j
  }
  if(missing||other<0)continue;
  // Protect single-cell pools and narrow channels at their centre.
  if(v&&((!m[l]&&!m[r]&&X.central[x])||(!m[i+u]&&!m[i+d]&&Y.central[y])))continue;
  const surface=poolSurface[wet]||tide;
  // Constrain the signed depth by the physical mask, including closed sills.
  for(let k=0;k<9;k++){
   const j=neighbors[k],depth=(poolSurface[j]||surface)-ground[j];
   heights[k]=m[j]?Math.max(.001,depth):(depth<0?depth:-Math.max(.5,surface-ground[wet]))
  }
  let covered=0;
  for(let b=y*factor;b<(y+1)*factor;b++){
   const row=Y.negative[b]?0:6,t=Y.weight[b];
   const a0=heights[3]+(heights[row]-heights[3])*t;
   const a1=heights[4]+(heights[row+1]-heights[4])*t;
   const a2=heights[5]+(heights[row+2]-heights[5])*t;
   for(let a=x*factor;a<(x+1)*factor;a++){
    const side=X.negative[a]?a0:a2;
    if(a1+(side-a1)*X.weight[a]>=0)covered++
   }
  }
  const fraction=covered/(factor*factor),mix=v?1-fraction:fraction;
  const adjacent=m[l]||m[r]||m[i+u]||m[i+d];
  const ink=outline&&!v ? .55*Math.max(adjacent&&scale>=metres ? .5 : 0,4*fraction*(1-fraction)):0;
  const p=i*4,q=other*4;
  for(let c=0;c<3;c++){
   const color=src[p+c]+mix*(src[q+c]-src[p+c]);
   dst[p+c]=color+ink*((c===0?10:c===1?101:109)-color)
  }
 }
 return shoreImage
}
function shoreline(left=0,top=0,runs=null){
 const factor=Number($('edgeFactor').value);
 if(factor===1&&!$('outline').checked)return img;
 if(!shoreImage||shoreImage.width!==width||shoreImage.height!==height)
  shoreImage=ctx.createImageData(width,height);
 const dst=shoreImage.data,m=shoreMask;
 if(!runs){
  dst.set(img.data);runs=[[0,0,width,height]]
 }else for(const [x,y,right,bottom] of runs)for(let row=y;row<bottom;row++){
  const p=(row*width+x)*4;
  dst.set(img.data.subarray(p,p+(right-x)*4),p)
 }
 if(factor>1)return refinedShore(factor,left,top,runs);
 // Native mode keeps wet pixels intact and draws only the optional dry rim.
 for(const [x0,y0,x1,y1] of runs)for(let y=Math.max(1,y0);y<Math.min(height-1,y1);y++)
 for(let i=y*width+Math.max(1,x0);i<y*width+Math.min(width-1,x1);i++){
  if(m[i]!==0)continue;
  const edge=Math.max(m[i-1],m[i+1],m[i-width],m[i+width]);
  if(edge!==254)continue;
  const p=i*4;
  dst[p]=dst[p]*.45+10*.55;
  dst[p+1]=dst[p+1]*.45+101*.55;
  dst[p+2]=dst[p+2]*.45+109*.55
 }
 return shoreImage
}
for(const id of ['missing','hillshade','outline','edgeFactor'])$(id).onchange=draw;
