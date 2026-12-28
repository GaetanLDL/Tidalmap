// The map uses the mean path length from the same 8 m records as the tide.
// The four individual paths are reconstructed only on selection.
const pathBreaks=[0,200,1000,5000,20000];
const lineColors=['#fff','#ffcf4e','#ff83dc','#83ffcb'];
let routeWorker=null,routePoint=null,routeMask=null,routePalette=null;
function pathLength(m){
 return m<1000?Math.round(m)+' m':(m/1000).toFixed(2).replace('.',',')+' km'
}
function pathColor(m){
 let i=0;
 while(i<3&&m>pathBreaks[i+1])i++;
 return Math.min(255,Math.round(63.75*(i+(m-pathBreaks[i])/(pathBreaks[i+1]-pathBreaks[i]))))
}
function marineMode(){
 return $('phaseMap').checked?'phase':$('pathMap').checked?'distances':''
}
function phaseText(seconds){
 const t=Math.abs(seconds);
 if(!t)return '≈ 0 s';
 return ((seconds>0?'Retard ':'Avance ')+(t>=60?Math.floor(t/60)+' min ':'')+(t%60?t%60+' s':'')).trim()
}
function phaseColor(seconds){
 const a=Math.abs(seconds);
 const f=a<=10?Math.sqrt(a/10):1+Math.min(1,Math.log(a/10)/Math.log(30));
 return Math.round(127.5+Math.sign(seconds)*63.75*f)
}
function pathColors(){
 const ramp=document.createElement('canvas');
 ramp.width=256;ramp.height=1;
 const c=ramp.getContext('2d'),g=c.createLinearGradient(0,0,256,0);
 const phase=marineMode()==='phase';
 $('pathTitle').textContent=phase?'Déphasage M2 · avance / retard':'Distance moyenne pondérée';
 const labels=phase?['−5 min','−10 s','0','+10 s','+5 min']:['0','200 m','1 km','5 km','20 km'];
 $('pathTicks').innerHTML=labels.map(v=>'<span>'+v+'</span>').join('');
 const colors=phase?['#17226e','#2159bf','#279aca','#99d5e6','#ecf0e9','#ffca96','#f47345','#ce2b41','#79003a']:['#203c92','#007db4','#21c2c4','#9ddc93','#ffe17a','#ff9546','#ea4a47','#bd2664','#75065b'];
 colors.forEach((v,i)=>g.addColorStop(i/8,v));
 $('pathRamp').style.background='linear-gradient(90deg,'+colors.join(',')+')';
 c.fillStyle=g;c.fillRect(0,0,256,1);
 return new Uint32Array(c.getImageData(0,0,256,1).data.buffer)
}
function clearMarinePaths(){
 routeWorker?.terminate();routeWorker=null;routePoint=null;
 if(!marineMode())routeMask=null;
 $('pathMessage').textContent='';$('pathValues').textContent='';
 if(field)field.pathLayer=null
}
function resetPaths(){
 clearMarinePaths();routePalette=null;
 for(const group of grid.values())for(const step of [8,16,32,64]){
  const t=group[step]?.spatial;
  if(t){delete t.paths;delete t.failed}
 }
}
for(const id of ['pathMap','phaseMap'])$(id).onchange=()=>{
 if($(id).checked){
  $(id==='pathMap'?'phaseMap':'pathMap').checked=false;
  $('rangeMap').checked=false
 }
 resetPaths();draw()
};
async function loadDistances(t){
 const mode=marineMode();
 t.loading=true;
 try{
  const a=await spatialBytes(spatialFiles[mode][t.id][Math.log2(t.step/8)]);
  const size=t.n*t.n;
  if(a.length!==size*(t.step===8?2:3))throw Error('Distances incomplètes');
  if(marineMode()===mode)t.paths={mean:new Uint16Array(a.buffer,0,size),offset:a.subarray(2*size)}
 }catch(e){if(marineMode()===mode)t.failed=true;console.warn(e)}
 finally{
  t.loading=false;
  if(marineMode()&&!visibleGroups.some(g=>g[Math.max(8,metres)]?.spatial?.loading))draw()
 }
}
function marinePoint(x,y){
 const table=spatialTable(x,y);
 if(!table?.paths)return null;
 const k=recordAt(table,x,y),i=k/7,d=table.data;
 if(!d[k])return null;
 const raw=table.paths.mean[i],off=table.paths.offset[i]||0,f=table.step/8;
 const col=(Math.floor(x/5000)+8)*625+(i%table.n)*f+off%f;
 const row=(Math.floor(y/5000)+2)*625+Math.floor(i/table.n)*f+Math.floor(off/f);
 return {start:row*6875+col,distance:raw&32767,delay:raw-16384,borrowed:!!(raw&32768),record:d.slice(k,k+7)}
}
// A* on the survey mask. Octile distance to the first node is a consistent
// potential for every destination. Stop only after settling all four nodes.
function traceRoutes(mask,start,targets,width,height){
 const wet=i=>(mask[i>>3]>>(i&7))&1;
 if(!wet(start))return null;
 const blocks=[],heap=[],base=33554432,dx0=targets[0]%width,dy0=Math.floor(targets[0]/width);
 const dirs=[-1,1,-width,width,-width-1,-width+1,width-1,width+1];
 function block(i){
  return blocks[i>>12]??=new Int32Array(4096)
 }
 function heuristic(i){
  const x=Math.abs(i%width-dx0),y=Math.abs(Math.floor(i/width)-dy0);
  return Math.max(x,y)*800+Math.min(x,y)*331
 }
 function push(i,cost,dir){
  block(i)[i&4095]=(cost+1)*8+dir;
  const item=(cost+heuristic(i))*base+i;
  let j=heap.length;
  while(j>0){
   const p=(j-1)>>1;
   if(heap[p]<=item)break;
   heap[j]=heap[p];j=p
  }
  heap[j]=item
 }
 function pop(){
  const item=heap[0],last=heap.pop();
  if(heap.length){
   let j=0;
   while(2*j+1<heap.length){
    let k=2*j+1;
    if(k+1<heap.length&&heap[k+1]<heap[k])k++;
    if(last<=heap[k])break;
    heap[j]=heap[k];j=k
   }
   heap[j]=last
  }
  return item
 }
 const left=new Set(targets);
 push(start,0,0);
 while(heap.length&&left.size){
  const item=pop(),i=item%base,cost=(block(i)[i&4095]>>3)-1;
  if(cost+heuristic(i)!==Math.floor(item/base))continue;
  left.delete(i);
  for(let j=0;j<8;j++){
   const k=i+dirs[j];
   if(k<0||k>=width*height||Math.abs(k%width-i%width)>1||!wet(k))continue;
   if(j>=4&&(!wet(i+dirs[j&1])||!wet(i+dirs[j<6?2:3])))continue;
   const next=cost+(j<4?800:1131),old=block(k)[k&4095];
   if(!old||next<(old>>3)-1)push(k,next,j)
  }
 }
 if(left.size)return null;
 return targets.map(i=>{
  const distance=((block(i)[i&4095]>>3)-1)/100,path=[i];
  while(i!==start){i-=dirs[block(i)[i&4095]&7];path.push(i)}
  return {distance,path}
 })
}
async function selectMarinePoint(u,v){
 const x=cx+u*span,y=cy+v*span,cell=terrainAt(x,y);
 const sample=field&&cell&&cell.sill<=1400?marinePoint(x,y):null;
 const same=sample&&sample.start===routePoint?.start;
 clearMarinePaths();draw();
 const msg=$('pathMessage');
 if(same)return;
 if(!sample||sample.borrowed){
  msg.textContent=sample?'Poids extrapolés · choisissez un point en mer':'Choisissez une zone colorée';
  return
 }
 routePoint=sample;
 msg.textContent='Calcul des chemins…';
 try{
  routeMask??=spatialBytes(spatialFiles.sea);
  const mask=await routeMask;
  if(routePoint!==sample)return;
  const targets=Array.from(sample.record.slice(0,4),id=>{
   const k=(id-1)*stride;
   return nodeData[k]+6875*nodeData[k+1]
  });
  const code='const trace='+traceRoutes.toString()+';onmessage=e=>postMessage(trace(...e.data))';
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  try{routeWorker=new Worker(url)}finally{URL.revokeObjectURL(url)}
  const routes=await new Promise((resolve,reject)=>{
   routeWorker.onmessage=e=>resolve(e.data);routeWorker.onerror=reject;
   routeWorker.postMessage([mask,sample.start,targets,6875,3750])
  });
  if(routePoint!==sample)return;
  if(!routes)throw Error('Chemin inaccessible');
  sample.routes=routes;
  if(marineMode()==='phase'){
   sample.direct=directModel(sample.start);
   sample.marine=focusModel(sample.record,0);
   msg.textContent=phaseText(sample.delay);
   draw();return
  }
  msg.textContent='Point choisi · '+pathLength(sample.distance);
  $('pathValues').innerHTML=routes.map(({distance},i)=>{
   const pct=(100*focusWeight(sample.record,0,i)).toFixed(1).replace('.',',');
   return '<span><b style="color:'+lineColors[i]+'">●</b> '+pathLength(distance)+' · '+pct+' %</span>'
  }).join('');
  draw()
 }catch(e){
  if(routePoint===sample){routeMask=null;msg.textContent='Chemins indisponibles · réessayez';routePoint=null}
 }finally{if(routePoint===sample||!routePoint){routeWorker?.terminate();routeWorker=null}}
}
function paintDistances(left,top){
 routePalette??=pathColors();
 const layer=document.createElement('canvas');
 layer.width=width;layer.height=height;
 const c=layer.getContext('2d'),image=c.createImageData(width,height);
 const pixels=new Uint32Array(image.data.buffer),phase=marineMode()==='phase';
 let lastX,lastY,t;
 for(let i=0;i<count;i++){
  const p=addresses[i],col=p%width,row=Math.floor(p/width);
  const x=left+(col+.5)*scale,y=top+(row+.5)*scale;
  const bx=Math.floor(x/5000),by=Math.floor(y/5000);
  if(lastX!==bx||lastY!==by){lastX=bx;lastY=by;t=spatialTable(x,y)}
  if(!t?.paths||!field.data[7*i])continue;
  const m=t.paths.mean[recordAt(t,x,y)/7];
  pixels[p]=m&32768?((col+row)%10<3?0xffafa89a:0xff766856):routePalette[phase?phaseColor(m-16384):pathColor(m)]
 }
 c.putImageData(image,0,0);
 return layer
}
function drawRoutes(left,top){
 const unit=width/canvas.clientWidth;
 const pos=i=>[((i%6875+.5)*8-40000-left)/scale,((Math.floor(i/6875)+.5)*8-10000-top)/scale];
 ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
 if(routePoint.direct){
  ctx.save();ctx.setLineDash([5*unit,4*unit]);
  for(const id of routePoint.direct.points){
   ctx.beginPath();ctx.moveTo(...pos(routePoint.start));ctx.lineTo(...pos(id));
   ctx.lineWidth=3.5*unit;ctx.strokeStyle='#fff';ctx.stroke();
   ctx.lineWidth=2*unit;ctx.strokeStyle='#391942';ctx.stroke()
  }
  ctx.restore();
  for(const id of routePoint.direct.points){
   const [x,y]=pos(id);
   ctx.fillStyle='#391942';ctx.strokeStyle='#fff';ctx.lineWidth=1.5*unit;
   ctx.fillRect(x-4*unit,y-4*unit,8*unit,8*unit);
   ctx.strokeRect(x-4*unit,y-4*unit,8*unit,8*unit)
  }
 }
 if(routePoint.routes){
  for(let j=3;j>=0;j--){
   const {path}=routePoint.routes[j];
   ctx.beginPath();
   for(const i of path)ctx.lineTo(...pos(i));
   const width=unit*(1.6+3*focusWeight(routePoint.record,0,j));
   ctx.lineWidth=width+2.5*unit;ctx.strokeStyle='#092133';ctx.stroke();
   ctx.lineWidth=width;ctx.strokeStyle=lineColors[j];ctx.stroke()
  }
  for(const [j,{path}] of routePoint.routes.entries()){
   ctx.beginPath();ctx.arc(...pos(path[0]),5*unit,0,2*Math.PI);
   ctx.fillStyle=lineColors[j];ctx.fill();ctx.strokeStyle='#092133';ctx.lineWidth=2*unit;ctx.stroke()
  }
 }
 ctx.beginPath();ctx.arc(...pos(routePoint.start),6*unit,0,2*Math.PI);
 ctx.fillStyle='#092133';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2*unit;ctx.stroke();
 ctx.restore()
}
function drawMarinePaths(left,top){
 const enabled=marineMode();
 $('phaseNote').hidden=enabled!=='phase';
 $('pathNote').hidden=enabled!=='distances';$('pathScale').hidden=!enabled;
 if(!enabled)return;
 const msg=$('pathMessage');
 if(!field){
  if(routePoint)clearMarinePaths();
  msg.textContent='Activez la marée harmonique';return
 }
 let loading=false,failed=false;
 for(const group of visibleGroups){
  const t=group[Math.max(8,metres)]?.spatial;
  if(!t||t.paths)continue;
  if(t.failed){failed=true;continue}
  if(!t.loading&&!preview)loadDistances(t);
  loading=true
 }
 if(!routePoint){
  const status=loading?'Chargement…':failed?'Données partielles · réactivez pour réessayer':mobile?'Touchez une zone colorée':'Cliquez sur une zone colorée';
  if(msg.textContent!==status&&!msg.textContent.startsWith('Poids extrapolés')&&!msg.textContent.startsWith('Chemins indisponibles'))msg.textContent=status
 }
 if(loading||preview)return;
 field.pathLayer??=paintDistances(left,top);
 ctx.drawImage(field.pathLayer,0,0);
 if(routePoint?.direct)showPhaseComparison(routePoint);
 if(routePoint)drawRoutes(left,top)
}

// Counterfactual tide at the selected 8 m cell, ignoring barriers.
// Choose four Euclidean neighbours independently, breaking ties by node ID.
function directModel(start){
 const x=start%6875,y=Math.floor(start/6875),nearest=[];
 for(let k=0;k<nodeData.length;k+=stride){
  const d=(nodeData[k]-x)**2+(nodeData[k+1]-y)**2;
  if(nearest.length===4&&d>=nearest[3].d)continue;
  nearest.push({k,d});nearest.sort((a,b)=>a.d-b.d);nearest.length=Math.min(4,nearest.length)
 }
 const coastal=new Float64Array(71);
 const weights=nearest.map(({d})=>nearest[0].d===0?Number(d===0):1/d);
 const total=weights.reduce((a,b)=>a+b,0);
 const points=nearest.map(({k},j)=>{
  for(let i=0;i<71;i++)coastal[i]+=weights[j]/total*nodeData[k+2+i];
  return nodeData[k]+6875*nodeData[k+1]
 });
 return {coastal,points}
}
function nearbyHigh(model,t,radius){
 const step=HOUR/2;
 let best,prior;
 for(let at=t-radius;at<=t+radius;at+=step){
  const rate=harmonic(model,at)?.[1];
  if(prior>0&&rate<=0){
   let a=at-step,b=at;
   while(b-a>50){
    const mid=(a+b)/2;
    if(harmonic(model,mid)[1]>0)a=mid;else b=mid
   }
   const peak=Math.round((a+b)/2);
   if(best===undefined||Math.abs(peak-t)<Math.abs(best-t))best=peak
  }
  prior=rate
 }
 return best
}
function showPhaseComparison(point){
 const t=maxLoop?.peak.time??selected;
 if(point.from<=t&&t<point.until)return;
 const high=nearbyHigh(point.marine,t,8*HOUR);
 const direct=high===undefined?undefined:nearbyHigh(point.direct,high,2*HOUR);
 let text='Pleine mer indisponible';
 if(direct!==undefined){
  const date=paris(high);
  text='PM du '+date.slice(8,10)+'/'+date.slice(5,7)+' à '+date.slice(11,16)+' · '+phaseText(Math.round((high-direct)/1000))
 }
 $('pathValues').innerHTML='<span class="phaseDetail">'+text+'</span><span class="phaseDetail">Traits pleins · mer　┄ à vol d’oiseau</span>';
 // Switch to the next high exactly halfway between consecutive highs.
 const prev=high===undefined?undefined:nearbyHigh(point.marine,high-12*HOUR,3*HOUR);
 const next=high===undefined?undefined:nearbyHigh(point.marine,high+12*HOUR,3*HOUR);
 point.from=prev===undefined?t-HOUR:(prev+high)/2;
 point.until=next===undefined?t+HOUR:(next+high)/2
}
