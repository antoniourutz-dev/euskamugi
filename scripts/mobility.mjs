import fs from 'node:fs';
import {project} from '../public/network.js';
const get=name=>fs.readFileSync(process.argv[2]+'/'+name,'utf-8'),getJson=name=>JSON.parse(get(name+'.json'));
const {taxi,cycling,parkBike}=getJson('mob_osm');
const data={points:[],cycling};
const places=['Estación de tren','Txagorritxu','Venezuela','Jesús Guridi','Palacio Europa','Catedral · La Florida','Los Huetos','Juzgados','Txiribia','Nieves Cano','Zabalgana','Portal de Castilla','Paraguay','Estación de autobuses'];
const names=new Map([483413176,491488525,501606642,513529115,520395076,533899143,534077111,563242538,583240717,606991192,833683687,833683692,2882123101,3400214758].map((n,i)=>['node/'+n,places[i]]));
for(let t of taxi)data.points.push({...t,kind:'taxi',name:names.get(t.osm)||t.name||t.street,id:'taxi'+t.osm.split('/')[1]});
for(let t of parkBike.filter(t=>t.name.startsWith('VGbiziz')))data.points.push({...t,kind:'secure',name:t.name.replace('VGbiziz ',''),id:'lock'+t.osm.split('/')[1]});
for(let t of getJson('cam').features){
 const [x,z]=project(...t.geometry.coordinates);
 const [name,eu]=t.properties.nombre.split('#');
 data.points.push({kind:'camera',id:t.id,name:name.trim(),eu,x,z});
}
for(let t of getJson('station_information').data.stations){
 const [x,z]=project(t.lon,t.lat);
 const [eu,name]=t.name.replace(/^\d+ /,'').split(' - ');
 data.points.push({kind:'bike',id:t.station_id,name:name||eu,eu,x,z,charge:t.is_charging_station,capacity:t.capacity})
}
const paid=[...get('paid.kml').matchAll(/<name>([^<]+)<\/name><description\/><Point><coordinates>([^<]+)/g)].map(m=>[m[1],...m[2].split(',').map(Number)]);
paid.push(['Estación Bus',-2.684604,42.859412]);
for(let t of getJson('park')){
 const a=paid.find(p=>p[0].includes(t.nombre));
 if(a&&t.plazas_libres!=='-'){
  const [x,z]=project(a[1],a[2]);data.points.push({x,z,kind:'parking',name:t.nombre,id:'pk'+t.id,api:t.id})
 }
}
for(let t of getJson('density').features.filter(t=>t.geometry.type==='LineString')){
 const line=t.geometry.coordinates.map(p=>project(...p));
 const [x,z]=line[Math.floor((line.length-1)/2)];
 data.points.push({kind:'traffic',id:'tr'+t.id,name:t.properties.nombre.split('/').at(-1),x,z,line});
}
console.log(Object.entries(Object.groupBy(data.points,p=>p.kind)).map(([k,a])=>[k,a.length]),new Set(data.points.map(p=>p.id)).size,data.points.length);
fs.writeFileSync('public/data/mobility.json',JSON.stringify(data));
