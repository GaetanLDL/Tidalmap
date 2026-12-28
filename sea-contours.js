// Surface elevations in centimetres relative to IGN69. A cell participates
// only if the local sea actually reaches it, regardless of retained water.
$('seaContours').onchange=$('seaInterval').onchange=draw;
function surfaceQuad(a,b,c,d,interval,x,y,emit){
 const lo=Math.min(a,b,c,d),hi=Math.max(a,b,c,d);
 if(!(hi>lo))return;
 for(let h=Math.ceil(lo/interval)*interval||0;h<hi;h+=interval){
  const pts=[];
  if((a>h)!==(b>h))pts.push(x+(h-a)/(b-a),y);
  if((b>h)!==(c>h))pts.push(x+1,y+(h-b)/(c-b));
  if((d>h)!==(c>h))pts.push(x+(h-d)/(c-d),y+1);
  if((a>h)!==(d>h))pts.push(x,y+(h-a)/(d-a));
  // Asymptotic decider for a saddle with four edge intersections.
  if(pts.length===8&&(a-h)*(c-h)<(b-h)*(d-h))pts.push(...pts.splice(0,2));
  for(let i=0;i<pts.length;i+=4){
   if(pts[i]!==pts[i+2]||pts[i+1]!==pts[i+3])emit(pts[i],pts[i+1],pts[i+2],pts[i+3],h)
  }
 }
}
// Pick a fixed text position in each screen cell from the terrain, not the
// moving contours. Prefer open water near the cell centre. Rebuild on pan/zoom.
function seaLabelGrid(unit){
 const cols=Math.max(1,Math.floor(width/(110*unit)));
 const rows=Math.max(1,Math.floor((height-110*unit)/(68*unit)));
 const dx=width/cols,dy=(height-110*unit)/rows;
 const slots=Array(cols*rows);
 if(dy<24*unit)return {unit,cols,dx,dy,slots};
 for(let i=0;i<count;i++){
  const p=addresses[i],x=p%width+.5,y=Math.floor(p/width)+.5;
  if(!field.data[i*7]||y<55*unit||y>=height-55*unit)continue;
  const col=Math.floor(x/dx),row=Math.floor((y-55*unit)/dy);
  const a=(col+.5)*dx,b=55*unit+(row+.5)*dy;
  if(Math.abs(x-a)>dx*.24||Math.abs(y-b)>dy*.31)continue;
  const k=row*cols+col;
  const score=Math.hypot(x-a,y-b)/unit+Math.max(0,spills[i]-120)*.1;
  if(!slots[k]||score<slots[k].score)slots[k]={x,y,score}
 }
 return {unit,cols,dx,dy,slots}
}
function selectSeaLabel(slot,x,y,h,unit){
 const d=((slot.x-x)**2+(slot.y-y)**2)/(unit*unit);
 // Keep the previous contour when two adjacent heights are nearly tied.
 const score=d+(slot.last===h?0:36);
 if(d>45*45||score>=slot.best)return;
 slot.best=score;slot.distance=d;slot.px=x;slot.py=y;slot.h=h
}
function drawSeaContours(compact){
 const enabled=$('seaContours').checked;
 $('seaOptions').hidden=!enabled;
 if(!enabled){if(field)field.contours=field.seaLabels=null;return}
 const note=$('seaNote');
 if(!field){
  note.textContent='Activez la marée harmonique locale Ifremer pour voir les variations de hauteur.';
  return
 }
 const step=Number($('seaInterval').value);
 const pitch=width+1;
 // A NaN border also excludes the last row and column without wrapping.
 const values=field.contours??=new Float32Array(pitch*(height+1)).fill(NaN);
 const data=field.data;
 for(let i=0;i<count;i++){
  const p=addresses[i],k=i*7;
  const h=compact?field.texture[4*field.pixelCell[i]]:mix4(field.z,data,k);
  values[p+Math.floor(p/width)]=data[k]&&h>=spills[i]&&h>ground[p]?h-600:NaN
 }
 const path=new Path2D(),unit=width/canvas.clientWidth;
 if(field.seaLabels?.unit!==unit)field.seaLabels=seaLabelGrid(unit);
 const {cols,dx,dy,slots}=field.seaLabels;
 for(const slot of slots)if(slot)slot.best=Infinity;
 let segments=0;
 function emit(x,y,u,v,h){
  path.moveTo(x,y);path.lineTo(u,v);segments++;
  const row=Math.floor((y-55*unit)/dy),col=Math.floor(x/dx);
  const slot=slots[row*cols+col];
  if(slot)selectSeaLabel(slot,(x+u)/2,(y+v)/2,h,unit)
 }
 for(let i=0;i<count;i++){
  const p=addresses[i],y=Math.floor(p/width),k=p+y;
  if(!Number.isFinite(values[k]))continue;
  surfaceQuad(values[k],values[k+1],values[k+1+pitch],values[k+pitch],step,p-y*width+.5,y+.5,emit)
 }
 const text=segments?'Hauteur de la mer en m IGN69 · hors bassins isolés.':'Aucune courbe dans cette vue. Essayez un intervalle plus fin ou dézoomez.';
 if(note.textContent!==text)note.textContent=text;
 if(!segments)return;
 ctx.save();ctx.lineCap='round';
 ctx.strokeStyle='#032538b0';ctx.lineWidth=2.8*unit;ctx.stroke(path);
 ctx.strokeStyle='#ffed94';ctx.lineWidth=1.15*unit;ctx.stroke(path);
 ctx.font='600 '+11*unit+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillStyle='#ffed94';ctx.lineJoin='round';ctx.lineWidth=3.5*unit;ctx.strokeStyle='#06232d';
 for(const slot of slots){
  if(!slot||slot.best===Infinity)continue;
  const {x,y,h,px,py}=slot;
  slot.last=h;
  const distance=Math.sqrt(slot.distance);
  ctx.globalAlpha=Math.min(1,(45-distance)/12);
  if(distance>9){
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(px,py);
   ctx.lineWidth=2.5*unit;ctx.strokeStyle='#06232d';ctx.stroke();
   ctx.lineWidth=unit;ctx.strokeStyle='#ffed94';ctx.stroke();
   ctx.beginPath();ctx.arc(px,py,2*unit,0,Math.PI*2);ctx.fill();
   ctx.lineWidth=3.5*unit;ctx.strokeStyle='#06232d'
  }
  const label=(h>0?'+':'')+(h/100).toFixed(2).replace('.',',')+' m';
  ctx.strokeText(label,x,y);ctx.fillText(label,x,y)
 }
 ctx.restore()
}

// Static 2020–35 estimates. Keep the same colour scale while panning.
$('rangeMap').onchange=()=>{if($('rangeMap').checked){$('pathMap').checked=$('phaseMap').checked=false;resetPaths()}draw()};
let rangePalette;
function rangeIndex(mm){
 return Math.max(0,Math.min(179,Math.round((mm-9400)*179/2800)))
}
function makeRangePalette(box){
 const ramp=box.querySelector('canvas').getContext('2d');
 const g=ramp.createLinearGradient(0,0,180,0);
 ['#37217f','#265ee0','#00b9cc','#60dc94','#ffe858','#ff962b','#cd164b'].forEach((c,i)=>g.addColorStop(i/6,c));
 ramp.fillStyle=g;ramp.fillRect(0,0,180,1);
 box.querySelector('span').innerHTML='<b>9,4</b><b>10,8</b><b>12,2</b>';
 return new Uint32Array(ramp.getImageData(0,0,180,1).data.buffer)
}
function drawRangeMap(){
 const box=$('rangeScale'),note=$('rangeNote'),enabled=$('rangeMap').checked;
 note.hidden=!enabled;
 box.hidden=!enabled||!field||!rangeMM;
 if(!enabled){if(field)field.rangeLayer=null;return}
 const text=box.hidden?'Choisissez la marée harmonique locale pour afficher le marnage.':
  'Plus grand écart entre une pleine mer et l’une des deux basses mers voisines. Les maxima des mailles Ifremer sont interpolés sur le littoral modélisé, quelle que soit la date affichée. Les dates des maxima peuvent varier. Survolez la carte pour lire la valeur estimée.';
 if(note.textContent!==text)note.textContent=text;
 if(box.hidden)return;
 rangePalette??=makeRangePalette(box);
 if(!field.rangeLayer){
  const layer=document.createElement('canvas');
  layer.width=width;layer.height=height;
  const c=layer.getContext('2d'),image=c.createImageData(width,height);
  const pixels=new Uint32Array(image.data.buffer),d=field.data;
  for(let i=0;i<count;i++){
   const k=i*7;
   if(d[k])pixels[addresses[i]]=rangePalette[rangeIndex(mix4(rangeMM,d,k))]
  }
  c.putImageData(image,0,0);
  field.rangeLayer=layer
 }
 ctx.drawImage(field.rangeLayer,0,0)
}
