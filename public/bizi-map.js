const q=new URLSearchParams(location.search);
const city=()=>document.body.dataset.transitCity||q.get('ciudad')||'vg';
for(const a of document.querySelectorAll('.homeBizi')){
 const update=()=>{const id=q.get('lineas')||q.get('capa')||'all';a.href='/?ciudad='+encodeURIComponent(city())+'&modo='+encodeURIComponent(id)};
 update();a.addEventListener('click',update)
}
