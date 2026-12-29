import fs from 'node:fs';
import {compileCercanias} from '../public/cercanias29.js';
const [zip,day]=process.argv.slice(2);
if(!zip||!/^\d{8}$/.test(day))throw Error('Uso: node scripts/cercanias29.mjs fichero.zip AAAAMMDD');
const data=compileCercanias(fs.readFileSync(zip),day);
const file='public/data/stations26.json',stations=JSON.parse(fs.readFileSync(file)).filter(r=>!r[0].startsWith('renfe_'));
for(const [op,a] of Object.entries(data)){
 console.log(op,Object.keys(a.stops).length,a.patterns.length,a.runs.filter(r=>r[1][1]==='1').length,JSON.stringify(a).length);
 for(const [id,p] of Object.entries(a.stops))stations.push([op,id,...p]);
 fs.writeFileSync('public/data/area-'+op+'.json',JSON.stringify(a))
}
fs.writeFileSync(file,JSON.stringify(stations))
