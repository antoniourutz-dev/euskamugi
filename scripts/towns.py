"""Regional street graphs and simplified city meshes, OSM © OpenStreetMap contributors."""
import sys,json,subprocess,gzip
from pathlib import Path
src=Path(sys.argv[1])
# The metropolitan models for bi and ss are built by areas27.py.
towns={'ar':[-2.532,43.032,-2.451,43.098]}
def put(city,name,d):
 s=json.dumps(d,ensure_ascii=False,separators=(',',':'))
 Path('public/data/'+name+'-'+city+'.json').write_text(s)
 print(city,name,len(s),len(gzip.compress(s.encode())),flush=True)
def delta(pairs):
 out=[];a=b=0
 for x,z in zip(pairs[::2],pairs[1::2]):
  out.extend([x-a,z-b]);a=x;b=z
 return out
for city,bounds in towns.items():
 folder=src/city
 folder.mkdir(exist_ok=True)
 def run(script,out):
  subprocess.run([sys.executable,'scripts/'+script+'.py',str(src/'euskadi.osm.pbf'),str(out),*map(str,bounds)],stdout=(folder/(script+'.log')).open('w'),check=True)
 if not (folder/'streets.json').exists():run('streets',folder)
 g=json.loads((folder/'streets.json').read_text())
 edges=g['edges'];u=0
 for i in range(0,len(edges),4):
  a,b,f,s=edges[i:i+4]
  edges[i:i+4]=[a-u,b-a,f&73,s];u=a
 put(city,'walk',[delta(g['nodes']),edges,g['names']])
 put(city,'search',json.loads((folder/'places.json').read_text()))
 if not (folder/'city.json').exists():run('city',folder/'city.json')
 d=json.loads((folder/'city.json').read_text())
 # Keep only useful polygons and main roads in the regional view.
 for k in ('a','r','b'):
  if k=='r':d[k]=[p for p in d[k] if p[0]>=5 or p[0]<0]
  lastX=lastZ=0
  for p in d[k]:
   a,b=p[1:3];p[1:]=delta(p[1:]);p[1]-=lastX;p[2]-=lastZ;lastX=a;lastZ=b
 put(city,'model',d)
