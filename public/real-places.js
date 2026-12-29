// Local east / up / south origin in WGS84, heights above the ellipsoid.
export const sites={
 vg:{city:'Vitoria-Gasteiz',label:'Plaza de la Virgen Blanca',lon:-2.67347,lat:42.84656,h:580,yaw:-16,x:14,z:-4,mesh:'VITORIA',splat:'VITORIA_2026_GS'},
 bi:{city:'Bilbao',label:'Estación de Abando',lon:-2.92716,lat:43.26128,h:59,yaw:116,x:-12,z:37,facing:140,tilt:46,mesh:'BILBAO',splat:'BILBAO_2026_GS'},
 ss:{city:'Donostia',label:'Estación de Atotxa',lon:-1.97651,lat:43.31808,h:53,yaw:25,mesh:'DONOSTIA',splat:'DONOSTIA_GS'}
};
export function service(c,splat){
 const p=sites[c];
 return (splat?'https://tiles.arcgis.com/tiles/GzDxMIw0nmZc54uM/arcgis/rest/services/'+p.splat:
 'https://www.geo.euskadi.eus/server/rest/services/3d_tiles_'+p.mesh+'_2026')+'/3DTilesServer/'
}
