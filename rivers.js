let riverData,osmRivers;
async function loadRivers(){
 const source=(/*RIVER_SOURCES*/{})[activeZone];
 if(source.endsWith('.js')){
  const script=document.createElement('script');
  script.src=source;
  try{
   await new Promise((ok,fail)=>{script.onload=ok;script.onerror=fail;document.head.append(script)});
   riverData=JSON.parse(script.rivers)
  }finally{script.remove()}
 }else{
  const response=await fetch(source);
  if(!response.ok)throw Error(response.status);
  riverData=await response.json()
 }
 osmRivers=riverData[2];
 for(const [,line] of riverData[1]){
  let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;
  for(const [x,y] of line){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y)}
  line.bounds=[a,b,c,d]
 }
 draw()
}
let poolOverlay;
let poolPixels,riverPaths;
$('osmCompare').hidden=!isRenote;
if(isGrande)$('osmArea').textContent='Île-Grande';
if(isPerros)$('osmArea').textContent='Perros-Guirec';
if(isPortBlanc)$('osmArea').textContent='Penvénan – Port-Blanc';
if(isMilliau)$('osmArea').textContent='Trébeurden – Milliau';
if(isPleubian)$('osmArea').textContent='Jaudy, Trieux, Bréhat, Pleubian–Laneros et Paimpol';
$('osmCompare').onclick=()=>{
 if(!ready)return;
 $('riverOn').checked=$('riverOsm').checked=$('riverTemp').checked=true;
 fitNorth=false;cx=3120;cy=2030;span=660;
 riverControls();draw()
};
function riverControls(){
 $('riverCompare').textContent=$('riverFill').checked?'Masquer le remplissage':'Afficher le remplissage';
 $('riverHint').textContent=isRenote&&!$('riverTemp').checked?'Les prolongements IGN temporaires sont masqués.':'';

 $('riverDist').disabled=!$('riverTrace').checked&&!$('riverFill').checked;
 $('riverFillOptions').hidden=!$('riverFill').checked;
 $('riverCm').textContent=$('riverDepth').value+' cm';
 $('riverM').textContent=$('riverDist').value===$('riverDist').max?'Sans limite':$('riverDist').value+' m';
 $('riverPx').textContent=$('riverWidth').value.replace('.',',')+' px';
 $('riverPct').textContent=$('riverAlpha').value+' %'
}
$('experimental').oninput=()=>{riverControls();draw()};
riverControls();
// At overview scale a single screen pixel covers many 1 m sections.
// Index overlapping sections once, then count each exposed square only once.
let riverRaster;
function overviewChannels(left,top,depth){
 const key=[left,top,scale,width,height,depth].join('/');
 if(riverRaster?.key!==key){
  riverRaster={key,lines:new Map(),coverage:new Uint32Array(width*height),
   touched:[],cells:new Map(),slots:new Uint32Array(8192),frame:0}
 }
 const cache=riverRaster,{coverage,touched,cells,lines}=cache;
 const frame=++cache.frame;
 function index(line,i,x,y,profile){
  let rows=lines.get(line);
  if(!rows){rows=[];lines.set(line,rows)}
  if(rows[i])return rows[i];
  const row=[];
  for(let j=0;j<profile.length;j+=4){
   if(profile[j+2]>=depth)continue;
   const a=x+profile[j],b=y+profile[j+1];
   const u=Math.floor((a-left)/scale),v=Math.floor((b-top)/scale);
   if(u<0||v<0||u>=width||v>=height)continue;
   const id=a+b*1048576;
   let cell=cells.get(id);
   if(cell===undefined){
    cell=cells.size*2;
    if(cell>=cache.slots.length){
     const larger=new Uint32Array(cell*2);
     larger.set(cache.slots);cache.slots=larger
    }
    cells.set(id,cell);cache.slots[cell]=v*width+u
   }
   row.push(cell,profile[j+3])
  }
  return rows[i]=Int32Array.from(row)
 }
 return {
  add(line,i,x,y,profile,tide){
   const row=index(line,i,x,y,profile),slots=cache.slots;
   for(let j=0;j<row.length;j+=2){
    const cell=row[j],p=slots[cell];
    if(slots[cell+1]===frame||row[j+1]<=tide)continue;
    slots[cell+1]=frame;
    if(!coverage[p]++)touched.push(p)
   }
  },
  paint(){
   ctx.save();ctx.resetTransform();
   const alpha=ctx.globalAlpha;
   for(const p of touched){
    ctx.globalAlpha=alpha*Math.min(1,coverage[p]/(scale*scale));
    ctx.fillRect(p%width,Math.floor(p/width),1,1);
    coverage[p]=0
   }
   touched.length=0;ctx.restore()
  }
 }
}
function riverOverlay(left,top,retained,minimum){
 const vectors=$('riverOn').checked||$('riverOsm').checked;
 const channels=$('riverTrace').checked||$('riverFill').checked;
 if(!vectors&&!channels&&!$('riverPools').checked)return;
 ctx.save();
 const mask=coastalMask();
 if(mask){
  if(!mask.clip){
   mask.clip=new Path2D();
   mask.rows.forEach((runs,y)=>{
    for(let i=0;i<runs.length;i+=2)mask.clip.rect((runs[i]-1250)*8,(y-625)*8,(runs[i+1]-runs[i])*8,8)
   })
  }
  ctx.setTransform(1/scale,0,0,1/scale,-left/scale,-top/scale);
  ctx.clip(mask.clip);ctx.resetTransform()
 }
 ctx.globalAlpha=Number($('riverAlpha').value)/100;
 if($('riverPools').checked&&retained&&level!==null){
  poolOverlay??=document.createElement('canvas');
  if(!poolPixels||poolOverlay.width!==width||poolOverlay.height!==height){
   poolOverlay.width=width;poolOverlay.height=height;
   poolPixels=poolOverlay.getContext('2d').createImageData(width,height)
  }
  const pixels=poolPixels.data;
  pixels.fill(0);
  const tide=600+100*level;
  for(let i=0;i<count;i++){
   const s=spills[i],j=addresses[i],z=ground[j];
   if(field){
    if(s<=mix4(field.z,field.data,i*7)||(engine==='GPU'?field.packed[i]:field.rows[j])<0)continue
   }else if(s<=tide||s===0||s-z<=minimum||!(retained[s]-z>minimum+1e-8))continue;
   const k=j*4;
   pixels[k]=185;pixels[k+1]=88;pixels[k+2]=255;pixels[k+3]=198
  }
  poolOverlay.getContext('2d').putImageData(poolPixels,0,0);
  ctx.drawImage(poolOverlay,0,0)
 }
 if(riverData&&(vectors||channels)){
  if(vectors&&!riverPaths){
   riverPaths=Array.from({length:4},()=>new Path2D());
   for(const [offset,lines] of [[0,riverData[0]],[2,osmRivers]])for(const [kind,line] of lines){
    const path=riverPaths[kind+offset];
    path.moveTo(...line[0]);
    for(let i=1;i<line.length;i++)path.lineTo(...line[i])
   }
  }
  const unit=scale*width/canvas.clientWidth,w=unit*Number($('riverWidth').value);
  ctx.setTransform(1/scale,0,0,1/scale,-left/scale,-top/scale);
  ctx.lineCap='round';ctx.lineJoin='round';
  function paint(path,color,dash){
   ctx.setLineDash(dash);ctx.lineWidth=w+1.6*unit;ctx.strokeStyle='#003243';ctx.stroke(path);
   ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke(path)
  }
  if($('riverOn').checked){
   paint(riverPaths[0],'#41eaff',[]);
   if($('riverTemp').checked)paint(riverPaths[1],'#41eaff',[4*w,3*w])
  }
  if($('riverOsm').checked){
   paint(riverPaths[2],'#ffb341',[]);
   paint(riverPaths[3],'#ffb341',[3*w,2*w])
  }
  const fill=$('riverFill').checked,trace=$('riverTrace').checked;
  if((fill||trace)&&level!==null){
   const path=new Path2D(),water=new Path2D(),limit=$('riverDist').value===$('riverDist').max?Infinity:Number($('riverDist').value);
   const depth=Number($('riverDepth').value),step=metres;
   const raster=fill&&scale>=4?overviewChannels(left,top,depth):null;
   if(scale<4)riverRaster=null;
   let bx,by,table;
   const dry=(cell,x,y)=>cell&&(localWater(x,y,cell)?.depth??waterDepth(cell,level,retained,minimum))===0;
   // Sample each section from the centre out. Stop at the first bank or wet cell.
   function section(x,y,nx,ny){
    const bed=terrainAt(x,y);
    if(!dry(bed,x,y))return false;
    const surface=bed.z+depth;
    const mark=(a,b)=>water.rect(Math.floor(a/step)*step,Math.floor(b/step)*step,step,step);
    mark(x,y);
    for(const side of [-1,1]){
     for(let r=step/2;r<=12;r+=step/2){
      const a=x+side*r*nx,b=y+side*r*ny;
      const cell=terrainAt(a,b);
      if(!dry(cell,a,b)||cell.z>=surface)break;
      mark(a,b)
     }
    }
    return true
   }
   for(const [kind,line,osmId] of riverData[1]){
    const [west,north,east,south]=line.bounds;
    if(east<left-15||west>left+width*scale+15||south<top-15||north>top+height*scale+15)continue;
    if(!$(osmId==='lagoon'?'lagoonFeed':osmId?'osmFeed':'ignFeed').checked)continue;
    if(kind&&!$('riverTemp').checked)continue;
    let length=0,flowing=fill;
    for(let i=0;i<line.length;i++){
     const [x,y,z,sill,profile]=line[i];
     if(!profile&&length>limit)break;
     if(profile){
      // Poul-Palud and OSM: use 1 m sections, independently of screen resolution.
      let tide=600+level*100;
      if(field){
       const tx=Math.floor(x/5000),ty=Math.floor(y/5000);
       if(tx!==bx||ty!==by){bx=tx;by=ty;table=spatialTable(x,y)}
       if(table){
        const k=recordAt(table,x,y);
        if(table.data[k])tide=mix4(field.z,table.data,k)||tide
       }
      }
      if(sill<=tide&&z+600<tide)break;
      if(trace){if(i)path.lineTo(x,y);else path.moveTo(x,y)}
      if(fill&&x>left-14&&x<left+width*scale+14&&y>top-14&&y<top+height*scale+14){
       if(raster)raster.add(line,i,x,y,profile,tide);
       else for(let j=0;j<profile.length;j+=4){
        if(profile[j+2]>=depth||profile[j+3]<=tide)continue;
        water.rect(x-.5+profile[j],y-.5+profile[j+1],1,1)
       }
      }
      if(i+1<line.length)length+=Math.hypot(line[i+1][0]-x,line[i+1][1]-y);
      continue
     }
     if(!dry({z:z+600,sill},x,y))break;
     if(trace){if(i)path.lineTo(x,y);else path.moveTo(x,y)}
     if(i+1===line.length)break;
     const dx=line[i+1][0]-x,dy=line[i+1][1]-y,d=Math.hypot(dx,dy);
     if(flowing&&x>=left-20&&x<=left+width*scale+20&&y>=top-20&&y<=top+height*scale+20){
      const n=Math.ceil(2*d/step);
      for(let j=0;j<n&&length+d*j/n<=limit;j++){
       if(!section(x+dx*j/n,y+dy*j/n,-dy/d,dx/d)){flowing=false;break}
      }
     }
     length+=d
    }
   }
   if(fill){ctx.fillStyle='#36cdff';ctx.fill(water);raster?.paint()}
   if(trace)paint(path,'#50ffb5',[.2*w,2.4*w])
  }
 }
 ctx.restore()
}
function riverDemo(poul=false){
 if(!isRenote)return;
 stop();
 $('mode').value='harmonic';
 localTide(Number.isFinite(selected)?selected:Date.now());
 const low=turns?.filter(([at,,high])=>!high).sort((a,b)=>Math.abs(a[0]-selected)-Math.abs(b[0]-selected))[0];
 if(!low)return;
 $('riverOn').checked=$('riverOsm').checked=false;
 $('ignFeed').checked=$('riverTemp').checked=$('riverFill').checked=true;
 $('riverTrace').checked=false;
 $('riverAlpha').value=100;
 riverControls();
 fitNorth=false;cx=poul?2970:1006;cy=poul?1770:2080;span=poul?390:180;
 update(low[0]);draw()
}
$('riverDemoBox').hidden=!isRenote;
$('riverDemo').onclick=()=>riverDemo();
$('poulFull').onclick=()=>{
 if(!ready)return;
 $('riverOn').checked=$('riverOsm').checked=false;
 $('ignFeed').checked=$('riverTemp').checked=$('riverFill').checked=true;
 $('riverTrace').checked=false;
 riverControls();
 fitNorth=false;cx=3270;cy=1330;
 span=Math.max(1340,900*height/width)*Math.min(width,height)/height;
 draw()
};
$('poulDemo').onclick=()=>riverDemo(true);
$('riverCompare').onclick=()=>{
 $('riverFill').click()
};

function lanDemo(x,y,size){
 if(!['laneros','paimpol'].includes(activeView)||!ready)return;
 stop();
 $('mode').value='harmonic';
 localTide(Number.isFinite(selected)?selected:Date.now());
 const low=turns?.filter(([at,,high])=>!high).sort((a,b)=>Math.abs(a[0]-selected)-Math.abs(b[0]-selected))[0];
 if(!low)return;
 $('ignFeed').checked=$('osmFeed').checked=$('riverFill').checked=$('riverTemp').checked=true;
 $('riverTrace').checked=$('riverOn').checked=$('riverOsm').checked=false;
 riverControls();
 if(size){fitNorth=false;cx=x;cy=y;span=size}else fitNorth=true;
 update(low[0]);draw()
}
for(const button of document.querySelectorAll('[data-lan]'))button.onclick=()=>lanDemo(...button.dataset.lan.split(',').map(Number));
function pointeDemo(){
 if(!isRenote)return;
 riverDemo(true);
 $('osmFeed').checked=true;
 cx=4050;cy=1510;span=400;draw()
}
$('pointeDemo').onclick=pointeDemo;
