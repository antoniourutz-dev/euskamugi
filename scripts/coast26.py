"""High resolution coast and beach outlines of Donostia, OSM © OpenStreetMap contributors."""
import json, sys
from pathlib import Path
import osmium as osm
import shapely as sh
src=Path(sys.argv[1])
def xy(node): return (round((node.lon+2.675)*81740),round((42.85-node.lat)*111100))
def outline(geom):return [round(n) for xy in geom.simplify(2.4).coords for n in xy]
coast=[];beach=[]
origin=(56393,-52385)
for w in osm.FileProcessor(src/'euskadi.osm.pbf').with_locations().with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.TagFilter(('natural','coastline'),('natural','beach'))):
 coords=[xy(n) for n in w.nodes if n.location.valid()]
 if len(coords)<2 or min(x for x,z in coords)>69000 or max(x for x,z in coords)<43000:continue
 if w.tags.get('natural')=='coastline':coast.append(sh.LineString(coords))
 elif coords[0]==coords[-1] and any(abs(z-origin[1])<4500 for x,z in coords):beach.append([8,*outline(sh.LineString(coords))])
parts=sorted(sh.get_parts(sh.line_merge(sh.MultiLineString(coast))),key=lambda a:-a.length)
main=max(parts,key=lambda p: max(x for x,z in p.coords)-min(x for x,z in p.coords))
line=list(main.coords)
if line[0][0]<line[-1][0]:line.reverse()
assert line[0][0]>63700 and line[-1][0]<49200
water=[4,74000,-76000,*outline(sh.LineString(line)),41000,-76000]
islands=[[2,*outline(p)] for p in parts if p.is_ring and p.length>120 and abs(p.centroid.x-origin[0])<7800]
dest=Path('public/data/model-ss.json')
model=json.loads(dest.read_text())
model['shore']=[water,*islands,*beach]
dest.write_text(json.dumps(model,ensure_ascii=False,separators=(',',':')))
print(len(water)//2,'shore points',len(beach),'beaches',len(islands),'islands')
