/* Jahan's Day: workout, homework, chores and money.
   Progress is saved on this iPad and synced to a private GitHub repo. */
'use strict';

// ---------- Settings ----------
const KID = 'Jahan';
// Saved in Google Firebase (same project as Jahan's Arcade). The login name + password make a
// private document key; only its fingerprint is stored here.
const FIREBASE_PROJECT = 'star-catcher-891e9';
const LOGIN_CHECK = 'c567f9b02e960636e37b65bfe9f2c24506eb59fa26ec72986e1032c5cbfe1a2d';
const TZ = 'America/Toronto';
const START_DATE = '2026-12-08';     // first day that counts
const CUSTODY_ANCHOR = '2026-12-04'; // a Friday that starts a week with Dad
const FREE_MISSES_PER_WEEK = 2;
const MISS_PENALTY = 5;              // cents
const WORKOUT_RIGHT = 20, WORKOUT_NOTQUITE = 10, HOMEWORK_REWARD = 15;

const EXERCISES = [
  {id:'jj', name:'Jumping jacks', emoji:'🤸', target:40, unit:'reps'},
  {id:'pu', name:'Push-ups', emoji:'💪', target:29, unit:'reps'},
  {id:'pl', name:'Plank', emoji:'🧱', target:60, unit:'sec', timer:true},
  {id:'sq', name:'Squats', emoji:'🦵', target:10, unit:'reps'},
];

// Every-day jobs from the fridge list (no money).
const DAILY = [
  {id:'room', name:'Clean my room ♡'},
  {id:'clothes', name:'Fold my clothes'},
  {id:'dry', name:'Make sure everything is dry ♡'},
  {id:'bag', name:"Mommy's bag ♡"},
  {id:'garbage', name:'Help with the garbage'},
  {id:'milk', name:'Milk empty? Refill it'},
  {id:'shower', name:'Shower', showerDay:true},
  {id:'bed', name:'In bed at 7:30', weekdayOnly:true},
];
// Paid jobs: the fridge list first, then extra ones to choose from.
const PAID = [
  {id:'coffee', name:'Make a coffee', cents:50, each:true},
  {id:'dw_fill', name:'Fill the dishwasher', cents:100},
  {id:'dw_empty', name:'Empty the dishwasher', cents:100},
  {id:'dolly', name:'Take the dolly out', cents:50},
  {id:'cutlery', name:'Organise the cutlery', cents:25},
  {id:'recycle', name:'Recycling', cents:50},
  {id:'table', name:'Clean the table', cents:50},
  {id:'snacks', name:'Organise the snacks', cents:150},
  {id:'mirror', name:'Washroom mirror', cents:50},
  {id:'floor', name:'Vacuum & wash the floor', cents:100},
  {id:'grocery', name:'Unpack a full grocery bag', cents:100, each:true},
  // extra
  {id:'read', name:'Read a book for 20 minutes', cents:25, extra:true},
  {id:'settable', name:'Set the table for dinner', cents:25, extra:true},
  {id:'socks', name:'Match & put away the socks', cents:25, extra:true},
  {id:'cook', name:'Help cook dinner', cents:50, extra:true},
  {id:'counters', name:'Wipe the kitchen counters', cents:50, extra:true},
  {id:'dust', name:'Dust the living room', cents:50, extra:true},
  {id:'sink', name:'Clean the bathroom sink', cents:50, extra:true},
  {id:'entrance', name:'Sweep the entrance & line up the boots', cents:50, extra:true},
  {id:'shovel', name:'Shovel the front steps', cents:100, extra:true},
];

// ---------- Dates ----------
function todayStr(){ return new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); }
function d2n(s){ const [y,m,d]=s.split('-').map(Number); return Date.UTC(y,m-1,d)/864e5; }
function n2d(n){ return new Date(n*864e5).toISOString().slice(0,10); }
function addDays(s,k){ return n2d(d2n(s)+k); }
function dow(s){ return new Date(d2n(s)*864e5).getUTCDay(); } // 0=Sun
function weekStart(s){ return addDays(s, -((dow(s)-5+7)%7)); } // Friday
function weekOwner(ws){ const k=Math.floor((d2n(ws)-d2n(CUSTODY_ANCHOR))/7); return ((k%2)+2)%2===0?'Dad':'Mom'; }
function nice(s,opt){ return new Date(d2n(s)*864e5).toLocaleDateString('en-CA',Object.assign({timeZone:'UTC',weekday:'long',month:'long',day:'numeric'},opt||{})); }
function isShowerDay(s){ return [5,0,2,4].includes(dow(s)); } // Fri, Sun, Tue, Thu (winter)
function money(c){ const neg=c<0; c=Math.abs(c); const s=c>=100?'$'+(c/100).toFixed(2):c+'¢'; return (neg?'−':'')+s; }

// ---------- State ----------
const LS='jahanDay.v1';
let S = load();
function load(){ try{ return JSON.parse(localStorage.getItem(LS))||{}; }catch(e){ return {}; } }
function persist(){ try{ localStorage.setItem(LS, JSON.stringify(S)); }catch(e){} }
S.progress = S.progress || {version:1, days:{}, weeksPaid:{}, settings:{}};
S.docId = S.docId || '';
let TODAY = todayStr();
function day(s){ s=s||TODAY; const P=S.progress.days; if(!P[s]) P[s]={}; return P[s]; }
function touch(s){ day(s).updatedAt=Date.now(); S.dirty=true; persist(); scheduleSave(); }

// ---------- Money rules ----------
function workoutCents(d){ const w=d&&d.workout; if(!w) return 0; return w.status==='right'?WORKOUT_RIGHT:w.status==='notquite'?WORKOUT_NOTQUITE:0; }
function workoutDone(d){ const w=d&&d.workout; return !!w && ['done','right','notquite'].includes(w.status); }
function homeworkCents(d){ return d&&d.homework&&d.homework.done?HOMEWORK_REWARD:0; }
function choresCents(d){ return ((d&&d.paid)||[]).filter(p=>p.status==='ok').reduce((a,p)=>a+p.cents,0); }
function weekSummary(ws){
  const out={ws, we:addDays(ws,6), owner:weekOwner(ws), workout:0, homework:0, chores:0, misses:0, penalty:0, missedDays:[], days:[]};
  for(let i=0;i<7;i++){
    const s=addDays(ws,i); if(s<START_DATE) continue;
    const d=S.progress.days[s]||{};
    out.workout+=workoutCents(d); out.homework+=homeworkCents(d); out.chores+=choresCents(d);
    if(s<TODAY && !workoutDone(d)){ out.misses++; out.missedDays.push(s); }
    out.days.push(s);
  }
  out.penalty = Math.max(0,out.misses-FREE_MISSES_PER_WEEK)*MISS_PENALTY;
  out.total = out.workout+out.homework+out.chores-out.penalty;
  // Dada always pays the workout money (minus missed-workout penalties), at both homes.
  // Homework and jobs are paid by the parent he is with that week.
  out.workoutNet = out.workout-out.penalty;
  out.dadPays = out.workoutNet + (out.owner==='Dad' ? out.homework+out.chores : 0);
  out.momPays = out.owner==='Mom' ? out.homework+out.chores : 0;
  const wp=S.progress.weeksPaid;
  out.paidDad = !!(wp[ws+'|Dad']&&wp[ws+'|Dad'].paid);
  out.paidMom = !!(wp[ws+'|Mom']&&wp[ws+'|Mom'].paid);
  return out;
}
function allWeeks(){ const res=[]; let ws=weekStart(TODAY); const first=weekStart(START_DATE); while(ws>=first){ res.push(weekSummary(ws)); ws=addDays(ws,-7);} return res; }

// ---------- Firebase sync ----------
const DOCS=`https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT}/databases/(default)/documents/jahanday/`;
let remoteTime=null, saveTimer=null, syncing=false, syncMsg='';
function setSync(msg,err){ syncMsg=msg; const el=document.getElementById('sync'); if(el){ el.textContent=msg; el.className='sync'+(err?' err':''); } }
function merge(remote){
  const L=S.progress, R=remote||{};
  const days=Object.assign({},R.days||{});
  for(const [k,v] of Object.entries(L.days||{})){ if(!days[k] || (v.updatedAt||0)>(days[k].updatedAt||0)) days[k]=v; }
  const wp=Object.assign({},R.weeksPaid||{});
  for(const [k,v] of Object.entries(L.weeksPaid||{})){ if(!wp[k] || (v.at||0)>(wp[k].at||0)) wp[k]=v; }
  S.progress={version:1, days, weeksPaid:wp, settings:{}};
  persist();
}
async function getDoc(id){
  const r=await fetch(DOCS+id,{cache:'no-store'});
  if(r.status===404) return {exists:false};
  if(!r.ok) throw new Error('Firebase '+r.status);
  const j=await r.json(); return {exists:true, time:j.updateTime, data:JSON.parse(j.fields.data.stringValue)};
}
async function pull(){
  if(!S.docId) return false;
  try{ const d=await getDoc(S.docId); if(d.exists){ remoteTime=d.time; merge(d.data); } else remoteTime=null; return true; }
  catch(e){ setSync('Offline: saved on this device',true); return false; }
}
async function push(){
  if(!S.docId) return;
  if(syncing){ scheduleSave(); return; }
  syncing=true; setSync('Saving…');
  try{
    for(let attempt=0;attempt<3;attempt++){
      const body={fields:{data:{stringValue:JSON.stringify(S.progress)}, updatedAt:{stringValue:new Date().toISOString()}}};
      const pre=remoteTime?'currentDocument.updateTime='+encodeURIComponent(remoteTime):'currentDocument.exists=false';
      const r=await fetch(DOCS+S.docId+'?'+pre,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(r.ok){ const j=await r.json(); remoteTime=j.updateTime; S.lastSync=Date.now(); S.dirty=false; persist(); setSync('Saved ✓'); syncing=false; return; }
      if(r.status===400||r.status===409||r.status===412){ await pull(); continue; }
      throw new Error('Firebase '+r.status);
    }
    throw new Error('conflict');
  }catch(e){ setSync('Offline: saved on this device',true); }
  syncing=false;
}
function scheduleSave(){ clearTimeout(saveTimer); saveTimer=setTimeout(push,1500); }

// ---------- Homework ----------
let HW={};
async function loadHomework(s){
  if(HW[s]) return HW[s];
  try{ const r=await fetch('homework/'+s+'.json',{cache:'no-store'}); if(r.ok) HW[s]=await r.json(); }catch(e){}
  if(!HW[s]){
    try{ const r=await fetch('homework-sample.json',{cache:'no-store'}); if(r.ok){ const j=await r.json(); j.date=s; j.sample=true; HW[s]=j; } }catch(e){}
  }
  return HW[s];
}

// ---------- Parent sign-off ----------
// A simple pop-up: the parent taps who they are and signs with a finger. Returns 'Dad', 'Mom' or null.
function askSign(title){
  return new Promise(res=>{
    const m=document.getElementById('modal'); let who=S.lastSigner||'', strokes=0;
    m.innerHTML=`<div class="modal"><div class="box"><h2 style="margin:0">${esc(title||'Parent sign-off')}</h2>
      <div class="muted small" style="margin:4px 0 10px">Parent: tap your name and sign below.</div>
      <div class="row"><button class="secondary" data-who="Dad" style="flex:1">Dada</button><button class="secondary" data-who="Mom" style="flex:1">Mom</button></div>
      <canvas id="sig" style="width:100%;height:150px;border:2px dashed var(--line);border-radius:14px;margin-top:12px;touch-action:none;background:#fff"></canvas>
      <div class="row" style="margin-top:12px"><button class="ghost" id="sx">Cancel</button><button class="ghost" id="sc">Clear</button><button id="so" style="flex:1" disabled>Sign</button></div></div></div>`;
    const ok=m.querySelector('#so'), cv=m.querySelector('#sig');
    const upd=()=>{ ok.disabled=!(who&&strokes>0); m.querySelectorAll('[data-who]').forEach(b=>b.className=b.dataset.who===who?'':'secondary'); };
    m.querySelectorAll('[data-who]').forEach(b=>b.onclick=()=>{ who=b.dataset.who; upd(); });
    const r=cv.getBoundingClientRect(); cv.width=r.width*2; cv.height=r.height*2;
    const c=cv.getContext('2d'); c.lineWidth=5; c.lineCap='round'; c.strokeStyle='#1d2433';
    let drawing=false; const pt=e=>{ const b=cv.getBoundingClientRect(); return [(e.clientX-b.left)*2,(e.clientY-b.top)*2]; };
    cv.onpointerdown=e=>{ drawing=true; cv.setPointerCapture(e.pointerId); const [x,y]=pt(e); c.beginPath(); c.moveTo(x,y); };
    cv.onpointermove=e=>{ if(!drawing) return; const [x,y]=pt(e); c.lineTo(x,y); c.stroke(); };
    cv.onpointerup=()=>{ if(drawing){ drawing=false; strokes++; upd(); } };
    m.querySelector('#sc').onclick=()=>{ c.clearRect(0,0,cv.width,cv.height); strokes=0; upd(); };
    m.querySelector('#sx').onclick=()=>{ m.innerHTML=''; res(null); };
    ok.onclick=()=>{ S.lastSigner=who; persist(); m.innerHTML=''; res(who); };
    upd();
  });
}
async function sha256(t){ const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''); }
function toast(t){ const d=document.createElement('div'); d.className='toast'; d.textContent=t; document.body.appendChild(d); setTimeout(()=>d.remove(),2600); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// ---------- Views ----------
const TABS=[['home','🏠','Today'],['workout','🏃','Workout'],['homework','📚','Homework'],['chores','🧹','Jobs'],['money','💰','Money'],['parent','✍️','Parent']];
let tab='home';
function nav(){
  document.getElementById('nav').innerHTML=TABS.map(([id,i,l])=>`<button data-t="${id}" class="${tab===id?'on':''}"><span class="i">${i}</span>${l}</button>`).join('');
  document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>{ tab=b.dataset.t; render(); window.scrollTo(0,0); });
}
function render(){
  const t=todayStr(); if(t!==TODAY){ TODAY=t; }
  document.getElementById('today').textContent=nice(TODAY);
  setSync(syncMsg);
  const v=document.getElementById('view');
  if(!S.docId){ document.getElementById('nav').innerHTML=''; return viewLogin(v); }
  nav();
  ({home:viewHome,workout:viewWorkout,homework:viewHomework,chores:viewChores,money:viewMoney,parent:viewParent})[tab](v);
}

function viewHome(v){
  const d=day(); const w=d.workout||{}; const hw=d.homework||{};
  const wk=weekSummary(weekStart(TODAY));
  const wStatus = w.status==='right'?'<span class="pill green">Done right · 20¢</span>':w.status==='notquite'?'<span class="pill amber">Not quite · 10¢</span>':w.status==='done'?'<span class="pill blue">Waiting for a parent check</span>':'<span class="pill red">Not done yet</span>';
  const hStatus = hw.done?`<span class="pill green">Done · ${hw.correct}/${hw.total} right · 15¢</span>`:'<span class="pill red">Not done yet</span>';
  const daily=DAILY.filter(x=>showDaily(x,TODAY)); const dd=(d.chores&&d.chores.daily)||{};
  const nDaily=daily.filter(x=>dd[x.id]).length;
  const pend=(d.paid||[]).filter(p=>p.status==='pending').length;
  v.innerHTML=`
  <div class="card"><h2>Today's plan</h2>
    <div class="grid">
      <div class="stat"><div class="l">🏃 Workout</div><div style="margin-top:6px">${wStatus}</div><button class="secondary" style="margin-top:10px" data-go="workout">Open</button></div>
      <div class="stat"><div class="l">📚 Homework (15 min)</div><div style="margin-top:6px">${hStatus}</div><button class="secondary" style="margin-top:10px" data-go="homework">Open</button></div>
      <div class="stat"><div class="l">🧹 Every-day jobs</div><div class="n">${nDaily}/${daily.length}</div><button class="secondary" style="margin-top:6px" data-go="chores">Open</button></div>
    </div>
  </div>
  <div class="card"><h2>This week's money</h2>
    <div class="muted small">${nice(wk.ws,{weekday:'short'})} to ${nice(wk.we,{weekday:'short'})} · at ${wk.owner==='Dad'?"Dada's":"Mom's"}</div>
    <div class="row" style="margin-top:8px"><div class="stat" style="flex:1"><div class="n money">${money(wk.total)}</div><div class="l">earned so far</div></div>
    <div class="stat" style="flex:1"><div class="n">${Math.max(0,FREE_MISSES_PER_WEEK-wk.misses)}</div><div class="l">free missed workouts left</div></div></div>
    ${pend?`<p class="small"><span class="pill amber">${pend} job${pend>1?'s':''} waiting for a parent OK</span></p>`:''}
  </div>
  <div class="card"><h2>House rules</h2><ul class="rules">
    <li>When the milk is empty, refill it.</li>
    <li>In bed at 7:30 on week days.</li>
    <li>Exercise to keep the tablet.</li>
    <li>Be respectful (keep the voice low).</li>
    <li>Ask Dada for gaming time.</li>
    <li>Do your homework.</li>
    <li>Everyone is always welcome.</li>
    <li>Shower in winter: Friday, Sunday, Tuesday, Thursday. Summer: every day.</li>
  </ul></div>`;
  v.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{tab=b.dataset.go; render();});
}

// Workout
let plankTimer=null, plankLeft=0;
function viewWorkout(v){
  const d=day(); d.workout=d.workout||{status:'none',reps:{}}; const w=d.workout; w.reps=w.reps||{};
  const locked=w.status!=='none';
  const allDone=EXERCISES.every(e=>(w.reps[e.id]||0)>=e.target);
  v.innerHTML=`
  <div class="card"><h2>Today's workout</h2>
    <div class="muted small">Do all 4. Then a parent checks it and signs: done right = 20¢, not quite = 10¢. Skipping costs 5¢, but 2 skipped days a week are free.</div>
    ${EXERCISES.map(e=>{
      const n=Math.min(w.reps[e.id]||0,e.target); const done=n>=e.target;
      return `<div class="ex ${done?'done':''}"><div class="e">${e.emoji}</div>
        <div class="t"><b>${e.timer?'1-minute '+e.name.toLowerCase():e.target+' '+e.name.toLowerCase()}</b><div class="muted small">${e.timer?(done?'Held for 1 minute ✓':'Tap start and hold until the timer ends'):(done?'All done ✓':'Tap + for each one, or "All done"')}</div></div>
        ${locked?(done?'<span class="pill green">✓</span>':''):e.timer?
          `<div class="row"><div class="timer" id="pt">${done?'0:00':fmtT(plankTimer?plankLeft:e.target)}</div>${done?'':`<button data-plank>${plankTimer?'Stop':'Start'}</button>`}</div>`:
          `<div class="row"><div class="counter">${n}/${e.target}</div>${done?'':`<button class="secondary" data-plus="${e.id}">+1</button><button data-all="${e.id}">All done</button>`}</div>`}
      </div>`;}).join('')}
    ${w.status==='none'?`<button class="big green" style="width:100%;margin-top:8px" id="finish" ${allDone?'':'disabled'}>I finished my workout!</button>`:''}
    ${w.status==='done'?`<p><span class="pill blue">Waiting for a parent check</span></p>
       <div class="row"><button class="green" data-rate="right">Parent: done right (20¢)</button><button class="amber" data-rate="notquite">Parent: not quite (10¢)</button></div>`:''}
    ${w.status==='right'?'<p><span class="pill green">Great job! Done right: +20¢</span></p>':''}
    ${w.status==='notquite'?'<p><span class="pill amber">Checked: not quite right: +10¢. Try for 20¢ tomorrow!</span></p>':''}
  </div>`;
  v.querySelectorAll('[data-plus]').forEach(b=>b.onclick=()=>{ w.reps[b.dataset.plus]=(w.reps[b.dataset.plus]||0)+1; touch(); render(); });
  v.querySelectorAll('[data-all]').forEach(b=>b.onclick=()=>{ const e=EXERCISES.find(x=>x.id===b.dataset.all); w.reps[e.id]=e.target; touch(); render(); });
  const pb=v.querySelector('[data-plank]');
  if(pb) pb.onclick=()=>{
    if(plankTimer){ clearInterval(plankTimer); plankTimer=null; render(); return; }
    plankLeft=60; render();
    plankTimer=setInterval(()=>{ plankLeft--; const el=document.getElementById('pt'); if(el) el.textContent=fmtT(plankLeft);
      if(plankLeft<=0){ clearInterval(plankTimer); plankTimer=null; w.reps.pl=60; touch(); toast('Plank done! 💪'); render(); } },1000);
  };
  const f=v.querySelector('#finish'); if(f) f.onclick=()=>{ w.status='done'; w.doneAt=Date.now(); touch(); toast('Nice work! Ask a parent to check it.'); render(); };
  v.querySelectorAll('[data-rate]').forEach(b=>b.onclick=async()=>{ const by=await askSign(b.dataset.rate==='right'?'Workout done right (20¢)':'Workout not quite (10¢)'); if(!by) return; w.status=b.dataset.rate; w.ratedBy=by; w.ratedAt=Date.now(); touch(); render(); });
}
function fmtT(s){ s=Math.max(0,s); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); }

// Homework
async function viewHomework(v){
  if(!HW[TODAY]) v.innerHTML='<div class="card">Loading today\'s homework…</div>';
  const hw=await loadHomework(TODAY);
  if(tab!=='homework') return;
  if(!hw){ v.innerHTML='<div class="card"><h2>No homework found</h2><p class="muted">Ask a parent to check the internet connection.</p></div>'; return; }
  const d=day(); d.homework=d.homework||{answers:{}}; const H=d.homework; H.answers=H.answers||{};
  const qs=[]; hw.sections.forEach(s=>s.questions.forEach(q=>qs.push(q)));
  const answered=qs.filter(q=>H.answers[q.id]!=null).length;
  const words=(H.writing||'').trim().split(/\s+/).filter(Boolean).length;
  const minW=(hw.writing&&hw.writing.minWords)||20;
  const pct=Math.round(100*(answered+(words>=minW?1:0))/(qs.length+1));
  v.innerHTML=`
  <div class="card"><h2>${esc(hw.title||'Homework')}</h2>
    <div class="muted small">${hw.sample?'Practice set (today\'s new homework could not be loaded). ':''}About 15 minutes. Tap an answer to see if you're right. Finish everything to earn 15¢.</div>
    <div class="progress" style="margin-top:10px"><div style="width:${pct}%"></div></div>
    ${H.done?`<p><span class="pill green">Finished! ${H.correct}/${H.total} right · +15¢</span></p>`:''}
  </div>
  ${hw.sections.map(s=>`<div class="card"><h2>${esc(s.emoji||'')} ${esc(s.subject)}</h2>
    ${s.intro?`<div class="muted small">${esc(s.intro)}</div>`:''}
    ${s.passage?`<div class="passage">${esc(s.passage)}</div>`:''}
    ${s.questions.map((q,i)=>{
      const a=H.answers[q.id];
      return `<div class="q"><div class="qt">${i+1}. ${esc(q.q)}</div><div class="choices">
      ${q.choices.map((c,ci)=>{ let cls='choice'; if(a!=null){ if(ci===q.answer) cls+=' right'; else if(ci===a) cls+=' wrong'; }
        return `<button class="${cls}" data-q="${esc(q.id)}" data-c="${ci}" ${a!=null?'disabled style="opacity:1"':''}>${String.fromCharCode(65+ci)}. ${esc(c)}</button>`; }).join('')}
      </div>${a!=null?`<div class="explain">${a===q.answer?'✅ Right! ':'❌ Not quite. '}${esc(q.explain||'')}</div>`:''}</div>`; }).join('')}
  </div>`).join('')}
  ${hw.writing?`<div class="card"><h2>✏️ Writing ${hw.writing.lang==='fr'?'(en français)':'(in English)'}</h2>
    <p style="margin-top:0"><b>${esc(hw.writing.prompt)}</b></p>
    ${hw.writing.tips?`<div class="muted small">${esc(hw.writing.tips)}</div>`:''}
    <textarea id="wr" ${H.done?'disabled':''} placeholder="${hw.writing.lang==='fr'?'Écris ici…':'Write here…'}">${esc(H.writing||'')}</textarea>
    <div class="row" style="justify-content:space-between;margin-top:6px"><span class="muted small" id="wc">${words} / ${minW} words</span></div>
  </div>`:''}
  ${H.done?'':`<button class="big green" style="width:100%" id="hwdone" ${answered===qs.length&&words>=minW?'':'disabled'}>I'm done with my homework!</button>`}`;
  v.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{ if(H.done) return; H.answers[b.dataset.q]=Number(b.dataset.c); H.hwDate=hw.date; touch(); viewHomework(v); });
  const ta=v.querySelector('#wr');
  if(ta) ta.oninput=()=>{ H.writing=ta.value; const n=ta.value.trim().split(/\s+/).filter(Boolean).length; document.getElementById('wc').textContent=n+' / '+minW+' words';
    const btn=document.getElementById('hwdone'); if(btn) btn.disabled=!(qs.every(q=>H.answers[q.id]!=null)&&n>=minW); touch(); };
  const done=v.querySelector('#hwdone');
  if(done) done.onclick=()=>{
    H.done=true; H.doneAt=Date.now(); H.total=qs.length; H.correct=qs.filter(q=>H.answers[q.id]===q.answer).length;
    H.missed=qs.filter(q=>H.answers[q.id]!==q.answer).map(q=>({id:q.id,topic:q.topic||'',q:q.q}));
    H.sample=!!hw.sample; touch(); toast('Homework done! +15¢ 🎉'); viewHomework(v);
  };
}

// Chores
function showDaily(x,s){ if(x.showerDay && !isShowerDay(s)) return false; if(x.weekdayOnly && [0,6].includes(dow(s))) return false; return true; }
function viewChores(v){
  const d=day(); d.chores=d.chores||{daily:{}}; d.paid=d.paid||[];
  const list=DAILY.filter(x=>showDaily(x,TODAY));
  const paidRow=p=>{
    const mine=d.paid.filter(x=>x.taskId===p.id);
    const tags=mine.map(x=>x.status==='ok'?'<span class="pill green">✓</span>':x.status==='pending'?'<span class="pill amber">waiting</span>':'<span class="pill red">not OK</span>').join(' ');
    const can=p.each||mine.filter(x=>x.status!=='no').length===0;
    return `<div class="chore"><div class="nm"><b>${esc(p.name)}</b> <span class="muted">${money(p.cents)}${p.each?' each':''}</span><div>${tags}</div></div>${can?`<button class="secondary" data-did="${p.id}">I did it</button>`:''}</div>`;
  };
  const pend=d.paid.filter(p=>p.status==='pending');
  v.innerHTML=`
  <div class="card"><h2>Every-day jobs</h2><div class="muted small">No money for these. They're part of the family team. ${isShowerDay(TODAY)?'Today is a shower day 🚿':''}</div>
    ${list.map(x=>`<div class="chore"><div class="nm">${esc(x.name)}</div><button class="check ${d.chores.daily[x.id]?'on':''}" data-daily="${x.id}">✓</button></div>`).join('')}
  </div>
  ${pend.length?`<div class="card"><h2>Waiting for a parent OK</h2>${pend.map((p,i)=>`<div class="chore"><div class="nm">${esc(p.name)} · ${money(p.cents)}</div><button class="green" data-ok="${p.uid}">OK</button><button class="ghost" data-no="${p.uid}">Not OK</button></div>`).join('')}</div>`:''}
  <div class="card"><h2>Jobs that earn money</h2><div class="muted small">Tap "I did it", then a parent signs to say OK.</div>
    ${PAID.filter(p=>!p.extra).map(paidRow).join('')}
    <h3>More ways to earn</h3>
    ${PAID.filter(p=>p.extra).map(paidRow).join('')}
  </div>`;
  v.querySelectorAll('[data-daily]').forEach(b=>b.onclick=()=>{ const k=b.dataset.daily; d.chores.daily[k]=!d.chores.daily[k]; touch(); render(); });
  v.querySelectorAll('[data-did]').forEach(b=>b.onclick=()=>{ const p=PAID.find(x=>x.id===b.dataset.did); d.paid.push({uid:Date.now().toString(36)+Math.random().toString(36).slice(2,6), taskId:p.id, name:p.name, cents:p.cents, status:'pending', at:Date.now()}); touch(); toast('Ask a parent to OK it!'); render(); });
  v.querySelectorAll('[data-ok],[data-no]').forEach(b=>b.onclick=async()=>{ const uid=b.dataset.ok||b.dataset.no; const p=d.paid.find(x=>x.uid===uid); const by=await askSign((b.dataset.ok?'OK: ':'Not OK: ')+(p?p.name:'job')); if(!by) return; if(p){ p.status=b.dataset.ok?'ok':'no'; p.ratedBy=by; p.ratedAt=Date.now(); } touch(); render(); });
}

// Money
function viewMoney(v){
  const weeks=allWeeks(); const cur=weeks[0];
  const paidTag=(paid,amt,isCur)=>amt<=0?'':paid?'<span class="pill green">paid</span>':isCur?'<span class="pill blue">this week</span>':'<span class="pill amber">to pay</span>';
  v.innerHTML=`
  <div class="card"><h2>This week · at ${cur.owner==='Dad'?"Dada's":"Mom's"}</h2>
    <div class="muted small">${nice(cur.ws,{weekday:'short'})} to ${nice(cur.we,{weekday:'short'})}</div>
    <table style="margin-top:8px">
      <tr><td>🏃 Workouts <span class="muted small">(Dada pays)</span></td><td class="r money">${money(cur.workout)}</td></tr>
      <tr><td>Skipped workouts: ${cur.misses} (2 free)</td><td class="r money">${cur.penalty?'−'+money(cur.penalty):'0¢'}</td></tr>
      <tr><td>📚 Homework <span class="muted small">(${cur.owner==='Dad'?'Dada':'Mom'} pays)</span></td><td class="r money">${money(cur.homework)}</td></tr>
      <tr><td>🧹 Jobs <span class="muted small">(${cur.owner==='Dad'?'Dada':'Mom'} pays)</span></td><td class="r money">${money(cur.chores)}</td></tr>
      <tr><th>Total</th><th class="r money" style="font-size:20px;color:var(--ink)">${money(cur.total)}</th></tr>
      <tr><td class="small">From Dada</td><td class="r money small">${money(cur.dadPays)}</td></tr>
      <tr><td class="small">From Mom</td><td class="r money small">${money(cur.momPays)}</td></tr>
    </table>
  </div>
  <div class="card"><h2>All weeks</h2>
    <table><tr><th>Week</th><th>Where</th><th class="r">From Dada</th><th class="r">From Mom</th></tr>
    ${weeks.map(w=>`<tr><td>${nice(w.ws,{weekday:undefined,month:'short'})}–${nice(w.we,{weekday:undefined,month:'short'})}</td><td>${w.owner==='Dad'?'Dada':'Mom'}</td>
      <td class="r money">${money(w.dadPays)} ${paidTag(w.paidDad,w.dadPays,w.ws===cur.ws)}</td><td class="r money">${w.owner==='Mom'?money(w.momPays)+' '+paidTag(w.paidMom,w.momPays,w.ws===cur.ws):'–'}</td></tr>`).join('')}
    </table>
    <p class="small muted">Dada pays all workout money, at both homes. Homework and jobs are paid by the parent he's with that week.</p>
  </div>`;
}

// Parent
async function viewParent(v){
  // recent days
  const days=[]; for(let i=0;i<7;i++){ const s=addDays(TODAY,-i); if(s>=START_DATE) days.push(s); }
  const weeks=allWeeks();
  v.innerHTML=`
  <div class="card"><h2>Parent: last 7 days</h2><div class="muted small">Every OK needs a parent signature.</div>
  ${days.map(s=>{ const d=S.progress.days[s]||{}; const w=d.workout||{}; const h=d.homework||{}; const pend=(d.paid||[]).filter(p=>p.status==='pending');
    return `<div class="q"><b>${nice(s)}</b>
      <div class="small" style="margin-top:4px">Workout: ${w.status==='right'?'done right (20¢)':w.status==='notquite'?'not quite (10¢)':w.status==='done'?'finished, needs your check':'not done'}
      ${w.status&&w.status!=='none'?`<span class="row" style="margin-top:6px"><button class="green" data-r="${s}|right">Right 20¢</button><button class="amber" data-r="${s}|notquite">Not quite 10¢</button><button class="ghost" data-r="${s}|none">Reset</button></span>`:''}</div>
      <div class="small" style="margin-top:6px">Homework: ${h.done?`${h.correct}/${h.total} right`:'not done'}</div>
      ${h.writing?`<div class="passage small">${esc(h.writing)}</div>`:''}
      ${pend.map(p=>`<div class="row small" style="margin-top:6px">${esc(p.name)} (${money(p.cents)}) <button class="green" data-ok="${s}|${p.uid}">OK</button><button class="ghost" data-no="${s}|${p.uid}">Not OK</button></div>`).join('')}
    </div>`;}).join('')}
  </div>
  <div class="card"><h2>Weeks to pay</h2>
    <table><tr><th>Week</th><th class="r">Dada</th><th class="r">Mom</th></tr>
    ${weeks.map(w=>`<tr><td>${nice(w.ws,{weekday:undefined,month:'short'})}–${nice(w.we,{weekday:undefined,month:'short'})}<div class="muted small">at ${w.owner==='Dad'?'Dada':'Mom'}'s</div></td>
      <td class="r money">${money(w.dadPays)}<br><button class="${w.paidDad?'secondary':'green'}" data-paid="${w.ws}|Dad">${w.paidDad?'Paid ✓':'Mark paid'}</button></td>
      <td class="r money">${w.owner==='Mom'?`${money(w.momPays)}<br><button class="${w.paidMom?'secondary':'green'}" data-paid="${w.ws}|Mom">${w.paidMom?'Paid ✓':'Mark paid'}</button>`:'–'}</td></tr>`).join('')}
    </table><div class="muted small" style="margin-top:6px">Workouts are always paid by Dada. Homework and jobs are paid by the parent he's with that week.</div></div>
  <div class="card"><h2>Settings</h2>
    <div class="small muted">Logged in as ${esc(S.loginName||'jahan')}. Sync: ${esc(syncMsg||'')}${S.lastSync?' · last saved '+new Date(S.lastSync).toLocaleString('en-CA'):''}</div>
    <div class="row" style="margin-top:10px"><button class="secondary" id="syncnow">Sync now</button><button class="ghost" id="forget">Log out of this device</button></div>
  </div>`;
  v.querySelectorAll('[data-r]').forEach(b=>b.onclick=async()=>{ const [s,r]=b.dataset.r.split('|'); const by=await askSign('Workout '+s); if(!by) return; const d=day(s); d.workout=d.workout||{reps:{}}; d.workout.status=r; d.workout.ratedBy=by; d.workout.ratedAt=Date.now(); touch(s); render(); });
  v.querySelectorAll('[data-ok],[data-no]').forEach(b=>b.onclick=async()=>{ const [s,uid]=(b.dataset.ok||b.dataset.no).split('|'); const p=(day(s).paid||[]).find(x=>x.uid===uid); const by=await askSign((b.dataset.ok?'OK: ':'Not OK: ')+(p?p.name:'job')); if(!by) return; if(p){ p.status=b.dataset.ok?'ok':'no'; p.ratedBy=by; p.ratedAt=Date.now(); } touch(s); render(); });
  v.querySelectorAll('[data-paid]').forEach(b=>b.onclick=async()=>{ const key=b.dataset.paid; const [ws,who]=key.split('|'); if(!(await askSign((who==='Dad'?'Dada':'Mom')+' paid this week'))) return; const cur=S.progress.weeksPaid[key]; const w=weekSummary(ws); S.progress.weeksPaid[key]={paid:!(cur&&cur.paid), at:Date.now(), amount:who==='Dad'?w.dadPays:w.momPays}; S.dirty=true; persist(); scheduleSave(); render(); });
  v.querySelector('#syncnow').onclick=async()=>{ await pull(); await push(); render(); };
  v.querySelector('#forget').onclick=async()=>{ if(!(await askSign('Log out of this device'))) return; await push(); S.docId=''; S.progress={version:1,days:{},weeksPaid:{},settings:{}}; persist(); render(); };
}

function viewLogin(v){
  v.innerHTML=`<div class="card" style="max-width:440px;margin:30px auto"><h2>Log in</h2>
    <p class="muted small">Log in once on this device. It stays logged in after that.</p>
    <label>Name</label><input type="text" id="ln" autocapitalize="none" autocorrect="off" autocomplete="username" value="jahan">
    <label style="display:block;margin-top:12px">Password</label><input type="password" id="lp" autocapitalize="none" autocorrect="off" autocomplete="current-password">
    <button class="big" style="width:100%;margin-top:16px" id="lgo">Log in</button><p class="small" id="lmsg"></p></div>`;
  const go=async()=>{
    const msg=v.querySelector('#lmsg'); const n=v.querySelector('#ln').value.trim().toLowerCase(); const pw=v.querySelector('#lp').value.trim().toLowerCase();
    const id=await sha256('jahan-day|'+n+'|'+pw);
    if((await sha256(id))!==LOGIN_CHECK){ msg.textContent='Wrong name or password. Ask Dada.'; msg.style.color='var(--red)'; return; }
    msg.textContent='Logging in…'; msg.style.color='';
    S.docId=id; S.loginName=n; S.dirty=true; persist();
    await pull(); await push(); render();
  };
  v.querySelector('#lgo').onclick=go; v.querySelector('#lp').onkeydown=e=>{ if(e.key==='Enter') go(); };
}

// ---------- Start ----------
(async function start(){
  render();
  if('serviceWorker' in navigator){ try{ navigator.serviceWorker.register('sw.js'); }catch(e){} }
  if(S.docId && await pull()){ setSync('Synced ✓'); render(); if(S.dirty) scheduleSave(); }
  document.addEventListener('visibilitychange',async()=>{ if(document.visibilityState==='visible'){ TODAY=todayStr(); await pull(); render(); } });
})();
