# Будує шари карти для обох областей цілком: оглядовий шар region.json і квадрати з деталями.
# Використання: python scripts/build_all.py <pbf Закарпатської> <pbf Івано-Франківської>
# Квадрат: 0,10° довготи × 0,075° широти (≈7,4 × 8,3 км) плюс запас 0,04° / 0,03° (≈3 км) з кожного боку,
# щоб зони пішки й модель Хаффа біля краю квадрата рахувались повністю.
import json, math, os, sys, shutil, collections, datetime
import h3
import numpy as np
from shapely.geometry import LineString
sys.path.insert(0,os.path.dirname(__file__))
from extract import extract
from bundle import make_bundle

SRC=['https://download.openstreetmap.fr/extracts/europe/ukraine/zakarpattia_oblast-latest.osm.pbf',
     'https://download.openstreetmap.fr/extracts/europe/ukraine/ivano-frankivsk_oblast-latest.osm.pbf']
OX,OY=22.0,47.6           # спільна точка відліку координат (південний захід обох областей)
TW,TH=0.10,0.075          # розмір квадрата, градусів
BX,BY=0.04,0.03           # запас навколо квадрата, градусів
OUT='docs/data'

def q(lon,lat): return [round((lon-OX)*1e5), round((lat-OY)*1e5)]
def rng(lo,hi,o,t,b): return range(math.floor((lo-o-b)/t), math.floor((hi-o+b)/t)+1)
def tiles_of(pts):
    xs=[p[0] for p in pts]; ys=[p[1] for p in pts]
    return [(i,j) for i in rng(min(xs),max(xs),OX,TW,BX) for j in rng(min(ys),max(ys),OY,TH,BY)]
def core_of(lon,lat): return (math.floor((lon-OX)/TW), math.floor((lat-OY)/TH))
# Тип будівлі для шару «Будівлі»: 1 багатоквартирні, 2 приватні, 3 торгові й офісні, 4 громадські, 5 господарські, 0 інше
BT={1:{'apartments','residential','dormitory','terrace'},2:{'house','detached','semidetached_house','bungalow','farm','cabin'},
    3:{'retail','commercial','office','supermarket','kiosk','hotel','mall'},
    4:{'school','university','college','kindergarten','hospital','public','government','civic','church','cathedral','chapel','synagogue','train_station','transportation','sports_hall','stadium'},
    5:{'industrial','warehouse','garage','garages','shed','service','roof','hut','farm_auxiliary','barn','greenhouse','construction'}}
def btype(b):
    for k,v in BT.items():
        if b in v: return k
    return 0
BMX,BMY=0.02,0.015        # запас для шару будівель навколо ядра квадрата, градусів

# ---- населення: WorldPop R2025A, 100 м, constrained (оцінка моделі, не перепис); файл качає крок збірки
POPF=os.environ.get('POP_TIF','pop.tif'); popsrc=None; POPMETA=None
if os.path.exists(POPF) and os.path.getsize(POPF)>1000000:
    import rasterio
    from rasterio.windows import Window
    popsrc=rasterio.open(POPF)
    POPMETA=dict(src=os.environ.get('POP_URL',''),model='WorldPop R2025A v1, constrained, 100 м',year=os.environ.get('POP_YEAR',''),license='CC BY 4.0',
                 loaded=datetime.date.today().isoformat())
    print('population', POPF, popsrc.width, popsrc.height, flush=True)
else: print('population: файлу немає, збірка без населення', flush=True)
def pop_cells(bb):
    if popsrc is None: return None
    inv=~popsrc.transform
    c0,r0=inv*(bb[0],bb[3]); c1,r1=inv*(bb[2],bb[1])
    c0=max(int(math.floor(c0)),0); r0=max(int(math.floor(r0)),0); c1=min(int(math.ceil(c1)),popsrc.width); r1=min(int(math.ceil(r1)),popsrc.height)
    if c1<=c0 or r1<=r0: return {}
    w=Window(c0,r0,c1-c0,r1-r0); a=popsrc.read(1,window=w).astype('float64'); tr=popsrc.window_transform(w)
    m=np.isfinite(a)&(a>0)
    if popsrc.nodata is not None and np.isfinite(popsrc.nodata): m&=(a!=popsrc.nodata)
    out=collections.defaultdict(float)
    for rr,cc in zip(*np.nonzero(m)):
        lon,lat=tr*(cc+0.5,rr+0.5)
        out[h3.latlng_to_cell(lat,lon,10)]+=float(a[rr,cc])
    return out

d=extract(sys.argv[1:3])
print('extract', {k:len(v) for k,v in d.items() if isinstance(v,list)}, d['meta'], flush=True)

# ---- розкладання по квадратах (з запасом)
bk=collections.defaultdict(lambda:collections.defaultdict(list))
for r in d['roads']:
    for t in tiles_of(r['pts']): bk[t]['roads'].append(r)
for b in d['bld']:
    for t in tiles_of([(b['lon'],b['lat'])]): bk[t]['bld'].append(b)
for p in d['pois']:
    for t in tiles_of([(p['lon'],p['lat'])]): bk[t]['pois'].append(p)
for w in d['water']:
    for t in tiles_of(w['pts']): bk[t]['water'].append(w)
for r in d['rail']:
    for t in tiles_of(r): bk[t]['rail'].append(r)
# квадрати, у ядрі яких є хоч один будинок або продуктовий магазин
want=set(core_of(b['lon'],b['lat']) for b in d['bld'])|set(core_of(p['lon'],p['lat']) for p in d['pois'] if p['k']=='shop')
print('tiles wanted',len(want),flush=True)

if os.path.isdir(OUT+'/t'): shutil.rmtree(OUT+'/t')
os.makedirs(OUT+'/t',exist_ok=True)
if os.path.isdir(OUT+'/b'): shutil.rmtree(OUT+'/b')
os.makedirs(OUT+'/b',exist_ok=True)
tiles=[]
for n,(i,j) in enumerate(sorted(want)):
    core=[round(OX+i*TW,4),round(OY+j*TH,4),round(OX+(i+1)*TW,4),round(OY+(j+1)*TH,4)]
    bbox=[round(core[0]-BX,4),round(core[1]-BY,4),round(core[2]+BX,4),round(core[3]+BY,4)]
    sub=bk.get((i,j),{})
    dt=dict(meta=d['meta'],roads=sub.get('roads',[]),bld=sub.get('bld',[]),pois=sub.get('pois',[]),water=sub.get('water',[]),rail=sub.get('rail',[]))
    if not dt['roads']: continue
    B=make_bundle(dt,bbox,[OX,OY],'%d_%d'%(i,j),' '.join(SRC),core,pop_cells(bbox),POPMETA)
    if B is None: continue
    s=json.dumps(B,ensure_ascii=False,separators=(',',':'))
    open('%s/t/%d_%d.json'%(OUT,i,j),'w').write(s)
    tiles.append([i,j,len(s.encode())//1024])
    # контури будівель ядра квадрата з невеликим запасом: окремий файл, сайт вантажить його лише при наближенні
    bl=[]
    for b in sub.get('bld',[]):
        if not (core[0]-BMX<=b['lon']<=core[2]+BMX and core[1]-BMY<=b['lat']<=core[3]+BMY): continue
        f=[]; px=py=None
        for x,y in b['pts']:
            X,Y=q(x,y)
            if X==px and Y==py: continue
            f+=[X,Y]; px,py=X,Y
        if len(f)<6: continue
        try: lv=round(float(b['lv']),1)
        except Exception: lv=0
        if not math.isfinite(lv): lv=0
        bl.append([btype(b['b']),lv,[f[0],f[1]]+[f[k]-f[k-2] for k in range(2,len(f))]])
    sb=json.dumps(dict(meta=dict(osm=d['meta']['osm_timestamp'],src=' '.join(SRC),license='ODbL 1.0',built=datetime.date.today().isoformat(),n=len(bl),enc='d'),b=bl),ensure_ascii=False,separators=(',',':'))
    open('%s/b/%d_%d.json'%(OUT,i,j),'w').write(sb)
    if n%25==0: print(n,len(want),(i,j),len(s.encode())//1024,'KB',flush=True)

# ---- оглядовий шар обох областей
LAT0=48.6; KX0=111320*math.cos(math.radians(LAT0)); KY=110540
groc=[q(p['lon'],p['lat'])+[p.get('name') or '',p.get('brand') or '',p['v'],p['t']+'/'+str(p['id'])] for p in d['pois'] if p['k']=='shop' and p['v'] in ('supermarket','convenience')]
places=[[p['name'],p['place']]+q(p['lon'],p['lat'])+[p['pop']] for p in d['places'] if p['place']!='hamlet']
MAJ={'motorway':'a','trunk':'a','primary':'a','secondary':'b'}
roads={'a':[],'b':[]}
for r in d['roads']:
    k=MAJ.get(r['h'])
    if not k: continue
    ln=LineString([((x-OX)*KX0,(y-LAT0)*KY) for x,y in r['pts']]).simplify(25)
    roads[k].append([v for x,y in ln.coords for v in q(x/KX0+OX,y/KY+LAT0)])
APT={'apartments','residential','dormitory'}; HOUSE={'house','detached','semidetached_house','terrace','bungalow'}
dens=collections.defaultdict(lambda:[0,0])
for b in d['bld']:
    c=dens[h3.latlng_to_cell(b['lat'],b['lon'],8)]; c[0]+=1
    if b['b'] in APT or b['b'] in HOUSE or b['b']=='yes':
        p=b['pts']; kx=111320*math.cos(math.radians(b['lat']))
        a=abs(sum((p[k][0]-p[k-1][0])*kx*(p[k][1]+p[k-1][1])*KY/2 for k in range(1,len(p))))
        try: lv=max(1.0,float(b['lv']))
        except Exception: lv=5.0 if b['b'] in APT else 1.0
        if a>=30: c[1]+=a*lv
# населення в шестикутниках ≈0,7 км² для аналітичних шарів (WorldPop, оцінка моделі)
rpop=collections.defaultdict(float)
if popsrc is not None:
    allb=[min(p['lon'] for p in d['places'])-.1,min(p['lat'] for p in d['places'])-.1,max(p['lon'] for p in d['places'])+.1,max(p['lat'] for p in d['places'])+.1]
    for c10,v in (pop_cells(allb) or {}).items(): rpop[h3.cell_to_parent(c10,8)]+=v
for c,v in rpop.items():
    if v>=100: dens[c]
densout=[]
for cell,(n,r) in dens.items():
    la,lo=h3.cell_to_latlng(cell); densout.append(q(lo,la)+[n,round(r),round(rpop.get(cell,0.0))])
R=dict(meta=dict(origin=[OX,OY],tw=TW,th=TH,bx=BX,by=BY,kxq=round(KX0/1e5,5),kyq=round(KY/1e5,5),osm=d['meta']['osm_timestamp'],src=SRC,license='ODbL 1.0',
                 built=datetime.date.today().isoformat(),hexres=8,pop=POPMETA),
       tiles=tiles,groc=groc,places=places,roads=roads,dens=densout)
s=json.dumps(R,ensure_ascii=False,separators=(',',':'))
open(OUT+'/region.json','w').write(s)
print('region KB',len(s.encode())//1024,'tiles',len(tiles),'tiles MB',sum(t[2] for t in tiles)//1024)
