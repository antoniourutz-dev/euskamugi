import * as T from './lib/three.module.min.js';
import {along} from './network.js';
import {tangent} from './realtime.js';
import {lineLabel} from './icons.js';
const dark='#102235',tire='#101923',silver='#a7bfcc',porcelain='#f2f7f5',glass='#214460',led='#ffe093';
const axis=new T.Vector3(0,1,0),tilt=new T.Vector3(1,0,0);
const pos=new T.Vector3(),scale=new T.Vector3(),rot=new T.Quaternion(),pitch=new T.Quaternion(),mat=new T.Matrix4(),rgb=new T.Color();
export function sections(v){
 const tram=!v.t.op,bei=v.t.k==='A'||v.t.k==='B'||v.t.k.startsWith('BEI ');
 const lengths=v.t.mode==='rail'?[14.4,14.4,14.4,14.4]:tram?[6.9,5.75,6.45,5.75,6.9]:bei?[9.6,8.2]:[11.95];
 const path=v.t.path,p=along(path,v.d);
 function sample(d){
   const q=along(path,d);
   if(d<0){q.x+=Math.sin(q.yaw)*d;q.z+=Math.cos(q.yaw)*d}
   return {x:q.x+v.x-p.x,z:q.z+v.z-p.z}
 }
 let d=v.d;
 return lengths.map((length,i)=>{
  const a=sample(d),b=sample(d-length);
  const x=(a.x+b.x)*.5,z=(a.z+b.z)*.5;
  d-=length+.23;
  return {x,z,yaw:Math.atan2(a.x-b.x,a.z-b.z),length,i,first:!i,last:i===lengths.length-1,tram,bei}
 })
}
export function platforms(net){
 const placements=new Map();
 for(const pattern of net.patterns)for(const [id,d] of pattern.points){
   if(placements.has(id))continue;
   const s=net.stops[id],path=net.paths[pattern.pi],q=along(path,d);
   const yaw=tangent(path,d,7),r=(s.x-q.x)*Math.cos(yaw)-(s.z-q.z)*Math.sin(yaw);
   const side=r<-.6?-1:1;
   const delta=side*Math.max(0,3.8-Math.abs(r));
   placements.set(id,{...s,yaw,side,x:s.x+delta*Math.cos(yaw),z:s.z-delta*Math.sin(yaw)})
 }
 return [...placements.values()]
}
export function streetScene(scene,net,inView=()=>true){
 let stations=platforms(net),base,si,co,factor=1,night=0;
 const round=new T.CylinderGeometry(.5,.5,1,16).rotateZ(Math.PI/2);
 const batches=[];
 function batch(geom,count,material=new T.MeshLambertMaterial()){
   const mesh=new T.InstancedMesh(geom,material,count);
   mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;
   mesh.setColorAt(0,rgb.set('#ffffff'));mesh.instanceColor.setUsage(T.DynamicDrawUsage);
   scene.add(mesh);batches.push(mesh);return mesh
 }
 const cube=new T.BoxGeometry(1,1,1);
 const boxes=batch(cube,7800),wheels=batch(round,1050);
 const lights=batch(cube,1550,new T.MeshBasicMaterial());
 const panes=batch(cube,260,new T.MeshBasicMaterial({transparent:true,opacity:.36,depthWrite:false}));
 const shade=batch(cube,320,new T.MeshBasicMaterial({transparent:true,opacity:.45,depthWrite:false}));
 const signs=[];
 function set(p,zoom=1){
  base=p;si=Math.sin(p.yaw);co=Math.cos(p.yaw);factor=zoom
 }
 function part(mesh,w,h,len,y,f,color,side=0,rake=0){
  if(mesh.count>=mesh.instanceMatrix.count)return;
  rot.setFromAxisAngle(axis,base.yaw);
  if(rake)rot.multiply(pitch.setFromAxisAngle(tilt,rake));
  mat.compose(pos.set(base.x+(si*f+co*side)*factor,.19+y*factor,base.z+(co*f-si*side)*factor),rot,scale.set(w*factor,h*factor,len*factor));
  mesh.setMatrixAt(mesh.count,mat);mesh.setColorAt(mesh.count++,rgb.set(color))
 }
 const box=(...a)=>part(boxes,...a),beam=(...a)=>part(lights,...a);
 let numSigns=0;
 function display(text,w,h,y,f,side=0,reverse=false){
  if(numSigns>=18)return;
  let board=signs[numSigns++];
  if(!board){
   const canvas=document.createElement('canvas');canvas.width=384;canvas.height=72;
   const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
   board=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:t}));signs.push(board);scene.add(board)
  }
  if(board.userData.text!==text){
   const ctx=board.material.map.image.getContext('2d');ctx.fillStyle='#061220';ctx.fillRect(0,0,384,72);
   ctx.font='bold 46px sans-serif';ctx.fillStyle='#ffdc85';ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.fillText(text,192,37,358);board.userData.text=text;board.material.map.needsUpdate=true
  }
  board.visible=true;board.rotation.y=base.yaw+(reverse?Math.PI:0);
  board.scale.set(w*factor,h*factor,1);board.position.set(base.x+(si*f+co*side)*factor,.19+y*factor,base.z+(co*f-si*side)*factor)
 }
 function vehicle(v,p,c,detail){
  const {length:L,tram,bei,first,last,i}=p,q=L/2;
  set(p);
  const white=tram?'#cfdae2':bei?'#eff4eb':porcelain;
  const livery=v.t.livery|| (bei?'#84c641':tram?'#87c836':'#44996b');
  part(shade,3.15,.016,L+.12,.026,-.14,'#030914',.13);
  box(2.36,.41,L-.3,.5,0,tire);
  box(2.56,.84,L,.99,0,white);
  box(2.59,bei?.77:.38,L+.02,bei?.98:1.08,0,livery);
  box(2.54,1.42,L-.04,2.035,0,dark);
  box(2.62,.28,L-.08,2.88,0,white);
  box(2.5,.14,L-.22,3.08,0,bei?dark:livery);
  beam(.84,.07,1.45,3.49,q-1.26,c);
  if(detail){
    for(let side of [-1,1]){
      box(.054,.09,L-.06,.64,0,dark,side*1.294);
      if(bei)box(.055,.18,L-.08,2.88,0,livery,side*1.303);
    }
    for(let j of [-.24,0,.24])box(1.62,.08,.56,3.45,j*L,'#617989')
  }
  box(2.05,.31,L*.68,3.26,-.05,tram?silver:bei?'#a1ccc6':white);
  if(!last){
    for(let j=0;j<(detail?5:1);j++)box(j%2?2.45:2.33,2.39,detail?.12:.6,1.71,-q+.1-j*.113,j%2?'#62778b':'#273244');
  }
  if(!detail)return;
  const front=first||tram&&last;
  const count=tram?4:bei?6:8;
  const width=(L-.56)/count;
  for(let j=0;j<count;j++){
    const f=q-.28-width*(j+.5);
    const door=tram?(i%2===1&&j===1||i%2===0&&j===2):j===1||j===count-2;
    for(const s of [-1,1]){
     if(door&&(tram||s===1)){
      box(.065,2.23,width-.035,1.57,f,'#102632',1.293*s);
      box(.042,1.82,width-.16,1.59,f,glass,1.33*s);
      box(.05,2.2,.06,1.57,f,white,1.36*s);
      beam(.07,.06,width-.1,.5,f,led,1.32*s)
     }else{
      box(.038,1.1,width-.085,2.055,f,glass,1.274*s);
      box(.044,.1,width-.12,2.47,f,'#507a92',1.278*s);
      if(night>.2)beam(.046,.065,width-.12,2.55,f,led,1.28*s)
     }
    }
  }
  box(2.11,.12,L*.12,3.46,.1,'#698394');
  for(let j=0;j<5;j++)box(1.59,.065,.09,3.455,-L*.2+(j-2)*.176,'#314357');
  for(const s of [-1,1]){
   for(const f of [-q*.57,q*.57]){
    if(tram&&i%2)continue;
    part(wheels,.355,tram?.64:.91,tram?.64:.91,tram?.325:.455,f,tire,s*1.135);
    part(wheels,.065,.5,.5,tram?.325:.455,f,silver,s*1.31);
    part(wheels,.075,.29,.29,tram?.325:.455,f,'#384458',s*1.35)
   }
  }
  if(front){
   const dir=first?1:-1;
   box(2.36,1.23,.1,2.016,dir*(q+.055),glass,0,-.093*dir);
   box(.056,1.26,.11,2.03,dir*(q+.12),tire,0,-.093*dir);
   box(2.27,.42,.15,2.81,dir*(q+.014),dark);
   display((v.t.label||lineLabel(v.t.k))+'  '+v.t.dest,2.18,.36,2.81,dir*(q+.105),0,!first);
   box(2.16,.22,.21,.65,dir*(q+.045),dark);
   box(2.36,.18,.12,1.27,dir*(q+.096),livery);
   box(.46,.13,.14,.62,dir*(q+.183),led);
   box(1.66,.08,.08,1.68,dir*(q+.134),dark);
   for(const side of [-1,1]){
    beam(.43,.17,.1,.97,dir*(q+.06),first?'#fffbd7':'#ff3437',side*.88);
    if(!tram){box(.32,.08,.23,2.64,q-.25,tire,side*1.33);box(.16,.42,.19,2.46,q-.21,silver,side*1.49)}
   }
  }else if(last)for(const s of [-1,1])beam(.22,.6,.095,1.06,-q-.05,'#ff3346',1.04*s);
  if(tram&&i===2){
    for(const side of [-.5,.5]){
      box(.07,.09,1.79,3.92,-.71,dark,side,.51);
      box(.07,.09,1.79,4.76,-.71,silver,side,-.51)
    }
    box(2.3,.09,.19,5.21,.06,silver)
  }
 }
 function shelter(s,k,color,detail){
   const tram=net.lines[k]?.op===0||k.startsWith('TG'),bei=k==='A'||k==='B'||k.startsWith('BEI '),l=tram?12:bei?8:4.7;
   set(s);
   const curb=tram?32:bei?18:7,away=s.side;
   part(shade,3.2,.023,curb+.45,.025,0,'#06101a');
   box(2.86,.19,curb,.114,0,'#95a8af');
   beam(.16,.024,curb-.2,.222,0,'#ffdb80',-1.24*away);
   box(2.38,.19,l,3.05,0,dark);
   box(2.43,.13,l+.05,3.21,0,color);
   box(2.06,.08,l-.09,3.32,0,tram?'#c3d6e0':'#83a0b7');
   for(const dir of [-1,1])box(.13,2.94,.13,1.63,(l*.5-.19)*dir,dark,.78*away);
   box(.12,3.56,.12,1.8,l*.5+.52,dark,-.79*away);
   beam(.98,.72,.15,3.28,l*.5+.52,color,-.79*away);
   if(!detail)return;
   for(const f of [-1,1])part(panes,1.85,2.35,.065,1.57,(l*.5-.14)*f,'#9bdef0',.04*away);
   part(panes,.06,2.35,l-.21,1.6,0,'#7ec7e8',.8*away);
   for(const f of [-.29,.29])box(.39,.55,.13,.49,l*f,dark,.35*away);
   box(.53,.13,l*.68,.78,0,'#bd8865',.33*away);
   box(.13,.5,l*.68,1.08,0,'#d7aa83',.61*away);
   beam(.11,.12,l-.2,2.92,0,night>.35?'#fff3c4':porcelain,-.87*away);
   box(.11,5.48,.11,2.84,-curb*.38,silver,.83*away);
   box(1.15,.12,.19,5.55,-curb*.38,dark,.31*away);
   beam(.84,.065,.17,5.47,-curb*.38,night>.35?'#ffd19c':porcelain,.24*away);
   for(let j=0;j<7;j++)box(.74,.026,3.5,.033,curb*.5+3,'#ccd5d5',-(j+.48)*away);
   box(.16,2.29,.89,1.36,-l*.28,dark,.88*away);
   beam(.17,1.43,.76,1.48,-l*.28,porcelain,.88*away);
   for(let j=0;j<5;j++)box(.19,.035,.43,1.85-j*.15,-l*.28,color,.88*away);
   display(net.lines[k]?.operator?k:lineLabel(k),.92,.5,3.28,l*.5+.605,-.79*away);
   display(net.lines[k]?.operator?k:lineLabel(k),.92,.5,3.28,l*.5+.435,-.79*away,true)
 }
 function render(state,fleet,colors,enabled,itinerary,light){
  for(const b of batches)b.count=0;
  numSigns=0;night=1-light;
  const dist=p=>Math.hypot(p.x-state.x,p.z-state.z);
  const close=state.dist<680;
  if(state.dist<2000&&!itinerary){
    for(const v of fleet)if(dist(v)<state.dist*2.7+48&&inView(v,65)){
     const detail=close&&dist(v)<700;
     for(const p of sections(v))vehicle(v,p,colors[v.t.k],detail)
    }
  }
  if(state.dist<1500){
   const rideStops=itinerary?.legs.filter(l=>l.kind==='ride').flatMap(l=>[l.board,l.alight]);
   for(const s of stations){
    if(dist(s)>state.dist*2.2+40||!inView(s,16)||rideStops&&!rideStops.includes(s.id))continue;
    const k=s.lines.find(k=>enabled.has(k))||s.lines[0];
    if(rideStops||enabled.has(k))shelter(s,k,colors[k],close&&dist(s)<340)
   }
  }
  for(let i=numSigns;i<signs.length;i++)signs[i].visible=false;
  for(const b of batches){
   b.visible=!!b.count;
   if(!b.count)continue;
   b.instanceMatrix.clearUpdateRanges();b.instanceMatrix.addUpdateRange(0,b.count*16);
   b.instanceColor.clearUpdateRanges();b.instanceColor.addUpdateRange(0,b.count*3);
   b.instanceMatrix.needsUpdate=b.instanceColor.needsUpdate=true
  }
 }
 return {render,network(n){net=n;stations=platforms(n)}}
}
