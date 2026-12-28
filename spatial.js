// Spatial harmonic mode. Each 8 m record holds four sea-connected nodes
// and three weights. The first weight completes the sum to exactly 65535.
const spatialFiles=/*SPATIAL_FILES*/null;
const maxCycles=/*MAX_CYCLES*/null;
const rangeMM=maxCycles.mm;
function storedMaxCycle(record){
 if(!record)return maxCycles.fallback;
 const [low,peak,finalLow]=maxCycles.seconds.map((times,i)=>({
  time:maxCycles.epoch+Math.round(1000*mix4(times,record,0)),
  height:mix4(maxCycles.heights[i],record,0)/1000
 }));
 return {low,peak,finalLow,start:low.time,duration:finalLow.time-low.time,
  range:peak.height-Math.min(low.height,finalLow.height)}
}
const fixedStation=station;
let nodeData=null,nodeTask=null,field=null,focusKey='',fieldFailed=false;
const stride=73;
async function spatialBytes(name){
 const script=document.createElement('script');
 script.src='Tidalmap-data/spatial/'+name;
 try{
  await new Promise((ok,fail)=>{script.onload=ok;script.onerror=fail;document.head.append(script)});
  const gzip=Uint8Array.from(atob(script.spatial),c=>c.charCodeAt(0));
  const stream=new Blob([gzip]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer())
 }finally{script.remove()}
}
async function readBase(key,urls,step){
 const terrain=readGrid(urls[frameIndex(step)],step);
 if(!spatialFiles||fieldFailed)return terrain;
 const [x,y]=key.split(',').map(Number);
 const id=String(zoneWest/1000+5*x).padStart(4,'0')+'_'+(zoneNorth/1000-5*y);
 const n=Math.ceil(5000/step);
 try{
  nodeTask??=spatialBytes(spatialFiles.points).then(a=>{nodeData=new Float32Array(a.buffer)});
  const [tiles,a]=await Promise.all([terrain,spatialBytes(spatialFiles.tiles[id][Math.log2(step/8)]),nodeTask]);
  if(a.length!==14*n*n||nodeData.length%stride)throw Error('Table maritime invalide');
  const data=new Uint16Array(n*n*7);
  for(let i=0;i<7;i++){
   const off=i*2*n*n;
   for(let j=0;j<n*n;j++)data[7*j+i]=a[off+j]|a[off+n*n+j]<<8
  }
  tiles.spatial={step,n,data,id};
  return tiles
 }catch(e){
  // If terrain failed, let the normal retry handler deal with that tile.
  const tiles=await terrain;
  fieldFailed=true;console.warn('Marée spatiale indisponible',e);return tiles
 }
}
function spatialActive(){
 return spatialFiles&&!fieldFailed&&nodeData&&$('mode').value==='harmonic'&&!manualMode&&level!==null
}
function spatialTable(x,y){
 const bx=Math.floor(x/5000),by=Math.floor(y/5000);
 return grid.get(bx+','+by)?.[Math.max(metres,8)]?.spatial
}
function recordAt(table,x,y){
 const u=x-5000*Math.floor(x/5000),v=y-5000*Math.floor(y/5000);
 return 7*(Math.floor(v/table.step)*table.n+Math.floor(u/table.step))
}
function mix4(values,d,k){
 const a=values[d[k]];
 return a+((values[d[k+1]]-a)*d[k+4]+(values[d[k+2]]-a)*d[k+5]+(values[d[k+3]]-a)*d[k+6])/65535
}
// Common complex astronomical basis, normalized at the model epoch.
// Multiplying the fitted complex factors by this basis preserves phase.
function basisAt(t){
 const m=models.renote,h=(t-models.epoch)/HOUR,j=Math.floor(h/168),u=h/168-j;
 const a=m.coeff[j],b=m.coeff[j+1],ref=m.coeff[0];
 if(!a||!b)return null;
 const z=new Float64Array(71),v=new Float64Array(71);z[0]=1;
 for(let i=0;i<35;i++){
  const p=2*i,w=m.omega[i],c=Math.cos(w*h),s=Math.sin(w*h);
  const norm=Math.hypot(ref[p],ref[p+1]);
  const dx=(b[p]-a[p])/norm,dy=(b[p+1]-a[p+1])/norm;
  const x=a[p]/norm+dx*u,y=a[p+1]/norm+dy*u;
  z[p+1]=x*c-y*s;z[p+2]=-x*s-y*c;
  v[p+1]=(dx*c-dy*s)/168+w*z[p+2];
  v[p+2]=(-dx*s-dy*c)/168-w*z[p+1]
 }
 return [z,v]
}
function dot71(a,k,b){
 let h=0;for(let i=0;i<71;i++)h+=a[k+i]*b[i];
 return h
}
let focusRecord=null;
function focusWeight(d,k,j){
 return (j?d[k+3+j]:65535-d[k+4]-d[k+5]-d[k+6])/65535
}
// Blend the common basis once per frame for every coastal node.
// The derivative includes the change in blend weight (per hour).
function seaBasis(t){
 if(!maxLoop)return basisAt(t);
 const {at,other,w,dw}=cycleBlend(t);
 const pair=basisAt(at);
 if(!w)return pair;
 const [h,v]=pair,[b,r]=basisAt(other);
 for(let i=0;i<h.length;i++){
  v[i]+=w*(r[i]-v[i])+dw*(b[i]-h[i]);
  h[i]+=w*(b[i]-h[i])
 }
 return pair
}
function showSamples(h){
 const table=$('samples'),d=focusRecord;
 table.hidden=!d||!spatialActive();
 if(table.hidden)return;
 let total=0;
 const fmt=n=>n.toFixed(2).replace('.',',');
 for(let j=0;j<4;j++){
  const w=focusWeight(d,0,j),z=dot71(nodeData,(d[j]-1)*stride+2,h);
  const cells=table.rows[j+1].cells;
  cells[0].textContent=d[j];
  cells[1].textContent=fmt(100*w)+' %';
  cells[2].textContent=fmt(z)+' m';
  total+=w*z
 }
 table.rows[5].cells[1].textContent=fmt(total)+' m'
}
$('spatialDetails').ontoggle=()=>{
 if($('spatialDetails').open)showSamples(spatialActive()?seaBasis(selected)[0]:null)
};
function focusModel(d,k){
 const a=new Float64Array(71);
 for(let j=0;j<4;j++){
  const weight=focusWeight(d,k,j);
  const p=(d[k+j]-1)*stride+2;
  for(let i=0;i<71;i++)a[i]+=weight*nodeData[p+i]
 }
 return {coastal:a,mean:a[0]}
}
function changeFocus(d,k,near){
 const key=d?Array.from(d.subarray(k,k+7)).join('/'):'';
 if(key===focusKey)return;
 focusKey=key;
 focusRecord=d?d.slice(k,k+7):null;
 station=d?focusModel(d,k):fixedStation;
 curveDay=null;dailyPlot=null;marksKey='';
 const label=d?(near?'Point marin proche du centre':'Centre de la carte'):stationName;
 document.querySelector('#daily strong').textContent='Marée harmonique · '+label;
 if(d&&!manualMode&&Number.isFinite(selected))update(selected)
}
let fieldHistory={day:null},nextHistory=null;
function newHistory(day){
 const basis=[];
 for(let t=day-2*DAY;t<=day+2*DAY;t+=HOUR/2)basis.push(seaBasis(t)[0]);
 return {day,basis,series:new Map()}
}
function historyFor(id){
 const start=Math.floor(selected/DAY)*DAY;
 if(fieldHistory.day!==start){
  fieldHistory=nextHistory?.day===start?nextHistory:newHistory(start);
  nextHistory=null
 }
 return nodeHistory(fieldHistory,id)
}
function nodeHistory(history,id){
 const {day:start,basis,series}=history;
 let saved=series.get(id);
 if(saved)return saved;
 const s=new Float32Array(basis.length);
 for(let i=0;i<s.length;i++)s[i]=600+100*dot71(nodeData,(id-1)*stride+2,basis[i]);
 const peaks=[];
 for(let i=1;i<s.length-1;i++)if(s[i]>=s[i-1]&&s[i]>s[i+1]){
  const offset=.5*(s[i-1]-s[i+1])/(s[i-1]-2*s[i]+s[i+1]);
  peaks.push([start-2*DAY+(i+offset)*HOUR/2,s[i]+.25*(s[i+1]-s[i-1])*offset])
 }
 saved={s,peaks};series.set(id,saved);return saved
}
// Within one tidal cycle, only the linear cap changes. Keep the two
// extrema in contiguous arrays until a date, cycle or viewport change.
function updateExtrema(f,t){
 if(maxLoop){
  for(const id of f.ids)f.high[id]=f.cap[id]=600+maxCycles.heights[1][id]/10;
  return
 }
 const dayIndex=Math.floor(t/DAY);
 if(!f.extrema)f.extrema=new Float64Array(f.z.length*5);
 const a=f.extrema;
 if(f.extremaDay!==dayIndex){a.fill(0);f.extremaDay=dayIndex}
 for(let i=0;i<f.ids.length;i++){
  const id=f.ids[i],j=id*5;
  if(t<a[j]||t>=a[j+1]){
   const peaks=historyFor(id).peaks;
   let last,next,max=0;
   for(const p of peaks){
    if(p[0]>t){next=p;break}
    last=p;max=Math.max(max,p[1])
   }
   a[j]=last[0];a[j+1]=next[0];a[j+2]=last[1];a[j+3]=max;
   a[j+4]=Math.min(0,(next[1]-last[1])/(next[0]-last[0]))
  }
  f.high[id]=f.cycle?a[j+2]:a[j+3];
  f.cap[id]=f.cycle?a[j+2]+(t-a[j])*a[j+4]:a[j+3]
 }
}
// Spread the next UTC day's history over playback frames before midnight.
function prepareHistory(f,t){
 const day=(Math.floor(t/DAY)+1)*DAY;
 if(maxLoop||!timer||day-t>2*HOUR)return;
 if(nextHistory?.day!==day){if(!seaBasis(day+2*DAY))return;nextHistory=newHistory(day)}
 if(f.preparing!==nextHistory.day){f.preparing=day;f.cursor=0}
 const end=Math.min(f.ids.length,f.cursor+96);
 while(f.cursor<end)nodeHistory(nextHistory,f.ids[f.cursor++])
}
function fallingLevel(id,sill,rate){
 const time=maxLoop?loopTime(selected,maxLoop.start,maxLoop.duration):selected;
 const {s}=historyFor(id),now=(time-fieldHistory.day+2*DAY)*2/HOUR;
 for(let i=Math.floor(now);i>=0;i--){
  if(s[i]<sill||s[i+1]>=sill)continue;
  const when=i+(s[i]-sill)/(s[i]-s[i+1]);
  if(when<=now)return sill-rate*(now-when)/2
 }
 return -65536
}
function localPool(f,d,k,sill,tide,retained){
 if(!retained||sill===0)return NaN;
 if(f.override)return sill<f.overridePeak?Math.max(tide,sill-f.overrideLoss):NaN;
 if(mix4(f.high,d,k)<=sill)return NaN;
 let cap=Math.min(sill,mix4(f.cap,d,k));
 if(f.drain){
  let h=0,total=0;
  for(let j=0;j<4;j++){
   const id=d[k+j],key=id*1401+sill;
   let z=f.crossings.get(key);
   if(z===undefined){z=fallingLevel(id,sill,f.drain);f.crossings.set(key,z)}
   const weight=j?d[k+3+j]:65535-d[k+4]-d[k+5]-d[k+6];
   if(z!==-65536){h+=z*weight;total+=weight}
  }
  if(!total)return NaN;
  cap=Math.min(cap,h/total)
 }
 return Math.max(tide,cap)
}
function mapField(left,top){
 const n=nodeData.length/stride+1,used=new Uint8Array(n);
 const data=new Uint16Array(count*7),rows=new Float32Array(width*height);
 const f={data,rows,ids:[],z:new Float64Array(n),rate:new Float64Array(n),high:new Float64Array(n),cap:new Float64Array(n)};
 // At close zoom thousands of screen pixels can share the same 8 m
 // interpolation record. Map those pixels once when the viewport changes.
 const compact=!preview&&scale<4&&metres<=8;
 const col0=Math.floor(left/8),row0=Math.floor(top/8),pitch=Math.ceil(width*scale/8)+2;
 const cells=compact?new Int32Array(pitch*(Math.ceil(height*scale/8)+2)):null;
 if(compact){
  f.pixelCell=new Uint32Array(count);
  f.records=new Uint32Array(cells.length+1);
  f.used=0
 }
 let best=Infinity,closest=-1,table,oldX,oldY;
 for(let i=0;i<count;i++){
  const p=addresses[i],x=left+(p%width+.5)*scale,y=top+(Math.floor(p/width)+.5)*scale;
  const bx=Math.floor(x/5000),by=Math.floor(y/5000);
  if(bx!==oldX||by!==oldY){oldX=bx;oldY=by;table=spatialTable(x,y)}
  if(!table)continue;
  const k=recordAt(table,x,y),d=table.data;
  if(!d[k])continue;
  const at=i*7;
  if(compact){
   const slot=(Math.floor(y/8)-row0)*pitch+Math.floor(x/8)-col0;
   if(!cells[slot]){
    cells[slot]=++f.used;f.records[f.used]=at
   }
   f.pixelCell[i]=cells[slot]
  }
  for(let j=0;j<7;j++)data[at+j]=d[k+j];
  for(let j=0;j<4;j++)used[d[k+j]]=1;
  const dist=(x-cx)**2+(y-cy)**2;
  if(dist<best){best=dist;closest=at}
 }
 for(let i=1;i<n;i++)if(used[i])f.ids.push(i);
 const center=spatialTable(cx,cy),k=center?recordAt(center,cx,cy):0;
 if(!preview){
  if(center?.data[k])changeFocus(center.data,k,false);
  else if(closest>=0)changeFocus(data,closest,true)
 }
 return f
}
function updateField(fresh,left,top){
 if(spatialFiles){
  const text=fieldFailed?'Poids indisponibles · référence unique '+stationName:
   spatialActive()?'Marée variable dans l’espace · courbe et horaires au centre ou au point marin visible le plus proche. Survolez la carte pour lire le niveau local.':
   'Niveau uniforme · interpolation spatiale disponible en mode harmonique.';
  if($('fieldStatus').textContent!==text)$('fieldStatus').textContent=text
 }
 if(!spatialActive()){
  $('samples').hidden=true;
  field=null;
  if(fieldFailed&&station.coastal){
   changeFocus(null,0,false);
   if(!manualMode&&$('mode').value==='harmonic')update(selected)
  }
  return
 }
 if(fresh||!field)field=mapField(left,top);
 const f=field;
 f.cycle=$('cycle').checked;f.override=$('custom').checked;f.drain=Math.max(0,+$('drain').value);
 f.overridePeak=600+100*Number($('peak').value);
 f.overrideLoss=f.drain*Math.max(0,+$('elapsed').value);
 f.crossings=new Map();
 f.maximum=-Infinity;
 const retaining=$('retain').checked&&!f.override;
 const [h,v]=seaBasis(selected);
 if($('spatialDetails').open)showSamples(h);
 if(retaining){updateExtrema(f,selected);prepareHistory(f,selected)}
 for(let i=0;i<f.ids.length;i++){
  const id=f.ids[i],k=(id-1)*stride+2;
  let z=0,r=0;
  for(let j=0;j<71;j++){const c=nodeData[k+j];z+=c*h[j];r+=c*v[j]}
  f.z[id]=600+100*z;f.rate[id]=100*r;
  if(f.z[id]>f.maximum)f.maximum=f.z[id]
 }
 f.z[0]=600+level*100;f.rate[0]=verticalRate;
}
// Four floats per visible marine cell. High water and pool limits are
// interpolated before the shader applies each 1 m pixel's own spill threshold.
function cellSurfaces(retained){
 const f=field,d=f.data;
 f.texture??=new Float32Array(4*512*Math.ceil((f.used+1)/512));
 const a=f.texture;
 a[0]=600+100*level;a[1]=-1;a[2]=0;a[3]=Math.floor(a[0]);
 for(let j=1;j<=f.used;j++){
  const i=j*4,k=f.records[j],h=mix4(f.z,d,k);
  a[i]=h;a[i+1]=retained?Math.ceil(mix4(f.high,d,k))-1:-1;
  a[i+2]=retained?mix4(f.cap,d,k):0;a[i+3]=Math.floor(h)
 }
}
function spatialSurfaces(retained,minimum,packed=false){
 if(!field)return;
 const f=field,d=f.data;
 if(packed)f.packed??=new Float32Array(1024*Math.max(1,Math.ceil(count/1024)));
 const output=packed?f.packed:f.rows;
 const simple=retained&&!f.override&&!f.drain;
 const z=f.z,high=f.high,cap=f.cap;
 for(let i=0,k=0;i<count;i++,k+=7){
  const x=d[k],y=d[k+1],b=d[k+2],c=d[k+3],u=d[k+4],v=d[k+5],w=d[k+6];
  const base=z[x],tide=base+((z[y]-base)*u+(z[b]-base)*v+(z[c]-base)*w)/65535;
  const s=spills[i],p=addresses[i];
  let h=tide>=s?tide:-1;
  if(h<0&&retained&&s>0&&s-ground[p]>minimum){
   if(simple&&x){
    const peak=high[x];
    if(peak+((high[y]-peak)*u+(high[b]-peak)*v+(high[c]-peak)*w)/65535>s){
     const first=cap[x];
     const pool=Math.max(tide,Math.min(s,first+((cap[y]-first)*u+(cap[b]-first)*v+(cap[c]-first)*w)/65535));
     if(pool-ground[p]>minimum+1e-8)h=pool
    }
   }else{
    const pool=x?localPool(f,d,k,s,tide,retained):retained[s];
    if(pool-ground[p]>minimum+1e-8)h=pool
   }
  }
  output[packed?i:p]=h
 }
}
function localWater(x,y,cell){
 if(!field)return null;
 const a=spatialTable(x,y);
 if(!a)return null;
 const k=recordAt(a,x,y),d=a.data;
 if(!d[k])return null;
 const tide=mix4(field.z,d,k),rate=mix4(field.rate,d,k);
 if(!tide)return null;
 const held=cell&&cell.sill<=1400?localPool(field,d,k,cell.sill,tide,probePools):NaN;
 const wet=cell&&cell.sill>tide&&cell.sill-cell.z>probeMinimum&&held-cell.z>probeMinimum+1e-8;
 return {sea:(tide-600)/100,rate,
  range:$('rangeMap').checked&&rangeMM&&cell?.sill<=1400?mix4(rangeMM,d,k)/1000:null,
  depth:cell?Math.max(0,(wet?held:cell.sill<=tide?tide:cell.z)-cell.z)/100:0}
}
if(spatialFiles){
 $('fieldStatus').dataset.enabled='1';
 $('regionalTide').hidden=true;
 $('datumInfo').textContent='sur la grille Manche Ouest. Les poids de quatre mailles suivent les chemins maritimes sur le relief à 8 m. Le niveau moyen IGN69 est estimé à partir de six références locales. Les trajets à pleine mer sont fixes. Les lacunes reliées au large sont supposées franchissables.';
 document.querySelector('#mode option[value="harmonic"]').textContent='Marée harmonique locale · Ifremer';
 $('fieldStatus').hidden=false;
 $('fieldStatus').textContent='Chargement des poids maritimes…'
}
