"use strict";
// ---------- Концепція точки: що поставити, що додати в асортимент, які події врахувати.
// Дані: вкладки «Відгуки конкурентів», «Події», «Чеки по днях» таблиці «Геоаналітика — дані»; точки OpenStreetMap навколо.
// Усе тут — робочі гіпотези з посиланням на джерело, не рішення.

// Теми з відгуків покупців конкурентів → що робити нам
const CC_THEMES=[
 {k:'coffee',t:'Кава',re:/кав|бариста|молок|еспресо|капучино|латте/i,
  fix:'Професійна кавомашина, стандарт порції й рецептури, швидка видача',
  why:'кава — причина повертатися щоранку, і саме на неї скаржаться'},
 {k:'queue',t:'Черги й каси',re:/черг|повільн.{0,8}кас|одна каса|незручні каси|зависанн|термінал|чекання|чекати|чекають/i,
  fix:'Каси самообслуговування (КСО) + друга каса в пікові години',
  why:'швидкість на касі — головна скарга поруч'},
 {k:'change',t:'Решта й оплата',re:/решт|не видають .{0,10}чек|паперовий чек/i,
  fix:'Розмінний фонд на кожній касі, оплата карткою й QR, чек завжди',
  why:'«немає решти» повторюється в кількох місцях'},
 {k:'price',t:'Цінники',re:/цінник|ціна на касі|акції не прибрані|не збігаються|не відповідають/i,
  fix:'Електронні цінники або щоденна звірка акцій перед відкриттям',
  why:'розбіжність цінника й каси — часта скарга'},
 {k:'staff',t:'Ввічливість і охорона',re:/хамств|груб|неввічлив|чіпляєть|звинувачу/i,
  fix:'Стандарт сервісу й навчання касирів; охорона без тиску на покупців',
  why:'на грубість скаржаться майже всюди'},
 {k:'fresh',t:'Свіжість',re:/несвіж|гнил|прострочк|прострочен|сторонній предмет/i,
  fix:'Контроль термінів, ротація «перший прийшов — перший пішов», менші й частіші поставки свіжого',
  why:'свіжість — слабке місце великих сусідів'},
 {k:'fastfood',t:'Швидка готова їжа',re:/хв навіть|20–60 хв|плутають|забули про замовлення/i,
  fix:'Food to go з видачею за 2–3 хвилини: готові сендвічі, хот-доги, розігрів',
  why:'поруч люди довго чекають на готову їжу'},
 {k:'cold',t:'Холодні напої',re:/не охолоджують|теплі напої|немає напоїв/i,
  fix:'Холодильники з водою й напоями біля входу, контроль температури',
  why:'скарги на теплі або відсутні напої'},
 {k:'clean',t:'Чистота й запах',re:/запах|бардак|затоплення|брудн/i,
  fix:'Стандарт чистоти залу й входу, вентиляція',why:'скарги на запах і безлад'},
 {k:'wc',t:'Туалет і серветки',re:/туалет|серветк/i,
  fix:'Якщо будуть місця, щоб поїсти: серветки, вода для рук, туалет або вказівник',why:'на це скаржаться в кафе поруч'},
 {k:'bag',t:'Пакети',re:/пакет додають/i,fix:'Пакет лише за згодою покупця',why:'пакет «мовчки» дратує'},
 {k:'alco',t:'Алкоголь на розлив',re:/на розлив|напідпитку/i,
  fix:'Не продавати алкоголь на розлив біля входу, щоб не збирались компанії напідпитку',why:'це відштовхує інших покупців'}];
const CC_PRAISE=[
 {k:'h24',re:/цілодобово/i,t:'Цілодобова робота',use:'Графік: свідомо вирішити, чи працювати довше або цілодобово'},
 {k:'bake',re:/випічк|круасан|булоч/i,t:'Свіжа випічка',use:'Свіжа випічка вранці — привід повертатися'},
 {k:'coffeeok',re:/кав/i,t:'Кава',use:'Ранкова кава — головний генератор повторних візитів'},
 {k:'local',re:/локальн|сир|вина|сувенір|дегустац|чаї/i,t:'Локальні продукти для туристів',use:'Невелика «закарпатська полиця»: сири, вино, чаї, сувеніри'},
 {k:'promo',re:/акці|знижк/i,t:'Акції',use:'Видимі акції тижня й вихідного дня'},
 {k:'fastcash',re:/швидкі каси/i,t:'Швидкі каси',use:'Швидкість на касі цінують'}];

// Категорії, яких може не бути поруч: постачальники в OSM (тип точки) і що підказує попит
const CC_CATS=[
 {t:'Кава з собою',imp:1,theme:'coffee',v:['cafe','coffee'],dep:/кав/i,drv:['office5','univ10','stops5']},
 {t:'Food to go: хот-доги, піца, сендвічі',imp:1,theme:'fastfood',v:['fast_food'],dep:/food to go|піц|хот/i,drv:['office5','univ10','stops5','tour10']},
 {t:'Морозиво в ріжку',imp:1,v:['ice_cream'],dep:/морозив/i,drv:['tour10','park10','pop5']},
 {t:'Побутова хімія й косметика',v:['chemist','cosmetics','perfumery','drugstore','variety_store','household_linen','houseware'],dep:/хім|космет|парфум/i,drv:['pop5','apt10']},
 {t:'Гігієна й контрацепція',v:['pharmacy','chemist'],dep:/гігієн|контрац/i,drv:['pop5','tour10','univ10']},
 {t:'Зарядки, кабелі, павербанки',v:['mobile_phone','electronics','computer'],dep:/електрон|аксесуар/i,drv:['tour10','univ10','stops5']},
 {t:'Тютюн і стіки',v:['tobacco','e-cigarette','kiosk'],dep:/тютюн|цигар/i,drv:['office5','stops5']},
 {t:'Алкоголь і вино',v:['alcohol','wine','beverages'],dep:/алко|вино|пиво|горілк/i,drv:['pop5','tour10']},
 {t:'Випічка',v:['bakery','pastry','confectionery'],dep:/пекар|випіч|кондит/i,drv:['pop5','office5']},
 {t:'Сувеніри й локальні продукти',v:['gift','souvenir','craft','farm'],dep:/сувенір|локал/i,drv:['tour10','hotel10']},
 {t:'Квіти',v:['florist'],dep:/квіт/i,drv:['pop5','office5']},
 {t:'Преса, лотереї, поповнення',v:['newsagent','lottery','kiosk'],dep:/прес|лотер/i,drv:['stops5','pop5']}];

const CC={rev:null,ev:null,daily:null};
const ccN=v=>{ if(v===''||v==null)return null; const n=typeof v==='number'?v:parseFloat(String(v).replace(/\s/g,'').replace(',','.')); return isNaN(n)?null:n };
function ccDate(v){ if(v===''||v==null)return null; if(typeof v==='number')return new Date(Date.UTC(1899,11,30)+Math.round(v)*864e5);
  const s=String(v).trim(); let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if(m)return new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));
  m=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/); if(m)return new Date(Date.UTC(+m[3],+m[2]-1,+m[1])); return null }
const ccD=d=>d?String(d.getUTCDate()).padStart(2,'0')+'.'+String(d.getUTCMonth()+1).padStart(2,'0')+'.'+d.getUTCFullYear():'—';
const ccKm=(la1,lo1,la2,lo2)=>Math.hypot((la1-la2)*111.2,(lo1-lo2)*111.2*Math.cos(la1*Math.PI/180));

// ---------- читання нових вкладок
const _ccSheet=getSheetData;
getSheetData=async function(){ const s=await _ccSheet();
  try{ const [rv,ev,dl]=await Promise.all([readOpt('Відгуки конкурентів!A2:J'),readOpt('Події!A2:M'),readOpt('Чеки по днях!A2:D')]);
    s.reviews=(rv||[]).map(r=>({point:str(r[0]),name:str(r[1]),addr:str(r[2]),dist:ccN(r[3]),n:ccN(r[4]),plus:str(r[5]),minus:str(r[6]),date:str(r[7]),src:str(r[8]),busy:str(r[9])})).filter(r=>r.point&&r.name);
    s.events=(ev||[]).map(r=>({name:str(r[0]),city:str(r[1]),place:str(r[2]),lat:ccN(r[3]),lon:ccN(r[4]),d1:ccDate(r[5]),d2:ccDate(r[6]),months:str(r[7]).replace('.',',').split(/[,; ]+/).map(Number).filter(x=>Number.isInteger(x)&&x>=1&&x<=12),who:str(r[8]),buy:str(r[9]),src:str(r[10]),checked:str(r[11]),note:str(r[12])})).filter(e=>e.name);
    s.daily=!dl||!dl.length?null:dl.map(r=>({store:str(r[0]),d:ccDate(r[1]),checks:ccN(r[2]),rev:ccN(r[3])})).filter(x=>x.store&&x.d&&x.checks) }
  catch(e){ s.reviews=s.reviews||[]; s.events=s.events||[] }
  return s };

// ---------- точка: координати
function ccLL(f){ const ll=q2ll(f.q[0],f.q[1]); return {lat:ll[1],lon:ll[0]} }

// ---------- відгуки → дії
// відгуки прив'язані до точки, для якої їх зібрали; точка на карті поруч (до 300 м) бере ті самі відгуки з позначкою, звідки вони
function ccReviewSrc(f){ const own=(S.reviews||[]).filter(r=>r.point===f.name); if(own.length)return {L:own,from:null};
  const pts=[...new Set((S.reviews||[]).map(r=>r.point))].map(n=>facs.find(x=>x.name===n)).filter(x=>x&&x.q);
  const near=pts.map(x=>({x,d:distQ(f.q,x.q)})).filter(o=>o.d<=300).sort((a,b)=>a.d-b.d)[0];
  return near?{L:(S.reviews||[]).filter(r=>r.point===near.x.name),from:near}:{L:[],from:null} }
function ccReviews(f){ const RS=ccReviewSrc(f), L=RS.L; if(!L.length)return null;
  const fix=CC_THEMES.map(t=>({t,who:L.filter(r=>t.re.test(r.minus))})).filter(x=>x.who.length).sort((a,b)=>b.who.length-a.who.length);
  const plus=CC_PRAISE.map(t=>({t,who:L.filter(r=>t.re.test(r.plus))})).filter(x=>x.who.length).sort((a,b)=>b.who.length-a.who.length);
  const n=L.reduce((s,r)=>s+(r.n||0),0), dates=[...new Set(L.map(r=>r.date).filter(Boolean))];
  return {L,fix,plus,n,dates,src:[...new Set(L.map(r=>r.src).filter(Boolean))],from:RS.from} }

// ---------- події поруч
function ccEvents(f){ const p=ccLL(f); return (S.events||[]).map(e=>{ const km=e.lat!=null&&e.lon!=null?ccKm(p.lat,p.lon,e.lat,e.lon):null; return {...e,km} })
  .filter(e=>e.km!=null?e.km<=15:false).sort((a,b)=>(a.km<=1.5?0:1)-(b.km<=1.5?0:1)||(a.months[0]||13)-(b.months[0]||13)) }
// ефект події на чеки ваших магазинів поруч: кожен день події проти медіани тих самих днів тижня за 4 тижні до й після
// (медіана, щоб свята на кшталт Великодня в базі не перекошували порівняння)
function ccEffect(e){ if(!S.daily||!e.d1)return null; const d2=e.d2||e.d1, near=S.stores.filter(s=>s.lat!=null&&e.lat!=null&&ccKm(+s.lat,+s.lon,e.lat,e.lon)<=2);
  const med=a=>{a=[...a].sort((x,y)=>x-y); const k=a.length>>1; return a.length%2?a[k]:(a[k-1]+a[k])/2};
  const out=[]; near.forEach(s=>{ const rows=S.daily.filter(x=>x.store===s.name); if(!rows.length)return; const by=new Map(rows.map(x=>[x.d.getTime(),x.checks]));
    const r=[]; for(let t=e.d1.getTime();t<=d2.getTime();t+=864e5){ const v=by.get(t); if(v==null)continue;
      const b=[-28,-21,-14,-7,7,14,21,28].map(k=>by.get(t+k*864e5)).filter(x=>x!=null); if(b.length>=3)r.push(v/med(b)-1) }
    if(r.length)out.push({store:s.name,up:r.reduce((x,y)=>x+y,0)/r.length,days:r.length}) }); return out }
// ---------- категорії: хто поруч і чи є попит
function ccCats(f,F,R){ const res=[]; const bad=new Set(R?R.fix.map(x=>x.t.k):[]); const near=(lim,vs)=>B.pois.filter(p=>vs.includes(p.v)&&p.c!=='grocery').filter(p=>{const d=walk(f,p.g,p.o); return d!=null&&d<=lim});
  let D=null, per=null, net=null; if(FX.data){ D=FX.data; per=fxPeriod(D,12); net=fxNet(D,per) }
  CC_CATS.forEach(c=>{ const n5=near(400,c.v), n10=near(800,c.v);
    const drv=c.drv.map(id=>F&&F[id]?{id,label:F[id].label,v:F[id].v,p:grPct(id,F[id].v)}:null).filter(x=>x&&x.v!=null);
    const strong=drv.filter(x=>x.p!=null&&x.p>=60), dem=strong.length?'високий':drv.some(x=>x.p!=null)?'звичайний':'—';
    const dep=D?Object.keys(D.deps).find(d=>c.dep.test(d)):null, cov=dep&&net[dep]?net[dep].cov:null;
    let act, cls;
    if(c.imp&&n5.length&&c.theme&&bad.has(c.theme)){act='Додати з кращою якістю: на конкурентів поруч скаржаться'; cls='add'}
    else if(c.imp&&n5.length>=2){act='Додати: попит підтверджений, '+n5.length+' місць поруч'; cls='add'}
    else if(!c.imp&&!n5.length&&cov==null){act='Перевірити на місці: у мережі не продаємо, поруч OSM нічого не бачить'; cls='maybe'}
    else if(!n5.length&&strong.length){act='Додати'; cls='add'} else if(!n5.length){act='Можна додати базово'; cls='maybe'}
    else if(n5.length<=1&&strong.length){act='Додати як доповнення'; cls='maybe'} else if(n10.length>=3){act='Не дублювати: лише базовий мінімум'; cls='skip'} else {act='Базовий асортимент'; cls='base'}
    res.push({c,n5,n10,strong,dem,act,cls,dep,cov}) }); return res }

// ---------- коли людно в конкурентів (Google «Популярний час», висновки з вкладки «Відгуки конкурентів», стовпчик J)
function ccBusy(L){ const B=L.filter(r=>r.busy); if(!B.length)return '';
  const num=(t,k)=>{const m=t.match(new RegExp(k+'[^:]*:\\s*(\\d+)')); return m?+m[1]:null};
  const avg=k=>{const v=B.map(r=>num(r.busy,k)).filter(x=>x!=null); return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length):null};
  const C=B.filter(r=>!/\(наш\)|вопак|spar|lubo/i.test(r.name)), avg2=k=>{const v=C.map(r=>num(r.busy,k)).filter(x=>x!=null); return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length):null};
  const W={ранок:avg2('ранок'),день:avg2('день'),вечір:avg2('вечір')}, S2=Object.entries(W).filter(x=>x[1]!=null).sort((a,b)=>b[1]-a[1]);
  const top=S2.length?[S2.length>1&&S2[0][1]-S2[1][1]<=5?S2[0][0]+' і '+S2[1][0]:S2[0][0]]:null;
  const night=[...new Set(C.filter(r=>(num(r.busy,'ніч')||0)>=30).map(r=>r.name))];
  let h='<div style="margin-top:8px"><b>Коли людно в конкурентів</b> <span class="sub">(Google «Популярний час»: шкала відносно піку самого закладу, не кількість людей)</span><table><tbody>'+
    B.map(r=>'<tr><td>'+esc(r.name)+(r.addr?'<span class="m">'+esc(r.addr)+'</span>':'')+'</td><td>'+esc(r.busy)+'</td></tr>').join('')+'</tbody></table>';
  if(top)h+='<div>Загалом у конкурентів поруч (без наших магазинів), будні: ранок '+(W.ранок??'—')+', день '+(W.день??'—')+', вечір '+(W.вечір??'—')+' (середнє, % від піку). Найлюдніше — <b>'+top[0]+'</b>: на цей час повна викладка, гаряча вітрина й обидві каси.'+(night.length?' Уночі людно в цілодобових ('+esc(night.join(', '))+'): графік роботи вирішити свідомо.':'')+'</div>';
  return h+'</div>' }

// ---------- сезонність категорій у ваших магазинах (вкладка «Групи по місяцях»)
const CC_SEAS=[['Морозиво',/^морозиво/i],['Мінеральна вода',/мінерал/i],['Солодкі води',/солодк.*вод/i],['Пиво',/^пиво/i],['Енергетики',/енерг/i],
 ['Снеки: чіпси, горішки, сухарики',/чіпс|сухар|насінн|снек/i],['Соки',/^соки/i],['Food to go',null,'Food to go'],['Тютюн',null,'Тютюн']];
function ccSeason(stores){ const D=FX.data; if(!D)return null; const groups=new Set(); Object.values(D.stores).forEach(st=>Object.values(st.g).forEach(m=>Object.keys(m.gr).forEach(g=>groups.add(g))));
  const SUM=[6,7,8], WIN=[12,1,2];
  return CC_SEAS.map(([t,re,dep])=>{ const G=[...groups].filter(g=>re?re.test(g):D.grpDep[g]===dep); if(!G.length)return {t,none:true};
    const share=(names,months)=>{ let w=0,tot=0; names.forEach(n=>{const st=D.stores[n]; if(!st)return; Object.entries(st.g).forEach(([m,v])=>{ if(!months.includes(+m.slice(5)))return; tot+=v.total; G.forEach(g=>{ if(v.gr[g])w+=v.gr[g].w }) }) }); return tot?w/tot:null };
    const all=Object.keys(D.stores), sel=stores.filter(n=>D.stores[n]);
    const a={s:share(all,SUM),w:share(all,WIN)}, b=sel.length?{s:share(sel,SUM),w:share(sel,WIN)}:null;
    return {t,G,a,b} }) }
function ccSeasonBlock(f){ const D=FX.data; if(!D)return '<h4>4. Сезонність категорій</h4><div class="sub">Завантажую «Групи по місяцях»…</div>';
  const st=f.kind==='own'?[f.name]:(FXST.analogs||[]), S2=ccSeason(st); if(!S2)return '';
  const x=o=>o&&o.s!=null&&o.w?o.s/o.w:null, pc=v=>v==null?'—':fmt(v*100,1)+' %';
  const tip=k=>k==null?'':k>=3?'Влітку в рази більше: окремий холодильник чи полиця на сезон':k>=1.3?'Влітку більше: додати місця в холодильнику й на полиці':k<=0.9?'Зимова категорія: влітку можна скоротити':'Рівно цілий рік';
  const ms=[...new Set(Object.values(D.stores).flatMap(s=>Object.keys(s.g)))].sort();
  return '<h4>4. Сезонність категорій у ваших магазинах</h4><table><thead><tr><th>Категорія</th><th>мережа: літо / зима</th><th>×</th><th>'+(f.kind==='own'?esc(f.name):'аналоги: '+esc(st.join(', ')))+'</th><th>що робити</th></tr></thead><tbody>'+
    S2.map(r=>{ if(r.none)return '<tr><td>'+esc(r.t)+'</td><td colspan="4" class="na">Немає даних</td></tr>'; const ka=x(r.a), kb=x(r.b);
      return '<tr><td>'+esc(r.t)+'</td><td>'+pc(r.a.s)+' / '+pc(r.a.w)+'</td><td><b>'+(ka==null?'—':'×'+fmt(ka,1))+'</b></td><td>'+(kb==null?'—':'×'+fmt(kb,1))+'</td><td>'+tip(kb??ka)+'</td></tr>' }).join('')+'</tbody></table>'+
    '<div class="sub">Частка чеків, де є група: літо — червень–серпень, зима — грудень–лютий, за '+esc(ms[0]||'—')+' — '+esc(ms[ms.length-1]||'—')+'. Якщо в категорії кілька груп, частки додаються, тож це верхня межа.</div>' }

// ---------- блок у картці
const CC_CLS={add:'var(--accent)',maybe:'var(--format)',base:'var(--other)',skip:'var(--direct)'};
// для вже діючого вашого магазину — лише факти по ньому: ефект подій з чеків і сезонність; без гіпотез «що додати»
function ccOwnBlock(f){ let h='<div class="sub">Факти по цьому магазину з ваших чеків. Гіпотези для нових точок тут не показуються.</div>';
  const ev=(S.events||[]).filter(e=>e.d1&&e.lat!=null).map(e=>({e,x:(ccEffect(e)||[]).find(x=>x.store===f.name)})).filter(o=>o.x);
  h+='<h4>Події поруч: як змінились чеки магазину</h4>';
  if(!ev.length)h+='<div class="sub">'+(S.daily?'Подій у 2 км від магазину з даними «Чеки по днях» немає.':'Немає даних: вкладка «Чеки по днях» порожня.')+'</div>';
  else{ h+='<table><thead><tr><th>Подія</th><th>коли</th><th>днів порівняно</th><th>зміна чеків</th></tr></thead><tbody>'+ev.map(({e,x})=>'<tr><td>'+esc(e.name)+'</td><td>'+ccD(e.d1)+(e.d2&&e.d2.getTime()!==e.d1.getTime()?'–'+ccD(e.d2):'')+'</td><td>'+x.days+'</td><td><b>'+(x.up>=0?'+':'')+fmt(x.up*100,1)+' %</b>'+(Math.abs(x.up)<.05?' <span class="m">звичайні коливання</span>':'')+'</td></tr>').join('')+'</tbody></table>';
    h+='<div class="sub">Кожен день події проти медіани тих самих днів тижня за 1–4 тижні до й після (вкладка «Чеки по днях»). Зміна в межах ±5 % — звичайні коливання.</div>' }
  h+=ccSeasonBlock(f).replace('<h4>4. ','<h4>');
  return h }
function ccBlock(f){ if(f.kind==='own')return ccOwnBlock(f); const F=GR.m&&GR.m.name===f.name?GR.m.F:null, R=ccReviews(f), E=ccEvents(f), C=B?ccCats(f,F,R):[], osm=B&&B.meta.osm?String(B.meta.osm).slice(0,10):'—';
  let h='<div class="sub">Робочі гіпотези для концепції точки з джерелами. Не рішення: перед впровадженням погодити.</div>';
  // 1. Обладнання й сервіс
  h+='<h4>1. Обладнання й сервіс: що кажуть покупці конкурентів</h4>';
  if(!R)h+='<div class="na">Немає даних: відгуки конкурентів біля цієї точки ще не зібрані. Їх збирають окремо для кожної ділянки й вносять у вкладку «Відгуки конкурентів» (назва точки — як у «Кандидатах»).</div>';
  else if(R.from)h+='<div class="sub">Відгуки зібрані для точки «'+esc(R.from.x.name)+'» за '+fmt(Math.round(R.from.d))+' м звідси: ті самі конкуренти поруч.</div>';
  else{ h+='<table><thead><tr><th>Що робимо</th><th>Чому</th></tr></thead><tbody>'+R.fix.map(x=>'<tr><td><b>'+esc(x.t.fix)+'</b></td><td>'+esc(x.t.t)+': скаржаться в '+x.who.length+' з '+R.L.length+' місць ('+esc(x.who.slice(0,4).map(r=>r.name).join('; '))+(x.who.length>4?'…':'')+')</td></tr>').join('')+'</tbody></table>';
    if(R.plus.length)h+='<div style="margin-top:6px"><b>За що хвалять конкурентів, тобто що мусимо мати теж:</b><ul>'+R.plus.map(x=>'<li>'+esc(x.t.use)+' <span class="sub">('+esc(x.t.t)+': '+esc(x.who.slice(0,4).map(r=>r.name).join('; '))+')</span></li>').join('')+'</ul></div>';
    h+='<div class="sub">'+R.L.length+' місць, ≈'+fmt(R.n)+' відгуків, зібрано '+esc(R.dates.join(', '))+' · '+esc(R.src.join('; '))+'. Думки окремих людей, не опитування.</div>';
    h+=ccBusy(R.L) }
  // 2. Асортимент
  h+='<h4>2. Асортимент: чого немає поруч і чи є на це попит</h4>';
  if(!C.length)h+='<div class="sub">Немає даних карти для цієї ділянки.</div>';
  else h+='<table><thead><tr><th>Категорія</th><th>поруч за 5 / 10 хв</th><th>попит поруч</th><th>у ваших магазинах</th><th>гіпотеза</th></tr></thead><tbody>'+C.map(x=>'<tr><td>'+esc(x.c.t)+'</td><td>'+x.n5.length+' / '+x.n10.length+(x.n5.length?'<span class="m">'+esc(x.n5.slice(0,3).map(p=>p.n||p.v).join(', '))+'</span>':'')+'</td><td>'+esc(x.dem)+(x.strong.length?'<span class="m">'+esc(x.strong.map(s=>s.label.replace(/ за \d+ хв.*$/,'')+' — вище, ніж у '+fmt(s.p,0)+' %').join('; '))+'</span>':'')+'</td><td>'+(x.dep?esc(x.dep)+(x.cov!=null?': '+fmt(x.cov*100,1)+' % чеків':': продажів немає'):'<span class="na">Немає даних</span>')+'</td><td><span class="badge" style="background:'+CC_CLS[x.cls]+';color:#fff">'+esc(x.act)+'</span></td></tr>').join('')+'</tbody></table>'+
    '<div class="sub">«Поруч» — точки OpenStreetMap за 5 і 10 хв пішки (стан на '+esc(osm)+'). OSM не бачить частину магазинів, тож перевірте на місці. «Попит поруч» — фактори точки, вищі ніж у 60 % ваших магазинів. Для кави, food to go й морозива багато місць поруч означає підтверджений попит, а не причину відмовитись. «У ваших магазинах» — медіанна частка чеків з відділом. Розбивку супутки до 3-го рівня додамо окремо.</div>';
  // 3. Події
  h+='<h4>3. Події й сезон поруч</h4>';
  if(!E.length)h+='<div class="sub">'+((S.events||[]).length?'Подій ближче 15 км у вкладці «Події» немає.':'Вкладка «Події» порожня.')+'</div>';
  else{ h+='<table><thead><tr><th>Подія</th><th>коли</th><th>де</th><th>що купують більше</th><th>ефект на чеки ваших магазинів у 2 км</th></tr></thead><tbody>'+E.map(e=>{ const ef=ccEffect(e);
      const when=e.d1?ccD(e.d1)+(e.d2&&e.d2.getTime()!==e.d1.getTime()?'–'+ccD(e.d2):''):(e.months.length?e.months.map(m=>MON[m]).join(', '):'—');
      return '<tr><td><b>'+esc(e.name)+'</b>'+(e.note?'<span class="m">'+esc(e.note)+'</span>':'')+'</td><td>'+esc(when)+'</td><td>'+esc(e.place)+'<span class="m">'+(e.km<=1.5?'поруч, ':'')+fmt(e.km,1)+' км</span></td><td>'+esc(e.buy||'—')+'<span class="m">гіпотеза</span></td><td>'+(ef&&ef.length?ef.map(x=>esc(x.store)+': '+(x.up>=0?'+':'')+fmt(x.up*100,0)+' %').join('; '):'<span class="na">Немає даних</span>')+'</td></tr>' }).join('')+'</tbody></table>';
    h+='<div class="sub">Джерела подій — у вкладці «Події». Ефект рахується з вкладки «Чеки по днях»: кожен день події проти медіани тих самих днів тижня за 4 тижні до й після (зміна в межах ±5 % — звичайні коливання), для ваших магазинів у 2 км від місця події. '+(S.daily?'':'Вкладка «Чеки по днях» ще порожня — запит для неї в проєкті «Геоаналітика».')+'</div>' }
  h+=ccSeasonBlock(f);
  return h }
const _ccCard=card;
card=function(){ _ccCard(); if(busy||!S||sel<0||!facs[sel])return; try{ const f=facs[sel], el=document.getElementById('card'); if(!el||document.getElementById('ccbox'))return;
    const anchor=document.getElementById('grdec'), html='<details open id="ccbox"><summary>'+(f.kind==='own'?'Події й сезон: факт по магазину':'Концепція точки: що поставити, що додати, які події')+'</summary><div id="ccbody"></div></details>';
    if(anchor)anchor.insertAdjacentHTML('afterend',html); else el.insertAdjacentHTML('beforeend',html);
    const go=()=>{ const b=document.getElementById('ccbody'); if(b)b.innerHTML=ccBlock(f) }; go(); fxLoad().then(go).catch(()=>{}) }catch(e){ console.log('concept',e) } };

// ---------- позначки подій у помісячному прогнозі
const _ccScen=grScenarios;
grScenarios=function(f){ _ccScen(f); try{ const t=document.querySelector('#grscenb table'); if(!t)return; const E=ccEvents(f).filter(e=>e.km<=1.5);
    [...t.rows].slice(1).forEach(r=>{ const m=+String(r.cells[0].textContent).slice(5,7), ev=E.filter(e=>e.months.includes(m)||(e.d1&&e.d1.getUTCMonth()+1===m)); if(ev.length)r.cells[0].insertAdjacentHTML('beforeend','<span class="m">'+esc(ev.map(e=>e.name.replace(/\s*20\d\d\b/,'')).join(', '))+'</span>') }) }catch(e){} };

// ---------- слайд у звіті
const _ccReport=openReport;
openReport=async function(){ await _ccReport(); try{ const deck=document.getElementById('rpdeck'), b=document.getElementById('ccbody'); if(!deck||!b||sel<0)return;
  const tmp=document.createElement('div'); tmp.innerHTML=(facs[sel]&&facs[sel].kind==='own'?rpSlide('Події й сезон: факт по магазину',b.innerHTML,'З ваших чеків'):rpSlide('Концепція точки: обладнання, асортимент, події',b.innerHTML,'Робочі гіпотези з джерелами, не рішення')); const last=deck.lastElementChild; deck.insertBefore(tmp.firstElementChild,last);
  rpPaginate(deck);
  deck.querySelectorAll('.rpslide footer span').forEach((s,i)=>s.textContent=i+1); const st=document.getElementById('rpst'); if(st)st.textContent=deck.children.length+' слайдів' }catch(e){} };
// аналоги змінились — перерахувати сезонність і решту концепції
const _ccFxRender=fxRender;
fxRender=function(f){ _ccFxRender(f); try{ const b=document.getElementById('ccbody'); if(b&&facs[sel]===f)b.innerHTML=ccBlock(f) }catch(e){} };

// ---------- розбити переповнені слайди на кілька сторінок під друк A4 (297×209 мм)
function rpPaginate(deck){ if(!deck||!deck.getClientRects().length)return; let guard=0;
  const fix=sl=>{sl.style.width='297mm';sl.style.height='209mm';sl.style.minHeight='0'}, unfix=sl=>{sl.style.width=sl.style.height=sl.style.minHeight=''};
  const heading=el=>el&&(/^H[1-6]$/.test(el.tagName)||(el.tagName==='B'||el.tagName==='STRONG')||(el.children.length===1&&/^(B|STRONG)$/.test(el.firstElementChild.tagName)&&el.textContent.trim()===el.firstElementChild.textContent.trim()));
  for(let k=0;k<deck.children.length&&guard<200;k++){ const sl=deck.children[k], body=sl.querySelector('.rpbody'); if(!body)continue; fix(sl);
    while(guard++<200){ const top=sl.getBoundingClientRect().top, lim=top+sl.clientHeight-56, kids=[...body.children];
      let i=kids.findIndex(c=>c.getBoundingClientRect().bottom>lim); if(i<0)break;
      const c=kids[i], moved=[];
      if(c.tagName==='DIV'&&c.children.length>1&&[...c.childNodes].every(n=>n.nodeType===1||!n.textContent.trim())){ c.replaceWith(...c.childNodes); continue } // розгорнути обгортку й спробувати ще раз
      if(c.tagName==='TABLE'||c.tagName==='UL'||c.tagName==='OL'){ const rows=c.tagName==='TABLE'?[...c.querySelectorAll('tbody>tr')]:[...c.children]; const j=rows.findIndex(r=>r.getBoundingClientRect().bottom>lim);
        if(j>0){ const cl=c.cloneNode(false); if(c.tagName==='TABLE'){ const th=c.querySelector('thead'); if(th)cl.appendChild(th.cloneNode(true)); const tb=document.createElement('tbody'); rows.slice(j).forEach(r=>tb.appendChild(r)); cl.appendChild(tb) } else rows.slice(j).forEach(r=>cl.appendChild(r));
          moved.push(cl); i++ } }
      if(!moved.length&&i===0)break; // один блок більший за сторінку — лишаємо як є
      if(!moved.length&&i>0&&heading(kids[i-1]))i--;
      moved.push(...kids.slice(i).filter(x=>!moved.includes(x)));
      if(!moved.length)break;
      const nx=sl.cloneNode(true), nb=nx.querySelector('.rpbody'); nb.innerHTML=''; moved.forEach(m=>nb.appendChild(m));
      const h=nx.querySelector('h2'); if(h&&!/продовження/.test(h.textContent))h.textContent+=' (продовження)';
      unfix(nx); sl.after(nx); break }
    unfix(sl) } }
// перед друком ще раз перевірити розбивку (якщо звіт відкрили до оновлення сторінки або змінився вміст)
window.addEventListener('beforeprint',()=>{ try{ const deck=document.getElementById('rpdeck'); if(!deck||!deck.children.length)return; rpPaginate(deck); deck.querySelectorAll('.rpslide footer span').forEach((s,i)=>s.textContent=i+1); const st=document.getElementById('rpst'); if(st)st.textContent=deck.children.length+' слайдів' }catch(e){} });
