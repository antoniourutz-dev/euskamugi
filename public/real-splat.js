import * as T from './lib/three.module.min.js';
import {stride} from './real-data.js';

// Depth sort in linear time. The order depends on orientation, not translation.
export function depthOrder(source,dest,axis,slots,counts){
 let high=-Infinity,low=Infinity;
 for(let i=0;i<source.length;i+=stride){
  const z=axis[0]*source[i]+axis[1]*source[i+1]+axis[2]*source[i+2];
  high=Math.max(high,z);low=Math.min(low,z)
 }
 const s=(counts.length-1)/(high-low||1);
 counts.fill(0);
 for(let i=0,j=0;i<source.length;i+=stride,j++){
  const z=axis[0]*source[i]+axis[1]*source[i+1]+axis[2]*source[i+2];
  const k=Math.min(counts.length-1,Math.floor((z-low)*s));
  slots[j]=k;counts[k]++
 }
 let sum=0;
 for(let k=0;k<counts.length;k++){const n=counts[k];counts[k]=sum;sum+=n}
 for(let i=0,j=0;i<source.length;i+=stride,j++){
  const start=counts[slots[j]]++*stride;
  for(let f=0;f<stride;f++)dest[start+f]=source[i+f]
 }
}

// A perspective Jacobian maps each world-space covariance to an ellipse.
// The city mesh remains behind the transparent capture, including at its edges.
const vertex=`
 attribute vec3 centre;
 attribute vec3 covA;
 attribute vec3 covB;
 attribute vec4 pigment;
 uniform vec2 screenSize;
 varying vec2 offset;
 varying vec4 rgba;
 void main(){
  vec4 c=modelViewMatrix*vec4(centre,1.);
  vec4 projected=projectionMatrix*c;
  if(c.z>-.35||abs(projected.x)>1.35*projected.w||abs(projected.y)>1.35*projected.w){
   gl_Position=vec4(2.,2.,2.,1.);return;
  }
  mat3 covariance=mat3(covA,vec3(covA.y,covB.xy),vec3(covA.z,covB.yz));
  mat3 view=mat3(modelViewMatrix);
  mat3 S=view*covariance*transpose(view);
  float d=-c.z, f=screenSize.y*projectionMatrix[1][1]*.5/d;
  vec3 u=f*vec3(1.,0.,c.x/d),v=f*vec3(0.,1.,c.y/d);
  float a=dot(u,S*u),b=dot(u,S*v),e=dot(v,S*v);
  float delta=length(vec2((a-e)*.5,b)),mid=(a+e)*.5;
  float major=min(64.,sqrt(max(mid+delta+.3,.3)));
  float minor=min(64.,sqrt(max(mid-delta+.3,.3)));
  vec2 dir=abs(b)<.00001?(a>=e?vec2(1.,0.):vec2(0.,1.)):normalize(vec2(b,mid+delta-a));
  offset=position.xy*2.85;
  vec2 shift=dir*offset.x*major+vec2(-dir.y,dir.x)*offset.y*minor;
  rgba=pigment;
  projected.xy+=2.*shift*projected.w/screenSize;
  gl_Position=projected;
 }`;
const fragment=`
 varying vec2 offset;
 varying vec4 rgba;
 void main(){
  float r=dot(offset,offset);
  if(r>8.)discard;
  float alpha=rgba.a*exp(-.5*r);
  if(alpha<.0039)discard;
  gl_FragColor=vec4(rgba.rgb,alpha);
 }`;
export function splatView(canvas){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:false,powerPreference:'high-performance'});
 const scene=new T.Scene(),sz=new T.Vector2();
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
  uniforms:{screenSize:{value:sz}},transparent:true,depthTest:false,depthWrite:false,side:T.FrontSide});
 let mesh,source,sorted,slots,dirty=false,previous=[1e6,0,0];
 const counts=new Uint32Array(4096);
 function clear(){
  if(mesh){scene.remove(mesh);mesh.geometry.dispose()}
  mesh=source=sorted=slots=null;
  renderer.clear()
 }
 function set(parts,budget){
  clear();
  const group=[];let n=0;
  for(const p of parts){
   if(n+p.points.length>budget*stride)break;
   group.push(p.points);n+=p.points.length
  }
  if(!n)return;
  source=new Float32Array(n);
  let i=0;for(const p of group){source.set(p,i);i+=p.length}
  slots=new Uint16Array(n/stride);
  sorted=new T.InstancedInterleavedBuffer(new Float32Array(n),stride);
  sorted.setUsage(T.DynamicDrawUsage);
  const geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  geo.setIndex([0,1,2,0,2,3]);geo.instanceCount=n/stride;
  for(const [name,size,at] of [['centre',3,0],['covA',3,3],['covB',3,6],['pigment',4,9]]){
   geo.setAttribute(name,new T.InterleavedBufferAttribute(sorted,size,at))
  }
  mesh=new T.Mesh(geo,material);mesh.frustumCulled=false;scene.add(mesh);dirty=true
 }
 return {set,clear,
  resize(w,h){renderer.setSize(w,h,false);sz.set(w,h)},
  draw(camera){
   if(!mesh)return;
   const e=camera.matrixWorldInverse.elements,axis=[e[2],e[6],e[10]];
   if(dirty||Math.hypot(...previous.map((t,i)=>axis[i]-t))>.04){
    depthOrder(source,sorted.array,axis,slots,counts);previous=axis;sorted.needsUpdate=true;dirty=false
   }
   renderer.render(scene,camera)
  },
  dispose(){clear();material.dispose();renderer.dispose();renderer.forceContextLoss()}
 }
}
