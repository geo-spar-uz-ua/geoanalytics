/* ML-модель на факторах точки: вчиться на ваших магазинах, похибка — чесна (вкладена перевірка «без цього магазину»).
   Фактори рахуються по всьому регіону, без завантаження ділянок карти:
   жителі (WorldPop) і продуктові конкуренти (OpenStreetMap) у радіусі 500 м / 1 км / 2 км по прямій + площа залу.
   Ціль — чеки на день за останні 12 місяців (вкладка «Чеки з 2023»). Модель — гребенева регресія на логарифмах. */
const ML={feat:{},model:null,key:null};
const ML_CFG=(()=>{const C=[]; [['area'],['pop1000','area'],['pop1000','comp1000','area'],['pop2000','comp2000','area'],['pop500','comp500','area'],['pop2000','comp1000','area']]
  .forEach(fs=>[1,3,10].forEach(l=>C.push({fs,l}))); return C})();
const ML_LBL={area:'площа залу',pop500:'жителі до 500 м',pop1000:'жителі до 1 км',pop2000:'жителі до 2 км',comp500:'продуктові до 500 м',comp1000:'продуктові до 1 км',comp2000:'продуктові до 2 км'};
function mlOwnQ(){ return (S.stores||[]).filter(s=>s.lat!=null&&s.lon!=null).map(s=>toQ(+s.lat,+s.lon)) }
function mlFeat(q,area){ const k=q.join(','); if(!ML.feat[k]){ const own=mlOwnQ(), r={};
    [500,1000,2000].forEach(R=>{ let pop=0,c=0;
      REG.dens.forEach(d=>{ if(distQ(q,[d[0],d[1]])<=R)pop+=d[4]||0 });
      REG.groc.forEach(g=>{ const p=[g[0],g[1]], dd=distQ(q,p); if(dd<=R&&dd>40&&!own.some(w=>distQ(w,p)<40))c++ });
      r['pop'+R]=pop; r['comp'+R]=c });
    ML.feat[k]=r }
  return {...ML.feat[k],area} }
function mlRidge(X,y,l){ const p=X[0].length, A=Array.from({length:p},(_,i)=>Array.from({length:p},(_,j)=>X.reduce((t,r)=>t+r[i]*r[j],0)+(i===j&&i>0?l:0))), b=Array.from({length:p},(_,i)=>X.reduce((t,r,k)=>t+r[i]*y[k],0));
  for(let i=0;i<p;i++){ let m=i; for(let k=i+1;k<p;k++)if(Math.abs(A[k][i])>Math.abs(A[m][i]))m=k; [A[i],A[m]]=[A[m],A[i]]; [b[i],b[m]]=[b[m],b[i]];
    for(let k=i+1;k<p;k++){ const f=A[k][i]/A[i][i]; for(let j=i;j<p;j++)A[k][j]-=f*A[i][j]; b[k]-=f*b[i] } }
  const w=Array(p).fill(0); for(let i=p-1;i>=0;i--){ let s=b[i]; for(let j=i+1;j<p;j++)s-=A[i][j]*w[j]; w[i]=s/A[i][i] } return w }
function mlFit(tr,c){ const raw=o=>c.fs.map(f=>Math.log1p(o.x[f])), M=tr.map(raw), n=M.length;
  const mu=c.fs.map((_,j)=>M.reduce((t,x)=>t+x[j],0)/n), sd=c.fs.map((_,j)=>Math.sqrt(M.reduce((t,x)=>t+(x[j]-mu[j])**2,0)/n)||1);
  const Z=o=>[1,...raw(o).map((x,j)=>(x-mu[j])/sd[j])], w=mlRidge(tr.map(Z),tr.map(o=>Math.log(o.y)),c.l);
  return {c,w,mu,sd,pred:o=>Math.exp(Z(o).reduce((t,x,j)=>t+x*w[j],0))} }
const mlMean=a=>a.reduce((x,y)=>x+y,0)/a.length, mlMed=a=>{const s=a.slice().sort((x,y)=>x-y); return s.length?s[Math.floor(s.length/2)]:null};
function mlPick(tr){ let best=null; ML_CFG.forEach(c=>{ const e=mlMean(tr.map((o,k)=>{const p=mlFit(tr.filter((_,i)=>i!==k),c).pred(o); return Math.abs(p-o.y)/o.y})); if(!best||e<best.e)best={c,e} }); return best.c }
function mlTrain(){ const D=FX.data; if(!D||!S||!REG)return null; const per=fxPeriod(D,12), key=per.join?per.join():String(per); if(ML.model&&ML.key===key)return ML.model;
  const rows=(S.stores||[]).filter(s=>s.lat!=null&&s.lon!=null&&s.area>0).map(s=>{ const st=fxStore(D,s.name,per); return st&&st.months.length>=6?{n:s.name,y:st.perday,x:mlFeat(toQ(+s.lat,+s.lon),s.area)}:null }).filter(Boolean);
  const skipped=(S.stores||[]).filter(s=>!rows.some(r=>r.n===s.name)).map(s=>s.name);
  if(rows.length<8){ ML.model={err:'замало магазинів з площею й 12 місяцями чеків ('+rows.length+')'}; ML.key=key; return ML.model }
  // чесна похибка: вибір моделі теж робиться без магазину, який прогнозуємо
  const test=rows.map((r,k)=>{ const tr=rows.filter((_,i)=>i!==k), m=mlFit(tr,mlPick(tr)), p=m.pred(r); return {n:r.n,fact:r.y,pred:p,ape:Math.abs(p-r.y)/r.y} });
  const a=test.map(t=>t.ape), fin=mlFit(rows,mlPick(rows));
  const rng={}; Object.keys(ML_LBL).forEach(f=>{ const v=rows.map(r=>r.x[f]); rng[f]=[Math.min(...v),Math.max(...v)] });
  ML.model={rows,test,skipped,fin,rng,med:mlMed(a),mean:mlMean(a),p80:a.slice().sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(.8*(a.length-1)+.5))],per}; ML.key=key; return ML.model }
function mlBlock(f){ if(f.kind==='own')return ''; let M; try{ M=mlTrain() }catch(e){ return '<div class="na">ML-модель: помилка '+esc(e.message||String(e))+'</div>' }
  if(!M)return ''; if(M.err)return '<h4>ML-модель на факторах точки</h4><div class="na">Немає даних: '+esc(M.err)+'</div>';
  if(!(f.area>0))return '<h4>ML-модель на факторах точки</h4><div class="na">Немає даних: вкажіть площу залу точки.</div>';
  const x=mlFeat(f.q,f.area), p=M.fin.pred({x}), fs=M.fin.c.fs, out=fs.filter(k=>x[k]<M.rng[k][0]*0.9||x[k]>M.rng[k][1]*1.1);
  const lo=p*(1-M.med), hi=p*(1+M.med), fx=FXST&&FXST.analogs&&FX.data?fxForecast(FX.data,FXST.analogs,FXST.deps||[],fxPeriod(FX.data,12)).med:null;
  let h='<h4>ML-модель на факторах точки</h4><div class="fxkpis">'+kpi(fmt(Math.round(p)),'чеків на день — прогноз моделі (коридор '+fmt(Math.round(lo))+'–'+fmt(Math.round(hi))+')','розрахунок · ML',' ')+
    kpi(fx?fmt(Math.round(fx)):'—','чеків на день — метод аналогів ('+esc((FXST.analogs||[]).join(', '))+')','розрахунок · аналоги',' ')+'</div>';
  if(out.length)h+='<div class="na"><b>Точка за межами досвіду мережі:</b> '+out.map(k=>ML_LBL[k]+' '+fmt(x[k])+' (у ваших магазинах '+fmt(M.rng[k][0])+'–'+fmt(M.rng[k][1])+')').join('; ')+'. Модель таких магазинів не бачила, прогноз ненадійний — орієнтуйтеся на аналоги й перевірку на місці.</div>';
  h+='<table><thead><tr><th>Фактор моделі</th><th>ця точка</th><th>у ваших магазинах</th><th>вплив</th></tr></thead><tbody>'+fs.map((k,j)=>{ const w=M.fin.w[j+1]/M.fin.sd[j];
    return '<tr><td>'+ML_LBL[k]+'</td><td>'+fmt(x[k])+'</td><td>'+fmt(M.rng[k][0])+'–'+fmt(M.rng[k][1])+'</td><td>'+(Math.abs(w)<.02?'слабкий':(w>0?'більше → більше чеків':'більше → менше чеків'))+'</td></tr>' }).join('')+'</tbody></table>';
  h+='<details><summary>Як перевірено: похибка на кожному магазині</summary><table><thead><tr><th>Магазин</th><th>факт, чеків/день</th><th>модель без цього магазину</th><th>похибка</th></tr></thead><tbody>'+
    M.test.slice().sort((a,b)=>a.ape-b.ape).map(t=>'<tr><td>'+esc(t.n)+'</td><td>'+fmt(Math.round(t.fact))+'</td><td>'+fmt(Math.round(t.pred))+'</td><td>'+fmt(Math.round(t.ape*100))+' %</td></tr>').join('')+'</tbody></table></details>';
  h+='<div class="sub">Гребенева регресія на логарифмах, навчена на '+M.rows.length+' ваших магазинах (чеки на день за 12 міс.). Кожен магазин прогнозували моделлю, навченою й підібраною без нього: медіанна похибка '+fmt(Math.round(M.med*100))+' %, середня '+fmt(Math.round(M.mean*100))+' %, у 80 % магазинів не більше '+fmt(Math.round(M.p80*100))+' %. '+
    (M.skipped.length?'Не враховано (немає площі в «Магазинах» або менше 6 місяців чеків): '+esc(M.skipped.join(', '))+'. ':'')+
    'Фактори: жителі — WorldPop (модель, не перепис), конкуренти — OpenStreetMap, по прямій. Розрахунок, не рішення.</div>';
  return '<div id="mlbox">'+h+'</div>' }
const _mlFxRender=fxRender;
fxRender=function(f){ _mlFxRender(f); try{ const el=document.getElementById('fxbody'); if(!el||!FX.data)return; const old=document.getElementById('mlbox'); if(old)old.remove(); el.insertAdjacentHTML('beforeend',mlBlock(f)) }catch(e){} };
