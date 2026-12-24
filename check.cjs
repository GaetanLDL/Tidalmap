const fs=require('fs'),vm=require('vm');
const nodes={};
const node=id=>nodes[id]??={
 classList:{add(){},remove(){}},style:{},click(){this.onclick()},
 getBoundingClientRect:()=>({width:1000,height:1000,left:0,top:0}),
 setPointerCapture(){},getContext:()=>({createImageData(){return {}}})
};
Object.assign(global,{
 document:{getElementById:node,querySelector:node,addEventListener(){}},
 ResizeObserver:class{observe(){}},cancelAnimationFrame(){},requestAnimationFrame(){},
 fetch:async()=>{throw Error('offline')},assert:require('node:assert/strict')
});
let s=fs.readFileSync('page.html','utf8').replace('/*NAV*/',fs.readFileSync('navigation.js','utf8'));
vm.runInThisContext(s.split('<script>')[1].split('async function init')[0]+
`(async()=>{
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
 for(const step of [1,10,60]){
  $('step').value=step;let before=selected;$('play').click();
  await new Promise(r=>setTimeout(r,150));stop();
  assert(selected>before);assert.equal((selected-before)%(step*1000),0)
 }
 await update(Date.UTC(2026,1,1));assert.equal(level,null);
 console.log('Zoom, pan, pinch, reset, tide, playback and offline fallback passed');
 process.exit()
})()`)
