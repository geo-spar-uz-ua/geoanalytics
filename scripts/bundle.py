# Збирає пакет відкритих шарів (тільки OpenStreetMap, без даних компанії) для одного квадрата карти.
# make_bundle(d, bbox, origin, name, src, core): d — шари з extract.py, уже відібрані для квадрата з запасом;
# bbox — межі квадрата з запасом; origin — спільна точка відліку координат для всіх квадратів; core — сам квадрат.
import json, math, collections, statistics
import numpy as np, h3
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

def make_bundle(d, BBOX, ORIGIN, CITY, SRC, CORE, POP=None, POPMETA=None):
    # POP: {клітинка H3 рівня 10: жителів} з WorldPop для квадрата (оцінка моделі); None — населення немає
    OX,OY=ORIGIN
    LAT0=(BBOX[1]+BBOX[3])/2; LON0=(BBOX[0]+BBOX[2])/2; KX=111320*math.cos(math.radians(LAT0)); KY=110540
    def xy(lon,lat): return ((lon-LON0)*KX,(lat-LAT0)*KY)
    def q(lon,lat): return [round((lon-OX)*1e5), round((lat-OY)*1e5)]

    # ---- walking graph (largest component), coords quantized to 1e-5 deg
    BAD={'motorway','motorway_link','construction','proposed','raceway','bus_guideway','corridor','elevator'}
    coord={}; adj=collections.defaultdict(set)
    for r in d['roads']:
        if r['h'] in BAD or r['foot']=='no' or r['access'] in ('private','no'): continue
        ns,pts=r['nodes'],r['pts']
        if len(ns)!=len(pts): continue
        for i,(n,p) in enumerate(zip(ns,pts)):
            coord[n]=p
            if i and ns[i-1]!=n: adj[n].add(ns[i-1]); adj[ns[i-1]].add(n)
    seen={}; comp=0
    for n in coord:
        if n in seen: continue
        st=[n]; seen[n]=comp
        while st:
            u=st.pop()
            for v in adj[u]:
                if v not in seen: seen[v]=comp; st.append(v)
        comp+=1
    if not seen: return None  # у квадраті немає вулиць
    big=collections.Counter(seen.values()).most_common(1)[0][0]
    keep=[n for n in coord if seen[n]==big]
    # contract degree-2 nodes into polyline-free edges with exact length
    deg={n:len(adj[n]) for n in keep}
    def L(a,b):
        ax,ay=xy(*coord[a]); bx,by=xy(*coord[b]); return math.hypot(ax-bx,ay-by)
    junction=set(n for n in keep if deg[n]!=2)
    idx={}; nodes=[]
    def nid(n):
        if n not in idx: idx[n]=len(nodes)//2; nodes.extend(q(*coord[n]))
        return idx[n]
    edges=[]; done=set()
    for s in junction:
        for nb in adj[s]:
            if (s,nb) in done: continue
            length=L(s,nb); prev,cur=s,nb; done.add((s,nb))
            while cur not in junction:
                nxt=[x for x in adj[cur] if x!=prev][0]
                length+=L(cur,nxt); prev,cur=cur,nxt
            done.add((cur,prev))
            if s!=cur or length>0: edges.extend([nid(s),nid(cur),round(length)])
    # isolated loops without junctions are dropped (tiny)
    if not nodes: return None
    NX=np.array(nodes[0::2],float); NY=np.array(nodes[1::2],float)
    NXm=(NX/1e5+OX-LON0)*KX; NYm=(NY/1e5+OY-LAT0)*KY
    def snap(lon,lat):
        x,y=xy(lon,lat); dd=(NXm-x)**2+(NYm-y)**2; i=int(dd.argmin()); return i, round(float(dd[i])**.5)

    # ---- граф для авто: дороги, якими можна проїхати; вага — час у десятих частках секунди за швидкістю класу дороги.
    # Швидкості — припущення без заторів і світлофорів, одностороння рух не враховано (так і підписано на сайті).
    CARV={'motorway':90,'motorway_link':50,'trunk':70,'trunk_link':45,'primary':50,'primary_link':40,'secondary':45,'secondary_link':35,
          'tertiary':40,'tertiary_link':30,'unclassified':35,'residential':25,'living_street':10,'service':15,'road':25}
    ccoord={}; cadj=collections.defaultdict(dict)
    for r in d['roads']:
        v=CARV.get(r['h'])
        if not v or r['access'] in ('private','no') or r['area']=='yes': continue
        ns,pts=r['nodes'],r['pts']
        if len(ns)!=len(pts): continue
        for i,(n,p) in enumerate(zip(ns,pts)):
            ccoord[n]=p
            if i and ns[i-1]!=n:
                ax,ay=xy(*pts[i-1]); bx,by=xy(*p); t=math.hypot(ax-bx,ay-by)/(v/3.6)*10
                a=ns[i-1]
                if n not in cadj[a] or t<cadj[a][n]: cadj[a][n]=t; cadj[n][a]=t
    cseen={}; cc=0
    for n in ccoord:
        if n in cseen: continue
        st=[n]; cseen[n]=cc
        while st:
            u=st.pop()
            for w in cadj[u]:
                if w not in cseen: cseen[w]=cc; st.append(w)
        cc+=1
    gc=None
    if cseen:
        cbig=collections.Counter(cseen.values()).most_common(1)[0][0]
        ckeep=[n for n in ccoord if cseen[n]==cbig]
        cjun=set(n for n in ckeep if len(cadj[n])!=2)
        if not cjun and ckeep: cjun={ckeep[0]}
        cidx={}; cnodes=[]
        def cid(n):
            if n not in cidx: cidx[n]=len(cnodes)//2; cnodes.extend(q(*ccoord[n]))
            return cidx[n]
        cedges=[]; cdone=set()
        for s0 in cjun:
            for nb in cadj[s0]:
                if (s0,nb) in cdone: continue
                tt=cadj[s0][nb]; prev,cur=s0,nb; cdone.add((s0,nb))
                while cur not in cjun:
                    nxt=[x for x in cadj[cur] if x!=prev]
                    if not nxt: break
                    nxt=nxt[0]; tt+=cadj[cur][nxt]; prev,cur=cur,nxt
                cdone.add((cur,prev))
                if s0!=cur: cedges.extend([cid(s0),cid(cur),max(1,round(tt))])
        if cnodes:
            gc=dict(n=cnodes,e=cedges)
            CX=np.array(cnodes[0::2],float); CY=np.array(cnodes[1::2],float)
            CXm=(CX/1e5+OX-LON0)*KX; CYm=(CY/1e5+OY-LAT0)*KY
    def csnap(lon,lat):
        if gc is None: return -1,0
        x,y=xy(lon,lat); dd=(CXm-x)**2+(CYm-y)**2; i=int(dd.argmin()); return i, round(float(dd[i])**.5)

    # ---- buildings, footprints, demand weight
    APT={'apartments','residential','dormitory'}; HOUSE={'house','detached','semidetached_house','terrace','bungalow'}
    bpoly=[]; bmeta=[]
    for b in d['bld']:
        kind='apt' if b['b'] in APT else 'house' if b['b'] in HOUSE else 'yes' if b['b']=='yes' else 'oth'
        b['kind']=kind
        if len(b['pts'])>=4:
            try:
                pg=Polygon([xy(*p) for p in b['pts']])
                if pg.is_valid and pg.area>4: bpoly.append(pg); bmeta.append(b)
            except Exception: pass
    _lv=[float(b['lv']) for b in d['bld'] if b['b'] in APT and b['lv'].replace('.','',1).isdigit()]
    medapt=statistics.median(_lv) if _lv else 5.0  # без даних про поверхи в квадраті: 5, як в Ужгороді
    def levels(b):
        try: return max(1.0,float(b['lv']))
        except Exception: return medapt if b['kind']=='apt' else 1.0
    hexes=collections.defaultdict(lambda:[0,0,0,0,0.0])
    for b in d['bld']:
        h=hexes[h3.latlng_to_cell(b['lat'],b['lon'],10)]; h[0]+=1
        if b['kind']=='apt': h[1]+=1
        elif b['kind']=='house': h[2]+=1
        elif b['kind']=='yes': h[3]+=1
    for pg,b in zip(bpoly,bmeta):
        if b['kind'] in ('apt','house','yes') and pg.area>=30:
            hexes[h3.latlng_to_cell(b['lat'],b['lon'],10)][4]+=pg.area*levels(b)
    if POP:
        for c in POP: hexes[c]  # клітинки з населенням, але без будинків в OSM, теж потрібні
    hexout=[]
    for c,(n,a,ho,ye,r) in hexes.items():
        lat,lon=h3.cell_to_latlng(c); i,off=snap(lon,lat)
        ci,coff=csnap(lon,lat)
        hexout.append([ [v for la,lo in h3.cell_to_boundary(c) for v in q(lo,la)], n,a,ho,ye,round(r), i, off, round(POP.get(c,0.0),1) if POP else 0, ci, coff ])

    # ---- footprint lookup for area estimates
    tree=STRtree(bpoly); byid={b['id']:k for k,b in enumerate(bmeta)}
    def footprint(lon,lat,wid=None):
        if wid in byid: return bpoly[byid[wid]].area
        x,y=xy(lon,lat); pt=Point(x,y); best=None
        for k in tree.query(pt.buffer(15)):
            g=bpoly[int(k)]; dd=g.distance(pt)
            if dd<=15 and (best is None or dd<best[0]): best=(dd,g.area)
        return best[1] if best else None
    # K: медіанне відношення торгової площі до контуру будівлі у власних магазинах мережі,
    # пораховано 18.11.2026 (самі площі й адреси магазинів у цьому репозиторії не зберігаються).
    K=0.369
    CAP={'supermarket':2500,'convenience':300}

    # ---- POIs
    FOODSPEC={'greengrocer','butcher','bakery','alcohol','beverages','deli','pastry','confectionery','seafood','dairy','frozen_food','farm','kiosk'}
    NONFOOD={'department_store','chemist','variety_store','doityourself','hardware','houseware','clothes','shoes','electronics','furniture','cosmetics'}
    MAGNET={'marketplace','hospital','clinic','university','college','school','kindergarten','townhall','theatre','cinema','bus_station'}
    MISC={'place_of_worship','police','community_centre','parcel_locker','car_wash','charging_station','dentist','doctors','veterinary','library'}
    SERVICE={'ice_cream','bank','atm','cafe','fast_food','restaurant','pub','bar','pharmacy','post_office','fuel'}
    def cat(p):
        k,v=p['k'],p['v']
        if k=='shop':
            if v in CAP: return 'grocery'
            if v in FOODSPEC: return 'foodspec'
            if v=='mall': return 'magnet'
            return 'nonfood'  # будь-який інший магазин (хімія, телефони, тютюн, квіти, сувеніри…): тип у v
        if k=='amenity':
            return 'magnet' if v in MAGNET else 'service' if v in SERVICE else 'parking' if v=='parking' else 'misc' if v in MISC else None
        if k=='office': return 'office'
        if k=='leisure': return 'leisure'
        if k in ('tourism','railway'): return 'magnet'
        if k=='highway': return 'stop'
    pois=[]; est=[]
    for p in d['pois']:
        c=cat(p)
        if not c: continue
        i,off=snap(p['lon'],p['lat'])
        rec=dict(c=c,v=p['v'],n=p.get('name') or '',b=p.get('brand') or '',p=q(p['lon'],p['lat']),id=p['t']+'/'+str(p['id']),ts=p.get('ts','')[:10],g=i,o=off)
        hi,ho=csnap(p['lon'],p['lat'])
        if hi>=0: rec['h']=hi; rec['ho']=ho
        if c=='grocery':
            fp=footprint(p['lon'],p['lat'],p['id'] if p['t']=='way' else None)
            rec['ea']=round(min(fp*K,CAP[p['v']])) if fp else None
        pois.append(rec)
    def _med(v):
        xs=[r['ea'] for r in pois if r['c']=='grocery' and r['v']==v and r['ea']]
        return statistics.median(xs) if xs else {'supermarket':385,'convenience':101}[v]  # без даних у місті: медіани Ужгорода
    med={v:_med(v) for v in CAP}
    for r in pois:
        if r['c']=='grocery':
            if r['ea']: r['es']='контур будівлі × K'
            else: r['ea']=round(med[r['v']]); r['es']='медіана типу, будівлі в OSM немає'

    # ---- basemap
    MAJOR={'trunk','primary','secondary','tertiary','trunk_link','primary_link','secondary_link','tertiary_link'}
    MINOR={'residential','unclassified','living_street','road'}
    roads={'a':[],'b':[],'c':[],'p':[]}
    for r in d['roads']:
        h=r['h']; k='a' if h in MAJOR else 'b' if h in MINOR else 'p' if h=='pedestrian' else 'c' if h in ('service','footway','path','steps','cycleway','track') else None
        if not k or r['area']=='yes': continue
        ln=LineString([xy(*p) for p in r['pts']]).simplify(3)
        roads[k].append([v for x,y in ln.coords for v in q(x/KX+LON0,y/KY+LAT0)])
    water=[]
    for w in d['water']:
        if len(w['pts'])<2: continue
        ln=LineString([xy(*p) for p in w['pts']]).simplify(4)
        water.append([w['kind'][0],[v for x,y in ln.coords for v in q(x/KX+LON0,y/KY+LAT0)]])
    rail=[[v for p in r for v in q(*p)] for r in d['rail']]
    labels=[]; seenl=set()
    for r in d['roads']:
        if r['h'] in MAJOR and r['name'] and r['name'] not in seenl and len(r['pts'])>=4:
            seenl.add(r['name']); m=r['pts'][len(r['pts'])//2]; labels.append([r['name']]+q(*m))
    B=dict(meta=dict(city=CITY,kxq=round(KX/1e5,5),kyq=round(KY/1e5,5),osm=d['meta']['osm_timestamp'],src=SRC,
                     license='ODbL 1.0',built=__import__('datetime').date.today().isoformat(),origin=[OX,OY],bbox=BBOX,core=CORE,K=round(K,3),medapt=medapt,cap=CAP,nb=len(d['bld']),pop=POPMETA,carv=CARV),
           g=dict(n=nodes,e=edges), gc=gc, hex=hexout, pois=pois, roads=roads, water=water, rail=rail, labels=labels)

    return B
