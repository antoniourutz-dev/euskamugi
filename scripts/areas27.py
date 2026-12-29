"""Regional meshes and walking graphs © OpenStreetMap contributors (ODbL).
Run with a directory containing euskadi.osm.pbf. Reuse unchanged intermediate extracts only.
"""
import json,gzip,sys,subprocess
from pathlib import Path
import osmium as osm
import shapely as sh
src=Path(sys.argv[1])
dest=Path('public/data')
boxes={'bi':[-3.076,43.205,-2.842,43.432],'ss':[-2.056,43.234,-1.760,43.394]}
def xy(lon,lat):return round((lon+2.675)*81740),round((42.85-lat)*111100)
def flat(p):return [round(n) for t in p for n in t]
def doc(obj):return json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()
def coastlines():
 coast=[];beach=[]
 for w in osm.FileProcessor(src/'euskadi.osm.pbf').with_locations().with_filter(osm.filter.EntityFilter(osm.osm.WAY)).with_filter(osm.filter.TagFilter(('natural','coastline'),('natural','beach'))):
  p=[xy(n.lon,n.lat) for n in w.nodes if n.location.valid()]
  if len(p)<2:continue
  if w.tags.get('natural')=='coastline':coast.append(sh.LineString(p))
  elif p[0]==p[-1]:beach.append([8,*flat(sh.LineString(p).simplify(2.4).coords)])
 parts=sorted(sh.get_parts(sh.line_merge(sh.MultiLineString(coast))),key=lambda a:-a.length)
 return [list(p.simplify(1.7).coords) for p in parts if p.length>80],beach
coasts,beach=coastlines()
def put(name,b):
 (dest/name).write_bytes(b)
 print(name,len(b),len(gzip.compress(b)),flush=True)
def n(v):
 v=int(v);v=v*2 if v>=0 else -v*2-1
 while v>127:
  buf.append(128+(v&127));v>>=7
 buf.append(v)
def group(rows):
 n(len(rows));x=z=0
 for p in rows:
  n(p[0]);n(len(p)//2);n(p[1]-x);n(p[2]-z)
  x,z=p[1:3]
  for i in range(3,len(p)):n(p[i]-p[i-2])
def morton(p):
 def spread(x):
  x=(x|(x<<8))&0x00ff00ff;x=(x|(x<<4))&0x0f0f0f0f
  x=(x|(x<<2))&0x33333333;return (x|(x<<1))&0x55555555
 return spread((p[1]//16)&65535)+(spread((p[2]//16)&65535)<<1)
for c,bounds in boxes.items():
 folder=src/c;folder.mkdir(exist_ok=True)
 for script,target,out in [('city',folder/'city.json',folder/'city.json'),('streets',folder,folder/'streets.json')]:
  if not out.exists():subprocess.run([sys.executable,'scripts/'+script+'.py',str(src/'euskadi.osm.pbf'),str(target),*map(str,bounds)],stdout=(folder/(script+'.log')).open('w'),check=True)
 city=json.loads((folder/'city.json').read_text())
 west,south,east,north=bounds
 x0,z0=xy(west,north);x1,z1=xy(east,south)
 main=coasts[0]
 if main[0][0]<main[-1][0]:main=main[::-1]
 loc=[i for i,(x,z) in enumerate(main) if x0-2300<x<x1+2300]
 path=main[min(loc):max(loc)+1]
 shore=[[4,round(path[0][0]),z0-9000,*flat(path),round(path[-1][0]),z0-9000]]
 shore.extend([[2,*flat(p)] for p in coasts[1:] if p[0]==p[-1] and x0<p[0][0]<x1 and z0<p[0][1]<z1])
 shore.extend([p for p in beach if x0<p[1]<x1 and z0<p[2]<z1])
 buf=bytearray()
 for k in ['b','r','a']:
  rows=city[k]
  rows.sort(key=lambda p:(p[0] if k=='a' else 0,morton(p)))
  group(rows)
 group(shore)
 buf.extend(doc([city['labels'],city['landmarks']]))
 put('model-'+c+'.bin',buf)
 put('search-'+c+'.json',(folder/'places.json').read_bytes())
 d=json.loads((folder/'streets.json').read_text())
 buf=bytearray();nodes=d['nodes'];edges=d['edges'];n(len(nodes)//2);x=z=0
 for i in range(0,len(nodes),2):
  n(nodes[i]-x);n(nodes[i+1]-z);x,z=nodes[i:i+2]
 n(len(edges)//4);u=s=0
 for i in range(0,len(edges),4):
  a,b,f,j=edges[i:i+4]
  n(a-u);n(b-a);n((f&73)|((1 if j!=s else 0)<<1))
  if s!=j:n(j-s)
  u,s=a,j
 buf.extend(doc(d['names']))
 put('walk-'+c+'.bin',buf)

