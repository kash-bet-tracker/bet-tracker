// Strength maths, kept free of the page so it can be tested.
export const ASSUMED_BW=70;
const DAY=864e5;
const utc=s=>{const[y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)};
export const addDays=(s,n)=>new Date(utc(s)+n*DAY).toISOString().slice(0,10);
export const weekday=s=>new Date(utc(s)).getUTCDay();
export const mondayOf=s=>addDays(s,-((weekday(s)+6)%7));
export const weekOf=(start,s)=>Math.floor((utc(s)-utc(start))/DAY/7)+1;

export const validSet=(ex,s)=>!!s&&s.r>0&&(s.w>0||!!ex.body);

// The strongest set only: weaker sets after it change nothing, and dropsets are never counted.
// Estimated one-rep max (Epley). Three seconds under load counts as one rep for timed lifts.
export function score(ex,s,bw){
 if(!validSet(ex,s))return 0;
 const load=(s.w||0)+(ex.body?ex.body*(bw||ASSUMED_BW):0),reps=ex.timed?s.r/3:s.r;
 return reps<=1?load:load*(1+reps/30);
}
export function best(ex,sets,bw){
 let b=null;
 for(const s of sets||[]){if(s.drop)continue;const v=score(ex,s,bw);if(v>0&&(!b||v>b.v))b={v,w:s.w||0,r:s.r}}
 return b;
}
export const isEndurance=(state,date)=>(state.endurance||[]).includes(date);
// Best set of one lift in each week: [{week,v,w,r,date}]. Endurance sessions are kept apart, because lighter
// weight there is on purpose and says nothing about strength.
export function liftWeeks(state,ex,id,endurance=false){
 const by={};
 for(const[date,log]of Object.entries(state.logs)){
  if(isEndurance(state,date)!==endurance)continue;
  const b=best(ex,log[id],state.bw),wk=weekOf(state.start,date);
  if(b&&wk>=1&&(!by[wk]||b.v>by[wk].v))by[wk]={...b,week:wk,date};
 }
 return Object.values(by).sort((a,b)=>a.week-b.week);
}
// One number per week for a muscle: the average change across its lifts since each was first logged, in percent.
// A lift that is not trained in a week keeps its last value. A lift added later joins at the current level,
// so adding an exercise never moves the line on its own.
export function muscleWeeks(state,lifts){
 const series=lifts.map(([id,ex])=>({pts:liftWeeks(state,ex,id),base:0,ratio:0}));
 const weeks=[...new Set(series.flatMap(s=>s.pts.map(p=>p.week)))].sort((a,b)=>a-b);
 let idx=1;const out=[];
 for(const wk of weeks){
  const fresh=[];
  for(const s of series){
   const p=s.pts.find(p=>p.week===wk);if(!p)continue;
   if(s.base)s.ratio=p.v/s.base;else fresh.push([s,p.v]);
  }
  const on=series.filter(s=>s.base);
  if(on.length)idx=on.reduce((t,s)=>t+s.ratio,0)/on.length;
  for(const[s,v]of fresh){s.base=v/idx;s.ratio=idx}
  out.push({week:wk,v:(idx-1)*100});
 }
 return out;
}
