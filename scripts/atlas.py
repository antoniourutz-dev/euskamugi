"""Regional map. Run python scripts/atlas.py DIR with geodata and GTFS from README.
Outputs simplified transport paths only, no individual vehicle or camera data.
Python: osmium, shapely 2, numpy, scipy. © OpenStreetMap contributors (ODbL).
Rail geometry © Administrador de infraestructuras ferroviarias.
"""
import json,csv,io,zipfile,sys,gzip,math,collections
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
import shapely as sh
import osmium
src=Path(sys.argv[1])
root=Path('public/data')
scale=np.array([81740.,111100.])
base=np.array([-2.675,42.85])
vec=lambda ps:(np.asarray(ps)-base)*scale
def ref(op):
 d=json.loads((root/f'regional-{op}.json').read_text())
 stops={k:[p['x'],-p['z']] for k,p in d['stops'].items()}
 pairs=set((p[i][0],p[i+1][0]) for m,p in d['patterns'] for i in range(len(p)-1))
 return d,stops,pairs
def compact(points,eps=32):
 if len(points)<2:return []
 line=sh.LineString(points).simplify(eps,preserve_topology=False)
 coords=np.rint(np.array(line.coords)/10).astype(int)
 return np.diff(coords,axis=0,prepend=[[0,0]]).flatten().tolist()

class Roads(osmium.SimpleHandler):
 def __init__(self):
  super().__init__()
  self.ids={};self.points=[];self.edges=[];self.main=[];self.coast=[]
 def way(self,w):
  kind=w.tags.get('highway')
  if not kind:
   if w.tags.get('natural')=='coastline':
    line=vec([(n.lon,n.lat) for n in w.nodes if n.location.valid()])
    if len(line)>1:self.coast.append(sh.LineString(line))
   return
  name=kind.replace('_link','')
  speed={'motorway':100,'trunk':88,'primary':68,'secondary':54,'tertiary':37,'unclassified':27,'residential':23,'service':13,'busway':35,'living_street':12}.get(name)
  if not speed or w.tags.get('access')=='private':return
  pts=[(n.ref,n.lon,n.lat) for n in w.nodes if n.location.valid()]
  if len(pts)<2:return
  if kind=='motorway':self.main.append(sh.LineString(vec([(x,y) for _,x,y in pts])))
  if max(x for _,x,y in pts)<-3.22 or min(x for _,x,y in pts)>-2.53 or max(y for _,x,y in pts)<42.80:return
  if '_link' in kind:speed=min(speed,45)
  one=w.tags.get('oneway') in ('yes','1','true','-1') or (kind=='motorway' and w.tags.get('oneway')!='no') or w.tags.get('junction')=='roundabout'
  if w.tags.get('oneway')=='-1':pts.reverse()
  last=None
  for k,x,y in pts:
   idx=self.ids.get(k)
   if idx is None:
    idx=len(self.points);self.ids[k]=idx;self.points.append(((x+2.675)*81740,(y-42.85)*111100))
   if last is not None and last!=idx:
    dist=math.dist(self.points[last],self.points[idx])
    self.edges.append((last,idx,dist/speed))
    if not one:self.edges.append((idx,last,dist/speed))
   last=idx
def simplifyLines(lines,eps,minimum):
 return [compact(line.coords,eps) for line in sh.get_parts(sh.line_merge(sh.MultiLineString(lines))) if line.length>minimum]
def roadNetwork():
 path=src/'roads.npz'
 if not path.exists():
  roads=Roads();roads.apply_file(str(src/'euskadi.osm.pbf'),locations=True,idx='flex_mem')
  np.savez(path,pts=np.array(roads.points),edges=np.array(roads.edges))
  (src/'background.json').write_text(json.dumps({'roads':simplifyLines(roads.main,280,1400),'coast':simplifyLines(roads.coast,120,680)}))
 source=np.load(path)
 pts=source['pts'];a,b,w=source['edges'].T
 graph=csr_matrix((w,(a.astype(int),b.astype(int))),shape=(len(pts),len(pts)))
 return pts,graph
def route(graph,pts,stops,pairs,limit,reverse=False):
 nearest=cKDTree(pts)
 nodes={k:nearest.query(p) for k,p in stops.items()}
 out={};miss=[];long=[]
 for a in sorted(set(i for i,j in pairs)):
  d1,u=nodes[a]
  dist,prev=dijkstra(graph,directed=True,indices=u,return_predecessors=True)
  for i,b in sorted(pairs):
   if i!=a:continue
   if reverse and b+':'+a in out:continue
   d2,v=nodes[b];key=a+':'+b
   if not math.isfinite(dist[v]) or max(d1,d2)>limit:
    miss.append(key);continue
   path=[v]
   while v!=u:
    v=prev[v];path.append(v)
   p=pts[path[::-1]]
   length=np.linalg.norm(np.diff(p,axis=0),axis=1).sum()
   if length>2.65*math.dist(stops[a],stops[b])+2500:long.append((key,round(length)))
   out[key]=compact(p,30 if reverse else 21)
 print(len(out),'paths, missing',len(miss),miss[:16],'detours',long[:16],flush=True)
 return out
def motorway():
 _,stops,pairs=ref('la_union')
 pts,graph=roadNetwork()
 print('OSM graph',len(pts),flush=True)
 return route(graph,pts,stops,pairs,400)
if __name__=='__main__' and 'roads' in sys.argv:
 (src/'routes1.json').write_text(json.dumps(motorway()))
 sys.exit(0)
def rail():
 _,stops,pairs=ref('rail')
 pts=[];edges=[];deps={};features=json.loads((src/'tracks.geojson').read_text())['features']
 for f in features:
  prop=f['properties'];coords=vec(f['geometry']['coordinates'])
  if len(coords)<2:continue
  start=len(pts)
  for a,b in zip(coords,coords[1:]):
   n=max(1,math.ceil(math.dist(a,b)/170))
   for j in range(n):pts.append(a+(b-a)*j/n)
  pts.append(coords[-1]);end=len(pts)-1
  for i in range(start,end):edges.append((i,i+1,math.dist(pts[i],pts[i+1])))
  for code,k in [(prop['DEPORIGEN'],start),(prop['DEPDESTINO'],end)]:
   if not code:continue
   if code in deps and math.dist(pts[k],pts[deps[code]])<2000:edges.append((deps[code],k,math.dist(pts[k],pts[deps[code]])))
   else:deps[code]=k
 pts=np.array(pts)
 # Geometric junctions where an ADIF line changes ID or gauge at a station.
 tree=cKDTree(pts)
 for i in deps.values():
  for j in tree.query_ball_point(pts[i],120):
   if j!=i:edges.append((i,j,math.dist(pts[i],pts[j])+40))
 a,b,w=np.array(edges).T
 net=csr_matrix((w,(a.astype(int),b.astype(int))),shape=(len(pts),len(pts)))
 net=net+net.T
 print('Rail graph',len(pts),[(id,round(tree.query(p)[0])) for id,p in stops.items() if tree.query(p)[0]>500])
 return route(net,pts,stops,pairs,1100,True)

def gtfs(op):
 d,stops,pairs=ref(op)
 with zipfile.ZipFile(src/f'gtfs_{op}.zip') as z:
  def load(name):return csv.DictReader(io.TextIOWrapper(z.open(name+'.txt'),encoding='utf-8-sig'))
  trips={t['trip_id']:t['shape_id'] for t in load('trips')}
  coords=collections.defaultdict(list)
  for s in load('shapes'):
   coords[s['shape_id']].append((int(s['shape_pt_sequence']),float(s['shape_pt_lon']),float(s['shape_pt_lat'])))
  lines={s:np.array(vec([(x,y) for _,x,y in sorted(a)])) for s,a in coords.items()}
  seen=set();out={}
  for trip,mask,offset,p in d['trips']:
   shape=trips.get(trip)
   if not shape or (p,shape) in seen:continue
   seen.add((p,shape));pts=lines[shape]
   ids=[s[0] for s in d['patterns'][p][1]]
   prev=0
   for a,b in zip(ids,ids[1:]):
    i=prev+int(np.argmin(np.linalg.norm(pts[prev:]-stops[a],axis=1)))
    j=i+int(np.argmin(np.linalg.norm(pts[i:]-stops[b],axis=1)))
    if i<j and max(math.dist(pts[i],stops[a]),math.dist(pts[j],stops[b]))<350:
     key=a+':'+b
     if key not in out:out[key]=compact(pts[i:j+1],22)
     prev=j
  print(op,len(pairs),len(out),[a+':'+b for a,b in pairs if a+':'+b not in out][:12])
  return out
if __name__=='__main__':
 atlas={'rail':rail(),'pesa':gtfs('pesa'),'alavabus':gtfs('alavabus')}
 if (src/'routes1.json').exists():
  atlas['la_union']=json.loads((src/'routes1.json').read_text())
 else:atlas['la_union']=motorway()
 atlas.update(json.loads((src/'background.json').read_text()))
 for key,val in atlas.items():print(key,len(gzip.compress(json.dumps(val).encode())))
 out=json.dumps(atlas,separators=(',',':'))
 (root/'atlas25.json').write_text(out)
 print('Atlas',len(out),len(gzip.compress(out.encode())))

