"use strict";
// ---------- Прогноз за відділами, графіком роботи й аналогами
// Дані: вкладки «Чеки з 2023», «Групи по місяцях», «Групи по годинах», «Відділи» таблиці «Геоаналітика — дані».
// Усі числа — з цих вкладок; якщо даних немає, показуємо «Немає даних».
const FX={data:null,loading:null,err:null};
const FXN=v=>{ if(v===''||v==null)return 0; const n=typeof v==='number'?v:parseFloat(String(v).replace(/\s/g,'').replace(',','.')); return isNaN(n)?0:n };
const SKIP_DEP=new Set(['Базовий асортимент','Службові (не враховувати)']);
function fxDaysIn(m){const [y,mo]=m.split('-').map(Number); return new Date(y,mo,0).getDate()}

// Розбір рядків вкладок у структури. rows — масиви значень без заголовка.
function fxParse(ch,gm,gh,dep){
  const D={stores:{},deps:{},grpDep:{},months:[],hourStores:{}};
  (dep||[]).forEach(r=>{const g=String(r[0]||'').trim(), d=String(r[1]||'').trim(); if(g&&d)D.grpDep[g]=d});
  // помісячні чеки з архіву
  (ch||[]).forEach(r=>{const s=String(r[0]||'').trim(), m=month(r[1]); if(!s||!/^\d{4}-\d{2}$/.test(m))return;
    const st=D.stores[s]=D.stores[s]||{m:{},g:{}}; st.m[m]={checks:FXN(r[2]),rev:FXN(r[3]),days:FXN(r[4])||fxDaysIn(m),first:String(r[5]||'')}});
  // групи по місяцях: магазин × місяць × група
  const mset=new Set();
  (gm||[]).forEach(r=>{const s=String(r[0]||'').trim(), m=month(r[1]), g=String(r[2]||'').trim(); if(!s||!g||!/^\d{4}-\d{2}$/.test(m))return; mset.add(m);
    const st=D.stores[s]=D.stores[s]||{m:{},g:{}}; const mm=st.g[m]=st.g[m]||{total:FXN(r[3]),gr:{}};
    mm.gr[g]={w:FXN(r[4]),only:FXN(r[5]),sumw:FXN(r[6]),sale:FXN(r[7])}});
  D.months=[...mset].sort();
  // групи по годинах: магазин × будні/вихідні × група → 24 години чеків і продажів
  (gh||[]).forEach(r=>{const s=String(r[0]||'').trim(), dt=String(r[1]||'').trim()==='вихідні'?'we':'wd', days=FXN(r[2]), g=String(r[3]||'').trim(); if(!s||!g)return;
    const h=D.hourStores[s]=D.hourStores[s]||{wd:{days:0,gr:{}},we:{days:0,gr:{}}}; h[dt].days=days;
    h[dt].gr[g]={c:r.slice(4,28).map(FXN),s:r.slice(28,52).map(FXN)}});
  const depSet=new Set(Object.values(D.grpDep)); depSet.forEach(d=>{if(!SKIP_DEP.has(d))D.deps[d]=true});
  return D}

async function fxLoad(){ if(FX.data)return FX.data; if(FX.loading)return FX.loading;
  FX.loading=(async()=>{ const [ch,gm,gh,dep]=await Promise.all([readOpt('Чеки з 2023!A2:F'),readOpt('Групи по місяцях!A2:H'),readOpt('Групи по годинах!A2:AZ'),readOpt('Відділи!A2:B')]);
    if(!ch||!gm||!dep)throw new Error('немає вкладок «Чеки з 2023», «Групи по місяцях» або «Відділи»');
    FX.data=fxParse(ch,gm,gh||[],dep); return FX.data })();
  try{return await FX.loading}catch(e){FX.err=e.message||String(e); FX.loading=null; throw e} }

// Останні n повних місяців, які є в «Групах по місяцях» (поточний неповний місяць не беремо)
function fxPeriod(D,n){const now=new Date(), cur=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'); const ms=D.months.filter(m=>m<cur); return ms.slice(-n)}

// Показники одного магазину за період: чеки на день, середній чек, частка відділу «лише з ним» і охоплення
function fxStore(D,name,per){const st=D.stores[name]; if(!st)return null; let chk=0,rev=0,days=0,tot=0; const only={},cov={},sale={};
  per.forEach(m=>{const a=st.m[m]; if(a&&a.checks>0){chk+=a.checks; rev+=a.rev; days+=a.days||fxDaysIn(m)}
    const g=st.g[m]; if(!g)return; tot+=g.total; Object.entries(g.gr).forEach(([gn,v])=>{const d=D.grpDep[gn]; if(!d||SKIP_DEP.has(d))return; only[d]=(only[d]||0)+v.only; cov[d]=(cov[d]||0)+v.w; sale[d]=(sale[d]||0)+v.sale})});
  if(!days||!tot)return null; const sh={},cv={},sl={}; Object.keys(only).forEach(d=>{sh[d]=only[d]/tot; cv[d]=cov[d]/tot; sl[d]=sale[d]/days});
  return {name,perday:chk/days,avg:rev/chk,days,share:sh,cov:cv,saleDay:sl,months:per.filter(m=>st.m[m]&&st.m[m].checks>0)}}

const fxMed=a=>{a=a.filter(x=>x!=null&&isFinite(x)).sort((x,y)=>x-y); if(!a.length)return null; const k=a.length>>1; return a.length%2?a[k]:(a[k-1]+a[k])/2};
const FX_HAS=0.005; // відділ є в магазині, якщо його товар у ≥0,5 % чеків

// Мережеві медіани частки й охоплення відділу — серед магазинів, де відділ є
function fxNet(D,per){const all=Object.keys(D.stores).map(s=>fxStore(D,s,per)).filter(Boolean), out={};
  Object.keys(D.deps).forEach(d=>{const has=all.filter(x=>(x.cov[d]||0)>=FX_HAS); out[d]={share:fxMed(has.map(x=>x.share[d])),cov:fxMed(has.map(x=>x.cov[d])),n:has.length}}); return out}

// Головний розрахунок: аналоги × відділи → чеки на день
function fxForecast(D,analogs,deps,per){const net=fxNet(D,per), R=[];
  analogs.forEach(a=>{const s=fxStore(D,a,per); if(!s)return;
    const own=Object.keys(D.deps).filter(d=>(s.cov[d]||0)>=FX_HAS), coreSh=own.reduce((t,d)=>t+(s.share[d]||0),0), core=s.perday*(1-coreSh);
    const used={}; let add=0; deps.forEach(d=>{const own1=(s.cov[d]||0)>=FX_HAS, v=own1?s.share[d]:(net[d]&&net[d].share); used[d]={v:v||0,src:own1?'цей магазин':net[d]&&net[d].n?'медіана '+net[d].n+' магазинів':'немає даних'}; add+=v||0});
    const day=add<.95?core/(1-add):null;
    R.push({a,perday:s.perday,avg:s.avg,core,day,used,own,s})});
  const days=R.map(r=>r.day).filter(Boolean);
  return {R,net,med:fxMed(days),lo:days.length?Math.min(...days):null,hi:days.length?Math.max(...days):null,avg:fxMed(R.map(r=>r.avg)),per}}

// Сезонність з «Чеки з 2023»: медіана індексів магазинів за повні роки
function fxSeason(D){const idx=Array.from({length:12},()=>[]), years={};
  Object.values(D.stores).forEach(st=>{const by={}; Object.entries(st.m).forEach(([m,a])=>{const y=m.slice(0,4); if(a.checks>0&&a.days>=fxDaysIn(m)-1)(by[y]=by[y]||{})[+m.slice(5)]=a.checks/a.days});
    Object.entries(by).forEach(([y,mm])=>{const k=Object.keys(mm); if(k.length<12)return; years[y]=1; const mean=k.reduce((t,i)=>t+mm[i],0)/12; k.forEach(i=>idx[i-1].push(mm[i]/mean))})});
  return {idx:idx.map(a=>fxMed(a)),years:Object.keys(years).sort(),n:idx[0].length}}

// Погодинний профіль: усі чеки магазину по годинах ≈ з вкладки «Години» (останній місяць); нічні години — за цілодобовим магазином
function fxHourProfile(name){ if(!S||!S.hours)return null; const rows=S.hours.filter(h=>h.store===name); if(!rows.length)return null;
  const m=rows.map(h=>h.month).sort().pop(), by=Array(24).fill(0); rows.filter(h=>h.month===m).forEach(h=>{by[h.hr]+=h.checks}); const all=by.reduce((t,x)=>t+x,0); if(!all)return null;
  return {month:m,share:by.map(x=>x/all),open:by.map(x=>x/all>=.004)}}
function fx24(){ if(!S||!S.hours)return null; const st=[...new Set(S.hours.map(h=>h.store))]; let best=null;
  st.forEach(n=>{const p=fxHourProfile(n); if(p&&p.share.every(x=>x>0)&&(!best||n==='Кошик'))best={name:n,p}}); return best}
// Чеки на день за графіком: прогноз дня × частка годин графіка; години, коли аналоги закриті, — за цілодобовим магазином
function fxSchedule(day,analogs,open,close){const P=analogs.map(a=>fxHourProfile(a)).filter(Boolean); if(!P.length||!day)return null;
  const raw=Array(24).fill(0).map((_,h)=>fxMed(P.map(p=>p.open[h]?p.share[h]:null))), tot=raw.reduce((t,x)=>t+(x||0),0), base=raw.map(x=>x==null?null:x/tot), r24=fx24(), hrs=[];
  const inS=h=>open<close?(h>=open&&h<close):(h>=open||h<close);
  // спільні години аналогів сумуються до 1; якщо графік ширший — добираємо години за цілодобовим магазином відносно 8–21
  const ref=r24?[...Array(14).keys()].map(i=>i+8).reduce((t,h)=>t+r24.p.share[h],0):null, refA=[...Array(14).keys()].map(i=>i+8).reduce((t,h)=>t+(base[h]||0),0);
  for(let h=0;h<24;h++){ if(!inS(h)){hrs.push({h,v:0,src:'закрито'});continue}
    if(base[h]!=null)hrs.push({h,v:day*base[h],src:'аналоги'});
    else if(r24&&ref&&refA)hrs.push({h,v:day*refA*r24.p.share[h]/ref,src:'за «'+r24.name+'»'});
    else hrs.push({h,v:null,src:'немає даних'}) }
  return {hrs,total:hrs.reduce((t,x)=>t+(x.v||0),0),r24:r24&&r24.name}}

// ---------- блок у картці точки
const FXST={analogs:null,deps:null,open:7,close:23,key:null};
// Аналоги за замовчуванням для окремих точок (погоджено з Юлією 04.12.2026)
const FX_PRESET={'SPAR Корона (експрес)':['Токіо','Ера','Буковель']};
// Вибір аналогів запам'ятовується для кожної точки в цьому браузері
function fxAnKey(f){ return f.temp?'q:'+f.q.join(','):f.name }
function fxAnLoad(f){ try{ const m=JSON.parse(localStorage.getItem('fxAn')||'{}'); return m[fxAnKey(f)]||null }catch(e){ return null } }
function fxAnSave(f){ try{ const m=JSON.parse(localStorage.getItem('fxAn')||'{}'); m[fxAnKey(f)]=FXST.analogs; localStorage.setItem('fxAn',JSON.stringify(m)) }catch(e){} }
function fxDefaults(f){ if(FXST.key===fxAnKey(f)&&FXST.analogs)return; FXST.key=fxAnKey(f);
  const D=FX.data, own=facs.filter(o=>o.kind==='own'&&D&&D.stores[o.name]).map(o=>({n:o.name,d:distQ(f.q,o.q)})).sort((a,b)=>a.d-b.d);
  const ok=a=>a&&a.length&&a.every(n=>D&&D.stores[n]), saved=fxAnLoad(f), pre=FX_PRESET[f.name];
  FXST.analogs=ok(saved)?saved:ok(pre)?pre.slice():own.slice(0,3).map(o=>o.n); if(FXST.analogs.length<3&&!ok(saved)&&!ok(pre)&&D)FXST.analogs=Object.keys(D.stores).slice(0,3);
  FXST.deps=['Food to go','Тютюн'].filter(d=>D&&D.deps[d]) }
function fxBlock(f){ if(f.kind==='own')return '';
  return '<details open id="fxbox"><summary>Прогноз за відділами й графіком</summary><div id="fxbody" class="sub">Завантажую дані з таблиці…</div></details>'}
async function fxMount(f){ const el=document.getElementById('fxbody'); if(!el)return;
  try{ await fxLoad() }catch(e){ el.innerHTML='<span class="na">Немає даних: '+esc(e.message||String(e))+'</span>'; return }
  fxDefaults(f); fxRender(f) }
function fxRender(f){ const el=document.getElementById('fxbody'); if(!el)return; const D=FX.data, per=fxPeriod(D,12);
  const names=Object.keys(D.stores).sort((a,b)=>a.localeCompare(b,'uk')), deps=Object.keys(D.deps).sort((a,b)=>a.localeCompare(b,'uk'));
  const F=fxForecast(D,FXST.analogs,FXST.deps,per), SE=fxSeason(D), SC=F.med?fxSchedule(F.med,FXST.analogs,FXST.open,FXST.close):null;
  const nf=v=>v==null?'<span class="na">—</span>':fmt(v), H=[...Array(25).keys()];
  let h='<div class="fxgrid"><div><b>Аналоги</b><div class="fxchips">'+names.map(n=>'<label><input type="checkbox" data-an="'+esc(n)+'"'+(FXST.analogs.includes(n)?' checked':'')+'>'+esc(n)+'</label>').join('')+'</div></div>'+
    '<div><b>Відділи</b><div class="fxchips">'+deps.map(d=>'<label><input type="checkbox" data-dep="'+esc(d)+'"'+(FXST.deps.includes(d)?' checked':'')+'>'+esc(d)+'</label>').join('')+'</div></div>'+
    '<div><b>Графік</b> <select id="fxo">'+H.slice(0,24).map(x=>'<option'+(x===FXST.open?' selected':'')+'>'+x+'</option>').join('')+'</select> – <select id="fxc">'+H.slice(1).map(x=>'<option'+(x===FXST.close?' selected':'')+'>'+x+'</option>').join('')+'</select> <span class="sub">(0–24 = цілодобово)</span></div></div>';
  h+='<div class="kpis" style="margin-top:10px">'+kpi(nf(F.med),'чеків на день, медіана аналогів (діапазон '+nf(F.lo)+'–'+nf(F.hi)+')','розрахунок · аналоги',' ')+
    kpi(nf(SC?SC.total:null),'чеків на день за графіком '+FXST.open+':00–'+FXST.close+':00','розрахунок · погодинний профіль',' ')+
    kpi(F.avg?fmt(F.avg,0)+' грн':nf(null),'середній чек, медіана аналогів','ваша таблиця',' ')+
    kpi(F.med&&F.avg?fmt(F.med*F.avg*30.4/1e6,1)+' млн грн':nf(null),'виторг на місяць ≈ чеки × середній чек × 30,4','розрахунок',' ')+'</div>';
  h+='<div class="row noprint" style="margin:8px 0"><button class="btn" id="fxrep" type="button">Звіт по точці / PDF</button><button class="btn" id="fxshare" type="button">Посилання для колег</button><span class="sub" id="fxshmsg" role="status"></span></div>';
  h+='<div class="sub">Період: '+(per[0]||'—')+' — '+(per[per.length-1]||'—')+'. «Ядро» — чеки аналога без чеків, де куплено лише товар одного з відділів. До ядра додаємо ввімкнені відділи з часткою, як у цього аналога, або медіаною мережі, якщо в аналога відділу немає. Внесок відділу — верхня межа.</div>';
  h+='<table style="margin-top:8px"><thead><tr><th>Аналог</th><th>чеків/день факт</th><th>ядро</th><th>прогноз</th><th>сер. чек</th></tr></thead><tbody>'+F.R.map(r=>'<tr><td>'+esc(r.a)+'</td><td>'+fmt(r.perday)+'</td><td>'+fmt(r.core)+'</td><td><b>'+nf(r.day)+'</b></td><td>'+fmt(r.avg)+'</td></tr>').join('')+'</tbody></table>';
  h+='<h4>Внесок відділів, % чеків «лише з відділом»</h4><table><thead><tr><th>Відділ</th>'+F.R.map(r=>'<th>'+esc(r.a)+'</th>').join('')+'<th>мережа</th></tr></thead><tbody>'+FXST.deps.map(d=>'<tr><td>'+esc(d)+'</td>'+F.R.map(r=>'<td>'+(r.used[d]?fmt(r.used[d].v*100,1)+' %'+(r.used[d].src==='цей магазин'?'':' *'):'—')+'</td>').join('')+'<td>'+(F.net[d]&&F.net[d].share!=null?fmt(F.net[d].share*100,1)+' %':'—')+'</td></tr>').join('')+'</tbody></table><div class="sub">* в аналога цього відділу немає, взято медіану мережі.</div>';
  if(SC){const mx=Math.max(...SC.hrs.map(x=>x.v||0))||1; h+='<h4>По годинах за графіком</h4><div class="fxbars">'+SC.hrs.map(x=>'<div title="'+x.h+':00 · '+(x.v==null?'немає даних':fmt(x.v)+' чеків')+' · '+x.src+'"><i style="height:'+((x.v||0)/mx*100).toFixed(0)+'%"'+(x.src.startsWith('за ')?' class="n"':'')+'></i><span>'+x.h+'</span></div>').join('')+'</div><div class="sub">Нічні години, коли аналоги закриті, оцінено за профілем цілодобового магазину'+(SC.r24?' «'+esc(SC.r24)+'»':'')+' (світлі стовпчики). Профілі — вкладка «Години», останній місяць.</div>'}
  if(F.med&&SE.n){const iv=SE.idx.filter(x=>x!=null), yr=iv.length?iv.reduce((t,x)=>t+x,0)/iv.length:1; h+='<h4>По місяцях року</h4><table><thead><tr><th>Місяць</th><th>індекс</th><th>чеків/день</th><th>чеків/міс.</th></tr></thead><tbody>'+SE.idx.map((ix,i)=>ix==null?'':'<tr><td>'+MON[i+1]+'</td><td>'+fmt(ix,2)+'</td><td>'+fmt(F.med*ix/yr)+'</td><td>'+fmt(F.med*ix/yr*new Date(2027,i+1,0).getDate())+'</td></tr>').join('')+'</tbody></table><div class="sub">Сезонний індекс — медіана '+SE.n+' магазино-років ('+SE.years.join(', ')+'), «Чеки з 2023».</div>'}
  if(F.med){const rows=FXST.deps.map(d=>{const c=F.R.map(r=>(r.s.cov[d]||0)>=FX_HAS?r.s.cov[d]:F.net[d]&&F.net[d].cov).filter(x=>x!=null); return [d,fxMed(c)]});
    h+='<h4>Попит по відділах</h4><table><thead><tr><th>Відділ</th><th>частка чеків з відділом</th><th>чеків з відділом на день</th></tr></thead><tbody>'+rows.map(([d,c])=>'<tr><td>'+esc(d)+'</td><td>'+(c==null?'—':fmt(c*100,1)+' %')+'</td><td>'+(c==null?'—':fmt(F.med*c))+'</td></tr>').join('')+'</tbody></table>'}
  el.innerHTML=h;
  el.querySelectorAll('[data-an]').forEach(c=>c.onchange=()=>{const n=c.dataset.an; FXST.analogs=c.checked?[...FXST.analogs,n]:FXST.analogs.filter(x=>x!==n); fxAnSave(f); fxRender(f)});
  el.querySelectorAll('[data-dep]').forEach(c=>c.onchange=()=>{const n=c.dataset.dep; FXST.deps=c.checked?[...FXST.deps,n]:FXST.deps.filter(x=>x!==n); fxRender(f)});
  const rb=document.getElementById('fxrep'); if(rb)rb.onclick=()=>{if(typeof openReport==='function')openReport()};
  const sb=document.getElementById('fxshare'); if(sb)sb.onclick=()=>fxShare(f);
  document.getElementById('fxo').onchange=e=>{FXST.open=+e.target.value; fxRender(f)};
  document.getElementById('fxc').onchange=e=>{FXST.close=+e.target.value; fxRender(f)} }

/* Посилання на розрахунок: усе в адресі, нічого не зберігається окремо */
function fxCalcUrl(f){ const p=new URLSearchParams();
  if(f.temp){const ll=q2ll(f.q[0],f.q[1]); p.set('la',ll[1].toFixed(6)); p.set('lo',ll[0].toFixed(6)); if(f.area)p.set('ar',Math.round(f.area))}
  else p.set('n',f.name);
  p.set('an',(FXST.analogs||[]).join('|')); p.set('dp',(FXST.deps||[]).join('|')); p.set('o',FXST.open); p.set('c',FXST.close);
  return location.origin+location.pathname+'#calc='+encodeURIComponent(p.toString()) }
async function fxShare(f){ const u=fxCalcUrl(f), m=document.getElementById('fxshmsg');
  let ok=false; try{await navigator.clipboard.writeText(u); ok=true}catch(e){}
  if(m){m.innerHTML=(ok?' Скопійовано. ':' Скопіюйте: ')+'<input readonly style="width:260px" value="'+esc(u)+'" onfocus="this.select()">'}}
function fxApplyHash(){ const h=location.hash.slice(1); if(!h.startsWith('calc='))return false;
  let p; try{p=new URLSearchParams(decodeURIComponent(h.slice(5)))}catch(e){return false}
  const sp=k=>(p.get(k)||'').split('|').filter(Boolean), f0={analogs:sp('an'),deps:sp('dp'),open:+p.get('o'),close:+p.get('c')};
  let f=null;
  if(p.get('n')){f=facs.find(x=>x.name===p.get('n'))}
  else if(p.get('la')){ const q=toQ(+p.get('la'),+p.get('lo'));
    f=temp.find(t=>t.q[0]===q[0]&&t.q[1]===q[1]);
    if(!f){addTemp(q); f=temp[temp.length-1]; if(+p.get('ar')){f.area=+p.get('ar'); f.areaNote='з посилання'; f.areaFromSheet=false; cache={}}} }
  if(!f)return false;
  FXST.key=fxAnKey(f); FXST.analogs=f0.analogs; FXST.deps=f0.deps;
  if(Number.isFinite(f0.open))FXST.open=f0.open; if(Number.isFinite(f0.close)&&f0.close>0)FXST.close=f0.close;
  select(facs.indexOf(f)); return true }
addEventListener('hashchange',()=>{ if(typeof S!=='undefined'&&S)fxApplyHash() });
