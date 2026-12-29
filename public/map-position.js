import {project,clamp} from './network.js';
import {icon} from './icons.js';

// A position is requested by an explicit tap. It never needs a URL or persistent storage.
export function readPosition(geo){
 return new Promise((resolve,reject)=>{
  const fail=err=>reject(new Error(err?.code===1?
   'Ubicación bloqueada. Permite el acceso a tu ubicación en el navegador y vuelve a intentarlo.':
   err?.code===3?'La ubicación tarda demasiado. Vuelve a intentarlo.':
   'No se ha podido localizar el dispositivo. Comprueba que la ubicación esté activada.'));
  if(!geo?.getCurrentPosition)return reject(new Error('Este navegador no permite consultar la ubicación.'));
  try{
   geo.getCurrentPosition(({coords,timestamp})=>{
    const {latitude:lat,longitude:lng,accuracy}=coords||{};
    if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return fail();
    const [x,z]=project(lng,lat);
    resolve({x,z,lat,lng,accuracy:Number.isFinite(accuracy)&&accuracy>0?accuracy:null,timestamp})
   },fail,{enableHighAccuracy:true,maximumAge:15000,timeout:12000})
  }catch{fail()}
 })
}
export function locateButton(root,show){
 const button=root.querySelector('#findMe');
 const status=document.createElement('div');
 status.className='locationInfo';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 status.hidden=true;root.append(status);
 const caption='Mi ubicación';
 button.title=caption;button.setAttribute('aria-label',caption);
 button.innerHTML=icon('locate',20)+'<span>'+caption+'</span>';
 let timer,serial=0;
 function say(text,problem=false){
  clearTimeout(timer);
  status.classList.toggle('failed',problem);
  status.textContent=text;status.hidden=!text;
  if(text)timer=setTimeout(()=>{status.hidden=true},problem?7200:4200)
 }
 function done(){
  button.disabled=false;button.removeAttribute('aria-busy')
 }
 button.onclick=async()=>{
  if(button.disabled)return;
  const id=++serial;
  button.disabled=true;button.setAttribute('aria-busy','true');
  say('Buscando tu ubicación…');
  try{
   const p=await readPosition(navigator.geolocation);
   if(id!==serial)return;
   const note=await show(p);
   if(id!==serial)return;
   const precision=p.accuracy?' · Precisión de '+(p.accuracy<1000?Math.ceil(p.accuracy)+' m':(p.accuracy/1000).toLocaleString('es-ES',{maximumFractionDigits:1})+' km'):'';
   say(note===false?'':(note||'Tu ubicación')+precision)
  }catch(err){
   if(id===serial)say(err?.message||'No se pudo mostrar la ubicación.',true)
  }finally{if(id===serial)done()}
 };
 return ()=>{serial++;done();say('')}
}
export function positionPin(el){
 const dot=document.createElement('div');
 dot.className='whereAmI';dot.setAttribute('role','img');dot.setAttribute('aria-label','Mi ubicación');dot.hidden=true;
 el.append(dot);
 return {
  paint(cam,point,w,h){
   if(!point){dot.hidden=true;return}
   const p=cam.project(point.x,point.z,1);
   if(!p.s||p.x<0||p.y<0||p.x>w||p.y>h){dot.hidden=true;return}
   dot.hidden=false;
   dot.style.transform='translate3d('+p.x+'px,'+p.y+'px,0)';
   dot.style.setProperty('--diameter',clamp(2*(point.accuracy||0)*p.s,40,Math.min(w,h)*.8)+'px')
  },
  remove(){dot.remove()}
 }
}
export function positionLayer(map,L){
 let marker,radius;
 return p=>{
  const at=[p.lat,p.lng];
  if(!marker){
   radius=L.circle(at,{interactive:false,weight:1,color:'#1763df',opacity:.45,fillOpacity:.11,radius:1}).addTo(map);
   marker=L.marker(at,{icon:L.divIcon({className:'pointHere',html:'<div class="whereAmI"></div>',iconAnchor:[0,0],iconSize:[0,0]}),title:'Mi ubicación',keyboard:false,interactive:false,zIndexOffset:3000}).addTo(map)
  }
  radius.setLatLng(at);radius.setRadius(p.accuracy||0);
  marker.setLatLng(at)
 }
}
export function positionZoom(p){
 return clamp(16-Math.max(0,Math.ceil(Math.log2((p.accuracy||1)/110))),6,16)
}

// Keep the active trip and its camera running behind a short look at the user's position.
export async function locationPreview(p,following=false){
 await import('./lib/leaflet.js');
 const L=window.L;
 const box=document.createElement('dialog');
 box.className='positionPreview';box.setAttribute('aria-label','Mi ubicación');
 box.innerHTML=`<header><strong>Mi ubicación</strong><button type="button">${following?'Volver al vehículo':'Volver al mapa'} ${icon('x',16)}</button></header><div class="myMap"></div><p></p>`;
 const detail=box.querySelector('p');
 detail.textContent=(following?'El seguimiento sigue activo. ':'Tu ubicación en el plano general. ')+(p.accuracy?'Precisión aproximada de '+Math.ceil(p.accuracy)+' m.':'');
 document.body.append(box);box.showModal();
 const map=L.map(box.querySelector('.myMap'),{zoomControl:true,attributionControl:true,minZoom:3,maxZoom:18});
 map.attributionControl.setPrefix(false);
 const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,referrerPolicy:'origin',attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map);
 tiles.once('tileerror',()=>{detail.textContent='Faltan detalles del plano. Tu posición es el punto azul.'});
 map.setView([p.lat,p.lng],positionZoom(p));
 positionLayer(map,L)(p);
 box.querySelector('button').onclick=()=>box.close();
 box.onclose=()=>{map.remove();box.remove()};
 box.addEventListener('keydown',e=>e.stopPropagation());
 return false
}
