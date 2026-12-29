import test from 'node:test';
import assert from 'node:assert/strict';
import {project} from '../public/network.js';
import {readPosition,positionZoom} from '../public/map-position.js';
import {neutral,frameOffset,orbit,leafletFollow} from '../public/follow-view.js';
import {cameraSystem} from '../public/city.js';
import {atHome,homeView,viewOffset,vitoriaUrl} from '../public/city-view.js';
import {twoFingers as pinch,translateView,pairIntent,mapGestures} from '../public/map-gestures.js';
import {swSource} from './pwa-build.mjs';

test('La ubicación es una consulta puntual, reciente y con precisión en metros',async()=>{
 let reads=0;
 const geo={getCurrentPosition(done,fail,options){
  reads++;
  assert.equal(options.enableHighAccuracy,true);
  assert.ok(options.maximumAge<=15000&&options.timeout<=15000);
  done({coords:{longitude:-2.67347,latitude:42.8466,accuracy:13},timestamp:25})
 }};
 const p=await readPosition(geo);
 assert.equal(reads,1);
 assert.deepEqual([p.x,p.z],project(-2.67347,42.8466));
 assert.equal(p.accuracy,13);
 assert.equal(positionZoom(p),16);
 assert.ok(positionZoom({accuracy:1500})<positionZoom(p));
 assert.equal(positionZoom({accuracy:1e6}),6)
});

test('Ubicación denegada, sin soporte, agotada o inválida: error accionable sin ubicar en cero',async()=>{
 await assert.rejects(readPosition(null),/navegador/);
 for(const [code,re] of [[1,/bloqueada/],[2,/localizar/],[3,/demasiado/]]){
  await assert.rejects(readPosition({getCurrentPosition(ok,err){err({code})}}),re)
 }
 for(const [latitude,longitude] of [[91,5],[42,NaN],[undefined,-2],[44,181]]){
  await assert.rejects(readPosition({getCurrentPosition(ok){ok({coords:{latitude,longitude}})}}),/localizar/)
 }
});

function camera(){
 return {target:{x:4,z:6,dist:240,tilt:48,yaw:25,...neutral},move(delta){Object.assign(this.target,delta)}}
}

test('El giro y el desplazamiento del encuadre 3D no cambian la posición seguida',()=>{
 const cam=camera(),p=cam.target;
 orbit(cam,100,50);
 assert.deepEqual([p.x,p.z,p.yaw,p.tilt],[4,6,58,59]);
 frameOffset(cam,38,-27,800,400);
 cam.move({x:8,z:12});
 assert.deepEqual([p.panX,p.panY],[38,-27]);
 frameOffset(cam,3000,-900,390,350);
 assert.ok(p.panX<120&&p.panY>=-90);
 cam.move(neutral);
 assert.deepEqual([p.panX,p.panY,p.x,p.z,p.yaw,p.tilt],[0,0,8,12,58,59])
});

test('Dos dedos desplazan y acercan simultáneamente sin soltar el objetivo',()=>{
 const cam=camera(),p=cam.target;
 pinch(cam,[[50,50],[150,50]],[[60,80],[180,80]],true,400,400);
 assert.deepEqual([p.x,p.z,p.dist,p.panX,p.panY,p.tilt],[4,6,200,20,30,48]);
 pinch(cam,[[0,0],[-100,1]],[[0,0],[-100,-1]],true,400,400);
 assert.ok(Math.abs(p.yaw-25)<2)
});

// Project in pixels, including synchronous move events fired by a programmatic pan.
function flatMap(){
 const events={};
 return {
  on(event,func){events[event]=func},events,
  zoom:2,point:[0,0],pans:0,
  getZoom(){return this.zoom},getSize(){return {x:400,y:300}},
  getCenter(){return this.point},
  project([x,y],z){return {x:x*2**z,y:y*2**z}},
  unproject([x,y],z){return [x/2**z,y/2**z]},
  panTo(p){events.movestart();this.pans++;this.point=p;events.moveend()}
 }
}

test('En 2D el seguimiento espera al fin del gesto, conserva el encuadre y permite recentrar',()=>{
 const map=flatMap(),t=leafletFollow(map);
 t.update('bus',[10,20]);
 assert.deepEqual(map.point,[10,20]);
 map.events.movestart();map.point=[5,24];
 t.update('bus',[11,21]);
 assert.deepEqual(map.point,[5,24]);
 map.events.moveend();
 t.update('bus',[13,25]);
 assert.deepEqual(map.point,[7,28]);
 t.update('bus',[13.01,25.01]);assert.equal(map.pans,2);
 assert.equal(t.center(),true);assert.deepEqual(map.point,[13.01,25.01]);
 map.events.movestart();map.zoom=4;map.point=[600,700];map.events.moveend();
 assert.ok(map.point[0]<22&&map.point[1]<31);
 t.update('train',[9,5]);assert.deepEqual(map.point,[9,5]);
 t.reset();assert.equal(t.center(),false)
});

test('La PWA incluye el control de ubicación, su estilo y el seguimiento',()=>{
 const sw=swSource();
 for(const path of ['/map-position.js','/map-position.css','/follow-view.js','/map-gestures.js','/city-view.js','/urban-shell.js','/urban-clock.js','/urban.css'])assert.ok(sw.includes('"'+path+'"'),path)
});

test('Al girar el móvil se reajusta la vista inicial, pero se conserva el encuadre manual',()=>{
 for(const c of ['vg','bi','ss']){
  const base=homeView(c,390,844,0);
  assert.equal(atHome({...base,oy:9},base),true);
  assert.equal(atHome({...base,dist:base.dist*.89},base),false);
  assert.equal(atHome({...base,x:base.x+84},base),false);
  assert.equal(atHome({...base,yaw:base.yaw-30},base),false)
 }
});

test('Los tres mapas parten de la misma escala y perspectiva, con centros propios',()=>{
 for(const [w,h,left] of [[1440,940,320],[390,844,0],[844,390,0]]){
  const cameras=['vg','bi','ss'].map(c=>homeView(c,w,h,left));
  const projection=cameras.map(({tilt,yaw,dist})=>[tilt,yaw,dist]);
  assert.deepEqual(projection[0],projection[1]);
  assert.deepEqual(projection[0],projection[2]);
  assert.notDeepEqual(cameras[0],cameras[1]);
  assert.notDeepEqual(cameras[0],cameras[2])
 }
 assert.equal(vitoriaUrl(new URLSearchParams('ciudad=vg')),'/');
 assert.equal(vitoriaUrl(new URLSearchParams('ciudad=vg&linea=TG2&otro=x')),'/?linea=TG2');
 assert.ok(viewOffset(390,844,0,366).oy<-150)
});

function realProjection(t){
 const previous={innerWidth:globalThis.innerWidth,devicePixelRatio:globalThis.devicePixelRatio};
 Object.assign(globalThis,{innerWidth:390,devicePixelRatio:2});
 t.after(()=>Object.assign(globalThis,previous));
 const canvas={style:{},getContext:k=>k==='2d'?{setTransform(){}}:null};
 const cam=cameraSystem(canvas,{b:[],r:[],a:[],models:[]},{day:'20261229',regional:true});
 cam.resize(390,844);
 cam.move({x:0,z:0,dist:4200,tilt:45,yaw:-9,ox:24,oy:-52},true);
 return cam
}
function samePixel(cam,ground,[x,y]){
 const p=cam.project(ground.x,ground.z);
 assert.ok(Math.hypot(p.x-x,p.y-y)<.01,JSON.stringify(p))
}
test('El suelo bajo los dedos permanece anclado durante un zoom descentrado en perspectiva',t=>{
 const cam=realProjection(t);
 for(const [tilt,yaw] of [[0,0],[38,-4],[45,-9],[60,160]]){
  cam.move({tilt,yaw,dist:4200,x:0,z:0},true);
  const a=cam.groundAt(98,337);
  translateView(cam,[98,337],[195,432],.68);
  samePixel(cam,a,[195,432]);
  translateView(cam,[195,432],[115,363],1,32);
  samePixel(cam,a,[115,363]);
  assert.equal(cam.state.tilt,tilt);
  assert.equal(cam.state.yaw,yaw+32)
 }
});

test('El pellizco normal y el desplazamiento a dos dedos no se interpretan como inclinación o giro',()=>{
 const a=[[100,100],[200,100]];
 assert.equal(pairIntent(a,[[99,101],[203,100]]),'');
 assert.equal(pairIntent(a,[[65,100],[220,130]]),'zoom');
 assert.equal(pairIntent(a,[[100,132],[200,132]]),'zoom');
 assert.equal(pairIntent(a,[[103,83],[197,117]]),'rotate');
 assert.equal(pairIntent(a,[[102,103],[111,102]]),'rebase')
});

test('Dos punteros se procesan juntos, al levantar uno sigue el arrastre sin saltos ni pulsación',t=>{
 const cam=realProjection(t),callbacks={},taps=[];
 const globals={window:globalThis.window,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
 let frame,drawn=0;
 Object.assign(globalThis,{window:{addEventListener(){}},requestAnimationFrame(fn){frame=fn;return 12},cancelAnimationFrame(){frame=null}});
 t.after(()=>Object.assign(globalThis,globals));
 const el={
  classList:{add(){},remove(){}},setPointerCapture(){},
  getBoundingClientRect:()=>({left:11,top:50,width:390,height:844}),
  addEventListener(k,f){callbacks[k]=f}
 };
 mapGestures(el,cam,{draw:()=>drawn++,tracking:()=>false,tap:(...args)=>taps.push(args)});
 const send=(k,id,x,y)=>callbacks[k]({pointerId:id,clientX:x+11,clientY:y+50,pointerType:'touch',button:0});
 const anchor=cam.groundAt(140,365);
 send('pointerdown',1,90,365);send('pointerdown',2,190,365);
 send('pointermove',1,79,383);send('pointermove',1,54,386);send('pointermove',2,234,396);
 assert.equal(drawn,0);frame();assert.equal(drawn,1);
 samePixel(cam,anchor,[144,391]);
 assert.ok(Math.abs(cam.state.dist-4200*100/Math.hypot(180,10))<.001);
 assert.equal(cam.state.yaw,-9);assert.equal(cam.state.tilt,45);
 send('pointerup',2,234,396);
 const here=cam.groundAt(54,386);
 send('pointermove',1,80,407);frame();
 samePixel(cam,here,[80,407]);
 send('pointerup',1,80,407);assert.equal(taps.length,0);
 for(const evt of ['pointercancel','lostpointercapture']){
  send('pointerdown',3,110,110);send('pointermove',3,200,200);
  send(evt,3,200,200);assert.equal(frame,null);send('pointerup',3,200,200)
 }
 send('pointerdown',4,215,100);send('pointerup',4,215,100);
 assert.deepEqual(taps,[[215,100,true]])
});

test('El seguimiento conserva su posición en simulación rápida y al mostrar una ficha',t=>{
 const cam=realProjection(t);
 cam.move({dist:149,panX:21,panY:-20},true);
 cam.move({x:45,z:23});
 assert.equal(cam.animate(.016,true),true);
 samePixel(cam,{x:45,z:23},[195+24+21,422-52-20]);
 const flat=flatMap(),offset={ox:0,oy:-62},track=leafletFollow(flat,()=>offset);
 track.update('metro',[10,20]);
 assert.deepEqual(flat.point,[10,35.5]);
 flat.events.movestart();flat.point=[8,36.5];flat.events.moveend();
 offset.oy=0;track.render();
 assert.deepEqual(flat.point,[8,21])
});

import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {lineGroups,setGroup,groupKey,interleave} from '../public/transit-groups.js';
import {sites,service} from '../public/real-places.js';
import {chooseTiles,readGLB,decodeSplats,stride} from '../public/real-data.js';
import {depthOrder} from '../public/real-splat.js';

test('Metro incluye L3 y se combina con tranvía, Cercanías y autobuses',()=>{
 const lines=[['L2','metro_bilbao'],['L3','euskotren'],['L1','metro_bilbao'],['TR','euskotren'],['C1','renfe_bi'],['56','bilbobus','bus'],['A1','bizkaibus','bus']].map(([k,operator,mode='rail'])=>({k,operator,mode}));
 const groups=lineGroups(lines);
 assert.deepEqual(groups.map(g=>g.id),['metro','tram','train','urban','regional']);
 assert.deepEqual(groups[0].items.map(l=>l.k),['L1','L2','L3']);
 const on=new Set(['L3','TR','C1']);
 assert.deepEqual(setGroup(lines,k=>on.has(k),'metro'),['L2','L3','L1','TR','C1']);
 assert.deepEqual(setGroup(lines,()=>true,'metro'),['TR','C1','56','A1']);
 assert.deepEqual(setGroup(lines,()=>true,'metro',true),['L2','L3','L1']);
 for(const k of ['T0','T1'])assert.equal(groupKey({k,operator:'euskotren',mode:'rail'}),'topo');
 assert.equal(groupKey({k:'13',operator:'dbus',mode:'bus'}),'urban');
 assert.equal(groupKey({k:'E2',operator:'euskotren'}),'rail')
});
test('Las capas con menos puntos mantienen su turno junto a las más densas',()=>{
 assert.deepEqual(interleave([['P1','P2','P3'],[],['T1'],['C1','C2']]),['P1','T1','C1','P2','C2','P3']);
 assert.deepEqual(interleave([]),[])
});
test('Los tres pilotos cubren el punto de entrada en cada nivel y usan teselas del proveedor',()=>{
 for(const [city,site] of Object.entries(sites)){
  const data=JSON.parse(readFileSync('public/data/real-'+city+'.json'));
  for(const kind of ['mesh','splat']){
   const base=service(city,kind==='splat');
   assert.ok(base.startsWith('https://'));
   for(const t of data[kind]){
    assert.equal(t.length,18);
    assert.ok(t.slice(6).every(Number.isFinite));
    const u=new URL(t[5],base);
    assert.ok(u.href.startsWith(base)&&u.pathname.endsWith('.glb'))
   }
   for(const lv of kind==='mesh'?[2,3,4]:[0,1,2]){
    const x=site.x||0,z=site.z||0;
    const near=chooseTiles(data[kind],lv,x,z,135,11);
    assert.ok(near.length&&near.length<=11);
    assert.ok(near.every(t=>t[0]===lv));
    assert.ok(near.some(t=>Math.abs(t[1]-x)<=t[3]+5&&Math.abs(t[2]-z)<=t[4]+5),city+' '+kind+' '+lv);
    assert.deepEqual(chooseTiles(data[kind],lv,80000,0,45,11),[])
   }
  }
 }
});
test('SPZ v3 conserva las coordenadas con signo, la covarianza y la opacidad',()=>{
 assert.throws(()=>readGLB(new ArrayBuffer(16)),/GLB/);
 const b=Buffer.alloc(36);
 b.writeUInt32LE(0x5053474e,0);b.writeUInt32LE(3,4);b.writeUInt32LE(1,8);b[13]=12;
 b.writeIntLE(-8192,16,3);b.writeIntLE(4096,19,3);b.writeIntLE(16384,22,3);
 b[25]=255;b.fill(128,26,29);b.fill(160,29,32);b[35]=0xc0;
 const glb={primitive:{attributes:{POSITION:0},extensions:{KHR_gaussian_splatting:{extensions:{KHR_gaussian_splatting_compression_spz_2:{bufferView:0}}}}},
  doc:{accessors:[{count:1}]},bytes:()=>gzipSync(b)};
 const t=[0,0,0,0,0,'',1,0,0,0,1,0,0,0,1,10,20,30];
 const {points}=decodeSplats(glb,t);
 assert.equal(points.length,stride);
 assert.deepEqual([...points.slice(0,9)],[8,21,34,1,0,0,1,0,1]);
 assert.equal(points[12],1);
 glb.doc.accessors[0].count=500000;
 assert.throws(()=>decodeSplats(glb,t),/SPZ/)
});
test('Se ordenan las gaussianas de atrás hacia delante con cada orientación',()=>{
 const src=new Float32Array(4*stride),out=src.slice();
 [-21,-38,-2,-21].forEach((z,i)=>{src[i*stride]=i;src[i*stride+2]=z});
 for(const sign of [1,-1]){
  depthOrder(src,out,[0,0,sign],new Uint16Array(4),new Uint32Array(4096));
  assert.deepEqual([0,1,2,3].map(i=>out[i*stride]),sign===1?[1,0,3,2]:[2,0,3,1])
 }
});
test('La PWA conserva los módulos e índices y excluye las capturas externas',()=>{
 const source=swSource();
 for(const path of ['real-launch.js','real-view.js','real-splat.js','transit-groups.js','lib/three.webgpu.min.js','data/real-vg.json','data/real-bi.json','data/real-ss.json'])assert.ok(source.includes('"/'+path+'"'),path);
 assert.ok(!source.includes('.glb'))
});

import {layerSelection} from '../public/layers28.js';
test('Las capas compartidas y guardadas se limitan a la ciudad seleccionada',()=>{
 const link=new URLSearchParams('ciudad=bi&capas=parking,bike,bike,camera,weather,otro');
 assert.deepEqual(layerSelection('bi',link,['taxi']),{shared:true,keys:['parking','bike','camera']});
 assert.deepEqual(layerSelection('ss',link,['taxi','rail']),{shared:false,keys:['taxi','rail']});
 assert.deepEqual(layerSelection('ss',link,null),{shared:false,keys:[]});
 link.set('capas','');
 assert.deepEqual(layerSelection('bi',link,['taxi']),{shared:true,keys:[]})
});

import {sharedLines} from '../public/transit-groups.js';
test('Un enlace de red solo sustituye la selección de su ciudad y permite elegir un grupo válido',()=>{
 const link=new URLSearchParams('ciudad=bi&lineas=todas');
 const lines={L1:{k:'L1',operator:'metro_bilbao'},TR:{k:'TR',mode:'tram',operator:'euskotren'}};
 assert.deepEqual(sharedLines('bi',link,lines),['L1','TR']);
 assert.equal(sharedLines('ss',link,lines),undefined);
 link.set('lineas','metro');assert.deepEqual(sharedLines('bi',link,lines),['L1']);
 link.set('lineas','topo');assert.equal(sharedLines('bi',link,lines),undefined)
});
