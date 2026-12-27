// Build a grid of visible cell centres once per view, even when a cell
// occupies several pixels. The GPU does not update the CPU water mask.
let speedGrid=null,speedLines=[];
$('speedCoast').onchange=draw;
function speedAxis(origin,length){
 const coords=[],pixels=[];
 for(let i=0;i<length;i++){
  const centre=scale>=metres?i+.5:((Math.floor((origin+(i+.5)*scale)/metres)+.5)*metres-origin)/scale;
  if(centre!==coords.at(-1)){coords.push(centre);pixels.push(i)}
 }
 return {coords,pixels}
}
function buildSpeedGrid(left,top){
 const X=speedAxis(left,width),Y=speedAxis(top,height),nx=X.coords.length,ny=Y.coords.length;
 const sill=new Uint16Array(width*height).fill(65535);
 for(let i=0;i<count;i++)sill[addresses[i]]=spills[i];
 const z=new Int32Array(nx*ny),s=new Uint16Array(nx*ny);
 const spatialIndex=field?new Int32Array(nx*ny).fill(-1):null;

 for(let j=0,k=0;j<ny;j++)for(let i=0;i<nx;i++,k++){
  const p=Y.pixels[j]*width+X.pixels[i];
  z[k]=ground[p];s[k]=shoreMask[p]===255?65534:sill[p]
 }
 if(field){
  const px=new Int32Array(width*height).fill(-1);
  for(let i=0;i<count;i++)px[addresses[i]]=7*i;
  for(let j=0,k=0;j<ny;j++)for(let i=0;i<nx;i++,k++)
   spatialIndex[k]=px[Y.pixels[j]*width+X.pixels[i]]
 }
 return {X:X.coords,Y:Y.coords,nx,ny,z,s,spatialIndex,byCell:new Float32Array(z.length)}
}
// A plane through the four corners gives the normal gradient. Reject
// unresolved centimetre steps and strongly opposing slopes (spikes).
function coastVelocity(a,b,c,d,step,rate){
 const dx=(b-a+c-d)/2,dy=(d-a+c-b)/2;
 const rise=Math.hypot(dx,dy);
 if(rise<1.5||Math.abs(a+c-b-d)>2*rise)return null;
 return Math.abs(rate)*step/rise
}
function speedSegments({X,Y,nx,ny,z,s,spatialIndex,byCell=new Float32Array(z.length)},h,step,rate){
 // Compare each segment with its immediate neighbours along the contour.
 // Keep sustained fast stretches, discard isolated jumps above 4x both sides.
 const lines=[],indices=[];
 byCell.fill(0);

 for(let j=0;j<ny-1;j++)for(let i=0,k=j*nx;i<nx-1;i++,k++){
  if(spatialIndex){
   let p=spatialIndex[k];
   if(p<0)p=spatialIndex[k+1];
   if(p<0)p=spatialIndex[k+nx];
   if(p<0)p=spatialIndex[k+nx+1];
   if(p<0)continue;
   h=mix4(field.z,field.data,p);rate=mix4(field.rate,field.data,p)
  }
  const a=z[k],b=z[k+1],c=z[k+nx+1],d=z[k+nx];
  if(h<=Math.min(a,b,c,d)||h>Math.max(a,b,c,d))continue;
  // Skip gaps, enclosed pools and ambiguous diagonal crossings.
  if(s[k]===65534||s[k+1]===65534||s[k+nx+1]===65534||s[k+nx]===65534||
     a<h&&s[k]>h||b<h&&s[k+1]>h||c<h&&s[k+nx+1]>h||d<h&&s[k+nx]>h)continue;
  const v=coastVelocity(a,b,c,d,step,rate);
  if(v===null)continue;
  const x=X[i],y=Y[j],u=X[i+1],w=Y[j+1],p=[];
  if((a<h)!==(b<h))p.push(x+(u-x)*(h-a)/(b-a),y);
  if((b<h)!==(c<h))p.push(u,y+(w-y)*(h-b)/(c-b));
  if((d<h)!==(c<h))p.push(x+(u-x)*(h-d)/(c-d),w);
  if((a<h)!==(d<h))p.push(x,y+(w-y)*(h-a)/(d-a));
  if(p.length===4&&(p[0]!==p[2]||p[1]!==p[3])){
   lines.push([...p,v]);indices.push(k);byCell[k]=v
  }
 }
 return lines.filter((line,i)=>{
  const k=indices[i],v=line[4];
  let neighbours=0;
  for(const other of [byCell[k-1],byCell[k+1],byCell[k-nx],byCell[k+nx]]){
   if(other>0){
    if(v<=4*other)return true;
    neighbours++
   }
  }
  return neighbours<2
 })
}
function speedCeiling(lines){
 const sorted=lines.map(p=>p[4]).sort((a,b)=>a-b);
 const q=sorted[Math.floor(.95*(sorted.length-1))];
 if(!q)return 0;
 const unit=10**Math.floor(Math.log10(q))/2;
 return Math.ceil(q/unit)*unit
}
function drawSpeedCoast(left,top){
 const bar=$('speedScale');
 bar.dataset.ramp='false';
 bar.hidden=!$('speedCoast').checked;
 speedLines=[];
 if(bar.hidden){speedGrid=null;return}
 if(level===null||!Number.isFinite(verticalRate)){
  bar.textContent='Vitesse indisponible';return
 }
 speedGrid??=buildSpeedGrid(left,top);
 speedLines=speedSegments(speedGrid,600+level*100,Math.max(scale,metres),verticalRate);
 if(!speedLines.length){bar.textContent='Aucun trait mesurable';return}
 const cap=speedCeiling(speedLines);
 const label=cap?'0   —   ≥ '+cap.toLocaleString('fr',{maximumSignificantDigits:3})+' m/h':'0 m/h';
 if(bar.textContent!==label)bar.textContent=label;
 bar.dataset.ramp=String(cap>0);
 const paths=Array.from({length:17},()=>new Path2D());
 for(const [x,y,u,w,v] of speedLines){
  const path=paths[cap?Math.min(16,Math.round(16*v/cap)):0];
  path.moveTo(x,y);path.lineTo(u,w)
 }
 ctx.save();ctx.lineCap='round';ctx.lineWidth=2.2*width/canvas.clientWidth;
 paths.forEach((path,i)=>{
  ctx.strokeStyle='rgb(255,'+Math.round(220*(1-i/16))+','+Math.round(205*(1-i/16))+')';
  ctx.stroke(path)
 });
 ctx.restore()
}
function nearestSpeed(x,y,radius){
 let best=radius*radius,value=null;
 for(const [a,b,c,d,v] of speedLines){
  const dx=c-a,dy=d-b;
  const t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy),0,1);
  const dist=(x-a-t*dx)**2+(y-b-t*dy)**2;
  if(dist<=best){best=dist;value=v}
 }
 return value
}
