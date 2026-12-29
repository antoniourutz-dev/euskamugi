// Load the optional 3D Tiles renderer only after an explicit request.
const initial=new URLSearchParams(location.search).get('real');
const preload=initial==='barrio'||initial==='calle';
if(preload){
 for(const path of ['./real-view.js',...(navigator.gpu?['./lib/three.webgpu.min.js']:[])]){
  const link=document.createElement('link');
  link.rel='modulepreload';link.href=new URL(path,import.meta.url);document.head.append(link)
 }
}
export function bindReality(city,transport){
 let showing=false;
 const buttons=[...document.querySelectorAll('[data-real]')];
 async function launch(level){
  if(showing||document.querySelector('dialog[open]'))return;
  const c=city();
  if(!['vg','bi','ss'].includes(c))return;
  showing=true;
  const dialog=document.createElement('dialog');
  dialog.className='reality30';
  dialog.setAttribute('aria-label','Vista real de la ciudad');
  dialog.innerHTML='<button class="back30" data-close>Volver al mapa</button><div class="loading30">Preparando vista real…</div>';
  document.body.append(dialog);
  const control=new AbortController();
  dialog.addEventListener('close',()=>{
   control.abort();dialog.remove();showing=false;
   const u=new URL(location.href);
   if(u.searchParams.has('real')){u.searchParams.delete('real');history.replaceState(history.state,'',u)}
   document.documentElement.classList.remove('realityOpen');
   window.dispatchEvent(new Event('mapresume'))
  },{once:true});
  dialog.addEventListener('click',e=>{if(e.target.closest('[data-close]'))dialog.close()});
  dialog.showModal();
  document.documentElement.classList.add('realityOpen');
  try{
   const {reality}=await import('./real-view.js');
   if(!control.signal.aborted)await reality(dialog,c,level,transport,control.signal)
  }catch(e){
   if(control.signal.aborted)return;
   console.warn('Vista real',e.message);
   control.abort();
   dialog.innerHTML='<button class="back30" data-close>Volver al mapa</button><div class="loading30">No se ha podido abrir la vista real. Comprueba la conexión y la aceleración gráfica.<button data-again>Reintentar</button></div>';
   dialog.querySelector('[data-again]').onclick=()=>{
    dialog.addEventListener('close',()=>launch(level),{once:true});
    dialog.close()
   }
  }
 }
 for(const b of buttons)b.onclick=()=>launch('mesh');
 if(preload)launch(initial==='calle'?'splat':'mesh')
}
