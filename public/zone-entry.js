import {openBoard} from './map-position.js';

const standalone=document.body.classList.contains('zoneOnly');
function city(){
 const q=new URLSearchParams(location.search);
 if(standalone)return q.get('zona');
 return document.body.dataset.transitCity||q.get('ciudad')||q.get('desde')||(location.pathname.includes('viaje')?null:'vg')
}
for(const button of document.querySelectorAll('[data-schedule]')){
 button.addEventListener('click',()=>openBoard({zone:city()}))
}
const q=new URLSearchParams(location.search);
if(standalone||q.has('horarios'))openBoard({zone:q.get('horarios')||city()});
