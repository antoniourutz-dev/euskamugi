import {smallView} from './city-view.js';
import {frameOffset} from './follow-view.js';
import {mapGestures} from './map-gestures.js';
import {clamp} from './network.js';
const $=id=>document.getElementById(id);
export function controls(cam,map,{pick,reset,dirty,tracking,recenter,describe,close,search,tell,choose}){
 let pressed=new Set(),game=false;
 const nav=$('map'),tip=$('tip');
 function hideTip(){tip.hidden=true}
 function click(id,cb){$(id).onclick=()=>{hideTip();cb();dirty()}}
 click('closer',()=>cam.zoom(.72));click('far',()=>cam.zoom(1/.72));
 click('rotateLeft',()=>cam.move({yaw:cam.target.yaw-30}));
 click('rotateRight',()=>cam.move({yaw:cam.target.yaw+30}));
 click('north',()=>cam.move({yaw:Math.round(cam.target.yaw/360)*360}));
 click('flat',()=>cam.move({tilt:cam.target.tilt<5?47:0}));
 $('fit').onclick=()=>{if(tracking())return recenter();toggle(false);reset()};
 $('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{tell('La pantalla completa requiere abrir el visor en el navegador.')}
 };
 function toggle(value){
   game=value;
   $('pilot').setAttribute('aria-pressed',String(game));
   $('pilotText').textContent=game?'Salir del vuelo':'Vuelo libre';
   $('pilot').setAttribute('aria-label',$('pilotText').textContent);
   $('touchFly').hidden=!game;
   if(game){close(false);cam.move({dist:Math.min(cam.target.dist,1100),tilt:64});nav.focus({preventScroll:true});if(!smallView()&&matchMedia('(pointer:fine)').matches)tell('W A S D para volar · Q / E para girar · R / F para subir o bajar')}
   else pressed.clear();
   dirty()
 }
 $('pilot').onclick=()=>{if(game){toggle(false);reset()}else toggle(true)};
 nav.oncontextmenu=e=>e.preventDefault();
 nav.addEventListener('wheel',e=>{
   e.preventDefault();hideTip();
   if(e.shiftKey)cam.move({tilt:cam.target.tilt+e.deltaY*.08});
   else cam.zoom(Math.exp(clamp(e.deltaY*(e.deltaMode?.04:.00135),-.6,.6)),tracking()?undefined:e.clientX,e.clientY);
   dirty()
 },{passive:false});
 mapGestures(nav,cam,{
   tracking,draw:dirty,start:hideTip,
   hover(e){
    const x=e.clientX,y=e.clientY,item=map.hit(x,y);nav.style.cursor=item?'pointer':'grab';
    if(!item){hideTip();return}
    tip.textContent=describe(item);tip.hidden=false;
    tip.style.left=clamp(x+14,5,innerWidth-tip.offsetWidth-6)+'px';tip.style.top=Math.max(4,y-tip.offsetHeight-13)+'px'
   },
   tap(x,y,touch){
    if(choose(x,y))return;
    const item=map.hit(x,y,touch,true);
    if(item){if(game)toggle(false);pick(item)}
    else if(!tracking())close(false)
   }
 });
 nav.onpointerleave=hideTip;
 const keys={arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d','+':'f','-':'r','=':'f'};
 document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key==='Escape'){
    if(game){toggle(false);reset()}else close(true);return;
  }
  if(e.target.matches('input,select,textarea'))return;
  if(e.key==='/'){e.preventDefault();search();return}
  if(e.key==='Home'){e.preventDefault();if(tracking())recenter();else reset();return}
  let key=e.key.toLowerCase();key=keys[key]||key;
  if(!['w','a','s','d','q','e','r','f','z','x','shift'].includes(key))return;
  e.preventDefault();pressed.add(key);
 });
 document.addEventListener('keyup',e=>{let k=e.key.toLowerCase();pressed.delete(keys[k]||k)});
 window.addEventListener('blur',()=>pressed.clear());
 for(let button of document.querySelectorAll('[data-key]')){
  button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);pressed.add(button.dataset.key)};
  button.onpointerup=button.onpointercancel=()=>pressed.delete(button.dataset.key);
 }
 return dt=>{
  if(!pressed.size||document.querySelector('dialog[open]'))return;
  const has=k=>Number(pressed.has(k)),dx=has('d')-has('a'),dy=has('s')-has('w'),yaw=has('e')-has('q'),zoom=has('r')-has('f'),tilt=has('z')-has('x');
  if(dx||dy||yaw||zoom||tilt){
    hideTip();
    const speed=(has('shift')?480:202)*dt;
    if(tracking())frameOffset(cam,-dx*speed,-dy*speed,innerWidth,innerHeight);
    else cam.shift(dx*speed,dy*speed,true);
    cam.move({yaw:cam.state.yaw+yaw*64*dt,tilt:cam.state.tilt+tilt*45*dt,dist:cam.state.dist*Math.exp(zoom*dt)},true);dirty()
  }
 }
}
