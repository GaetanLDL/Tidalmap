// Project the viewport centre and its eastward tangent into Web Mercator.
function planCamera(){
 const inverse=proj4('EPSG:3857','+proj=lcc +lat_1=49 +lat_2=44 +lat_0=46.5 +lon_0=3 +x_0=700000 +y_0=6600000 +ellps=GRS80 +units=m').inverse;
 const x=zoneWest+cx,y=zoneNorth-cy;
 const [X,Y]=inverse([x,y]),[east,north]=inverse([x+1,y]);
 const dx=east-X,dy=north-Y;
 return {center:proj4('EPSG:3857','EPSG:4326',[X,Y]),
  bearing:-Math.atan2(dy,dx)*180/Math.PI,
  zoom:Math.log2(40075016.6856/(512*scale*Math.hypot(dx,dy)))}
}
function planScript(src,hash){
 return new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.crossOrigin='anonymous';script.integrity='sha384-'+hash;script.src=src;
  script.onload=resolve;script.onerror=()=>reject(new Error(src));
  document.head.append(script)
 })
}
function planTextSize(){
 // Zoom zero fits the survey width. MapLibre draws in backing pixels.
 const magnification=views[activeView][2]/(width*scale);
 const base=Number($('planBaseText').value);
 const coefficient=Number($('planZoomText').value);
 return base*(1+coefficient*(magnification-1))*width/Math.max(1,canvas.clientWidth)
}
const planFrame=document.createElement('canvas');
let planMap,planHost,planKey='',planReady=false,planLibraries;
$('planMask').onchange=draw;
let applyPlanLabels,planLabelTimer;
$('planBaseText').oninput=$('planZoomText').oninput=()=>{
 $('planBaseValue').textContent=$('planBaseText').value+' px';
 $('planZoomValue').textContent=$('planZoomText').value.replace('.',',');
 clearTimeout(planLabelTimer);
 planLabelTimer=setTimeout(()=>applyPlanLabels?.(),150)
};
$('planTransparency').oninput=()=>{
 $('planPercent').textContent=$('planTransparency').value+' %';
 draw()
};
$('plan').onchange=async()=>{
 const status=$('planStatus');
 $('maskRow').hidden=!$('plan').checked;
 status.textContent='';
 draw();
 if(!$('plan').checked){
  applyPlanLabels=null;
  planMap?.remove();planHost?.remove();planHost=planMap=null;
  planKey='';planReady=false;planFrame.width=0;return
 }
 status.textContent='Chargement du plan…';
 try{
  planLibraries??=Promise.all([
   planScript('https://unpkg.com/maplibre-gl@5.6.1/dist/maplibre-gl.js','/L1njH4bbgNt9Uk3HwJ272N9fxJzRBQCxhtwGkZiqgl+Nxpq2ETUNZhNMNV1RgyW'),
   planScript('https://cdnjs.cloudflare.com/ajax/libs/proj4js/2.12.1/proj4.js','eCfO4pOi+VsP6z/nsQni5JF69AVBgkaI2kwPfFh+J64UMLNVDIBVvowHHM9Q62TF')
  ]).catch(e=>{planLibraries=null;throw e});
  const [,response]=await Promise.all([planLibraries,fetch('https://data.geopf.fr/annexes/ressources/vectorTiles/styles/PLAN.IGN/transparent.json')]);
  const style=await response.json();
  // Hide water geometry while retaining IGN place names and structures.
  const hiddenSymbols=new Set([
   'SURFACE_D_EAU','SURFACE_D_EAU_TEMP','BASSIN','RESERVOIR_EAU_SURF',
   'COURS_D_EAU','COURS_D_EAU_MOY','COURS_D_EAU_LAR','COURS_D_EAU_TEMP',
   'COURS_D_EAU_TEMP_MOY','COURS_D_EAU_SOU','COURS_D_EAU_MOY_SOU',
   'COURS_D_EAU_SUP','COURS_D_EAU_MOY_SUP','CANAL','CANAL_SUP',
   'ZONE_MARINE','ZONE_D_ESTRAN','ZONE_SABLE_HUMIDE','GRAVIERS_GALETS_HUM',
   'ZONE_ROCHER_HYDRO','RECIF_CORAIL','CNV_BATHYMETRIQUE','CUV_BATHYMETRIQUE',
   'LIM_COTE','LIM_PARC_NATUREL_MARIN',
   'LIAISON_MARITIME','PECHERIE_SURF',
   'PECHERIE_LIN','AMER','FEU','FEU_PONC','TOURELLE_LUMINEUSE','BALISE','TOURELLE'
  ]);
  style.layers=style.layers.filter(layer=>{
   const f=layer.filter;
   if(layer.layout?.['text-field'])return true;
   if(!f||!['==','in'].includes(f[0])||f[1]!=='symbo')return true;
   const keep=f.slice(2).filter(value=>!hiddenSymbols.has(value));
   if(!keep.length)return false;
   layer.filter=[f[0],f[1],...keep];
   return true
  });
  // IGN's sports outline currently declares a fill property on a line.
  const labelIds=[];
  const initialSize=planTextSize();
  for(const layer of style.layers){
   if(layer.layout?.['text-field']){
    labelIds.push(layer.id);
    layer.layout['text-size']=initialSize
   }
   if(layer.type==='line'&&layer.paint?.['fill-opacity']!=null){
    layer.paint['line-opacity']??=layer.paint['fill-opacity'];
    delete layer.paint['fill-opacity']
   }
  }
  if(!$('plan').checked||planMap)return;
  planHost=document.createElement('div');
  planHost.style.cssText='position:fixed;left:-20000px;top:0;pointer-events:none;width:'+width+'px;height:'+height+'px';
  document.body.append(planHost);
  const map=planMap=new maplibregl.Map({container:planHost,...planCamera(),
   style,
   interactive:false,attributionControl:false,trackResize:false,pixelRatio:1,
   fadeDuration:0});
  map.once('load',()=>{
   if(map!==planMap)return;
   let applied=initialSize;
   applyPlanLabels=()=>{
    const size=planTextSize();
    if(Math.abs(applied-size)<1e-6)return;
    for(const id of labelIds)map.setLayoutProperty(id,'text-size',size);
    applied=size
   };
   applyPlanLabels()
  });
  map.on('error',e=>{console.warn(e.error);status.textContent='Plan IGN incomplet ou indisponible.'});
  map.on('render',()=>{
   if(map!==planMap||!map.isStyleLoaded())return;
   // Copy only when the vector map changes, not on every tide frame.
   const source=map.getCanvas();
   if(planFrame.width!==source.width)planFrame.width=source.width;
   if(planFrame.height!==source.height)planFrame.height=source.height;
   const target=planFrame.getContext('2d');
   target.globalCompositeOperation='copy';target.drawImage(source,0,0);
   planReady=true;
   if(status.textContent==='Chargement du plan…')status.textContent='';
   draw()
  });
  draw()
 }catch(e){
  console.warn(e);planHost?.remove();status.textContent='Plan IGN indisponible. Vérifiez la connexion et WebGL.'
 }
};
function drawPlan(credits){
 if(!planMap)return;
 const key=[activeView,width,height,canvas.clientWidth,cx,cy,scale].join('/');
 if(key!==planKey){
  if(preview)return;
  planKey=key;planReady=false;
  planHost.style.width=width+'px';planHost.style.height=height+'px';
  applyPlanLabels?.();
  planMap.resize().jumpTo(planCamera())
 }
 if(!planReady)return;
 credits.push('Plan IGN');
 const alpha=1-Number($('planTransparency').value)/100;
 if(engine==='GPU'&&!planClip){
  if(planFrame.style.opacity!==String(alpha))planFrame.style.opacity=alpha;
  return true
 }
 ctx.save();if(planClip)ctx.clip(planClip);
 ctx.globalAlpha=alpha;
 ctx.drawImage(planFrame,0,0,width,height);
 ctx.restore()
}
