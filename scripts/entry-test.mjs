import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import './entry.mjs';
import {handle} from '../public/travel-worker.js';
import {mainKeys} from '../public/transit-groups.js';
import {centres} from '../public/territory.js';
import {localGeometry,model27} from '../public/geometry27.js';
import {terrainRenderer} from '../public/terrain-renderer.js';

for(const c of ['bi','ss']){
 test('Arranque ligero, filtros y viajes completos · '+c,async t=>{
  const load=path=>readFileSync('public'+path);
  const path='/data/entry-'+c+'.json',entry=JSON.parse(load(path));
  const size=[...centres[c].local,'pesa'].reduce((n,op)=>n+gzipSync(load('/data/area-'+op+'.json')).length,0);
  assert.ok(gzipSync(load(path)).length<size*.24);
  let result,seq=0;
  const paths=[];
  t.after(()=>{delete globalThis.self});
  globalThis.self={postMessage(data){result=data}};
  t.mock.method(globalThis,'fetch',async file=>{paths.push(file);return new Response(load(file))});
  const day=Object.values(entry.areas)[0].dates[2];
  async function view(keys,preset,extra){
   result=undefined;paths.length=0;
   await handle({kind:'town',c,id:++seq,day,simulation:43200,keys,preset,extra});
   assert.equal(result.kind,'fleet');
   assert.ok(result.status.every(s=>!s.missing));
   return result
  }
  const main=mainKeys(c),first=await view(main);
  assert.deepEqual(paths,[path]);
  assert.deepEqual(new Set(first.net.patterns.map(p=>p.k)),new Set(main));
  assert.ok(first.vehicles.length>0&&first.vehicles.every(v=>main.includes(v.k)&&!v.gps));
  assert.ok(first.stops.length>0&&first.stops.every(s=>s.lines.every(k=>main.includes(k))));
  const allKeys=Object.keys(entry.directory);
  assert.deepEqual(Object.keys(first.net.lines),allKeys);
  const op=c==='bi'?'bilbobus':'dbus';
  const extra=allKeys.find(k=>entry.directory[k].operator===op&&!main.includes(k));
  assert.equal(first.net.lines[extra].paths.length,0);
  const withOne=await view(main,null,extra);
  assert.deepEqual(paths,['/data/area-'+op+'.json']);
  assert.ok(withOne.net.lines[extra].paths.length);
  const none=await view([]);
  assert.equal(none.vehicles.length+none.stops.length+none.net.paths.length,0);
  assert.equal(none.status.length,0);
  const rail=await view([],'train');
  assert.ok(rail.net.patterns.length&&rail.net.patterns.every(p=>p.k.startsWith('C')));
  const all=await view(main,'todas');
  assert.ok(allKeys.every(k=>all.net.lines[k].paths.length), 'all advertised lines can be activated');
  assert.deepEqual(first.vehicles.map(v=>v.uid).sort(),all.vehicles.filter(v=>main.includes(v.k)).map(v=>v.uid).sort());
  const back=await view(null,'principales');
  assert.equal(back.stops.length,first.stops.length);assert.equal(paths.length,0)
 });
}
test('El suelo del mapa de detalle usa la misma proyección y libera el trabajador',t=>{
 const source=readFileSync('public/data/model-bi.bin'),buffer=source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength);
 const city=model27(buffer),sample=city.r[0].slice(),origin={x:-3000,z:1000};
 localGeometry(city,origin);
 assert.equal(city.r[0][1],sample[1]-origin.x);
 assert.equal(city.r[0][2],sample[2]-origin.z);
 let worker,drawn=false,closed=false,released=false,finished=false;
 globalThis.Worker=class{
  constructor(){worker=this}
  postMessage(data){this.job=data}
  terminate(){released=true}
 };
 globalThis.OffscreenCanvas=class{};
 t.after(()=>{delete globalThis.Worker;delete globalThis.OffscreenCanvas});
 const renderer=terrainRenderer({...city,buffer,origin});
 assert.equal(worker.job.buffer,buffer);
 renderer.paint({getContext:()=>({drawImage(){drawn=true}})},512,3,4,1100,()=>{finished=true});
 assert.equal(finished,false);
 worker.onmessage({data:{id:worker.job.id,bitmap:{close(){closed=true}}}});
 renderer.dispose();assert.ok(drawn&&closed&&released&&finished)
});

import {nearby} from '../public/ground.js';
test('Un detalle conserva el orden y las calles que cruzan el encuadre',()=>{
 const rows=[[1,-2000,0,2000,0],[2,50,5,55,5],[2,3200,10,3210,10],[3,80,10,30,4],[1,6000,5500,7000,5500],[1,8000,-900,8800,-1100]];
 assert.deepEqual(nearby(rows,0,0,100),[rows[0],rows[1],rows[3]]);
 assert.deepEqual(nearby(rows,6000,5500,100),[rows[4]]);
 assert.deepEqual(nearby(rows,-4000,-5000,350),[])
});
