(function(){
"use strict";

/* ===== Configuración del sitio =====
   Pon aquí tu WhatsApp (solo números, con código de país, ej. "5215551234567")
   y/o tu correo para que las solicitudes de negocios te lleguen directo. */
const CONTACT={whatsapp:'',email:''};

const MOMENTS=[
  {k:'ayunas',label:'En ayunas'},
  {k:'antes',label:'Antes de comer'},
  {k:'despues',label:'Después de comer'},
  {k:'dormir',label:'Antes de dormir'},
  {k:'otro',label:'Otro momento'}
];
const MLABEL=Object.fromEntries(MOMENTS.map(m=>[m.k,m.label]));
const TAGS=[
  {k:'comida',label:'Comí'},
  {k:'ejercicio',label:'Hice ejercicio'},
  {k:'medicina',label:'Tomé medicina'},
  {k:'insulina',label:'Me puse insulina'},
  {k:'enfermo',label:'Me sentí mal'},
  {k:'estres',label:'Estrés'}
];
const TLABEL=Object.fromEntries(TAGS.map(t=>[t.k,t.label]));
const MEALS=[
  {k:'desayuno',label:'Desayuno'},
  {k:'comida',label:'Comida'},
  {k:'cena',label:'Cena'},
  {k:'colacion',label:'Colación'}
];
const MEALLABEL=Object.fromEntries(MEALS.map(m=>[m.k,m.label]));
const MED_KINDS=[
  {k:'pastilla',label:'Pastilla',unit:'mg'},
  {k:'insulina',label:'Insulina',unit:'unidades'},
  {k:'otro',label:'Otra',unit:''}
];
const KINDLABEL=Object.fromEntries(MED_KINDS.map(m=>[m.k,m.label]));
/* Porciones aproximadas de carbohidratos (1 porción ≈ 15 g) */
const CARB_PICKS=[
  {l:'1 tortilla',g:15},{l:'1 pan o bolillo chico',g:15},{l:'⅓ taza de arroz',g:15},
  {l:'1 fruta chica',g:15},{l:'½ taza de frijoles',g:15},{l:'1 vaso de leche',g:12},{l:'1 lata de refresco',g:39}
];
const DEFAULTS={unit:'mgdl',low:70,fastHigh:130,postHigh:180,bigText:false,name:'',theme:'auto',chartDays:14,notify:false};
const LS_KEY='mi-azucar.v1';
const NOTI_KEY='mi-azucar.avisos';
const DAY=86400000,MIN=60000,HOUR=3600000;
const TYPES={g:'readings',c:'meals',m:'doses'};
const state={readings:[],meals:[],doses:[],meds:[],reminders:[],timers:[],settings:{...DEFAULTS},example:false};
const EX_MSG='Este es un dato de ejemplo. Registra algo tuyo para empezar.';

/* ---------- utilidades ---------- */
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isMmol=()=>state.settings.unit==='mmol';
const unitTxt=()=>isMmol()?'mmol/L':'mg/dL';
const fmt=v=>isMmol()?(v/18).toFixed(1):String(Math.round(v));
const fmtDelta=v=>(v>=0?'+':'−')+fmt(Math.abs(v));
const toMg=n=>isMmol()?n*18:n;
const fmtNum=n=>String(Math.round(n*10)/10);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const startOfDay=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()};
const daysBack=n=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-n);return d.getTime()};
const timeTxt=t=>new Date(t).toLocaleTimeString('es',{hour:'numeric',minute:'2-digit'});
const avgOf=list=>list.reduce((a,r)=>a+r.v,0)/list.length;
const num=(v,min,max)=>{if(v===null||v===undefined||v==='') return null;const n=typeof v==='number'?v:parseFloat(String(v).replace(',','.'));return isFinite(n)&&n>=min&&n<=max?n:null};
const validTime=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const timeAt=(d0,hhmm)=>{const [h,m]=hhmm.split(':').map(Number);const d=new Date(d0);d.setHours(h,m,0,0);return d.getTime()};
const hhmmTxt=hhmm=>timeTxt(timeAt(Date.now(),hhmm));
const doseTxt=o=>o&&o.dose!=null?fmtNum(o.dose)+(o.unit?' '+o.unit:''):'';
function pad(n){return String(n).padStart(2,'0')}
function dayTxt(t){
  const d0=startOfDay(Date.now()),d=startOfDay(t);
  if(d===d0) return 'Hoy';
  if(d===startOfDay(d0-DAY/2)) return 'Ayer';
  const s=new Date(t).toLocaleDateString('es',{weekday:'long',day:'numeric',month:'long'});
  return s.charAt(0).toUpperCase()+s.slice(1);
}
function agoTxt(t){
  const m=Math.round((Date.now()-t)/MIN);
  if(m<1) return 'ahora mismo';
  if(m<60) return 'hace '+m+' min';
  const h=Math.round(m/60);
  if(h<24) return 'hace '+h+(h===1?' hora':' horas');
  const d=Math.round(h/24);
  return 'hace '+d+(d===1?' día':' días');
}
function status(r){
  const s=state.settings,v=r.v;
  if(v<54) return {k:'vlow',label:'Muy bajo'};
  if(v<s.low) return {k:'low',label:'Bajo'};
  const hi=(r.m==='ayunas'||r.m==='antes')?s.fastHigh:s.postHigh;
  if(v>250) return {k:'vhigh',label:'Muy alto'};
  if(v>hi) return {k:'high',label:'Alto'};
  return {k:'ok',label:'En rango'};
}
const isLow=st=>st.k==='low'||st.k==='vlow';
function advice(st){
  switch(st.k){
    case 'vlow': return '<b>Actúa ahora.</b>Toma 15 g de azúcar rápida (½ taza de jugo o refresco normal, o 3–4 tabletas de glucosa) y vuelve a medir en 15 minutos. Si no mejora o te sientes confundido, pide ayuda o llama al 911.';
    case 'low': return '<b>Está bajo.</b>Toma 15 g de azúcar rápida (½ taza de jugo o 3–4 tabletas de glucosa) y vuelve a medir en 15 minutos.';
    case 'vhigh': return '<b>Está muy alto.</b>Toma agua y sigue tu plan. Si se repite o te sientes mal, llama a tu médico.';
    case 'high': return '<b>Un poco alto.</b>Toma agua, muévete si puedes y sigue tu plan. Vuelve a medir más tarde.';
    default: return '<b>¡Bien hecho!</b>Estás dentro de tu meta. Sigue así.';
  }
}
function momentAt(h){
  if(h>=4&&h<10) return 'ayunas';
  if(h>=21||h<4) return 'dormir';
  return 'antes';
}
const guessMoment=()=>momentAt(new Date().getHours());
function guessMeal(){
  const h=new Date().getHours();
  if(h>=5&&h<11) return 'desayuno';
  if(h>=11&&h<17) return 'comida';
  if(h>=17&&h<23) return 'cena';
  return 'colacion';
}
const sorted=()=>state.readings.slice().sort((a,b)=>b.t-a.t);
function inWindow(days,list){const from=Date.now()-days*DAY;return (list||state.readings).filter(r=>r.t>=from)}
const hasLogs=()=>state.readings.length+state.meals.length+state.doses.length>0;

/* ---------- limpieza de datos (al cargar y al restaurar respaldos) ---------- */
const okT=t=>typeof t==='number'&&isFinite(t);
const idOf=r=>String(r.id||uid()).slice(0,40);
function cleanReading(r){
  if(!r||typeof r.v!=='number'||!isFinite(r.v)||!okT(r.t)) return null;
  return {id:idOf(r),t:r.t,v:r.v,m:MLABEL[r.m]?r.m:'otro',n:String(r.n||'').slice(0,120),
    g:Array.isArray(r.g)?r.g.filter(k=>TLABEL[k]):[]};
}
function cleanMeal(r){
  if(!r||!okT(r.t)) return null;
  return {id:idOf(r),t:r.t,k:MEALLABEL[r.k]?r.k:'comida',c:num(r.c,0,500),d:String(r.d||'').slice(0,120)};
}
function cleanDose(r){
  if(!r||!okT(r.t)) return null;
  const name=String(r.name||'').trim().slice(0,60);if(!name) return null;
  return {id:idOf(r),t:r.t,med:String(r.med||'').slice(0,40),name,kind:KINDLABEL[r.kind]?r.kind:'otro',
    dose:num(r.dose,0,10000),unit:String(r.unit||'').slice(0,20),n:String(r.n||'').slice(0,120)};
}
function cleanMed(r){
  if(!r) return null;
  const name=String(r.name||'').trim().slice(0,60);if(!name) return null;
  const times=Array.isArray(r.times)?[...new Set(r.times.filter(validTime))].sort().slice(0,8):[];
  return {id:idOf(r),name,kind:KINDLABEL[r.kind]?r.kind:'otro',dose:num(r.dose,0,10000),unit:String(r.unit||'').slice(0,20),times,c:okT(r.c)?r.c:Date.now()};
}
function cleanReminder(r){
  if(!r||!validTime(r.time)) return null;
  return {id:idOf(r),time:r.time,m:MLABEL[r.m]?r.m:'otro',on:r.on!==false};
}
function cleanTimer(r){
  if(!r||!okT(r.at)||!okT(r.from)) return null;
  return {id:idOf(r),at:r.at,from:r.from,m:MLABEL[r.m]?r.m:'otro',why:r.why==='low'?'low':'meal'};
}
function cleanSettings(o){
  const s={...DEFAULTS};
  if(!o||typeof o!=='object') return s;
  if(o.unit==='mmol'||o.unit==='mgdl') s.unit=o.unit;
  [['low',40,100],['fastHigh',90,200],['postHigh',120,300]].forEach(([k,mn,mx])=>{const n=num(o[k],mn,mx);if(n!==null) s[k]=n;});
  s.bigText=!!o.bigText;
  s.name=String(o.name||'').slice(0,40);
  if(['auto','light','dark'].includes(o.theme)) s.theme=o.theme;
  if([7,14,30].includes(o.chartDays)) s.chartDays=o.chartDays;
  s.notify=!!o.notify;
  return s;
}
const cleanList=(a,f)=>Array.isArray(a)?a.map(f).filter(Boolean):[];

/* ---------- datos de ejemplo (solo en memoria) ---------- */
function exampleSet(){
  let seed=7;const rnd=()=>{seed=(seed*9301+49297)%233280;return seed/233280};
  const readings=[],meals=[],doses=[],now=Date.now();
  const dishes={desayuno:['Huevo con frijoles y 2 tortillas','Avena con fruta',''],comida:['Pollo, arroz y ensalada','Caldo de res con tortillas',''],cena:['Quesadillas','Pan dulce y café','']};
  for(let d=29;d>=0;d--){
    const base=daysBack(d);
    const at=h=>base+h*HOUR+Math.round(rnd()*30)*MIN;
    [['ayunas',7.2,108,22],['antes',13.5,115,18],['despues',15.6,158,40],['dormir',22,128,26]].forEach(([m,h,mu,sp],i)=>{
      if(m==='antes'&&d%3) return;
      const t=at(h);if(t>now) return;
      let v=Math.round(mu+(rnd()-.45)*sp*2);
      if(d===5&&m==='ayunas') v=64;
      if(d===9&&m==='despues') v=214;
      if(d===18&&m==='despues') v=262;
      const g=m==='despues'&&rnd()>.6?['comida']:(m==='dormir'&&rnd()>.7?['ejercicio']:[]);
      readings.push({id:'ej'+d+i,t,v,m,n:'',g});
    });
    [['desayuno',7.6,45],['comida',14,70],['cena',20.3,40]].forEach(([k,h,c],i)=>{
      const t=at(h);if(t>now||(k==='cena'&&rnd()>.8)) return;
      const opts=dishes[k];
      meals.push({id:'ec'+d+i,t,k,c:Math.round(c+(rnd()-.5)*20),d:opts[Math.floor(rnd()*opts.length)]});
    });
    [7.5,20.5].forEach((h,i)=>{
      const t=at(h);if(t>now||rnd()>.9) return;
      doses.push({id:'em'+d+i,t,med:'',name:'Metformina',kind:'pastilla',dose:850,unit:'mg',n:''});
    });
  }
  return {readings,meals,doses};
}

/* ---------- almacenamiento ---------- */
function load(){
  Object.assign(state,{readings:[],meals:[],doses:[],meds:[],reminders:[],timers:[],settings:{...DEFAULTS},example:false});
  try{
    const raw=localStorage.getItem(LS_KEY);
    if(raw){
      const o=JSON.parse(raw);
      state.readings=cleanList(o.readings,cleanReading);
      state.meals=cleanList(o.meals,cleanMeal);
      state.doses=cleanList(o.doses,cleanDose);
      state.meds=cleanList(o.meds,cleanMed);
      state.reminders=cleanList(o.reminders,cleanReminder);
      state.timers=cleanList(o.timers,cleanTimer);
      state.settings=cleanSettings(o.settings);
    }
  }catch(e){}
  if(!hasLogs()){Object.assign(state,exampleSet());state.example=true;}
}
let storageOk=true;
function save(){
  const ex=state.example;
  try{
    localStorage.setItem(LS_KEY,JSON.stringify({readings:ex?[]:state.readings,meals:ex?[]:state.meals,doses:ex?[]:state.doses,
      meds:state.meds,reminders:state.reminders,timers:state.timers,settings:state.settings}));
    storageOk=true;
  }catch(e){if(storageOk) toast('No se pudo guardar en este navegador. Descarga un respaldo.');storageOk=false;}
}
function leaveExample(){if(state.example){state.readings=[];state.meals=[];state.doses=[];state.example=false;}}
// Pide al navegador que no borre los datos por falta de espacio
if(navigator.storage&&navigator.storage.persist){navigator.storage.persisted().then(p=>{if(!p) navigator.storage.persist().catch(()=>{})}).catch(()=>{});}

/* ---------- acciones ---------- */
function findEntry(id){
  for(const y in TYPES){const x=state[TYPES[y]].find(e=>e.id===id);if(x) return {y,x};}
  return null;
}
function upsertEntry(y,e){
  leaveExample();
  const arr=state[TYPES[y]];
  const i=arr.findIndex(x=>x.id===e.id);
  if(i>=0) arr[i]=e; else arr.push(e);
  save();render();
}
function dropEntry(id){
  const f=findEntry(id);if(!f) return null;
  state[TYPES[f.y]]=state[TYPES[f.y]].filter(x=>x.id!==id);
  return f;
}
function removeEntry(id){
  if(state.example){toast(EX_MSG);return;}
  const f=dropEntry(id);if(!f) return;
  save();render();
  toast(f.y==='g'?'Medición borrada':f.y==='c'?'Comida borrada':'Toma borrada',()=>{state[TYPES[f.y]].push(f.x);save();render();});
}
function allEntries(){
  const out=[];
  for(const y in TYPES) state[TYPES[y]].forEach(x=>out.push({y,x}));
  return out.sort((a,b)=>b.x.t-a.x.t);
}
function takeMed(medId){
  const md=state.meds.find(m=>m.id===medId);if(!md) return;
  const d={id:uid(),t:Date.now(),med:md.id,name:md.name,kind:md.kind,dose:md.dose,unit:md.unit,n:''};
  upsertEntry('m',d);
  toast('Listo: '+md.name+' registrada',()=>{dropEntry(d.id);save();render();});
}

/* Seguimientos automáticos: volver a medir tras un bajo, o 2 h después de comer */
function addTimer(why,from,at,m){
  state.timers=state.timers.filter(x=>x.why!==why);
  state.timers.push({id:uid(),why,from,at,m});
  save();
}
function timerDone(tm){
  if(state.example) return false;
  const after=tm.why==='low'?tm.from:tm.from+60*MIN;
  return state.readings.some(r=>r.t>after);
}
function pruneTimers(){
  const now=Date.now();
  const keep=state.timers.filter(x=>!timerDone(x)&&x.at>now-6*HOUR);
  if(keep.length!==state.timers.length){state.timers=keep;save();}
}

/* ---------- plan del día (recordatorios + medicinas + seguimientos) ---------- */
function todayPlan(){
  const now=Date.now(),d0=startOfDay(now),d1=startOfDay(d0+DAY*1.5);
  const own=!state.example;
  const items=[];
  const byM={};
  state.reminders.filter(r=>r.on).forEach(r=>{(byM[r.m]=byM[r.m]||[]).push(r);});
  Object.keys(byM).forEach(m=>{
    let done=own?state.readings.filter(x=>x.t>=d0&&x.t<d1&&x.m===m).length:0;
    byM[m].sort((a,b)=>a.time<b.time?-1:1).forEach(r=>{
      items.push({key:'g:'+r.id+':'+d0,y:'g',m,at:timeAt(d0,r.time),label:'Medir glucosa',sub:MLABEL[m],done:done-->0});
    });
  });
  state.meds.forEach(md=>{
    let done=own?state.doses.filter(x=>x.med===md.id&&x.t>=d0&&x.t<d1).length:0;
    md.times.forEach(tm=>{
      items.push({key:'d:'+md.id+':'+tm+':'+d0,y:'d',med:md,at:timeAt(d0,tm),label:md.name,
        sub:[KINDLABEL[md.kind],doseTxt(md)].filter(Boolean).join(' · '),done:done-->0});
    });
  });
  state.timers.forEach(tm=>{
    if(tm.at<now-6*HOUR) return;
    items.push({key:'t:'+tm.id,y:'g',m:tm.m,at:tm.at,label:tm.why==='low'?'Volver a medir':'Medir 2 h después de comer',
      sub:tm.why==='low'?'Tu última medición salió baja':'Para ver cuánto te subió la comida',done:timerDone(tm),urgent:tm.why==='low'});
  });
  return items.sort((a,b)=>a.at-b.at);
}

/* ---------- render ---------- */
function render(){
  pruneTimers();
  $('#exampleBanner').hidden=!state.example;
  const nm=(state.settings.name||'').trim();
  const h=new Date().getHours();
  const hi=h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches';
  $('#greet').textContent=nm?hi+', '+nm:'Tu registro de glucosa';
  renderHero();renderPlan();renderStats();renderTIR();renderChart();renderToday();
  renderHistory();renderMoments();renderInsights();renderA1c();renderMeds();renderReminders();
}
function renderHero(){
  const el=$('#hero');const list=sorted();
  if(!list.length){
    el.className='hero';
    el.innerHTML='<div class="meta">Aún no tienes mediciones</div><p class="advice"><b>Empieza hoy.</b>Toca “Registrar medición” cada vez que uses tu glucómetro. Solo toma unos segundos.</p>';
    return;
  }
  const r=list[0],st=status(r);
  let trend='';
  const prev=list.find(x=>x!==r&&x.m===r.m);
  if(prev){
    const d=r.v-prev.v;const th=isMmol()?0.3*18:5;
    trend=Math.abs(d)<th?'≈ igual que la anterior '+MLABEL[r.m].toLowerCase():(d>0?'▲ ':'▼ ')+fmt(Math.abs(d))+' vs. la anterior '+MLABEL[r.m].toLowerCase();
  }
  let timer='';
  const tm=state.timers.find(x=>x.why==='low'&&!timerDone(x));
  if(tm&&isLow(st)){
    const left=Math.ceil((tm.at-Date.now())/MIN);
    timer='<div class="hero-timer"><span>⏱ '+(left<=0?'Ya puedes volver a medirte.':'Vuelve a medir a las '+timeTxt(tm.at)+' (en '+left+' min).')+'</span><button class="btn btn-sm btn-ghost" data-measure="'+tm.m+'">Medir ahora</button></div>';
  }
  el.className='hero '+st.k;
  el.innerHTML=
    '<div class="meta">Última medición · '+esc(MLABEL[r.m])+' · '+agoTxt(r.t)+'</div>'+
    '<div class="reading"><span class="num">'+fmt(r.v)+'</span><span class="unit">'+unitTxt()+'</span><span class="status '+st.k+'">'+st.label+'</span></div>'+
    (trend?'<div class="trend">'+esc(trend)+'</div>':'')+
    '<p class="advice">'+advice(st)+'</p>'+timer;
}
const ICO_CHECK='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
function planRow(i){
  const now=Date.now();
  const st=i.done?'done':now>i.at+HOUR?'late':now>=i.at-5*MIN?'due':'next';
  const stTxt={late:'Atrasado',due:'Ahora'}[st];
  let act;
  if(i.done) act='<span class="check" title="Listo">'+ICO_CHECK+'<span class="sr">Listo</span></span>';
  else if(i.y==='d') act='<button class="btn btn-sm btn-ok" data-take="'+esc(i.med.id)+'" aria-label="Marcar '+esc(i.label)+' como tomada">Tomada</button>';
  else act='<button class="btn btn-sm btn-ghost" data-measure="'+i.m+'">Medir</button>';
  return '<li class="row prow '+st+(i.urgent&&!i.done?' urgent':'')+'"><div class="ptime">'+timeTxt(i.at)+'</div><div><div class="what">'+esc(i.label)+'</div><div class="when">'+esc(i.sub)+(stTxt?' · <b class="pst">'+stTxt+'</b>':'')+'</div></div>'+act+'</li>';
}
function renderPlan(){
  const el=$('#planCard');const items=todayPlan();
  if(!items.length){
    el.innerHTML='<div class="card-h"><h2>Pendientes de hoy</h2></div><p class="muted small" style="margin:0 0 12px">Agrega tus horarios para medirte y tus medicinas. Aquí verás qué te toca y lo marcarás con un toque.</p><div class="quick"><a class="btn btn-ghost btn-sm" href="#recordatorios">Horarios para medirme</a><a class="btn btn-ghost btn-sm" href="#medicinas">Mis medicinas</a></div>';
    return;
  }
  const done=items.filter(i=>i.done).length;
  el.innerHTML='<div class="card-h"><h2>Pendientes de hoy</h2><span class="muted small">'+done+' de '+items.length+' listos</span></div>'+
    '<div class="progress" role="progressbar" aria-label="Pendientes completados" aria-valuemin="0" aria-valuemax="'+items.length+'" aria-valuenow="'+done+'"><i style="width:'+(100*done/items.length)+'%"></i></div>'+
    '<ul class="list">'+items.map(planRow).join('')+'</ul>'+
    (state.example?'<p class="muted small" style="margin:8px 0 0">Con datos de ejemplo nada aparece como hecho todavía.</p>':'');
}
function streak(){
  const days=new Set(allEntries().filter(e=>e.y==='g').map(e=>startOfDay(e.x.t)));
  const d=new Date();d.setHours(0,0,0,0);
  if(!days.has(d.getTime())) d.setDate(d.getDate()-1);
  let n=0;
  while(days.has(d.getTime())){n++;d.setDate(d.getDate()-1);}
  return n;
}
function renderStats(){
  const w=inWindow(7);
  let avg='–',pct='–',lows=0;
  if(w.length){
    avg=fmt(avgOf(w));
    pct=Math.round(100*w.filter(r=>status(r).k==='ok').length/w.length);
    lows=w.filter(r=>r.v<state.settings.low).length;
  }
  const s=streak();
  $('#stats').innerHTML=
    '<div class="stat"><span class="v">'+avg+'<small>'+(w.length?unitTxt():'')+'</small></span><span class="l">Promedio · 7 días</span></div>'+
    '<div class="stat"><span class="v">'+pct+(w.length?'<small>%</small>':'')+'</span><span class="l">En tu meta · 7 días</span></div>'+
    '<div class="stat"><span class="v" style="color:'+(lows?'var(--low)':'inherit')+'">'+lows+'</span><span class="l">Bajos · 7 días</span></div>'+
    '<div class="stat"><span class="v">'+s+'<small>'+(s===1?'día':'días')+'</small></span><span class="l">Racha registrando</span></div>';
}
const TIR_CATS=[
  {k:'vlow',label:'Muy bajo',col:'var(--vlow)'},
  {k:'low',label:'Bajo',col:'var(--low)'},
  {k:'ok',label:'En meta',col:'var(--ok)'},
  {k:'high',label:'Alto',col:'var(--high)'},
  {k:'vhigh',label:'Muy alto',col:'var(--vhigh)'}
];
function tirData(days){
  const w=inWindow(days);const c={vlow:0,low:0,ok:0,high:0,vhigh:0};
  w.forEach(r=>c[status(r).k]++);
  return {n:w.length,c};
}
function renderTIR(){
  const {n,c}=tirData(30);
  $('#tirCard').hidden=!n;
  if(!n) return;
  $('#tirN').textContent=n+(n===1?' medición':' mediciones');
  const pct=k=>Math.round(100*c[k]/n);
  $('#tirBar').innerHTML=TIR_CATS.filter(x=>c[x.k]).map(x=>'<i style="width:'+(100*c[x.k]/n)+'%;background:'+x.col+'" title="'+x.label+' '+pct(x.k)+'%"></i>').join('');
  $('#tirBar').setAttribute('aria-label',TIR_CATS.map(x=>x.label+' '+pct(x.k)+'%').join(', '));
  $('#tirLegend').innerHTML=TIR_CATS.map(x=>'<div><i class="sw" style="background:'+x.col+'"></i><span>'+x.label+'</span><b>'+pct(x.k)+'%</b></div>').join('');
}
function chartSVG(days){
  const W=640,H=260,pl=50,pr=14,pt=14,pb=30;
  const end=startOfDay(startOfDay(Date.now())+DAY*1.5),start=daysBack(days-1);
  const inR=r=>r.t>=start&&r.t<end;
  const pts=state.readings.filter(inR).sort((a,b)=>a.t-b.t);
  const s=state.settings;
  const maxV=Math.max(300,...pts.map(p=>p.v)),minV=40;
  const x=t=>pl+(t-start)/(end-start)*(W-pl-pr);
  const y=v=>pt+(1-(Math.min(v,maxV)-minV)/(maxV-minV))*(H-pt-pb);
  const ticks=isMmol()?[54,108,180,270]:[50,100,150,200,250,300].filter(v=>v<=maxV);
  let g='<rect x="'+pl+'" y="'+y(s.postHigh)+'" width="'+(W-pl-pr)+'" height="'+(y(s.low)-y(s.postHigh))+'" fill="var(--band)"/>';
  ticks.forEach(v=>{g+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="var(--line)" stroke-width="1"/><text x="'+(pl-8)+'" y="'+(y(v)+4)+'" text-anchor="end" font-size="17" fill="var(--muted)">'+fmt(v)+'</text>';});
  const stepD=days<=7?1:days<=14?2:5;
  for(let i=0;i<days;i+=stepD){
    const t=start+i*DAY+DAY/2;const d=new Date(t);
    g+='<text x="'+x(t)+'" y="'+(H-8)+'" text-anchor="middle" font-size="17" fill="var(--muted)">'+d.getDate()+'/'+(d.getMonth()+1)+'</text>';
  }
  // Marcas de comidas (triángulo) y medicinas (rombo) sobre el eje inferior
  const by=H-pb-6;
  state.meals.filter(inR).forEach(m=>{const cx=x(m.t);g+='<path d="M'+(cx-4).toFixed(1)+' '+(by+4)+'L'+cx.toFixed(1)+' '+(by-4)+'L'+(cx+4).toFixed(1)+' '+(by+4)+'Z" fill="var(--accent)" opacity=".7"><title>'+esc(MEALLABEL[m.k]+(m.c!=null?' · '+fmtNum(m.c)+' g de carbohidratos':'')+' · '+new Date(m.t).toLocaleString('es'))+'</title></path>';});
  state.doses.filter(inR).forEach(d=>{const cx=x(d.t);g+='<rect x="'+(cx-3).toFixed(1)+'" y="'+(by-14)+'" width="6" height="6" transform="rotate(45 '+cx.toFixed(1)+' '+(by-11)+')" fill="var(--vlow)" opacity=".7"><title>'+esc(d.name+(doseTxt(d)?' · '+doseTxt(d):'')+' · '+new Date(d.t).toLocaleString('es'))+'</title></rect>';});
  if(pts.length>1){
    const path=pts.map((p,i)=>(i?'L':'M')+x(p.t).toFixed(1)+' '+y(p.v).toFixed(1)).join(' ');
    g+='<path d="'+path+'" fill="none" stroke="var(--muted)" stroke-opacity=".45" stroke-width="1.6" stroke-linejoin="round"/>';
  }
  const col=k=>k==='ok'?'var(--ok)':(k==='low'||k==='vlow')?'var(--low)':'var(--high)';
  const rr=days>14?3.5:4.5;
  pts.forEach((p,i)=>{
    const last=i===pts.length-1;const k=status(p).k;
    g+='<circle cx="'+x(p.t).toFixed(1)+'" cy="'+y(p.v).toFixed(1)+'" r="'+(last?7:rr)+'" fill="'+col(k)+'" stroke="var(--surface)" stroke-width="'+(last?3:1.5)+'"><title>'+esc(fmt(p.v)+' '+unitTxt()+' · '+MLABEL[p.m]+' · '+new Date(p.t).toLocaleString('es'))+'</title></circle>';
  });
  if(!pts.length) g+='<text x="'+(W/2)+'" y="'+(H/2)+'" text-anchor="middle" font-size="16" fill="var(--muted)">Tus mediciones aparecerán aquí</text>';
  return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Gráfica de glucosa de los últimos '+days+' días">'+g+'</svg>';
}
function renderChart(){
  const days=state.settings.chartDays||14;
  $('#chartTitle').textContent='Últimos '+days+' días';
  $$('#chartRange .chip').forEach(c=>c.setAttribute('aria-pressed',String(Number(c.dataset.days)===days)));
  $('#chart').innerHTML=chartSVG(days);
}

/* Filas del registro */
const ICO_DEL='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
function rowShell(id,badge,what,when,extra,aria){
  return '<li class="row">'+badge+
    '<button class="main" data-edit="'+esc(id)+'" aria-label="Editar '+esc(aria)+'"><div class="what">'+esc(what)+'</div><div class="when">'+esc(when)+'</div>'+extra+'</button>'+
    '<button class="icon-btn" data-del="'+esc(id)+'" aria-label="Borrar '+esc(aria)+'">'+ICO_DEL+'</button></li>';
}
function readingRow(r){
  const st=status(r);
  const tags=(r.g||[]).length?'<div class="rtags">'+r.g.map(k=>'<span class="tag">'+esc(TLABEL[k])+'</span>').join('')+'</div>':'';
  return rowShell(r.id,'<div class="badge '+st.k+'">'+fmt(r.v)+'<small>'+st.label+'</small></div>',MLABEL[r.m],timeTxt(r.t),
    (r.n?'<div class="note">'+esc(r.n)+'</div>':'')+tags,'medición de '+fmt(r.v));
}
function mealRow(m){
  const badge='<div class="badge meal">'+(m.c!=null?fmtNum(m.c)+'<small>g carbs</small>':'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 12h9"/></svg><small>comida</small>');
  return rowShell(m.id,badge+'</div>',MEALLABEL[m.k],timeTxt(m.t),m.d?'<div class="note">'+esc(m.d)+'</div>':'',MEALLABEL[m.k].toLowerCase());
}
function doseRow(d){
  const badge='<div class="badge dose'+(d.kind==='insulina'?' ins':'')+'">'+(d.dose!=null?fmtNum(d.dose)+'<small>'+esc(d.unit.slice(0,8)||'dosis')+'</small>':'✓<small>'+esc(KINDLABEL[d.kind].toLowerCase())+'</small>')+'</div>';
  return rowShell(d.id,badge,d.name,timeTxt(d.t)+' · '+KINDLABEL[d.kind],d.n?'<div class="note">'+esc(d.n)+'</div>':'',d.name);
}
const entryRow=e=>e.y==='g'?readingRow(e.x):e.y==='c'?mealRow(e.x):doseRow(e.x);
const carbSum=list=>list.reduce((a,e)=>a+(e.y==='c'&&e.x.c!=null?e.x.c:0),0);
function renderToday(){
  const d0=startOfDay(Date.now());
  const list=allEntries().filter(e=>e.x.t>=d0);
  const carbs=carbSum(list);
  $('#todaySub').textContent=carbs?'Carbohidratos: '+fmtNum(carbs)+' g':'';
  $('#todayList').innerHTML=list.length?list.map(entryRow).join(''):'<li class="empty">Hoy todavía no registras nada.</li>';
}
let histFilter='todos',histLimit=150;
function histMatch(e){
  const f=histFilter;
  if(f==='todos') return true;
  if(f.startsWith('g:')) return e.y==='g'&&e.x.m===f.slice(2);
  return e.y===f;
}
function renderHistory(){
  const list=allEntries().filter(histMatch);
  if(!list.length){$('#historyList').innerHTML='<p class="empty">Nada registrado todavía.</p>';return;}
  let html='',cur=null,group=[];
  const flush=()=>{
    if(!group.length) return;
    const gl=group.filter(e=>e.y==='g').map(e=>e.x),carbs=carbSum(group);
    const info=[gl.length?'Promedio '+fmt(avgOf(gl)):'',carbs?fmtNum(carbs)+' g carbs':''].filter(Boolean).join(' · ');
    html+='<div class="day-h">'+esc(dayTxt(cur))+'<span>'+info+'</span></div><ul class="list">'+group.map(entryRow).join('')+'</ul>';group=[];
  };
  list.slice(0,histLimit).forEach(e=>{const d=startOfDay(e.x.t);if(d!==cur){flush();cur=d;}group.push(e);});
  flush();
  if(list.length>histLimit) html+='<button class="btn btn-ghost btn-sm more-btn" id="histMore">Ver más ('+(list.length-histLimit)+')</button>';
  $('#historyList').innerHTML=html;
}
let rangeDays=7;
function renderMoments(){
  const w=inWindow(rangeDays);
  let html='<thead><tr><th>Momento</th><th class="n">Veces</th><th class="n">Promedio</th><th class="n">Más bajo</th><th class="n">Más alto</th></tr></thead><tbody>';
  MOMENTS.forEach(m=>{
    const g=w.filter(r=>r.m===m.k);
    if(!g.length) return;
    const vs=g.map(r=>r.v);
    html+='<tr><td>'+m.label+'</td><td class="n">'+g.length+'</td><td class="n"><b>'+fmt(avgOf(g))+'</b></td><td class="n">'+fmt(Math.min(...vs))+'</td><td class="n">'+fmt(Math.max(...vs))+'</td></tr>';
  });
  if(!w.length) html+='<tr><td colspan="5" class="muted">Sin mediciones en este periodo.</td></tr>';
  html+='</tbody>';
  $('#momentTable').innerHTML=html;
}

/* ---------- análisis: carbohidratos, subida después de comer, medicinas ---------- */
function carbStats(days){
  const w=inWindow(days,state.meals).filter(m=>m.c!=null);
  if(!w.length) return null;
  const byDay={};w.forEach(m=>{const d=startOfDay(m.t);byDay[d]=(byDay[d]||0)+m.c;});
  const nd=Object.keys(byDay).length;
  const perType=MEALS.map(t=>{const g=w.filter(m=>m.k===t.k);return g.length?{label:t.label,avg:g.reduce((a,m)=>a+m.c,0)/g.length,n:g.length}:null;}).filter(Boolean);
  return {perDay:w.reduce((a,m)=>a+m.c,0)/nd,days:nd,n:w.length,perType};
}
/* Compara cada medición "después de comer" con la de "antes de comer" de 30 min a 4 h antes */
function mealRise(days){
  const w=inWindow(days).sort((a,b)=>a.t-b.t);const rises=[];
  w.forEach((r,i)=>{
    if(r.m!=='despues') return;
    for(let j=i-1;j>=0;j--){
      const p=w[j];if(r.t-p.t>4*HOUR) break;
      if(p.m==='antes'){if(r.t-p.t>=30*MIN) rises.push(r.v-p.v);break;}
    }
  });
  return rises.length?{avg:rises.reduce((a,b)=>a+b,0)/rises.length,n:rises.length}:null;
}
function adherence(md,days){
  if(!md.times.length) return null;
  const now=Date.now();
  const first=Math.max(daysBack(days-1),startOfDay(md.c));
  let expected=0;
  const d=new Date(first);
  while(d.getTime()<=now){md.times.forEach(tm=>{if(timeAt(d.getTime(),tm)<=now) expected++;});d.setDate(d.getDate()+1);}
  if(!expected) return null;
  const taken=state.doses.filter(x=>x.med===md.id&&x.t>=first).length;
  return {pct:Math.min(100,Math.round(100*taken/expected)),taken,expected};
}
function medSummary(days){
  const from=Date.now()-days*DAY;const groups={};
  state.meds.forEach(m=>{groups[m.id]={name:m.name,kind:m.kind,list:[],med:m};});
  state.doses.filter(d=>d.t>=from).forEach(d=>{
    const k=groups[d.med]?d.med:'n:'+d.name.toLowerCase();
    (groups[k]=groups[k]||{name:d.name,kind:d.kind,list:[],med:null}).list.push(d);
  });
  return Object.values(groups).map(g=>{
    const last=g.list.slice().sort((a,b)=>b.t-a.t)[0];
    const withDose=g.list.filter(d=>d.dose!=null);
    const nd=new Set(withDose.map(d=>startOfDay(d.t))).size;
    return {name:g.name,kind:g.kind,n:g.list.length,ad:g.med?adherence(g.med,days):null,
      unit:(g.med&&g.med.unit)||(last&&last.unit)||'',
      perDay:nd?withDose.reduce((a,d)=>a+d.dose,0)/nd:null,
      usual:g.med?doseTxt(g.med):doseTxt(last),
      times:g.med?g.med.times.map(hhmmTxt).join(', '):''};
  });
}
function renderInsights(){
  const el=$('#insightCard');const days=rangeDays;
  const cs=carbStats(days),rise=mealRise(days),meds=medSummary(days).filter(m=>m.n||m.ad);
  let h='<h2>Comidas y medicinas · '+days+' días</h2>';
  if(!cs&&!rise&&!meds.length){
    el.innerHTML=h+'<p class="muted small" style="margin:0">Registra tus comidas y tus medicinas para ver aquí cuántos carbohidratos comes, cuánto te sube el azúcar después de comer y si estás tomando tus medicinas a tiempo.</p>';
    return;
  }
  h+='<div class="insights">';
  if(cs){
    h+='<div class="insight"><span class="il">Carbohidratos al día (promedio)</span><span class="iv">'+Math.round(cs.perDay)+' <small>g</small></span>'+
      '<span class="muted small">'+cs.perType.map(t=>t.label+': '+Math.round(t.avg)+' g').join(' · ')+'</span></div>';
  }
  if(rise){
    h+='<div class="insight"><span class="il">Subida después de comer (promedio)</span><span class="iv">'+fmtDelta(rise.avg)+' <small>'+unitTxt()+'</small></span>'+
      '<span class="muted small">Comparando “antes” y “después de comer” en '+rise.n+(rise.n===1?' ocasión':' ocasiones')+'. Coméntalo con tu médico.</span></div>';
  }else if(cs){
    h+='<div class="insight"><span class="il">Subida después de comer</span><span class="muted small">Mídete antes de comer y 2 horas después para saber cuánto te sube con cada comida.</span></div>';
  }
  meds.forEach(m=>{
    const bits=[];
    if(m.ad) bits.push(m.ad.taken+' de '+m.ad.expected+' tomas');
    else bits.push(m.n+(m.n===1?' toma registrada':' tomas registradas'));
    if(m.kind==='insulina'&&m.perDay!=null) bits.push('promedio '+fmtNum(m.perDay)+' '+(m.unit||'unidades')+' al día');
    h+='<div class="insight"><span class="il">'+esc(m.name)+'</span>'+
      (m.ad?'<span class="iv'+(m.ad.pct<80?' warn':'')+'">'+m.ad.pct+'<small>% a tiempo</small></span>':'')+
      '<span class="muted small">'+esc(bits.join(' · '))+'</span></div>';
  });
  el.innerHTML=h+'</div>';
}
/* A1c estimada (fórmula ADAG: A1c = (promedio mg/dL + 46.7) / 28.7) */
function a1cEstimate(){
  const w=inWindow(90);
  if(w.length<14) return null;
  const span=(Math.max(...w.map(r=>r.t))-Math.min(...w.map(r=>r.t)))/DAY;
  if(span<14) return null;
  const avg=avgOf(w);
  return {a1c:(avg+46.7)/28.7,avg,n:w.length,days:Math.round(span)+1};
}
function renderA1c(){
  const e=a1cEstimate();const el=$('#a1cCard');
  if(!e){
    el.innerHTML='<h2>A1c estimada</h2><p class="muted small" style="margin:0">Cuando tengas al menos 14 mediciones en 2 semanas, aquí verás una estimación de tu A1c basada en tu promedio.</p>';
    return;
  }
  el.innerHTML='<h2>A1c estimada</h2><div class="a1c"><div class="big">'+e.a1c.toFixed(1)+'<small>%</small></div><div><div><b>Promedio '+fmt(e.avg)+' '+unitTxt()+'</b></div><div class="muted small">Con '+e.n+' mediciones de los últimos '+Math.min(e.days,90)+' días. Es solo una estimación: el análisis de laboratorio es el que cuenta.</div></div></div>';
}

/* ---------- ajustes ---------- */
function applySettings(){
  const s=state.settings;
  document.documentElement.classList.toggle('big',!!s.bigText);
  if(s.theme==='light'||s.theme==='dark') document.documentElement.dataset.theme=s.theme; else delete document.documentElement.dataset.theme;
  $$('[data-theme-set]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.themeSet===(s.theme||'auto'))));
  $('#setBig').setAttribute('aria-checked',String(!!s.bigText));
  $('#setNotify').setAttribute('aria-checked',String(notifyReady()));
  $$('[data-unit]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.unit===s.unit)));
  if(document.activeElement!==$('#setName')) $('#setName').value=s.name||'';
  [['#setLow','low'],['#setFast','fastHigh'],['#setPost','postHigh']].forEach(([sel,k])=>{if(document.activeElement!==$(sel)) $(sel).value=fmt(s[k]);});
  $('#goalUnit').textContent='Valores en '+unitTxt()+'.';
  $('#entryUnit').textContent=unitTxt();
}
$$('[data-unit]').forEach(b=>b.addEventListener('click',()=>{state.settings.unit=b.dataset.unit;save();applySettings();render();}));
$$('[data-theme-set]').forEach(b=>b.addEventListener('click',()=>{state.settings.theme=b.dataset.themeSet;save();applySettings();}));
$('#setBig').addEventListener('click',()=>{state.settings.bigText=!state.settings.bigText;save();applySettings();});
$('#setName').addEventListener('change',e=>{state.settings.name=e.target.value.trim().slice(0,40);save();render();});
[['#setLow','low',40,100],['#setFast','fastHigh',90,200],['#setPost','postHigh',120,300]].forEach(([sel,k,mn,mx])=>{
  $(sel).addEventListener('change',e=>{
    const n=parseFloat(String(e.target.value).replace(',','.'));
    if(isFinite(n)){const mg=Math.round(toMg(n));if(mg>=mn&&mg<=mx){state.settings[k]=mg;save();render();}else toast('Ese valor está fuera de lo permitido ('+fmt(mn)+'–'+fmt(mx)+' '+unitTxt()+').');}
    e.target.value=fmt(state.settings[k]);
  });
});
$('#chartRange').addEventListener('click',e=>{const b=e.target.closest('[data-days]');if(!b) return;state.settings.chartDays=Number(b.dataset.days);save();renderChart();});

/* Mis medicinas */
let medDraft=null;
const ICO_PILL='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-45 12 12)"/><path d="m8.5 8.5 7 7"/></svg>';
const ICO_SYR='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m18 2 4 4M17 7l3-3M19 9 8.7 19.3a2 2 0 0 1-2.8 0l-1.2-1.2a2 2 0 0 1 0-2.8L15 5M9 11l4 4M5 19l-3 3M14 4l6 6"/></svg>';
function renderMeds(){
  $('#medList').innerHTML=state.meds.length?state.meds.map(md=>
    '<li class="row"><div class="badge dose'+(md.kind==='insulina'?' ins':'')+'">'+(md.kind==='insulina'?ICO_SYR:ICO_PILL)+'</div>'+
    '<div><div class="what">'+esc(md.name)+'</div><div class="when">'+esc([doseTxt(md),md.times.length?md.times.map(hhmmTxt).join(', '):'Sin horario fijo'].filter(Boolean).join(' · '))+'</div></div>'+
    '<button class="btn btn-ghost btn-sm" data-med-edit="'+esc(md.id)+'">Editar</button></li>').join('')
    :'<li class="empty">Todavía no agregas medicinas.</li>';
  $('#addMedBtn').hidden=!!medDraft;
}
function openMedForm(md){
  medDraft=md?{...md,times:md.times.slice()}:{id:null,name:'',kind:'pastilla',dose:null,unit:'mg',times:[]};
  const d=medDraft;
  $('#medFormBox').innerHTML='<div class="medform stack">'+
    '<h3 style="margin:0">'+(d.id?'Editar medicina':'Nueva medicina')+'</h3>'+
    '<div class="field"><label for="mfName">Nombre</label><input class="input" id="mfName" maxlength="60" placeholder="Ej. Metformina, insulina glargina" value="'+esc(d.name)+'"></div>'+
    '<div class="field"><span class="lab" id="mfKindLab">Tipo</span><div class="seg seg3" id="mfKind" role="group" aria-labelledby="mfKindLab">'+MED_KINDS.map(k=>'<button type="button" data-mfkind="'+k.k+'" aria-pressed="'+(k.k===d.kind)+'">'+k.label+'</button>').join('')+'</div></div>'+
    '<div class="grid2"><div class="field"><label for="mfDose">Dosis habitual</label><input class="input" id="mfDose" type="number" inputmode="decimal" step="any" value="'+(d.dose!=null?d.dose:'')+'"></div>'+
    '<div class="field"><label for="mfUnit">Unidad</label><input class="input" id="mfUnit" maxlength="20" placeholder="mg, unidades, tabletas" value="'+esc(d.unit)+'"></div></div>'+
    '<div class="field"><span class="lab" id="mfTimesLab">Horarios</span><div class="chips" id="mfTimes" role="group" aria-labelledby="mfTimesLab"></div>'+
    '<div class="grid2"><input class="input" type="time" id="mfTime" value="08:00" aria-label="Hora a agregar"><button type="button" class="btn btn-ghost btn-sm" id="mfAddTime">+ Agregar esta hora</button></div>'+
    '<span class="hint">Déjalo sin horarios si la usas solo cuando la necesitas.</span></div>'+
    '<p class="err" id="mfErr" hidden style="text-align:left"></p>'+
    '<div class="grid2"><button type="button" class="btn btn-primary btn-sm" id="mfSave">Guardar</button><button type="button" class="btn btn-ghost btn-sm" id="mfCancel">Cancelar</button></div>'+
    (d.id?'<button type="button" class="btn btn-danger btn-sm" id="mfDelete">Quitar esta medicina</button>':'')+
    '</div>';
  renderMfTimes();renderMeds();
  $('#mfName').focus();
}
function renderMfTimes(){
  const t=medDraft.times;
  $('#mfTimes').innerHTML=t.length?t.map(x=>'<button type="button" class="chip" data-mfrm="'+x+'" aria-label="Quitar '+hhmmTxt(x)+'">'+hhmmTxt(x)+' ✕</button>').join(''):'<span class="muted small">Sin horarios</span>';
}
function closeMedForm(){medDraft=null;$('#medFormBox').innerHTML='';renderMeds();}
$('#addMedBtn').addEventListener('click',()=>openMedForm(null));
$('#medFormBox').addEventListener('click',e=>{
  const k=e.target.closest('[data-mfkind]');
  if(k){
    const prevUnit=(MED_KINDS.find(x=>x.k===medDraft.kind)||{}).unit;
    medDraft.kind=k.dataset.mfkind;
    $$('[data-mfkind]').forEach(b=>b.setAttribute('aria-pressed',String(b===k)));
    const u=$('#mfUnit');if(!u.value.trim()||u.value.trim()===prevUnit) u.value=MED_KINDS.find(x=>x.k===medDraft.kind).unit;
    return;
  }
  const rm=e.target.closest('[data-mfrm]');
  if(rm){medDraft.times=medDraft.times.filter(x=>x!==rm.dataset.mfrm);renderMfTimes();return;}
  if(e.target.id==='mfAddTime'){
    const v=$('#mfTime').value;
    if(!validTime(v)) return;
    if(medDraft.times.length>=8){toast('Máximo 8 horarios por medicina.');return;}
    if(!medDraft.times.includes(v)) medDraft.times=[...medDraft.times,v].sort();
    renderMfTimes();return;
  }
  if(e.target.id==='mfCancel'){closeMedForm();return;}
  if(e.target.id==='mfDelete'){
    const old=state.meds.find(m=>m.id===medDraft.id);
    state.meds=state.meds.filter(m=>m.id!==medDraft.id);
    save();closeMedForm();render();
    if(old) toast('Medicina quitada',()=>{state.meds.push(old);save();render();});
    return;
  }
  if(e.target.id==='mfSave'){
    const err=$('#mfErr');
    const name=$('#mfName').value.trim();
    const doseRaw=$('#mfDose').value.trim();
    const dose=num(doseRaw,0,10000);
    if(!name){err.textContent='Escribe el nombre de la medicina.';err.hidden=false;return;}
    if(doseRaw&&dose===null){err.textContent='Revisa la dosis.';err.hidden=false;return;}
    const md=cleanMed({id:medDraft.id||uid(),name,kind:medDraft.kind,dose,unit:$('#mfUnit').value.trim(),times:medDraft.times,c:medDraft.c||Date.now()});
    const i=state.meds.findIndex(m=>m.id===md.id);
    if(i>=0) state.meds[i]=md; else state.meds.push(md);
    save();closeMedForm();render();
    toast('Medicina guardada'+(md.times.length?'. Aparece en Pendientes de hoy.':''));
  }
});

/* Recordatorios para medirse */
$('#remMoment').innerHTML=MOMENTS.map(m=>'<option value="'+m.k+'">'+m.label+'</option>').join('');
let remMomentTouched=false;
$('#remMoment').addEventListener('change',()=>{remMomentTouched=true;});
$('#remTime').addEventListener('change',e=>{
  if(remMomentTouched||!validTime(e.target.value)) return;
  $('#remMoment').value=momentAt(Number(e.target.value.slice(0,2)));
});
function renderReminders(){
  const list=state.reminders.slice().sort((a,b)=>a.time<b.time?-1:1);
  $('#remList').innerHTML=list.length?list.map(r=>'<li class="row"><div class="ptime">'+hhmmTxt(r.time)+'</div><div><div class="what">Medir glucosa</div><div class="when">'+esc(MLABEL[r.m])+'</div></div><button class="icon-btn" data-rem-del="'+esc(r.id)+'" aria-label="Quitar recordatorio de las '+hhmmTxt(r.time)+'">'+ICO_DEL+'</button></li>').join('')
    :'<li class="empty">Sin recordatorios todavía.</li>';
  $('#remPreset').hidden=list.length>0;
}
function addReminder(time,m){
  if(state.reminders.some(r=>r.time===time&&r.m===m)) return false;
  if(state.reminders.length>=12){toast('Máximo 12 recordatorios.');return false;}
  state.reminders.push({id:uid(),time,m,on:true});
  return true;
}
$('#addRem').addEventListener('click',()=>{
  const t=$('#remTime').value,m=$('#remMoment').value;
  if(!validTime(t)){toast('Elige una hora.');return;}
  if(!addReminder(t,MLABEL[m]?m:'otro')){toast('Ese recordatorio ya existe.');return;}
  save();render();toast('Recordatorio agregado');
});
$('#remPreset').addEventListener('click',()=>{
  addReminder('07:00','ayunas');addReminder('16:00','despues');addReminder('22:00','dormir');
  save();render();toast('Listo. Puedes cambiar los horarios cuando quieras.');
});

/* Avisos (notificaciones) */
const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent);
const notifyReady=()=>!!state.settings.notify&&'Notification' in window&&Notification.permission==='granted';
function notify(title,body,tag){
  if(!notifyReady()) return false;
  const opt={body,tag,icon:'icon-192.png',badge:'icon-192.png',data:{url:'./#hoy'},renotify:true};
  const plain=()=>{try{new Notification(title,opt);}catch(e){}};
  if('serviceWorker' in navigator&&navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r=>r.showNotification(title,opt)).catch(plain);
  else plain();
  return true;
}
$('#setNotify').addEventListener('click',async()=>{
  const msg=$('#notifyMsg');
  if(state.settings.notify){state.settings.notify=false;save();applySettings();msg.textContent='Avisos desactivados.';return;}
  if(!('Notification' in window)){
    msg.textContent=isIOS?'En iPhone primero instala la app: toca Compartir y luego “Agregar a inicio”. Ábrela desde ahí y activa los avisos. También puedes usar las alarmas del calendario.':'Este navegador no permite avisos. Usa las alarmas del calendario.';
    return;
  }
  let p=Notification.permission;
  if(p==='default'){try{p=await Notification.requestPermission();}catch(e){}}
  if(p!=='granted'){msg.textContent='No se dio permiso para avisos. Puedes activarlo en la configuración del navegador, o usar las alarmas del calendario.';return;}
  state.settings.notify=true;save();applySettings();
  msg.textContent='Avisos activados.';
  notify('Avisos activados','Te avisaremos cuando te toque medirte o tomar tu medicina.','prueba');
});
function sentKeys(){try{const o=JSON.parse(localStorage.getItem(NOTI_KEY)||'{}');return Array.isArray(o.k)?o.k:[];}catch(e){return [];}}
function checkReminders(){
  const now=Date.now(),sent=sentKeys();
  const due=todayPlan().filter(i=>!i.done&&now>=i.at&&now<i.at+90*MIN&&!sent.includes(i.key));
  if(!due.length) return;
  try{localStorage.setItem(NOTI_KEY,JSON.stringify({k:sent.concat(due.map(i=>i.key)).slice(-300)}));}catch(e){}
  const title=due.length===1?(due[0].y==='d'?'Hora de tu medicina':'Hora de medir tu glucosa'):'Tienes '+due.length+' pendientes';
  notify(title,due.map(i=>i.label+(i.sub?' · '+i.sub:'')).join('\n'),'pendientes');
  if(!document.hidden) toast(title+': '+due.map(i=>i.label).join(', '));
  renderPlan();
}

/* Alarmas en el calendario (.ics con repetición diaria) */
function icsText(){
  const items=[];
  state.reminders.filter(r=>r.on).forEach(r=>items.push({id:'g'+r.id,time:r.time,sum:'Medir glucosa · '+MLABEL[r.m],desc:'Anota el resultado en Mi Azúcar.'}));
  state.meds.forEach(md=>md.times.forEach(tm=>items.push({id:'m'+md.id+tm.replace(':',''),time:tm,
    sum:(md.kind==='insulina'?'Insulina: ':'Medicina: ')+md.name+(doseTxt(md)?' · '+doseTxt(md):''),desc:'Márcala como tomada en Mi Azúcar.'})));
  if(!items.length) return null;
  const d=new Date(),ymd=d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate());
  const dz=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  const e=s=>String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n');
  const fold=l=>{let out='';while(l.length>60){out+=l.slice(0,60)+'\r\n ';l=l.slice(60);}return out+l;};
  const L=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mi Azucar//ES','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  items.forEach(i=>L.push('BEGIN:VEVENT','UID:'+i.id+'@mi-azucar','DTSTAMP:'+dz,'DTSTART:'+ymd+'T'+i.time.replace(':','')+'00','DURATION:PT10M',
    'RRULE:FREQ=DAILY','SUMMARY:'+e(i.sum),'DESCRIPTION:'+e(i.desc),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+e(i.sum),'TRIGGER:PT0M','END:VALARM','END:VEVENT'));
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n')+'\r\n';
}
$('#icsBtn').addEventListener('click',()=>{
  const t=icsText();const msg=$('#notifyMsg');
  if(!t){msg.textContent='Primero agrega recordatorios o medicinas con horario.';return;}
  downloadFile('mi-azucar-alarmas.ics',t,'text/calendar;charset=utf-8');
  msg.textContent='Se descargó el archivo de alarmas. Ábrelo y elige “Agregar” en tu calendario. Si cambias horarios, vuelve a descargarlo y borra las alarmas anteriores.';
});

/* ---------- exportar ---------- */
function downloadFile(name,text,type){
  const blob=new Blob([text],{type});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
const stamp=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
function csvText(){
  const rows=[['Fecha','Hora','Tipo','Valor','Unidad','Momento o detalle','Estado','Etiquetas','Nota']];
  allEntries().forEach(({y,x})=>{
    const d=new Date(x.t).toLocaleDateString('es'),h=timeTxt(x.t);
    if(y==='g') rows.push([d,h,'Glucosa',fmt(x.v),unitTxt(),MLABEL[x.m],status(x).label,(x.g||[]).map(k=>TLABEL[k]).join('; '),x.n||'']);
    else if(y==='c') rows.push([d,h,'Comida',x.c!=null?fmtNum(x.c):'',x.c!=null?'g carbohidratos':'',MEALLABEL[x.k],'','',x.d||'']);
    else rows.push([d,h,KINDLABEL[x.kind]==='Insulina'?'Insulina':'Medicina',x.dose!=null?fmtNum(x.dose):'',x.unit,x.name,'','',x.n||'']);
  });
  return rows.map(row=>row.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\n');
}
function summaryText(){
  const s=state.settings,w=inWindow(30),u=unitTxt();
  const lines=['Resumen de glucosa'+(s.name?' de '+s.name:'')+' · últimos 30 días',
    'Generado el '+new Date().toLocaleDateString('es',{day:'numeric',month:'long',year:'numeric'}),''];
  if(!w.length) lines.push('Sin mediciones en los últimos 30 días.');
  else{
    const e=a1cEstimate();
    lines.push('Mediciones: '+w.length,'Promedio: '+fmt(avgOf(w))+' '+u,
      'En meta: '+Math.round(100*w.filter(r=>status(r).k==='ok').length/w.length)+'%',
      'Bajos (<'+fmt(s.low)+'): '+w.filter(r=>r.v<s.low).length,
      'Altos: '+w.filter(r=>/high/.test(status(r).k)).length);
    if(e) lines.push('A1c estimada: '+e.a1c.toFixed(1)+'% (estimación, no sustituye laboratorio)');
    lines.push('','Promedio por momento:');
    MOMENTS.forEach(m=>{const g=w.filter(r=>r.m===m.k);if(g.length) lines.push('· '+m.label+': '+fmt(avgOf(g))+' '+u+' ('+g.length+' veces)');});
  }
  const rise=mealRise(30),cs=carbStats(30),meds=medSummary(30).filter(m=>m.n||m.ad);
  if(cs||rise){
    lines.push('','Comidas:');
    if(cs) lines.push('· Carbohidratos al día (promedio): '+Math.round(cs.perDay)+' g');
    if(rise) lines.push('· Subida después de comer (promedio): '+fmtDelta(rise.avg)+' '+u+' ('+rise.n+' veces)');
  }
  if(meds.length){
    lines.push('','Medicinas:');
    meds.forEach(m=>lines.push('· '+m.name+(m.usual?' '+m.usual:'')+(m.times?' ('+m.times+')':'')+': '+(m.ad?m.ad.pct+'% de las tomas a tiempo':m.n+' tomas')+(m.kind==='insulina'&&m.perDay!=null?', promedio '+fmtNum(m.perDay)+' '+(m.unit||'unidades')+' al día':'')));
  }
  if(w.length){
    lines.push('','Últimas mediciones:');
    sorted().slice(0,15).forEach(r=>lines.push('· '+new Date(r.t).toLocaleDateString('es')+' '+timeTxt(r.t)+' — '+fmt(r.v)+' '+u+' · '+MLABEL[r.m]+(r.n?' · '+r.n:'')));
  }
  if(state.example) lines.push('','(Datos de ejemplo)');
  return lines.join('\n');
}
async function copy(text,okMsg,el){
  try{await navigator.clipboard.writeText(text);el.textContent=okMsg;}
  catch(e){el.textContent='Tu navegador no dejó copiar. Intenta de nuevo o usa otro navegador.';}
}
$('#copySummary').addEventListener('click',()=>copy(summaryText(),'Resumen copiado. Pégalo en un mensaje o correo para tu médico.',$('#exportMsg')));
$('#downloadCsv').addEventListener('click',()=>{downloadFile('mi-azucar-'+stamp()+'.csv','\ufeff'+csvText(),'text/csv;charset=utf-8');$('#exportMsg').textContent='Listo, tu tabla se descargó. Ábrela con Excel o Google Sheets.';});

/* Reporte imprimible */
function buildReport(){
  const s=state.settings,w=inWindow(30),u=unitTxt(),e=a1cEstimate();
  const {n,c}=tirData(30);
  let h='<h1>Reporte de glucosa'+(s.name?' · '+esc(s.name):'')+'</h1>';
  h+='<div>Últimos 30 días · generado el '+new Date().toLocaleDateString('es',{day:'numeric',month:'long',year:'numeric'})+' · unidad: '+u+'</div>';
  h+='<div>Metas: bajo &lt; '+fmt(s.low)+' · ayunas/antes de comer ≤ '+fmt(s.fastHigh)+' · después de comer ≤ '+fmt(s.postHigh)+'</div>';
  if(state.example) h+='<p><b>(Datos de ejemplo)</b></p>';
  if(w.length){
    h+='<h2>Resumen</h2><div class="kpis">'+
      '<div class="kpi">Promedio<b>'+fmt(avgOf(w))+' '+u+'</b></div>'+
      '<div class="kpi">En meta<b>'+Math.round(100*c.ok/n)+'%</b></div>'+
      '<div class="kpi">Bajos<b>'+(c.low+c.vlow)+'</b></div>'+
      '<div class="kpi">A1c estimada<b>'+(e?e.a1c.toFixed(1)+'%':'—')+'</b></div></div>';
    h+='<p>Tiempo por rango: '+TIR_CATS.map(x=>x.label+' '+Math.round(100*c[x.k]/n)+'%').join(' · ')+'</p>';
    h+='<h2>Gráfica</h2>'+chartSVG(30)+'<p style="font-size:9pt">▲ comida · ◆ medicina</p>';
    h+='<h2>Promedio por momento</h2><table><tr><th>Momento</th><th>Veces</th><th>Promedio</th><th>Más bajo</th><th>Más alto</th></tr>';
    MOMENTS.forEach(m=>{const g=w.filter(r=>r.m===m.k);if(!g.length) return;const vs=g.map(r=>r.v);h+='<tr><td>'+m.label+'</td><td>'+g.length+'</td><td>'+fmt(avgOf(g))+'</td><td>'+fmt(Math.min(...vs))+'</td><td>'+fmt(Math.max(...vs))+'</td></tr>';});
    h+='</table>';
  }else h+='<p>Sin mediciones de glucosa en los últimos 30 días.</p>';
  const meds=medSummary(30).filter(m=>m.n||m.ad);
  if(meds.length){
    h+='<h2>Medicinas</h2><table><tr><th>Medicina</th><th>Dosis habitual</th><th>Horario</th><th>Tomas registradas</th><th>A tiempo</th></tr>';
    meds.forEach(m=>{h+='<tr><td>'+esc(m.name)+' <small>('+KINDLABEL[m.kind].toLowerCase()+')</small></td><td>'+esc(m.usual||'—')+'</td><td>'+esc(m.times||'—')+'</td><td>'+m.n+(m.kind==='insulina'&&m.perDay!=null?' · '+fmtNum(m.perDay)+' '+esc(m.unit||'unidades')+'/día':'')+'</td><td>'+(m.ad?m.ad.pct+'%':'—')+'</td></tr>';});
    h+='</table>';
  }
  const cs=carbStats(30),rise=mealRise(30);
  if(cs||rise){
    h+='<h2>Comidas</h2>';
    if(cs) h+='<p>Carbohidratos al día (promedio de '+cs.days+' días con registro): <b>'+Math.round(cs.perDay)+' g</b>. Por comida: '+cs.perType.map(t=>t.label+' '+Math.round(t.avg)+' g').join(' · ')+'.</p>';
    if(rise) h+='<p>Subida promedio después de comer: <b>'+fmtDelta(rise.avg)+' '+u+'</b> ('+rise.n+' comparaciones antes/después).</p>';
  }
  if(w.length){
    h+='<h2>Mediciones</h2><table><tr><th>Fecha</th><th>Hora</th><th>'+u+'</th><th>Momento</th><th>Estado</th><th>Nota</th></tr>';
    w.slice().sort((a,b)=>b.t-a.t).forEach(r=>{h+='<tr><td>'+new Date(r.t).toLocaleDateString('es')+'</td><td>'+timeTxt(r.t)+'</td><td><b>'+fmt(r.v)+'</b></td><td>'+MLABEL[r.m]+'</td><td>'+status(r).label+'</td><td>'+esc([...(r.g||[]).map(k=>TLABEL[k]),r.n].filter(Boolean).join(' · '))+'</td></tr>';});
    h+='</table>';
  }
  const log=allEntries().filter(x=>x.y!=='g'&&x.x.t>=Date.now()-14*DAY);
  if(log.length){
    h+='<h2>Comidas y medicinas · 14 días</h2><table><tr><th>Fecha</th><th>Hora</th><th>Qué</th><th>Cantidad</th><th>Nota</th></tr>';
    log.forEach(({y,x})=>{h+='<tr><td>'+new Date(x.t).toLocaleDateString('es')+'</td><td>'+timeTxt(x.t)+'</td><td>'+esc(y==='c'?MEALLABEL[x.k]:x.name)+'</td><td>'+esc(y==='c'?(x.c!=null?fmtNum(x.c)+' g carbs':''):doseTxt(x))+'</td><td>'+esc(y==='c'?x.d:x.n)+'</td></tr>';});
    h+='</table>';
  }
  h+='<p style="margin-top:6mm;font-size:9pt">Generado con Mi Azúcar. Esta app ayuda a llevar el registro; no reemplaza la indicación médica.</p>';
  $('#report').innerHTML=h;
}
$('#printReport').addEventListener('click',()=>{buildReport();window.print();});
window.addEventListener('beforeprint',buildReport);

/* Respaldo */
$('#backupBtn').addEventListener('click',()=>{
  if(state.example&&!state.meds.length&&!state.reminders.length){$('#backupMsg').textContent='Todavía no tienes datos propios para respaldar.';return;}
  const ex=state.example;
  downloadFile('mi-azucar-respaldo-'+stamp()+'.json',JSON.stringify({app:'mi-azucar',version:2,exported:Date.now(),
    readings:ex?[]:state.readings,meals:ex?[]:state.meals,doses:ex?[]:state.doses,meds:state.meds,reminders:state.reminders,settings:state.settings},null,1),'application/json');
  const n=ex?0:state.readings.length+state.meals.length+state.doses.length;
  $('#backupMsg').textContent='Respaldo descargado ('+n+' registros, '+state.meds.length+' medicinas). Guárdalo en un lugar seguro.';
});
$('#restoreBtn').addEventListener('click',()=>$('#restoreFile').click());
$('#restoreFile').addEventListener('change',async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value='';
  if(!f) return;
  try{
    if(f.size>5e6) throw new Error('big');
    const o=JSON.parse(await f.text());
    const src=Array.isArray(o)?{readings:o}:(o&&typeof o==='object'?o:{});
    const inc={readings:cleanList(src.readings,cleanReading),meals:cleanList(src.meals,cleanMeal),doses:cleanList(src.doses,cleanDose),
      meds:cleanList(src.meds,cleanMed),reminders:cleanList(src.reminders,cleanReminder)};
    const logs=inc.readings.length+inc.meals.length+inc.doses.length;
    if(!logs&&!inc.meds.length&&!inc.reminders.length) throw new Error('empty');
    const hadOwn=!state.example&&hasLogs();
    if(logs) leaveExample();
    let added=0,dup=0;
    Object.keys(inc).forEach(k=>{
      const ids=new Set(state[k].map(r=>r.id));
      inc[k].forEach(r=>{if(ids.has(r.id)){dup++;return;}state[k].push(r);ids.add(r.id);if(TYPES.g===k||TYPES.c===k||TYPES.m===k) added++;});
    });
    // En un dispositivo nuevo (sin datos propios) también se recuperan las metas y preferencias
    if(!hadOwn&&src.settings&&typeof src.settings==='object') state.settings=cleanSettings(src.settings);
    save();applySettings();render();
    $('#backupMsg').textContent='Listo: se agregaron '+added+' registros'+(inc.meds.length?' y tus medicinas':'')+(dup?' ('+dup+' ya estaban).':'.');
  }catch(x){$('#backupMsg').textContent='Ese archivo no parece un respaldo de Mi Azúcar.';}
});

function showWipeConfirm(){
  const box=$('#wipeBox');
  box.innerHTML='<p style="margin:0 0 10px;font-weight:700">¿Seguro? Esto borra tus mediciones, comidas, medicinas y recordatorios, y no se puede deshacer. Si quieres, descarga antes un respaldo.</p><div class="chips"><button class="btn btn-danger btn-sm" id="wipeYes">Sí, borrar todo</button><button class="btn btn-ghost btn-sm" id="wipeNo">Cancelar</button></div>';
  $('#wipeYes').onclick=()=>{
    Object.assign(state,{readings:[],meals:[],doses:[],meds:[],reminders:[],timers:[],example:false});save();
    render();resetWipe();toast('Se borró todo tu registro.');
  };
  $('#wipeNo').onclick=resetWipe;
}
function resetWipe(){$('#wipeBox').innerHTML='<button class="btn btn-danger btn-sm" id="wipeBtn">Borrar todo mi registro</button>';$('#wipeBtn').addEventListener('click',showWipeConfirm);}
$('#wipeBtn').addEventListener('click',showWipeConfirm);

/* ---------- hoja de registro ---------- */
let entryType='g',selMoment='antes',selTags=[],selMeal='comida',selMed='otro',doseKind='pastilla',remind2h=true,editingId=null,lastFocus=null;
function localDT(t){const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes())}
const chipBtn=(attr,k,label,on)=>'<button type="button" class="chip" '+attr+'="'+esc(k)+'" aria-pressed="'+on+'">'+label+'</button>';
function renderMomentChips(){$('#momentChips').innerHTML=MOMENTS.map(m=>chipBtn('data-m',m.k,m.label,m.k===selMoment)).join('');}
function renderTagChips(){$('#tagChips').innerHTML=TAGS.map(t=>chipBtn('data-tag',t.k,t.label,selTags.includes(t.k))).join('');}
function renderMealChips(){$('#mealChips').innerHTML=MEALS.map(m=>chipBtn('data-meal',m.k,m.label,m.k===selMeal)).join('');}
$('#carbPicks').innerHTML=CARB_PICKS.map(p=>'<button type="button" class="chip" data-carb="'+p.g+'">+'+p.g+' g · '+p.l+'</button>').join('');
function renderMedChips(){
  $('#medChips').innerHTML=state.meds.map(m=>chipBtn('data-med',m.id,esc(m.name)+(doseTxt(m)?' · '+esc(doseTxt(m)):''),m.id===selMed)).join('')+chipBtn('data-med','otro','Otra',selMed==='otro');
  $('#medOther').hidden=selMed!=='otro';
  $('#medSetupLink').hidden=state.meds.length>0||!!editingId;
}
function renderDoseKind(){$('#doseKind').innerHTML=MED_KINDS.map(k=>'<button type="button" data-dkind="'+k.k+'" aria-pressed="'+(k.k===doseKind)+'">'+k.label+'</button>').join('');}
function fillFromMed(id){
  const md=state.meds.find(m=>m.id===id);if(!md) return;
  $('#doseName').value=md.name;doseKind=md.kind;
  $('#doseAmount').value=md.dose!=null?md.dose:'';$('#doseUnit').value=md.unit;
}
function nextMedId(){
  const p=todayPlan().filter(i=>i.y==='d'&&!i.done);
  const now=Date.now();
  const due=p.filter(i=>i.at<=now+HOUR);
  return (due.length?due[due.length-1]:p[0]||{med:state.meds[0]}).med.id;
}
const TITLES={g:['Nueva medición','Editar medición'],c:['Nueva comida','Editar comida'],m:['Nueva medicina','Editar toma']};
function setEntryType(y){
  entryType=y;
  $$('#entryType [data-type]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.type===y)));
  $$('#entryForm [data-panel]').forEach(p=>{p.hidden=p.dataset.panel!==y;});
  $('#sheetTitle').textContent=TITLES[y][editingId?1:0];
  $('#entryNoteLab').textContent=y==='c'?'¿Qué comiste? (opcional)':'Nota (opcional)';
  $('#entryNote').placeholder=y==='c'?'Ej. pollo con arroz y ensalada':y==='m'?'Ej. con el desayuno':'Ej. cené tarde, caminé';
  $('#entryErr').hidden=true;
}
function openEntry(y,r,opts){
  opts=opts||{};
  lastFocus=document.activeElement;
  editingId=r?r.id:null;
  y=TYPES[y]?y:'g';
  // glucosa
  selMoment=y==='g'&&r?r.m:(opts.m||guessMoment());selTags=y==='g'&&r?(r.g||[]).slice():[];
  $('#entryValue').value=y==='g'&&r?fmt(r.v):'';
  // comida
  selMeal=y==='c'&&r?r.k:guessMeal();
  $('#mealCarbs').value=y==='c'&&r&&r.c!=null?fmtNum(r.c):'';
  remind2h=!r;$('#remind2h').setAttribute('aria-checked',String(remind2h));$('#remind2h').closest('.switch').hidden=!!r;
  // medicina
  if(y==='m'&&r){
    selMed=r.med&&state.meds.some(m=>m.id===r.med)?r.med:'otro';
    $('#doseName').value=r.name;doseKind=r.kind;$('#doseAmount').value=r.dose!=null?r.dose:'';$('#doseUnit').value=r.unit;
  }else{
    selMed=opts.med||(state.meds.length?nextMedId():'otro');
    $('#doseName').value='';doseKind='pastilla';$('#doseAmount').value='';$('#doseUnit').value='mg';
    if(selMed!=='otro') fillFromMed(selMed);
  }
  $('#entryNote').value=r?(y==='c'?r.d:r.n)||'':'';
  $('#entryTime').value=localDT(r?r.t:Date.now());
  $('#entryTime').max=localDT(Date.now()+60000);
  $('#entryType').hidden=!!r;
  $('#entrySubmit').textContent=r?'Guardar cambios':'Guardar';
  $('#entryDelete').hidden=!r;
  $('#entryLive').innerHTML='';
  renderMomentChips();renderTagChips();renderMealChips();renderMedChips();renderDoseKind();
  setEntryType(y);
  $('#overlay').classList.add('open');document.body.style.overflow='hidden';
  updateLive();
  setTimeout(()=>{const f={g:'#entryValue',c:'#mealCarbs',m:selMed==='otro'?'#doseName':'#doseAmount'}[y];$(f).focus();},60);
}
function closeEntry(){$('#overlay').classList.remove('open');document.body.style.overflow='';editingId=null;if(lastFocus&&lastFocus.focus) lastFocus.focus();}
$$('[data-open-entry]').forEach(b=>b.addEventListener('click',()=>openEntry(b.dataset.openEntry||'g')));
$('#closeSheet').addEventListener('click',closeEntry);
$('#overlay').addEventListener('click',e=>{if(e.target.id==='overlay') closeEntry();});
document.addEventListener('keydown',e=>{
  if(!$('#overlay').classList.contains('open')) return;
  if(e.key==='Escape') closeEntry();
  if(e.key==='Tab'){ // mantener el foco dentro de la hoja
    const f=$$('#entryForm button,#entryForm input,#entryForm a').filter(x=>x.offsetParent!==null);
    const first=f[0],last=f[f.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  }
});
$('#entryType').addEventListener('click',e=>{const b=e.target.closest('[data-type]');if(!b) return;setEntryType(b.dataset.type);});
$('#momentChips').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(!b) return;selMoment=b.dataset.m;renderMomentChips();updateLive();});
$('#tagChips').addEventListener('click',e=>{const b=e.target.closest('[data-tag]');if(!b) return;const k=b.dataset.tag;selTags=selTags.includes(k)?selTags.filter(x=>x!==k):[...selTags,k];b.setAttribute('aria-pressed',String(selTags.includes(k)));});
$('#mealChips').addEventListener('click',e=>{const b=e.target.closest('[data-meal]');if(!b) return;selMeal=b.dataset.meal;renderMealChips();});
$('#carbPicks').addEventListener('click',e=>{
  const b=e.target.closest('[data-carb]');if(!b) return;
  const cur=num($('#mealCarbs').value,0,500)||0;
  $('#mealCarbs').value=fmtNum(Math.min(500,cur+Number(b.dataset.carb)));
});
$$('[data-cstep]').forEach(b=>b.addEventListener('click',()=>{
  const cur=num($('#mealCarbs').value,0,500)||0;
  $('#mealCarbs').value=fmtNum(Math.max(0,Math.min(500,cur+Number(b.dataset.cstep))));
}));
$('#remind2h').addEventListener('click',()=>{remind2h=!remind2h;$('#remind2h').setAttribute('aria-checked',String(remind2h));});
$('#medChips').addEventListener('click',e=>{
  const b=e.target.closest('[data-med]');if(!b) return;
  selMed=b.dataset.med;
  if(selMed==='otro'){$('#doseName').value='';$('#doseAmount').value='';$('#doseUnit').value=MED_KINDS.find(k=>k.k===doseKind).unit;}
  else fillFromMed(selMed);
  renderMedChips();renderDoseKind();
});
$('#doseKind').addEventListener('click',e=>{
  const b=e.target.closest('[data-dkind]');if(!b) return;
  const prevUnit=MED_KINDS.find(k=>k.k===doseKind).unit;
  doseKind=b.dataset.dkind;renderDoseKind();
  const u=$('#doseUnit');if(!u.value.trim()||u.value.trim()===prevUnit) u.value=MED_KINDS.find(k=>k.k===doseKind).unit;
});
function parseVal(){const n=parseFloat(String($('#entryValue').value).replace(',','.'));return isFinite(n)?n:null}
function updateLive(){
  const n=parseVal();const el=$('#entryLive');
  if(n===null){el.innerHTML='';return;}
  const mg=toMg(n);
  if(mg<20||mg>600){el.innerHTML='';return;}
  const st=status({v:mg,m:selMoment});
  el.innerHTML='<span class="status '+st.k+'">'+st.label+'</span>';
}
$('#entryValue').addEventListener('input',()=>{$('#entryErr').hidden=true;updateLive();});
$$('[data-step]').forEach(b=>b.addEventListener('click',()=>{
  const n=parseVal();const step=isMmol()?0.1:1;
  let v=(n===null?(isMmol()?6:110):n)+Number(b.dataset.step)*step;
  v=Math.max(0,v);$('#entryValue').value=isMmol()?v.toFixed(1):String(Math.round(v));updateLive();
}));
$('#entryForm').addEventListener('submit',e=>{
  e.preventDefault();
  const err=$('#entryErr');
  const fail=(msg,focus)=>{err.textContent=msg;err.hidden=false;if(focus) $(focus).focus();};
  let t=Date.now();const tv=$('#entryTime').value;
  if(tv){const p=new Date(tv).getTime();if(isFinite(p)) t=p;}
  if(t>Date.now()+5*MIN) return fail('La fecha y hora no pueden estar en el futuro.');
  const wasEdit=!!editingId,id=editingId||uid(),note=$('#entryNote').value.trim().slice(0,120);
  let msg;
  if(entryType==='g'){
    const n=parseVal();
    if(n===null) return fail('Escribe el número que marcó tu glucómetro.','#entryValue');
    const mg=toMg(n);
    if(mg<20||mg>600) return fail(isMmol()?'Revisa el número: debe estar entre 1.1 y 33.3 mmol/L.':'Revisa el número: debe estar entre 20 y 600 mg/dL.','#entryValue');
    const r={id,t,v:Math.round(mg*10)/10,m:selMoment,n:note,g:selTags.slice()};
    upsertEntry('g',r);
    if(!wasEdit&&isLow(status(r))&&t>Date.now()-15*MIN){
      addTimer('low',t,t+15*MIN,selMoment);render();
      msg='Medición guardada. Vuelve a medirte en 15 minutos.';
    }else msg=wasEdit?'Cambios guardados':'Medición guardada';
  }else if(entryType==='c'){
    const raw=$('#mealCarbs').value.trim();const c=num(raw,0,500);
    if(raw&&c===null) return fail('Revisa los carbohidratos: entre 0 y 500 g.','#mealCarbs');
    upsertEntry('c',{id,t,k:selMeal,c,d:note});
    if(!wasEdit&&remind2h&&t>Date.now()-2*HOUR){
      addTimer('meal',t,t+2*HOUR,'despues');render();
      msg='Comida guardada. Te toca medirte a las '+timeTxt(t+2*HOUR)+'.';
    }else msg=wasEdit?'Cambios guardados':'Comida guardada';
  }else{
    const md=selMed!=='otro'?state.meds.find(m=>m.id===selMed):null;
    const name=md?md.name:$('#doseName').value.trim().slice(0,60);
    if(!name) return fail('Escribe el nombre de la medicina.','#doseName');
    const raw=$('#doseAmount').value.trim();const dose=num(raw,0,10000);
    if(raw&&dose===null) return fail('Revisa la dosis.','#doseAmount');
    upsertEntry('m',{id,t,med:md?md.id:'',name,kind:md?md.kind:doseKind,dose,unit:$('#doseUnit').value.trim().slice(0,20),n:note});
    msg=wasEdit?'Cambios guardados':name+' registrada';
  }
  closeEntry();
  if(!wasEdit){
    if(location.hash&&location.hash!=='#hoy') location.hash='hoy';
    window.scrollTo({top:0,behavior:'smooth'});
  }
  toast(msg);
});
$('#entryDelete').addEventListener('click',()=>{const id=editingId;closeEntry();removeEntry(id);});

/* ---------- clics en listas ---------- */
document.addEventListener('click',e=>{
  const d=e.target.closest('[data-del]');if(d){removeEntry(d.dataset.del);return;}
  const ed=e.target.closest('[data-edit]');
  if(ed){
    if(state.example){toast(EX_MSG);return;}
    const f=findEntry(ed.dataset.edit);if(f) openEntry(f.y,f.x);return;
  }
  const tk=e.target.closest('[data-take]');if(tk){takeMed(tk.dataset.take);return;}
  const ms=e.target.closest('[data-measure]');if(ms){openEntry('g',null,{m:ms.dataset.measure});return;}
  const me=e.target.closest('[data-med-edit]');if(me){const md=state.meds.find(m=>m.id===me.dataset.medEdit);if(md) openMedForm(md);return;}
  const rd=e.target.closest('[data-rem-del]');
  if(rd){
    const old=state.reminders.find(r=>r.id===rd.dataset.remDel);
    state.reminders=state.reminders.filter(r=>r.id!==rd.dataset.remDel);save();render();
    if(old) toast('Recordatorio quitado',()=>{state.reminders.push(old);save();render();});
    return;
  }
  if(e.target.id==='histMore'){histLimit+=150;renderHistory();}
});
$('#rangeChips').addEventListener('click',e=>{const b=e.target.closest('[data-range]');if(!b) return;rangeDays=Number(b.dataset.range);$$('#rangeChips .chip').forEach(c=>c.setAttribute('aria-pressed',String(c===b)));renderMoments();renderInsights();});
$('#histFilter').innerHTML='<option value="todos">Todo</option><option value="g">Solo glucosa</option>'+
  MOMENTS.map(m=>'<option value="g:'+m.k+'">Glucosa · '+m.label+'</option>').join('')+
  '<option value="c">Comidas</option><option value="m">Medicinas e insulina</option>';
$('#histFilter').addEventListener('change',e=>{histFilter=e.target.value;histLimit=150;renderHistory();});

/* ---------- aviso ---------- */
let toastTimer=null,undoFn=null;
function toast(msg,undo){
  undoFn=typeof undo==='function'?undo:null;
  $('#toastTxt').textContent=msg;$('#toastUndo').hidden=!undoFn;$('#toast').classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(hideToast,undoFn?6000:3500);
}
function hideToast(){$('#toast').classList.remove('show');undoFn=null;}
$('#toastUndo').addEventListener('click',()=>{const f=undoFn;hideToast();if(f) f();});

/* ---------- navegación ---------- */
const VIEWS=['hoy','historial','aprende','aliados','ajustes'];
const ANCHORS={anunciate:'aliados',medicinas:'ajustes',recordatorios:'ajustes'};
const ACTIONS={registrar:'g',comida:'c',medicina:'m'};
function route(){
  const v=(location.hash||'#hoy').slice(1);
  if(ACTIONS[v]){history.replaceState(null,'','#hoy');route();openEntry(ACTIONS[v]);return;}
  const view=VIEWS.includes(v)?v:(ANCHORS[v]||'hoy');
  VIEWS.forEach(k=>{$('#view-'+k).hidden=k!==view;});
  if(ANCHORS[v]) setTimeout(()=>$('#'+v).scrollIntoView({behavior:'smooth'}),50);
  $$('[data-nav]').forEach(a=>{if(a.dataset.nav===view) a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
}
window.addEventListener('hashchange',()=>{const v=location.hash.slice(1);if($('#overlay').classList.contains('open')&&!ACTIONS[v]) closeEntry();route();if(!ANCHORS[v]) window.scrollTo(0,0);});

/* ---------- Aprende ---------- */
const ICO={
  drop:'<path d="M12 3c3.3 4.2 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.7-6.8 6-11Z"/>',
  alert:'<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17h.01"/>',
  hand:'<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1a5 5 0 0 1-4.2-2.3L3.5 14a1.5 1.5 0 0 1 2.5-1.6L8 15"/>',
  plate:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 12h9"/>',
  bread:'<path d="M5 11a4 4 0 0 1 3-7h8a4 4 0 0 1 3 7v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/>',
  walk:'<circle cx="13" cy="4" r="2"/><path d="M10 22l2-7 3 3v4M8 12l2-4 4 1 2 4 3 1"/>',
  chart:'<path d="M4 19V5M4 19h16M8 15l3-4 3 2 5-6"/>',
  phone:'<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2"/>',
  foot:'<path d="M8 21c-2 0-3-2-3-5 0-4 1-7 3-9s4-1 4 2-1 4-1 7 1 5-3 5Z"/><circle cx="15" cy="5" r="1.4"/><circle cx="18" cy="8" r="1.2"/><circle cx="19.5" cy="11.5" r="1"/>',
  moon:'<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  pill:'<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-45 12 12)"/><path d="m8.5 8.5 7 7"/>',
  syringe:'<path d="m18 2 4 4M17 7l3-3M19 9 8.7 19.3a2 2 0 0 1-2.8 0l-1.2-1.2a2 2 0 0 1 0-2.8L15 5M9 11l4 4M5 19l-3 3M14 4l6 6"/>'
};
const svgI=k=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICO[k]+'</svg>';
const LEARN=[
  {i:'alert',urgent:true,t:'Si tu azúcar está baja',s:'La regla 15-15',b:'<p>Un bajón (menos de 70 mg/dL) puede dar <b>temblor, sudor, mareo, hambre, latidos rápidos o confusión</b>.</p><ul><li>Come o toma <b>15 g de azúcar rápida</b>: ½ taza de jugo o refresco normal, 1 cucharada de azúcar o miel, o 3–4 tabletas de glucosa.</li><li>Espera <b>15 minutos</b> y vuelve a medirte. Mi Azúcar te lo recuerda.</li><li>Si sigues abajo de 70, repite.</li><li>Cuando suba, come algo si tu siguiente comida tarda más de una hora.</li></ul><p><b>Si la persona no puede tragar o pierde el conocimiento, llama al 911.</b></p>'},
  {i:'hand',t:'Cómo medirte bien',s:'Para que el número sea confiable',b:'<ul><li>Lávate las manos con agua y jabón, y sécalas bien. Restos de comida en los dedos pueden subir el resultado.</li><li>Pica a un lado de la yema del dedo: duele menos.</li><li>Revisa que las tiras no estén vencidas y guárdalas bien cerradas.</li><li>Anota el resultado enseguida en Mi Azúcar, con el momento del día.</li></ul>'},
  {i:'plate',t:'El método del plato',s:'Una forma fácil de servir tu comida',b:'<p>Usa un plato de unos 23 cm (9 pulgadas):</p><ul><li><b>La mitad:</b> verduras sin almidón, como lechuga, brócoli, nopales, calabacitas o jitomate.</li><li><b>Un cuarto:</b> proteína, como pollo, pescado, huevo o frijoles.</li><li><b>Un cuarto:</b> carbohidratos, como tortilla, arroz, papa o fruta.</li><li>Para tomar: agua o bebidas sin azúcar.</li></ul>'},
  {i:'bread',t:'Cuenta tus carbohidratos',s:'Lo que más sube el azúcar',b:'<p>Los carbohidratos (tortilla, pan, arroz, pasta, papa, fruta, leche, dulces y refrescos) son lo que más sube la glucosa. Una forma sencilla de contarlos es por <b>porciones de unos 15 g</b>:</p><ul><li>1 tortilla de maíz o 1 rebanada de pan.</li><li>⅓ de taza de arroz o pasta ya cocidos.</li><li>1 fruta chica, o 1 taza de melón o papaya en cubos.</li><li>½ taza de frijoles cocidos.</li></ul><p>Registra tus comidas y mídete <b>antes y 2 horas después</b> de comer: en Historial verás cuánto te sube. Tu médico o nutriólogo te dirá cuántos carbohidratos te convienen en cada comida.</p>'},
  {i:'walk',t:'Muévete un poco cada día',s:'Caminar también cuenta',b:'<p>Se recomienda juntar al menos <b>150 minutos a la semana</b> de actividad moderada, por ejemplo 30 minutos, 5 días.</p><ul><li>Una caminata de 10 a 15 minutos después de comer ayuda a bajar el azúcar.</li><li>Si usas insulina u otras medicinas que bajan el azúcar, mídete antes de hacer ejercicio y lleva algo dulce contigo.</li></ul>'},
  {i:'chart',t:'¿Qué es la A1c?',s:'Tu promedio de 2 a 3 meses',b:'<p>Es un análisis de sangre que muestra cómo ha estado tu azúcar en los últimos 2 a 3 meses. Para muchos adultos con diabetes, la meta común es <b>menos de 7%</b>, pero tu médico te dirá cuál es la tuya.</p><p>En <b>Historial</b> verás una A1c estimada con tus mediciones. Es una guía, no sustituye el análisis de laboratorio.</p>'},
  {i:'pill',t:'Tus medicinas',s:'Tomarlas bien hace la diferencia',b:'<ul><li>Tómalas a la misma hora todos los días. Agrégalas en <b>Ajustes → Mis medicinas</b> con su horario y Mi Azúcar te las recuerda.</li><li>No dejes de tomarlas ni cambies la dosis sin hablar con tu médico, aunque te sientas bien.</li><li>Márcalas como tomadas: en el reporte para tu médico verás qué tan seguido las tomas a tiempo.</li></ul>'},
  {i:'syringe',t:'Insulina: lo básico',s:'Para usarla con seguridad',b:'<ul><li>Usa la dosis que te indicó tu médico. No la cambies por tu cuenta.</li><li>Cambia el lugar donde te inyectas (abdomen, muslos, brazos) para evitar bolitas bajo la piel.</li><li>La insulina sin abrir va en el refrigerador, nunca en el congelador. Revisa en el instructivo cuántos días dura ya abierta.</li><li>Pregunta a tu médico qué hacer si te saltas una comida o te enfermas.</li><li>Lleva siempre algo dulce contigo por si te baja el azúcar.</li><li>Registra cada dosis en Mi Azúcar: así tu médico puede ajustar mejor tu tratamiento.</li></ul>'},
  {i:'moon',t:'Duerme bien',s:'El descanso también cuenta',b:'<ul><li>Dormir poco puede subir tu azúcar al día siguiente.</li><li>Intenta dormir de 7 a 9 horas, con horarios parecidos cada día.</li><li>Medirte antes de dormir ayuda a evitar bajones durante la noche.</li></ul>'},
  {i:'foot',t:'Cuida tus pies',s:'Revísalos todos los días',b:'<ul><li>Busca cortadas, ampollas, enrojecimiento o hinchazón.</li><li>Usa calzado cómodo y calcetines secos. No camines descalzo.</li><li>Si una herida no sana en unos días, avisa a tu médico.</li></ul>'},
  {i:'phone',urgent:true,t:'Cuándo llamar al médico',s:'Señales que no hay que dejar pasar',b:'<ul><li>Bajones seguidos, o uno que no se compone con la regla 15-15.</li><li>Azúcar mayor de 250 mg/dL en varias mediciones seguidas.</li><li>Mucha sed, orinar muy seguido, vómito, dolor de estómago o respiración rápida.</li></ul><p><b>Emergencia: confusión, desmayo o dificultad para respirar. Llama al 911.</b></p>'}
];
function renderLearn(){
  $('#learnList').innerHTML=LEARN.map(l=>'<details class="learn'+(l.urgent?' urgent':'')+'"><summary><span class="tip-ico">'+svgI(l.i)+'</span><span><span class="st">'+l.t+'</span><br><span class="ss">'+l.s+'</span></span><svg class="chev" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div class="body">'+l.b+'</div></details>').join('');
}
function renderTip(){
  const idx=Math.floor(startOfDay(Date.now())/DAY)%LEARN.length;const l=LEARN[idx];
  const plain=l.b.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
  const short=plain.length>130?plain.slice(0,plain.lastIndexOf(' ',128))+'…':plain;
  $('#tipToday').innerHTML='<span class="tip-ico">'+svgI(l.i)+'</span><div><div class="eyebrow" style="margin:0">Consejo del día</div><p class="t">'+l.t+'</p><p class="muted small">'+esc(short)+'</p><a href="#aprende">Leer completo →</a></div>';
}

/* ---------- Negocios aliados (ejemplos) ---------- */
const ALLY_CATS=['Todos','Farmacia','Laboratorio','Nutrición','Ejercicio','Calzado','Comida'];
const ALLIES=[
  {n:'Farmacia La Salud',c:'Farmacia',o:'10% de descuento en tiras reactivas',m:'Muestra la app en caja. Entrega a domicilio sin costo en compras mayores a $300.',col:'#0B8F61',ini:'LS',plan:'Premium'},
  {n:'Laboratorio Clínico Central',c:'Laboratorio',o:'Prueba de A1c a precio especial',m:'Resultados el mismo día. Sin cita de lunes a sábado, de 7 a 11 am.',col:'#2347E6',ini:'LC',plan:'Destacado'},
  {n:'Nutrición Vital',c:'Nutrición',o:'Primera consulta con 20% de descuento',m:'Planes de alimentación para personas con diabetes. Consulta en persona o en línea.',col:'#C2410C',ini:'NV',plan:'Destacado'},
  {n:'Club Camina Conmigo',c:'Ejercicio',o:'Caminatas gratis los sábados, 8 am',m:'Grupo para todas las edades, con instructor. Salida desde el parque central.',col:'#7C3AED',ini:'CC',plan:'Básico'},
  {n:'Zapatería Paso Firme',c:'Calzado',o:'Calzado especial para pie diabético',m:'Asesoría gratis para elegir tu talla. 15% de descuento con la app.',col:'#0E7490',ini:'PF',plan:'Básico'},
  {n:'Cocina Ligera',c:'Comida',o:'Menú del día bajo en azúcar',m:'Comida casera con porciones medidas. Pedidos por teléfono.',col:'#B91C5C',ini:'CL',plan:'Básico'}
];
let allyCat='Todos';
function allyHTML(a,compact){
  return '<article class="card ally"><div class="ally-logo" style="background:'+a.col+'" aria-hidden="true">'+a.ini+'</div><div><div class="tags"><span class="tag">Patrocinado</span><span class="tag">Ejemplo</span></div><h3>'+esc(a.n)+'</h3><div class="cat">'+esc(a.c)+'</div><div class="offer">'+esc(a.o)+'</div>'+(compact?'':'<p class="more">'+esc(a.m)+'</p>')+'</div></article>';
}
function renderAllies(){
  $('#allyChips').innerHTML=ALLY_CATS.map(c=>'<button class="chip" data-cat="'+c+'" aria-pressed="'+(c===allyCat)+'">'+c+'</button>').join('');
  const order={Premium:0,Destacado:1,'Básico':2};
  const list=ALLIES.filter(a=>allyCat==='Todos'||a.c===allyCat).sort((a,b)=>order[a.plan]-order[b.plan]);
  $('#allyList').innerHTML=list.length?list.map(a=>allyHTML(a,false)).join(''):'<p class="empty">Pronto habrá negocios en esta categoría.</p>';
  const idx=Math.floor(startOfDay(Date.now())/DAY)%ALLIES.length;
  $('#featuredAlly').innerHTML='<div class="day-h" style="margin:4px 4px 8px">Aliado destacado <a href="#aliados" style="color:var(--accent);font-weight:700;text-decoration:none;font-size:.9rem">Ver todos →</a></div>'+allyHTML(ALLIES[idx],true);
}
$('#allyChips').addEventListener('click',e=>{const b=e.target.closest('[data-cat]');if(!b) return;allyCat=b.dataset.cat;renderAllies();});
const PLANS=[
  {n:'Básico',p:15,f:['Aparece en Negocios aliados','Tu oferta y datos de contacto']},
  {n:'Destacado',p:35,hot:true,f:['Todo lo del Básico','Arriba de la lista','Aliado destacado en la pantalla de inicio, algunos días al mes']},
  {n:'Premium',p:75,f:['Todo lo del Destacado','Primer lugar de tu categoría','Consejo patrocinado en Aprende']}
];
$('#plans').innerHTML=PLANS.map(p=>'<div class="plan'+(p.hot?' hot':'')+'">'+(p.hot?'<span class="badge-hot">Más elegido</span>':'')+'<span class="pn">'+p.n+'</span><span class="pp">$'+p.p+'<small> /mes</small></span><ul>'+p.f.map(x=>'<li>'+x+'</li>').join('')+'</ul></div>').join('');

/* ---------- Solicitudes de negocios ---------- */
function leadText(l){return 'Hola, me interesa anunciar mi negocio en Mi Azúcar.\nNegocio: '+l.biz+'\nContacto: '+l.contact+'\nPlan: '+l.plan+(l.msg?'\nMensaje: '+l.msg:'');}
$('#leadForm').addEventListener('submit',e=>{
  e.preventDefault();
  const l={biz:$('#leadBiz').value.trim(),contact:$('#leadContact').value.trim(),plan:$('#leadPlan').value,msg:$('#leadMsg').value.trim()};
  const err=$('#leadErr');
  if(!l.biz||!l.contact){err.textContent='Escribe el nombre del negocio y un teléfono o correo.';err.hidden=false;return;}
  err.hidden=true;
  const txt=leadText(l);
  let btns='';
  if(CONTACT.whatsapp) btns+='<a class="btn btn-primary btn-sm" target="_blank" rel="noopener" href="https://wa.me/'+encodeURIComponent(CONTACT.whatsapp.replace(/\D/g,''))+'?text='+encodeURIComponent(txt)+'">Enviar por WhatsApp</a>';
  if(CONTACT.email) btns+='<a class="btn btn-ghost btn-sm" href="mailto:'+encodeURIComponent(CONTACT.email)+'?subject='+encodeURIComponent('Anunciarme en Mi Azúcar')+'&body='+encodeURIComponent(txt)+'">Enviar por correo</a>';
  $('#leadResult').innerHTML='<div class="stack" style="gap:8px"><p style="margin:0"><b>'+(btns?'Tu mensaje está listo. Envíalo con un toque:':'Copia este mensaje y envíalo para recibir información:')+'</b></p><div class="copy-box">'+esc(txt)+'</div>'+btns+'<button type="button" class="btn btn-ghost btn-sm" id="leadCopy">Copiar mensaje</button></div>';
  $('#leadCopy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(txt);$('#leadCopy').textContent='Copiado';}catch(x){$('#leadCopy').textContent='Selecciona el texto y cópialo';}});
});

/* ---------- instalar como app (PWA) ---------- */
let installEvt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;$('#installBtn').hidden=false;});
$('#installBtn').addEventListener('click',async()=>{if(!installEvt) return;installEvt.prompt();try{await installEvt.userChoice;}catch(x){}installEvt=null;$('#installBtn').hidden=true;});
window.addEventListener('appinstalled',()=>{$('#installBtn').hidden=true;toast('¡Listo! Mi Azúcar quedó instalada.');});
if('serviceWorker' in navigator&&location.protocol.startsWith('http')){
  window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}

/* ---------- sincronizar entre pestañas ---------- */
window.addEventListener('storage',e=>{if(e.key===LS_KEY){load();applySettings();render();}});

/* ---------- inicio ---------- */
load();
applySettings();route();render();renderLearn();renderTip();renderAllies();
setTimeout(checkReminders,1500);
setInterval(()=>{renderHero();renderPlan();checkReminders();},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();checkReminders();}});
})();
