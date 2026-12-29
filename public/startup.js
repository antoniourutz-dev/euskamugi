// This script runs independently of the ES module graph. Even a failed
// module download leaves a way back into the requested map or cab.
(()=>{
 const loading=document.getElementById('loading'),retry=document.getElementById('retryLoad');
 retry.href=location.href;
 retry.addEventListener('click',e=>{e.preventDefault();location.reload()});
 const recovery=failed=>{
  if(loading.hidden)return;
  loading.classList.add('retry');
  if(failed)document.getElementById('loadText').textContent='No se ha podido iniciar el visor.'
 };
 window.addEventListener('error',e=>{
  if(e.target instanceof HTMLScriptElement)recovery(true)
 },true);
 setTimeout(()=>recovery(false),8500)
})()
