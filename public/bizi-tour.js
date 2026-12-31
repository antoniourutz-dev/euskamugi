import {along} from './network.js';
import {tangent} from './realtime.js';
import {coachStyle} from './bizi-fleet.js';
import {cities,modes} from './bizi-routes.js';
import {inside,localRows} from './bizi-life.js';
import {icon} from './icons.js';

const rad=180/Math.PI;
const angle=x=>((x%360)+540)%360-180;
const metroOffset=({mode,k})=>mode==='rail'?21:mode==='tram'||/^TG/.test(k)?13:['A','B'].includes(k)?7.4:5.7;
export function viewAngle(t,w,h){
 const upright=w/h<.82;
 if(t.k==='Tren')return upright?-30:-54;
 const side=t.platformSide===1&&!t.section?-1:1;
 return side*(upright?(t.section?32:34):t.section?58:54)
}
export function chase(v){
 const back=metroOffset(v.t);
 const a=along(v.t.path,v.d-back),b=along(v.t.path,v.d);
 const yaw=tangent(v.t.path,v.d-back,Math.max(7,back*.82));
 return {x:v.x+a.x-b.x,z:v.z+a.z-b.z,yaw:yaw*rad}
}
export function cameraDistance(t,w,h){
 const kind=coachStyle(t);
 const full=kind.tram?41:kind.rail?60:kind.bei?35:29;
 return Math.max(full,full*Math.min(2.65,h/w*1.04))
}
function vgRail(city){
 // The Vitoria urban feed only lists the station. Pick the mapped railway
 // alongside its platforms, never invent a commuter departure or a live fix.
 let best=Infinity,ride;
 for(const a of city.r){
  if(a[0]!==-2)continue;
  const path=[];
  let d=0;
  for(let i=1;i<a.length;i+=2){
   if(i>1)d+=Math.hypot(a[i]-a[i-2],a[i+1]-a[i-1]);
   path.push([a[i],a[i+1],d])
  }
  for(let u=95;u<d-114;u+=6){
   const p=along(path,u),r=Math.hypot(p.x-198,p.z-973);
   if(r<best){
    best=r;ride={d:u,stop:'Vitoria-Gasteiz · Dato',t:{uid:'guide',path,mode:'rail',op:0,operator:'renfe_bi',k:'Tren',label:'Tren',dest:'Vitoria-Gasteiz'}}
   }
  }
 }
 return ride
}
export function tourStops(city,code,net,enabled,mode,facilities=[]){
 if(mode==='rail'&&code==='vg')return [vgRail(city)].filter(Boolean);
 if(mode==='taxi'||mode==='bike'){
  return facilities.filter(p=>p.kind===mode).sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))
   .map(p=>({point:p,stop:p.name||modes[mode][0],t:{k:modes[mode][0]}}))
 }
 const sample=new Map(),centre=code==='ss'?770:0;
 for(const pattern of net.patterns){
  const k=pattern.k,line=net.lines[k],path=net.paths[pattern.pi];
  if(!enabled.has(k)||!path||path.length<2)continue;
  const operator=line.operator||'vg',style=coachStyle({...line,k,operator});
  if(mode&&mode!=='principales'&&mode!=='all'&&mode!==style.key)continue;
  const end=path.at(-1)[2],last=net.stops[pattern.points.at(-1)[0]];
  for(const [sid,d] of pattern.points){
   if(d<80||d>end-55)continue;
   const name=net.stops[sid]?.name;
   if(!name)continue;
   const p=along(path,d),score=Math.hypot(p.x,p.z-centre);
   const id=k+':'+name;
   if(sample.has(id)&&sample.get(id).score<=score)continue;
   const s=net.stops[sid],yaw=tangent(path,d,7);
   const platformSide=(s.x-p.x)*Math.cos(yaw)-(s.z-p.z)*Math.sin(yaw)<-.6?-1:1;
   const t={uid:'guide',path,platformSide,guideStop:d,section:style.metro||style.key==='topo',mode:line.mode||(line.op?'bus':'tram'),op:line.op,operator,k,label:k,dest:last?.name||name};
   sample.set(id,{t,d,score,stop:name,sid,group:style.key})
  }
 }
 const shortlist=[...sample.values()].sort((a,b)=>a.score-b.score);
 // Rank by proximity to the centre, space for a camera and a visible street.
 const rows=localRows(city.b,0,centre,1700);
 for(const a of shortlist.slice(0,55)){
  const mid=chase({...along(a.t.path,a.d),...a});
  let nearest=Infinity;
  for(const {a:b,w,n,e,s} of rows){
   const d=Math.hypot(Math.max(0,w-mid.x,mid.x-e),Math.max(0,n-mid.z,mid.z-s));
   if(d>93)continue;
   if(!d&&inside(mid,b))a.score+=2300;
   nearest=Math.min(nearest,d)
  }
  if(nearest>68)a.score+=410;
  if(a.group==='tram'||code==='ss'&&a.group==='topo')a.score-=360;
 }
 const list=shortlist.sort((a,b)=>a.score-b.score);
 const first=[],more=[],seen=new Set(),places=new Set();
 for(const a of list){
  const key=a.group+a.stop;
  if(places.has(key))continue;
  places.add(key);
  if(seen.has(a.group))more.push(a);
  else{first.push(a);seen.add(a.group)}
 }
 return first.concat(more)
}
// The miniature ride uses the normal map camera, city and fleet meshes.
// It has a separate clock and never enters the list of actual arrivals.
export function streetTour({code,city,cam,layer,over,draw}){
 const params=new URLSearchParams(location.search);
 const launch=document.createElement('button');
 launch.type='button';launch.className='rideOpen';
 launch.innerHTML=icon('rail',20)+'<span>Maqueta 3D</span>';
 launch.title='Explorar la ciudad a pie de calle';
 const ui=document.createElement('section');
 ui.className='rideHud';ui.hidden=true;ui.setAttribute('aria-label','Maqueta de la ciudad');
 ui.innerHTML='<header><a href="/"><b>Euska<span>Mugi</span></b></a><span></span></header>'+
 '<button data-do="exit">Ver red '+icon('right',18)+'</button>'+
 '<div class="rideTools"><button data-do="close" aria-label="Acercar">'+icon('plus',18)+'</button><button data-do="far" aria-label="Alejar">'+icon('minus',18)+'</button><button data-do="spin" aria-label="Girar cámara"><span aria-hidden="true">↻</span></button></div>'+
 '<div class="rideBar"><div class="rideSign"><b></b><div><strong></strong><small></small></div></div>'+
 '<button data-do="pause"></button><button data-do="next" title="Otra parada" aria-label="Otra parada">'+icon('right',21)+'</button></div>'+
 '<span class="rideNote">© OpenStreetMap · Edificios y peatones ilustrativos</span>';
 const parent=document.querySelector(code==='vg'?'#viewer':'#cityHud');
 parent.append(launch);document.body.append(ui);
 const el=s=>ui.querySelector(s),button=k=>el('[data-do="'+k+'"]');
 el('header>span').textContent=cities[code][0];el('header a').href='/?ciudad='+code+'&modo='+(params.get('lineas')||params.get('capa')||'all');
 let changed=false,aspect=0,route,options=[],cursor=0,net,filter,mode,old,clock=0,spin=0,heading,first=true,entered=false,lastKey='',playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 let start=params.get('maqueta')==='1'&&params.get('ciudad')===code;
 const signal=new AbortController();
 function play(){
  button('pause').innerHTML=icon(playing?'pause':'play',19);button('pause').setAttribute('aria-label',playing?'Pausar maqueta':'Reproducir maqueta')
 }
 function end(){
  if(!route)return;
  route=null;ui.hidden=true;document.body.classList.remove('ridingBizi');
  cam.move(old,true);cam.setClock(undefined);
  const u=new URL(location.href);
  if(u.searchParams.has('maqueta')){
   u.searchParams.delete('maqueta');history.replaceState(null,'',u.pathname+u.search+u.hash)
  }
  over.getContext('2d').clearRect(0,0,over.width,over.height);
  draw(true);launch.focus({preventScroll:true})
 }
 function pick(index){
  if(!options.length)return;
  if(!route){
   old={...cam.target};ui.hidden=false;document.body.classList.add('ridingBizi');
   button('exit').focus({preventScroll:true});
  }
  first=true;clock=0;spin=0;heading=undefined;
  cursor=index%options.length;route=options[cursor];
  const {t,point,stop}=route,model=point?null:coachStyle(t);
  el('.rideSign>b').textContent=t.k;
  el('.rideSign>div>strong').textContent=stop;
  el('.rideSign small').textContent=point?'Maqueta · Punto de servicio':(modes[model.key]?.[0]||'Tren')+(t.section?' · Sección simulada':' · Recorrido simulado');
  button('next').disabled=options.length<2;play();
  layer.getContext('2d').clearRect(0,0,layer.width,layer.height);
  draw(true)
 }
 function open(auto){
  const preferred=auto||((mode==='taxi'||mode==='bike')&&city.facilities.length)||mode==='rail'?mode:null;
  options=tourStops(city,code,net,filter,preferred,city.facilities);
  if(!options.length){if(!auto)launch.hidden=true;return}
  start=false;entered=true;pick(0)
 }
 function update(source,enabled,points=[]){
  city.facilities=points;
  net=source;filter=enabled;mode=['taxi','rail','bike'].includes(params.get('capa'))?params.get('capa'):params.get('lineas');
  launch.hidden=!net||!enabled.size&&!points.length;
  if(start&&!entered&&net&&(enabled.size||points.length))open(true)
 }
 launch.onclick=()=>open(false);
 ui.onclick=e=>{
  const action=e.target.closest('button')?.dataset.do;
  if(action==='exit')return end();
  if(action==='next')return pick(cursor+1);
  if(action==='pause'){playing=!playing;play()}
  if(action==='close'||action==='far')cam.zoom(action==='close'?.8:1.25);
  if(action==='spin')cam.move({yaw:cam.target.yaw+45});
  draw(true)
 };
 document.addEventListener('keydown',e=>{
  if(!route||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();end()}
  else if(e.key===' '&&!e.target.closest('button,a')){e.preventDefault();button('pause').click()}
  else if(['Home','/'].includes(e.key))end()
 },{capture:true,signal:signal.signal});
 function render(dt,colors){
  if(!route)return false;
  const {point,t}=route,dist=point?31:cameraDistance(t,over.clientWidth,over.clientHeight);
  const ratio=over.clientWidth/Math.max(1,over.clientHeight);
  if(!ratio)return true;
  if(Math.abs(ratio-aspect)>.18){first=true;heading=undefined;spin=0;aspect=ratio}
  if(!first&&playing)clock+=Math.min(.48,dt);
  const fleet=[];
  let pose;
  if(point)pose={...point,yaw:-36};
  else{
   const end=t.path.at(-1)[2],run=Math.max(0,clock-2.42);
   // Smooth start from the mapped stop, with a short dwell for boarding.
   const d=route.d+(run<3?run*run/6:run-1.5)*3.8;
   if(d>=end-3)return pick(cursor+1),true;
   const v={...along(t.path,d),d,t};fleet.push(v);
   pose=chase(v);pose.yaw+=viewAngle(t,over.clientWidth,over.clientHeight)
  }
  const rotation=heading==null?pose.yaw:heading+angle(pose.yaw-heading)*Math.min(1,dt*1.85);
  if(!first)spin=cam.target.yaw-heading;
  heading=rotation;
  cam.move({x:pose.x,z:pose.z,ox:0,oy:over.clientHeight*(ratio<.82?.01:.061),yaw:rotation+spin,
    ...(first?{dist,tilt:56,panX:0,panY:0}:{dist:Math.min(cam.target.dist,320)})},first);
  const moving=cam.animate(Math.min(.15,dt),true);
  cam.setClock(clock);
  const enabled=new Set([t.k]),change=first||moving||lastKey!==t.k;
  cam.render(fleet,{...colors,[t.k]:colors[t.k]||'#12b89b'},change,true,enabled,null);
  const ctx=over.getContext('2d');
  ctx.clearRect(0,0,over.width,over.height);
  cam.streetLayer(ctx,fleet,colors,enabled,null);
  lastKey=t.k;first=false;changed=moving;
  return true
 }
 return {get active(){return !!route},get running(){return playing||first||changed},render,update,end,dispose(){end();signal.abort();launch.remove();ui.remove()}}
}
