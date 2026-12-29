import * as T from './lib/three.module.min.js';
import {insertLandmarks,season,paintLandmarks} from './architecture.js';
import {clamp} from './network.js';
import {software} from './software.js';
import {streetScene} from './street-scene.js';
const PI=Math.PI, H=PI/180, size=15000;
import {paintLand} from './relief29.js';
import {lighting} from './light29.js';
const ground='#d2dbd0',terrain=['','#adcfa6','#8ebd92','#90c88c','#63b6cf','#b0c9ae','#c9ced0','#d3d4c9','#f3d9a8'];
const top=['#d7c6b6','#e8d9c6','#c9b9ae','#c3927c','#dccebc','#d5d3c8','#f2e7d5'];
const sides=['#919d9f','#acb4b1','#bfbcb3','#d6cbb9'];
const rgb=new T.Color(),matrix=new T.Matrix4();
function streetColor(w){
 return w===-2?'#838992':w<0?'#61b4cb':w>=10?'#fff9e6':w>=6?'#fffcf5':w>=3?'#f5f5ee':'#e7e8df'
}
const width=w=>w===-2?3:w<0?-w:w>=6?w+3:w+1;
function terrainMap(city,res,ox=0,oz=0,span=size,existing){
 const detail=span<size;
 function outside(a,margin=250){
  return detail&&a[0]!==4&&a.length<120&&(Math.abs(a[1]-ox)>span/2+margin||Math.abs(a[2]-oz)>span/2+margin)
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
function detailTile(city,scene,span=1100){
 const mid=span>1100;
 let plane,texture,canvas;
 return state=>{
  if(state.dist>(mid?5100:1140)||mid&&state.dist<950){if(plane)plane.visible=false;return}
  if(!plane){
   canvas=document.createElement('canvas');
   texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
   plane=new T.Mesh(new T.PlaneGeometry(span,span),new T.MeshBasicMaterial({map:texture,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
   plane.rotation.x=-PI/2;plane.position.x=Infinity;plane.renderOrder=1;scene.add(plane)
  }
  plane.visible=true;
  if(Math.abs(state.x-plane.position.x)<span*.19&&Math.abs(state.z-plane.position.z)<span*.19)return;
  plane.position.set(state.x,.16,state.z);
  terrainMap(city,1792,state.x,state.z,span,canvas);texture.needsUpdate=true
 }
}
function blocks(city,scene,lightVector,focus={value:new T.Vector3()}){
 const pos=[],col=[],uv=[],index=[],vs=[];
 function vert(x,y,z,c,u,v,light=1){
  pos.push(x,y,z);rgb.set(c);col.push(rgb.r*light,rgb.g*light,rgb.b*light);uv.push(u,v);
 }
 let n=0;
 for(let b of city.b){
  const h=b[0],N=(b.length-1)/2;
  vs.length=0;
  let m=pos.length/3,roof=top[(n++*47+Math.round(Math.abs(b[1]*3+b[2])))%top.length];
  for(let j=0;j<N;j++){
    const x=b[2*j+1],z=b[2*j+2];vs.push(new T.Vector2(x,z));vert(x,h,z,roof,0,-1);
  }
  const facets=T.ShapeUtils.triangulateShape(vs,[]);
  for(let f of facets)index.push(m+f[0],m+f[1],m+f[2]);
  const sign=T.ShapeUtils.isClockWise(vs)?-1:1;
  for(let j=0;j<N;j++){
    const x=b[2*j+1],z=b[2*j+2],x2=b[2*((j+1)%N)+1],z2=b[2*((j+1)%N)+2];
    let len=Math.hypot(x2-x,z2-z);
    if(!len)continue;
    let c=sides[clamp(Math.round(1.5+sign*((x2-x)*.75-(z2-z)*.6)/len*1.7),0,3)];
    m=pos.length/3;
    vert(x,0,z,c,0,0,.49);vert(x2,0,z2,c,len,0,.49);
    vert(x2,h,z2,c,len,h);vert(x,h,z,c,0,h);
    index.push(m,m+1,m+2,m,m+2,m+3)
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(index);
 const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true});
 mat.forceSinglePass=true;

 mat.onBeforeCompile=shader=>{
  shader.uniforms.vehicleFocus=focus;shader.uniforms.sunState=lightVector;
  shader.vertexShader='varying vec2 blockPos;varying vec2 wall; varying float depthM;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nblockPos=position.xz;wall=uv;depthM=-mvPosition.z;');
  shader.fragmentShader='uniform vec4 sunState;uniform vec3 vehicleFocus;varying vec2 blockPos;varying vec2 wall; varying float depthM;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec3 wallNormal=normalize(cross(dFdx(vec3(blockPos.x,wall.y,blockPos.y)),dFdy(vec3(blockPos.x,wall.y,blockPos.y))));
  float direct=max(0.0,dot(wallNormal,normalize(sunState.xyz)));
  float day=sunState.w;
  vec3 daylight=mix(vec3(.06,.13,.24),vec3(.9,.93,.97),day);
  diffuseColor.rgb*=daylight*(1.+direct*day*.23);
  diffuseColor.rgb+=day*vec3(.032,.036,.034);
  if(vehicleFocus.z>0.001){
    vec2 delta=blockPos-vehicleFocus.xy;
    vec2 dir=normalize(cameraPosition.xz-vehicleFocus.xy+vec2(.0001));
    float front=clamp(dot(delta,dir),0.0,33.0);
    float d=length(delta-dir*front);
    diffuseColor.a*=mix(1.0,0.10+0.90*smoothstep(28.0,54.0,d),vehicleFocus.z);
  }
  if (wall.y>1.0 && depthM<1700.0){
    vec2 grid=wall/vec2(3.55,3.18);vec2 p=fract(grid);
    float lit=fract(sin(dot(floor(grid),vec2(8.9,37.25)))*1823.23);
    if(p.x>0.28&&p.x<0.7&&p.y>0.29&&p.y<0.79){
      diffuseColor.rgb=mix(diffuseColor.rgb,lit>0.83+day*.18?vec3(0.7,0.50,0.26):mix(vec3(0.013,0.042,0.081),vec3(.066,.145,.205),day),0.7*(1.0-smoothstep(380.0,1700.0,depthM)));
    }
  }`);
 };
 const buildings=new T.Mesh(geo,mat);buildings.renderOrder=2;scene.add(buildings);
 return focus
}
function vegetation(city,scene,month){
 const leaves=season(month);
 const trees=[];
 let seed=5;
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 for(let p of city.a){
  if(p[0]!==2&&p[0]!==1||!city.bounds&&(Math.abs(p[1])>3950||Math.abs(p[2])>3750))continue;
  for(let j=1;j<p.length-2;j+=2){
    let x=p[j],z=p[j+1],dx=p[j+2]-x,dz=p[j+3]-z;
    const steps=Math.min(14,Math.floor(Math.hypot(dx,dz)/(p[0]===2?16:37)));
    for(let i=0;i<steps;i++){
      const r=rand();trees.push([x+(i+r)*dx/steps,z+(i+r)*dz/steps,2.1+rand()*3.2])
    }
  }
 }
 const mesh=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshLambertMaterial({flatShading:true}),trees.length);
 trees.forEach(([x,z,r],i)=>{
    mesh.setMatrixAt(i,matrix.makeScale(r,r*1.38,r).setPosition(x,r*1.25,z));
    mesh.setColorAt(i,rgb.set(leaves[i%4]).multiplyScalar(.62))
 });
 scene.add(mesh)
}
export function cameraSystem(canvas,city,net){
 const sunState={value:new T.Vector4(-1,1,1,0)},sun=new T.DirectionalLight(0xe4f6ff,2.1);
 const sky=new T.HemisphereLight(0xefefff,0x8097bb,2.2),tint=new T.Color();
 let skyLevel=0;
 let lastLight;
 function illuminate(){if(lastLight)light(lastLight)}
 if(typeof window!=='undefined')window.addEventListener('maplighting',illuminate);
 function light(skyData){
   lastLight=skyData;
   const {light,phase,clouds,gold}=lighting(skyData);
   skyLevel=light;
   if(!renderer){
    canvas.style.filter='brightness('+(.33+light*.69)+') sepia('+(.23*gold)+') saturate('+(1.08-light*.19)+')';
    return
   }
   const azimuth=phase*PI,day=light*(1-.18*clouds);
   sun.position.set(Math.cos(azimuth),.13+1.09*Math.sin(azimuth),.47+.45*Math.sin(azimuth));
   sunState.value.set(sun.position.x,sun.position.y,sun.position.z,day);
   sky.intensity=1.65+day*.62;
   sky.color.set('#aacdff').lerp(rgb.set('#fff7ee'),day);
   sun.color.set('#bedcff').lerp(rgb.set('#fff3df'),day).lerp(rgb.set('#ff9e59'),gold);
   sun.intensity=1.18+day*(1.09-clouds*.56)+gold*.3;
   scene.background.set('#0c1a32').lerp(rgb.set('#a9d8ed'),day).lerp(rgb.set('#83616a'),gold);
   scene.fog.color.set('#12233b').lerp(rgb.set('#bddae6'),day).lerp(rgb.set('#bb8e7c'),gold*.76);
   tint.setRGB(.026+day*.98+gold*.21,.054+day*.96+gold*.05,.107+day*.9-gold*.052)
 }
 const [west,north,east,south]=city.bounds||[-7160,-4840,5700,5900];
 const cx=city.bounds?(west+east)/2:0,cz=city.bounds?(north+south)/2:0;
 const span=city.bounds?Math.max(east-west,south-north)+4900:size;
 const maxDist=city.bounds?235000:17500;
 const camera=new T.PerspectiveCamera(39,1,1,city.bounds?360000:36000),scene=new T.Scene();
 let renderer,ctx,drawFleet,drawDetail,buildingFocus,terrainMesh,w=0,h=0,scaleH=1;
 const mat=new T.Matrix4();
 const state={x:0,z:0,dist:4650,tilt:43,yaw:0,ox:0,oy:0,panX:0,panY:0};
 let target={...state};
 try{
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
  if(!gl)throw Error('WebGL no disponible');
  renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:false});
  scene.background=new T.Color('#102037');
  scene.fog=new T.FogExp2('#10223b',.000054);
  const map=new T.CanvasTexture(terrainMap(city,Math.min(4096,renderer.capabilities.maxTextureSize),cx,cz,span));
  map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());map.colorSpace=T.SRGBColorSpace;
  terrainMesh=new T.Mesh(new T.PlaneGeometry(span,span),new T.MeshBasicMaterial({map}));
  terrainMesh.position.set(cx,0,cz);terrainMesh.rotation.x=-PI/2;scene.add(terrainMesh);
  if(city.backdrop){
   const {map,x,z,width,height}=city.backdrop;
   const texture=new T.CanvasTexture(map);texture.colorSpace=T.SRGBColorSpace;
   const base=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:texture,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:8}));
   base.position.set(x+width/2,-1,z+height/2);base.rotation.x=-PI/2;base.renderOrder=-2;scene.add(base)
  }
  buildingFocus={value:new T.Vector3()};
  // The regional files are sorted by locality, so remote blocks can be culled together.
  const batch=city.bounds?1600:Math.max(1,city.b.length);
  for(let i=0;i<city.b.length;i+=batch)blocks({b:city.b.slice(i,i+batch)},scene,sunState,buildingFocus);
  const close=detailTile(city,scene),mid=city.bounds?detailTile(city,scene,5550):null;
  drawDetail=s=>{mid?.(s);close(s)};
  scene.add(sky,sun);
  vegetation(city,scene,+net.day.slice(4,6));insertLandmarks(city.models,scene);drawFleet=net.regional?{render(){}}:streetScene(scene,net)
 }catch(err){
  if(renderer)throw err;
  ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw err;
  city.b.sort((a,b)=>a[2]-b[2]);drawFleet=net.regional?{render(){}}:streetScene(scene,net)
 }
 function resize(width,height){
  w=width;h=height;
  const dpr=Math.min(devicePixelRatio||1,innerWidth<700?1.65:1.55);
  if(renderer){renderer.setPixelRatio(dpr);renderer.setSize(w,h,false)}
  else{canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0)}
  camera.aspect=w/h;
 }
 function update(){
  const {x,z,dist,tilt,yaw,ox,oy}=state;
  const a=tilt*H,b=yaw*H,L=dist*Math.sin(a);
  camera.position.set(x+L*Math.sin(b),dist*Math.cos(a),z+L*Math.cos(b));
  camera.up.set(-Math.sin(b),.001,-Math.cos(b));
  camera.lookAt(x,0,z);
  camera.near=Math.max(1,dist*.001);
  camera.setViewOffset(w,h,-ox-state.panX,-oy-state.panY,w,h);
  camera.updateMatrixWorld(true);
  mat.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  scaleH=h/(2*Math.tan(camera.fov*H/2));
  scene.fog&&(scene.fog.density=.27/Math.max(1800,dist));
 }
 function project(x,z,y=0){
   const e=mat.elements,q=e[3]*x+e[7]*y+e[11]*z+e[15];
   if(q<1)return {x:-10000,y:-10000,s:0};
   return {x:w*.5*(1+(e[0]*x+e[4]*y+e[8]*z+e[12])/q),y:h*.5*(1-(e[1]*x+e[5]*y+e[9]*z+e[13])/q),s:scaleH/q}
 }
 function groundAt(x,y){
  const dir=new T.Vector3(x/w*2-1,1-y/h*2,.5).unproject(camera).sub(camera.position);
  const u=camera.position.y/Math.max(.0001,-dir.y);
  return {x:camera.position.x+dir.x*u,z:camera.position.z+dir.z*u}
 }
 // The same projected footprints remain usable in browsers without WebGL2.
 const limits=new Map();
 function paintFallback(focus){
   ctx.fillStyle=ground;ctx.fillRect(0,0,w,h);
   if(city.backdrop)paintLand(ctx,city.backdrop,groundAt,w,h);
   const detail=state.dist<1800,s=scaleH/state.dist;
   const near=state.dist<640,range=state.dist*(w/h+1.5);
   const someVisible=a=>{
    if(!detail&&!city.bounds)return true;
    let r=limits.get(a);
    if(!r){
     r=[Infinity,Infinity,-Infinity,-Infinity];
     for(let i=1;i<a.length;i+=2){r[0]=Math.min(a[i],r[0]);r[1]=Math.min(a[i+1],r[1]);r[2]=Math.max(a[i],r[2]);r[3]=Math.max(a[i+1],r[3])}
     limits.set(a,r)
    }
    return r[0]<=state.x+range&&r[1]<=state.z+range&&r[2]>=state.x-range&&r[3]>=state.z-range
   };
   function trace(a,y=0){
    ctx.beginPath();let next=true;
    for(let i=1;i<a.length;i+=2){
     const p=project(a[i],a[i+1],y);
     if(!p.s){next=true;continue}
     if(next)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);next=false
    }
   }
   for(let a of city.a){
    if(!someVisible(a))continue;
    trace(a);ctx.fillStyle=terrain[a[0]];ctx.fill()
   }
   ctx.lineJoin='round';
   for(let a of city.r){
    if(!detail&&a[0]<3&&a[0]>0||!someVisible(a))continue;
    trace(a);
    const wt=width(a[0])*s;
    if(near&&a[0]>=5){
     ctx.strokeStyle='#546579';ctx.lineWidth=wt+s*3;ctx.stroke();
     ctx.strokeStyle='#22354c';ctx.lineWidth=wt+s*.6;ctx.stroke()
    }
    ctx.strokeStyle=streetColor(a[0]);ctx.lineWidth=wt;ctx.stroke();
    if(near&&a[0]>=6){ctx.setLineDash([3*s,5*s]);ctx.strokeStyle='#8392a1';ctx.lineWidth=s*.17;ctx.stroke();ctx.setLineDash([])}
    if(near&&a[0]===-2){ctx.strokeStyle='#9eadbf';ctx.lineWidth=1.65*s;ctx.stroke();ctx.strokeStyle='#233449';ctx.lineWidth=1.22*s;ctx.stroke()}
   }
   const visible=[];
   for(let b of city.b){
    if(!someVisible(b))continue;
    const p=project(b[1],b[2]);
    if(!p.s||p.x<-p.s*200||p.x>w+p.s*200||p.y<-p.s*200||p.y>h+p.s*200)continue;
    if(near){
      let front=false,closest=Infinity;
      for(let j=1;j<b.length;j+=2){
       const q=project(b[j],b[j+1],b[0]);
       if(!q.s||q.s>s*1.28){front=true;break}
       closest=Math.min(closest,Math.hypot(b[j]-state.x,b[j+1]-state.z))
      }
      if(front||focus&&closest<30)continue
    }
    visible.push([p.s,b])
   }
   if(detail)visible.sort((a,b)=>a[0]-b[0]);
   for(const [,b] of visible){
    if(state.tilt>2){
     const idx=b.length-2;
     let prev=project(b[idx],b[idx+1]),last=project(b[idx],b[idx+1],b[0]);
     for(let i=1;i<b.length;i+=2){
      const a=project(b[i],b[i+1]),r=project(b[i],b[i+1],b[0]);
      if(prev.s&&last.s&&a.s&&r.s){
       ctx.fillStyle=a.x<prev.x?sides[0]:sides[2];ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(prev.x,prev.y);ctx.lineTo(last.x,last.y);ctx.lineTo(r.x,r.y);ctx.closePath();ctx.fill();
       if(near&&Math.abs(a.x-prev.x)>12&&Math.abs(r.y-a.y)>12){
        const len=Math.hypot(b[i]-b[i===1?idx:i-2],b[i+1]-b[i===1?idx+1:i-1]);
        for(let l=1.6;l<len-1;l+=3.8)for(let y=2;y<b[0]-1;y+=3.3){
         const u=l/len,px=prev.x+(a.x-prev.x)*u,py=prev.y+(a.y-prev.y)*u;
         const x=px+(last.x+(r.x-last.x)*u-px)*y/b[0],ty=py+(last.y+(r.y-last.y)*u-py)*y/b[0];
         ctx.fillStyle=skyLevel<.45&&Math.sin(l*y+b[1])>.55?'#ffcd83':'#172f43';
         ctx.fillRect(x,ty,Math.abs(a.x-prev.x)*1.5/len,Math.abs(r.y-a.y)*1.5/b[0])
        }
       }
      }
      prev=a;last=r
     }
    }
    trace(b,b[0]);ctx.fillStyle=top[Math.abs(Math.round(b[1]+b[2]))%top.length];ctx.fill()
   }
   paintLandmarks(ctx,city.models,project,state,w,h);
 }
 function render(fleet,colors,mapChange,following,filter,itinerary){
  if(renderer){buildingFocus.value.set(state.x,state.z,following?clamp((750-state.dist)/290,0,1):0);drawDetail(state);
   for(const item of scene.children)if(item.material?.map&&item.rotation.x===-PI/2)item.material.color.copy(tint);
   drawFleet.render(state,fleet,colors,filter,itinerary,skyLevel);renderer.render(scene,camera)}
  else if(mapChange)paintFallback(following)
 }
 function animate(dt,tracking=false){
   let change=false;
   // Ease the initial flight, then keep the vehicle under the same screen point
   // even at accelerated timetable speeds. Pan and orbit remain independent.
   const locked=tracking&&state.dist<target.dist*1.1&&Math.hypot(target.x-state.x,target.z-state.z)<Math.max(state.dist*.56,125);
   for(let k of Object.keys(state)){
    let diff=target[k]-state[k];
    if(Math.abs(diff)<1e-5)continue;
    const tol=(k==='tilt'||k==='yaw')?.015:.025;
    state[k]=(locked&&(k==='x'||k==='z'))||Math.abs(diff)<tol?target[k]:state[k]+diff*(1-Math.exp(-dt*7.9));
    change=true
   }
   if(change)update();
   return change
 }
 function move(attrs,snap=false){
  Object.assign(target,attrs);
  target.tilt=clamp(target.tilt,0,76);target.dist=clamp(target.dist,78,maxDist);
  const [x0,z0,x1,z1]=city.travelBounds||[west,north,east,south];
  target.x=clamp(target.x,x0,x1);target.z=clamp(target.z,z0,z1);
  if(snap){Object.assign(state,target);update()}
 }
 // End an in-flight transition at the pose under the finger.
 function hold(tracking){
  if(!tracking){target.x=state.x;target.z=state.z}
  for(const key of ['dist','tilt','yaw','panX','panY'])target[key]=state[key]
 }
 function shift(dx,dy,snap=false){
  const a=state.yaw*H,r=state.dist/scaleH,wx=dx*r,wz=dy*r/Math.max(.22,Math.cos(state.tilt*H));
  move({x:state.x+wx*Math.cos(a)+wz*Math.sin(a),z:state.z+wz*Math.cos(a)-wx*Math.sin(a)},snap)
 }
 function zoom(factor,x,y){
  if(x==null)return move({dist:target.dist*factor});
  const p=groundAt(x,y);let d=clamp(target.dist*factor,78,maxDist);
  if(city.bounds||Math.abs(p.x)<8300&&Math.abs(p.z)<8300)move({x:p.x+(state.x-p.x)*d/state.dist,z:p.z+(state.z-p.z)*d/state.dist,dist:d});
  else move({dist:d})
 }
 function streetLayer(context,fleet,colors,enabled,itinerary){
   if(renderer||state.dist>=1050)return;
   drawFleet.render(state,fleet,colors,enabled,itinerary,skyLevel);
   software(context,scene,project,camera,skyLevel)
 }
 function dispose(){
  window.removeEventListener('maplighting',illuminate);
  scene.traverse(o=>{o.geometry?.dispose();for(const m of [o.material].flat())if(m){m.map?.dispose();m.dispose?.()}});
  renderer?.dispose()
 }
 return {dispose,light,streetLayer,network(n){drawFleet?.network(n)},resize,update,project,groundAt,state,target,hold,move,shift,zoom,render,animate,three:!!renderer,get ppm(){return scaleH/state.dist}}
}
