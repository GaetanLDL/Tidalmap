// Run from the repository root after fitting the stations.
const fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('tides.js','utf8').split('function harmonic(')[1].split('let curveDay')[0];
const models=require('../../harmonics.json'),HOUR=3600000;
const predict=Function('models','HOUR','return function harmonic('+src)(models,HOUR);
for(const name of ['renote','pleubian','milliau','portblanc','perros','grande']){
 const f=t=>predict(models[name],t);
 let peak=-Infinity,when;
 for(let t=Date.UTC(2020,0,1)-HOUR;t<Date.UTC(2036,0,1)-HOUR;t+=HOUR/6){
  const z=f(t)[0];
  if(z>peak){peak=z;when=t}
 }
 let a=when-HOUR/6,b=when+HOUR/6;
 while(b-a>1){let mid=Math.floor((a+b)/2);if(f(mid)[1]>0)a=mid;else b=mid}
 console.log(name,new Date(a).toISOString(),f(a)[0])
}
