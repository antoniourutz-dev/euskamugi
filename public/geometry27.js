// Signed variable-length deltas. One metre grid, shared by the map and walking engine.
function reader(buffer){
 const bytes=new Uint8Array(buffer);
 let i=0;
 function n(){
  let v=0,s=0,b;
  do{
   if(i>=bytes.length||s>28)throw Error('Geometría incompleta');
   b=bytes[i++];v|=(b&127)<<s;s+=7
  }while(b&128);
  return (v>>>1)^-(v&1)
 }
 return {n,tail:()=>JSON.parse(new TextDecoder().decode(bytes.subarray(i)))}
}
export function model27(buffer){
 const {n,tail}=reader(buffer);
 function group(){
  const rows=[];let x=0,z=0;
  for(let m=n();m>0;m--){
   const type=n(),size=n(),p=[type,x+=n(),z+=n()];
   for(let j=1;j<size;j++)p.push(p[p.length-2]+n(),p[p.length-1]+n());
   rows.push(p)
  }
  return rows
 }
 const b=group(),r=group(),a=group(),shore=group(),[labels,landmarks]=tail();
 return {b,r,a,shore,labels,landmarks,absolute:true}
}
export function graph27(buffer){
 const {n,tail}=reader(buffer),nodes=[],edges=[];
 let x=0,z=0,u=0,s=0;
 for(let m=n();m>0;m--)nodes.push(x+=n(),z+=n());
 for(let m=n();m>0;m--){
  u+=n();
  const v=u+n(),f=n();
  if(f&2)s+=n();
  edges.push(u,v,f&73,s)
 }
 return {nodes,edges,names:tail()}
}
export async function sceneData(c,graph=false){
 const binary=c==='bi'||c==='ss';
 const name=c==='vg'?(graph?'streets':'city'):(graph?'walk-':'model-')+c;
 const r=await fetch('/data/'+name+(binary?'.bin':'.json'));
 if(!r.ok)throw Error('Plano no disponible');
 return binary?(graph?graph27:model27)(await r.arrayBuffer()):r.json()
}
