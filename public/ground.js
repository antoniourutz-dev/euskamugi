export const ground='#d2dbd0',terrain=['','#adcfa6','#8ebd92','#90c88c','#63b6cf','#b0c9ae','#c9ced0','#d3d4c9','#f3d9a8'];
export const size=15000;
export function streetColor(w){
 return w===-2?'#838992':w<0?'#61b4cb':w>=10?'#fff9e6':w>=6?'#fffcf5':w>=3?'#f5f5ee':'#e7e8df'
}
export const width=w=>w===-2?3:w<0?-w:w>=6?w+3:w+1;
// A shared spatial index bounds the work for each tile and for the WebGL fallback.
// Features have a single owner, even when they cross an entire neighbourhood.
const spatial=new WeakMap();
export function nearby(rows,x,z,r){
 if(!spatial.has(rows)){
  const grid=new Map();
  for(let i=0;i<rows.length;i++){
   const a=rows[i],key=Math.floor(a[1]/750)+','+Math.floor(a[2]/750);
   if(!grid.has(key))grid.set(key,{w:Infinity,n:Infinity,e:-Infinity,s:-Infinity,indices:[]});
   const box=grid.get(key);
   box.indices.push(i);
   for(let j=1;j<a.length;j+=2){
    box.w=Math.min(box.w,a[j]);box.n=Math.min(box.n,a[j+1]);
    box.e=Math.max(box.e,a[j]);box.s=Math.max(box.s,a[j+1])
   }
  }
  spatial.set(rows,[...grid.values()])
 }
 const ids=[];
 for(const a of spatial.get(rows)){
  if(a.w>x+r||a.e<x-r||a.n>z+r||a.s<z-r)continue;
  for(const i of a.indices)ids.push(i)
 }
 // Preserve the cartographic paint order.
 if(ids.length>rows.length*.65)return rows;
 return ids.sort((a,b)=>a-b).map(i=>rows[i])
}
export function terrainMap(city,res,ox=0,oz=0,span=size,existing){
 const detail=span<size;
 const region=list=>detail&&city.bounds?nearby(list,ox,oz,span/2+180):list;
 const roads=region(city.r);
 function outside(a,margin=250){
  if(!detail||Math.abs(a[1]-ox)<=span/2+margin&&Math.abs(a[2]-oz)<=span/2+margin)return false;
  if(!city.bounds)return a[0]!==4&&a.length<120;
  // Include long segments crossing this tile even if no vertex falls inside.
  let w=Infinity,n=w,e=-w,s=e;
  for(let i=1;i<a.length;i+=2){w=Math.min(w,a[i]);n=Math.min(n,a[i+1]);e=Math.max(e,a[i]);s=Math.max(s,a[i+1])}
  return w>ox+span/2+margin||e<ox-span/2-margin||n>oz+span/2+margin||s<oz-span/2-margin
 }
 const c=existing||document.createElement('canvas');c.width=c.height=res;
 const ctx=c.getContext('2d',{alpha:false});
 ctx.fillStyle=ground;ctx.fillRect(0,0,res,res);
 ctx.translate(res/2,res/2);ctx.scale(res/span,res/span);ctx.translate(-ox,-oz);
 if(city.backdrop){
  const {map,x,z,width,height}=city.backdrop;
  ctx.drawImage(map,x,z,width,height)
 }
 function path(a,ox=0,oz=0){
  ctx.moveTo(a[1]+ox,a[2]+oz);
  for(let i=3;i<a.length;i+=2)ctx.lineTo(a[i]+ox,a[i+1]+oz);
 }
 for(let a of region(city.a)){
  if(outside(a,750))continue;
  ctx.beginPath();path(a);ctx.closePath();ctx.fillStyle=terrain[a[0]];ctx.fill();
  if(a[0]===3){ctx.strokeStyle='#80ad80';ctx.lineWidth=1.5;ctx.stroke()}
 }
 ctx.lineJoin=ctx.lineCap='round';
 for(let a of roads){
   if(outside(a,820))continue;
   let w=a[0];ctx.beginPath();path(a);
   if(detail&&w>=5){
    ctx.lineWidth=width(w)+3.6;ctx.strokeStyle='#c0c6c6';ctx.stroke();
    ctx.lineWidth=width(w)+1.2;ctx.strokeStyle='#acb7b8';ctx.stroke();
   }
   ctx.lineWidth=width(w);ctx.strokeStyle=streetColor(w);ctx.stroke();
   if(w>=10||detail&&w>=6){ctx.lineWidth=detail?.34:1.1;ctx.strokeStyle='#adbcc8';ctx.setLineDash(detail?[3,5]:[6,9]);ctx.stroke();ctx.setLineDash([])}
 }
 if(detail){
   for(let a of roads){
     if(outside(a,1200)||a[0]!==-2)continue;
     ctx.beginPath();path(a);
     ctx.lineWidth=3.35;ctx.strokeStyle='#2d343b';ctx.stroke();
     ctx.lineWidth=1.9;ctx.strokeStyle='#9dafbc';ctx.stroke();
     ctx.lineWidth=1.22;ctx.strokeStyle='#263646';ctx.stroke()
   }
 }
 for(let b of region(city.b)){
  if(outside(b))continue;
  const h=b[0];ctx.beginPath();path(b,h*.58,h*.8);ctx.closePath();
  ctx.fillStyle='rgba(24,43,54,.24)';ctx.fill();
  ctx.beginPath();path(b);ctx.closePath();ctx.strokeStyle='#899496';ctx.lineWidth=1.4;ctx.stroke()
 }
 return c
}
