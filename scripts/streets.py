"""Walking / cycling graph and local gazetteer from the Basque Country OSM PBF."""
import json, math, sys, re, collections
import osmium as osm
from shapely import LineString, STRtree, Point
def xy(loc):return round((loc.lon+2.675)*81740),round((42.85-loc.lat)*111100)
def norm(name):return re.sub(r'[^a-z0-9]+','',name.lower())
def inside(x,z):return -6100<x<5520 and -4450<z<4650 or (-7380<x<-4220 and 2800<z<6090)
if len(sys.argv)>3:
 west,south,east,north=map(float,sys.argv[3:7])
 def inside(x,z):return west< x/81740-2.675 <east and south<42.85-z/111100<north
deny=('no','private','customers','permit','destination','delivery','military','agricultural','use_sidepath')
yes=('yes','designated','permissive','official')
allowed=set('living_street secondary secondary_link primary primary_link tertiary tertiary_link road unclassified residential track pedestrian footway path steps cycleway service platform'.split())
pois={'hospital':'Hospital','clinic':'Centro sanitario','university':'Universidad','library':'Biblioteca','theatre':'Teatro','arts_centre':'Cultura','townhall':'Ayuntamiento','community_centre':'Centro cívico','school':'Colegio','police':'Policía','post_office':'Correos','pharmacy':'Farmacia','cinema':'Cine','college':'Educación','museum':'Museo','attraction':'Lugar de interés','mall':'Centro comercial','supermarket':'Supermercado','hotel':'Hotel','stadium':'Estadio','sports_centre':'Deporte','park':'Parque','swimming_pool':'Piscina','square':'Plaza','neighbourhood':'Barrio','suburb':'Barrio','village':'Pueblo','hamlet':'Pueblo'}
features=[];blocks=set();named={};addresses=[];named_lines=[];names=[''];indices={'':0}
nodes={};links=[];locs={};edges=[];places=[];seen=set()
def idx(name):
 if name not in indices:indices[name]=len(names);names.append(name)
 return indices[name]
def node(key,p):
 if key not in nodes:nodes[key]=len(locs);locs[key]=p
 return nodes[key]
for e in osm.FileProcessor(sys.argv[1]).with_locations().with_filter(osm.filter.EntityFilter(osm.osm.WAY|osm.osm.NODE)).with_filter(osm.filter.KeyFilter('highway','addr:housenumber','barrier','amenity','place','tourism','shop','leisure','public_transport')):
 t=e.tags
 loc=e.location if e.is_node() else e.nodes[0].location
 if not loc.valid() or not inside(*xy(loc)):continue
 if e.is_node():
  if t.get('barrier') in ('wall','fence','retaining_wall','block','gate','lift_gate') and (t.get('access') in deny or t.get('foot')=='no'):blocks.add(e.id)
  pts=[xy(loc)]
 else:pts=[xy(n.location) for n in e.nodes if n.location.valid()]
 if not pts:continue
 x,z=map(lambda a:round(sum(a)/len(a)),zip(*pts))
 name=t.get('name:es') or t.get('name') or t.get('name:eu') or ''
 alt=t.get('name:eu') or t.get('name') or ''
 house=t.get('addr:housenumber')
 if house:addresses.append((x,z,t.get('addr:street') or t.get('addr:place') or '',house))
 poi=next((pois[t[k]] for k in ['amenity','tourism','shop','leisure','place'] if t.get(k) in pois),None)
 if name and poi and t.get('access')!='private' and (name,x//80,z//80) not in seen:
  seen.add((name,x//80,z//80));places.append([x,z,name,alt if alt!=name else '',poi])
 h=t.get('highway')
 if e.is_node() or len(pts)<2 or h not in allowed or t.get('area')=='yes' or len(pts)!=len(e.nodes):continue
 if name and h not in ('steps','cycleway','service','track','platform'):
  line=LineString(pts);named_lines.append((line,name,alt))
  for alias in (name,alt,t.get('name')):
   if alias:named[norm(alias)]=(name,alt)
 access=t.get('access')
 foot=t.get('foot');bike=t.get('bicycle')
 walk=foot in yes or foot not in deny and access not in deny and h!='cycleway' and not (h in ('primary','primary_link','secondary','secondary_link') and t.get('sidewalk') in ('separate','no','none'))
 bikeok=bike in yes or bike not in deny+('dismount',) and access not in deny and t.get('vehicle') not in deny and h not in ('steps','footway','pedestrian','platform','path','primary','primary_link')
 if not walk and (len(sys.argv)>3 or not bikeok):continue
 if t.get('indoor')=='yes':continue
 separated=h=='cycleway' or bike in yes or any(t.get(k) in ('lane','track','opposite_lane','shared_lane') for k in ['cycleway','cycleway:left','cycleway:right'])
 rev=t.get('oneway:bicycle') or t.get('oneway') or ('yes' if t.get('junction')=='roundabout' else None)
 if 'opposite' in t.get('cycleway','') or t.get('cycleway:both')=='lane':rev='no'
 bits=int(walk)+2*int(bikeok and rev!='-1')+4*int(bikeok and rev not in ('1','yes','true'))+8*int(h=='steps')+16*int(separated)+32*int(h in ('primary','secondary','tertiary') and not separated)+64*int(t.get('footway')=='crossing' and t.get('crossing') in ('traffic_signals','controlled'))
 features.append(([p.ref for p in e.nodes],pts,bits,idx(name)))
counts=collections.Counter(k for ids,pts,f,s in features for k in ids)
for ids,pts,flag,street in features:
 prev=0
 for i in range(1,len(ids)):
  if ids[i] in blocks or ids[i-1] in blocks:prev=i;continue
  if i+1<len(ids) and counts[ids[i]]==1 and math.dist(pts[prev],pts[i])<24:
   a,b=pts[prev],pts[i+1];c=pts[i]
   if abs((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))<1.6*max(1,math.dist(a,b)):continue
  u=node(ids[prev],pts[prev]);v=node(ids[i],pts[i])
  steps=math.ceil(math.dist(pts[prev],pts[i])/43)
  for n in range(1,steps):
   j=node(-len(nodes)-1,tuple(round(a+(b-a)*n/steps) for a,b in zip(pts[prev],pts[i])))
   edges.extend([u,j,flag,street]);u=j
  if u!=v:edges.extend([u,v,flag,street])
  prev=i
tree=STRtree([p[0] for p in named_lines]);streets=[];index={}
def street_idx(name,alt):
 if name not in index:index[name]=len(streets);streets.append([name,alt if alt!=name else '',[]])
 return index[name]
for x,z,n,num in addresses:
 pair=named.get(norm(n))
 if not pair:
  point=Point(x,z);line,es,eu=named_lines[tree.nearest(point)]
  if not n and line.distance(point)>42:continue
  pair=(n or es,eu if not n or n==es else (es if n==eu else ''))
 i=street_idx(*pair)
 streets[i][2].extend([x,z,num])
for line,es,eu in sorted(named_lines,key=lambda l:-l[0].length):
 if es in index:continue
 p=line.interpolate(.5,normalized=True);i=street_idx(es,eu);streets[i][2].extend([round(p.x),round(p.y),''])
data={'nodes':[n for pt in locs.values() for n in pt],'edges':edges,'names':names}
print('nodes',len(nodes),'edges',len(edges)//4,'streets',len(streets),'portals',len(addresses),'poi',len(places))
for n,p in [('streets',data),('places',{'streets':streets,'places':places})]:
 with open(sys.argv[2]+'/'+n+'.json','w',encoding='utf8') as file:json.dump(p,file,separators=(',',':'),ensure_ascii=False)

