// EU-DEM / Mapzen Terrarium. Read elevation samples, then quantize shaded relief.
import fs from 'node:fs';
import {inflateSync} from 'node:zlib';
const folder=process.argv[2];
if(!folder)throw Error('Indica la carpeta temporal para los datos Terrarium');
function tile(file){
 const bytes=fs.readFileSync(file),data=[];
 if(bytes[24]!==8||bytes[25]!==2)throw Error('Se esperaba Terrarium RGB');
 for(let i=8;i<bytes.length;){
  const n=bytes.readUInt32BE(i);
  if(bytes.toString('ascii',i+4,i+8)==='IDAT')data.push(bytes.subarray(i+8,i+8+n));
  i+=n+12
 }
 const raw=inflateSync(Buffer.concat(data)),out=new Int16Array(65536);
 for(let y=0;y<256;y++){
  const start=y*769,filter=raw[start];
  for(let j=1;j<=768;j++){
   const i=start+j,a=j>3?raw[i-3]:0,b=y?raw[i-769]:0,c=y&&j>3?raw[i-772]:0;
   const d=a+b-c,u=Math.abs(d-a),v=Math.abs(d-b),w=Math.abs(d-c);
   raw[i]+=[0,a,b,(a+b)>>1,u<=v&&u<=w?a:v<=w?b:c][filter];
   if(j%3===0)out[y*256+j/3-1]=raw[i-2]*256+raw[i-1]-32768
  }
 }
 return out
}
const tiles=new Map();
for(let x=249;x<=255;x++)for(let y=186;y<=189;y++){
 const file=folder+'/height-'+x+'-'+y+'.png';
 if(!fs.existsSync(file)){
  const r=await fetch('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/9/'+x+'/'+y+'.png');
  if(!r.ok)throw Error('No se pudo leer '+file);
  fs.writeFileSync(file,Buffer.from(await r.arrayBuffer()))
 }
 tiles.set(x*1000+y,tile(file))
}
const sample=(x,y)=>tiles.get((x>>8)*1000+(y>>8))?.[(y&255)*256+(x&255)]||0;
function height(x,y){
 const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
 return (sample(a,b)*(1-u)+sample(a+1,b)*u)*(1-v)+(sample(a,b+1)*(1-u)+sample(a+1,b+1)*u)*v
}
const width=1136,H=848,step=210,west=-99400,north=-123040;
const raster=new Int16Array(width*H),relief=new Uint8Array(width*H);
for(let y=0;y<H;y++){
 const lat=42.85-(y*step+north)/111100;
 const b=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*65536-.5;
 for(let x=0;x<width;x++){
  const lon=(x*step+west)/81740-2.675;
  raster[y*width+x]=Math.round(height((lon+180)/360*131072-.5,b))
 }
}
for(let i=0;i<raster.length;i++){
 const h=raster[i];
 const shade=Math.round((raster[i+1]-raster[i-1]+raster[i+width]-raster[i-width])/39)||0;
 relief[i]=h<0?0:1+16*(h>700?2:h>205?1:0)+Math.max(0,Math.min(15,shade+7))
}
fs.writeFileSync('public/data/relief29.bin',relief)
