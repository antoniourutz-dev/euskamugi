"""Build city service indexes from a local OSM extract. python scripts/services.py pv.osm.pbf
Requires osmium and shapely>=2. Data © OpenStreetMap contributors (ODbL).
"""
import collections
import json
import sys
from pathlib import Path
import osmium as osm
from shapely import LineString, Point, STRtree

source = sys.argv[1]
boxes = {
    'vg': (-2.747, 42.809, -2.61, 42.889),
    'bi': (-3.076, 43.205, -2.842, 43.432),
    'ss': (-2.056, 43.234, -1.760, 43.394),
    'ar': (-2.532, 43.032, -2.451, 43.098),
}
with osm.io.Reader(source) as reader:
    date = reader.header().get('osmosis_replication_timestamp')[:10]
if not date:
    raise ValueError('Falta fecha de replicación del extracto')
types = {'drinking_water':'water', 'toilets':'wc', 'bicycle_parking':'bike',
         'bicycle_repair_station':'repair', 'charging_station':'charge'}
streets = collections.defaultdict(list)
records = collections.defaultdict(list)

def project(v):
    return (round((v.lon + 2.675)*81740), round((42.85-v.lat)*111100))

def city_at(v):
    return next((k for k,(a,b,c,d) in boxes.items() if a<=v.lon<=c and b<=v.lat<=d), None)

def service(t):
    if t.get('access') not in (None, 'yes', 'permissive', 'public', 'designated'):
        return
    if any(t.get(k) == 'yes' for k in ('locked','disused','construction')):
        return
    if t.get('highway') == 'elevator':
        if t.get('indoor') == 'yes' and t.get('access') not in ('yes','public'):
            return
        return 'lift'
    if t.get('parking_space') == 'disabled' or t.get('parking') == 'disabled':
        return 'pmr'
    if t.get('amenity') == 'drinking_water' and t.get('drinking_water') == 'no':
        return
    if t.get('amenity') == 'charging_station' and t.get('motorcar') == 'no':
        return
    return types.get(t.get('amenity'))

objects = (osm.FileProcessor(source).with_locations()
           .with_filter(osm.filter.EntityFilter(osm.osm.WAY | osm.osm.NODE))
           .with_filter(osm.filter.KeyFilter('amenity','highway','parking_space','parking')))
for obj in objects:
    t = obj.tags
    node = obj.is_node()
    if not node and len(obj.nodes)<2:
        continue
    v = obj.location if node else obj.nodes[0].location
    if not v.valid() or not (city:=city_at(v)):
        continue
    if not node and t.get('name') and t.get('highway') in (
        'primary','secondary','tertiary','residential','service','pedestrian',
        'living_street','unclassified','footway','path','steps','cycleway'):
        pts = [project(n.location) for n in obj.nodes if n.location.valid()]
        if len(pts)>1:
            streets[city].append((LineString(pts), t['name']))
    if not (kind:=service(t)):
        continue
    if node:
        x,z = project(v)
    else:
        pts = [project(n.location) for n in obj.nodes if n.location.valid()]
        if len(pts)<2:
            continue
        mid = LineString(pts).centroid
        x,z = round(mid.x), round(mid.y)
    ref = ('n' if node else 'w')+str(obj.id)
    title = t.get('name') or ' '.join(filter(None,[t.get('addr:street'),t.get('addr:housenumber')]))
    chair = {'yes':1, 'limited':2, 'no':-1}.get(t.get('wheelchair'),0)
    fee = {'yes':1, 'no':-1}.get(t.get('fee'),0)
    note = []
    if kind=='charge':
        if t.get('operator'):
            note.append(t['operator'])
        note.extend(label for key,label in (('type2','Tipo 2'),('type2_combo','CCS'),('chademo','CHAdeMO'))
                    if t.get('socket:'+key) not in (None,'0','no'))
    if kind in ('bike','charge') and t.get('capacity','').isdigit():
        note.append(t['capacity']+' plazas')
    if t.get('opening_hours')=='24/7':
        note.append('24 h')
    records[city].append([kind,x,z,ref,title,chair,fee,' · '.join(note)])

for city,rows in records.items():
    roads,names = zip(*streets[city])
    index = STRtree(roads)
    clean = []
    seen = collections.defaultdict(list)
    for row in sorted(rows,key=lambda r:(-sum(bool(f) for f in r[4:]), r[3])):
        kind,x,z,ref,title = row[:5]
        if any((x-a)**2+(z-b)**2<=4 for a,b in seen[kind]):
            continue
        seen[kind].append((x,z))
        if not title:
            pt = Point(x,z)
            i = index.nearest(pt)
            if pt.distance(roads[i])<=80:
                row[4]='Junto a '+names[i]
        while not row[-1]:
            row.pop()
        clean.append(row)
    data = {'asOf':date, 'source':'© OpenStreetMap contributors · ODbL 1.0', 'rows':sorted(clean)}
    Path(f'public/data/services-{city}.json').write_text(
        json.dumps(data, ensure_ascii=False, separators=(',',':'))+'\n',encoding='utf-8')
    print(city, len(clean), collections.Counter(r[0] for r in clean))
