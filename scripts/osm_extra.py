import sys
if len(sys.argv)!=3: raise SystemExit("python scripts/osm_extra.py INPUT.osm.pbf OUTPUT.json")
import osmium as osm, shapely.geometry as geo, shapely as sh, json
def project(lon,lat):return round((lon+2.675)*81740), round((42.85-lat)*111100)
sources=[];streets=[];bikes=[];taxis=[];bike_parking=[]
for el in osm.FileProcessor(sys.argv[1]).with_locations().with_filter(osm.filter.EntityFilter(osm.osm.WAY|osm.osm.NODE)).with_filter(osm.filter.KeyFilter('amenity','highway','cycleway','cycleway:right','cycleway:left')):
 t=el.tags
 loc=el.location if el.is_node() else el.nodes[0].location
 if not loc.valid() or not (42.80<loc.lat<42.90 and -2.76<loc.lon<-2.60):continue
 if el.is_node():p=geo.Point(project(loc.lon,loc.lat))
 else:
  line=geo.LineString([project(n.lon,n.lat) for n in el.nodes if n.location.valid()])
  if t.get('highway') and 'name' in t and t['highway'] not in ['service','footway','cycleway','steps','path','track']:
   streets.append(line);sources.append(t.get('name:es') or t.get('name'))
  if t.get('highway')=='cycleway' or any(t.get(k) in ['lane','track','opposite_lane','opposite_track','shared_lane'] for k in ['cycleway','cycleway:left','cycleway:right']) or t.get('bicycle')=='designated' and t.get('highway') in ('path','footway'):
   bikes.append([int(a) for p in line.simplify(1.4).coords for a in p])
  p=line.centroid
 if t.get('amenity') in ['taxi','bicycle_rental','bicycle_parking']:
  item={'x':int(p.x),'z':int(p.y),'osm':('node' if el.is_node() else 'way')+'/'+str(el.id),'name':t.get('name:es') or t.get('name') or '','cap':t.get('capacity')}
  if t['amenity']=='taxi':taxis.append(item)
  elif t['amenity']=='bicycle_parking' and ('igik' in str(t).lower() or 'vg' in str(t).lower() or t.get('bicycle_parking') in ('lockers','shed','building') or t.get('fee')=='yes'):bike_parking.append(item)
tree=sh.STRtree(streets)
for p in taxis+bike_parking:
 i=tree.nearest(geo.Point(p['x'],p['z']))
 p['street']=sources[i]
print('cycling',len(bikes),'taxi',len(taxis),'parking',len(bike_parking))
print(taxis,bike_parking[:5])
json.dump({'taxi':taxis,'cycling':bikes,'parkBike':bike_parking},open(sys.argv[2],'w'))
