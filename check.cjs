const fs=require('fs'),vm=require('vm');
const nodes={};
const node=id=>nodes[id]??={
 parentElement:{addEventListener(){},classList:{contains:()=>false}},setAttribute(){},classList:{add(){},remove(){}},style:{},click(){this.onclick()},
 getBoundingClientRect:()=>({width:1000,height:1000,left:0,top:0}),
 setPointerCapture(){},getContext:()=>({createImageData(){return {}}})
};
Object.assign(global,{
 document:{getElementById:node,querySelector:node,addEventListener(){}},
 ResizeObserver:class{observe(){}},cancelAnimationFrame(){},requestAnimationFrame(){},
 fetch:async()=>{throw Error('offline')},assert:require('node:assert/strict')
});
let s=fs.readFileSync('page.html','utf8').replace('/*NAV*/',fs.readFileSync('navigation.js','utf8')).replace('/*POOLS*/',fs.readFileSync('retention.js','utf8'));
vm.runInThisContext(s.split('<script>')[1].split('async function init')[0]+
`(async()=>{
 $('auto').checked=true;$('limit').value=1440;$('fps').value=20;
 assert.equal(period(),50);
 assert.equal(edgeLimit(1920,1080),1440);
 span=150;assert.equal(edgeLimit(1920,1080),480);
 span=5000;preview=true;
 let beforeZoom=edgeLimit(1440,1440);
 width=height=beforeZoom;const originalBudget=budget;adapt(120,500);assert.equal(budget,originalBudget);assert(edgeLimit(1440,1440)<beforeZoom);
 panCost=0;adapt(4,1000);assert(edgeLimit(1440,1440)>beforeZoom*.75);
 width=height=1200;preview=false;assert.equal(edgeLimit(1440,1440),1440);
 $('auto').checked=false;$('limit').value=640;assert.equal(edgeLimit(1920,1080),640);
 assert.equal(tideCoefficient(instant('2026-12-24T12:37:59')),91);
 assert.equal(tideCoefficient(instant('2026-12-24T12:38:00')),95);
 assert.equal(tideCoefficient(instant('2026-12-25T00:00:00')),95);
 assert.equal(tideCoefficient(instant('2026-12-29T22:41:00')),73);
 assert.equal(tideCoefficient(instant('2026-12-30T12:00:00')),'—');
 $('auto').checked=true;timer=1;adapt(120,5000);assert.equal(budget,originalBudget);
 for(let i=0;i<6;i++)adapt(90,5100+i*90);
 assert(budget<originalBudget);timer=null;
 const hr=3600000,cycle=[[0,4],[6*hr,-4],[12*hr,2],[18*hr,-4]];
 const depths=poolLevels(cycle,6*hr,-4,0,true);
 assert.equal(depths[480]-250,230);assert(Number.isNaN(depths[1000]));
 assert.equal(poolLevels(cycle,18*hr,-4,0,true)[900],900);
 assert.equal(poolLevels(cycle,6*hr,-4,2,true)[600],594);
 assert.equal(poolLevels(cycle,6*hr,-4,2,true,4,5)[600],590);
 assert(Number.isNaN(poolLevels(cycle,6*hr,-4,0,true,-2)[480]));
 assert.equal(poolLevels(cycle,3*hr,0,0,true)[480],600);
 assert.equal(coverage(86,86,0),0);assert.equal(coverage(87,86,0),.5);assert.equal(coverage(87,86,25),0);assert.equal(coverage(89,86,25),1);
 zoom(.5,[.25,0]);assert.equal(cx+.25*span,3750);
 const pt=(pointerId,clientX)=>({pointerId,clientX,clientY:500,button:0});
 canvas.onpointerdown(pt(1,250));canvas.onpointermove(pt(1,350));
 assert.equal(cx,2875);
 canvas.onpointerdown(pt(2,650));canvas.onpointermove(pt(2,950));
 assert.equal(span,1250);
 canvas.onpointerup(pt(1));canvas.onpointerup(pt(2));$('whole').click();
 assert.equal(span,5000);assert.equal(cx,2500);
 day.value='2026-12-24';hour.value='12:38';choose();
 assert(Math.abs(level+4.06)<.001);
 $('nextDay').click();assert.equal(day.value,'2026-12-25');assert.equal(hour.value,'12:38:00');
 assert.equal($('fullDay').value,day.value);
 $('prevDay').click();assert.equal(day.value,'2026-12-24');
 $('fullDay').value='2026-12-26';$('fullDay').onchange();assert.equal(day.value,'2026-12-26');
 selectDay('2026-12-24');assert.equal(hour.value,'12:38:00');
 $('scrub').value=86399;$('scrub').oninput();
 assert.equal(hour.value,'23:59:59');assert.equal(day.value,'2026-12-24');
 $('scrub').value=0;$('scrub').oninput();assert.equal(hour.value,'00:00:00');
 hour.value='12:38';choose();assert.equal(+$('scrub').value,45480);
 manual.value=-4.5;manual.oninput();assert(Math.abs(previous-4.18)<.001);
 manual.value=5;manual.oninput();manual.value=-5;manual.oninput();assert.equal(previous,5);
 choose();assert.equal(manualMode,false);
 for(const step of [1,10,60]){
  $('step').value=step;let before=selected;$('play').click();
  await new Promise(r=>setTimeout(r,150));stop();
  assert(selected>before);assert.equal((selected-before)%(step*1000),0)
 }
 await update(Date.UTC(2026,1,1));assert.equal(level,null);
 console.log('Zoom, pan, pinch, reset, tide, playback and offline fallback passed');
 process.exit()
})()`)
