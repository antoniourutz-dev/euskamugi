import * as T from './lib/three.module.min.js';
import {gunzipSync} from './lib/fflate.js';
import {service} from './real-places.js';

// Source uses a local Z-up frame. The GLB node rotation cancels the 3D Tiles
// Y-up conversion. Subtract the Earth-centred origin before reducing precision.
export const localMatrix=t=>new T.Matrix4().fromArray([ ...t.slice(6,9),0,...t.slice(9,12),0,...t.slice(12,15),0,...t.slice(15,18),1 ]);
export function readGLB(buffer){
 const view=new DataView(buffer);
 if(buffer.byteLength<28||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==view.byteLength)throw Error('GLB no válido');
 const size=view.getUint32(12,true),offset=28+size;
 if(size>1500000||offset>view.byteLength||view.getUint32(16,true)!==0x4e4f534a||view.getUint32(offset-4,true)!==0x004e4942)throw Error('Formato GLB no compatible');
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size)));
 function bytes(id){
  const v=doc.bufferViews[id],start=offset+(v.byteOffset||0);
  if(v.buffer!==0||start<offset||start+v.byteLength>buffer.byteLength)throw Error('Buffer externo o incompleto');
  return new Uint8Array(buffer,start,v.byteLength)
 }
 function attribute(id){
  const a=doc.accessors[id],C=({5126:Float32Array,5125:Uint32Array,5123:Uint16Array})[a.componentType];
  const n=({VEC2:2,VEC3:3,SCALAR:1})[a.type],v=bytes(a.bufferView),skip=a.byteOffset||0;
  if(!C||!n||a.count<1||skip+a.count*C.BYTES_PER_ELEMENT*n>v.byteLength)throw Error('Geometría no compatible');
  return new T.BufferAttribute(new C(v.buffer,v.byteOffset+skip,n*a.count),n)
 }
 return {doc,bytes,attribute,primitive:doc.meshes[0].primitives[0]}
}
export function geometry(glb,t){
 const {primitive:p,attribute}=glb;
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',attribute(p.attributes.POSITION));geo.setAttribute('uv',attribute(p.attributes.TEXCOORD_0));
 geo.setIndex(attribute(p.indices));
 geo.applyMatrix4(localMatrix(t));geo.computeBoundingSphere();
 return geo
}
export async function decodeMesh(glb,t){
 const {doc,primitive,bytes}=glb;
 if(doc.meshes.length!==1||doc.meshes[0].primitives.length!==1)throw Error('Malla múltiple');
 const geo=geometry(glb,t);
 const tex=doc.materials[primitive.material].pbrMetallicRoughness.baseColorTexture.index;
 const im=doc.images[doc.textures[tex].source];
 const bitmap=await createImageBitmap(new Blob([bytes(im.bufferView)],{type:im.mimeType}),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
 const map=new T.Texture(bitmap);
 map.colorSpace=T.SRGBColorSpace;map.flipY=false;map.needsUpdate=true;
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map,side:T.DoubleSide,toneMapped:false}));
 return {mesh,dispose(){mesh.removeFromParent();geo.dispose();mesh.material.dispose();map.dispose();bitmap.close()}}
}

// SPZ v3, order-zero spherical harmonics. Each instance contains position,
// the six independent entries of its covariance, and RGBA.
export const stride=13;
export function decodeSplats(glb,t){
 const ext=glb.primitive.extensions.KHR_gaussian_splatting.extensions.KHR_gaussian_splatting_compression_spz_2;
 const bytes=glb.bytes(ext.bufferView),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const n=glb.doc.accessors[glb.primitive.attributes.POSITION].count;
 if(n>200000||v.getUint32(bytes.length-4,true)!==16+n*20)throw Error('Tamaño SPZ no válido');
 const data=gunzipSync(bytes,{out:new Uint8Array(16+n*20)}),view=new DataView(data.buffer,data.byteOffset,data.byteLength);
 if(view.getUint32(0,true)!==0x5053474e||view.getUint32(4,true)!==3||view.getUint32(8,true)!==n||data[12]!==0)throw Error('Versión SPZ no compatible');
 const scale=2**-data[13],out=new Float32Array(n*stride),m=localMatrix(t),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),r=new T.Matrix4(),parts=[0,0,0,0];
 const integer=i=>(view.getInt32(i,true)<<8>>8)*scale;
 const a=16+9*n,c=a+n,l=c+3*n,rot=l+3*n;
 for(let i=0;i<n;i++){
  const j=i*stride,k=16+9*i,h=3*i;
  p.set(integer(k),integer(k+3),integer(k+6)).applyMatrix4(m).toArray(out,j);
  let u=view.getUint32(rot+4*i,true),sum=0;
  const largest=u>>>30;
  for(let ix=3;ix>=0;ix--)if(ix!==largest){
   const f=(u&511)*(u&512?-1:1)*Math.SQRT1_2/511;
   parts[ix]=f;sum+=f*f;u>>>=10
  }
  parts[largest]=Math.sqrt(Math.max(0,1-sum));q.fromArray(parts);
  s.set(Math.exp(data[l+h]/16-10),Math.exp(data[l+h+1]/16-10),Math.exp(data[l+h+2]/16-10));
  const e=r.makeRotationFromQuaternion(q).scale(s).premultiply(m).elements;
  out[j+3]=e[0]**2+e[4]**2+e[8]**2;
  out[j+4]=e[0]*e[1]+e[4]*e[5]+e[8]*e[9];
  out[j+5]=e[0]*e[2]+e[4]*e[6]+e[8]*e[10];
  out[j+6]=e[1]**2+e[5]**2+e[9]**2;
  out[j+7]=e[1]*e[2]+e[5]*e[6]+e[9]*e[10];
  out[j+8]=e[2]**2+e[6]**2+e[10]**2;
  for(let ch=0;ch<3;ch++)out[j+9+ch]=Math.min(1,Math.max(0,.5+(data[c+h+ch]/255-.5)*.28209479/.15));
  out[j+12]=data[a+i]/255
 }
 return {points:out,dispose(){}}
}
export async function loadTile(city,t,splat,signal){
 const base=service(city,splat),url=new URL(t[5],base);
 if(!url.href.startsWith(base)||!url.pathname.endsWith('.glb'))throw Error('Fuente desconocida');
 const r=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(19500)]),credentials:'omit',referrerPolicy:'no-referrer'});
 if(!r.ok||Number(r.headers.get('Content-Length'))>6000000)throw Error('Tesela no disponible');
 const bytes=await r.arrayBuffer();
 if(bytes.byteLength>6000000)throw Error('Tesela demasiado grande');
 signal.throwIfAborted();
 const glb=readGLB(bytes),value=splat?decodeSplats(glb,t):await decodeMesh(glb,t);
 value.size=bytes.byteLength;
 return value
}
export function chooseTiles(items,level,x,z,radius,limit){
 const ordered=[];
 for(const t of items){
  if(t[0]!==level)continue;
  const a=Math.abs(t[1]-x),b=Math.abs(t[2]-z),d=Math.hypot(Math.max(0,a-t[3]),Math.max(0,b-t[4]));
  if(d<=radius)ordered.push({t,score:d+.23*Math.hypot(a,b)})
 }
 return ordered.sort((a,b)=>a.score-b.score).slice(0,limit).map(o=>o.t)
}
