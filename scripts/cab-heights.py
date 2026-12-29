"""Estimate representative above-ground floors per OSM footprint from Alava graphical cadastre.
Usage: python scripts/cab-heights.py 059_CatastroAlava.zip levels.json [fill.json] (numpy, shapely >=2).
Only footprint geometry and floor counts are retained. The association is valid for this city.json, before filtering.
"""
import json,sys,re,struct,zipfile,collections
import numpy as np
import shapely as sh
f=zipfile.ZipFile(sys.argv[1])
def dbf(name):
 d=f.read(name+'.dbf')
 n,h,w=struct.unpack_from('<IHH',d,4)
 fields=[(d[i:i+11].strip(b'\0').decode(),d[i+16]) for i in range(32,h-1,32)]
 def row(i):
  r={};a=h+i*w+1
  for k,l in fields:r[k]=d[a:a+l].decode('cp1252',errors='ignore').strip();a+=l
  return r
 return n,fields,row

def transform(points):
    # Inverse Transverse Mercator, ETRS89/UTM 30N (GRS80), local map metres.
    x,y=points.T
    a,e,k=6378137.,.00669438002290,.9996
    m=y/(a*k*(1-e/4-3*e**2/64-5*e**3/256))
    t=(1-np.sqrt(1-e))/(1+np.sqrt(1-e))
    p=m+(3*t/2-27*t**3/32)*np.sin(2*m)+(21*t*t/16-55*t**4/32)*np.sin(4*m)+151*t**3/96*np.sin(6*m)+1097*t**4/512*np.sin(8*m)
    v=1-e*np.sin(p)**2
    T=np.tan(p)**2
    C=e/(1-e)*np.cos(p)**2
    D=(x-500000)*np.sqrt(v)/(a*k)
    lat=p-v/(1-e)*np.tan(p)*(D**2/2-(5+3*T+10*C-4*C**2-9*e/(1-e))*D**4/24+(61+90*T+298*C+45*T**2-252*e/(1-e)-3*C**2)*D**6/720)
    lon=(D-(1+2*T+C)*D**3/6+(5-2*C+28*T-3*C**2+8*e/(1-e)+24*T**2)*D**5/120)/np.cos(p)
    return np.column_stack(((np.degrees(lon)-.325)*81740,(42.85-np.degrees(lat))*111100))

roman={v+u:10*i+j for i,v in enumerate(['','X','XX']) for j,u in enumerate(['','I','II','III','IV','V','VI','VII','VIII','IX'])}
n,fields,row=dbf('division_altura')
s=f.read('division_altura.shp')
assert '25830' in f.read('division_altura.prj').decode()
off=100;blocks=[];positions=[];levels=[];parts=[]
while off<len(s):
    num,size=struct.unpack_from('>2i',s,off)
    off+=8
    code=struct.unpack_from('<i',s,off)[0]
    level=max(roman.get(r,0) for r in row(num-1)['DivAlt'].upper().split('+'))
    if code in (5,15,25) and 0<level<26:
        nr,npnt=struct.unpack_from('<ii',s,off+36)
        part=list(struct.unpack_from('<%di'%nr,s,off+44))+[npnt]
        blocks.append(np.frombuffer(s,dtype='<f8',count=2*npnt,offset=off+44+4*nr).reshape(-1,2))
        positions.append(part);levels.append(level)
        r=row(num-1)
        parts.append((r['Poligono'],r['Parcela'],r['Edific']))
    off+=2*size
pts=transform(np.concatenate(blocks))
poly=[];j=0;values=[];ids=[]
for rings,floors,index in zip(positions,levels,parts):
    # Shapefile shells are clockwise. Subtract any interior rings.
    holes=[];outer=[]
    for a,b in zip(rings,rings[1:]):
        if b-a<4:continue
        r=sh.Polygon(pts[j+a:j+b])
        if not r.is_valid:r=r.buffer(0)
        if r.is_empty:continue
        (outer if not outer or not sh.is_ccw(sh.LinearRing(pts[j+a:j+b])) else holes).append(r)
    j+=rings[-1]
    if not outer:continue
    r=sh.union_all(outer) if len(outer)>1 else outer[0]
    if holes:r=sh.difference(r,sh.union_all(holes))
    if r.area>2:poly.append(r);values.append(floors);ids.append(index)
buildings=json.load(open('public/data/city.json'))['b']
bounds=[sh.Polygon(np.reshape(b[1:],(-1,2))).buffer(0) for b in buildings]
idx=sh.STRtree(poly)
a,b=idx.query(bounds,predicate='intersects')
areas=sh.area(sh.intersection(np.take(bounds,a),np.take(poly,b)))
matches=[collections.defaultdict(float) for _ in bounds]
for i,j,A in zip(a,b,areas):matches[i][values[j]]+=A
result=[]
for g,m in zip(bounds,matches):
    # Weight by overlapping area, prefer the principal volume over low annexes.
    ok=[v for v in m if m[v]>max(3,g.area*.13)]
    result.append(max(ok,key=lambda v:m[v]*(1+.17*min(8,v))) if ok and sum(m.values())>g.area*.35 else 0)
print('Rows, polygons, buildings, assigned',n,len(poly),len(result),sum(bool(x) for x in result),collections.Counter(result))
json.dump(result,open(sys.argv[2],'w'))

# Fill genuine footprint gaps only. Split older blocks from the main atlas
# conservatively to avoid duplicating a building, tram or artificial stadium.
if len(sys.argv)>3:
    coverage=np.bincount(b,weights=areas,minlength=len(poly))
    routes=json.load(open('public/data/network.json'))['paths']
    points=set()
    for path in routes:
        for x,z in sh.LineString(np.array(path)[:,:2]).segmentize(12).coords:
            points.add((int(x//10),int(z//10)))
    cells=sh.STRtree(sh.points(np.asarray(list(points))*10+5))
    keep=set(cells.query(poly,predicate='dwithin',distance=93)[0])
    extra=[];groups=collections.defaultdict(list)
    for i,r in enumerate(poly):
        if i not in keep or coverage[i]/r.area>.16 or r.area<12:continue
        x,z=r.centroid.coords[0]
        if max(abs(x+1090)/90,abs(z-1412)/73)<1 or abs(x-2725)+abs(z+1562)<113 or abs(x+172)+abs(z-512)<66:continue
        groups[ids[i],values[i]].append(r)
    for (_,h),polygons in groups.items():
        for r in sh.get_parts(sh.union_all(polygons,grid_size=.1)):
            if r.geom_type!='Polygon' or r.area<37 or (h==1 and r.area<72):continue
            ext=np.asarray(r.simplify(.65).exterior.coords[:-1]).round(1).ravel().tolist()
            if len(ext)>=6:extra.append([h,*ext])
    print('supplementary footprints',len(extra),collections.Counter(x[0] for x in extra).most_common(10))
    json.dump(extra,open(sys.argv[3],'w'),separators=(',',':'))
