import {terrainMap} from './ground.js';

// Keep the previous tile in view until its replacement has been rasterised.
export function terrainRenderer(city){
 let worker,serial=0;
 const jobs=new Map();
 function finish(id,bitmap){
  const job=jobs.get(id);
  if(!job){bitmap?.close();return}
  jobs.delete(id);clearTimeout(job.timer);
  const {canvas,res,x,z,span,done}=job;
  if(bitmap){
   canvas.width=canvas.height=res;
   canvas.getContext('2d',{alpha:false}).drawImage(bitmap,0,0);
   bitmap.close()
  }else terrainMap(city,res,x,z,span,canvas);
  done()
 }
 function fallback(){
  worker?.terminate();worker=null;
  for(const id of jobs.keys())finish(id)
 }
 if(city.buffer&&typeof Worker!=='undefined'&&typeof OffscreenCanvas!=='undefined'&&(!city.backdrop||city.terrainImage)){
  try{
   worker=new Worker(new URL('./terrain-worker.js',import.meta.url),{type:'module'});
   worker.onmessage=({data})=>finish(data.id,data.bitmap);
   worker.onerror=worker.onmessageerror=fallback;
   const {origin,buffer,terrainImage:map}=city;
   worker.postMessage({origin,buffer,backdrop:map&&{...city.backdrop,map}},map?[buffer,map]:[buffer])
  }catch{fallback();city.terrainImage?.close()}
 }
 return {
  async:!!worker,
  paint(canvas,res,x,z,span,done){
   if(!worker){terrainMap(city,res,x,z,span,canvas);done();return}
   const id=++serial;
   jobs.set(id,{canvas,res,x,z,span,done,timer:setTimeout(fallback,6500)});
   worker.postMessage({id,res,x,z,span})
  },
  dispose(){
   worker?.terminate();
   for(const job of jobs.values())clearTimeout(job.timer);
   jobs.clear()
  }
 }
}
