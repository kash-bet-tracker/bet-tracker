import {START,WEEKS,USUAL_SETS,RUN_PLAN,CORE_TARGET,MUSCLES,EXERCISES,DAYS} from './plan.js';
import {BODY} from './body.js';
import {ASSUMED_BW,addDays,weekday,mondayOf,weekOf,validSet,best,liftWeeks,muscleWeeks,isEndurance} from './strength.js';
import * as cloud from './sync.js';

const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const fmtDate=(s,o={day:'numeric',month:'short'})=>new Date(s+'T12:00:00').toLocaleDateString('en-GB',o);
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const n1=n=>String(Math.round(n*10)/10);
const clock=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+':'+pad(m):m)+':'+pad(s%60)};
const pct=v=>Math.abs(v)<.05?'0%':(v>0?'+':'−')+n1(Math.abs(v))+'%';
const dir=v=>v>=.05?'up':v<=-.05?'down':'';

/* ---------- data ---------- */
const KEY='gt_data';
const blank=()=>({v:1,start:START,bw:null,custom:{},days:{},logs:{},runs:[],core:[],endurance:[]});
// A backup or an older save may be missing or have broken parts; keep only what the page can use.
function clean(d){
 const s=blank();if(!d||typeof d!=='object')return s;
 const iso=/^\d{4}-\d\d-\d\d$/,num=x=>x!=null&&x!==''&&Number.isFinite(+x)&&+x>=0?+x:null,obj=x=>x&&typeof x==='object'?x:{};
 // weeks first ran from Friday 25 December; those saves move to the Monday after
 if(iso.test(d.start))s.start=d.start==='2026-12-25'?START:mondayOf(d.start);
 s.bw=num(d.bw)||null;
 for(const[id,e]of Object.entries(obj(d.custom)))if(/^c\w+$/.test(id)&&e&&e.name&&MUSCLES[e.m?.[0]])s.custom[id]={name:String(e.name).slice(0,60),m:e.m.filter(m=>MUSCLES[m]),...(e.timed?{timed:true}:{}),...(num(e.body)?{body:num(e.body)}:{})};
 const known=id=>Object.hasOwn(EXERCISES,id)||Object.hasOwn(s.custom,id);
 for(const[k,l]of Object.entries(obj(d.days)))if(DAYS[k]&&Array.isArray(l))s.days[k]=l.filter(known);
 for(const[k,l]of Object.entries(obj(d.logs)))if(iso.test(k))for(const[id,sets]of Object.entries(obj(l)))
  if(known(id)&&Array.isArray(sets))(s.logs[k]??={})[id]=sets.map(x=>({w:num(x?.w),r:num(x?.r),...(x?.drop?{drop:true}:{})}));
 if(Array.isArray(d.runs))s.runs=d.runs.filter(r=>r&&iso.test(r.date)&&num(r.km)&&num(r.sec)).map((r,i)=>({id:/^\w+$/.test(r.id)?r.id:'r'+i,date:r.date,km:num(r.km),sec:num(r.sec)}));
 if(Array.isArray(d.core))s.core=[...new Set(d.core.filter(x=>iso.test(x)))];
 if(Array.isArray(d.endurance))s.endurance=[...new Set(d.endurance.filter(x=>iso.test(x)))].sort();
 return s;
}
let state=(()=>{try{return clean(JSON.parse(localStorage.getItem(KEY)))}catch(e){return blank()}})();
function store(){
 try{localStorage.setItem(KEY,JSON.stringify(state))}
 catch(e){alertBar('This browser could not save your last change. Download a backup from Settings, then free up some space.')}
}
let pushT;
function save(){store();clearTimeout(pushT);pushT=setTimeout(sync,800)}

// snap is the last version known to match the database, kept so unsent changes survive a closed tab.
const SYNC='gt_sync';
let link=(()=>{try{const l=JSON.parse(localStorage.getItem(SYNC));return{uid:l.uid||null,snap:clean(l.snap)}}catch(e){return{uid:null,snap:blank()}}})();
const storeLink=()=>{try{localStorage.setItem(SYNC,JSON.stringify(link))}catch(e){}};
let user=null,busy=null,again=false,lastPull=0;
const unsent=()=>cloud.changed(clean(state),link.snap);
const typing=()=>!!document.activeElement?.matches('input:not([type=checkbox]),select')||!!$('details[open]')||$('#settings').open;
function sync(){
 if(!user)return Promise.resolve();
 if(busy){again=true;return busy}
 return busy=(async()=>{
  await null; // without this, a sync with nothing to do ends before busy is set, and busy would then never clear
  try{
   if(Date.now()-lastPull>4000&&!typing()){
    const local=clean(state),remote=clean(await cloud.pull()),before=JSON.stringify(state);
    // typed something while waiting: leave this pull and take the next one
    if(JSON.stringify(clean(state))===JSON.stringify(local)&&!typing()){
     state=clean(cloud.merge(local,link.snap,remote));link.snap=remote;lastPull=Date.now();store();storeLink();
     if(JSON.stringify(state)!==before)render();
    }
   }
   const sent=clean(state),keys=cloud.changed(sent,link.snap);
   if(keys.length){await cloud.push(user.id,sent,keys);link.snap=sent;storeLink()}
   status('');
  }catch(e){console.warn('sync',e);status(unsent().length?'Not synced yet. Your changes are saved here and will be sent when you are back online.':'')}
  finally{busy=null;if(again){again=false;clearTimeout(pushT);pushT=setTimeout(sync,200)}}
 })();
}
const status=t=>{const e=$('#sync');e.textContent=t;e.hidden=!t};
function alertBar(t){let e=$('#warn');if(!e){e=document.createElement('p');e.id='warn';e.className='err wrap';$('main').before(e)}e.textContent=t}
// Another tab saved something: pick it up instead of overwriting it.
addEventListener('storage',e=>{if(e.key===KEY){try{state=clean(JSON.parse(e.newValue))}catch(x){return}if(user&&!typing())render()}
 if(e.key===SYNC&&e.newValue)try{const l=JSON.parse(e.newValue);link={uid:l.uid,snap:clean(l.snap)}}catch(x){}});

const lib=()=>({...EXERCISES,...state.custom});
const planFor=wd=>state.days[wd]||DAYS[wd].ex;
const liftsFor=m=>Object.entries(lib()).filter(([,e])=>e.m.includes(m));
const weekDates=w=>Array.from({length:7},(_,i)=>addDays(state.start,(w-1)*7+i));
const nowWeek=()=>Math.max(1,weekOf(state.start,today()));
const lastWeek=()=>Math.max(WEEKS,nowWeek(),...Object.keys(state.logs).map(d=>weekOf(state.start,d)),...state.runs.map(r=>weekOf(state.start,r.date)));
const setText=(ex,b)=>ex.timed?`${b.w?n1(b.w)+' kg for ':''}${b.r} sec`:ex.body?`${b.w?'+'+n1(b.w)+' kg × ':''}${b.r}${b.w?'':' reps'}`:`${n1(b.w)} kg × ${b.r}`;

let week=nowWeek(),day=today(),side='front',runDate=null;
if(day<state.start)day=state.start;

/* ---------- charts ---------- */
const tip=$('#tip');
function showTip(x,y,strong,label){
 tip.replaceChildren(Object.assign(document.createElement('b'),{textContent:strong}),Object.assign(document.createElement('span'),{textContent:label}));
 tip.hidden=false;const r=tip.getBoundingClientRect();
 tip.style.left=Math.min(innerWidth-r.width-8,Math.max(8,x-r.width/2))+'px';tip.style.top=Math.max(8,y-r.height-14)+'px';
}
const hideTip=()=>{tip.hidden=true};
function ticks(lo,hi,n=4){
 const raw=(hi-lo)/n,p=10**Math.floor(Math.log10(raw)),st=[1,2,2.5,5,10].find(m=>m*p>=raw-1e-9)*p,a=Math.floor(lo/st+1e-9)*st,out=[];
 for(let v=a;v<hi+st-1e-9;v+=st)out.push(+v.toFixed(6));return out;
}
const xLabels=(n,x,h,w)=>{const step=w<420&&n>7?Math.ceil(n/6):Math.ceil(n/13);let s='';for(let i=1;i<=n;i+=step)s+=`<text x="${x(i)}" y="${h}" text-anchor="middle">${i===1?'Wk 1':i}</text>`;return s};

function lineChart(el,pts,{h=170,unit,percent,label,detail}){
 const w=el.clientWidth||320,n=lastWeek(),L=44,R=14,T=10,B=26;
 let lo=Math.min(...pts.map(p=>p.v)),hi=Math.max(...pts.map(p=>p.v));
 if(percent){lo=Math.min(lo,0);hi=Math.max(hi,0)}
 const min=percent?5:Math.max(hi*.1,2);if(hi-lo<min){const m=(min-(hi-lo))/2;lo-=percent&&lo>=0?0:m;hi+=percent&&lo>=0?2*m:m}
 const tk=ticks(lo,hi);lo=tk[0];hi=tk.at(-1);
 const x=wk=>L+14+(n>1?(wk-1)/(n-1):.5)*(w-L-R-14),y=v=>T+(hi-v)/(hi-lo)*(h-T-B);
 const val=v=>percent?pct(v):n1(v)+(unit||'');
 el.innerHTML=`<svg height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
 ${tk.map(v=>`<line class="${percent&&v===0?'zero':'grid'}" x1="${L}" x2="${w-R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end">${percent?n1(v).replace('-','−')+'%':n1(v)}</text>`).join('')}
 ${xLabels(n,x,h-4,w)}<line class="cx" y1="${T}" y2="${h-B}"/>
 <path class="ln" d="${pts.map((p,i)=>(i?'L':'M')+x(p.week)+' '+y(p.v)).join('')}"/>
 ${pts.map(p=>`<circle class="pt" r="5" cx="${x(p.week)}" cy="${y(p.v)}"/>`).join('')}</svg>`;
 const cx=$('.cx',el);
 el.onpointermove=e=>{
  const r=el.getBoundingClientRect(),px=e.clientX-r.left,p=pts.reduce((a,b)=>Math.abs(x(b.week)-px)<Math.abs(x(a.week)-px)?b:a);
  cx.setAttribute('x1',x(p.week));cx.setAttribute('x2',x(p.week));cx.style.opacity=.7;
  showTip(r.left+x(p.week),r.top+y(p.v),val(p.v),`Week ${p.week}${detail?', '+detail(p):''}`);
 };
 el.onpointerleave=()=>{cx.style.opacity=0;hideTip()};
}
function runChart(el){
 const w=el.clientWidth||320,h=230,n=lastWeek(),L=40,R=8,T=22,B=26,target=Object.values(DAYS).filter(d=>d.run).length*RUN_PLAN.km;
 const km=Array.from({length:n},(_,i)=>sumRuns(i+1).km),tk=ticks(0,Math.max(target*1.1,...km)),hi=tk.at(-1);
 const slot=(w-L-R)/n,bw=Math.min(28,slot-4),x=wk=>L+(wk-.5)*slot,y=v=>T+(hi-v)/hi*(h-T-B),base=y(0);
 el.innerHTML=`<svg height="${h}" viewBox="0 0 ${w} ${h}" role="group" aria-label="Kilometres run each week">
 ${tk.map(v=>`<line class="${v?'grid':'zero'}" x1="${L}" x2="${w-R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end">${n1(v)}</text>`).join('')}
 <text x="${L-8}" y="11" text-anchor="end">km</text>
 ${km.map((k,i)=>{const X=x(i+1)-bw/2,Y=y(k),r=Math.min(4,base-Y);return `<rect class="hit" tabindex="0" role="button" data-w="${i+1}" aria-label="Week ${i+1}: ${n1(k)} km" x="${x(i+1)-slot/2}" y="${T}" width="${slot}" height="${base-T}"/>${k?`<path class="bar" pointer-events="none" d="M${X} ${base}V${Y+r}q0 ${-r} ${r} ${-r}H${X+bw-r}q${r} 0 ${r} ${r}V${base}Z"/>`:''}`}).join('')}
 <line class="plan" x1="${L}" x2="${w-R}" y1="${y(target)}" y2="${y(target)}" pointer-events="none"/><text x="${w-R}" y="${y(target)-6}" text-anchor="end">Plan: ${target} km</text>
 ${xLabels(n,x,h-4,w)}</svg>`;
 $$('.hit',el).forEach(b=>{
  const wk=+b.dataset.w,s=sumRuns(wk),show=()=>{const r=b.getBoundingClientRect();showTip(r.left+r.width/2,r.top+y(s.km)-T,n1(s.km)+' km',`Week ${wk}${s.km?', '+clock(s.sec/s.km)+' per km':''}`)};
  b.onpointerenter=b.onfocus=show;b.onpointerleave=b.onblur=hideTip;
  b.onclick=()=>{week=wk;render()};b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.onclick()}};
 });
}
function spark(pts){
 if(pts.length<2)return '<svg aria-hidden="true"></svg>';
 const lo=Math.min(...pts.map(p=>p.v)),hi=Math.max(...pts.map(p=>p.v)),a=pts[0].week,b=pts.at(-1).week;
 return `<svg viewBox="0 0 88 26" aria-hidden="true"><path fill="none" stroke="var(--acc)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" d="${pts.map((p,i)=>(i?'L':'M')+(2+(p.week-a)/(b-a)*84).toFixed(1)+' '+(hi===lo?13:3+(hi-p.v)/(hi-lo)*20).toFixed(1)).join('')}"/></svg>`;
}

/* ---------- body ---------- */
// Fibre direction in degrees from upright, for the left and right half of each muscle.
const FIBRE={chest:72,shoulders:14,biceps:4,triceps:4,forearms:8,traps:38,back:48,core:90,glutes:52,quads:7,hamstrings:4,calves:5};
function figure(which,picked){
 const b=BODY[which],mid=which==='front'?362:1086,id=s=>which+'-'+s;
 const paths=(l,a)=>l.map(d=>`<path ${a} d="${d}"/>`).join('');
 // the first number of a path is its x, which tells the half of the body it is on
 const half=d=>+d.match(/-?[\d.]+/)[0]<mid?'l':'r';
 return `<figure class="fig"><svg viewBox="${which==='front'?0:724} 100 724 1270" role="group" aria-label="${which==='front'?'Front':'Back'} of the body">
 <defs>
  <radialGradient id="${id('m')}" cx=".42" cy=".34" r=".8"><stop offset="0" stop-color="var(--mus-a)"/><stop offset=".5" stop-color="var(--mus-b)"/><stop offset="1" stop-color="var(--mus-c)"/></radialGradient>
  <radialGradient id="${id('t')}" cx=".42" cy=".35" r=".8"><stop offset="0" stop-color="var(--tendon)"/><stop offset="1" stop-color="var(--tendon-b)"/></radialGradient>
  ${Object.entries(FIBRE).map(([m,a])=>['l','r'].map(s=>`<pattern id="${id('f-'+m+'-'+s)}" width="9" height="90" patternUnits="userSpaceOnUse" patternTransform="rotate(${s==='l'?a:-a})"><path d="M2 0Q4 22 2 45T2 90" fill="none" stroke="var(--fibre)" stroke-width="1.3" opacity=".32"/><path d="M6.5 0Q5 22 6.5 45T6.5 90" fill="none" stroke="var(--mus-c)" stroke-width="1.6" opacity=".5"/></pattern>`).join('')).join('')}
 </defs>
 <path d="${b.outline}" fill="var(--under)"/>
 ${Object.entries(b.muscles).map(([m,l])=>`<g class="near" data-m="${m}">${paths(l,'')}</g>`).join('')}
 ${Object.values(b.rest).map(l=>paths(l,`fill="url(#${id('t')})"`)).join('')}
 ${Object.entries(b.muscles).map(([m,l])=>`<g class="mus" data-m="${m}" tabindex="0" role="button" aria-pressed="${m===picked}" aria-label="${MUSCLES[m]}">
  ${paths(l,`class="skin" fill="url(#${id('m')})"`)}${l.map(d=>`<path fill="url(#${id('f-'+m+'-'+half(d))})" d="${d}"/>`).join('')}${paths(l,'class="glow"')}</g>`).join('')}
 </svg><figcaption>${which==='front'?'Front':'Back'}</figcaption></figure>`;
}
const CALC='Strength is your estimated one-rep max, worked out from your strongest set each week. Weaker sets and dropsets never lower it. Endurance sessions are left out.';
const enduranceOnly=m=>liftsFor(m).some(([id,ex])=>liftWeeks(state,ex,id,true).length);
function muscleText(pts,m){
 if(!pts.length)return{v:enduranceOnly(m)?'Endurance':'Not logged',c:'mut'};
 if(pts.length<2)return{v:'Week '+pts[0].week+' set',c:'mut'};
 const v=pts.at(-1).v;return{v:pct(v),c:dir(v)};
}
const coreIn=w=>state.core.filter(d=>weekOf(state.start,d)===w).length;
function hero(){
 const w=nowWeek(),d=today()<state.start?state.start:today(),lifts=planFor(weekday(d)).length;
 return `<div class="hero"><a class="pill" href="#workouts" data-today><b>Week ${w}${w<=WEEKS?' of '+WEEKS:''}</b><span>Today: ${DAYS[weekday(d)].title.toLowerCase()}</span></a>
 <h2>See which muscles<br>are getting stronger</h2><p>Tap the body to open the lifts behind each muscle.</p>
 <a class="btn main lg" href="#workouts" data-today>${lifts?'Log today’s workout':'Open workouts'}</a></div>`;
}
function bodyView(picked){
 const stats=Object.fromEntries(Object.keys(MUSCLES).map(m=>[m,muscleWeeks(state,liftsFor(m))]));
 $('#view').innerHTML=`${picked?'':hero()}<div class="frame"><div class="bodyview ${picked?'picked':''}">
 <div class="figs"><div class="switch" role="group" aria-label="Side of the body"><button type="button" data-side="front" aria-pressed="${side==='front'}">Front</button><button type="button" data-side="back" aria-pressed="${side==='back'}">Back</button></div>
 <div class="pair" data-side="${side}">${figure('front',picked)}${figure('back',picked)}</div></div>
 <section>${picked?musclePanel(picked,stats[picked]):`<h2 style="margin-bottom:12px">Strength by muscle</h2>
 ${Object.entries(MUSCLES).map(([m,name])=>{const t=m==='core'&&!stats.core.length?{v:`${coreIn(nowWeek())} of ${CORE_TARGET}`,c:'mut'}:muscleText(stats[m],m);return `<a class="mrow" href="#body/${m}"><b>${name}</b>${spark(stats[m])}<span class="v num ${t.c}">${t.v}</span></a>`}).join('')}`}</section></div></div>`;
 $$('[data-today]').forEach(a=>a.onclick=()=>{week=nowWeek();day=today()<state.start?state.start:today()});
 $$('[data-side]',$('.switch')).forEach(b=>b.onclick=()=>{side=b.dataset.side;$('.pair').dataset.side=side;$$('.switch button').forEach(x=>x.setAttribute('aria-pressed',x===b))});
 $$('.mus,.near').forEach(g=>{
  const m=g.dataset.m,go=()=>{hideTip();location.hash='#body/'+m};
  g.onclick=go;g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}};
  g.onpointermove=e=>{if(e.pointerType==='mouse')showTip(e.clientX,e.clientY,MUSCLES[m],muscleText(stats[m],m).v)};g.onpointerleave=hideTip;
 });
 if(!picked)return;
 const pts=stats[picked],c=$('#mchart');
 if(c)lineChart(c,pts,{h:210,percent:true,label:`${MUSCLES[picked]} strength change by week`});
 $$('[data-lift]').forEach(el=>{const ex=lib()[el.dataset.lift];lineChart(el,liftWeeks(state,ex,el.dataset.lift),{h:140,unit:' kg',label:`${ex.name}, estimated one-rep max by week`,detail:b=>setText(ex,b)})});
}
function musclePanel(m,pts){
 const lifts=liftsFor(m),first=pts[0],last=pts.at(-1),prev=pts.at(-2);
 let head;
 if(!pts.length)head=m==='core'?`<div class="empty">Your plan asks for core at least ${CORE_TARGET} times a week. You have done ${coreIn(nowWeek())} this week. Tick it off on any day in Workouts, or add core lifts there to track their strength.</div>`:enduranceOnly(m)?`<div class="empty">Only endurance sessions so far. They are listed below and don’t count towards strength.</div>`:`<div class="empty">Nothing logged yet. Enter your sets in Workouts and this graph starts with your first week.</div>`;
 else if(!prev)head=`<p class="lead">Week ${first.week} is your starting point. The change shows here after your next week of lifts.</p><div class="chart" id="mchart"></div>`;
 else head=`<p class="big num ${dir(last.v)}">${pct(last.v)}</p><p class="mut">${last.v>=.05?'Stronger':last.v<=-.05?'Weaker':'No change'} since week ${first.week}. ${prev===first?'':(d=>`${dir(d)?(d>0?'Up ':'Down ')+n1(Math.abs(d))+'%':'Level'} since week ${prev.week}.`)(((100+last.v)/(100+prev.v)-1)*100)}</p><div class="chart" id="mchart"></div>`;
 return `<a class="back" href="#body">All muscles</a><h2>${MUSCLES[m]}</h2>${head}
 <div class="sec">${lifts.length&&pts.length?`<h3>${MUSCLES[m]} lifts</h3><p class="small mut" style="margin:4px 0 14px">${CALC}</p>`:''}
 ${lifts.map(([id,ex])=>{const w=liftWeeks(state,ex,id),en=liftWeeks(state,ex,id,true);const d=w.length>1?(w.at(-1).v/w[0].v-1)*100:null;
  return `<div class="lift"><div class="top"><h3>${esc(ex.name)}</h3>${d===null?'':`<b class="num ${dir(d)}">${pct(d)}</b>`}</div>
  ${w.length?`<div class="chart" data-lift="${id}"></div><div class="weeks num">${w.map(p=>`<span><span class="mut">Week ${p.week}</span> <b>${setText(ex,p)}</b></span>`).join('')}</div>`:en.length?'':'<p class="small mut">Not logged yet</p>'}${en.length?`<p class="small mut" style="margin-top:10px">Endurance, not in the graph</p><div class="weeks num" style="margin-top:2px">${en.map(p=>`<span><span class="mut">Week ${p.week}</span> <b>${setText(ex,p)}</b></span>`).join('')}</div>`:''}
  ${ex.body&&!state.bw&&w.length?`<p class="small mut" style="margin-top:8px">Uses a bodyweight of ${ASSUMED_BW} kg until you enter yours in Settings.</p>`:''}</div>`}).join('')}</div>
 <a class="btn main" href="#workouts">Log a workout</a>`;
}

/* ---------- workouts ---------- */
function weekBar(){
 const d=weekDates(week);
 return `<div class="weekbar hero"><button class="btn" id="wk-prev" type="button" aria-label="Previous week" ${week<=1?'disabled':''}>‹</button>
 <div><h2>Week ${week}</h2><p>${fmtDate(d[0])} to ${fmtDate(d[6])}</p></div>
 <button class="btn" id="wk-next" type="button" aria-label="Next week" ${week>=lastWeek()?'disabled':''}>›</button>
 <button class="btn" id="wk-now" type="button" ${week===nowWeek()?'hidden':''}>Go to this week</button></div>`;
}
function bindWeekBar(){
 const go=w=>{const off=weekDates(week).indexOf(day);week=w;day=weekDates(w)[Math.max(0,off)];render()};
 $('#wk-prev').onclick=()=>go(week-1);$('#wk-next').onclick=()=>go(week+1);
 $('#wk-now').onclick=()=>{week=nowWeek();day=weekDates(week).includes(today())?today():weekDates(week)[0];render()};
}
// The last session of the same kind, so endurance is compared with endurance and strength with strength.
const lastLog=(id,ex,before)=>{const d=Object.keys(state.logs).filter(k=>k<before&&isEndurance(state,k)===isEndurance(state,before)&&best(ex,state.logs[k][id],state.bw)).sort().at(-1);return d&&{date:d,sets:state.logs[d][id].filter(s=>validSet(ex,s))}};
const dayDone=d=>Object.entries(state.logs[d]||{}).some(([id,s])=>best(lib()[id],s,state.bw))||state.runs.some(r=>r.date===d);
function workoutsView(){
 const dates=weekDates(week);if(!dates.includes(day))day=dates.includes(today())?today():dates[0];
 const wd=weekday(day),plan=DAYS[wd],all=lib(),planned=planFor(wd),ids=[...new Set([...planned,...Object.keys(state.logs[day]||{})])].filter(i=>all[i]);
 const run=state.runs.filter(r=>r.date===day),core=coreIn(week);
 $('#view').innerHTML=`${weekBar()}<div class="frame">
 <div class="days">${dates.map(d=>`<button type="button" class="day ${dayDone(d)?'done':''} ${planFor(weekday(d)).length?'':'rest'}" data-d="${d}" aria-pressed="${d===day}" ${d===today()?'aria-current="date"':''} aria-label="${fmtDate(d,{weekday:'long',day:'numeric',month:'long'})}${dayDone(d)?', logged':''}">${DOW[weekday(d)]}<b>${+d.slice(8)}</b><i></i></button>`).join('')}</div>
 <div class="dayhead"><div><h2>${plan.title}</h2><p class="mut">${fmtDate(day,{weekday:'long',day:'numeric',month:'long'})}</p></div></div>
 ${plan.run||run.length?`<div class="strip"><span>${run.length?run.map(r=>`Ran ${n1(r.km)} km in ${clock(r.sec)}, ${clock(r.sec/r.km)} per km`).join('<br>'):`${RUN_PLAN.km} km run at ${clock(RUN_PLAN.fast)} to ${clock(RUN_PLAN.slow)} per km`}</span><button class="btn" id="logrun" type="button">${run.length?'See runs':'Log run'}</button></div>`:''}
 <div class="strip"><label class="chk"><input type="checkbox" id="core" ${state.core.includes(day)?'checked':''}> Core done</label><span class="mut small num" id="corecount">${core} of ${CORE_TARGET} this week</span></div>
 <div class="strip"><label class="chk"><input type="checkbox" id="endurance" ${isEndurance(state,day)?'checked':''}> Endurance session</label><span class="mut small">${isEndurance(state,day)?'Not counted in strength':'High reps, lighter weight'}</span></div>
 <div class="exs">${ids.map(id=>exCard(id,all[id],planned.includes(id))).join('')}</div>
 <details class="add"><summary>Add an exercise</summary><form id="addex"><div class="formrow">
 <label class="f">Name <input name="name" required maxlength="60" autocomplete="off"></label>
 <label class="f">Muscle <select name="m">${Object.entries(MUSCLES).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
 <label class="f">Type <select name="t"><option value="">Weight and reps</option><option value="body">Bodyweight</option><option value="timed">Weight and seconds</option></select></label>
 <button class="btn main" type="submit">Add to every ${fmtDate(day,{weekday:'long'})}</button></div></form></details></div>`;
 bindWeekBar();
 $$('.day').forEach(b=>b.onclick=()=>{day=b.dataset.d;render()});
 if($('#logrun'))$('#logrun').onclick=()=>{runDate=day;location.hash='#runs'};
 $('#core').onchange=e=>{state.core=state.core.filter(d=>d!==day);if(e.target.checked)state.core.push(day);save();$('#corecount').textContent=`${coreIn(week)} of ${CORE_TARGET} this week`};
 $('#endurance').onchange=e=>{state.endurance=state.endurance.filter(d=>d!==day);if(e.target.checked)state.endurance.push(day);save();render();$('#endurance').focus()};
 $$('.ex').forEach(bindEx);
 $('#addex').onsubmit=e=>{
  e.preventDefault();const f=new FormData(e.target),name=f.get('name').trim(),t=f.get('t');if(!name)return;
  let id=Object.keys(all).find(k=>all[k].name.toLowerCase()===name.toLowerCase());
  if(!id){id='c'+Date.now().toString(36);state.custom[id]={name,m:[f.get('m')],...(t==='body'?{body:1}:t==='timed'?{timed:true}:{})}}
  if(!planned.includes(id))state.days[wd]=[...planned,id];
  save();render();
 };
}
// The rows shown for an exercise. A dropset sits under the set it follows, so it takes no set number of its own.
function setRows(sets){
 const out=sets.map(s=>({...s}));let n=0,d=0;
 for(let have=out.filter(s=>!s.drop).length;have<USUAL_SETS;have++)out.push({w:null,r:null});
 return out.map(s=>{if(s.drop)d++;else{n++;d=0}return{...s,n,d,key:n+'.'+d}});
}
const setList=(ex,sets)=>sets.map((s,i)=>(i?', ':'')+(s.drop?'drop ':'')+setText(ex,s)).join('');
function exCard(id,ex,planned){
 const last=lastLog(id,ex,day),sets=state.logs[day]?.[id]||[],rows=setRows(sets),before=last?Object.fromEntries(setRows(last.sets).map(s=>[s.key,s])):{},kg=ex.body?'+ kg':'kg',rep=ex.timed?'seconds':'reps';
 return `<article class="ex" data-id="${id}"><h3>${esc(ex.name)}</h3>
 <p class="last num">${last?`${fmtDate(last.date,{weekday:'short',day:'numeric',month:'short'})}: ${setList(ex,last.sets)}`:ex.body&&!ex.timed?'First time. Leave kg blank for bodyweight only.':'First time'}</p>
 <div class="sets"><span class="h">Set</span><span class="h" style="text-align:center">${kg}</span><span class="h" style="text-align:center">${rep}</span><span></span>
 ${rows.map((s,i)=>{const p=before[s.key],nm=s.drop?`set ${s.n} dropset ${s.d}`:`set ${s.n}`;return `<span class="n ${s.drop?'drop':''}">${s.drop?'Drop':s.n}</span><input data-i="${i}" data-k="w" type="text" inputmode="decimal" autocomplete="off" aria-label="${esc(ex.name)} ${nm} weight in kg" value="${s.w??''}" placeholder="${p?.w??''}"><input data-i="${i}" data-k="r" type="text" inputmode="numeric" autocomplete="off" aria-label="${esc(ex.name)} ${nm} ${rep}" value="${s.r??''}" placeholder="${p?.r??''}"><button type="button" class="del" data-del="${i}" aria-label="Remove ${nm}">×</button>`}).join('')}</div>
 <div class="foot"><button type="button" class="btn quiet" data-a="add">Add set</button><button type="button" class="btn quiet" data-a="dropset">Add dropset</button>${last&&!sets.some(s=>s.r)?'<button type="button" class="btn quiet" data-a="copy">Same as last time</button>':''}${planned?'<button type="button" class="btn quiet" data-a="drop">Remove from plan</button>':''}</div>
 <p class="res" role="status">${resText(id,ex)}</p></article>`;
}
function resText(id,ex){
 const b=best(ex,state.logs[day]?.[id],state.bw),last=lastLog(id,ex,day);if(!b)return '';
 if(isEndurance(state,day))return '<span class="mut">Endurance set saved</span>';
 if(!last)return '<span class="mut">Starting point saved</span>';
 const d=(b.v/best(ex,last.sets,state.bw).v-1)*100,on=fmtDate(last.date,{weekday:'short',day:'numeric',month:'short'});
 return dir(d)?`<span class="${dir(d)}">${d>0?'Up':'Down'} ${n1(Math.abs(d))}% since ${on}</span>`:`<span class="mut">Level with ${on}</span>`;
}
function bindEx(card){
 const id=card.dataset.id,ex=lib()[id];
 const redraw=()=>{const t=document.createElement('div');t.innerHTML=exCard(id,ex,planFor(weekday(day)).includes(id));const c=t.firstElementChild;card.replaceWith(c);bindEx(c);return c};
 const put=sets=>{while(sets.length&&sets.at(-1).w==null&&sets.at(-1).r==null&&!sets.at(-1).keep&&!sets.at(-1).drop)sets.pop();
  if(sets.length)(state.logs[day]??={})[id]=sets.map(({w,r,drop})=>({w,r,...(drop?{drop:true}:{})}));else if(state.logs[day]){delete state.logs[day][id];if(!Object.keys(state.logs[day]).length)delete state.logs[day]}save()};
 const cur=()=>(state.logs[day]?.[id]||[]).map(s=>({...s}));
 let at=-1; // the row last touched, so a dropset goes under the set you are on
 $$('input',card).forEach(inp=>inp.onfocus=()=>{at=+inp.dataset.i});
 $$('input',card).forEach(inp=>inp.oninput=()=>{
  const raw=inp.value.trim().replace(',','.'),v=raw===''?null:Number(raw),bad=raw!==''&&(!Number.isFinite(v)||v<0||v>2000);
  inp.setAttribute('aria-invalid',bad);inp.style.borderColor=bad?'var(--down)':'';if(bad)return;
  const sets=cur(),i=+inp.dataset.i;while(sets.length<=i)sets.push({w:null,r:null});
  sets[i][inp.dataset.k]=v;put(sets);$('.res',card).innerHTML=resText(id,ex);
  $(`.day[data-d="${day}"]`).classList.toggle('done',dayDone(day));
 });
 card.onclick=e=>{
  const del=e.target.dataset.del,a=e.target.dataset.a;
  if(del!=null){const s=cur();s.splice(+del,1);
   // a dropset left with no set above it becomes a set
   if(s[0]?.drop)delete s[0].drop;
   put(s);redraw();$(`.day[data-d="${day}"]`).classList.toggle('done',dayDone(day))}
  else if(a==='add'){const s=setRows(cur());s.push({w:null,r:null});s.at(-1).keep=true;put(s);$$('input[data-k=w]',redraw()).at(-1).focus()}
  else if(a==='dropset'){
   const s=setRows(cur()),filled=x=>x.w!=null||x.r!=null;
   let i=at<0||at>=s.length?s.length-1:at;while(i>0&&!filled(s[i]))i--;
   i++;while(s[i]?.drop)i++;
   s.splice(i,0,{w:null,r:null,drop:true});put(s);$(`input[data-i="${i}"][data-k=w]`,redraw()).focus()}
  else if(a==='copy'){put(lastLog(id,ex,day).sets.map(s=>({...s})));redraw();$(`.day[data-d="${day}"]`).classList.toggle('done',dayDone(day))}
  else if(a==='drop'){
   if(e.target.dataset.sure){const wd=weekday(day);state.days[wd]=planFor(wd).filter(x=>x!==id);save();render()}
   else{e.target.dataset.sure=1;e.target.textContent=`Remove from every ${fmtDate(day,{weekday:'long'})}?`;e.target.classList.add('down')}
  }
 };
}

/* ---------- runs ---------- */
const sumRuns=w=>state.runs.filter(r=>weekOf(state.start,r.date)===w).reduce((t,r)=>({km:t.km+r.km,sec:t.sec+r.sec,n:t.n+1}),{km:0,sec:0,n:0});
function parseTime(t){const m=t.trim().match(/^(?:(\d{1,2}):)?(\d{1,3})[:.](\d{2})$/);if(!m||+m[3]>59)return /^\d{1,3}$/.test(t.trim())?+t*60:0;return(+m[1]||0)*3600+ +m[2]*60+ +m[3]}
function runsView(){
 const s=sumRuns(week),p=sumRuns(week-1),list=state.runs.filter(r=>weekOf(state.start,r.date)===week).sort((a,b)=>a.date<b.date?-1:1),dates=weekDates(week);
 const def=runDate||(dates.includes(today())?today():dates[0]);runDate=null;
 const pace=r=>{const v=r.sec/r.km;return `${clock(v)}${v<RUN_PLAN.fast?' <span class="mut small">faster than plan</span>':v>RUN_PLAN.slow?' <span class="mut small">slower than plan</span>':''}`};
 $('#view').innerHTML=`${weekBar()}<div class="frame"><div class="runs"><section>
 <p class="big num" style="margin-top:0">${n1(s.km)} km</p><p class="mut">${s.n?`${s.n} run${s.n>1?'s':''}, averaging ${clock(s.sec/s.km)} per km. `:'No runs logged this week. '}${week>1&&(s.n||p.n)?(d=>Math.abs(d)<.05?`Level with week ${week-1}.`:`${n1(Math.abs(d))} km ${d>0?'more':'less'} than week ${week-1}.`)(s.km-p.km):''}</p>
 <div class="sec"><h3>Distance each week</h3><div class="chart" id="rchart"></div></div>
 ${list.length?`<div class="sec"><h3>Week ${week} runs</h3><div class="runline h"><span>Day</span><span>Distance</span><span>Time</span><span>Per km</span><span></span></div>${list.map(r=>`<div class="runline num"><span>${fmtDate(r.date,{weekday:'short',day:'numeric',month:'short'})}</span><span>${n1(r.km)} km</span><span>${clock(r.sec)}</span><span>${pace(r)}</span><button class="del" data-run="${r.id}" aria-label="Delete run">×</button></div>`).join('')}</div>`:''}
 </section><form id="runform" novalidate><h3>Log a run</h3>
 <label class="f wide">Date <input type="date" name="date" value="${def}" min="${state.start}" required></label>
 <label class="f">Distance in km <input name="km" type="text" inputmode="decimal" value="${RUN_PLAN.km}" autocomplete="off"></label>
 <label class="f">Time <input name="time" type="text" inputmode="text" placeholder="27:30" autocomplete="off"></label>
 <p class="wide small mut" id="pace">Plan is ${clock(RUN_PLAN.fast)} to ${clock(RUN_PLAN.slow)} per km.</p><p class="wide err" id="runerr" role="alert" hidden></p>
 <button class="btn main wide" type="submit">Save run</button></form></div></div>`;
 bindWeekBar();runChart($('#rchart'));
 const f=$('#runform'),read=()=>({km:Number(f.km.value.replace(',','.')),sec:parseTime(f.time.value),date:f.date.value});
 f.oninput=()=>{const r=read();$('#pace').textContent=r.km>0&&r.sec?`That is ${clock(r.sec/r.km)} per km.`:`Plan is ${clock(RUN_PLAN.fast)} to ${clock(RUN_PLAN.slow)} per km.`};
 f.onsubmit=e=>{
  e.preventDefault();const r=read(),er=$('#runerr');
  const bad=!r.date||r.date<state.start?`Pick a date from ${fmtDate(state.start)} onwards.`:!(r.km>0&&r.km<500)?'Enter the distance in km, like 5 or 5.2.':!r.sec?'Enter the time as minutes and seconds, like 27:30.':'';
  er.textContent=bad;er.hidden=!bad;if(bad)return;
  state.runs.push({id:'r'+Date.now().toString(36),...r});save();week=weekOf(state.start,r.date);day=r.date;render();
 };
 $$('[data-run]').forEach(b=>b.onclick=()=>{if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Delete';b.style.cssText='font-size:12px;color:var(--down)';return}state.runs=state.runs.filter(r=>r.id!==b.dataset.run);save();render()});
}

/* ---------- settings ---------- */
const setBar=()=>$('meta[name=theme-color]').setAttribute('content',document.documentElement.classList.contains('light')?'#ffffff':'#000000');
setBar();
function openSettings(msg=''){
 const d=$('#settings'),light=document.documentElement.classList.contains('light');
 d.innerHTML=`<form method="dialog"><h2 id="set-h">Settings</h2>
 <label class="f">Week 1 starts on the Monday of <input type="date" name="start" value="${state.start}" required></label>
 <label class="f">Your bodyweight in kg <input name="bw" type="text" inputmode="decimal" value="${state.bw??''}" placeholder="Used for pull-ups, push-ups and holds"></label>
 <div class="switch" role="group" aria-label="Theme" style="justify-self:start"><button type="button" data-t="dark" aria-pressed="${!light}">Dark</button><button type="button" data-t="light" aria-pressed="${light}">Light</button></div>
 <div><p class="small mut" style="margin-bottom:8px">Your log is saved to your account. You can also keep a copy.</p><div class="row"><button class="btn" type="button" id="dl">Download backup</button><button class="btn" type="button" id="ul">Restore backup</button><input type="file" id="file" accept="application/json,.json" hidden></div></div>
 <p class="small ${msg.startsWith('That')?'err':'mut'}" role="status">${esc(msg)}</p>
 <div class="row"><button class="btn main" value="ok">Done</button><button class="btn quiet" type="button" id="logout">Log out</button></div></form>`;
 if(!d.open)d.showModal();
 const f=$('form',d);
 f.start.onchange=()=>{if(f.start.value){state.start=f.start.value=mondayOf(f.start.value);save();week=nowWeek();render()}};
 f.bw.oninput=()=>{const raw=f.bw.value.trim().replace(',','.'),v=Number(raw);if(raw===''||(v>=30&&v<=300)){state.bw=raw===''?null:v;save();render()}};
 $$('[data-t]',d).forEach(b=>b.onclick=()=>{const l=b.dataset.t==='light';document.documentElement.classList.toggle('light',l);localStorage.setItem('bt_theme',b.dataset.t);setBar();$$('[data-t]',d).forEach(x=>x.setAttribute('aria-pressed',x===b))});
 $('#dl').onclick=()=>{const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(state,null,1)],{type:'application/json'}));a.href=u;a.download=`gym-backup-${today()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(u),1e3)};
 $('#logout').onclick=logout;
 $('#ul').onclick=()=>$('#file').click();
 $('#file').onchange=async e=>{
  let j;try{j=JSON.parse(await e.target.files[0].text())}catch(x){}
  if(!j||typeof j.logs!=='object'||!j.logs)return openSettings('That file is not a gym tracker backup.');
  state=clean(j);save();week=nowWeek();render();openSettings('Backup restored.');
 };
}

/* ---------- menu ---------- */
const menu=$('#menu'),menuBtn=$('#menu-btn');
function setMenu(open){menu.dataset.open=open;menuBtn.setAttribute('aria-expanded',open);menuBtn.setAttribute('aria-label',open?'Close menu':'Menu')}
menuBtn.onclick=()=>setMenu(menu.dataset.open!=='true');
$$('a.fm-i',menu).forEach(a=>a.addEventListener('click',()=>setMenu(false)));
document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))setMenu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.dataset.open==='true'){setMenu(false);menuBtn.focus()}});
$('#open-settings').onclick=()=>{setMenu(false);openSettings()};

/* ---------- routing ---------- */
let route='';
function render(){
 if(!user)return;
 hideTip();
 const[v,m]=(location.hash.slice(1)||'body').split('/'),view=['body','workouts','runs'].includes(v)?v:'body';
 $$('nav a,a.fm-i').forEach(a=>a.hash==='#'+view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 if(view==='body')bodyView(Object.hasOwn(MUSCLES,m||'')?m:null);else if(view==='workouts')workoutsView();else runsView();
 if(route&&route!==location.hash)scrollTo(0,0);route=location.hash||'#body';
}
addEventListener('hashchange',render);
let width=innerWidth,rt;addEventListener('resize',()=>{if(innerWidth===width)return;width=innerWidth;clearTimeout(rt);rt=setTimeout(()=>{if(!$('#view').contains(document.activeElement)||!/INPUT|SELECT/.test(document.activeElement.tagName))render()},150)});

/* ---------- login ---------- */
function enter(u){
 if(link.uid&&link.uid!==u.id){state=blank();link={uid:u.id,snap:blank()};store()}
 link.uid=u.id;storeLink();user=u;
 $('#login').hidden=true;$('#app').hidden=false;
 week=nowWeek();day=today()<state.start?state.start:today();lastPull=0;render();sync();
}
function leave(){user=null;$('#app').hidden=true;$('#login').hidden=false;loginStep(false)}
async function logout(){
 clearTimeout(pushT);await sync();
 const left=unsent().length;
 $('#settings').close();await cloud.sb.auth.signOut();
 // anything unsent stays here for the next login by the same person
 if(!left){state=blank();link={uid:null,snap:blank()};localStorage.removeItem(KEY);localStorage.removeItem(SYNC)}
 leave();
}
let email='';
const lerr=t=>{const e=$('#l-err');e.textContent=t||'';e.hidden=!t};
function loginStep(code){$('#pw-form').hidden=code;$('#code-form').hidden=!code;lerr('');if(code){$('#code-to').textContent=`We emailed a code to ${email}. Enter it to finish logging in.`;$('#code-form').reset();$('#code-form').code.focus()}else $('#pw-form').password.value=''}
async function guard(form,fn){const b=$('[type=submit]',form);b.disabled=true;lerr('');try{await fn()}catch(e){lerr('Could not connect. Check your connection and try again.')}b.disabled=false}
$('#pw-form').email.oninput=e=>{if(cloud.knownDevice(e.target.value))$('#pw-form').remember.checked=true};
$('#pw-form').onsubmit=e=>{e.preventDefault();const f=e.target;guard(f,async()=>{
 email=f.email.value.trim();const r=await cloud.signIn(email,f.password.value,f.remember.checked);
 if(r.user)return enter(r.user);if(r.code)loginStep(true);lerr(r.error)})};
$('#code-form').onsubmit=e=>{e.preventDefault();const f=e.target;guard(f,async()=>{const r=await cloud.checkCode(email,f.code.value.replace(/\D/g,''));if(r.user)enter(r.user);else lerr(r.error||'Could not log in. Try again.')})};
$('#resend').onclick=async()=>lerr(await cloud.sendCode()||'New code sent. Check your email.');
$('#code-back').onclick=async()=>{await cloud.sb.auth.signOut();loginStep(false)};
async function boot(){
 let s;try{s=await cloud.session()}catch(e){s={offline:true}}
 if(user){if(!s.user&&!s.offline)leave();else sync();return}
 if(s.user&&(!s.offline||s.user.id===link.uid))enter(s.user);
 // no signal, but this phone was logged in before: open its own copy
 else if(s.offline&&link.uid)enter({id:link.uid});
 else if($('#code-form').hidden)leave();
}
addEventListener('online',boot);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')boot();else if(user&&unsent().length){clearTimeout(pushT);sync()}});
setInterval(()=>{if(user&&document.visibilityState==='visible')sync()},6e4);
boot();
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
