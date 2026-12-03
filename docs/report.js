"use strict";
// ---------- Звіт-колода по точці (формат «прогноз і портрет локації»), друк у PDF альбомними слайдами
// Усі цифри — з тих самих розрахунків, що й картка точки; де даних немає — «Немає даних».
const RP={};
function rpEsc(s){return esc(s==null?'':s)}
const rpNa='<span class="na">Немає даних</span>';
const rpN=(v,d)=>v==null||!isFinite(v)?rpNa:fmt(v,d);

// SVG-стовпчики: values — масив чисел/null, labels — підписи, hi — індекси підсвічених
function rpBars(values,labels,opt){opt=opt||{}; const W=900,H=opt.h||300,pl=48,pb=28,pt=14, n=values.length, mx=Math.max(1,...values.filter(v=>v!=null))*1.1, bw=(W-pl-10)/n;
  let s='<svg viewBox="0 0 '+W+' '+H+'" class="rpsvg" role="img">';
  for(let i=0;i<=4;i++){const v=mx*i/4, y=H-pb-(H-pb-pt)*i/4; s+='<line x1="'+pl+'" x2="'+W+'" y1="'+y+'" y2="'+y+'" class="g"/><text x="'+(pl-6)+'" y="'+(y+4)+'" text-anchor="end">'+fmt(v)+'</text>'}
  values.forEach((v,i)=>{const x=pl+i*bw+bw*.15, w=bw*.7; if(v!=null){const h=(H-pb-pt)*v/mx; s+='<rect x="'+x+'" y="'+(H-pb-h)+'" width="'+w+'" height="'+h+'" class="'+((opt.cls&&opt.cls[i])||'b')+'"><title>'+rpEsc(labels[i])+': '+fmt(v)+'</title></rect>'}
    else s+='<text x="'+(x+w/2)+'" y="'+(H-pb-4)+'" text-anchor="middle" class="na">—</text>';
    if(!opt.every||i%opt.every===0)s+='<text x="'+(x+w/2)+'" y="'+(H-8)+'" text-anchor="middle">'+rpEsc(labels[i])+'</text>'});
  if(opt.line){const lm=Math.max(...opt.line.filter(v=>v!=null))*1.15||1; let d=''; opt.line.forEach((v,i)=>{if(v==null)return; const x=pl+i*bw+bw/2, y=H-pb-(H-pb-pt)*v/lm; d+=(d?'L':'M')+x+' '+y}); s+='<path d="'+d+'" class="ln"/>'}
  return s+'</svg>'}

// Точкова діаграма: чеки на день × середній чек
function rpScatter(pts){const W=900,H=340,pl=56,pb=36,pt=14,pr=20, xs=pts.map(p=>p.x), ys=pts.map(p=>p.y), x0=0, x1=Math.max(...xs)*1.1, y0=Math.min(...ys)*.85, y1=Math.max(...ys)*1.08;
  const X=v=>pl+(W-pl-pr)*(v-x0)/(x1-x0), Y=v=>H-pb-(H-pb-pt)*(v-y0)/(y1-y0);
  let s='<svg viewBox="0 0 '+W+' '+H+'" class="rpsvg" role="img">';
  for(let i=0;i<=4;i++){const v=x0+(x1-x0)*i/4; s+='<line x1="'+X(v)+'" x2="'+X(v)+'" y1="'+pt+'" y2="'+(H-pb)+'" class="g"/><text x="'+X(v)+'" y="'+(H-14)+'" text-anchor="middle">'+fmt(v)+'</text>'}
  for(let i=0;i<=4;i++){const v=y0+(y1-y0)*i/4; s+='<text x="'+(pl-6)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+fmt(v)+'</text>'}
  s+='<text x="'+(W-pr)+'" y="'+(H-2)+'" text-anchor="end">чеків на день</text><text x="'+pl+'" y="10">середній чек, грн</text>';
  pts.forEach(p=>{s+='<circle cx="'+X(p.x)+'" cy="'+Y(p.y)+'" r="'+(p.me?8:5)+'" class="'+(p.me?'me':p.an?'an':'pt')+'"><title>'+rpEsc(p.n)+'</title></circle><text x="'+(X(p.x)+9)+'" y="'+(Y(p.y)+4)+'"'+(p.me?' class="mel"':'')+'>'+rpEsc(p.n)+'</text>'});
  return s+'</svg>'}

function rpSlide(title,body,foot){return '<section class="rpslide"><h2>'+title+'</h2><div class="rpbody">'+body+'</div><footer>'+(foot||'')+'<span>'+(RP.n++)+'</span></footer></section>'}
function rpTiles(t){return '<div class="rptiles">'+t.map(x=>'<div><div class="v">'+x[0]+'</div><div class="l">'+x[1]+'</div></div>').join('')+'</div>'}

async function openReport(){ if(sel<0)return; const f=facs[sel], j=sel; RP.n=1;
  const ov=document.getElementById('report')||Object.assign(document.createElement('div'),{id:'report'}); document.body.appendChild(ov); ov.hidden=false;
  ov.innerHTML='<div class="rpbar noprint"><b>Звіт по точці</b><span class="sub" id="rpst">Готую…</span><button class="btn" id="rpprint" type="button">Зберегти PDF / друк</button><button class="btn" id="rpclose" type="button">Закрити</button></div><div id="rpdeck"></div>';
  document.getElementById('rpclose').onclick=()=>{ov.hidden=true};
  document.getElementById('rpprint').onclick=()=>window.print();
  let D=null; try{D=await fxLoad()}catch(e){}
  if(D)fxDefaults(f);
  const m=metricsFor(j), z4=inZone(f,400), z8=inZone(f,800), g=(o,k)=>o[k]||0, per=D?fxPeriod(D,12):[];
  const F=D?fxForecast(D,FXST.analogs,FXST.deps,per):null, SE=D?fxSeason(D):null, SC=F&&F.med?fxSchedule(F.med,FXST.analogs,FXST.open,FXST.close):null;
  const today=new Date().toLocaleDateString('uk-UA'), area=f.areaFromSheet?fmt(f.area)+' м²':f.area?'≈'+fmt(f.area)+' м²':'площа не вказана';
  const own=facs.map((o,k)=>[o,k]).filter(([o,k])=>o.kind==='own'&&k!==j).map(([o])=>({o,d:distQ(f.q,o.q),w:walk(f,o.g,o.o)})).sort((a,b)=>a.d-b.d)[0];
  let h='';
  // 1. Титул
  h+='<section class="rpslide rptitle"><div><div class="kick">SPAR · геоаналітика · робочий розрахунок</div><h1>'+rpEsc(f.name)+': прогноз і портрет локації</h1><p>'+rpEsc(f.addr||'')+' · '+area+'</p><p>Аналоги: '+(F?F.R.map(r=>rpEsc(r.a)).join(', '):rpNa)+' · відділи: '+(FXST.deps&&FXST.deps.length?FXST.deps.map(rpEsc).join(', '):'базовий асортимент')+' · графік '+FXST.open+':00–'+FXST.close+':00</p></div><footer>'+today+' · розрахунок, не рішення<span>'+(RP.n++)+'</span></footer></section>';
  // 2. Коротко
  const pop=B&&B.meta.pop;
  h+=rpSlide('Коротко: '+rpEsc(f.name),
    rpTiles([[rpN(F&&F.med),'чеків на день, медіана аналогів'+(F&&F.lo!=null?' · діапазон '+fmt(F.lo)+'–'+fmt(F.hi):'')],[SC?fmt(SC.total):rpNa,'чеків на день за графіком '+FXST.open+'–'+FXST.close],[F&&F.avg?fmt(F.avg)+' грн':rpNa,'середній чек аналогів'],[F&&F.med&&F.avg?fmt(F.med*F.avg*30.4/1e6,1)+' млн':rpNa,'грн виторгу на місяць']])+
    '<div class="rpcols"><div><h3>Жителі</h3><p>'+(pop?fmt(Math.round(z4.pop/10)*10)+' у 5 хв пішки, '+fmt(Math.round(z8.pop/10)*10)+' у 10 хв (оцінка WorldPop '+rpEsc(pop.year)+')':rpNa)+'. Будинків у 10 хв: '+fmt(z8.b.all)+', з них багатоквартирних '+fmt(z8.b.apt)+'.</p></div>'+
    '<div><h3>Конкуренти</h3><p>'+fmt(m.comp10)+' продуктових за 10 хв пішки, прямих — '+fmt(m.direct10)+'. Найближчий прямий: '+(m.nearDirectName?rpEsc(m.nearDirectName)+', '+(m.nearDirect!=null?fmt(m.nearDirect)+' м пішки':'далі 1,8 км'):'немає в даних')+'. Частка покупців 10-хв зони за моделлю Хаффа: '+pct(m.share10)+'.</p></div>'+
    '<div><h3>Ваша мережа</h3><p>'+(own?'«'+rpEsc(own.o.name)+'» — '+fmt(own.d)+' м по прямій'+(own.w!=null?', '+fmt(own.w)+' м пішки':''):rpNa)+'.</p></div></div>','Розрахунок на даних вашої таблиці й OpenStreetMap; дата '+today);
  // 3. Дані
  h+=rpSlide('Які дані в розрахунку','<table><thead><tr><th>Дані</th><th>Що саме</th><th>Звідки</th></tr></thead><tbody>'+
    '<tr><td>Чеки й виторг</td><td>помісячно по кожному магазину</td><td>вкладка «Чеки з 2023», '+(per.length?per[0]+' — '+per[per.length-1]:'—')+'</td></tr>'+
    '<tr><td>Внесок відділів</td><td>чеки, де куплено лише товар відділу; охоплення</td><td>«Групи по місяцях», «Відділи»</td></tr>'+
    '<tr><td>Години</td><td>погодинний профіль чеків</td><td>«Години»; нічні години — цілодобовий магазин</td></tr>'+
    '<tr><td>Сезонність</td><td>індекс місяця, медіана магазинів</td><td>«Чеки з 2023», повні роки '+(SE&&SE.years.length?SE.years.join(', '):'—')+'</td></tr>'+
    '<tr><td>Вулиці, конкуренти, магніти</td><td>зони пішки по вулицях, об\'єкти</td><td>OpenStreetMap '+rpEsc(REG.meta.osm||'')+' + «Додаткові конкуренти»</td></tr>'+
    '<tr><td>Жителі</td><td>сума шестикутників у зоні</td><td>'+(pop?rpEsc(pop.model)+', '+rpEsc(pop.year)+' — оцінка моделі':'немає даних')+'</td></tr></tbody></table>'+
    '<p class="note">Чого ці дані не вимірюють: реальний потік людей біля дверей, що люди купують в інших магазинах, вихід нового магазину на зрілий рівень.</p>');
  // 4. Карта
  let img=''; try{ fitTo(f.q,900); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); render(); img=cv.toDataURL('image/png') }catch(e){img=''}
  h+=rpSlide(rpEsc(f.name)+' на карті', (img?'<img class="rpmap" src="'+img+'" alt="Карта точки">':'<p>'+rpNa+' (карту не вдалося зберегти як зображення — вимкніть супутниковий шар)</p>')+
    '<table class="rpside"><tbody><tr><td>Площа</td><td>'+area+'</td></tr><tr><td>Жителі 5 / 10 хв</td><td>'+(pop?fmt(Math.round(z4.pop/10)*10)+' / '+fmt(Math.round(z8.pop/10)*10):rpNa)+'</td></tr><tr><td>Продуктові 5 / 10 хв</td><td>'+CLASSES.reduce((t,c)=>t+g(z4.cls,c),0)+' / '+CLASSES.reduce((t,c)=>t+g(z8.cls,c),0)+'</td></tr><tr><td>Зупинки 5 / 10 хв</td><td>'+g(z4.cat,'stop')+' / '+g(z8.cat,'stop')+'</td></tr><tr><td>Частка за Хаффом</td><td>'+pct(m.share10)+'</td></tr></tbody></table>','Карта © OpenStreetMap contributors. Пунктир — 5 хв пішки, лінія — 10 хв.');
  // 5. Прогноз по місяцях
  if(F&&F.med&&SE&&SE.n){const iv=SE.idx.filter(x=>x!=null), yr=iv.reduce((t,x)=>t+x,0)/iv.length, vals=SE.idx.map(ix=>ix==null?null:F.med*ix/yr);
    h+=rpSlide('Прогноз: ≈'+fmt(F.med)+' чеків на день і '+fmt(F.avg)+' грн середній чек',rpTiles([[fmt(F.med),'чеків на день · діапазон '+fmt(F.lo)+'–'+fmt(F.hi)],[fmt(F.med*30.4),'чеків на місяць'],[fmt(F.avg)+' грн','середній чек'],[fmt(F.med*F.avg*30.4/1e6,1)+' млн грн','виторг на місяць']])+rpBars(vals,MON.slice(1).map(x=>x.slice(0,3)),{h:260})+
      '<p class="note">Стовпчики — чеків на день по місяцях з сезонним індексом мережі. Зрілий рівень; виходу на нього в перші місяці ця модель не враховує.</p>','Чеки аналогів — «Чеки з 2023», '+per[0]+' — '+per[per.length-1]+'. Сезонність — медіана '+SE.n+' магазино-років.')}
  else h+=rpSlide('Прогноз чеків','<p>'+rpNa+': потрібні вкладки «Чеки з 2023», «Групи по місяцях», «Відділи» й хоча б один аналог.</p>');
  // 6. По годинах
  if(SC){const alt=[[7,22],[7,23],[8,22],[0,24]].map(([o,c])=>{const x=fxSchedule(F.med,FXST.analogs,o,c); return [o,c,x?x.total:null]});
    h+=rpSlide('По годинах: що дає графік роботи',rpBars(SC.hrs.map(x=>x.src==='закрито'?null:x.v),SC.hrs.map(x=>x.h),{h:240,cls:SC.hrs.map(x=>x.src.startsWith('за ')?'b2':'b')})+
      '<table><thead><tr><th>Графік</th>'+alt.map(a=>'<th>'+a[0]+':00–'+a[1]+':00</th>').join('')+'</tr></thead><tbody><tr><td>чеків на день</td>'+alt.map(a=>'<td>'+rpN(a[2])+'</td>').join('')+'</tr></tbody></table>',
      'Профілі годин — вкладка «Години»; нічні години, коли аналоги закриті, — за «'+rpEsc(SC.r24||'цілодобовим магазином')+'» (світлі стовпчики).')}
  // 7. Відділи
  if(F&&F.R.length){const rows=FXST.deps.map(d=>{const c=fxMed(F.R.map(r=>(r.s.cov[d]||0)>=FX_HAS?r.s.cov[d]:F.net[d]&&F.net[d].cov)); return {d,c,share:fxMed(F.R.map(r=>r.used[d]&&r.used[d].v))}});
    h+=rpSlide('Відділи: скільки чеків приводять і скільки покупок з ними','<table><thead><tr><th>Аналог</th><th>чеків/день факт</th><th>ядро без відділів</th><th>прогноз з обраними відділами</th><th>сер. чек</th></tr></thead><tbody>'+F.R.map(r=>'<tr><td>'+rpEsc(r.a)+'</td><td>'+fmt(r.perday)+'</td><td>'+fmt(r.core)+'</td><td><b>'+rpN(r.day)+'</b></td><td>'+fmt(r.avg)+'</td></tr>').join('')+'</tbody></table>'+
      (rows.length?'<table style="margin-top:12px"><thead><tr><th>Відділ</th><th>чеків «лише з ним», медіана</th><th>частка чеків з відділом</th><th>чеків з відділом на день</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+rpEsc(r.d)+'</td><td>'+(r.share==null?'—':fmt(r.share*100,1)+' %')+'</td><td>'+(r.c==null?'—':fmt(r.c*100,1)+' %')+'</td><td>'+(r.c==null?'—':fmt(F.med*r.c))+'</td></tr>').join('')+'</tbody></table>':'<p>Відділи не обрані — розрахунок для базового асортименту.</p>'),
      'Внесок відділу — верхня межа: частина покупців без нього купила б щось інше. Якщо в аналога відділу немає, взято медіану мережі.')}
  // 8. Порівняння з мережею
  if(D&&F&&F.med){const pts=Object.keys(D.stores).map(n=>{const s=fxStore(D,n,per); return s?{n,x:s.perday,y:s.avg,an:FXST.analogs.includes(n)}:null}).filter(Boolean); pts.push({n:f.name+' (прогноз)',x:F.med,y:F.avg,me:true});
    h+=rpSlide('Порівняно з вашою мережею',rpScatter(pts),'Ваші магазини — середнє за '+per[0]+' — '+per[per.length-1]+'. Аналоги виділено.')}
  // 9. Конкуренти
  h+=rpSlide('Конкуренти: '+fmt(m.comp10)+' продуктових за 10 хв пішки','<table><thead><tr><th>Клас</th><th>5 хв</th><th>10 хв</th><th>найближчий</th><th>пішки</th></tr></thead><tbody>'+CLASSES.map(c=>{const n=nearest(f,c); return '<tr><td>'+c+'</td><td>'+g(z4.cls,c)+'</td><td>'+g(z8.cls,c)+'</td><td>'+(n?rpEsc(n.n):'—')+'</td><td>'+(n?mtxt(n.w):'—')+'</td></tr>'}).join('')+
    '<tr><td>Спеціалізовані продуктові</td><td>'+g(z4.cat,'foodspec')+'</td><td>'+g(z8.cat,'foodspec')+'</td><td></td><td></td></tr><tr><td>Непродовольчі</td><td>'+g(z4.cat,'nonfood')+'</td><td>'+g(z8.cat,'nonfood')+'</td><td></td><td></td></tr></tbody></table>','Конкуренти — OpenStreetMap і вкладка «Додаткові конкуренти»; класи — вкладка «Класи мереж».');
  // 10. Магніти й трафік
  const MG=[['stop','Зупинки'],['parking','Паркінги'],['edu','Школи, садки, виші'],['med','Лікарні й клініки'],['mall','Торгові центри'],['market','Ринки'],['food','Кафе, ресторани, бари'],['bank','Банки й банкомати'],['pharm','Аптеки'],['hotel','Готелі']];
  h+=rpSlide('Що приводить людей до дверей',rpBars(MG.map(([k])=>g(z8.cat,k)),MG.map(x=>x[1].split(' ')[0]),{h:240})+'<table><thead><tr><th></th>'+MG.map(x=>'<th>'+x[1]+'</th>').join('')+'</tr></thead><tbody><tr><td>5 хв</td>'+MG.map(([k])=>'<td>'+g(z4.cat,k)+'</td>').join('')+'</tr><tr><td>10 хв</td>'+MG.map(([k])=>'<td>'+g(z8.cat,k)+'</td>').join('')+'</tr></tbody></table>','OpenStreetMap. Лічильників потоку немає — це джерела потоку, а не кількість перехожих.');
  // 11. Аналоги по місяцях
  if(D)FXST.analogs.forEach(a=>{const st=D.stores[a]; if(!st)return; const ms=Object.keys(st.m).sort().filter(x=>st.m[x].days>=fxDaysIn(x)-1); if(!ms.length)return;
    const v=ms.map(x=>st.m[x].checks/st.m[x].days), av=ms.map(x=>st.m[x].rev/st.m[x].checks);
    h+=rpSlide('Аналог «'+rpEsc(a)+'»: чеки на день по місяцях',rpBars(v,ms.map(x=>x.slice(2).replace('-','.')),{h:280,every:Math.ceil(ms.length/12),line:av})+'<p class="note">Стовпчики — чеків на день; лінія — середній чек (від '+fmt(Math.min(...av))+' до '+fmt(Math.max(...av))+' грн).</p>','«Чеки з 2023», повні місяці '+ms[0]+' — '+ms[ms.length-1]+'.')});
  // 12. Метод
  h+=rpSlide('Як порахувано і чого бракує','<ul><li><b>Прогноз чеків.</b> Беремо чеки обраних аналогів за останні 12 місяців, прибираємо чеки, де куплено лише товар одного з відділів («ядро»), і додаємо обрані відділи з часткою, як в аналога, або медіаною мережі.</li><li><b>Графік роботи.</b> Погодинний профіль аналогів; години, коли вони закриті, — за профілем цілодобового магазину.</li><li><b>Сезонність.</b> Медіанний індекс місяця по ваших магазинах за повні роки.</li><li><b>Конкуренти й частка.</b> Модель Хаффа на зонах пішої доступності по вулицях OpenStreetMap.</li></ul><h3>Обмеження</h3><ul><li>Це прогноз за аналогами, а не модель місця: площа, вітрина й оточення відрізняються.</li><li>Внесок відділу — верхня межа.</li><li>Немає реального потоку людей і виходу нового магазину на зрілий рівень.</li></ul>');
  document.getElementById('rpdeck').innerHTML=h; document.getElementById('rpst').textContent=RP.n-1+' слайдів';
  if(sel!==j)select(j,false)}
