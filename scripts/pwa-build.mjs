import fs from 'node:fs';
import {createHash} from 'node:crypto';

// Same asset manifest for the local preview and the deployed worker.
// Keep legacy Arrasate maps as test fixtures, outside distribution and the offline cache.
export const inApp=f=>!/^data\/(?:(?:walk|search|model)-ar|area-arrasate)\.json$/.test(f.replaceAll('\\','/'));
export function swSource(){
 const files=fs.readdirSync('public',{recursive:true}).map(f=>f.replaceAll('\\','/'))
  .filter(f=>!f.includes('\\')&&/^(?:[\w-]+|(?:lib|data)\/[\w.-]+)\.(?:css|js|html|bin|json|woff2|webmanifest|png|svg)$/.test(f)
    &&inApp(f)&&f!=='sw.js').sort();
 const template=fs.readFileSync('public/sw.js','utf8');
 const digest=createHash('sha256').update(template);
 for(const f of files)digest.update(f).update(fs.readFileSync('public/'+f));
 return template.replace('__VERSION__',digest.digest('hex').slice(0,16)).replace('/*ASSETS*/',JSON.stringify(files.map(f=>'/'+f)).slice(1,-1))
}

