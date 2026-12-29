// Refresh the bounded pilot with node --use-system-ca scripts/index-real.mjs.
// Store index data only. Geometry, imagery and SPZ are streamed from the publisher.
import fs from 'node:fs/promises';
import {Vector3,Matrix4} from '../public/lib/three.module.min.js';
import {service,sites} from '../public/real-places.js';
const deg=Math.PI/180;
function origin({lat,lon,h}){
 const a=lat*deg,b=lon*deg,e=.00669437999014,s=Math.sin(a),n=6378137/Math.sqrt(1-e*s*s);
 const up=new Vector3(Math.cos(a)*Math.cos(b),Math.cos(a)*Math.sin(b),s);
 const east=new Vector3(-Math.sin(b),Math.cos(b),0);
 const south=east.clone().cross(up);
 const base=up.clone().multiplyScalar(n+h);base.z-=n*e*s;
 return new Matrix4().makeBasis(east,up,south).setPosition(base).invert()
}
function footprint(m,box){
 if(!box||box.length!==12)throw Error('Missing 3D Tiles box');
 const v=new Vector3().fromArray(box).applyMatrix4(m);
 let x=0,z=0;
 for(let i=3;i<12;i+=3){
  const u=new Vector3().fromArray(box,i).applyMatrix4(m).sub(new Vector3().setFromMatrixPosition(m));
  x+=Math.abs(u.x);z+=Math.abs(u.z)
 }
 return [v.x,v.z,x,z].map(Math.round)
}
async function index(c,splat){
 const base=service(c,splat),files=new Set(),tiles=[],queue=[['tileset.json',origin(sites[c])]];
 const limits=splat?[85,145,185,0]:[0,0,290,495,825];
 function walk(t,parent,source,depth=0){
  if(depth>26)throw Error('Demasiados niveles');
  const m=t.transform?parent.clone().multiply(new Matrix4().fromArray(t.transform)):parent;
  const [x,z,w,d]=footprint(m,t.boundingVolume.box);
  const distance=Math.hypot(Math.max(0,Math.abs(x)-w),Math.max(0,Math.abs(z)-d));
  if(distance>limits.at(-1)&&distance>Math.max(...limits))return;
  const uri=t.content?.uri;
  if(uri){
   const url=new URL(uri,source).href;
   if(!url.startsWith(base))throw Error('Unexpected origin');
   const path=url.slice(base.length);
   const level=Number(path.match(/(?:^|\/)L(\d+)\//)?.[1]);
   if(path.endsWith('.json')){
    if(distance<=(splat?230:535)&&!(level===2&&(!splat||distance>95)))queue.push([path,m])
   }else if(path.endsWith('.glb')&&limits[level]&&distance<limits[level]){
    const matrix=m.elements.filter((v,i)=>i%4!==3).map((v,i)=>+v.toFixed(i<9?8:3));
    tiles.push([level,x,z,w,d,path,...matrix])
   }
  }
  for(const child of t.children||[])walk(child,m,source,depth+1)
 }
 while(queue.length){
  const batch=queue.splice(0,4);
  await Promise.all(batch.map(async ([path,m])=>{
   if(files.has(path))return;
   files.add(path);
   if(files.size>110)throw Error('Exceso de índices');
   const url=base+path;
   let r;
   for(let i=0;i<3;i++){r=await fetch(url,{signal:AbortSignal.timeout(24000)}).catch(()=>null);if(r?.ok)break}
   if(!r?.ok)throw Error('Índice no disponible '+url);
   const j=await r.json();walk(j.root,m,url)
  }))
 }
 tiles.sort((a,b)=>a[0]-b[0]||Math.hypot(a[1],a[2])-Math.hypot(b[1],b[2]));
 console.log(c,splat,files.size,tiles.length,limits.map((_,n)=>tiles.filter(t=>t[0]===n).length),tiles[0]?.slice(0,6));
 if(!tiles.length)throw Error('No tiles');
 return tiles
}
for(const c of process.argv.length>2?process.argv.slice(2):Object.keys(sites)){
 const [mesh,splat]=await Promise.all([index(c,false),index(c,true)]);
 await fs.writeFile('public/data/real-'+c+'.json',JSON.stringify({mesh,splat}))
}
