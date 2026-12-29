// node scripts/regions.mjs <directorio-con-GTFS> YYYYMMDD
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {compileRegion,regionRows,pack} from '../public/regional.js';
const [, ,dir,start]=process.argv;
if(!dir||!/^\d{8}$/.test(start))throw Error('Indica el directorio de datos y la fecha YYYYMMDD');
for(const op of ['rail','alavabus','pesa','la_union']){
 const data=compileRegion(readFileSync(dir+'/'+(op==='rail'?'google_transit':'gtfs_'+op)+'.zip'),op,start);
 const json=JSON.stringify(pack(data)),rows=regionRows(data,start,true);
 if(!rows.length)throw Error('Sin servicios de '+op);
 console.log(op,data.trips.length,gzipSync(json).length,rows.length,'salidas',regionRows(data,start,false).length,'llegadas',Array.from(new Set(rows.map(r=>r.code))).join(', ').slice(0,170));
 writeFileSync('public/data/regional-'+op+'.json',json)
}
