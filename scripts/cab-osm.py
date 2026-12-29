"""Extract only public streetscape geometry from the regional OSM PBF. The intermediate file stays out of public/."""
import sys,json,osmium as osm
def xy(loc):
    return round((loc.lon+2.675)*81740,2),round((42.85-loc.lat)*111100,2)
def extract(src,dest):
    with osm.io.Reader(src) as f: stamp=f.header().get('osmosis_replication_timestamp')
    keys='building building:part railway highway natural public_transport amenity barrier junction leisure shop landuse man_made place tourism historic waterway crossing'.split()
    attrs=set(keys+'name name:es name:eu name:fr building:levels height building:colour building:material roof:colour roof:shape roof:material roof:levels lanes lanes:bus lanes:psv busway surface width est_width oneway sidewalk cycleway cycleway:left cycleway:right cycleway:both access bus foot motor_vehicle vehicle bridge tunnel crossing:markings traffic_signals direction crossing:island ref local_ref shelter bench tactile_paving lit operator network species leaf_type leaf_cycle layer level area gauge electrified covered min_height location'.split())
    nodes=[];ways=[]
    stream=osm.FileProcessor(src).with_locations().with_filter(osm.filter.EntityFilter(osm.osm.WAY|osm.osm.NODE)).with_filter(osm.filter.KeyFilter(*keys))
    for el in stream:
        node=el.is_node()
        if not node and len(el.nodes)<2:continue
        pos=el.location if node else el.nodes[0].location
        if not pos.valid():continue
        x,z=xy(pos)
        if not (-6400<x<5800 and -5200<z<4900 or -7400<x<-4220 and 2800<z<6200):continue
        t={p.k:p.v for p in el.tags if p.k in attrs}
        if node:
            if not (t.get('highway') or t.get('railway') or t.get('public_transport') or t.get('natural')=='tree' or t.get('shop') or t.get('amenity') in ('bench','shelter','cafe','pharmacy','bicycle_parking','restaurant','fountain')):continue
            nodes.append([x,z,t])
        else:
            pts=[xy(n.location) for n in el.nodes if n.location.valid()]
            if len(pts)>1:ways.append([pts,t])
    print(stamp,len(nodes),len(ways))
    with open(dest,'w',encoding='utf8') as f:json.dump([stamp,nodes,ways],f,ensure_ascii=False,separators=(',',':'))
if __name__=='__main__':extract(*sys.argv[1:])
