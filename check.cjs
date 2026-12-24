const fs=require('fs'),vm=require('vm');
const nodes={};
const node=id=>nodes[id]??={
 addEventListener(){},parentElement:{addEventListener(){},classList:{contains:()=>false}},setAttribute(){},classList:{add(){},remove(){}},style:{},click(){this.onclick()},
 getBoundingClientRect:()=>({width:1000,height:1000,left:0,top:0}),
 setPointerCapture(){},getContext:()=>({createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}}})
};
Object.assign(global,{
 document:{getElementById:node,querySelector:node,addEventListener(){}},
 ResizeObserver:class{observe(){}},cancelAnimationFrame(){},requestAnimationFrame(){},
 fetch:async()=>{throw Error('offline')},assert:require('node:assert/strict')
});
let s=fs.readFileSync('page.html','utf8').replace('/*NAV*/',fs.readFileSync('navigation.js','utf8')).replace('/*POOLS*/',fs.readFileSync('retention.js','utf8'));
s=s.replace('/*TERRAIN*/',fs.readFileSync('terrain.js','utf8'));
vm.runInThisContext(s.split('<script>')[1].split('async function init')[0]+
`(async()=>{
 assert.deepEqual([.2,1,1.99,2,3.8,4,8,50].map(resolution),[1,1,1,2,2,4,8,8]);
 const cells=new Uint8ClampedArray([128,0,100,0,128,10,120,1,128,40,140,2,128,90,160,3]);
 cells.spill=new Uint16Array([600,610,645,690]);
 const overview=coarsen(cells,2);
 assert.deepEqual([...overview],[128,40,130,2]);assert.equal(overview.spill[0],645);
 cells.fill(255);assert.equal(coarsen(cells,2)[0],255);
 const one=new Uint8ClampedArray([126,92,128,0]);
 grid.set('0,0',{1:[one]});assert.equal(elevation(0,0),-4.2);grid.clear();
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
 width=height=12;img=ctx.createImageData(12,12);
 shoreMask=new Uint8Array(144);img.data.fill(255);
 for(let i=0;i<144;i++)if(i%12>5){shoreMask[i]=254;img.data[i*4]=0}
 const original=img.data.slice(),filtered=shoreline().data.slice();
 assert.deepEqual(img.data,original);
 assert.notEqual(filtered[78*4],original[78*4]);
 assert.equal(filtered[78*4+1],255);
 $('outline').checked=true;assert(shoreline().data[78*4+1]<255);
 $('outline').checked=false;
 assert.equal(filtered[74*4],original[74*4]);assert.deepEqual(shoreline().data,filtered);
 $('softness').value=1;assert.notDeepEqual(shoreline().data,filtered);
 $('softness').value=3;shoreMask[77]=255;assert.equal(shoreline().data[78*4],original[78*4]);
 // A coarse shore crossing a source pixel with two dry and two wet samples.
 width=height=5;scale=2;level=0;timer=null;
 img=ctx.createImageData(5,5);img.data.fill(255);
 shoreMask=new Uint8Array(25);
 for(let i=0;i<25;i++)if(i%5>=2)shoreMask[i]=254;
 const detail=new Uint8ClampedArray(40000);
 detail.spill=new Uint16Array(10000);
 for(let i=0;i<10000;i++){
  detail.set([128,0,128,0],4*i);detail.spill[i]=i%1000<5?700:500;
 }
 grid.set('0,0',{1:[detail]});
 const refined=refineShore(0,0,false,null,5);
 assert.equal(fineMask[12],127);assert.equal(shoreMask[12],254);
 assert.equal(edgeCount,6);assert.equal(refined.data[0],255);
 assert.deepEqual([...img.data],Array(100).fill(255));
 timer=1;refineShore(0,0,false,null,5);assert.equal(fineMask[12],254);
 timer=null;grid.clear();
 width=height=1200;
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
