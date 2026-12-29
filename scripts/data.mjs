// Download the public sources used by snapshot.mjs and mobility.mjs.
import fs from 'node:fs/promises';
import {resolve} from 'node:path';
const dir=resolve(process.argv[2]||'cache');
const city='https://www.vitoria-gasteiz.org/';
const sources={
 'cam.json':city+'c11-01w/cameras?action=list&format=GEOJSON',
 'density.json':city+'c11-01w/traffic?action=data&format=GEOJSON',
 'park.json':city+'techapps/api/parking',
 'paid.kml':city+'docs/j34/catalogo/00/24/Aparcamientosdepago.kml',
 'station_information.json':'https://gbfs.partners.fifteen.eu/gbfs/2.2/vitoria/en/station_information.json'
};
for(const op of ['tuvisa','euskotren'])sources['gtfs_'+op+'.zip']='https://opendata.euskadi.eus/transport/moveuskadi/'+op+'/gtfs_'+op+'.zip';
await fs.mkdir(dir,{recursive:true});
for(const [file,url] of Object.entries(sources)){
 const response=await fetch(url,{signal:AbortSignal.timeout(35000)});
 if(!response.ok)throw Error(file+' '+response.status);
 const bytes=Buffer.from(await response.arrayBuffer());
 if(file.endsWith('.json'))JSON.parse(bytes.toString());
 if(file.endsWith('.zip')&&bytes.toString('ascii',0,2)!=='PK')throw Error('ZIP incorrecto');
 if(file.endsWith('.kml')&&!bytes.toString().includes('<coordinates>'))throw Error('KML incorrecto');
 await fs.writeFile(resolve(dir,file),bytes);
 console.log(file,bytes.length);
}
