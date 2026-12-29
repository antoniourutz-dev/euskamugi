import {atHome,homeView,urbanLayout,smallView} from './city-view.js';
import {positionPin} from './map-position.js';
import {neutral,frameOffset,orbit} from './follow-view.js';
import {mapGestures} from './map-gestures.js';
import {tripOverlay} from './trip29.js';
import {placePins} from './pins28.js';
import {prepareCity,landmarks3D} from './architecture.js';
import {cameraSystem} from './city.js';
import {cartography} from './overlay.js';
import {sunlight} from './context.js';
import {local} from './realtime.js';
import {townCentre,highlights} from './territory.js';
import {townPoints,areaBoxes} from './metropolitan.js';
import {regionNet,coreLine,livery} from './network27.js';
import {along,project} from './network.js';

function localModel(city,c,origin){
 const {x:ox,z:oz}=origin;
 if(city.shore)city.a.unshift(...city.shore);
 for(const k of ['b','r','a']){
  let X=0,Z=0;
  for(const p of city[k]){
   if(c!=='vg'&&!city.absolute){
    X+=p[1];Z+=p[2];p[1]=X;p[2]=Z;
    for(let i=3;i<p.length;i++)p[i]+=p[i-2]
   }
   for(let i=1;i<p.length;i+=2){p[i]-=ox;p[i+1]-=oz}
  }
 }
 if(c==='vg')prepareCity(city);else city.models=[];
 if(areaBoxes[c]){
  const [w,s,e,n]=areaBoxes[c],[x0,z0]=project(w,n),[x1,z1]=project(e,s);
  city.bounds=[x0-ox,z0-oz,x1-ox,z1-oz];
  const [a,b,d,f]=c==='bi'?[-3.43,42.96,-2.81,43.48]:[-2.4,42.99,-1.7,43.41];
  const [l,t]=project(a,f),[r,h]=project(d,b);
  city.travelBounds=[Math.min(l,x0)-ox,Math.min(t,z0)-oz,Math.max(r,x1)-ox,Math.max(h,z1)-oz];
  city.models=landmarks3D(c,origin);
  // Only replace the generic building whose centroid matches the custom model.
  const replace=city.models.filter(m=>!['San Mamés','Anoeta'].includes(m.id));
  city.b=city.b.filter(p=>{
   for(const m of replace){
    if(Math.abs(m.x-p[1])>200||Math.abs(m.z-p[2])>200)continue;
    let x=Infinity,z=x,X=-x,Z=X;
    for(let i=1;i<p.length;i+=2){x=Math.min(x,p[i]);z=Math.min(z,p[i+1]);X=Math.max(X,p[i]);Z=Math.max(Z,p[i+1])}
    if(Math.abs((x+X)/2-m.x)<2&&Math.abs((z+Z)/2-m.z)<2)return false
   }
   return true
  })
 }
 city.labels=townPoints(c).map(p=>[p.x,p.z,p.name.split(' · ')[0]])
  .concat(city.labels).map(([x,z,n])=>[x-ox,z-oz,n])
}

export function skyView(c,city,select){
 const origin=c==='vg'?{x:0,z:0}:townCentre(c);
 localModel(city,c,origin);
 const ground=document.getElementById('ground'),canvas=document.getElementById('fleetCanvas'),layer=document.getElementById('trackCanvas');
 const cam=cameraSystem(ground,city,{day:local().day,lines:{},stops:{},patterns:[],paths:[]}),ctrl=new AbortController();
 const mixed={
  mapLines(){},
  hit(x,y){const place=frame.mobility&&pins?.hit(x,y);return place?{place}:null},
  draw(ctx,boxes){
   if(!frame.mobility)return;
   pins??=placePins(cam,canvas,layer,origin,city,()=>{if(!ctrl.signal.aborted)draw()});
   pins.render(frame.mobility,W,H,boxes)
  }
 };
 // Don't leave the previous city's labels visible while the next timetable loads.
 layer.width=canvas.width=1;
 const locationDot=positionPin(ground.parentElement);
 let pins,trip,myPosition,layout,initialView;
 const relative=p=>({x:p.x-origin.x,z:p.z-origin.z});
 const places=highlights.filter(p=>p.c===c).map(p=>{
  const id=p.name.includes('Intermodal')||p.name.includes('autobuses')?'coach':p.name.includes('tren')?'rail':p.name.startsWith('Aeropuerto')?'air':'';
  return {...p,...relative(p),id:id||p.name,hub:!!id,short:({coach:'Est. de autobuses',rail:'Est. de tren',air:'Aeropuerto'})[id]||p.name.split(' · ')[0],ico:({coach:'bus',rail:'rail',air:'plane'})[id]||'pin',point:p}
 });
 const tourButton=document.getElementById('tour29');
 const tourState=()=>{tourButton.textContent=trip?.playing?'Detener vista previa':'Recorrer en 3D';tourButton.setAttribute('aria-pressed',String(!!trip?.playing))};
 let net,reference,chart,colors={},enabled=new Set(),choice,frame={},W,H,dirty=true,raf,last=0,lightMinute;
 let follow,suspended=false,tracked=[],sample=0,visibleKey='',frameTime=0;
 function network(source){
  net=regionNet(source,origin);
  const primary=Object.keys(net.lines).filter(coreLine);
  colors=Object.fromEntries(Object.values(net.lines).map(l=>[l.k,l.color]));
  const bounds=net.paths.map(path=>{
   let x=Infinity,z=x,X=-x,Z=X;
   for(const [a,b] of path){x=Math.min(a,x);z=Math.min(b,z);X=Math.max(a,X);Z=Math.max(b,Z)}
   return [x,z,X,Z]
  });
  const skip=id=>{
   const [x,z,X,Z]=bounds[id],s=cam.state,r=s.dist*(1.15+W/H);
   return X<s.x-r||Z<s.z-r||x>s.x+r||z>s.z+r
  };
  cam.network(net);
  chart=cartography(cam,city,net,mixed,{colors,layer,over:canvas,primary,skip,landmarks:places,
   major:city.labels.slice(0,townPoints(c).length),type:k=>net.lines[k].mode,lineLabel:k=>k,priority:s=>s.lines.some(coreLine)?20:40});
  reference=source;chart.resize();dirty=true
 }
 window.addEventListener('mapresume',()=>draw(true),{signal:ctrl.signal});
 function render(t){
  raf=0;
  if(document.documentElement.classList.contains('realityOpen'))return;
  if(!W||!H)return;
  const dt=Math.min(.18,(t-last)/1000);last=t;
  const age=Math.max(0,Math.min(4.5,(t-sample)*.001));
  for(const v of tracked){
   v.d=v.raw.d+(v.raw.simulated?Math.min(age,1):age)*v.raw.speed;
   const p=along(v.t.path,v.d);
   v.x=p.x;v.z=p.z;v.yaw=p.yaw;
   if(v.raw.uid===follow&&!suspended)cam.move({x:v.x,z:v.z})
  }
  if(frame.journey&&trip?.playing&&trip.step(dt))center();
  const moving=cam.animate(dt,!!follow&&!suspended),change=dirty||moving;
  const close=cam.state.dist<2050;
  if(change||close)cam.render(tracked,colors,change,!!follow&&!suspended,enabled,null);
  if(frame.journey){
   trip.paint(frame.vehicles,W,H)
  }else if(chart&&frame.net){
   if(change)chart.paint(enabled,choice);
   chart.draw(tracked,layout.clips)
  }else{
   canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
   layer.getContext('2d').clearRect(0,0,layer.width,layer.height);
   if(frame.mobility){
    pins??=placePins(cam,canvas,layer,origin,city,()=>{if(!ctrl.signal.aborted)draw()});
    pins.render(frame.mobility,W,H)
   }
  }
  locationDot.paint(cam,myPosition,W,H);
  dirty=false;frameTime=t;
  if(moving||trip?.playing||tracked.length&&age<4.4)raf=requestAnimationFrame(loop)
 }
 function loop(t){
  const hz=trip?.playing||follow||cam.state.dist<950?30:cam.state.dist<2600?15:7;
  if(!dirty&&Math.abs(cam.target.ox-cam.state.ox)<.1&&Math.abs(cam.target.oy-cam.state.oy)<.1&&Math.abs(cam.target.dist-cam.state.dist)<.1&&Math.abs(cam.target.yaw-cam.state.yaw)<.02&&Math.abs(cam.target.x-cam.state.x)+Math.abs(cam.target.z-cam.state.z)<2&&t-frameTime<1000/hz-1){
   raf=requestAnimationFrame(loop);return
  }
  render(t)
 }
 function draw(base=false){dirty||=base;if(!raf)raf=requestAnimationFrame(render)}
 const tracking=()=>!!follow&&!suspended;
 const center=(snap=false)=>{
  if(follow){
   suspended=false;cam.move({...neutral,...layout.offset});draw(true);return
  }
  if(frame.journey){
   trip.choose(null);tourState();
   const {a,b,o}=frame.journey;
   fit([[a.x,a.z],[b.x,b.z],...o.legs.flatMap(l=>l.points)]);return
  }
  suspended=true;
  initialView=homeView(c,W,H,layout.left,layout.sim);
  cam.move({...neutral,...initialView,...layout.offset},snap);draw(true)
 };
 function relayout(){
  if(!W||!H||frame.journey)return;
  layout=urbanLayout(W,H);cam.move(layout.offset);draw(true)
 }
 function resize(){
  W=canvas.clientWidth;H=canvas.clientHeight;if(!W||!H)return;
  layout=urbanLayout(W,H);chart?.resize();cam.resize(W,H);cam.update();
  if(frame.journey){if(!trip?.playing)center()}
  else if(!follow&&atHome(cam.target,initialView))center(true);
  else cam.move(layout.offset);
  draw(true)
 }
 const zoom=f=>{cam.zoom(f);draw()},focus=(p,dist)=>{
  if(trip){trip.stop();tourState()}
  suspended=false;layout=urbanLayout(W,H);cam.move({...neutral,...layout.offset,...relative(p),dist:dist||(p.uid?(smallView(W,H)?149:102):p.times?430:1150),tilt:p.uid?62:46});draw(true)
 };
 function fit(points){
  if(!points.length)return;
  suspended=true;
  let x=Infinity,z=x,X=-x,Z=X;
  for(const [a,b] of points){x=Math.min(a,x);z=Math.min(b,z);X=Math.max(a,X);Z=Math.max(b,Z)}
  const tripView=!!frame.journey;
  const tilt=tripView?(Math.max(X-x,Z-z)>7000?24:39):16;
  const dist=Math.max(tripView?330:850,1.63*(Z-z)*H/Math.max(H-140,H*.52),1.57*(X-x)*H/Math.max(W-95-(smallView(W,H)?0:layout.left),100));
  cam.move({...neutral,x:(x+X)*.5-origin.x,z:(z+Z)*.5-origin.z,dist,tilt,yaw:0,...(tripView?{ox:-12,oy:H<350?15:7}:layout.offset)});draw(true)
 }
 window.addEventListener('maplighting',()=>draw(true),{signal:ctrl.signal});
 resize();center(true);
 const listen=(name,f)=>canvas.addEventListener(name,f,{signal:ctrl.signal,passive:false});
 listen('contextmenu',e=>e.preventDefault());
 listen('wheel',e=>{
  e.preventDefault();
  if(e.shiftKey)cam.move({tilt:cam.target.tilt+e.deltaY*.08});
  else cam.zoom(Math.exp(Math.sign(e.deltaY)*.18),tracking()?undefined:e.offsetX,e.offsetY);
  draw()
 });
 mapGestures(canvas,cam,{
  signal:ctrl.signal,tracking,draw:()=>draw(true),
  start(){if(trip?.playing){trip.stop();tourState()}},
  tap(x,y,touch){
   if(frame.journey){const l=trip.hit(x,y);if(l)showLeg(l);return}
   const h=frame.net?chart?.hit(x,y,touch):mixed.hit(x,y);
   if(h?.place){select(h.place);return}
   if(h?.spot){const place=places.find(t=>t.id===h.spot);if(place)select({...place.point,spot:place.id});return}
   const p=h?.v?.raw||(h?.sid&&frame.stops?.find(s=>s.key===h.sid));
   if(p)select(p)
  }
 });
 listen('keydown',e=>{
  const v={ArrowUp:[0,-80],ArrowDown:[0,80],ArrowLeft:[-80,0],ArrowRight:[80,0]}[e.key];
  if(v){
   e.preventDefault();
   if(tracking())frameOffset(cam,-v[0]*.5,-v[1]*.5,W,H);else cam.shift(...v);
   draw(true)
  }else if(tracking()){
   const key=e.key.toLowerCase();
   if(key==='home')center();
   else if(['q','e','z','x'].includes(key))orbit(cam,key==='q'?-30:key==='e'?30:0,key==='z'?33:key==='x'?-33:0);
   else if(['+','=','-'].includes(key))zoom(key==='-'?1.25:.8);
   else return;
   e.preventDefault();draw(true)
  }
 });
 function showLeg(l){trip.choose(l);tourState();fit(l.points)}
 return {resize,layout:relayout,focus,zoom,center,fit,leg:showLeg,
  locate(p){
   if(!p)return false;
   const {x,z}=relative(p),[w,n,e,s]=city.travelBounds||[-7160,-4840,5700,5900];
   if(x<w||x>e||z<n||z>s){myPosition=null;draw(true);return false}
   myPosition={x,z,accuracy:p.accuracy};draw(true);return true
  },
  tour(){if(!trip)return;if(trip.playing){trip.stop();center()}else trip.start();tourState();draw(true)},
  north(){cam.move({yaw:Math.round(cam.target.yaw/360)*360});draw(true)},
  turn(){cam.move({yaw:cam.target.yaw+30});draw()},
  layers(mobility,weather){
   frame={...frame,mobility,weather};
   const now=local();
   cam.light(sunlight(weather,now.day,frame.simulation??now.time));draw(true)
  },
  paint(data){
   const previous=frame;frame=data;
   const now=local();if(Number.isFinite(data.simulation))now.time=data.simulation;
   const minute=Math.floor(now.time/60);
   if(minute!==lightMinute||data.weather!==previous.weather){lightMinute=minute;cam.light(sunlight(data.weather,now.day,now.time));dirty=true}
   if(data.journey){
    trip??=tripOverlay(cam,canvas,origin);
    trip.set(data.journey);tourState();
    return draw(true)
   }
   if(previous.mobility!==data.mobility)dirty=true;
   if(data.net&&reference!==data.net)network(data.net);
   if(!data.net){tracked=[];follow=null;return draw(true)}
   if(follow!==data.follow){layout=urbanLayout(W,H);cam.move({...neutral,...layout.offset});suspended=false;follow=data.follow}
   choice=data.choice;
   const key=JSON.stringify([data.enabled,choice]);
   if(key!==visibleKey){visibleKey=key;enabled=new Set(data.enabled);dirty=true}
   sample=performance.now();
   tracked=data.vehicles.filter(v=>net.paths[v.pi]).map(v=>{
    const pos=relative(v);
    return {raw:v,...pos,d:v.d,gps:v.gps,t:{op:net.lines[v.k].op,mode:v.mode,k:v.k,label:v.k,path:net.paths[v.pi],dest:v.dest,uid:v.uid,g:v.gps?pos:null,livery:livery[v.op]}}
   });
   draw()
  },
  dispose(){locationDot.remove();layer.width=canvas.width=1;ctrl.abort();cancelAnimationFrame(raf);cam.dispose();ground.style.filter=''}
 }
}
