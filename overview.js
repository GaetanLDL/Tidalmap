// Lambert-93, 50 metres per SVG unit. Draw the large mosaic before its subsets.
function setupOverview(){
 const dialog=$('overview'),map=$('zoneShapes'),list=$('zoneLinks');
 const locations=[
  ['milliau','Île Milliau',150,381],
  ['grande','Île-Grande',154,276],
  ['0220_6880','Île Renote',295,283],
  ['perros','Perros-Guirec',422,340],
  ['portblanc','Port-Blanc',565,193],
  ['jaudy','Jaudy',789,282],
  ['trieux','Trieux',865,413],
  ['laneros','Laneros',911,171],
  ['brehat','Île de Bréhat',1060,273],
  ['paimpol','Paimpol',1025,414],
  ['septiles','Sept-Îles',342,108]
 ];
 function svg(parent,tag,attrs){
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
  parent.append(node);return node
 }
 for(const [index,[id,label,x,y]] of locations.entries()){
  const origin=zoneOrigin(id),[west,north]=origin.split('_').map(Number);
  const blocks=zoneBlocks(terrainZones[origin],id);
  const link=new URL(location.href);
  for(const key of ['carte','vue','chenal'])link.searchParams.delete(key);
  link.searchParams.set('dalle',id);
  const option=Array.from(zonePicker.options).find(o=>o.value===id);
  const shape=svg(map,'a',{href:link.href,'aria-label':option.textContent,tabindex:-1});
  // Cancel shared edges so an irregular group of tiles has just one outline.
  const sides=new Map();
  for(const key of Object.keys(blocks)){
   const [i,j]=key.split(',').map(Number);
   const l=(west-208)*20+i*100,t=(6892-north)*20+j*100;
   const corners=[[l,t],[l+100,t],[l+100,t+100],[l,t+100]];
   corners.forEach((a,k)=>{
    const b=corners[(k+1)%4];
    if(!sides.delete(b+'L'+a))sides.set(a+'L'+b,true)
   });
   svg(shape,'rect',{x:l,y:t,width:100,height:100})
  }
  svg(shape,'path',{d:[...sides.keys()].map(edge=>'M'+edge).join('')});
  svg(shape,'circle',{cx:x,cy:y,r:27});
  svg(shape,'text',{x,y:y+11}).textContent=index+1;
  svg(shape,'text',{x,y:y+58,class:'areaLabel'}).textContent=label;
  const item=document.createElement('a');
  item.href=link.href;
  const badge=document.createElement('b');
  badge.textContent=index+1;
  const title=document.createElement('span');
  title.textContent=option.dataset.name;
  const count=document.createElement('small');
  count.textContent=option.textContent.split(' · ').at(-1);
  item.append(badge,title,count);list.append(item);
  for(const el of [shape,item]){
   el.dataset.zone=id;
   const highlight=on=>{for(const target of [shape,item])target.classList.toggle('highlight',on)};
   el.onpointerenter=el.onfocus=()=>highlight(true);
   el.onpointerleave=el.onblur=()=>highlight(false)
  }
 }
 const all=document.createElement('a');
 const url=new URL(location.href);
 url.searchParams.delete('carte');url.searchParams.delete('vue');url.searchParams.delete('chenal');
 url.searchParams.set('dalle','littoral');
 all.href=url.href;all.dataset.zone='littoral';all.style.gridColumn='1 / -1';
 all.textContent='Tout le littoral · '+zonePicker.querySelector('[value="littoral"]').textContent;
 list.prepend(all);
 // Draw overlapping estuaries behind the smaller coastal zones.
 map.insertBefore(map.querySelector('[data-zone="perros"]'),map.firstChild);
 for(const id of ['jaudy','trieux'])map.insertBefore(map.querySelector('[data-zone="'+id+'"]'),map.firstChild);
 function openOverview(){
  for(const el of dialog.querySelectorAll('[data-zone]')){
   if(el.dataset.zone===zonePicker.value)el.setAttribute('aria-current','location');
   else el.removeAttribute('aria-current')
  }
  dialog.showModal()
 }
 $('openOverview').onclick=openOverview;
 $('closeOverview').onclick=()=>dialog.close();
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
 dialog.onkeydown=e=>e.stopPropagation();
 if(new URLSearchParams(location.search).get('carte')==='1')openOverview()
}
setupOverview();
