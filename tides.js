// UTide astronomical arguments and nodal factors sampled weekly after
// removal of each constituent's fast rotation. UTC throughout.
const models=/*HARMONICS*/;
let station=models.pleubian;
const HOUR=3600000,DAY=24*HOUR;
function harmonic(st,t){
 if(st.coastal){
  const basis=basisAt(t);
  return basis?[dot71(st.coastal,0,basis[0]),100*dot71(st.coastal,0,basis[1])]:null
 }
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
function stationTide(t){
 if(!maxLoop)return harmonic(station,t);
 const {at,other,w,dw}=cycleBlend(t);
 const [z,v]=harmonic(station,at);
 if(!w)return [z,v];
 const [h,r]=harmonic(station,other);
 return [z+w*(h-z),v+w*(r-v)+100*dw*(h-z)]
}
let curveDay,curve,turns;
function localTide(t){
 if(t<Date.UTC(2020,0,1)-HOUR||t>=Date.UTC(2036,0,1)-HOUR)return null;
 const [height,rate]=stationTide(t);
 const start=Math.floor(t/DAY)*DAY;
 if(curveDay!==start){
  curveDay=start;curve=[];turns=[];
  // Sample previous cycles for retention only. Height and speed above
  // are always evaluated at the exact selected second.
  // Include the following high even for an instant just before midnight.
  let priorRate;
  for(let at=start-2*DAY;at<=start+2*DAY;at+=HOUR/12){
   const [z,v]=stationTide(at);
   if(priorRate>0&&v<=0||priorRate<0&&v>=0){
    const high=priorRate>0;
    let lo=at-HOUR/12,hi=at;
    while(hi-lo>100){
     const mid=(lo+hi)/2;
     if((stationTide(mid)[1]>0)===high)lo=mid;else hi=mid
    }
    const peak=(lo+hi)/2;
    const height=stationTide(peak)[0];
    if(peak<Date.UTC(2036,0,1)-HOUR)turns.push([peak,height,high]);
    if(high)curve.push([peak,height])
   }
   curve.push([at,z]);priorRate=v
  }
 }
 const direction=Math.abs(rate)<1?'Étale':rate>0?'Montante':'Descendante';
 return [height,direction,curve,rate]
}
// Rank complete low–high–low cycles by the largest adjacent tidal range.
// Use the same height and derivative as playback, including spatial weights.
async function largestRange(model,progress){
 const start=Date.UTC(2020,0,1)-HOUR,end=Date.UTC(2036,0,1)-HOUR;
 const step=HOUR/2;
 let previous=harmonic(model,start)[1],low,peak,best,cycles=0;
 for(let at=start+step;at<=end;at+=step){
  const rate=harmonic(model,at)[1];
  if((previous>0)!==(rate>0)){
   const high=previous>0;
   let a=at-step,b=at;
   while(b-a>100){
    const mid=(a+b)/2;
    if((harmonic(model,mid)[1]>0)===high)a=mid;else b=mid
   }
   const time=Math.round((a+b)/2),height=harmonic(model,time)[0];
   if(high)peak={time,height};
   else{
    if(low&&peak){
     cycles++;
     const range=peak.height-Math.min(low.height,height);
     if(!best||range>best.range)best={start:low.time,duration:time-low.time,range,low,peak,finalLow:{time,height}}
    }
    low={time,height};peak=null
   }
  }
  previous=rate;
  if(progress&&(at-start)%(30*DAY)===0){
   if(!progress((at-start)/(end-start)))return null;
   await new Promise(resolve=>setTimeout(resolve,0))
  }
 }
 return {...best,cycles}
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

let marksKey='';
function clearMarks(){
 marksKey='';
 $('tideMarks').innerHTML=''
}
function showMarks(predictions,mode){
 // The slider runs in Paris wall time, including on clock-change days.
 const key=day.value+'/'+mode;
 if(key===marksKey)return;
 marksKey=key;
 let html='';
 for(const [at,h,high] of predictions){
  const local=paris(at);
  if(local.slice(0,10)!==day.value)continue;
  const seconds=Number(local.slice(11,13))*3600+Number(local.slice(14,16))*60+Number(local.slice(17,19));
  const name=high?'Pleine mer':'Basse mer';
  const time=paris(Math.round(at/60000)*60000).slice(11,16);
  html+='<span class="'+(high?'high':'low')+'" style="left:'+100*seconds/86399+'%" aria-label="'+name+' à '+time+', '+plotHeight(h)+'">'+(high?'PM':'BM')+'</span>'
 }
 $('tideMarks').innerHTML=html
}
function showTurns(t,mode,points){
 let predictions=turns;
 if(mode==='old')predictions=events.map(([at,h])=>[at,h,h>0]);
 if(mode==='weather'){
  predictions=[];
  for(let i=1;i<points.length-1;i++){
   const [at,h]=points[i],a=points[i-1][1],b=points[i+1][1];
   if(h>a&&h>=b||h<a&&h<=b)predictions.push([at,h,h>a])
  }
 }
 showMarks(predictions,mode);
 const first=predictions.findIndex(([at])=>at>=t);
 for(let i=0;i<2;i++){
  const key=i?'secondTurn':'firstTurn';
  const next=first<0?null:predictions[first+i];
  const label=$(key+'Label'),target=$(key+'Time'),value=$(key+'Level');
  const name=next?(next[2]?'Pleine mer':'Basse mer'):'—';
  if(label.textContent!==name){
   label.textContent=name;
   label.classList.toggle('low',!!next&&!next[2])
  }
  let text='—',height='—';
  if(next){
   const [at,h]=next,when=paris(Math.round(at/60000)*60000);
   const date=when.slice(0,10)===day.value?'':when.slice(0,10).split('-').reverse().join('/')+' ';
   text=date+when.slice(11,16);
   height=plotHeight(h)
  }
  if(value.textContent!==height)value.textContent=height;
  if(target.textContent!==text)target.textContent=text
 }
 $('turns').hidden=false
}

// A Paris calendar day lasts 23, 24 or 25 hours. Use actual instants for x.
function plotDay(date){
 const tomorrow=new Date(Date.parse(date+'T00:00:00Z')+DAY).toISOString().slice(0,10);
 const start=instant(date+'T00:00:00'),end=instant(tomorrow+'T00:00:00');
 const points=[];
 for(let at=start;at<=end;at+=HOUR/12)points.push([at,stationTide(at)[0]]);
 // The cached extrema cover two days on either side of the UTC date.
 localTide(start+12*HOUR);
 return {start,end,points,events:turns.filter(([at])=>at>=start&&at<end)}
}
let dailyPlot;
function updatePlot(){
 if(document.hidden||!Number.isFinite(selected))return;
 const date=day.value;
 const valid=date>='2020-01-01'&&date<='2035-12-31';
 if($('daily').hidden===valid)$('daily').hidden=!valid;
 if(!valid)return;
 const svg=$('dailyPlot'),w=svg.clientWidth;
 if(!w)return;
 const y=h=>136-h*16;
 if(!dailyPlot||dailyPlot.date!==date||dailyPlot.w!==w){
  const {start,end,points,events}=plotDay(date);
  const x=t=>30+(w-46)*(t-start)/(end-start);
  dailyPlot={date,w,start,end,x};
  svg.setAttribute('aria-valuemax',(end-start)/1000-1);
  $('plotDate').textContent=date.split('-').reverse().join('/');
  let html='<defs><linearGradient id="tideFill" x2="0" y2="1"><stop stop-color="#50dec9" stop-opacity=".32"/><stop offset="1" stop-color="#50dec9" stop-opacity=".02"/></linearGradient></defs>';
  for(const z of [-4,-2,0,2,4]){
   html+='<path d="M30 '+y(z)+'H'+(w-16)+'" stroke="'+(z?'#1e404c':'#527480')+'"/><text x="22" y="'+(y(z)+4)+'" text-anchor="end">'+(z>0?'+':'')+z+'</text>'
  }
  for(let h=0;h<=24;h+=w<540?6:3){
   const at=h===24?end:instant(date+'T'+String(h).padStart(2,'0')+':00:00');
   html+='<path d="M'+x(at)+' 46V229" stroke="#254451" stroke-dasharray="3 5"/><text x="'+x(at)+'" y="273" text-anchor="middle">'+h+' h</text>'
  }
  const path=points.map(([t,h],i)=>(i?'L':'M')+x(t).toFixed(2)+' '+y(h).toFixed(2)).join('');
  html+='<path d="'+path+'V241H30Z" fill="url(#tideFill)"/><path d="'+path+'" stroke="#83e9d8" stroke-width="2.5" fill="none"/>';
  const labels=[];
  for(const [at,h,high] of events){
   const color=high?'#ffcb8b':'#8cd5ff',px=x(at),py=y(h),margin=w<580?39:64,labelX=Math.max(margin,Math.min(w-margin,px));
   const time=paris(Math.round(at/60000)*60000).slice(11,16);
   const name=high?'Pleine mer':'Basse mer',value=plotHeight(h);
   labels.push(name+' à '+time+', '+value);
   html+='<g fill="'+color+'"><path stroke="'+color+'" opacity=".65" stroke-dasharray="2 3" d="M'+px+' '+py+'V'+(high?40:226)+'"/><circle cx="'+px+'" cy="'+py+'" r="4" stroke="#061f29"/>'+
    '<text text-anchor="middle" x="'+labelX+'" y="'+(high?15:238)+'" font-weight="600">'+(w<580?(high?'PM':'BM'):name)+' · '+time+
    '<tspan x="'+labelX+'" dy="15">'+value+'</tspan></text></g>'
  }
  svg.setAttribute('aria-label','Marée harmonique du '+$('plotDate').textContent+'. '+labels.join('. '));
  svg.innerHTML=html+'<line id="plotCursor" y1="42" y2="226" stroke="white" opacity=".65"/><circle id="plotDot" r="4" fill="white" stroke="#082732"/>'
 }
 const px=dailyPlot.x(selected),h=stationTide(selected)[0];
 $('plotCursor').setAttribute('x1',px);$('plotCursor').setAttribute('x2',px);
 $('plotDot').setAttribute('cx',px);$('plotDot').setAttribute('cy',y(h));
 $('plotValue').textContent=hour.value+' · '+plotHeight(h);
 svg.setAttribute('aria-valuenow',Math.floor((selected-dailyPlot.start)/1000));
 svg.setAttribute('aria-valuetext',$('plotValue').textContent)
}
const plotFormat=new Intl.NumberFormat('fr',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'always'});
function plotHeight(h){return plotFormat.format(h)+' m'}
const plot=$('dailyPlot');
new ResizeObserver(updatePlot).observe(plot);
let plotPointer=null,plotTouch=null;
function seekPlot(time){
 const {start,end}=dailyPlot;
 stop();endLoop();
 update(Math.max(start,Math.min(end-1000,Math.round(time/1000)*1000)))
}
function dragPlot(e){
 if(!dailyPlot||e.pointerId!==plotPointer)return;
 const {start,end,w}=dailyPlot;
 const fraction=(e.clientX-plot.getBoundingClientRect().left-30)/(w-46);
 seekPlot(start+fraction*(end-start))
}
plot.onpointerdown=e=>{
 if(!dailyPlot||e.button!==0||plotPointer!==null)return;
 plotPointer=e.pointerId;
 plot.setPointerCapture(plotPointer);
 // Wait for horizontal intent so scrolling past the plot preserves playback.
 plotTouch=e.pointerType==='touch'?[e.clientX,e.clientY]:null;
 if(!plotTouch)dragPlot(e)
};
plot.onpointermove=e=>{
 if(plotPointer!==e.pointerId)return;
 if(plotTouch){
  const dx=Math.abs(e.clientX-plotTouch[0]),dy=Math.abs(e.clientY-plotTouch[1]);
  if(Math.max(dx,dy)<6)return;
  if(dy>dx){plotPointer=null;return}
  plotTouch=null
 }
 dragPlot(e)
};
plot.onpointerup=e=>{dragPlot(e);if(e.pointerId===plotPointer)plotPointer=null};
plot.onlostpointercapture=plot.onpointercancel=e=>{if(e.pointerId===plotPointer)plotPointer=null};
plot.onkeydown=e=>{
 if(!dailyPlot)return;
 const delta=(e.shiftKey?15:1)*60000;
 const time={ArrowLeft:selected-delta,ArrowRight:selected+delta,Home:dailyPlot.start,End:dailyPlot.end}[e.key];
 if(!Number.isFinite(time))return;
 e.preventDefault();e.stopPropagation();seekPlot(time)
};
