import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
import {areaOps,compileArea} from '../public/territory.js';
const [, ,dir,day]=process.argv;
for(const op of areaOps){
 const area=compileArea(fs.readFileSync(dir+'/gtfs_'+op+'.zip'),op,day);
 const json=JSON.stringify(area);
 fs.writeFileSync('public/data/area-'+op+'.json',json);
 console.log(op,area.runs.length,area.runs.filter(t=>t[1][1]==='1').length,area.patterns.length,area.patterns.filter(t=>t.at).length,Object.keys(area.stops).length,gzipSync(json).length)
}
