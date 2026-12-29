import * as T from './lib/three.module.min.js';
import {sites} from './real-places.js';
import {chooseTiles,loadTile} from './real-data.js';
import {mapGestures} from './map-gestures.js';
import {clamp,project} from './network.js';
import {icon} from './icons.js';
const pins={
 parking:['P','#89c7ff'],bike:['Bicis','#61efc5'],taxi:['Taxi','#ffda7c'],camera:['Cámara','#b9acff'],
 rail:['Tren','#f3b4ff'],air:['Aeropuerto','#93ceff'],incident:['Incidencia','#ffab87'],secure:['VGbiziz','#8addff']
};
const deg=Math.PI/180;
const sizeMB=n=>(n/1e6).toFixed(1).replace('.',',')+' MB';
const button=(id,label,content)=>'<button data-cmd="'+id+'" aria-label="'+label+'" title="'+label+'">'+content+'</button>';

async function makeRenderer(holder,signal){
 let renderer;
 if(navigator.gpu){
  try{
   const {WebGPURenderer}=await import('./lib/three.webgpu.min.js');
   signal.throwIfAborted();
   renderer=new WebGPURenderer({antialias:false,powerPreference:'high-performance'});
   await renderer.init();
   if(!renderer.backend.isWebGPUBackend){renderer.dispose();renderer=null}
  }catch{renderer=null}
 }
 if(signal.aborted){renderer?.dispose();signal.throwIfAborted()}
 renderer??=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
 renderer.domElement.className='capture30';
 holder.prepend(renderer.domElement);
 return renderer
}
export async function reality(dialog,c,initial,getTransport,signal){
 const site=sites[c],base={vg:-5.5,bi:5.3,ss:1.6}[c];
 const [originX,originZ]=project(site.lon,site.lat);
 const data=fetch('/data/real-'+c+'.json',{signal}).then(r=>r.ok?r.json():null).catch(()=>null);
 dialog.innerHTML=`<div class="space30" tabindex="0" role="application" aria-label="Entorno 3D de ${site.label}. Arrastra para desplazarte, usa la rueda para acercarte y las flechas para girar.">
 <canvas class="gauss30" hidden></canvas><div class="tags30"></div></div>
 <header class="top30"><button class="back30" data-close aria-label="Volver al mapa">${icon('x',19)}<span>Volver al mapa</span></button>
 <div class="place30"><small>${site.city} · geoEuskadi 2026</small><strong>${site.label}</strong></div></header>
 <nav class="tabs30" aria-label="Detalle de la ciudad">
 <button data-close>Plano general</button><button data-cmd="mesh">Barrio</button><button data-cmd="splat">Calle</button></nav>
 <div class="load30" role="status">Abriendo la cartografía…</div>
 <div class="buttons30">${button('reset','Recentrar',icon('focus',20))}${button('near','Acercar',icon('plus',20))}${button('far','Alejar',icon('minus',20))}${button('left','Girar a la izquierda','↶')}${button('right','Girar a la derecha','↷')}${button('tilt','Cambiar inclinación',icon('blocks',20))}</div>
 <section class="gauges30">
  <div class="mode30"><strong></strong><span></span></div>
  <div class="actions30"><button data-cmd="transit" aria-pressed="true">${icon('bus',17)} <span>Transporte</span></button><button data-cmd="meter">Medir fluidez</button></div>
 </section>
 <div class="credit30"><a href="https://www.geo.euskadi.eus/escenas-3d/webgeo00-content/es/" target="_blank" rel="noopener">Eusko Jaurlaritza / Gobierno Vasco. geoEuskadi</a> · <a href="https://creativecommons.org/licenses/by/4.0/deed.es" rel="noopener" target="_blank">CC BY 4.0</a></div>`;
 const $=q=>dialog.querySelector(q),cmd=k=>$('[data-cmd="'+k+'"]');
 cmd('meter').disabled=true;
 const space=$('.space30'),tagBox=$('.tags30'),plane=$('.gauss30'),load=$('.load30'),label=$('.mode30 strong'),stats=$('.mode30 span');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.35,2400);
 scene.background=new T.Color('#b4caca');
 const renderer=await makeRenderer(space,signal);
 const gpu=renderer.backend?.isWebGPUBackend?'WebGPU':'WebGL 2';
 const mobile=matchMedia('(pointer:coarse),(max-width:760px)').matches;
 const budget=mobile?75000:135000,maxMesh=mobile?11:17,maxSplat=mobile?14:23;
 let density=Math.min(mobile?1.18:1.4,devicePixelRatio||1),width,height;
 const cache=new Map(),fetches=new Map(),bad=new Set();
 let layer='mesh',cloud,openingCloud,manifest,visible=[],requestList=[],cloudKey="",transferred=0,
  dirty=0,debounce=0,assembly=0,measure=null,score='',lastPaint=0,snapshot,reporting=true;
 const state={x:0,z:0,dist:180,tilt:37,yaw:site.yaw};
 const pitch=()=>state.tilt*deg;
 function update(){
  const {x,z,dist,tilt,yaw}=state,ang=yaw*deg,l=dist*Math.sin(tilt*deg);
  camera.position.set(x+l*Math.sin(ang),base+dist*Math.cos(pitch()),z+l*Math.cos(ang));
  camera.lookAt(x,base,z);camera.updateMatrixWorld(true)
 }
 function groundAt(x,y){
  const dir=new T.Vector3(x*2/width-1,1-y*2/height,.5).unproject(camera).sub(camera.position);
  if(dir.y>=0)return null;
  return camera.position.clone().addScaledVector(dir,(base-camera.position.y)/dir.y)
 }
 function move(delta){
  Object.assign(state,delta);
  state.tilt=clamp(state.tilt,8,66);
  state.dist=clamp(state.dist,18,430);
  const reach=state.dist<=80?77:155;
  state.x=clamp(state.x,-reach,reach);state.z=clamp(state.z,-reach,reach);
  update()
 }
 const cam={move,groundAt,shift(){},state,target:state};
 function draw(){
  if(!dirty&&!signal.aborted)dirty=requestAnimationFrame(paint)
 }
 function resize(){
  width=space.clientWidth;height=space.clientHeight;
  if(!width||!height)return;
  camera.aspect=width/height;camera.updateProjectionMatrix();update();
  renderer.setSize(Math.round(width*density),Math.round(height*density),false);
  cloud?.resize(Math.round(width*density),Math.round(height*density));draw()
 }
 function paint(t){
  dirty=0;
  if(signal.aborted||document.hidden)return;
  if(measure){
   const elapsed=t-measure.start;
   if(lastPaint&&elapsed>350)measure.frames++;
   move({yaw:measure.startYaw+Math.min(6000,elapsed)*.011});
   if(elapsed>=6000){
    const initialBearing=measure.startYaw,freq=measure.frames*1000/(elapsed-350);
    score=freq.toFixed(1).replace('.',',')+' FPS';
    cmd('meter').textContent=score;
    cmd('meter').title='Repetir prueba de fluidez durante 6 segundos';
    cmd('meter').dataset.passed=String(freq>=30);
    measure=null;refreshStats();
    move({yaw:initialBearing});
    if(freq<30&&density>.76){density=Math.max(.74,density*.8);resize()}
   }else{cmd('meter').textContent='Midiendo · '+Math.ceil((6000-elapsed)/1000)+' s';draw()}
  }
  renderer.render(scene,camera);
  if(!plane.hidden&&cloud)cloud.draw(camera);
  if(snapshot)markers();
  lastPaint=t
 }
 function report(t,retry=false){
  load.hidden=!t;load.textContent=t;
  if(retry){
   const b=document.createElement('button');b.textContent='Reintentar';b.dataset.cmd='retry';load.append(b)
  }
 }
 function refreshStats(){
  const total=requestList.length,ok=requestList.filter(it=>cache.has(it.id)).length,
   fail=requestList.filter(it=>bad.has(it.id)).length;
  const hasSplats=!!cloud&&requestList.some(it=>it.g&&cache.has(it.id));
  label.textContent=layer==='mesh'?'Barrio · 3D Tiles':hasSplats?'Calle · Gaussian Splatting':'Calle · 3D Tiles';
  stats.textContent=gpu+(hasSplats&&gpu==='WebGPU'?' + WebGL 2':'')+' · '+sizeMB(transferred);
  for(const name of ['mesh','splat'])cmd(name).setAttribute('aria-pressed',String(name===layer));
  cmd('meter').disabled=ok===0||ok+fail<total;
  if(!total)return;
  space.classList.toggle('building',ok<Math.min(3,total)&&!visible.length&&fail<total);
  if(ok+fail<total)report('Cargando detalle · '+ok+' de '+total);
  else if(fail&&!ok)report('No se pudo cargar la zona de geoEuskadi.',true);
  else if(layer==='splat'&&!hasSplats)report('Captura de calle no disponible. Se mantiene la malla.',true);
  else if(fail)report('Cobertura parcial de geoEuskadi.',true);
  else report('')
 }
 function assemble(){
  assembly=0;
  if(signal.aborted)return;
  const pending=requestList.filter(it=>!it.g),ready=pending.map(it=>cache.get(it.id)).filter(Boolean);
  if(ready.length&&(!visible.length||ready.length>=Math.min(4,pending.length)||!fetches.size)){
   const current=ready.map(x=>x.mesh);
   for(const mesh of visible)if(!current.includes(mesh))scene.remove(mesh);
   for(const mesh of current)if(!scene.children.includes(mesh))scene.add(mesh);
   visible=current;
   for(const [id,t] of cache)if(t.mesh&&!visible.includes(t.mesh)&&!requestList.some(it=>it.id===id)){
    cache.delete(id);t.dispose()
   }
  }
  if(cloud&&layer==='splat'){
   const readyIds=requestList.filter(it=>it.g&&cache.has(it.id)).map(it=>it.id),nextKey=readyIds.join('|');
   if(nextKey!==cloudKey){
    cloudKey=nextKey;
    if(readyIds.length){cloud.set(readyIds.map(id=>cache.get(id)),budget);plane.hidden=false}
    else{cloud.clear();plane.hidden=true}
   }
  }
  refreshStats();draw()
 }
 function schedule(){
  if(!assembly&&!signal.aborted)assembly=setTimeout(assemble,visible.length?135:10)
 }
 function pump(){
  if(signal.aborted)return;
  for(const item of requestList){
   if(fetches.size>=(mobile?3:5))break;
   const {id,t,g}=item;
   if(bad.has(id)||cache.has(id)||fetches.has(id))continue;
   const controller=new AbortController();
   fetches.set(id,controller);
   loadTile(c,t,g,controller.signal).then(tile=>{
    if(controller.signal.aborted||signal.aborted){tile.dispose();return}
    transferred+=tile.size;cache.set(id,tile)
   }).catch(err=>{
    if(!controller.signal.aborted){bad.add(id);if(bad.size===1)console.warn('geoEuskadi',err.message)}
   }).finally(()=>{
    fetches.delete(id);pump();schedule()
   })
  }
 }
 function requestTiles(){
  if(!manifest||signal.aborted)return;
  const {x,z,dist}=state;
  const level=dist>285?4:dist>100?3:2;
  const make=(g,level,reach,limit)=>chooseTiles(g?manifest.splat:manifest.mesh,level,x,z,reach,limit).map(t=>({t,g,id:(g?'s':'m')+t[5]}));
  const models=make(false,level,dist*1.65,maxMesh);
  const captures=layer==='splat'&&cloud?make(true,dist<58?0:dist<78?1:2,dist*1.4,maxSplat):[];
  requestList=[...models.slice(0,4),...captures.slice(0,6),...models.slice(4),...captures.slice(6)];
  const current=new Set(requestList.map(it=>it.id));
  for(const [id,job] of fetches)if(!current.has(id))job.abort();
  for(const [id,t] of cache)if(!current.has(id)&&(!t.mesh||!visible.includes(t.mesh))){cache.delete(id);t.dispose()}
  if(!current.size){report('Fuera del área de prueba. Pulsa Recentrar.');return}
  refreshStats();schedule();pump()
 }
 async function startCloud(){
  if(cloud||openingCloud)return;
  openingCloud=true;
  try{
   const {splatView}=await import('./real-splat.js');
   if(signal.aborted)return;
   cloud=splatView(plane);resize()
  }catch(e){if(!signal.aborted)console.warn('Detalle de calle',e.message)}
  finally{openingCloud=false;if(layer==='splat')requestTiles()}
 }
 function stopTest(){
  if(!measure)return;
  measure=null;cmd('meter').textContent=score||'Medir fluidez'
 }
 function changeLevel(next,reset=true){
  layer=next;stopTest();score='';cmd('meter').textContent='Medir fluidez';delete cmd('meter').dataset.passed;
  if(reset){
   const close=next==='splat';
   move({x:close?site.x||0:site.x*.72||0,z:close?site.z||0:site.z*.72||0,dist:close?53:188,tilt:close?site.tilt??55:38,yaw:close?site.facing??site.yaw:site.yaw})
  }
  if(next==='splat')startCloud();
  else{plane.hidden=true;cloudKey="";cloud?.clear()}
  requestTiles();draw()
 }
 function navigate(){
  stopTest();draw();
  clearTimeout(debounce);
  debounce=setTimeout(()=>{
   const next=state.dist<=79?'splat':state.dist>=96?'mesh':layer;
   if(next!==layer)changeLevel(next,false);else requestTiles()
  },175)
 }
 function zoom(factor,x=width/2,y=height/2){
  const p=groundAt(x,y);
  move({dist:state.dist*factor});
  const q=groundAt(x,y);
  if(p&&q&&Math.hypot(p.x-state.x,p.z-state.z)<state.dist*2)move({x:state.x+p.x-q.x,z:state.z+p.z-q.z});
  navigate()
 }
 mapGestures(space,cam,{tracking:()=>false,draw:navigate,start:stopTest,tap(){},signal});
 space.addEventListener('wheel',e=>{
  e.preventDefault();const r=space.getBoundingClientRect();
  zoom(Math.exp(clamp(e.deltaY*.0017,-.45,.45)),e.clientX-r.left,e.clientY-r.top)
 },{passive:false,signal});


 // Only the transport overlays are time-dependent. The capture is static.
 function sample(){
  if(!reporting||document.hidden||signal.aborted)return;
  const {vehicles,stops,points=[],sim,time}=getTransport();
  const toEast=Math.cos(site.lat*deg)*111320/81740;
  const around=(list,radius)=>list.filter(v=>Math.abs(v.x-originX)<radius&&Math.abs(v.z-originZ)<radius)
   .map(v=>({p:v,x:(v.x-originX)*toEast,z:v.z-originZ}));
  snapshot={vehicles:around(vehicles,600),stops:around(stops,480),points:around(points,480),sim};
  cmd('transit').querySelector('span').textContent=(sim?'Simulación':'En vivo')+' · '+String(time).slice(0,5);
  markers()
 }
 function markers(){
  const nodes=tagBox.children;let count=0;
  const positions=[],v=new T.Vector3();
  function tag({p,x,z},moving,mobility=false){
   v.set(x,base+(moving?4:2),z).project(camera);
   if(v.z<0||v.z>1||Math.abs(v.x)>.95||Math.abs(v.y)>.94)return;
   const px=(v.x+1)*width/2,py=(1-v.y)*height/2;
   const half=moving?48:77;
   if(py<(width<760?147:88)||py>height-111||px<half||px>width-half-10||positions.some(a=>Math.abs(a[0]-px)<(half+a[2])&&Math.abs(a[1]-py)<36))return;
   positions.push([px,py,half]);
   const node=nodes[count++]||tagBox.appendChild(document.createElement('button'));
   const state=snapshot.sim?'Simulación':p.gps?'Posición publicada':'Posición estimada';
   const pin=pins[p.kind];
   const text=moving?p.k+' · '+(snapshot.sim?'Sim.':p.gps?'Pub.':'Est.'):mobility&&pin?(p.kind==='bike'&&p.value!=null?p.badge+' · '+p.name:pin[0]+' · '+(p.value!=null?p.badge:p.name)):p.name;
   if(node.textContent!==text)node.textContent=text;
   node.disabled=!moving&&!mobility;node.className=node.disabled?'stop30':'vehicle30';
   node.title=moving?state+' · '+p.k+' · '+p.dest+' · Seguir en el mapa':mobility?text+(text.includes(p.name)?'':' · '+p.name)+' · Ver ficha en el mapa':p.name;
   node.setAttribute('aria-label',node.title);
   node.style.setProperty('--ink',pin?.[1]||p.color||'#e4f3fc');
   node.style.transform='translate('+px+'px,'+py+'px) translate(-50%,-100%)';
   node.onclick=moving||mobility?()=>{dialog.close();p.choose()}:null
  }
  for(const p of snapshot.vehicles){if(count>8)break;tag(p,true)}
  for(const p of snapshot.points){if(count>=(mobile?3:6))break;tag(p,false,true)}
  for(const p of snapshot.stops){if(count>=(mobile?3:7))break;tag(p,false)}
  while(nodes.length>count)tagBox.lastElementChild.remove()
 }
 tagBox.addEventListener('pointerdown',e=>e.stopPropagation(),{signal});
 function action(k){
  if(k!=='meter')stopTest();
  switch(k){
   case 'transit':
    reporting=!reporting;cmd(k).setAttribute('aria-pressed',String(reporting));tagBox.hidden=!reporting;
    if(reporting)sample();else{snapshot=null;cmd(k).querySelector('span').textContent='Transporte'}return;
   case 'retry':bad.clear();requestTiles();return;
   case 'mesh':case 'splat':changeLevel(k);return;
   case 'reset':changeLevel(layer);return;
   case 'near':zoom(.71);return;
   case 'far':zoom(1.42);return;
   case 'left':case 'right':move({yaw:state.yaw+(k==='left'?-18:18)});break;
   case 'up':case 'down':move({tilt:state.tilt+(k==='up'?6:-6)});break;
   case 'tilt':move({tilt:state.tilt<15?38:state.tilt<50?60:8});break;
   case 'meter':
    if(measure){stopTest();return}
    measure={start:performance.now(),frames:0,startYaw:state.yaw};
    delete cmd(k).dataset.passed;draw();return
  }
  navigate()
 }
 dialog.addEventListener('click',e=>{const b=e.target.closest('[data-cmd]');if(b)action(b.dataset.cmd)},{signal});
 dialog.addEventListener('keydown',e=>{
  const k={'+':'near','=':'near','-':'far',Home:'reset',ArrowLeft:'left',ArrowRight:'right',ArrowDown:'down',ArrowUp:'up'}[e.key];
  if(k){e.preventDefault();action(k)}
 },{signal});
 document.addEventListener('visibilitychange',()=>{stopTest();if(!document.hidden){sample();draw()}},{signal});
 const observer=new ResizeObserver(resize);observer.observe(space);
 const ticker=setInterval(sample,900);
 signal.addEventListener('abort',()=>{
  clearTimeout(debounce);clearTimeout(assembly);clearInterval(ticker);observer.disconnect();
  cancelAnimationFrame(dirty);for(const j of fetches.values())j.abort();
  for(const t of cache.values())t.dispose();
  cache.clear();scene.clear();cloud?.dispose();renderer.dispose();renderer.forceContextLoss?.()
 },{once:true});
 resize();space.focus({preventScroll:true});sample();cmd('meter').disabled=true;
 manifest=await data;
 if(signal.aborted)return;
 if(!manifest)throw Error('Índice local de geoEuskadi no disponible');
 changeLevel(initial)
}
