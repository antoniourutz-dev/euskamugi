import fs from 'node:fs';
import {areaOps,opName,town} from '../public/territory.js';
const get=id=>JSON.parse(fs.readFileSync('public/data/'+id+'.json'));
const result=[];
for(const op of [...areaOps,'alavabus','rail','la_union','vg']){
 const stops=get(op==='vg'?'network':areaOps.includes(op)?'area-'+op:'regional-'+op).stops;
 for(const [id,p] of Object.entries(stops)){
  const [x,z,name]=Array.isArray(p)?p:[p.x,p.z,p.name];
  if(!town(x,z)&&!['alavabus','rail','la_union','pesa'].includes(op))continue;
  result.push([op,id,Math.round(x),Math.round(z),name])
 }
}
fs.writeFileSync('public/data/stations26.json',JSON.stringify(result));console.log(result.length+' paradas en el índice');
