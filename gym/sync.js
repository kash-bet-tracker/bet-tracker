// Keeps this browser's copy and the database in step. The page always works from the local copy,
// so logging still works with no signal and is sent when the connection returns.
const SB_URL='https://c--7ea95494-4b34-49db-8ff9-3c0ea1492b6b-prod.lovable.cloud';
const SB_KEY='sb_publishable_O2JN02Q75B3vV9qVNvrG1A_pIS8DjFv'; // public key, safe in the page; the database rules do the protecting
// Same storage names as the bet tracker: both sites share an address, so one login covers both.
const REM='bt_remember';
const box=()=>localStorage.getItem(REM)==='1'?localStorage:sessionStorage;
const storage={getItem:k=>box().getItem(k),setItem:(k,v)=>box().setItem(k,v),removeItem:k=>{localStorage.removeItem(k);sessionStorage.removeItem(k)}};
export const sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,storage}});

/* ---------- state as rows ---------- */
// An endurance day is a gym_logs row with this name in place of an exercise and no sets.
const ENDURANCE='@endurance';
export function rows(s){
 const out=new Map();
 const custom=Object.fromEntries(Object.entries(s.custom).sort(([a],[b])=>a<b?-1:1));
 out.set('p',{start:s.start,bw:s.bw,custom,days:s.days,core:[...s.core].sort()});
 for(const[d,l]of Object.entries(s.logs))for(const[id,sets]of Object.entries(l))out.set(`l|${d}|${id}`,sets);
 for(const d of s.endurance)out.set('e|'+d,true);
 for(const r of s.runs)out.set('r|'+r.id,{date:r.date,km:r.km,sec:r.sec});
 return out;
}
export function fromRows(m){
 const p=m.get('p'),s={...(p||{}),logs:{},runs:[],endurance:[]};
 for(const[k,v]of m){const[t,a,b]=k.split('|');if(t==='l')(s.logs[a]??={})[b]=v;else if(t==='e')s.endurance.push(a);else if(t==='r')s.runs.push({id:a,...v})}
 return s;
}
// Keys whose value differs between two states.
export function changed(a,b){
 const A=rows(a),B=rows(b),out=[];
 for(const k of new Set([...A.keys(),...B.keys()]))if(JSON.stringify(A.get(k))!==JSON.stringify(B.get(k)))out.push(k);
 return out;
}
// Take the server's version, except for rows changed here since the last sync.
export function merge(local,snap,remote){
 const L=rows(local),out=rows(remote);
 for(const k of changed(local,snap)){if(L.has(k))out.set(k,L.get(k));else out.delete(k)}
 return fromRows(out);
}

/* ---------- database ---------- */
const ok=r=>{if(r.error)throw r.error;return r.data};
async function all(table,cols,...order){
 const out=[];
 for(let from=0;;from+=1000){let q=sb.from(table).select(cols);for(const o of order)q=q.order(o);const d=ok(await q.range(from,from+999));out.push(...d);if(d.length<1000)return out}
}
// Returns null for the profile when this login has never used the gym site.
export async function pull(){
 const[p,logs,runs]=await Promise.all([sb.from('gym_profile').select('*').maybeSingle().then(ok),all('gym_logs','day,exercise,sets','day','exercise'),all('gym_runs','id,day,km,sec','id')]);
 const s={logs:{},endurance:[],runs:runs.map(r=>({id:r.id,date:r.day,km:r.km,sec:r.sec}))};
 if(p)Object.assign(s,{start:p.start_date,bw:p.bodyweight,custom:p.custom,days:p.days,core:p.core});
 for(const l of logs)if(l.exercise===ENDURANCE)s.endurance.push(l.day);else(s.logs[l.day]??={})[l.exercise]=l.sets;
 return s;
}
export async function push(uid,state,keys){
 const R=rows(state),at=new Date().toISOString(),logs=[],runs=[],jobs=[];
 for(const k of keys){
  const v=R.get(k),[t,a,b]=k.split('|');
  if(t==='p')jobs.push(sb.from('gym_profile').upsert({user_id:uid,start_date:v.start,bodyweight:v.bw,custom:v.custom,days:v.days,core:v.core,updated_at:at}));
  else if(t==='l'){if(v)logs.push({user_id:uid,day:a,exercise:b,sets:v,updated_at:at});else jobs.push(sb.from('gym_logs').delete().eq('user_id',uid).eq('day',a).eq('exercise',b))}
  else if(t==='e'){if(v)logs.push({user_id:uid,day:a,exercise:ENDURANCE,sets:[],updated_at:at});else jobs.push(sb.from('gym_logs').delete().eq('user_id',uid).eq('day',a).eq('exercise',ENDURANCE))}
  else if(v)runs.push({user_id:uid,id:a,day:v.date,km:v.km,sec:v.sec,updated_at:at});
  else jobs.push(sb.from('gym_runs').delete().eq('user_id',uid).eq('id',a));
 }
 if(logs.length)jobs.push(sb.from('gym_logs').upsert(logs));
 if(runs.length)jobs.push(sb.from('gym_runs').upsert(runs));
 (await Promise.all(jobs)).forEach(ok);
}

/* ---------- login, the same steps as the bet tracker ---------- */
const devKey=em=>'bt_dev:'+em.trim().toLowerCase();
export const knownDevice=em=>localStorage.getItem(devKey(em));
export const remembered=()=>localStorage.getItem(REM)==='1';
// Resolves to {user}, {code:true} when an emailed code is needed, or {error}.
export async function signIn(email,password,remember){
 const tok=knownDevice(email);
 if(remember||tok)localStorage.setItem(REM,'1');else localStorage.removeItem(REM);
 const r=await sb.auth.signInWithPassword({email,password});
 if(r.error)return{error:r.error.message==='Invalid login credentials'?'Wrong email or password.':r.error.status?r.error.message:'Could not connect. Check your connection and try again.'};
 if(tok){
  const t=await sb.rpc('use_device_token',{tok});
  if(!t.error&&t.data===true)return{user:r.data.user};
  localStorage.removeItem(devKey(email));
 }
 return{code:true,error:await sendCode()};
}
export async function sendCode(){
 const{error}=await sb.auth.reauthenticate();
 return error?(/second|rate/i.test(error.message)?'Please wait a minute before asking for another code.':'Could not send the code. Try again.'):'';
}
export async function checkCode(email,code){
 const{data,error}=await sb.rpc('verify_login_code',{code,remember:remembered()});
 if(error)return{error:/too_many/.test(error.message)?'Too many tries. Wait 15 minutes, then log in again.':'Could not check the code. Try again.'};
 if(!data)return{error:'That code is wrong or has expired.'};
 if(remembered()){const t=await sb.rpc('issue_device_token');if(!t.error&&t.data)localStorage.setItem(devKey(email),t.data)}
 else localStorage.removeItem(devKey(email));
 return{user:(await sb.auth.getSession()).data.session?.user};
}
// {user} when logged in and verified, {offline:true} when that cannot be checked, {} when logged out.
export async function session(){
 const{data,error}=await sb.auth.getSession();
 if(!data.session)return error?{offline:true}:{};
 const v=await sb.rpc('login_verified');
 if(v.error)return{user:data.session.user,offline:true};
 return v.data===true?{user:data.session.user}:{};
}
