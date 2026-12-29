import fs from 'node:fs';
import {compile,primary,schedule,along} from '../public/network.js';
import {resolve} from 'node:path';
let net=compile(['euskotren','tuvisa'].map(k=>fs.readFileSync(resolve(process.argv[2]||'.','gtfs_'+k+'.zip'))));
net.day=net.ranges.map(r=>r[0]).sort().at(-1);
let day=schedule(net,net.day),main=day.filter(t=>primary.includes(t.k)&&!t.shift);
let stats={service:net.day,lines:Object.keys(net.lines).length,trips:day.length,total:net.trips.length,primary:main.length,primaryStops:Object.values(net.stops).filter(s=>s.lines.some(k=>primary.includes(k))).length,primaryPaths:primary.flatMap(k=>net.lines[k].paths).length,stations:Object.keys(net.stops).length,patterns:net.patterns.length};
console.log(stats);
let errors=[];
for(let p of net.patterns){
 let prev=-1;
 for(let [sid,d] of p.points){
  const pt=along(net.paths[p.pi],d),s=net.stops[sid],diff=Math.hypot(pt.x-s.x,pt.z-s.z);
  if(prev>=d||diff>80)errors.push([p.k,s.name,Math.round(diff),prev,d]);
  prev=d;
 }
}
console.log('Outliers',errors.length,errors.slice(0,12));
console.log('BEI ids',Object.values(net.stops).filter(s=>s.lines.includes('A')).map(s=>s.name));
fs.writeFileSync('public/data/network.json',JSON.stringify(net));
