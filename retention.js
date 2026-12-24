// Lookup by sill elevation in cm relative to -6 m IGN69. NaN means no known filling.
let series=[], cosine=false, manualMode=false, previous=null;
function historyAt(points,t,curved){
 series=points;cosine=curved;manualMode=false;previous=null;
 for(let i=0;i<points.length;i++){
  const [time,h]=points[i];
  if(time>t)break;
  if((i>0?h>points[i-1][1]:curved)&&i+1<points.length&&h>=points[i+1][1])previous=h
 }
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
  const peak=Math.round(600+100*x);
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
 $('prior').textContent=override?'Pleine mer imposée':manualMode?'Maximum manuel · '+previous.toFixed(2)+' m IGN69':
   level===null||previous===null?'Historique indisponible':'Dernière pleine mer · '+previous.toFixed(2)+' m IGN69';
 if(!$('retain').checked||level===null)return null;
 const rate=Math.max(0,+$('drain').value);
 return poolLevels(series,selected,level,rate,cosine,override?Number($('peak').value):manualMode?previous:null,
  override?Math.max(0,+$('elapsed').value):0)
}
for(const id of ['retain','minimum','drain','custom','peak','elapsed'])$(id).oninput=draw;
