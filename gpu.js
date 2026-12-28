// WebGL2 keeps the terrain textures and the last frame across tide updates.
// Rectangles are screen coordinates, with the origin at top left.
const vertexSource=`#version 300 es
layout(location=0) in vec4 rect;
uniform vec2 size;
void main(){
 vec2 uv=vec2(gl_VertexID&1,gl_VertexID>>1);
 vec2 p=mix(rect.xy,rect.zw,uv)/size;
 gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);
}`;
const fragmentSource=`#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
precision highp sampler2D;
uniform usampler2D terrain;
uniform sampler2D base,seaColors,pools;
uniform vec2 size,origin;
uniform float stepSize,tide;
uniform int factor,seaFloor;
uniform bool outline,spatialMode,cellMode;
uniform float minimumDepth;
uniform sampler2D localSurface;
out vec4 color;
struct Cell {float z;float surface;int state;float light;};
Cell cell(ivec2 p){
 uvec4 raw=texelFetch(terrain,p,0);
 int s=int(raw.g);
 float z=float(raw.r)-32768.;
 if(s>1400)return Cell(z,0.,s==1402?-1:0,0.);
 if(cellMode){
  int i=int(raw.a)+int(raw.b>>8u)*65536;
  vec4 a=texelFetch(localSurface,ivec2(i%512,i/512),0);
  bool flooded=a.w>=float(s);
  float limit=min(a.z,float(s));
  bool held=!flooded&&s>0&&float(s)<=a.y&&limit-z>minimumDepth;
  return Cell(z,flooded?a.x:(held?limit:0.),flooded||held?1:0,float(raw.b&255u)/128.);
 }
 if(spatialMode){
  int idx=int(raw.a)+int(raw.b>>8u)*65536;
  float h=texelFetch(localSurface,ivec2(idx%1024,idx/1024),0).r;
  return Cell(z,h<0.?0.:h,h<0.?0:1,float(raw.b&255u)/128.);
 }
 vec2 pool=texelFetch(pools,ivec2(s,0),0).rg;
 bool held=z<pool.y;
 return Cell(z,held?pool.x:0.,held||seaFloor>=s?1:0,float(raw.b&255u)/128.);
}
vec4 shade(ivec2 p,Cell a){
 if(a.state!=1)return texelFetch(base,p,0);
 float depth=(a.surface!=0.?a.surface:tide)-a.z;
 float d=clamp(depth*.2,0.,599.);
 vec3 lo=texelFetch(seaColors,ivec2(int(d),0),0).rgb;
 vec3 hi=texelFetch(seaColors,ivec2(int(d)+1,0),0).rgb;
 return vec4(roundEven(min(vec3(255.),mix(lo,hi,fract(d))*(.55+.45*a.light)))/255.,1.);
}
const vec3 ink=vec3(10.,101.,109.)/255.;
void main(){
 ivec2 p=ivec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
 Cell center=cell(p);
 color=shade(p,center);
 if(center.state<0||factor==0||(factor==1&&!outline))return;
 if(factor==1){
  if(center.state!=0||any(lessThan(p,ivec2(1)))||any(greaterThanEqual(p,ivec2(size)-1)))return;
  int a=cell(p+ivec2(1,0)).state,b=cell(p-ivec2(1,0)).state;
  int c=cell(p+ivec2(0,1)).state,d=cell(p-ivec2(0,1)).state;
  if(min(min(a,b),min(c,d))>=0&&a+b+c+d>0)color.rgb=mix(color.rgb,ink,.55);
  return;
 }
 float stepPx=min(stepSize,1.);
 vec2 phase=stepSize>=1.?vec2(0.):fract(origin+(vec2(p)+.5)*stepPx)-.5;
 ivec2 before=max(-p,ivec2(floor((-1.-phase)/stepPx+.5)));
 ivec2 after=min(ivec2(size)-1-p,ivec2(floor((1.-phase)/stepPx+.5)));
 ivec2 delta[9]=ivec2[9](before,ivec2(0,before.y),ivec2(after.x,before.y),
  ivec2(before.x,0),ivec2(0),ivec2(after.x,0),ivec2(before.x,after.y),ivec2(0,after.y),after);
 Cell cells[9];
 cells[4]=center;
 int order[8]=int[8](1,3,5,7,0,2,6,8);
 int other=-1;
 for(int k=0;k<8;k++){
  int j=order[k];
  cells[j]=cell(p+delta[j]);
  if(cells[j].state<0)return;
  if(other<0&&cells[j].state!=center.state)other=j;
 }
 if(other<0)return;
 if(center.state==1&&((cells[3].state+cells[5].state==0&&abs(phase.x)<=stepPx*.5)||
    (cells[1].state+cells[7].state==0&&abs(phase.y)<=stepPx*.5)))return;
 Cell wet=cells[center.state==1?4:other];
 float surface=wet.surface==0.?tide:wet.surface;
 float h[9];
 for(int j=0;j<9;j++){
  float depth=(cells[j].surface==0.?surface:cells[j].surface)-cells[j].z;
  h[j]=cells[j].state==1?max(.001,depth):(depth<0.?depth:-max(.5,surface-wet.z));
 }
 float hits=0.;
 for(int y=0;y<factor;y++){
  float dy=phase.y+stepPx*((float(y)+.5)/float(factor)-.5);
  int r=dy<0.?0:6;
  vec3 row=mix(vec3(h[3],h[4],h[5]),vec3(h[r],h[r+1],h[r+2]),abs(dy));
  for(int x=0;x<factor;x++){
   float dx=phase.x+stepPx*((float(x)+.5)/float(factor)-.5);
   if(mix(row.y,dx<0.?row.x:row.z,abs(dx))>=0.)hits++;
  }
 }
 float f=hits/float(factor*factor);
 color=mix(color,shade(p+delta[other],cells[other]),center.state==1?1.-f:f);
 bool adjacent=cells[1].state+cells[3].state+cells[5].state+cells[7].state>0;
 if(outline&&center.state==0)color.rgb=mix(color.rgb,ink,.55*max(adjacent&&stepSize>=1.?.5:0.,4.*f*(1.-f)));
}`;
let gpu=null,gpuFailed=false;
function createGPU(){
 const surface=document.createElement('canvas');
 const gl=surface.getContext('webgl2',{antialias:false,depth:false,preserveDrawingBuffer:true,failIfMajorPerformanceCaveat:true});
 if(!gl)throw Error('WebGL 2 indisponible');
 const info=gl.getExtension('WEBGL_debug_renderer_info');
 if(info&&/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))
  throw Error('WebGL logiciel');
 surface.addEventListener('webglcontextlost',()=>{gpuFailed=true;gpu=null;viewKey='';draw()});
 const program=gl.createProgram();
 for(const [kind,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
  const shader=gl.createShader(kind);
  gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);gl.deleteShader(shader)
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);gl.disable(gl.DITHER);
 const uniform=name=>gl.getUniformLocation(program,name);
 const textures=['terrain','base','seaColors','pools','localSurface'].map((name,i)=>{
  const t=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);
  for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,gl.NEAREST);
  gl.uniform1i(uniform(name),i);return t
 });
 function upload(i,w,h,format,layout,type,data){
  gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);
  gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,layout,type,data)
 }
 upload(2,601,1,gl.RGB32F,gl.RGB,gl.FLOAT,new Float32Array(water.slice(0,601).flat()));
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);gl.vertexAttribDivisor(0,1);
 const levels=new Float32Array(2*1401);
 let previousCompact=false;
 return function renderGPU(runs,retained,minimum,left,top,fresh,compact){
  if(fresh||compact!==previousCompact){
   surface.width=width;surface.height=height;gl.viewport(0,0,width,height);
   gl.uniform2f(uniform('size'),width,height);
   const tex=new Uint16Array(width*height*4);
   for(let i=0;i<ground.length;i++){
    tex[i*4]=ground[i]+32768;
    tex[i*4+1]=shoreMask[i]===255?1402:1401
   }
   for(let i=0;i<count;i++){
    const p=addresses[i]*4;
    tex[p+1]=spills[i];tex[p+2]=samples[i]>>>16;
    if(field){
     const idx=compact?field.pixelCell[i]:i;
     tex[p+2]|=(idx>>>16)<<8;tex[p+3]=idx&65535
    }
   }
   upload(0,width,height,gl.RGBA16UI,gl.RGBA_INTEGER,gl.UNSIGNED_SHORT,tex);
   upload(1,width,height,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,img.data)
  }
  if(runs?.length===0)return surface;
  gl.uniform1i(uniform('spatialMode'),field?1:0);
  gl.uniform1i(uniform('cellMode'),compact?1:0);
  gl.uniform1f(uniform('minimumDepth'),minimum);
  if(field){
   const data=compact?field.texture:field.packed;
   const w=compact?512:1024,h=compact?data.length/(4*w):data.length/w;
   const layout=compact?gl.RGBA:gl.RED;
   if(fresh||previousCompact!==compact)upload(4,w,h,compact?gl.RGBA32F:gl.R32F,layout,gl.FLOAT,data);
   else{
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,textures[4]);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,layout,gl.FLOAT,data)
   }
  }else if(fresh)upload(4,1,1,gl.R32F,gl.RED,gl.FLOAT,new Float32Array(1));
  previousCompact=compact;
  const tide=level*100+600;
  // Decide strict centimetre cutoffs in double precision before GPU upload.
  for(let s=0;s<=1400;s++){
   const h=retained?.[s];
   levels[2*s]=h||0;
   levels[2*s+1]=s&&Number.isFinite(h)?Math.ceil(Math.min(s-minimum,h-minimum-1e-8)):-65536
  }
  upload(3,1401,1,gl.RG32F,gl.RG,gl.FLOAT,levels);
  gl.uniform1f(uniform('tide'),tide);gl.uniform1i(uniform('seaFloor'),Math.floor(tide));
  gl.uniform1i(uniform('factor'),preview?0:+$('edgeFactor').value);
  gl.uniform1i(uniform('outline'),+$('outline').checked);
  gl.uniform1f(uniform('stepSize'),scale/metres);
  gl.uniform2f(uniform('origin'),left/metres%1,top/metres%1);
  const rects=new Float32Array(runs?runs.flat():[0,0,width,height]);
  gl.bufferData(gl.ARRAY_BUFFER,rects,gl.STREAM_DRAW);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,rects.length/4);
  if(gl.isContextLost()||fresh&&gl.getError()!==gl.NO_ERROR)throw Error('Échec du rendu WebGL');
  return surface
 }
}
