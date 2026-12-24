// Lookup by sill elevation in cm relative to -6 m IGN69. NaN means no known filling.
let series=[], cosine=false, manualMode=false, previous=null;
let lastHigh=null,nextHigh=null;
function historyAt(points,t,curved){
 series=points;cosine=curved;manualMode=false;lastHigh=nextHigh=null;
 for(let i=0;i<points.length;i++){
  const [time,h]=points[i];
  if(!Number.isFinite(h)){
   if(time>t)break;
   lastHigh=null;continue
  }
  const high=curved?h>0:i>0&&i+1<points.length&&h>points[i-1][1]&&h>=points[i+1][1];
  if(!high)continue;
  if(time>t){nextHigh=points[i];break}
  lastHigh=points[i]
 }
 previous=lastHigh?.[1]??null
}
function highReference(t,last,next){
 if(!last)return null;
 if(!next||next[1]>=last[1])return last[1];
 const fraction=Math.min(1,Math.max(0,(t-last[0])/(next[0]-last[0])));
 return last[1]+fraction*(next[1]-last[1])
}
// Only a sill crossed at the previous high can retain water. A falling
// reference limits the surface of an isolated pool without drying it abruptly.
function cycleLevels(levels,h,last,reference){
 if(!last)return levels;
 const sea=600+100*h,cap=600+reference*100,peak=600+last[1]*100;
 for(let s=1;s<levels.length;s++){
  if(s>=peak-1e-8)levels[s]=NaN;
  else if(Number.isFinite(levels[s]))levels[s]=Math.max(sea,Math.min(cap,levels[s]))
 }
 return levels
}
function poolLevels(points,t,h,rate,curved,override=null,hours=0){
 const out=new Float64Array(1201).fill(NaN);
 if(h===null)return out;
 const sea=600+h*100;
 if(override!==null){
  for(let s=1;s<=1200&&s<Math.round(600+100*override);s++)
   out[s]=Math.max(sea,s-rate*hours);
  return out
 }
 // Traverse falling segments newest first. An earlier higher tide may have
 // supplied a basin that was never reached by the latest high tide.
 // Lower sills have already been assigned by a more recent fall.
 let first=1;
 for(let i=points.length-2;i>=0;i--){
  const [a,x]=points[i],[b,y]=points[i+1];
  if(a>t||x<=y||!Number.isFinite(x+y))continue;
  const peak=Math.ceil(600+100*x-1e-8);
  for(let s=first;s<peak&&s<=1200;s++){

   const f=Math.min(1,Math.max(0,(600+100*x-s)/(100*(x-y))));
   const crossing=a+(b-a)*(curved?Math.acos(1-2*f)/Math.PI:f);
   const elapsed=Math.max(0,t-crossing)/3600000;
   out[s]=Math.max(sea,s-rate*elapsed)
  }
  first=Math.max(first,peak);
 }
 return out
}
function pools(){
 const override=$('custom').checked;
 $('peak').disabled=$('elapsed').disabled=!override;
 const automatic=!override&&!manualMode&&level!==null;
 const cycle=automatic&&$('cycle').checked;
 const reference=highReference(selected,lastHigh,nextHigh);
 const format=h=>h.toFixed(2).replace('.',',')+' m';
 const describe=pair=>pair?paris(pair[0]).slice(5,16).replace('T',' ').replace(/^(..)-(..)/,'$2/$1')+' · '+format(pair[1]):'inconnue';
 $('cycle').disabled=!automatic;
 $('prior').textContent=override?'Pleine mer imposée':manualMode?'Maximum manuel · '+format(previous):
  level===null?'Niveau indisponible':'Dernière pleine mer · '+describe(lastHigh)+'\nProchaine pleine mer · '+describe(nextHigh);
 $('reference').textContent=!cycle||!$('retain').checked?'':!lastHigh?'Pas de pleine mer précédente connue':
  (nextHigh&&nextHigh[1]<lastHigh[1]?'Interpolation descendante':'Dernière hauteur maintenue')+' · '+format(reference)+' IGN69';
 if(!$('retain').checked||level===null)return null;
 const rate=Math.max(0,+$('drain').value);
 const result=poolLevels(series,selected,level,rate,cosine,override?Number($('peak').value):manualMode?previous:null,
  override?Math.max(0,+$('elapsed').value):0);
 return cycle?cycleLevels(result,level,lastHigh,reference):result
}
for(const id of ['cycle','retain','minimum','drain','custom','peak','elapsed'])$(id).oninput=draw;
