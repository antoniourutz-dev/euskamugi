import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {cities,mapLink} from '../public/bizi-routes.js';
import {sharedLines,setGroup} from '../public/transit-groups.js';
import {asset} from '../public/bizi-studio.js';
import {swSource} from './pwa-build.mjs';
import {buildEntry} from './entry.mjs';
const read=p=>fs.readFileSync('public/'+p,'utf8');
test('El selector abre 21 combinaciones con un transporte de la ciudad y conserva los filtros',()=>{
 const net=JSON.parse(read('data/network.json'));
 let count=0;
 for(const [city,[,,items]] of Object.entries(cities)){
  const lines=city==='vg'?Object.keys(net.lines).map(k=>({k,operator:'vg',mode:'bus'})):buildEntry(city).directory;
  assert.equal(new Set(items).size,7);
  for(const key of items){
   const u=new URL(mapLink(city,key),'https://local.invalid/');
   assert.equal(u.pathname,city==='vg'?'/mapa.html':'/viaje.html');
   assert.equal(u.searchParams.get('ciudad'),city);
   if(['taxi','rail','bike'].includes(key))assert.equal(u.searchParams.get('capa'),key);
   else if(city!=='vg')assert.ok(sharedLines(city,u.searchParams,lines)?.length);
   else if(key!=='all'){
    const match=setGroup(lines,()=>false,key,true).sort();
    if(key==='urban')assert.ok(match.length>=10);
    else assert.deepEqual(match,key==='bei'?['A','B']:['TG1','TG2'])
   }
   count++
  }
 }
 assert.equal(count,21)
});
test('Las tres escenas y los iconos se dibujan sin WebGL y sin solicitar recursos externos',()=>{
 const distinct=new Set();
 for(const [city,[,,items]] of Object.entries(cities)){
  const img=asset('town',city,12);
  distinct.add(img.data.reduce((a,b)=>a+b,0));
  for(const id of items)assert.ok(asset('icon-'+id,city).data.some(x=>x>0))
 }
 assert.equal(distinct.size,3)
});
test('La PWA conserva los dos puntos de entrada y todos los recursos de la nueva portada',()=>{
 const sw=swSource();
 for(const file of ['index.html','mapa.html','lib/nunito-700Bold.woff',...fs.readdirSync('public').filter(n=>n.startsWith('bizi'))])assert.ok(sw.includes('"/'+file+'"'),file);
 assert.match(read('index.html'),/location.replace\('\/mapa.html'/)
});
