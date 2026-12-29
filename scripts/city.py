"""Build the low-poly base from the Geofabrik País Vasco OSM extract. python scripts/city.py INPUT.osm.pbf public/data/city.json"""
import osmium as osm, shapely.geometry as geo
from collections import Counter
import json,sys,math,re
def project(lon,lat):
    return round((lon+2.675)*81740),round((42.85-lat)*111100)
def level(v):
    m=re.search(r'[0-9.]+',v or '')
    try: return float(m[0]) if m else None
    except: return None
def flatten(q):
    return [round(x) for p in q for x in p]
roads={'motorway':16,'trunk':14,'primary':12,'secondary':10,'tertiary':8,'unclassified':6,'residential':6,'pedestrian':5,'living_street':5,'service':3,'cycleway':2,'footway':1,'path':1,'steps':1,'track':2}
areas={'forest':2,'meadow':1,'farmland':5,'grass':1,'allotments':1,'cemetery':2,'village_green':1,'recreation_ground':1,'orchard':2,'park':2,'garden':1,'pitch':3,'golf_course':2,'wood':2,'wetland':4,'water':4,'grassland':1,'scrub':1,'reservoir':4,'basin':4,'swimming_pool':4,'plaza':6,'industrial':7}
d={'b':[],'r':[],'a':[],'labels':[],'landmarks':[]}
def inside(x,y):
    return -6350 < x < 5650 and -4950 < y < 4750 or -7350<x<-4300 and 2800<y<6150
if len(sys.argv)>3:
    west,south,east,north=map(float,sys.argv[3:7])
    def inside(x,z):return west<x/81740-2.675<east and south<42.85-z/111100<north
stream=osm.FileProcessor(sys.argv[1]).with_locations().with_filter(osm.filter.EntityFilter(osm.osm.WAY|osm.osm.NODE)).with_filter(osm.filter.KeyFilter('building','highway','waterway','landuse','natural','railway','leisure','place'))
for el in stream:
    t=el.tags
    if el.is_node():
        if t.get('place') in ('neighbourhood','suburb','quarter','village','hamlet','city','town') and 'name' in t:
            x,z=project(el.location.lon,el.location.lat)
            if inside(x,z):d['labels'].append([x,z,t.get('name')])
        continue
    if len(el.nodes)<2 or not el.nodes[0].location.valid():continue
    if not inside(*project(el.nodes[0].lon,el.nodes[0].lat)):continue
    pts=[project(n.lon,n.lat) for n in el.nodes if n.location.valid()]
    if len(pts)<2:continue
    if el.is_closed() and len(pts)>3:
        area=areas.get(t.get('landuse') or t.get('leisure') or t.get('natural') or t.get('place'))
        if t.get('building') or area:
            poly=geo.Polygon(pts)
            if t.get('building'):
                if poly.area<26:continue
                q=poly.simplify(1.05,preserve_topology=False)
                if q.is_empty or q.geom_type!='Polygon':continue
                kind=t.get('building')
                height=level(t.get('height')) or ((level(t.get('building:levels')) or 0)*3.1)
                if not height:
                    height={'garage':3,'garages':3,'shed':3,'roof':4,'house':8,'detached':8,'terrace':8,'church':25,'cathedral':36,'industrial':9,'warehouse':9,'school':11,'stadium':23,'retail':9,'apartments':18}.get(kind, 6 if q.area<80 else 11+el.id%7 if q.area<1500 else 10)
                if (kind in ('cathedral','stadium','church') or height>50) and t.get('name'):
                    d['landmarks'].append([round(q.centroid.x),round(q.centroid.y),t.get('name')])
                d['b'].append([max(3,min(85,round(height))),*flatten(list(q.exterior.coords)[:-1])])
            elif poly.area>80:
                for q in [poly.simplify(1.6,preserve_topology=False)]:
                    if not q.is_empty and q.geom_type=='Polygon':d['a'].append([area,*flatten(list(q.exterior.coords)[:-1])])
            continue
    h=(t.get('highway') or '').replace('_link','')
    w=roads.get(h)
    if t.get('railway') in ('rail','tram','light_rail'):w=-2
    if t.get('waterway') in ('river','stream','canal'):w=-16 if t['waterway']=='river' else -5
    if not w or t.get('tunnel')=='yes':continue
    if len(sys.argv)<=3 and w<3 and w>0 and (abs(pts[0][0])>4000 or abs(pts[0][1])>3800):continue
    l=geo.LineString(pts).simplify(1.25,preserve_topology=False)
    if l.length>=5:d['r'].append([w,*flatten(l.coords)])
d['a'].sort(key=lambda q:{5:0,7:1,2:2,1:3,6:4,3:5,4:6}[q[0]])
print({k:len(v) for k,v in d.items()},d['labels'],d['landmarks'])
json.dump(d,open(sys.argv[2],'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
