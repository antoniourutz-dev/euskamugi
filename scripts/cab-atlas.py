"""Build the cab's local street atlas. Python 3, Shapely 2.1, numpy.
python scripts/cab-atlas.py <extract.json> <levels.json> public/data/cab22.json <fill.json>
Coordinates in the output are decimetres in the city frame, delta coded per way.
No personal, ownership or contact information is retained.
"""
import json,sys,math,heapq,collections,gzip
import numpy as np
import shapely as sh

stamp,nodes,ways=json.load(open(sys.argv[1],encoding='utf8'))
net=json.load(open('public/data/network.json',encoding='utf8'))
city=json.load(open('public/data/city.json',encoding='utf8'))
floors=json.load(open(sys.argv[2]))
assert len(floors)==len(city['b'])
def number(v,default):
    try:return float(v.split()[0].replace(',','.'))
    except:return default
def q(v):return round(v*10)
def encode(points):
    out=[];x=z=0
    for a,b in points:
        u,v=q(a),q(b)
        if not out or u!=x or v!=z:out.extend([u-x,v-z])
        x,z=u,v
    return out
def key(a):return tuple(q(v) for v in a)
def title(t):
    return t.get('name:es') or t.get('name') or ''
def at(p,d):
    return np.array([np.interp(d,p[:,2],p[:,i]) for i in [0,1]])
def unit(a,b):
    x,z=b[0]-a[0],b[1]-a[1]
    d=max(.001,math.hypot(x,z))
    return x/d,z/d
def spoke(p,d,delta=13):
    return unit(at(p,d-delta),at(p,d+delta))

# 1 regular street, 2 BEI or dedicated bus lane, 3 tram, 4 cycleway, 5 pedestrian,
# 6 footway, 7 railway, 8 tram platform, 9 bus platform, 10 plaza, 11/12 grass/water.
def describe(t):
    r=t.get('railway');h=t.get('highway','')
    if r=='platform' or h=='platform':return (8 if r=='platform' else 9,0,0,0)
    if t.get('location')=='underground':return
    if r in ('tram','rail'):return (3 if r=='tram' else 7,3,1,0)
    if h=='cycleway':return (4,number(t.get('width'),2.35),1,0)
    if h in ('path','footway','steps','pedestrian') and t.get('bus') not in ('yes','designated'):
        return (10 if t.get('area')=='yes' else 5 if h=='pedestrian' else 6,5 if h=='pedestrian' else 1.65,0,0)
    if h not in ('residential','service','living_street','unclassified','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','trunk','trunk_link','busway','pedestrian'):return
    if t.get('access')=='private' or t.get('area')=='yes':return
    oneway=t.get('oneway') in ('yes','1','-1') or t.get('junction')=='roundabout'
    lanes=min(5,max(1,int(number(t.get('lanes'),1 if oneway or h=='service' else 2))))
    w=number(t.get('width'),lanes*(3.28 if h=='busway' else 3.08) if lanes>1 else (3.45 if h=='busway' else 3.85))
    flags=32*(t.get('tunnel')=='yes')+int(oneway)+2*(h=='service')+4*(h=='living_street')+8*(t.get('junction')=='roundabout')+16*(t.get('busway')=='lane' or 'lanes:bus' in t)
    return 2 if h=='busway' else 1,min(19,max(2.6,w)),lanes,flags
objects=[]
for pts,t in ways:
    info=describe(t)
    if not info:continue
    if t.get('oneway')=='-1':pts=pts[::-1]
    line=sh.LineString(pts)
    if line.length<.28:continue
    objects.append((*info,title(t),line))
# Directed network. Use every shared OSM vertex, also splitting long straight edges
# for matching to the correct side at a GTFS stop. Costs favour agreement with
# the service shape over a shortest path or a naive nearest segment.
graphs=[collections.defaultdict(list),collections.defaultdict(list)]
for k,w,lanes,flags,name,line in objects:
    if k>3:continue
    graph=graphs[int(k==3)]
    vertices=list(line.segmentize(7).coords)
    shift=0 if k==3 or lanes<2 else max(0,(w-w/lanes)*.5)
    for a,b in zip(vertices,vertices[1:]):
        if math.dist(a,b)<.02:continue
        for reverse in [False,True]:
            if reverse and flags&1:continue
            u,v=(b,a) if reverse else (a,b)
            dx,dz=unit(u,v)
            graph[u].append((v,math.dist(u,v),dx,dz,shift,k,flags,reverse))
spatial=[]
for graph in graphs:
    pts=list(graph);spatial.append((pts,sh.STRtree(sh.points(pts))))
platform_nodes=[(x,z) for x,z,t in nodes if t.get('railway')=='tram_stop']
def anchor(p,d,stop,tram,bei):
    x,z=at(p,d);tx,tz=spoke(p,d)
    pts,index=spatial[tram]
    sx,sz=stop['x'],stop['z']
    if math.hypot(sx-x,sz-z)>45:sx,sz=x,z
    if tram:
        choices=[u for u in platform_nodes if u in graphs[1] and math.dist(u,(x,z))<105]
        if choices:return max(choices,key=lambda a:-(a[0]-x)*tz+(a[1]-z)*tx)
    options=[]
    for i in index.query(sh.Point(x,z),predicate='dwithin',distance=46):
        u=pts[i]
        for v,L,dx,dz,shift,k,flags,rev in graphs[tram][u]:
            a,b=u[0]-dz*shift,u[1]+dx*shift
            if tram:
                # The two TG shapes usually share the central axis.
                error=math.hypot((a-x)+tz*1.6,(b-z)-tx*1.6)
                score=error+max(0,1-dx*tx-dz*tz)*14+rev*1.8
            else:
                r=(a-sx)*dz-(b-sz)*dx
                error=math.hypot(a-sx-dz*2.7,b-sz+dx*2.7)
                score=.35*math.hypot(a-x,b-z)+error+max(0,1-dx*tx-dz*tz)*11+bool(flags&2)*15+max(0,-r)*1.5+(k!=2)*bei*14
            options.append((score,u))
    return min(options)[1] if options else None
def connect(start,end,shape,tram,bei):
    if not start or not end or start==end:return
    cachekey=start,end,tram,bei,tuple(key(p) for p in list(shape.coords)[::5])
    if cachekey in cache:return cache[cachekey]
    graph=graphs[tram];prev={};cost={start:0};queue=[(0,start)]
    # Distance lookup along the corridor, not just at the two stops.
    pts,index=spatial[tram]
    nearby=index.query(shape,predicate='dwithin',distance=125 if bei or tram else 80)
    errors=dict(zip((pts[i] for i in nearby),sh.distance(shape,index.geometries[nearby])))
    while queue:
        score,u=heapq.heappop(queue)
        if score>cost[u]:continue
        if u==end:break
        for edge in graph[u]:
            v,L,dx,dz,shift,k,flags,rev=edge
            if v not in errors:continue
            gap=errors[v]
            penalty=(rev*.17 if tram else (0 if bei or k!=2 else .5)+bool(flags&2)*1.7)
            if bei and k!=2:penalty+=1.9
            value=score+L*(1+penalty+min(4,gap/(44 if bei else 14)))
            if value<cost.get(v,1e15):
                prev[v]=(u,edge);cost[v]=value;heapq.heappush(queue,(value,v))
    if end not in prev:
        if tram or bei:print('no path',start,end,shape.length)
        return
    edges=[];u=end
    while u!=start:
        u,edge=prev[u];edges.append((u,edge))
    edges.reverse()
    arr=[];last=None
    for u,(v,L,dx,dz,shift,*_) in edges:
        delta=(-dz*shift,dx*shift)
        arr.append([u[i]+(delta[i]+last[i])/2 if last else u[i]+delta[i] for i in (0,1)])
        last=delta
    arr.append([end[i]+last[i] for i in (0,1)])
    line=sh.LineString(arr)
    if line.length>shape.length*(1.22 if tram else 1.39)+18 or line.length<shape.length*.68:
        if tram or bei:print('length',start,end,shape.length,line.length)
        return
    cache[cachekey]=line.simplify(.12 if tram else .42,preserve_topology=False)
    return cache[cachekey]
cache={};variants={};tracks={};full=[];stats=collections.Counter()
# Each leg is parameterised by the original GTFS distance, preserving stop
# times, detours and live progress. Identical route variants share one path.
for pi,points in enumerate(net['paths']):
    ref=str(points)
    if ref in variants:
        tracks[pi]=variants[ref];continue
    variants[ref]=pi
    patterns=[a for a in net['patterns'] if a['pi']==pi]
    if not patterns:continue
    pat=max(patterns,key=lambda t:len(t['points']))
    p=np.asarray(points)
    tram=pat['k'] in ('TG1','TG2');bei=pat['k'] in ('A','B')
    stops=[(max(0,min(s[1],p[-1,2])),net['stops'][s[0]]) for s in pat['points']]
    anchors=[anchor(p,d,s,tram,bei) for d,s in stops]
    part=[];segments=[];good=0
    for j,((a,sa),(b,sb)) in enumerate(zip(stops,stops[1:])):
        if b<=a:continue
        pts=np.vstack([at(p,a),p[(p[:,2]>a)&(p[:,2]<b),:2],at(p,b)])
        raw=sh.LineString(pts)
        result=connect(anchors[j],anchors[j+1],raw,tram,bei)
        if result is not None:
            good+=1;line=result
        else:line=raw.simplify(.45)
        if line.length<=.1:continue
        xy=list(line.coords)
        if part:
            xy[0]=part[-1]=[(u+v)/2 for u,v in zip(part[-1],xy[0])]
        part.extend(xy[1:] if part else xy)
        segments.extend([q(b),len(part)-1,int(result is not None)])
    if len(part)<2:continue
    tracks[pi]=[q(stops[0][0]),segments,encode(part)]
    full.append(sh.LineString(part))
    cat='tram' if tram else 'bei' if bei else 'bus'
    stats[cat]+=good;stats[cat+'Total']+=len(segments)//3
    if tram or bei:print('path',pi,pat['k'],good,len(segments)//3,flush=True)
print('matched',stats,flush=True)


# Retain a narrow band around the actual route network only.
mask=set()
for line in full:
    for x,z in line.segmentize(9).coords:mask.add((int(x//10),int(z//10)))
tiles=sh.STRtree(sh.points(np.asarray(list(mask))*10+5))
def near(geoms,r):
    return set(tiles.query(geoms,predicate='dwithin',distance=r)[0])
keep=near([o[-1] for o in objects],65)
names={'':0};road=[];counts=collections.Counter()
for i,(k,w,lanes,flags,name,line) in enumerate(objects):
    if i not in keep:continue
    xy=encode(line.simplify(.11 if k in (3,8,9) else .34,preserve_topology=k>7).coords)
    if len(xy)<4:continue
    road.append([k,q(w),lanes,flags,names.setdefault(name,len(names)) if k<=2 or k==5 else 0,*xy])
    counts[k]+=1
road.sort(key=lambda r:(r[0],r[6],r[5]))
tree=[];assets=[];shops=[];places=[]
keep=near(sh.points([(x,z) for x,z,t in nodes]),47)
for i,(x,z,t) in enumerate(nodes):
    if i not in keep:continue
    h=t.get('highway');a=t.get('amenity');r=t.get('railway')
    if t.get('natural')=='tree':
        tree.append((round(x*2),round(z*2)));continue
    k=0;feature=0
    if h in ('crossing','traffic_signals') or r=='tram_crossing':
        k=1 if h=='crossing' else 2 if h=='traffic_signals' else 3
        feature=int(t.get('crossing')=='traffic_signals')+2*int(t.get('crossing:markings')=='no' or t.get('crossing')=='unmarked')
    elif h=='street_lamp':k=4
    elif h=='bus_stop':
        k=5;feature={'yes':1,'no':2}.get(t.get('shelter'),0)+4*int(t.get('bench')=='yes')
    elif a=='bench':k=6
    elif a=='bicycle_parking':k=7
    elif t.get('shop') or a in ('pharmacy','cafe','restaurant'):
        name=title(t)
        if name and len(name)<42:shops.append([q(x),q(z),name,int(a=='pharmacy')])
    if k:assets.append([k,q(x),q(z),feature])
tree.sort(key=lambda p:(p[0]//100,p[1]//100,p[0],p[1]))
trees=[];u=v=0
for x,z in tree:trees.extend([x-u,z-v]);u,v=x,z
for xy,t in ways:
    if 'building' not in t or not title(t):continue
    if len(xy)<4:continue
    pos=sh.Polygon(xy).centroid
    if len(tiles.query(pos,predicate='dwithin',distance=105)) and (t['building'] in ('school','church','university','government','public','hospital','sports_centre','cathedral','train_station') or t.get('amenity') in ('theatre','university','arts_centre','library','hospital','school') or t.get('tourism')=='museum' or t.get('historic') or 'Europa' in title(t)):
        places.append([q(pos.x),q(pos.y),title(t)])
gaps=[]
if len(sys.argv)>4:
    for row in json.load(open(sys.argv[4])):
        xy=encode(zip(row[1::2],row[2::2]))
        if len(xy)>=6:gaps.append([row[0],*xy])
print('ways',counts,'trees',len(tree),'points',collections.Counter(a[0] for a in assets),'shops',len(shops),'places',len(places))
signatures=[[len(p),q(p[0][0]),q(p[0][1]),q(p[-1][2]),q(p[len(p)//2][0]),q(p[len(p)//2][1])] for p in net['paths']]
out=dict(version=22,osm=stamp,gaps=gaps,signature=signatures,levels=floors,paths=tracks,roads=road,names=list(names),trees=trees,props=assets,shops=shops,places=places,matched=stats)
with open(sys.argv[3],'w',encoding='utf8') as f:json.dump(out,f,ensure_ascii=False,separators=(',',':'))
print('gzip',len(gzip.compress(open(sys.argv[3],'rb').read())),[(k,len(gzip.compress(json.dumps(v).encode()))) for k,v in out.items()])
