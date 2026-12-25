const fs=require('fs'),vm=require('vm');
const nodes={};
const node=id=>nodes[id]??={
 dataset:{},
 addEventListener(){},parentElement:{addEventListener(){},classList:{contains:()=>false}},setAttribute(){},classList:{add(){},remove(){},toggle(){}},style:{setProperty(name,value){this[name]=value}},click(){this.onclick()},
 getBoundingClientRect:()=>({width:1000,height:1000,left:0,top:0}),
 setPointerCapture(){},getContext:()=>({createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}}})
};
Object.assign(global,{
 location:{search:""},window:{addEventListener(){}},
 document:{getElementById:node,querySelector:node,addEventListener(){}},
 ResizeObserver:class{observe(){}},cancelAnimationFrame(){},requestAnimationFrame(){},
 fetch:async()=>{throw Error('offline')},assert:require('node:assert/strict')
});
let s=fs.readFileSync('page.html','utf8').replace('/*NAV*/',fs.readFileSync('navigation.js','utf8')).replace('/*POOLS*/',fs.readFileSync('retention.js','utf8'));
s=s.replace('/*TERRAIN*/',fs.readFileSync('terrain.js','utf8'));
for(const id of ['changes','gpu','mosaic','velocity'])s=s.replace('/*'+id.toUpperCase()+'*/',fs.readFileSync(id+'.js','utf8'));
s=s.replace('/*TIDES*/',fs.readFileSync('tides.js','utf8')).replace('/*HARMONICS*/',fs.readFileSync('harmonics.json','utf8'));
vm.runInThisContext(s.split('<script>')[1].split('async function init')[0]+
`(async()=>{
 const [east,north]=lambert93(48.830,-3.510);
 assert.ok(Math.abs(east-222634.30)<.01&&Math.abs(north-6878571.71)<.01);
 assert.deepEqual(views.laneros,[0,-5000,10000]);
 const example={'0,0':1,'1,0':2,'0,-1':3,'1,-1':4,'-1,0':5};
 assert.deepEqual(Object.values(zoneBlocks(example,'laneros')),[3,4,1,2]);
 assert.deepEqual(views.paimpol,[5000,5000,10000]);
 assert.deepEqual(Object.keys(zoneBlocks({},'paimpol')),['1,1','2,1','1,2','2,2']);
 assert.equal(zoneBlocks(example,'pleubian'),example);
 assert.deepEqual(views.pleubian,[-15000,-10000,30000]);
 assert.deepEqual(views['0235_6875'],[-15000,5000,5000]);
 assert.deepEqual(views['0235_6870'],[-15000,10000,5000]);
 assert.deepEqual(views['0245_6865'],[-5000,15000,5000]);
 assert.deepEqual(views['0250_6865'],[0,15000,5000]);
 for(let row=0;row<5;row++)for(let col=0;col<5;col++){
  const id='0'+(240+5*col)+'_'+(6890-5*row);
  assert.deepEqual(views[id],[(col-2)*5000,(row-2)*5000,5000]);
 }
 assert.deepEqual([.2,1,1.99,2,3.8,4,8,50].map(resolution),[1,1,1,2,2,4,8,8]);
 const photoPixels=new Uint8ClampedArray(64*64*4);
 for(let i=0;i<64*64;i++)photoPixels.set([40,65,73,255],i*4);
 photoPixels.fill(255,0,64*10*4);
 photoPixels.fill(255,64*32*4+32*4,64*32*4+33*4);
 photoPixels.fill(255,photoPixels.length-12);
 assert(fillPhotoGaps(photoPixels,64,64,[45,66,78]));
 assert.deepEqual([...photoPixels.slice(0,4)],[45,66,78,255]);
 assert.equal(photoPixels[(64*32+32)*4],255);
 assert.equal(photoPixels.at(-4),255);
 assert.equal(photoPixels[64*11*4],40);
 assert(!fillPhotoGaps(photoPixels,64,64,[45,66,78]));
 const cells=new Uint8ClampedArray([128,0,100,0,128,10,120,1,128,40,140,2,128,90,160,3]);
 cells.spill=new Uint16Array([600,610,645,690]);
 const overview=coarsen(cells,2);
 assert.deepEqual([...overview],[128,40,130,2]);assert.equal(overview.spill[0],645);
 cells.fill(255);assert.equal(coarsen(cells,2)[0],255);
 const one=new Uint8ClampedArray([126,92,128,0]);
 one.spill=new Uint16Array([450]);
 grid.set('0,0',{1:[one]});
 const slope=(x,y)=>({z:600+3*x+4*y,sill:0});
 assert.equal(coastVelocity(0,3,7,4,1,-100),20);
 assert.equal(coastVelocity(0,1,1,0,1,100),null);
 assert.equal(coastVelocity(0,20,0,20,1,100),null);
 const strip={X:[0,1],Y:[0,1,2,3],nx:2,ny:4,z:[0,100,49,51,49,51,0,100],s:new Uint16Array(8)};
 assert.equal(speedSegments(strip,50,1,100).length,2);
 strip.z=[45,55,45,55,45,55,45,55];
 assert.equal(speedSegments(strip,50,1,100).length,3);
 strip.s.fill(90);
 assert.equal(speedSegments(strip,50,1,100).length,0);
 strip.s.fill(65534);
 assert.equal(speedSegments(strip,50,1,100).length,0);
 assert.equal(speedCeiling(Array.from({length:100},(_,i)=>[0,0,0,0,i===99?5000:20])),20);
 for(const rate of [-100,0,100])assert.equal(shorelineSpeed(0,0,1,0,rate,2,slope),Math.abs(rate)/5);
 assert.equal(shorelineSpeed(0,0,2,0,100,4,slope),20);
 assert.equal(shorelineSpeed(0,0,1,0,100,2,()=>null),null);
 assert.equal(shorelineSpeed(0,0,1,0,100,2,(x,y)=>({...slope(x,y),sill:700})),null);
 const probeCell=terrainAt(0,0);
 assert.deepEqual(probeCell,{z:180,sill:450});
 assert.equal(waterDepth(probeCell,-2,null,0),0);
 assert.equal(waterDepth(probeCell,0,null,0),4.2);
 assert.equal(waterDepth(probeCell,-2,{450:430},0),2.5);
 assert.equal(waterDepth(probeCell,-2,{450:430},250),0);
 assert.equal(waterDepth(probeCell,null,null,0),null);
 grid.clear();
 for(const step of [1,2,4,8]){
  metres=scale=step;width=8;height=1;
  grid.set('0,0',{[step]:[new Uint8ClampedArray(32).fill(255)]});
  const pixels=new Uint8ClampedArray(32);
  $('missing').checked=true;sampleView(0,0,pixels);
  assert.ok(pixels.every(channel=>channel===255));
  $('missing').checked=false;sampleView(0,0,pixels);
  assert.deepEqual([...pixels.slice(0,4)],[59,67,76,0]);
 }
 grid.clear();width=height=1200;metres=scale=1;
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
 timer=1;adapt(120,5000);assert.equal(edgeLimit(1920,1080),640);timer=null;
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
 $('edgeFactor').value=1;
 const original=img.data.slice();
 assert.equal(shoreline(),img);
 $('outline').checked=true;
 const rim=shoreline().data;
 assert(rim[77*4+1]<255);
 assert.equal(rim[78*4+1],255);
 assert.deepEqual(img.data,original);
 shoreMask[78]=255;assert.equal(shoreline().data[77*4],255);
 $('outline').checked=false;
 ground=new Int32Array(144);poolSurface=new Float32Array(144);
 level=0;metres=scale=1;
 for(const factor of [2,4,8]){
  $('edgeFactor').value=factor;
  for(const shape of ['pool','channel','beach']){
   shoreMask.fill(0);img.data.fill(255);ground.fill(601);
   for(let i=0;i<144;i++){
    if(i===78||(shape==='channel'&&i%12===6)||(shape==='beach'&&i%12>=6)){
     shoreMask[i]=254;ground[i]=shape==='pool'?595:597;img.data[i*4]=0
    }
   }
   for(const rim of [false,true]){
    $('outline').checked=rim;
    const result=shoreline().data;
    assert.equal(result[78*4],0);
    assert(result[77*4]>0&&result[77*4]<255);
    assert.equal(img.data[77*4],255)
   }
   $('outline').checked=false;
   if(shape==='beach'){
    const high=shoreline().data[77*4];
    level=-.01;assert(shoreline().data[77*4]>high);
    poolSurface[78]=poolSurface[66]=poolSurface[90]=600;
    assert.equal(shoreline().data[77*4],high);
    level=0;poolSurface.fill(0)
   }
   shoreMask[76]=255;assert.equal(shoreline().data[77*4],255)
  }
 }
 width=height=1200;
 const hr=3600000,cycle=[[0,4],[6*hr,-4],[12*hr,2],[18*hr,-4]];
 const peaks=[[0,4],[6*hr,-4],[12*hr,2],[18*hr,-4],[24*hr,5]];
 historyAt(peaks,6*hr,true);
 assert.equal(highReference(6*hr,lastHigh,nextHigh),3);
 assert.equal(highReference(3*hr,lastHigh,nextHigh),3.5);
 assert.equal(highReference(3*hr,[0,3],[12*hr,3]),3);
 const capped=cycleLevels(poolLevels(peaks,6*hr,-4,0,true),-4,lastHigh,3);
 assert.equal(capped[950],900);assert.equal(capped[780],780);assert(Number.isNaN(capped[1000]));
 historyAt(peaks,18*hr,true);
 assert.equal(highReference(18*hr,lastHigh,nextHigh),2);
 const lower=cycleLevels(poolLevels(peaks,18*hr,-4,0,true),-4,lastHigh,2);
 assert(Number.isNaN(lower[950]));assert.equal(lower[750],750);
 historyAt(peaks,12*hr,true);assert.equal(previous,2);
 const midnight=instant('2026-12-25T00:00:00');
 for(const at of [midnight-1000,midnight,midnight+1000]){
  historyAt(localTide(at)[2],at,false);
  assert(lastHigh[0]<at&&nextHigh[0]>at);
  assert.equal(highReference(at,lastHigh,nextHigh),lastHigh[1])
 }
 // A 6 cm depression, with the sea below its outlet.
 count=1;samples=new Uint32Array([32762|(128<<16)]);spills=new Uint16Array([600]);
 addresses=new Uint32Array([0]);level=-1;
 function held(minimum,peak,loss){
  const retained=poolLevels([],0,level,loss,false,peak,1);
  paintTide(img.data,true,retained,minimum);
  return shoreMask[0]>0
 }
 assert(!held(0,0,0));assert(held(0,.004,0));
 assert(!held(0,1,6));assert(held(0,1,5.6));assert(!held(1,1,5.6));
 assert(!held(5,1,1));assert(held(5,1,.9));assert(!held(6,1,0));
 for(const [h,mask] of [[-.01,0],[0,254],[.01,254],[-.01,0]]){
  level=h;paintTide(img.data,true,null,0);assert.equal(shoreMask[0],mask)
 }
 count=0;
 const depths=poolLevels(cycle,6*hr,-4,0,true);
 assert.equal(depths[480]-250,230);assert(Number.isNaN(depths[1000]));
 assert.equal(poolLevels(cycle,18*hr,-4,0,true)[900],900);
 assert.equal(poolLevels(cycle,6*hr,-4,2,true)[600],594);
 assert.equal(poolLevels(cycle,6*hr,-4,2,true,4,5)[600],590);
 assert(Number.isNaN(poolLevels(cycle,6*hr,-4,0,true,-2)[480]));
 assert.equal(poolLevels(cycle,3*hr,0,0,true)[480],600);
 zoom(.5,[.25,0]);assert.equal(cx+.25*span,3750);
 const pt=(pointerId,clientX)=>({pointerId,clientX,clientY:500,button:0});
 const mouse=x=>({...pt(1,x),pointerType:'mouse'});
 canvas.onpointerdown(mouse(250));assert.equal(canvas.dataset.pan,'pressed');
 canvas.onpointermove(mouse(350));assert.equal(canvas.dataset.pan,'moving');
 canvas.onpointercancel(mouse(350));assert.equal(canvas.dataset.pan,undefined);
 canvas.onpointerdown(pt(1,350));assert.equal(canvas.dataset.pan,undefined);
 assert.equal(cx,2875);
 canvas.onpointerdown(pt(2,650));canvas.onpointermove(pt(2,950));
 assert.equal(span,1250);
 canvas.onpointerup(pt(1));canvas.onpointerup(pt(2));
 cx=cy=2500;span=5000;
 $('mode').value='old';day.value='2026-12-24';hour.value='12:38';choose();
 assert(Math.abs(level+4.06)<.001);
 $('forwardDay').click();assert.equal(day.value,'2026-12-25');$('backDay').click();assert.equal(day.value,'2026-12-24');
 $('nextDay').click();assert.equal(day.value,'2026-12-25');assert.equal(hour.value,'12:38:00');
 assert.equal($('dayText').textContent,'25/12/2026');
 $('prevDay').click();assert.equal(day.value,'2026-12-24');
 day.value='2026-12-26';day.onchange();assert.equal(day.value,'2026-12-26');
 selectDay('2026-12-24');assert.equal(hour.value,'12:38:00');
 $('scrub').value=86399;$('scrub').oninput();
 assert.equal(hour.value,'23:59:59');assert.equal(day.value,'2026-12-24');
 $('scrub').value=0;$('scrub').oninput();assert.equal(hour.value,'00:00:00');
 hour.value='12:38';choose();assert.equal(+$('scrub').value,45480);
 manual.value=-4.5;manual.oninput();assert(Math.abs(previous-4.18)<.001);
 manual.value=5;manual.oninput();manual.value=-5;manual.oninput();assert.equal(previous,5);
 choose();assert.equal(manualMode,false);
 const sim=playbackClock(0,20,100);
 assert.equal(sim.at(1020),100000);
 sim.change(1020,10);
 assert.equal(sim.at(1520),105000);
 for(const step of [1,10,100,200,500,1000]){
  $('multiplier').value=step;let before=Math.floor(selected/1000)*1000,start=performance.now();togglePlayback();
  await new Promise(r=>setTimeout(r,150));stop();
  assert(selected>before);assert((selected-before)/step<=performance.now()-start+1)
 }
 $('mode').value='harmonic';
 const t=instant('2026-12-24T09:30:00');await update(t);
 assert(level!==null&&localTide(t)[3]<-100);
 assert.equal(models.pleubian.mean,.426);
 const peakTime=instant('2026-12-24T06:35:00');
 assert(Math.abs(harmonic(models.pleubian,peakTime)[0]-4.56)<.01);
 assert(harmonic(models.pleubian,peakTime-60000)[1]>0);
 assert(harmonic(models.pleubian,peakTime+60000)[1]<0);
 const numeric=(localTide(t+1000)[0]-localTide(t-1000)[0])*180000;
 assert(Math.abs(localTide(t)[3]-numeric)<.002);
 await update(instant('2026-12-24T22:40:00'));
 assert.equal($('dayText').textContent,'24/12/2026');
 updateReadout();
 assert.equal($('mapDate').textContent,'24/12/2026');
 assert.equal(($('tideMarks').innerHTML.match(/>BM</g)||[]).length,2);
 assert.equal(($('tideMarks').innerHTML.match(/>PM</g)||[]).length,2);
 assert($('firstTurnTime').textContent.includes('25/12/2026 01:00'));
 assert($('secondTurnTime').textContent.includes('25/12/2026 07:09'));
 assert.equal($('firstTurnLabel').textContent,'Basse mer');
 assert.equal($('secondTurnLabel').textContent,'Pleine mer');
 const lowIndex=turns.findIndex(([at])=>at>=selected);
 showTurns(turns[lowIndex][0]+1,'harmonic');
 assert.equal($('firstTurnLabel').textContent,'Pleine mer');
 assert.equal($('secondTurnLabel').textContent,'Basse mer');
 assert.equal($('firstTurnLevel').textContent,plotHeight(turns[lowIndex+1][1]));
 showTurns(selected,'harmonic');
 for(const high of [false,true]){
  const [at,h]=turns.find(([time,,peak])=>time>=selected&&high===peak);
  const sign=high?1:-1;
  assert(sign*harmonic(models.renote,at-60000)[1]>0);
  assert(sign*harmonic(models.renote,at+60000)[1]<0);
  assert.equal(h,harmonic(models.renote,at)[0]);
 }
 assert.equal(localTide(Date.UTC(2040,1,1)),null);
 for(const year of [2020,2025,2027,2035])assert(Number.isFinite(localTide(Date.UTC(year,1,1))[0]));
 $('mode').value='weather';await update(Date.UTC(2026,1,1));assert.equal(level,null);
 // The left tile is open water, the far right tile a disconnected pool.
 // Changing one must not invalidate the other or leave stale edge colours.
 width=193;height=37;scale=metres=1;preview=false;
 $('edgeFactor').value=4;$('outline').checked=true;
 img=ctx.createImageData(width,height);
 const total=width*height;
 samples=new Uint32Array(total);spills=new Uint16Array(total);addresses=new Uint32Array(total);
 shoreMask=new Uint8Array(total);poolSurface=new Float32Array(total);ground=new Int32Array(total);
 count=total;
 for(let i=0;i<total;i++){
  const x=i%width;
  ground[i]=x<32?500:x>160?650:900;
  samples[i]=(ground[i]+32168)|(128<<16);addresses[i]=i;
  spills[i]=x>160?800:ground[i]
 }
 indexRegions();level=0;
 const levels=new Float64Array(1201).fill(NaN);levels[800]=760;
 function checkBlocks(runs,table){
  const incremental=cpuFrame(runs,table,0,0,0).data.slice();
  assert.deepEqual(incremental,cpuFrame(null,table,0,0,0).data)
 }
 for(const [date,hours] of [['2026-03-29',23],['2026-10-25',25],['2026-12-24',24]]){
  const graph=plotDay(date);
  assert.equal(graph.end-graph.start,hours*HOUR);
  assert.equal(graph.points.length,12*hours+1);
  assert(graph.events.some(e=>e[2])&&graph.events.some(e=>!e[2]));
  for(const [at,z] of graph.events){
   assert.equal(paris(at).slice(0,10),date);
   assert.equal(harmonic(models.renote,at)[0],z)
  }
 }
 const full=changes(levels,0,'initial');
 assert.equal(full,null);checkBlocks(full,levels);
 assert.deepEqual(changes(levels,0,'initial'),[]);
 level=.2;
 const open=changes(levels,0,'initial');
 assert(open.length&&open.every(r=>r[2]<width));checkBlocks(open,levels);
 const drained=levels.slice();drained[800]=640;
 const poolOnly=changes(drained,0,'initial');
 assert(poolOnly.length&&poolOnly.every(r=>r[0]>0));checkBlocks(poolOnly,drained);
 level=-2;checkBlocks(changes(null,0,'initial'),null);
 assert.equal(changes(null,0,'new style'),null);
 fitNorth=true;canvas.clientWidth=1000;canvas.clientHeight=500;
 $('auto').checked=false;$('limit').value=640;resize();
 assert.equal(width*scale,5000);assert.equal(cy-height*scale/2,0);
 assert.equal(cx,2500);zoom(.5);const zoomed=span;resize();assert.equal(span,zoomed);
 $('mode').value='harmonic';await update(t);
 startPlayback();document.hidden=true;visibilityChanged();
 assert(!timer&&resumePlayback);
 const frozen=selected;await update(t+HOUR);assert.equal(selected,frozen);
 document.hidden=false;visibilityChanged();assert(timer);assert.equal(selected,frozen);
 stop();document.hidden=true;visibilityChanged();document.hidden=false;visibilityChanged();
 assert(!timer&&!live);
 console.log('Zoom, pan, pinch, day controls, tide, playback, offline fallback and incremental rendering passed');
 process.exit()
})()`)
