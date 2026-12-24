// UTide astronomical arguments and nodal factors sampled weekly after
// removal of each constituent's fast rotation. UTC throughout.
const models=/*HARMONICS*/;
const HOUR=3600000,DAY=24*HOUR;
function harmonic(st,t){
 const h=(t-models.epoch)/HOUR,week=Math.floor(h/168),u=h/168-week;
 const a=st.coeff[week],b=st.coeff[week+1];
 if(!a||!b)return null;
 let z=st.mean,rate=0;
 for(let j=0;j<st.omega.length;j++){
  const w=st.omega[j],i=2*j,dx=b[i]-a[i],dy=b[i+1]-a[i+1];
  const x=a[i]+dx*u,y=a[i+1]+dy*u,c=Math.cos(w*h),s=Math.sin(w*h);
  z+=x*c-y*s;
  rate+=(dx*c-dy*s)/168-w*(x*s+y*c)
 }
 return [z,rate*100]
}
let curveDay,curve;
function renote(t){
 if(t<Date.UTC(2020,0,1)-HOUR||t>=Date.UTC(2036,0,1)-HOUR)return null;
 const [height,rate]=harmonic(models.renote,t);
 const start=Math.floor(t/DAY)*DAY;
 if(curveDay!==start){
  curveDay=start;curve=[];
  // Sample previous cycles for retention only. Height and speed above
  // are always evaluated at the exact selected second.
  // Include the following high even for an instant just before midnight.
  let priorRate;
  for(let at=start-2*DAY;at<=start+2*DAY;at+=HOUR/12){
   const [z,v]=harmonic(models.renote,at);
   if(priorRate>0&&v<0){
    let lo=at-HOUR/12,hi=at;
    while(hi-lo>100){
     const mid=(lo+hi)/2;
     if(harmonic(models.renote,mid)[1]>0)lo=mid;else hi=mid
    }
    const peak=(lo+hi)/2;
    curve.push([peak,harmonic(models.renote,peak)[0]])
   }
   curve.push([at,z]);priorRate=v
  }
 }
 const direction=Math.abs(rate)<1?'Étale':rate>0?'Montante':'Descendante';
 return [height,direction,curve,rate]
}
function speedText(rate){
 return Number.isFinite(rate)?(rate>0?'+':'')+rate.toLocaleString('fr',{minimumFractionDigits:1,maximumFractionDigits:1})+' cm/h':''
}
let speed='',chartDate='',observed=[],requestId=0;
function chartTime(s){return instant(s+'T00:00:00')}
function plotGauge(date){
 const start=chartTime(date),end=chartTime(new Date(start+27*HOUR).toISOString().slice(0,10));
 const x=t=>32+360*(t-start)/(end-start),y=h=>143-h*12;
 const path=(values,color)=>{
  let last=-Infinity,d='';
  for(const [t,h] of values){
   if(t<start||t>end||!Number.isFinite(h))continue;
   d+=(t-last>15*60000?'M':'L')+x(t).toFixed(2)+' '+y(h).toFixed(2)+' ';last=t
  }
  return '<path fill="none" stroke="'+color+'" stroke-width="2.2" d="'+d+'"/>'
 };
 const series=[];
 for(let t=start;t<=end;t+=600000){
  const pair=harmonic(models.roscoff,t);if(pair)series.push([t,pair[0]])
 }
 let svg='';
 for(let h of [0,5,10])svg+='<path stroke="#44626a" d="M32 '+y(h)+'H392"/><text x="4" y="'+(y(h)+4)+'">'+h+'</text>';
 for(let k of [0,6,12,18,24]){
  const t=k===24?end:instant(date+'T'+String(k).padStart(2,'0')+':00:00');
  svg+='<text x="'+x(t)+'" y="163" text-anchor="middle">'+k+'h</text>'
 }
 $('gaugePlot').innerHTML=svg+path(series,'#85e8d2')+path(observed,'#ffb376')+'<line id="cursor" y1="8" y2="144" stroke="white" opacity=".65"/>';
 $('gaugePlot').dataset.start=start;$('gaugePlot').dataset.end=end;
}
function gaugeCursor(){
 const svg=$('gaugePlot'),start=+svg.dataset.start,end=+svg.dataset.end;
 const x=32+360*(selected-start)/(end-start);
 $('cursor').setAttribute('x1',x);$('cursor').setAttribute('x2',x);
 const row=observed.findLast(([time])=>time<=selected);
 const model=harmonic(models.roscoff,selected);
 $('gaugeValue').textContent=model?'Calcul à Roscoff · '+model[0].toFixed(2)+' m':'';
 if(row&&selected-row[0]<15*60000&&model){
  const at=harmonic(models.roscoff,row[0])[0],gap=100*(row[1]-at);
  $('gaugeValue').textContent=paris(row[0]).slice(11,16)+' · Calcul '+at.toFixed(2)+' m · Mesure '+row[1].toFixed(2)+' m · Écart '+(gap>=0?'+':'')+Math.round(gap)+' cm'
 }
}
async function gauge(refresh=false){
 if(!$('comparison').open||!Number.isFinite(selected))return;
 const date=day.value;
 if(chartDate===date&&!refresh){gaugeCursor();return}
 const id=++requestId;
 chartDate=date;observed=[];plotGauge(date);gaugeCursor();
 const stamp=t=>new Date(t).toISOString().replace('.000','');
 const start=+$('gaugePlot').dataset.start,end=+$('gaugePlot').dataset.end;
 if(start>Date.now()){$('gaugeInfo').textContent='Mesures indisponibles pour une date future.';return}
 $('gaugeInfo').textContent='Lecture de REFMAR…';
 try{
  const query=new URLSearchParams({sources:1,dtStart:stamp(start),dtEnd:stamp(end),interval:10});
  const response=await fetch('https://services.data.shom.fr/maregraphie/observation/json/54?'+query,{signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error();
  const data=await response.json();
  if(id!==requestId)return;
  observed=data.data.filter(r=>Number.isFinite(r.value)).map(r=>[Date.parse(r.timestamp.replaceAll('/','-').replace(' ','T')+'Z'),r.value]).filter(([t])=>Number.isFinite(t)).sort((a,b)=>a[0]-b[0]);
  plotGauge(date);gaugeCursor();
  $('gaugeInfo').textContent=observed.length?observed.length+' mesures brutes REFMAR · heure de Paris':'Aucune mesure pour ce jour.'
 }catch{if(id===requestId)$('gaugeInfo').textContent='Observations indisponibles. La prédiction reste accessible hors ligne.'}
}
$('comparison').ontoggle=()=>gauge();
$('reload').onclick=()=>gauge(true);
