// Static locations only. No availability, incidents, images or forecast are bundled.
// node scripts/catalog28.mjs [local download directory]
import fs from 'node:fs';
const path=process.argv[2]||'cache/mobility';
fs.mkdirSync(path,{recursive:true});
const bi=n=>'https://www.geobilbao.eus/geobilbao/api/entities/GEOBILBAO_'+n+'/geojson/';
const ss=(l,k,f)=>'https://www.donostia.eus/geozerbitzuak/rest/services/ext/'+l+'/MapServer/'+k+'/query?where=1%3D1&outFields=*&outSR=4326&f='+f;
let urls={biPark:bi('AparcamientosRotacion'),biTaxi:bi('ParadasTaxi'),biCam:bi('CamarasMunicipales'),ssPark:ss('TRANSPORTE',43,'json'),ssTaxi:ss('GARRAIOA',17,'geojson'),gov:'https://apps.trafikoa.euskadi.eus/lfr/web/trafikoa/camaras-trafiko',df:'https://www.opendatabizkaia.eus/es/dump/a0222f71-1b4a-4285-924d-b62f888eabe1/camaras-trafico?format=json',dCam:'https://www.donostia.eus/info/ciudadano/camaras_trafico.nsf/getCamaras.xsp?idioma=cas',bi:'https://bilbao.publicbikesystem.net/customer/gbfs/v3.0/station_information',ss:'https://sansebastian.publicbikesystem.net/customer/gbfs/v3.0/station_information',bw:'https://gbfs.nextbike.net/maps/gbfs/v2/nextbike_bw/es/station_information.json'};
let raw={};
await Promise.all(Object.entries(urls).map(async([k,v])=>{
 const file=path+'/'+k+'.json';
 if(!fs.existsSync(file)){const r=await fetch(v);if(!r.ok)throw Error(k);fs.writeFileSync(file,await r.text())}
 const a=fs.readFileSync(file,'utf8');
 raw[k]=JSON.parse(k!=='gov'?a:a.match(/var _camaras = JSON.parse\("(.*?)"\);/)[1].replace(/\\x(..)/g,(_,n)=>String.fromCharCode(parseInt(n,16))).replace(/\\([^"\\/bfnrtu])/g,"$1"))
}));
// Inverse UTM 30N ETRS89. Use the centroid of the largest ring for parking lots.
function geo([x,y]){
 let m=y/.9996/6367449.1458,p=m+.0025188266*Math.sin(2*m)+.00000370095*Math.sin(4*m)+7.45e-9*Math.sin(6*m);
 let t=Math.tan(p),c=.0067394968*Math.cos(p)**2,d=(x-500000)/(.9996*6378137)*Math.sqrt(1-.00669438*Math.sin(p)**2);
 return [-3+(d-(1+2*t*t+c)*d**3/6)/Math.cos(p)*180/Math.PI,(p-t*(1+c)*(d*d/2-(5+3*t*t+10*c-4*c*c-.060655)*d**4/24))*180/Math.PI]
}
function centroid(g){
 if(g.type==='Point')return geo(g.coordinates);
 const polygons=g.type==='Polygon'?[g.coordinates]:g.coordinates;
 let area=0,pt;
 for(const [ring] of polygons){
  const [a,b]=ring[0];let sx=0,sy=0,z=0;
  for(let i=1;i<ring.length;i++){
   const x=ring[i-1][0]-a,y=ring[i-1][1]-b,u=ring[i][0]-a,v=ring[i][1]-b,q=x*v-y*u;
   sx+=q*(x+u);sy+=q*(y+v);z+=q
  }
  if(Math.abs(z)>area){area=Math.abs(z);pt=[a+sx/(3*z),b+sy/(3*z)]}
 }
 return geo(pt||polygons[0][0][0])
}
const photos={};
for(const c of ['bi','ss']){
 const rows=new Map(),[w,s,e,n]=c==='bi'?[-3.076,43.205,-2.842,43.432]:[-2.056,43.234,-1.760,43.394];
 function add(kind,src,id,name,coords,extra={}){
  const [lon,lat]=coords.map(x=>+Number(String(x).replace(',','.')).toFixed(6));
  if(!(lon>w&&lon<e&&lat>s&&lat<n)){if(kind==='camera')return;throw Error([id,lon,lat])}
  id=src+'-'+id;name=name.replace(/^\s*-?\s*/,'').replace(/\s+/g,' ').trim();
  if(name===name.toUpperCase())name=name.toLowerCase().replace(/(^|[\s/-])\p{L}/gu,v=>v.toUpperCase());
  if(kind==='camera'){if(!/^[a-z]{2}-\d+$/.test(id))throw Error(id);photos[id]=c}
  rows.set(id,{id,kind,src,lon,lat,name,...extra})
 }
 for(const src of c==='bi'?['bi','bw']:['ss'])for(const a of raw[src].data.stations){
  add('bike',src,a.station_id,typeof a.name==='string'?a.name:(a.name.find(x=>x.language==='es')||a.name[0]).text,[a.lon,a.lat],{capacity:src==='bw'?a.capacity:a.vehicle_docks_capacity?.[0]?.count})
 }
 if(c==='bi'){
  for(const {properties:a,geometry:g} of raw.biPark.features)if(['MIX','ROT'].includes(a.Tipo))add('parking','pk',a.Id,a.Nombre,centroid(g),{capacity:+a.CapacidadTotal||null});
  for(const {properties:a,geometry:g} of raw.biTaxi.features)add('taxi','tx',a.IdParada,a.NombreParada,centroid(g),{area:a.Barrio?.replace(/^.*\)\s*/,''),capacity:+a.PlazasTeoricas||null});
  for(const {properties:a,geometry:g} of raw.biCam.features)if(a.Tipo==='Ayto')add('camera','ay',a.CamId,a.Nombre,centroid(g));
  for(const a of raw.df.records){
   let id=a[12]?.match(/bizkaimove.eus\/camaras\/cam(\d+)\.jpg/);
   if(id)add('camera','df',id[1],a[4]&&a[4]!=='NULL'?a[4]:a[11].replace(/^(CA |CCTV \d+ - )/,'').replace(/ - [\w-]+\s*\(.*/,''),[a[8],a[7]],{road:a.slice(3,7).filter((v,i)=>i!==1&&v&&v!=='NULL').join(' · ')})
  }
 }else{
  for(const {attributes:a,geometry:g} of raw.ssPark.features)add('parking','pk',a.OBJECTID,a.NOMBRECAS,[g.x,g.y],{capacity:a.PLAZASTOT});
  for(const {properties:a,geometry:g} of raw.ssTaxi.features)add('taxi','tx',a.FID,[a.Izenkalea,a.Ataria,a.Bis].filter(Boolean).join(' ').replace(',',', '),g.coordinates,{hours:a.Ordutegia});
  for(const {properties:a,geometry:g} of raw.dCam.features)if(a.urlImagen.includes('809.jpg'))add('camera','gv',809,a.nombre,geo(g.coordinates))
 }
 for(const a of raw.gov)if(a.visible==='S')add('camera','gv',a.identificador,a.nombreCast.replace(' FHD',''),[a.longitud,a.latitud],{road:[a.codCarretera,a.descMunicipio,a.sentidoEs].filter(Boolean).join(' · ')});
 let data=[...rows.values()];
 console.log(c,Object.fromEntries(['parking','taxi','camera','bike'].map(k=>[k,data.filter(p=>p.kind===k).length])));
 fs.writeFileSync('public/data/mobility-'+c+'.json',JSON.stringify(data)+'\n')
}
fs.writeFileSync('camera-list.json',JSON.stringify(photos)+'\n')
