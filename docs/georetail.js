"use strict";
// ---------- Модулі на зразок GeoRetail: фактори локації, авто-доступність, сценарії, вихід на рівень, формати,
// ризик канібалізації, бал і «чому ця зона», порівняння поруч, етапи рішення, шари потенціалу.
// Усі числа — з OpenStreetMap, WorldPop і вашої таблиці. Чого немає в даних, показуємо як «Немає даних».
const GR={car:false, w:null, bt:null, ramp:null, rampOff:{}, V:{}, scen:null};
const GR_WALK={5:400,10:800,15:1200};          // хвилин пішки → метрів вулицями (80 м/хв)
const GR_CAR={5:3000,10:6000};                  // хвилин авто → десяті частки секунди
const GR_OFFV=4.17;                             // від точки до найближчої дороги: 15 км/год, м/с
const GR_SEV=[[.03,'низький'],[.07,'помірний'],[.15,'високий'],[Infinity,'критичний']]; // частка покупців, яку забирає точка (робочі пороги)
const GR_STAGES=['Пошук','Аналіз','Перевірка на місці','Інвесткомітет','GO','NO-GO'];
const grNa='<span class="na">Немає даних</span>';
function grLS(k,v){ try{ if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null'); localStorage.setItem(k,JSON.stringify(v)) }catch(e){ return null } }

// ---------- граф для авто (будується з пакета ділянки; у старих пакетах його немає)
function grCarG(){ if(!B||!B.gc)return null; if(B._GC)return B._GC; const n=B.gc.n.length/2, e=B.gc.e, deg=new Int32Array(n+1);
  for(let i=0;i<e.length;i+=3){deg[e[i]+1]++;deg[e[i+1]+1]++} for(let i=1;i<=n;i++)deg[i]+=deg[i-1];
  const to=new Int32Array(deg[n]), len=new Float32Array(deg[n]), pos=deg.slice();
  for(let i=0;i<e.length;i+=3){const a=e[i],b=e[i+1],l=e[i+2]; to[pos[a]]=b;len[pos[a]++]=l; to[pos[b]]=a;len[pos[b]++]=l}
  return B._GC={n,off:deg,to,len,N:B.gc.n}}
function grDij(GG,src,cut){const D=new Float32Array(GG.n).fill(Infinity); D[src]=0; const h=[[0,src]];
  const push=x=>{h.push(x);let i=h.length-1;while(i){const p=(i-1)>>1;if(h[p][0]<=x[0])break;h[i]=h[p];i=p}h[i]=x};
  const pop=()=>{const t=h[0],l=h.pop();if(h.length){let i=0;for(;;){let c=2*i+1;if(c>=h.length)break;if(c+1<h.length&&h[c+1][0]<h[c][0])c++;if(h[c][0]>=l[0])break;h[i]=h[c];i=c}h[i]=l}return t};
  while(h.length){const [du,u]=pop(); if(du>D[u])continue; for(let k=GG.off[u];k<GG.off[u+1];k++){const v=GG.to[k],nd=du+GG.len[k]; if(nd<=cut&&nd<D[v]){D[v]=nd;push([nd,v])}}} return D}
function grCarPrep(f){ const GG=grCarG(); if(!GG)return null; if(f._dcB===B&&f.DC)return f;
  let best=0,bd=1e18; const N=GG.N; for(let i=0;i<N.length;i+=2){const dx=(N[i]-f.q[0])*KXq,dy=(N[i+1]-f.q[1])*KYq,d=dx*dx+dy*dy; if(d<bd){bd=d;best=i/2}}
  f.cg=best; f.co=Math.sqrt(bd)*10/GR_OFFV; f.DC=grDij(GG,best,GR_CAR[10]+600); f._dcB=B; f._ciso=null; return f}
function grCarT(f,node,offm){ if(node==null||node<0||!f.DC)return null; const d=f.DC[node]; return d===Infinity?null:d+f.co+(offm||0)*10/GR_OFFV}

// ---------- контур досяжності для авто (той самий спосіб, що й для пішої зони)
function grCarIso(f,lim){ f._ciso=f._ciso||{}; if(f._ciso[lim])return f._ciso[lim]; const GG=grCarG(); if(!GG||!f.DC)return [];
  const N=GG.N, C=50, R=220, segs=[]; /* широкий буфер: зона, а не мереживо вулиць */ let x0=1e18,y0=1e18,x1=-1e18,y1=-1e18;
  for(let u=0;u<GG.n;u++){const du=f.DC[u]; if(!(du+f.co<=lim))continue; for(let k=GG.off[u];k<GG.off[u+1];k++){const v=GG.to[k]; if(v<u&&f.DC[v]+f.co<=lim)continue;
    const dv=f.DC[v], L=GG.len[k]; let t=1; if(!(dv+f.co<=lim))t=Math.max(0,Math.min(1,(lim-du-f.co)/L));
    const ax=N[2*u]*KXq, ay=N[2*u+1]*KYq, bx=ax+(N[2*v]*KXq-ax)*t, by=ay+(N[2*v+1]*KYq-ay)*t; segs.push([ax,ay,bx,by]);
    x0=Math.min(x0,ax,bx); y0=Math.min(y0,ay,by); x1=Math.max(x1,ax,bx); y1=Math.max(y1,ay,by)}}
  if(!segs.length)return f._ciso[lim]=[];
  x0-=R+2*C; y0-=R+2*C; x1+=R+2*C; y1+=R+2*C; const nx=Math.ceil((x1-x0)/C)+1, ny=Math.ceil((y1-y0)/C)+1, g=new Uint8Array(nx*ny), rc=Math.ceil(R/C);
  segs.forEach(([ax,ay,bx,by])=>{const L=Math.hypot(bx-ax,by-ay), n=Math.max(1,Math.ceil(L/(C/2)));
    for(let i=0;i<=n;i++){const px=ax+(bx-ax)*i/n, py=ay+(by-ay)*i/n, cx=Math.round((px-x0)/C), cy=Math.round((py-y0)/C);
      for(let dy=-rc;dy<=rc;dy++)for(let dx=-rc;dx<=rc;dx++){ if((dx*dx+dy*dy)*C*C>R*R)continue; const X=cx+dx,Y=cy+dy; if(X>=0&&Y>=0&&X<nx&&Y<ny)g[Y*nx+X]=1 }}});
  const val=(X,Y)=>X<0||Y<0||X>=nx||Y>=ny?0:g[Y*nx+X], next=new Map(), pt=k=>{const [a,b,c]=k.split(',').map(Number); return c===0?[a+.5,b]:[a,b+.5]};
  for(let Y=-1;Y<ny;Y++)for(let X=-1;X<nx;X++){const a=val(X,Y),b=val(X+1,Y),c=val(X+1,Y+1),d=val(X,Y+1), m=a|b<<1|c<<2|d<<3; if(m===0||m===15)continue;
    const T=X+','+Y+',0', Rr=(X+1)+','+Y+',1', Bt=X+','+(Y+1)+',0', Lf=X+','+Y+',1';
    const P={1:[[Lf,T]],2:[[T,Rr]],3:[[Lf,Rr]],4:[[Rr,Bt]],5:[[Lf,T],[Rr,Bt]],6:[[T,Bt]],7:[[Lf,Bt]],8:[[Bt,Lf]],9:[[Bt,T]],10:[[T,Rr],[Bt,Lf]],11:[[Bt,Rr]],12:[[Rr,Lf]],13:[[Rr,T]],14:[[T,Lf]]}[m];
    P.forEach(([p,q])=>next.set(p,q))}
  const out=[], seen=new Set();
  next.forEach((_,st)=>{ if(seen.has(st))return; const ring=[]; let k=st; while(k&&!seen.has(k)){seen.add(k); const [px,py]=pt(k); ring.push((x0+px*C)/KXq,(y0+py*C)/KYq); k=next.get(k)} if(ring.length>=24){let a=0; for(let i=0;i<ring.length;i+=2){const j=(i+2)%ring.length; a+=ring[i]*KXq*ring[j+1]*KYq-ring[j]*KXq*ring[i+1]*KYq} if(Math.abs(a/2)>=150000)out.push(ring)} });
  return f._ciso[lim]=out}

// ---------- каталог факторів
// dir: +1 — більше краще для продажів, −1 — більше гірше, 0 — довідково (не входить у бал і «чому»)
const GRP=[['pop','Населення й забудова'],['comp','Конкуренти'],['own','Ваша мережа'],['gen','Що приводить людей'],['acc','Доступність'],['model','Модель і чеки']];
const GR_POI=[ // [id, підпис, умова, хвилин пішки, dir]
 ['stops5','Зупинки за 5 хв',p=>p.c==='stop',5,1],['stops10','Зупинки за 10 хв',p=>p.c==='stop',10,1],['stops15','Зупинки за 15 хв',p=>p.c==='stop',15,1],
 ['busst10','Автостанції за 10 хв',p=>p.v==='bus_station',10,1],['rail10','Вокзали й зупинки поїздів за 10 хв',p=>p.c==='magnet'&&(p.v==='station'||p.v==='halt'),10,1],
 ['school10','Школи за 10 хв',p=>p.v==='school',10,1],['kinder10','Дитсадки за 10 хв',p=>p.v==='kindergarten',10,1],['univ10','Університети й коледжі за 10 хв',p=>p.v==='university'||p.v==='college',10,1],
 ['edu5','Школи, садки, виші за 5 хв',p=>['school','kindergarten','university','college'].includes(p.v),5,1],['edu15','Школи, садки, виші за 15 хв',p=>['school','kindergarten','university','college'].includes(p.v),15,1],
 ['hosp10','Лікарні за 10 хв',p=>p.v==='hospital',10,1],['clinic10','Клініки, лікарі, стоматології за 10 хв',p=>['clinic','doctors','dentist'].includes(p.v),10,1],['pharm10','Аптеки за 10 хв',p=>p.v==='pharmacy',10,1],
 ['bank10','Банки за 10 хв',p=>p.v==='bank',10,1],['atm10','Банкомати за 10 хв',p=>p.v==='atm',10,1],
 ['office5','Офіси за 5 хв',p=>p.c==='office',5,1],['office10','Офіси за 10 хв',p=>p.c==='office',10,1],
 ['cafe10',"Кав'ярні за 10 хв",p=>p.v==='cafe',10,0],['fastfood10','Фастфуд за 10 хв',p=>p.v==='fast_food',10,0],['ftg5','Food to go за 5 хв (кавʼярні, фастфуд)',p=>p.c==='ftg',5,0],
 ['rest10','Ресторани за 10 хв',p=>p.v==='restaurant',10,1],['bar10','Бари й паби за 10 хв',p=>p.v==='bar'||p.v==='pub',10,1],
 ['market10','Ринки за 10 хв',p=>p.v==='marketplace',10,1],['mall10','Торгові центри за 10 хв',p=>p.v==='mall',10,1],
 ['hotel10','Готелі, хостели, гостьові доми за 10 хв',p=>['hotel','guest_house','hostel'].includes(p.v),10,1],['tour10',"Пам'ятки й музеї за 10 хв",p=>p.v==='attraction'||p.v==='museum',10,1],
 ['post10','Пошта за 10 хв',p=>p.v==='post_office',10,1],['parcel10','Поштомати за 10 хв',p=>p.v==='parcel_locker',10,1],
 ['gov10','Міська рада, поліція за 10 хв',p=>p.v==='townhall'||p.v==='police',10,1],['culture10','Театри, кіно, бібліотеки, клуби за 10 хв',p=>['theatre','cinema','library','community_centre'].includes(p.v),10,1],
 ['worship10','Храми за 10 хв',p=>p.v==='place_of_worship',10,1],['sport10','Спорт і фітнес за 10 хв',p=>p.c==='leisure'&&['sports_centre','fitness_centre','stadium','swimming_pool','pitch'].includes(p.v),10,1],
 ['park10','Парки й дитячі майданчики за 10 хв',p=>p.c==='leisure'&&(p.v==='park'||p.v==='playground'),10,1],
 ['fuel10','АЗС за 10 хв',p=>p.v==='fuel',10,0],['parking10','Паркінги за 10 хв',p=>p.c==='parking',10,1],['parking5','Паркінги за 5 хв',p=>p.c==='parking',5,1],
 ['carsvc10','Мийки й зарядні станції за 10 хв',p=>p.v==='car_wash'||p.v==='charging_station',10,0],['vet10','Ветклініки за 10 хв',p=>p.v==='veterinary',10,0],
 ['foodspec10','Спеціалізовані продуктові за 10 хв (пекарні, м’ясо, алкоголь…)',p=>p.c==='foodspec',10,-1],['nonfood10','Непродовольчі магазини за 10 хв',p=>p.c==='nonfood',10,1]];
const GR_SRC={osm:'OpenStreetMap',pop:'WorldPop, оцінка',tab:'ваша таблиця',mod:'модель'};

function grFactors(j,m){ const f=facs[j]; if(!f||!B)return null; const F={}, put=(id,grp,label,v,dir,src,unit)=>{F[id]={id,grp,label,v:v==null||!isFinite(v)?null:v,dir,src,unit:unit||''}};
  const hasPop=!!(B.meta&&B.meta.pop), carOK=!!grCarPrep(f);
  // населення й забудова
  const z={}; [400,800,1200].forEach(l=>z[l]={pop:0,all:0,apt:0,house:0,yes:0,fl:0});
  const zc={3000:{pop:0,all:0},6000:{pop:0,all:0}};
  B.hex.forEach(h=>{ const d=walk(f,h[6],h[7]); if(d!=null)[400,800,1200].forEach(l=>{ if(d<=l){const o=z[l]; o.pop+=h[8]||0; o.all+=h[1]; o.apt+=h[2]; o.house+=h[3]; o.yes+=h[4]; o.fl+=h[5]} });
    if(carOK&&h.length>9){ const t=grCarT(f,h[9],h[10]); if(t!=null)[3000,6000].forEach(l=>{ if(t<=l){zc[l].pop+=h[8]||0; zc[l].all+=h[1]} }) } });
  [[5,400],[10,800],[15,1200]].forEach(([mn,l])=>put('pop'+mn,'pop','Жителів за '+mn+' хв пішки',hasPop?Math.round(z[l].pop):null,1,'pop'));
  put('popCar5','pop','Жителів за 5 хв авто',hasPop&&carOK?Math.round(zc[3000].pop):null,1,'pop'); put('popCar10','pop','Жителів за 10 хв авто',hasPop&&carOK?Math.round(zc[6000].pop):null,1,'pop');
  put('bld5','pop','Будинків за 5 хв',z[400].all,1,'osm'); put('bld10','pop','Будинків за 10 хв',z[800].all,1,'osm'); put('bld15','pop','Будинків за 15 хв',z[1200].all,1,'osm');
  put('apt10','pop','Багатоквартирних будинків за 10 хв',z[800].apt,1,'osm'); put('apt15','pop','Багатоквартирних будинків за 15 хв',z[1200].apt,1,'osm');
  put('house10','pop','Приватних будинків за 10 хв',z[800].house,1,'osm'); put('bldyes10','pop','Будинків без типу за 10 хв',z[800].yes,0,'osm');
  put('floor10','pop','Житлова площа поверхів за 10 хв, тис. м²',Math.round(z[800].fl/1000),1,'osm');
  put('bldCar10','pop','Будинків за 10 хв авто',carOK?zc[6000].all:null,1,'osm');
  // конкуренти
  const cc={}, area={400:0,800:0}, carc={3000:0,6000:0}, GG=grCarG();
  facs.forEach(c=>{ if(c.kind!=='comp')return; const d=walk(f,c.g,c.o);
    if(d!=null)[400,800,1200].forEach(l=>{ if(d<=l){const k=c.cls+'|'+l; cc[k]=(cc[k]||0)+1; cc['all|'+l]=(cc['all|'+l]||0)+1; if(area[l]!=null)area[l]+=c.area||0} });
    if(carOK){ if(c.ch==null||c._chB!==B){ if(c.poi!=null&&B.pois[c.poi]&&B.pois[c.poi].h!=null){c.ch=B.pois[c.poi].h; c.cho=B.pois[c.poi].ho}
        else { let best=-1,bd=1e18; const N=GG.N; for(let i=0;i<N.length;i+=2){const dx=(N[i]-c.q[0])*KXq,dy=(N[i+1]-c.q[1])*KYq,dd=dx*dx+dy*dy; if(dd<bd){bd=dd;best=i/2}} c.ch=best; c.cho=Math.sqrt(bd)} c._chB=B }
      const t=grCarT(f,c.ch,c.cho); if(t!=null)[3000,6000].forEach(l=>{ if(t<=l)carc[l]++ }) } });
  const g=k=>cc[k]||0;
  put('comp5','comp','Продуктових конкурентів за 5 хв',g('all|400'),-1,'osm'); put('comp10','comp','Продуктових конкурентів за 10 хв',g('all|800'),-1,'osm'); put('comp15','comp','Продуктових конкурентів за 15 хв',g('all|1200'),-1,'osm');
  put('direct5','comp','Прямих конкурентів за 5 хв',g('Прямі|400'),-1,'osm'); put('direct10','comp','Прямих конкурентів за 10 хв',g('Прямі|800'),-1,'osm');
  put('format10','comp','Конкурентів за форматом за 10 хв',g('За форматом|800'),-1,'osm'); put('local10','comp','Місцевих мереж за 10 хв',g('Місцеві мережі|800'),-1,'osm'); put('other10','comp','Інших продуктових за 10 хв',g('Інші продуктові|800'),-1,'osm');
  put('compArea10','comp','Площа конкурентів за 10 хв, м² (оцінка)',Math.round(area[800]),-1,'osm');
  put('sat10','comp','Насиченість: м² конкурентів на 1000 жителів 10-хв зони',hasPop&&z[800].pop>=50?Math.round(area[800]/(z[800].pop/1000)):null,-1,'pop');
  put('compCar5','comp','Продуктових конкурентів за 5 хв авто',carOK?carc[3000]:null,-1,'osm'); put('compCar10','comp','Продуктових конкурентів за 10 хв авто',carOK?carc[6000]:null,-1,'osm');
  CLASSES.forEach((c,i)=>{ const n=nearest(f,c); put('near'+i,'comp','До найближчого: '+c.toLowerCase()+', м пішки',n?(n.w!=null?Math.round(n.w):null):null,1,'osm','м') });
  // ваша мережа
  let own10=0, nearOwn=null; const ownL=facs.filter((o,k)=>o.kind==='own'&&k!==j&&o.D);
  ownL.forEach(o=>{ const d=walk(f,o.g,o.o); if(d!=null&&d<=800)own10++; const dd=d!=null?d:null; if(dd!=null&&(nearOwn==null||dd<nearOwn))nearOwn=dd });
  let ovl=0; if(hasPop&&z[800].pop>0)B.hex.forEach(h=>{ if(!h[8])return; const d=walk(f,h[6],h[7]); if(d==null||d>800)return; if(ownL.some(o=>{const e=walk(o,h[6],h[7]); return e!=null&&e<=800}))ovl+=h[8] });
  put('own10','own','Ваших магазинів за 10 хв',own10,-1,'tab'); put('nearOwn','own','До найближчого вашого магазину, м пішки',nearOwn==null?null:Math.round(nearOwn),1,'tab','м');
  put('ownOverlap','own','Частка жителів зони, які вже в 10 хв від вашого магазину, %',hasPop&&z[800].pop>0?Math.round(ovl/z[800].pop*100):null,-1,'pop','%');
  // що приводить людей
  const cnt={}; B.pois.forEach(p=>{ if(p.c==='grocery')return; const d=walk(f,p.g,p.o); if(d==null||d>1200)return; GR_POI.forEach(x=>{ if(d<=GR_WALK[x[3]]&&x[2](p))cnt[x[0]]=(cnt[x[0]]||0)+1 }) });
  GR_POI.forEach(x=>put(x[0],'gen',x[1],cnt[x[0]]||0,x[4],'osm'));
  put('edu10','gen','Школи, садки, виші за 10 хв',(cnt.school10||0)+(cnt.kinder10||0)+(cnt.univ10||0),1,'osm');
  put('med10','gen','Лікарні, клініки, аптеки за 10 хв',(cnt.hosp10||0)+(cnt.clinic10||0)+(cnt.pharm10||0),1,'osm');
  // доступність
  let jn=0; for(let u=0;u<G.n;u++){ const d=f.D[u]; if(d+f.o<=800&&(G.off[u+1]-G.off[u])>=3)jn++ }
  put('junc10','acc','Перехресть за 10 хв (зв’язність вулиць)',jn,1,'osm');
  let dm=null; (B.roads.a||[]).forEach(l=>{ for(let i=2;i<l.length;i+=2){ const ax=(l[i-2]-f.q[0])*KXq, ay=(l[i-1]-f.q[1])*KYq, bx=(l[i]-f.q[0])*KXq, by=(l[i+1]-f.q[1])*KYq, vx=bx-ax, vy=by-ay, L2=vx*vx+vy*vy;
    const t=L2?Math.max(0,Math.min(1,-(ax*vx+ay*vy)/L2)):0, d=Math.hypot(ax+vx*t,ay+vy*t); if(dm==null||d<dm)dm=d } });
  put('mainRoad','acc','До головної вулиці, м по прямій',dm==null?null:Math.round(dm),-1,'osm','м');
  put('carNode','acc','Від точки до найближчої дороги для авто, м',carOK?Math.round(f.co*GR_OFFV/10):null,-1,'osm','м');
  put('traffic','acc','Автомобільний трафік, машин на добу',null,1,'osm');
  // модель і чеки
  if(m){ put('share10','model','Частка покупців 10-хв зони (Хафф), %',m.share10==null?null:Math.round(m.share10*1000)/10,1,'mod','%');
    put('checks','model',m.kind==='own'?'Чеків на місяць, факт':'Чеків на місяць, прогноз Хаффа',m.checks,1,m.kind==='own'?'tab':'mod');
    put('cannib','model','Забере у ваших магазинів, чеків/міс.',m.kind==='own'?null:(m.cannib==null?null:Math.round(m.cannib)),-1,'mod') }
  return F}

// ---------- мережеві розподіли факторів (ваші магазини) — з таблиці порівняння
function grBench(){ if(!CMP)return null; if(GR.bt===CMP)return GR.bench; const own=CMP.filter(r=>r.kind==='own'&&!r.nodata&&r.F), B0={};
  own.forEach(r=>Object.values(r.F).forEach(x=>{ if(x.v==null)return; (B0[x.id]=B0[x.id]||[]).push(x.v) }));
  Object.values(B0).forEach(a=>a.sort((x,y)=>x-y)); GR.bt=CMP; GR.bench=B0; return B0}
function grPct(id,v){ const b=grBench(); if(!b||v==null||!b[id]||b[id].length<3)return null; const a=b[id]; let lo=0,eq=0; a.forEach(x=>{if(x<v)lo++; else if(x===v)eq++}); return (lo+eq/2)/a.length*100}
function grMed(id){ const b=grBench(); if(!b||!b[id]||!b[id].length)return null; const a=b[id], k=a.length>>1; return a.length%2?a[k]:(a[k-1]+a[k])/2}

// ---------- бал: робочі ваги (за замовчуванням рівні), змінюються на сайті й зберігаються у браузері
const GR_KEY=[['pop10',1],['apt10',1],['stops10',1],['edu10',1],['office10',1],['med10',1],['comp10',1],['direct10',1],['near0',1],['ownOverlap',1],['share10',1],['checks',1]];
function grW(){ if(GR.w)return GR.w; const s=grLS('grW'); GR.w={}; GR_KEY.forEach(([k,w])=>GR.w[k]=s&&s[k]!=null?s[k]:w); return GR.w}
function grScore(F){ if(!F||!grBench())return null; const W=grW(); let s=0,ws=0; const parts=[];
  Object.entries(W).forEach(([k,w])=>{ const x=F[k]; if(!w||!x||x.v==null)return; const p=grPct(k,x.v); if(p==null)return; const a=x.dir<0?100-p:p; s+=a*w; ws+=w; parts.push({k,label:x.label,p:a,w}) });
  return ws?{v:s/ws,parts,n:parts.length}:null}
function grWhy(F){ if(!F||!grBench())return null; const L=Object.values(F).filter(x=>x.dir&&x.v!=null).map(x=>{const p=grPct(x.id,x.v); return p==null?null:{x,p,a:x.dir<0?100-p:p}}).filter(Boolean);
  const plus=L.filter(o=>o.a>=75).sort((a,b)=>b.a-a.a).slice(0,5), minus=L.filter(o=>o.a<=25).sort((a,b)=>a.a-b.a).slice(0,5); return {plus,minus}}
function grWhyTxt(o){ const v=o.x.v, u=o.x.unit==='%'?' %':o.x.unit?' '+o.x.unit:'', md=grMed(o.x.id);
  return esc(o.x.label)+': <b>'+fmt(v)+u+'</b> · медіана мережі '+(md==null?'—':fmt(md)+u)+' · '+(o.p>=50?'більше, ніж у '+fmt(o.p,0):'менше, ніж у '+fmt(100-o.p,0))+' % ваших магазинів'}
function grSev(loss){ for(const [t,l] of GR_SEV)if(loss<t)return l; return 'критичний'}
const GR_SEVC={'низький':'var(--hex4)','помірний':'var(--other)','високий':'var(--format)','критичний':'var(--direct)'};
const grChip=(t,c)=>'<span class="badge" style="background:'+(c||'var(--line)')+';color:#fff;margin:0 4px 0 0">'+esc(t)+'</span>';

// ---------- точність прогнозу на ваших магазинах: кожен магазин прогнозуємо так, ніби його немає
function grBacktest(D){ if(GR.btD===D&&GR.back)return GR.back; const per=fxPeriod(D,12), pos={};
  S.stores.forEach(s=>{ if(s.lat!=null&&s.lon!=null)pos[s.name]=[+s.lat,+s.lon] });
  const dist=(a,b)=>{const p=pos[a],q=pos[b]; if(!p||!q)return Infinity; return Math.hypot((p[0]-q[0])*111,(p[1]-q[1])*111*Math.cos(p[0]*Math.PI/180))};
  const all=Object.keys(D.stores).map(n=>fxStore(D,n,per)).filter(s=>s&&s.months.length>=6), R=[];
  all.forEach(s=>{ const an=all.filter(o=>o.name!==s.name).sort((a,b)=>dist(s.name,a.name)-dist(s.name,b.name)).slice(0,3).map(o=>o.name);
    const deps=Object.keys(D.deps).filter(d=>(s.cov[d]||0)>=FX_HAS), F=fxForecast(D,an,deps,per); if(!F.med)return;
    R.push({name:s.name,an,fact:s.perday,pred:F.med,ape:Math.abs(F.med-s.perday)/s.perday}) });
  const a=R.map(r=>r.ape).sort((x,y)=>x-y), q=p=>a.length?a[Math.min(a.length-1,Math.floor(p*(a.length-1)+.5))]:null;
  GR.btD=D; GR.back={R,per,mape:a.length?a.reduce((t,x)=>t+x,0)/a.length:null,mdape:q(.5),p80:q(.8),n:R.length,
    perday:all.map(s=>s.perday).sort((x,y)=>x-y)}; return GR.back}

// ---------- вихід на рівень (ramp-up) за магазинами, що відкрились у межах архіву «Чеки з 2023»
function grRamp(D){ const SE=fxSeason(D), iv=SE.idx.map(x=>x==null?null:x), nn=iv.filter(x=>x!=null), mean=nn.length?nn.reduce((t,x)=>t+x,0)/nn.length:1;
  const si=m=>{const x=iv[+m.slice(5)-1]; return x==null?1:x/mean}, now=new Date(), cur=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  const firstOf=st=>Object.keys(st.m).filter(m=>st.m[m].checks>=100).sort()[0]; const starts=Object.values(D.stores).map(firstOf).filter(Boolean).sort(), m0=starts[0];
  const add=(m,k)=>{let [y,mo]=m.split('-').map(Number); mo+=k; y+=Math.floor((mo-1)/12); mo=(mo-1)%12+1; return y+'-'+String(mo).padStart(2,'0')};
  const stores=[];
  Object.entries(D.stores).forEach(([name,st])=>{ const f0=firstOf(st); if(!f0||f0<=add(m0,1))return;
    const ms=Object.keys(st.m).filter(m=>m>=f0&&m<cur&&st.m[m].checks>0).sort(); if(ms.length<3)return;
    const adj=ms.map(m=>{const a=st.m[m]; return a.checks/(a.days||fxDaysIn(m))/si(m)});
    const mature=ms.length>=14?adj.slice(12,24):adj.slice(-3), lvl=mature.reduce((t,x)=>t+x,0)/mature.length;
    stores.push({name,first:f0,n:ms.length,lvlNote:ms.length>=14?'рівень — місяці 13–24 з поправкою на сезон':'рівень — останні 3 місяці (менше 14 місяців даних)',curve:adj.map(x=>x/lvl)}) });
  return {stores,si,mean,idx:iv,years:SE.years}}
function grRampCurve(RM){ const use=RM.stores.filter(s=>!GR.rampOff[s.name]), out=[];
  for(let k=1;k<=12;k++){ const v=use.map(s=>s.curve[k]).filter(x=>x!=null&&isFinite(x)).sort((a,b)=>a-b), n=v.length;
    out.push(n?{v:n%2?v[n>>1]:(v[n/2-1]+v[n/2])/2,n}:{v:null,n:0}) } return out}

// ---------- обгортки: показники з факторами, картка з новими блоками
const _grMetrics=metricsFor;
metricsFor=function(j){ const m=_grMetrics(j); try{ m.F=grFactors(j,m) }catch(e){ m.F=null } return m };
const _grCard=card;
card=function(){ _grCard(); if(busy||!S||sel<0||!facs[sel])return; try{ grMountCard(facs[sel]) }catch(e){ console.log('georetail',e) } };
function grSec(id,title,open){return '<details id="'+id+'"'+(open?' open':'')+'><summary>'+title+'</summary><div class="sub" id="'+id+'b">Рахую…</div></details>'}
function grMountCard(f){ const el=document.getElementById('card'); if(!el)return; const cand=f.kind!=='own';
  let h=(cand?grSec('grdec','Рішення: бал, умови, етап',true)+grSec('grscen','Сценарії й вихід на рівень (12 місяців)',true)+grSec('grfmt','Формати: до 4 варіантів на одній точці',false)+grSec('grcan','Канібалізація: перетин зон і ризик',true)
    :grSec('grdec','Бал локації і «чому ця зона»',true))+grSec('grcar','Доступність на авто',false)+grSec('grfac','Фактори локації',false);
  const anchor=document.getElementById('fxbox')||el.querySelector('details');
  if(anchor)anchor.insertAdjacentHTML(cand&&anchor.id==='fxbox'?'afterend':'beforebegin',h); else el.insertAdjacentHTML('beforeend',h);
  const m=metricsFor(sel); GR.m=m;
  grDecision(f,m); grCarBox(f,m); grFacBox(f,m);
  if(cand){ grCannib(f); fxLoad().then(()=>{ grScenarios(f); grFormats(f) }).catch(e=>{ ['grscenb','grfmtb'].forEach(i=>{const x=document.getElementById(i); if(x)x.innerHTML=grNa+': '+esc(e.message||String(e))}) }) } }

// ---------- рішення: бал, «чому», умови, етап
function grDecision(f,m){ const el=document.getElementById('grdecb'); if(!el)return;
  if(!grBench()){ el.innerHTML='Бал рахується відносно ваших магазинів, для цього потрібна таблиця порівняння всіх точок (≈1 хв). <button class="btn" type="button" id="grmk">Порахувати</button>';
    document.getElementById('grmk').onclick=()=>openCompare(); return }
  const sc=grScore(m.F), why=grWhy(m.F); let h='';
  h+='<div class="kpis">'+kpi(sc?fmt(sc.v,0):'—','бал локації з 100 · 50 = медіана ваших магазинів','розрахунок · '+(sc?sc.n:0)+' факторів','робочі ваги, потребують погодження')+'</div>';
  if(why){ h+='<h4>Чому ця зона: сильні сторони</h4>'+(why.plus.length?'<ul>'+why.plus.map(o=>'<li>'+grWhyTxt(o)+'</li>').join('')+'</ul>':'<div>Немає факторів, де точка сильніша за 75 % ваших магазинів.</div>');
    h+='<h4>Слабкі сторони</h4>'+(why.minus.length?'<ul>'+why.minus.map(o=>'<li>'+grWhyTxt(o)+'</li>').join('')+'</ul>':'<div>Немає факторів, де точка слабша за 75 % ваших магазинів.</div>') }
  if(sc)h+='<details><summary>З чого складається бал і ваги</summary><table><thead><tr><th>Фактор</th><th>бал фактора</th><th>вага</th></tr></thead><tbody>'+
    GR_KEY.map(([k])=>{const p=sc.parts.find(x=>x.k===k), x=m.F[k]; return '<tr><td>'+esc(x?x.label:k)+'</td><td>'+(p?fmt(p.p,0):'—')+'</td><td><input type="number" min="0" max="5" step="0.5" value="'+grW()[k]+'" data-grw="'+k+'" style="width:56px"></td></tr>'}).join('')+
    '</tbody></table><div class="sub">Бал фактора — перцентиль серед ваших магазинів (для конкурентів і канібалізації навпаки: менше — краще). Ваги зберігаються лише у вашому браузері. <a href="#" id="grwr">Скинути до рівних</a></div></details>';
  if(f.kind!=='own'){ const st=(S.status||{})[f.name]||''; h+='<h4>Етап</h4><div>'+GR_STAGES.map(s=>grChip(s,s===st?(s==='NO-GO'?'var(--direct)':'var(--accent)'):'var(--line)')).join('')+'</div><div class="sub">'+(st?'Етап з таблиці, вкладка «Кандидати», стовпчик I.':'Етап не вказано. Його ставлять люди в таблиці, вкладка «Кандидати», стовпчик I «Статус».')+'</div>';
    h+='<h4>Умови рішення</h4><table id="grcond"><tbody><tr><td colspan="2">Рахую…</td></tr></tbody></table><div class="sub">Це перелік умов, а не рішення. Рішення GO / NO-GO ставлять люди у стовпчику «Статус».</div>' }
  el.innerHTML=h;
  el.querySelectorAll('[data-grw]').forEach(i=>i.onchange=()=>{ grW()[i.dataset.grw]=Math.max(0,+i.value||0); grLS('grW',GR.w); card() });
  const r=document.getElementById('grwr'); if(r)r.onclick=e=>{e.preventDefault(); GR.w=null; grLS('grW',null); card()};
  if(f.kind!=='own')fxLoad().then(D=>grConditions(f,m,sc,D)).catch(()=>grConditions(f,m,sc,null)) }
function grConditions(f,m,sc,D){ const el=document.getElementById('grcond'); if(!el)return; const ok=b=>b==null?'<span class="na">не перевірено</span>':b?'✓ так':'✗ ні';
  let fcDay=null, p25=null; if(D){ const F=fxForecast(D,FXST.analogs||[],FXST.deps||[],fxPeriod(D,12)); fcDay=GR.scen&&GR.scen.sc.base?GR.scen.sc.base:F.med; const bt=grBacktest(D), a=bt.perday; p25=a.length?a[Math.floor((a.length-1)*.25)]:null }
  const can=GR.canSev, st=(S.status||{})[f.name]||'';
  const rows=[['Прогноз чеків на день не нижчий за 25-й перцентиль ваших магазинів'+(p25?' ('+fmt(p25)+')':''),fcDay&&p25?fcDay>=p25:null,fcDay?'прогноз '+fmt(fcDay)+' чеків/день':'немає прогнозу'],
    ['Ризик канібалізації не вищий за «помірний»',can?['низький','помірний'].includes(can):null,can||'—'],
    ['Бал локації не нижчий за медіану мережі (50)',sc?sc.v>=50:null,sc?fmt(sc.v,0):'—'],
    ['Площа приміщення з таблиці, не оцінка',!!f.areaFromSheet,f.area?fmt(f.area)+' м²':'—'],
    ['Беззбитковість: виторг покриває оренду й витрати',null,'Немає даних: оренди й витрат немає в таблиці'],
    ['Перевірка на місці проведена',['Інвесткомітет','GO','NO-GO'].includes(st)?true:null,st?'етап «'+st+'»':'етап не вказано']];
  el.innerHTML='<tbody>'+rows.map(r=>'<tr><td>'+esc(r[0])+'<br><span class="sub">'+esc(r[2])+'</span></td><td style="white-space:nowrap">'+ok(r[1])+'</td></tr>').join('')+'</tbody>' }

// ---------- сценарії і вихід на рівень
function grScenarios(f){ const el=document.getElementById('grscenb'); if(!el)return; const D=FX.data, per=fxPeriod(D,12), F=fxForecast(D,FXST.analogs||[],FXST.deps||[],per), bt=grBacktest(D), RM=grRamp(D), RC=grRampCurve(RM);
  const SC=F.med?fxSchedule(F.med,FXST.analogs,FXST.open,FXST.close):null, base=SC&&SC.total?SC.total:F.med, q=bt.mdape;
  GR.scen=null;
  if(!base){ el.innerHTML=grNa+': оберіть хоча б один аналог у блоці прогнозу вище.'; return }
  const sc={pess:q!=null?base*(1-q):null,base,opt:q!=null?base*(1+q):null}, avg=F.avg;
  const start=GR.start||(()=>{const d=new Date(); d.setMonth(d.getMonth()+1); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')})();
  const add=(m,k)=>{let [y,mo]=m.split('-').map(Number); mo+=k; y+=Math.floor((mo-1)/12); mo=(mo-1)%12+1; return y+'-'+String(mo).padStart(2,'0')};
  const rows=[]; for(let k=1;k<=12;k++){ const mm=add(start,k-1), r=RC[k-1].v, s=RM.si(mm), dm=fxDaysIn(mm), mul=(r==null?1:r)*s;
    rows.push({mm,r,rn:RC[k-1].n,s,pd:base*mul,pe:sc.pess==null?null:sc.pess*mul,op:sc.opt==null?null:sc.opt*mul,mon:base*mul*dm,rev:avg?base*mul*dm*avg:null}) }
  GR.scen={sc,rows,q,bt,RM,avg,start};
  const yr=rows.reduce((t,r)=>t+r.mon,0), yrRev=avg?rows.reduce((t,r)=>t+r.rev,0):null;
  let h='<div class="kpis">'+kpi(sc.pess==null?'—':fmt(sc.pess),'песимістичний, чеків/день на рівні','розрахунок','−'+(q==null?'—':fmt(q*100,0))+' % (типова похибка)')+kpi(fmt(base),'базовий, чеків/день на рівні','розрахунок · аналоги'+(SC&&SC.total?' + графік':''),'')+kpi(sc.opt==null?'—':fmt(sc.opt),'оптимістичний, чеків/день на рівні','розрахунок','+'+(q==null?'—':fmt(q*100,0))+' %')+
    kpi(fmt(yr),'чеків за перші 12 місяців, базовий','розрахунок · з виходом на рівень і сезоном','')+kpi(yrRev?fmt(yrRev/1e6,1)+' млн грн':'—','виторг за перші 12 місяців, базовий','розрахунок · × середній чек '+(avg?fmt(avg,0)+' грн':'—'),'')+'</div>';
  h+='<div class="sub" style="margin:6px 0">Коридор сценаріїв — типова похибка методу на ваших магазинах: кожен магазин прогнозували за трьома найближчими аналогами так, ніби його немає, і звірили з фактом. Медіанна похибка <b>'+(q==null?'—':fmt(q*100,0)+' %')+'</b>, середня '+(bt.mape==null?'—':fmt(bt.mape*100,0)+' %')+', у 80 % магазинів не більше '+(bt.p80==null?'—':fmt(bt.p80*100,0)+' %')+' ('+bt.n+' магазинів, '+(bt.per[0]||'—')+' — '+(bt.per[bt.per.length-1]||'—')+'). Отже точність методу ≈ <b>'+(q==null?'—':fmt(100-q*100,0)+' %')+'</b> за медіаною.</div>';
  h+='<label class="sub">Місяць відкриття <input type="month" id="grstart" value="'+start+'"></label>';
  const W=340,Hh=90, mx=Math.max(...rows.map(r=>r.op||r.pd))*1.08||1, X=i=>12+i*(W-24)/11, Y=v=>Hh-v/mx*Hh+4, pl=k=>rows.map((r,i)=>(r[k]==null?'':(i?'L':'M')+X(i).toFixed(1)+','+Y(r[k]).toFixed(1))).join('');
  h+='<svg viewBox="0 0 '+W+' '+(Hh+22)+'" width="100%" role="img" aria-label="Чеки на день по місяцях, три сценарії"><path d="'+pl('op')+'" fill="none" stroke="var(--hex3)" stroke-width="1.5" stroke-dasharray="4 3"/><path d="'+pl('pe')+'" fill="none" stroke="var(--hex3)" stroke-width="1.5" stroke-dasharray="4 3"/><path d="'+pl('pd')+'" fill="none" stroke="var(--accent)" stroke-width="2.4"/>'+
    rows.map((r,i)=>'<text x="'+X(i).toFixed(1)+'" y="'+(Hh+18)+'" font-size="9" text-anchor="middle" fill="var(--muted)">'+r.mm.slice(5)+'</text>').join('')+'</svg>';
  h+='<table><thead><tr><th>Місяць</th><th>вихід на рівень</th><th>сезон</th><th>чеків/день пес. · баз. · опт.</th><th>чеків/міс.</th><th>виторг, тис. грн</th></tr></thead><tbody>'+
    rows.map(r=>'<tr><td>'+r.mm+'</td><td>'+(r.r==null?'<span class="na">немає даних · 100 %</span>':fmt(r.r*100,0)+' %<span class="m">'+r.rn+' маг.</span>')+'</td><td>'+fmt(r.s,2)+'</td><td>'+(r.pe==null?'—':fmt(r.pe))+' · <b>'+fmt(r.pd)+'</b> · '+(r.op==null?'—':fmt(r.op))+'</td><td>'+fmt(r.mon)+'</td><td>'+(r.rev==null?'—':fmt(r.rev/1000))+'</td></tr>').join('')+'</tbody></table>';
  h+='<details><summary>Звідки крива виходу на рівень</summary><div class="sub">Магазини, що відкрились у межах архіву «Чеки з 2023» (перший місяць пізніше за початок архіву). Місяць відкриття не рахуємо, далі чеки на день з поправкою на сезон діляться на рівень магазину. Зніміть позначку, якщо магазин не відкривався з нуля (наприклад, перейшов в управління).</div><table><thead><tr><th></th><th>Магазин</th><th>перший місяць</th><th>місяців</th><th>рівень</th></tr></thead><tbody>'+
    RM.stores.map(s=>'<tr><td><input type="checkbox" data-grr="'+esc(s.name)+'"'+(GR.rampOff[s.name]?'':' checked')+'></td><td>'+esc(s.name)+'</td><td>'+s.first+'</td><td>'+s.n+'</td><td class="sub">'+esc(s.lvlNote)+'</td></tr>').join('')+'</tbody></table>'+
    '<details><summary>Точність по магазинах</summary><table><thead><tr><th>Магазин</th><th>аналоги</th><th>факт</th><th>прогноз</th><th>похибка</th></tr></thead><tbody>'+bt.R.map(r=>'<tr><td>'+esc(r.name)+'</td><td class="sub">'+esc(r.an.join(', '))+'</td><td>'+fmt(r.fact)+'</td><td>'+fmt(r.pred)+'</td><td>'+fmt(r.ape*100,0)+' %</td></tr>').join('')+'</tbody></table></details></details>';
  el.innerHTML=h;
  document.getElementById('grstart').onchange=e=>{GR.start=e.target.value||null; grScenarios(f)};
  el.querySelectorAll('[data-grr]').forEach(c=>c.onchange=()=>{GR.rampOff[c.dataset.grr]=!c.checked; grScenarios(f)}) }
const _grFxRender=fxRender;
fxRender=function(f){ _grFxRender(f); if(document.getElementById('grscenb')&&FX.data){ try{ grScenarios(f); grFormats(f) }catch(e){} } };

// ---------- формати: до 4 варіантів (відділи, графік, площа) на одній точці
function grFormats(f){ const el=document.getElementById('grfmtb'); if(!el)return; const D=FX.data, per=fxPeriod(D,12), key=f.name, V=GR.V[key]=GR.V[key]||[];
  const own=Object.keys(D.stores).sort((a,b)=>a.localeCompare(b,'uk'));
  let h='<div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn" type="button" id="grvadd"'+(V.length>=4?' disabled':'')+'>+ Поточні налаштування як варіант</button>'+
    '<select id="grvlike"'+(V.length>=4?' disabled':'')+'><option value="">+ Формат як у магазині…</option>'+own.map(n=>'<option>'+esc(n)+'</option>').join('')+'</select></div>';
  if(!V.length){ el.innerHTML=h+'<div class="sub" style="margin-top:6px">Додайте 2–4 варіанти: наприклад, поточний набір відділів, «як Токіо» і «як Ера». Для кожного порахую чеки, виторг і канібалізацію поруч.</div>'; grFmtBind(f); return }
  const j=sel, keepA=f.area, R=V.map(v=>{ const F=fxForecast(D,v.analogs,v.deps,per), SC=F.med?fxSchedule(F.med,v.analogs,v.open,v.close):null; let hf=null;
    try{ f.area=v.area||keepA; cache={}; hf=forecastFor(j) }finally{ f.area=keepA; cache={} }
    const day=SC&&SC.total?SC.total:F.med; return {v,day,avg:F.avg,rev:day&&F.avg?day*F.avg*30.4:null,huff:hf&&hf.med,can:hf&&hf.can?hf.can.reduce((t,x)=>t+(x.ch||0),0):null} });
  const best=Math.max(...R.map(r=>r.rev||0));
  h+='<table style="margin-top:8px"><thead><tr><th></th>'+R.map((r,i)=>'<th>'+esc(r.v.name)+' <button class="btn" type="button" data-grvdel="'+i+'" aria-label="Прибрати варіант" style="padding:0 6px">×</button></th>').join('')+'</tr></thead><tbody>'+
    [['Відділи',r=>r.v.deps.length?esc(r.v.deps.join(', ')):'базовий асортимент'],['Графік',r=>r.v.open+':00–'+r.v.close+':00'],['Площа, м²',r=>r.v.area?fmt(r.v.area):'—'],['Аналоги',r=>esc(r.v.analogs.join(', '))],
     ['Чеків на день (аналоги + графік)',r=>r.day?'<b>'+fmt(r.day)+'</b>':grNa],['Середній чек, грн',r=>r.avg?fmt(r.avg,0):grNa],['Виторг на місяць, млн грн',r=>r.rev?(r.rev===best?'<b>':'')+fmt(r.rev/1e6,2)+(r.rev===best?'</b>':''):grNa],
     ['Чеків на місяць за Хаффом (з площею)',r=>r.huff?fmt(r.huff):grNa],['Забере у ваших, чеків/міс.',r=>r.can==null?grNa:'−'+fmt(r.can)]]
    .map(([l,fn])=>'<tr><td>'+l+'</td>'+R.map(r=>'<td>'+fn(r)+'</td>').join('')+'</tr>').join('')+'</tbody></table><div class="sub">«Як у магазині» бере відділи й години роботи цього магазину, площа лишається площею точки. Площа впливає лише на модель Хаффа; прогноз за аналогами від площі не залежить. Варіанти зберігаються, поки відкрита сторінка.</div>';
  el.innerHTML=h; grFmtBind(f) }
function grFmtBind(f){ const V=GR.V[f.name], D=FX.data;
  const a=document.getElementById('grvadd'); if(a)a.onclick=()=>{ if(V.length>=4)return; V.push({name:'Варіант '+String.fromCharCode(65+V.length),analogs:[...(FXST.analogs||[])],deps:[...(FXST.deps||[])],open:FXST.open,close:FXST.close,area:f.area}); grFormats(f) };
  const l=document.getElementById('grvlike'); if(l)l.onchange=()=>{ const n=l.value; if(!n||V.length>=4)return; const s=fxStore(D,n,fxPeriod(D,12)), hp=fxHourProfile(n);
    let o=FXST.open,c=FXST.close; if(hp){const op=hp.open.map((x,i)=>x?i:-1).filter(i=>i>=0); if(op.length===24){o=0;c=24} else if(op.length){o=op[0]; c=op[op.length-1]+1}}
    V.push({name:'як «'+n+'»',analogs:[...(FXST.analogs||[])],deps:s?Object.keys(D.deps).filter(d=>(s.cov[d]||0)>=FX_HAS):[],open:o,close:c,area:f.area}); grFormats(f) };
  document.querySelectorAll('[data-grvdel]').forEach(b=>b.onclick=()=>{ V.splice(+b.dataset.grvdel,1); grFormats(f) }) }

// ---------- канібалізація: перетин зон і рівень ризику
function grCannib(f){ const el=document.getElementById('grcanb'); if(!el)return; const fc=forecastFor(sel), hasPop=!!(B.meta&&B.meta.pop);
  const own=facs.map((o,k)=>[o,k]).filter(([o,k])=>o.kind==='own'&&k!==sel&&o.D);
  let zp=0; const ov={}; B.hex.forEach(h=>{ if(!h[8])return; const d=walk(f,h[6],h[7]); if(d==null||d>800)return; zp+=h[8]; own.forEach(([o])=>{const e=walk(o,h[6],h[7]); if(e!=null&&e<=800)ov[o.name]=(ov[o.name]||0)+h[8]}) });
  const rows=own.map(([o])=>{ const c=fc&&fc.can?fc.can.find(x=>x.o===o):null; return {o,ov:ov[o.name]||0,loss:c?c.loss:0,ch:c?c.ch:null} }).filter(r=>r.ov>0||r.loss>0.005).sort((a,b)=>b.loss-a.loss);
  const worst=rows.length?Math.max(...rows.map(r=>r.loss)):0, sev=grSev(worst); GR.canSev=fc&&fc.can?sev:null;
  let h='<div class="kpis">'+kpi(fc&&fc.can?grChip(sev,GR_SEVC[sev]):'—','рівень ризику канібалізації','розрахунок · робочі пороги','')+
    kpi(hasPop&&zp?fmt(Object.values(ov).length?Math.round(Math.max(...Object.values(ov))/zp*100):0)+' %':'—','жителів 10-хв зони, які вже в 10 хв від вашого магазину (найбільший перетин)','WorldPop · OSM','')+
    kpi(fc&&fc.can?'−'+fmt(fc.can.reduce((t,x)=>t+(x.ch||0),0)):'—','чеків на місяць забере у ваших магазинів','модель Хаффа','')+'</div>';
  h+=rows.length?'<table style="margin-top:8px"><thead><tr><th>Ваш магазин</th><th>спільних жителів</th><th>покупців забере</th><th>чеків/міс.</th><th>ризик</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>SPAR «'+esc(r.o.name)+'»</td><td>'+(hasPop?fmt(Math.round(r.ov/10)*10)+(zp?'<span class="m">'+fmt(r.ov/zp*100,0)+' % зони</span>':''):'—')+'</td><td>'+pct(r.loss)+'</td><td>'+(r.ch==null?grNa:'−'+fmt(r.ch))+'</td><td>'+grChip(grSev(r.loss),GR_SEVC[grSev(r.loss)])+'</td></tr>').join('')+'</tbody></table>':'<div class="sub" style="margin-top:6px">Зона 10 хв пішки не перетинається з зонами ваших магазинів на цій ділянці.</div>';
  h+='<div class="sub" style="margin-top:6px">Ризик — за часткою покупців магазину, яку модель Хаффа віддає новій точці: до 3 % низький, 3–7 % помірний, 7–15 % високий, від 15 % критичний. Пороги робочі, потребують погодження. Перетин зон рахує жителів (WorldPop), які в 10 хв пішки і від нової точки, і від вашого магазину.</div>';
  el.innerHTML=h;
  const c=document.getElementById('grcond'); if(c&&GR.m)fxLoad().then(D=>grConditions(f,GR.m,grScore(GR.m.F),D)).catch(()=>{}) }

// ---------- авто: ізохрони 5 і 10 хв, жителі й конкуренти
function grCarBox(f,m){ const el=document.getElementById('grcarb'); if(!el)return; const F=m.F||{};
  if(!grCarG()){ el.innerHTML=grNa+': дороги для авто з’являться після найближчого оновлення карти (воно запускається автоматично після публікації).'; return }
  const v=k=>F[k]&&F[k].v!=null?fmt(F[k].v):'—';
  el.innerHTML='<label><input type="checkbox" id="grcart"'+(GR.car?' checked':'')+'> Показати зони 5 і 10 хв авто на карті</label>'+
    '<table style="margin-top:6px"><thead><tr><th></th><th>5 хв авто</th><th>10 хв авто</th></tr></thead><tbody>'+row('Жителів ≈',v('popCar5'),v('popCar10'))+row('Продуктових конкурентів',v('compCar5'),v('compCar10'))+row('Будинків','—',v('bldCar10'))+row('Машин на добу',grNa,grNa)+'</tbody></table>'+
    '<div class="sub">Час рахую вулицями OSM за швидкістю класу дороги (головні 40–50 км/год, житлові 25, двори 15), без заторів, світлофорів і одностороннього руху. Відкритих даних про кількість машин по Закарпаттю немає.</div>';
  document.getElementById('grcart').onchange=e=>{GR.car=e.target.checked; draw()} }

// ---------- усі фактори
function grFacBox(f,m){ const el=document.getElementById('grfacb'); if(!el)return; const F=m.F; if(!F){el.innerHTML=grNa; return}
  const all=Object.values(F), have=all.filter(x=>x.v!=null).length, bm=!!grBench(), osm=B.meta.osm?String(B.meta.osm).slice(0,10):'—', pop=B.meta.pop;
  document.querySelector('#grfac summary').textContent='Фактори локації ('+all.length+', з даними '+have+')';
  el.innerHTML=GRP.map(([g,t])=>{ const L=all.filter(x=>x.grp===g); if(!L.length)return ''; return '<h4>'+t+'</h4><table><thead><tr><th></th><th>значення</th><th>медіана мережі</th><th>перцентиль</th></tr></thead><tbody>'+
    L.map(x=>{const p=bm?grPct(x.id,x.v):null, md=bm?grMed(x.id):null; return '<tr><td>'+esc(x.label)+'<span class="m">'+GR_SRC[x.src]+'</span></td><td>'+(x.v==null?grNa:fmt(x.v))+'</td><td>'+(md==null?'—':fmt(md))+'</td><td>'+(p==null?'—':fmt(p,0))+'</td></tr>'}).join('')+'</tbody></table>' }).join('')+
    '<div class="sub" style="margin-top:6px">OpenStreetMap станом на '+esc(osm)+(pop?' · WorldPop '+esc(pop.year)+' (оцінка моделі, CC BY 4.0)':' · населення: немає даних')+'. 5/10/15 хв пішки ≈ 400/800/1200 м вулицями. '+(bm?'Перцентиль — яка частка ваших магазинів має менше значення.':'Медіани з’являться після таблиці порівняння всіх точок.')+'</div>' }

// ---------- карта: ізохрони авто поверх ділянки
const _grDrawTile=drawTile;
drawTile=function(s){ _grDrawTile(s); if(!GR.car||!S||sel<0||!facs[sel]||!grCarG())return; const f=facs[sel]; grCarPrep(f);
  [[6000,[],2.2],[3000,[7,5],1.8]].forEach(([lim,dash,w])=>{ const c=grCarIso(f,lim); if(!c.length)return; ctx.beginPath(); c.forEach(l=>poly(l,true)); ctx.lineWidth=w; ctx.strokeStyle=col.magnet; ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]) }) };

// ---------- аналітичні шари: потенціал території, перенасичення, де відкривати
function grRegData(){ if(GR.reg&&GR.reg.cls===S.classes&&GR.reg.regn===REG)return GR.reg; const R=1200, hasPop=REG.dens.some(d=>d[4]>0);
  const bk=new Map(), key=(x,y)=>Math.floor(x*DXq/R)+','+Math.floor(y*DYq/R), put=(m,q,v)=>{const k=key(q[0],q[1]); (m.get(k)||m.set(k,[]).get(k)).push(v)};
  REG.groc.forEach(g=>{ const c=gcls(g); if(c==='Не конкурент')return; put(bk,[g[0],g[1]],[g[0],g[1]]) });
  const DN=REG.dens.filter(d=>d[2]>0); // лише клітинки з будинками OSM двох областей; WorldPop покриває і сусідні області
  const pk=new Map(); DN.forEach(d=>put(pk,[d[0],d[1]],d)); const own=regionList().filter(r=>r.kind==='own').map(r=>r.q);
  const near=(m,q,f)=>{const i=Math.floor(q[0]*DXq/R), j=Math.floor(q[1]*DYq/R); for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const L=m.get((i+a)+','+(j+b)); if(L)L.forEach(x=>{ if(Math.hypot((x[0]-q[0])*DXq,(x[1]-q[1])*DYq)<=R)f(x) })}};
  const cells=DN.map(d=>{ let dem=0,sup=0; near(pk,d,x=>dem+=hasPop?(x[4]||0):x[2]); near(bk,d,()=>sup++); const ownD=Math.min(...own.map(q=>Math.hypot((q[0]-d[0])*DXq,(q[1]-d[1])*DYq)),1e9);
    return {q:[d[0],d[1]],dem,sup,ownD,pot:dem/(sup+1),sat:dem>0?sup/(dem/1000):null} });
  const qs=(a,p)=>{a=a.filter(x=>x!=null).sort((x,y)=>x-y); return a.length?a[Math.floor((a.length-1)*p)]:null};
  const minDem=hasPop?1000:150, act=cells.filter(c=>c.dem>=minDem);
  const T={cls:S.classes,regn:REG,hasPop,cells:act,potQ:[.5,.75,.9].map(p=>qs(act.map(c=>c.pot),p)),satQ:[.5,.75,.9].map(p=>qs(act.map(c=>c.sat),p))};
  const cand=act.filter(c=>c.ownD>1500).sort((a,b)=>b.pot-a.pot), top=[]; cand.forEach(c=>{ if(top.length<15&&top.every(t=>Math.hypot((t.q[0]-c.q[0])*DXq,(t.q[1]-c.q[1])*DYq)>1500))top.push(c) });
  T.top=top; return GR.reg=T}
const _grThmDraw=drawThematic;
drawThematic=function(){ if(!['potential','saturation','expand'].includes(VIEW.thm))return _grThmDraw(); const t=grRegData(), s=view.s, r=Math.max(2.5,460*s);
  const shade=(v,Q,cols)=>v==null?null:v>=Q[2]?cols[3]:v>=Q[1]?cols[2]:v>=Q[0]?cols[1]:cols[0];
  if(VIEW.thm==='potential'||VIEW.thm==='saturation'){ const pot=VIEW.thm==='potential';
    t.cells.forEach(c=>{ const x=sx(c.q[0]),y=sy(c.q[1]); if(x<-r||x>W+r||y<-r||y>H+r)return; if(pot&&c.ownD<=1200)return;
      const k=shade(pot?c.pot:c.sat,pot?t.potQ:t.satQ,pot?[col.hex2,col.hex3,col.hex4,col.hex5]:[col.other,col.local,col.format,col.direct]); if(!k)return;
      ctx.fillStyle=k; ctx.globalAlpha=.55; ctx.fillRect(x-r,y-r,2*r,2*r); ctx.globalAlpha=1 }) }
  if(VIEW.thm==='expand'){ t.top.forEach((c,i)=>{ const x=sx(c.q[0]),y=sy(c.q[1]), rr=Math.max(9,600*s); if(x<-rr||x>W+rr||y<-rr||y>H+rr)return;
    ctx.beginPath(); ctx.arc(x,y,rr,0,6.3); ctx.fillStyle=col.cand; ctx.globalAlpha=.18; ctx.fill(); ctx.globalAlpha=1; ctx.lineWidth=2; ctx.strokeStyle=col.cand; ctx.stroke();
    ctx.font='700 12px Onest, sans-serif'; ctx.textAlign='center'; ctx.lineWidth=3; ctx.strokeStyle=col.panel; ctx.strokeText(i+1,x,y+4); ctx.fillStyle=col.ink; ctx.fillText(i+1,x,y+4); ctx.textAlign='left' }) } };
const _grThmLeg=thmLegend;
thmLegend=function(){ if(!['potential','saturation','expand'].includes(VIEW.thm))return _grThmLeg(); const t=grRegData(), sw=(c,txt)=>'<div class="li"><span class="sym" style="background:var(--'+c+');opacity:.75"></span>'+txt+'</div>', u=t.hasPop?'жителів':'будинків';
  const nt=t.hasPop?'':'<div class="li sub">Населення ще не підвантажене на карту, тому рахую будинки OSM.</div>';
  if(VIEW.thm==='potential')return '<div class="li" style="font-weight:600;margin-top:4px">Потенціал: '+u+' на 1 продуктовий у радіусі 1,2 км</div>'+sw('hex5','найвищі 10 %')+sw('hex4','75–90 %')+sw('hex3','50–75 %')+sw('hex2','нижча половина')+'<div class="li sub">Зони, де ваш магазин ближче 1,2 км, не зафарбовані. Правило, не висновок.</div>'+nt;
  if(VIEW.thm==='saturation')return '<div class="li" style="font-weight:600;margin-top:4px">Перенасичення: продуктових на 1000 '+u+' в радіусі 1,2 км</div>'+sw('direct','найвищі 10 %')+sw('format','75–90 %')+sw('local','50–75 %')+sw('other','нижча половина')+nt;
  return '<div class="li" style="font-weight:600;margin-top:4px">Де відкривати: 15 зон з найвищим потенціалом, далі 1,5 км від ваших магазинів</div>'+t.top.map((c,i)=>'<div class="li"><button class="btn" type="button" data-grtop="'+i+'" style="padding:1px 6px">'+(i+1)+'</button> '+fmt(c.dem)+' '+u+' · '+c.sup+' продукт.</div>').join('')+'<div class="li sub">Натисніть номер, щоб наблизити й поставити точку. Правило відбору, не висновок.</div>'+nt };
const _grLegend=legend;
legend=function(){ _grLegend(); document.querySelectorAll('[data-grtop]').forEach(b=>b.onclick=()=>{ const c=GR.reg&&GR.reg.top[+b.dataset.grtop]; if(!c)return; fitTo(c.q,1200); placeAt(c.q) }) };

// ---------- етап кандидата: вкладка «Кандидати», стовпчик I «Статус»
const _grSheet=getSheetData;
getSheetData=async function(){ const s=await _grSheet(); try{ const r=await readOpt('Кандидати!A2:I'); s.status={}; (r||[]).forEach(x=>{ const n=str(x[0]), st=str(x[8]); if(n&&st)s.status[n]=GR_STAGES.find(g=>g.toLowerCase()===st.toLowerCase())||st }) }catch(e){} return s };

// ---------- порівняння: рейтинг за балом і порівняння 2–3 точок поруч
const _grCmp=renderCompare;
renderCompare=function(){ _grCmp(); const body=document.getElementById('cmpbody'); if(!body||!CMP)return; grBench();
  const rows=CMP.filter(r=>!r.nodata&&r.F).map(r=>({r,sc:grScore(r.F)})).sort((a,b)=>(b.sc?b.sc.v:-1)-(a.sc?a.sc.v:-1));
  const nm=r=>r.kind==='own'?'SPAR «'+r.name+'»':r.name;
  let h='<details open style="margin:10px 0"><summary>Рейтинг за балом локації</summary><table><thead><tr><th>#</th><th>Точка</th><th>бал</th><th>чеків/міс.</th><th>сильна сторона</th></tr></thead><tbody>'+
    rows.map((x,i)=>{const w=grWhy(x.r.F); return '<tr><td>'+(i+1)+'</td><td>'+esc(nm(x.r))+(x.r.kind==='own'?'':' <span class="badge cand">'+(x.r.temp?'точка':'кандидат')+'</span>')+'</td><td><b>'+(x.sc?fmt(x.sc.v,0):'—')+'</b></td><td>'+(x.r.checks==null?'—':fmt(x.r.checks)+'<span class="m">'+esc(x.r.checksSrc||'')+'</span>')+'</td><td class="sub">'+(w&&w.plus[0]?esc(w.plus[0].x.label):'—')+'</td></tr>'}).join('')+
    '</tbody></table><div class="sub">Бал 0–100: перцентилі ключових факторів серед ваших магазинів, робочі ваги (змінюються в картці точки). 50 — медіана мережі.</div></details>';
  const opts=rows.map((x,i)=>'<option value="'+i+'">'+esc(nm(x.r))+'</option>').join('');
  h+='<details open style="margin:10px 0"><summary>Порівняти 2–3 точки поруч</summary><div class="row" style="flex-wrap:wrap;gap:6px">'+[0,1,2].map(k=>'<select data-grss="'+k+'"><option value="">—</option>'+opts+'</select>').join('')+'</div><div id="grss"></div></details>';
  body.querySelector('h2').closest('div,section').insertAdjacentHTML('afterend',h);
  const pick=()=>{ const ix=[...body.querySelectorAll('[data-grss]')].map(s=>s.value).filter(v=>v!=='').map(Number), P=ix.map(i=>rows[i]); const el=document.getElementById('grss'); if(P.length<2){el.innerHTML='<div class="sub">Оберіть щонайменше дві точки.</div>';return}
    const ids=Object.keys(P[0].r.F); let t='<table style="margin-top:8px"><thead><tr><th></th>'+P.map(p=>'<th>'+esc(nm(p.r))+'</th>').join('')+'</tr></thead><tbody><tr><td><b>Бал</b></td>'+P.map(p=>'<td><b>'+(p.sc?fmt(p.sc.v,0):'—')+'</b></td>').join('')+'</tr>';
    GRP.forEach(([g,tt])=>{ t+='<tr><td colspan="'+(P.length+1)+'"><b>'+tt+'</b></td></tr>'; ids.filter(id=>P[0].r.F[id].grp===g).forEach(id=>{ const vals=P.map(p=>p.r.F[id]?p.r.F[id].v:null), d=P[0].r.F[id].dir, nn=vals.filter(v=>v!=null), bst=d&&nn.length>1?(d>0?Math.max(...nn):Math.min(...nn)):null;
      t+='<tr><td>'+esc(P[0].r.F[id].label)+'</td>'+vals.map(v=>'<td>'+(v==null?'—':(v===bst?'<b>':'')+fmt(v)+(v===bst?'</b>':''))+'</td>').join('')+'</tr>' }) });
    el.innerHTML=t+'</tbody></table><div class="sub">Жирним — краще значення там, де напрям відомий.</div>' };
  body.querySelectorAll('[data-grss]').forEach(s=>s.onchange=pick) };

// ---------- звіт: додаткові слайди перед «Як порахувано»
const _grReport=openReport;
openReport=async function(){ await _grReport(); try{ const deck=document.getElementById('rpdeck'); if(!deck||sel<0)return; const f=facs[sel], m=GR.m&&GR.m.name===f.name?GR.m:metricsFor(sel); let h='';
  const sc=grScore(m.F), why=grWhy(m.F);
  if(sc)h+=rpSlide('Бал локації: '+fmt(sc.v,0)+' з 100','<div class="rptiles"><div><div class="v">'+fmt(sc.v,0)+'</div><div class="l">бал · 50 = медіана ваших магазинів</div></div></div>'+
    (why?'<h3>Сильні сторони</h3><ul>'+(why.plus.map(o=>'<li>'+grWhyTxt(o)+'</li>').join('')||'<li>—</li>')+'</ul><h3>Слабкі сторони</h3><ul>'+(why.minus.map(o=>'<li>'+grWhyTxt(o)+'</li>').join('')||'<li>—</li>')+'</ul>':''),'Перцентилі серед ваших магазинів, робочі ваги');
  if(f.kind!=='own'&&GR.scen){ const s=GR.scen;
    h+=rpSlide('Три сценарії й перші 12 місяців',rpTiles([[s.sc.pess==null?'—':fmt(s.sc.pess),'песимістичний, чеків/день'],[fmt(s.sc.base),'базовий, чеків/день'],[s.sc.opt==null?'—':fmt(s.sc.opt),'оптимістичний, чеків/день']])+
      rpBars(s.rows.map(r=>r.pd),s.rows.map(r=>r.mm.slice(2).replace('-','.')),{h:220})+'<p class="note">Коридор ±'+(s.q==null?'—':fmt(s.q*100,0))+' % — медіанна похибка методу на '+s.bt.n+' ваших магазинах. Стовпчики — базовий сценарій з виходом на рівень і сезоном.</p>','Розрахунок, не рішення') }
  const can=document.getElementById('grcanb'); if(f.kind!=='own'&&can)h+=rpSlide('Канібалізація: ризик '+(GR.canSev||'—'),can.innerHTML,'Модель Хаффа · WorldPop · робочі пороги');
  const V=GR.V[f.name]; if(V&&V.length){const fm=document.getElementById('grfmtb'); if(fm){const t=fm.querySelector('table'); if(t)h+=rpSlide('Формати: '+V.length+' варіанти',t.outerHTML,'Розрахунок за аналогами й графіком')}}
  if(!h)return; const tmp=document.createElement('div'); tmp.innerHTML=h; const last=deck.lastElementChild; [...tmp.children].forEach(c=>deck.insertBefore(c,last));
  deck.querySelectorAll('.rpslide footer span').forEach((s,i)=>s.textContent=i+1); const st=document.getElementById('rpst'); if(st)st.textContent=deck.children.length+' слайдів' }catch(e){ console.log('georetail report',e) } };
