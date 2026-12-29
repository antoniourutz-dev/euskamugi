import {local} from './realtime.js';
import {icon} from './icons.js';
import {hh} from './enlace.js';
const $=id=>document.getElementById(id);
export function cityClock(onReset,onFrame){
 let active=false,sim=false,playing=false,seconds=43200,stamp=0,previous=0;
 const rate=()=>playing?Number($('speed').value):0;
 const advance=()=>{
  const now=performance.now();
  if(sim&&playing&&!document.hidden)seconds+=(now-stamp)*.001*rate();
  stamp=now
 };
 function render(){
  const t=sim?Math.floor(seconds):Math.floor(local().time);
  $('hour').innerHTML=hh(t)+'<small>:'+String(t%60).padStart(2,'0')+'</small>';
  $('calendar').textContent=sim?'Horario teórico':new Date().toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Madrid'});
  if(!sim)return;
  $('chosen').textContent=hh(t);
  if(document.activeElement!==$('picker'))$('picker').value=hh(t);
  if(document.activeElement!==$('scrub'))$('scrub').value=String(Math.floor(t/60))
 }
 function toggle(run){
  advance();playing=run;
  $('play').setAttribute('aria-label',run?'Pausar':'Reanudar');
  $('play').innerHTML=icon(run?'pause':'play',19)
 }
 function mode(next){
  sim=next;document.body.classList.toggle('sim',sim);
  $('simulation').setAttribute('aria-pressed',String(sim));
  $('live').setAttribute('aria-pressed',String(!sim));
  $('playback').hidden=!sim;
  $('legend').firstElementChild.hidden=sim;
  $('legend').children[1].lastChild.textContent=sim?'Simulada':'Estimada';
  toggle(next);render()
 }
 function seek(t){
  seconds=Math.min(86399,Math.max(0,Math.floor(t)));
  previous=stamp=performance.now();render();onReset()
 }
 $('live').onclick=()=>{if(sim){mode(false);onReset()}};
 $('simulation').onclick=()=>{if(!sim){mode(true);seek(43200)}};
 $('play').onclick=()=>{toggle(!playing);onFrame()};
 $('speed').onchange=()=>{stamp=performance.now();onFrame()};
 $('picker').onchange=()=>{if(Number.isFinite($('picker').valueAsNumber))seek($('picker').valueAsNumber/1000)};
 $('scrub').oninput=()=>{$('chosen').textContent=hh(+$('scrub').value*60)};
 $('scrub').onchange=()=>seek(+$('scrub').value*60);
 document.addEventListener('visibilitychange',()=>{stamp=performance.now()});
 setInterval(()=>{
  if(!active||document.hidden)return;
  advance();
  if(sim&&seconds>=86400){seek(seconds%86400);return}
  render();
  if(sim&&playing&&stamp-previous>=850){previous=stamp;onFrame()}
 },300);
 return {
  open(on){active=on;mode(false)},
  get simulated(){return sim},
  get options(){return sim?{simulation:seconds,rate:rate()}:{}}
 }
}
