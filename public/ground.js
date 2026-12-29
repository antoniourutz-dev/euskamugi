export const ground='#d2dbd0',terrain=['','#adcfa6','#8ebd92','#90c88c','#63b6cf','#b0c9ae','#c9ced0','#d3d4c9','#f3d9a8'];
export const size=15000;
export function streetColor(w){
 return w===-2?'#838992':w<0?'#61b4cb':w>=10?'#fff9e6':w>=6?'#fffcf5':w>=3?'#f5f5ee':'#e7e8df'
}
export const width=w=>w===-2?3:w<0?-w:w>=6?w+3:w+1;
export function terrainMap(city,res,ox=0,oz=0,span=size,existing){
 const detail=span<size;
 function outside(a,margin=250){
  if(!detail)return false;
  const half=span/2+margin;
  if(Math.abs(a[1]-ox)<=half&&Math.abs(a[2]-oz)<=half)return false;
  // A road or a river may cross the tile with both endpoints outside it.
  let x=Infinity,z=x,X=-x,Z=X;
  for(let i=1;i<a.length;i+=2){x=Math.min(x,a[i]);z=Math.min(z,a[i+1]);X=Math.max(X,a[i]);Z=Math.max(Z,a[i+1])}
  return x>ox+half||X<ox-half||z>oz+half||Z<oz-half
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
 for(let a of city.a){
  if(outside(a,750))continue;
  ctx.beginPath();path(a);ctx.closePath();ctx.fillStyle=terrain[a[0]];ctx.fill();
  if(a[0]===3){ctx.strokeStyle='#80ad80';ctx.lineWidth=1.5;ctx.stroke()}
 }
 ctx.lineJoin=ctx.lineCap='round';
 for(let a of city.r){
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
   for(let a of city.r){
     if(outside(a,1200)||a[0]!==-2)continue;
     ctx.beginPath();path(a);
     ctx.lineWidth=3.35;ctx.strokeStyle='#2d343b';ctx.stroke();
     ctx.lineWidth=1.9;ctx.strokeStyle='#9dafbc';ctx.stroke();
     ctx.lineWidth=1.22;ctx.strokeStyle='#263646';ctx.stroke()
   }
 }
 for(let b of city.b){
  if(outside(b))continue;
  const h=b[0];ctx.beginPath();path(b,h*.58,h*.8);ctx.closePath();
  ctx.fillStyle='rgba(24,43,54,.24)';ctx.fill();
  ctx.beginPath();path(b);ctx.closePath();ctx.strokeStyle='#899496';ctx.lineWidth=1.4;ctx.stroke()
 }
 return c
}
