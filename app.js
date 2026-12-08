/* Jahan's Day: workout, homework, chores and money.
   Progress is saved on this iPad and synced to a private GitHub repo. */
'use strict';

// ---------- Settings ----------
const KID = 'Jahan';
const OWNER = 'SecretgamerX';
const DATA_REPO = 'jahan-daily-data';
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
S.token = S.token || '';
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
  out.paid = !!(S.progress.weeksPaid[ws]&&S.progress.weeksPaid[ws].paid);
  return out;
}
function allWeeks(){ const res=[]; let ws=weekStart(TODAY); const first=weekStart(START_DATE); while(ws>=first){ res.push(weekSummary(ws)); ws=addDays(ws,-7);} return res; }

// ---------- GitHub sync ----------
const API=`https://api.github.com/repos/${OWNER}/${DATA_REPO}/contents/`;
let sha=null, saveTimer=null, syncing=false, syncMsg='';
function b64e(str){ const b=new TextEncoder().encode(str); let s=''; b.forEach(x=>s+=String.fromCharCode(x)); return btoa(s); }
function b64d(b64){ const s=atob(b64.replace(/\n/g,'')); const b=new Uint8Array(s.length); for(let i=0;i<s.length;i++) b[i]=s.charCodeAt(i); return new TextDecoder().decode(b); }
function gh(path,opt){ opt=opt||{}; opt.headers=Object.assign({'Authorization':'Bearer '+S.token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},opt.headers||{}); return fetch(API+path,opt); }
function setSync(msg,err){ syncMsg=msg; const el=document.getElementById('sync'); if(el){ el.textContent=msg; el.className='sync'+(err?' err':''); } }
function merge(remote){
  const L=S.progress, R=remote||{};
  const days=Object.assign({},R.days||{});
  for(const [k,v] of Object.entries(L.days||{})){ if(!days[k] || (v.updatedAt||0)>(days[k].updatedAt||0)) days[k]=v; }
  const wp=Object.assign({},R.weeksPaid||{});
  for(const [k,v] of Object.entries(L.weeksPaid||{})){ if(!wp[k] || (v.at||0)>(wp[k].at||0)) wp[k]=v; }
  const st=Object.assign({},R.settings||{});
  if(L.settings && (L.settings.pinAt||0)>(st.pinAt||0)){ st.pinHash=L.settings.pinHash; st.pinSalt=L.settings.pinSalt; st.pinAt=L.settings.pinAt; }
  S.progress={version:1, days, weeksPaid:wp, settings:st};
  persist();
}
async function pull(){
  if(!S.token){ setSync('Not syncing yet (parent setup needed)',true); return false; }
  try{
    const r=await gh('progress.json?ts='+Date.now(),{cache:'no-store'});
    if(r.status===404){ sha=null; return true; }
    if(!r.ok) throw new Error('GitHub '+r.status);
    const j=await r.json(); sha=j.sha; merge(JSON.parse(b64d(j.content))); return true;
  }catch(e){ setSync('Offline: saved on this iPad',true); return false; }
}
async function push(){
  if(!S.token) return;
  if(syncing){ scheduleSave(); return; }
  syncing=true; setSync('Saving…');
  try{
    for(let attempt=0;attempt<3;attempt++){
      const body={message:`Progress ${TODAY}`, content:b64e(JSON.stringify(S.progress,null,1))};
      if(sha) body.sha=sha;
      const r=await gh('progress.json',{method:'PUT',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}});
      if(r.ok){ const j=await r.json(); sha=j.content.sha; S.lastSync=Date.now(); S.dirty=false; persist(); setSync('Saved ✓'); syncing=false; return; }
      if(r.status===409||r.status===422){ await pull(); continue; }
      throw new Error('GitHub '+r.status);
    }
    throw new Error('conflict');
  }catch(e){ setSync('Offline: saved on this iPad',true); }
  syncing=false;
}
function scheduleSave(){ clearTimeout(saveTimer); saveTimer=setTimeout(push,1500); }

// ---------- Homework ----------
let HW={};
async function loadHomework(s){
  if(HW[s]) return HW[s];
  const cached=(S.hwCache||{})[s]; if(cached){ HW[s]=cached; }
  if(S.token){
    try{
      const r=await gh('homework/'+s+'.json?ts='+Date.now(),{headers:{'Accept':'application/vnd.github.raw+json'},cache:'no-store'});
      if(r.ok){ const j=await r.json(); HW[s]=j; S.hwCache=S.hwCache||{}; S.hwCache[s]=j; const keys=Object.keys(S.hwCache).sort(); while(keys.length>5) delete S.hwCache[keys.shift()]; persist(); }
    }catch(e){}
  }
  if(!HW[s]){
    try{ const r=await fetch('homework-sample.json',{cache:'no-store'}); if(r.ok){ const j=await r.json(); j.date=s; j.sample=true; HW[s]=j; } }catch(e){}
  }
  return HW[s];
}

// ---------- PIN ----------
async function sha256(t){ const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''); }
let unlockedUntil=0;
function parentUnlocked(){ return Date.now()<unlockedUntil; }
function askPin(title){
  return new Promise(res=>{
    if(parentUnlocked()) return res(true);
    const st=S.progress.settings||{};
    if(!st.pinHash){ toast('A parent needs to set a PIN first (Parent tab).'); return res(false); }
    let v='';
    const m=document.getElementById('modal');
    const draw=(msg)=>{
      m.innerHTML=`<div class="modal"><div class="box"><h2 style="margin:0">${title||'Parent PIN'}</h2>
      <div class="muted small">${msg||'Enter the 4-digit parent PIN.'}</div>
      <div class="pindots">${[0,1,2,3].map(i=>`<span class="${i<v.length?'f':''}"></span>`).join('')}</div>
      <div class="pinpad">${[1,2,3,4,5,6,7,8,9].map(n=>`<button data-k="${n}">${n}</button>`).join('')}<button data-k="x" class="secondary">Cancel</button><button data-k="0">0</button><button data-k="b">⌫</button></div></div></div>`;
      m.querySelectorAll('[data-k]').forEach(b=>b.onclick=async()=>{
        const k=b.dataset.k;
        if(k==='x'){ m.innerHTML=''; return res(false); }
        if(k==='b'){ v=v.slice(0,-1); return draw(); }
        if(v.length<4) v+=k; draw();
        if(v.length===4){
          const h=await sha256(st.pinSalt+':'+v);
          if(h===st.pinHash){ unlockedUntil=Date.now()+10*60*1000; m.innerHTML=''; res(true); }
          else { v=''; draw('Wrong PIN. Try again.'); }
        }
      });
    };
    draw();
  });
}
function toast(t){ const d=document.createElement('div'); d.className='toast'; d.textContent=t; document.body.appendChild(d); setTimeout(()=>d.remove(),2600); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// ---------- Views ----------
const TABS=[['home','🏠','Today'],['workout','🏃','Workout'],['homework','📚','Homework'],['chores','🧹','Jobs'],['money','💰','Money'],['parent','🔒','Parent']];
let tab='home';
function nav(){
  document.getElementById('nav').innerHTML=TABS.map(([id,i,l])=>`<button data-t="${id}" class="${tab===id?'on':''}"><span class="i">${i}</span>${l}</button>`).join('');
  document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>{ tab=b.dataset.t; render(); window.scrollTo(0,0); });
}
function render(){
  const t=todayStr(); if(t!==TODAY){ TODAY=t; }
  document.getElementById('today').textContent=nice(TODAY);
  setSync(syncMsg);
  nav();
  const v=document.getElementById('view');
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
    <div class="muted small">Do all 4. Then a parent checks it: done right = 20¢, not quite = 10¢. Skipping costs 5¢, but 2 skipped days a week are free.</div>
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
  v.querySelectorAll('[data-rate]').forEach(b=>b.onclick=async()=>{ if(!(await askPin('Rate the workout'))) return; w.status=b.dataset.rate; w.ratedAt=Date.now(); touch(); render(); });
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
  <div class="card"><h2>Jobs that earn money</h2><div class="muted small">Tap "I did it", then a parent says OK with the PIN.</div>
    ${PAID.filter(p=>!p.extra).map(paidRow).join('')}
    <h3>More ways to earn</h3>
    ${PAID.filter(p=>p.extra).map(paidRow).join('')}
  </div>`;
  v.querySelectorAll('[data-daily]').forEach(b=>b.onclick=()=>{ const k=b.dataset.daily; d.chores.daily[k]=!d.chores.daily[k]; touch(); render(); });
  v.querySelectorAll('[data-did]').forEach(b=>b.onclick=()=>{ const p=PAID.find(x=>x.id===b.dataset.did); d.paid.push({uid:Date.now().toString(36)+Math.random().toString(36).slice(2,6), taskId:p.id, name:p.name, cents:p.cents, status:'pending', at:Date.now()}); touch(); toast('Ask a parent to OK it!'); render(); });
  v.querySelectorAll('[data-ok],[data-no]').forEach(b=>b.onclick=async()=>{ if(!(await askPin('Approve a job'))) return; const uid=b.dataset.ok||b.dataset.no; const p=d.paid.find(x=>x.uid===uid); if(p){ p.status=b.dataset.ok?'ok':'no'; p.ratedAt=Date.now(); } touch(); render(); });
}

// Money
function viewMoney(v){
  const weeks=allWeeks();
  const tot={Dad:0,Mom:0}; weeks.forEach(w=>tot[w.owner]+=w.total);
  const cur=weeks[0];
  v.innerHTML=`
  <div class="card"><h2>This week · at ${cur.owner==='Dad'?"Dada's":"Mom's"}</h2>
    <div class="muted small">${nice(cur.ws,{weekday:'short'})} to ${nice(cur.we,{weekday:'short'})}</div>
    <table style="margin-top:8px">
      <tr><td>🏃 Workouts</td><td class="r money">${money(cur.workout)}</td></tr>
      <tr><td>📚 Homework</td><td class="r money">${money(cur.homework)}</td></tr>
      <tr><td>🧹 Jobs</td><td class="r money">${money(cur.chores)}</td></tr>
      <tr><td>Skipped workouts: ${cur.misses} (2 free)</td><td class="r money">${cur.penalty?'−'+money(cur.penalty):'0¢'}</td></tr>
      <tr><th>Total</th><th class="r money" style="font-size:20px;color:var(--ink)">${money(cur.total)}</th></tr>
    </table>
  </div>
  <div class="card"><h2>All weeks</h2>
    <table><tr><th>Week</th><th>Where</th><th class="r">Total</th><th>Paid?</th></tr>
    ${weeks.map(w=>`<tr><td>${nice(w.ws,{weekday:undefined,month:'short'})}–${nice(w.we,{weekday:undefined,month:'short'})}</td><td>${w.owner==='Dad'?'Dada':'Mom'}</td><td class="r money">${money(w.total)}</td><td>${w.paid?'<span class="pill green">paid</span>':(w.ws===cur.ws?'<span class="pill blue">this week</span>':'<span class="pill amber">to pay</span>')}</td></tr>`).join('')}
    </table>
    <p class="small muted">Earned at Dada's: <b>${money(tot.Dad)}</b> · at Mom's: <b>${money(tot.Mom)}</b></p>
  </div>`;
}

// Parent
async function viewParent(v){
  const st=S.progress.settings||{};
  if(!st.pinHash || !S.token){
    v.innerHTML=`<div class="card"><h2>Parent setup</h2>
      <p class="muted small">One-time setup on this iPad. The GitHub key lets the page save Jahan's progress to the private repo <b>${OWNER}/${DATA_REPO}</b> and load the daily homework.</p>
      <label>GitHub key (fine-grained token)</label>
      <input type="password" id="tok" autocomplete="off" value="${S.token?'••••••••':''}" placeholder="github_pat_…">
      <label style="display:block;margin-top:12px">${st.pinHash?'Parent PIN (already set; enter it to confirm)':'Choose a 4-digit parent PIN'}</label>
      <input type="tel" id="pin" inputmode="numeric" maxlength="4" placeholder="••••">
      <button style="margin-top:14px;width:100%" id="save">Save</button>
      <p class="small muted" id="msg"></p></div>`;
    v.querySelector('#save').onclick=async()=>{
      const msg=v.querySelector('#msg'); const tok=v.querySelector('#tok').value.trim(); const pin=v.querySelector('#pin').value.trim();
      if(!/^\d{4}$/.test(pin)){ msg.textContent='The PIN must be 4 digits.'; return; }
      if(tok && !tok.startsWith('••')) S.token=tok;
      if(!S.token){ msg.textContent='Paste the GitHub key.'; return; }
      msg.textContent='Checking…';
      const ok=await pull();
      if(!ok){ msg.textContent='That key did not work. Check it can read and write the private repo.'; return; }
      const cur=S.progress.settings||{};
      if(cur.pinHash){ const h=await sha256(cur.pinSalt+':'+pin); if(h!==cur.pinHash){ msg.textContent='That is not the PIN already set for Jahan.'; return; } }
      else { const salt=Math.random().toString(36).slice(2); S.progress.settings={pinSalt:salt,pinHash:await sha256(salt+':'+pin),pinAt:Date.now()}; }
      unlockedUntil=Date.now()+10*60*1000; S.dirty=true; persist(); await push(); toast('Setup saved ✓'); render();
    };
    return;
  }
  if(!parentUnlocked()){
    v.innerHTML=`<div class="card"><h2>Parent area</h2><p class="muted">Check workouts, OK jobs, read homework and mark weeks paid.</p><button id="unl" class="big">Enter PIN</button></div>`;
    v.querySelector('#unl').onclick=async()=>{ if(await askPin()) render(); };
    return;
  }
  // recent days
  const days=[]; for(let i=0;i<7;i++){ const s=addDays(TODAY,-i); if(s>=START_DATE) days.push(s); }
  const weeks=allWeeks();
  v.innerHTML=`
  <div class="card"><h2>Last 7 days</h2>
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
    <table><tr><th>Week</th><th>Who pays</th><th class="r">Total</th><th></th></tr>
    ${weeks.map(w=>`<tr><td>${nice(w.ws,{weekday:undefined,month:'short'})}–${nice(w.we,{weekday:undefined,month:'short'})}</td><td>${w.owner==='Dad'?'Dad':'Mom'}</td><td class="r money">${money(w.total)}</td><td><button class="${w.paid?'secondary':'green'}" data-paid="${w.ws}">${w.paid?'Paid ✓':'Mark paid'}</button></td></tr>`).join('')}
    </table></div>
  <div class="card"><h2>Settings</h2>
    <div class="small muted">Sync: ${esc(syncMsg||'')}${S.lastSync?' · last saved '+new Date(S.lastSync).toLocaleString('en-CA'):''}</div>
    <div class="row" style="margin-top:10px"><button class="secondary" id="syncnow">Sync now</button><button class="secondary" id="chpin">Change PIN</button><button class="ghost" id="lock">Lock</button></div>
  </div>`;
  v.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{ const [s,r]=b.dataset.r.split('|'); const d=day(s); d.workout=d.workout||{reps:{}}; d.workout.status=r; d.workout.ratedAt=Date.now(); touch(s); render(); });
  v.querySelectorAll('[data-ok],[data-no]').forEach(b=>b.onclick=()=>{ const [s,uid]=(b.dataset.ok||b.dataset.no).split('|'); const p=(day(s).paid||[]).find(x=>x.uid===uid); if(p){ p.status=b.dataset.ok?'ok':'no'; p.ratedAt=Date.now(); } touch(s); render(); });
  v.querySelectorAll('[data-paid]').forEach(b=>b.onclick=()=>{ const ws=b.dataset.paid; const cur=S.progress.weeksPaid[ws]; S.progress.weeksPaid[ws]={paid:!(cur&&cur.paid), at:Date.now(), amount:weekSummary(ws).total}; S.dirty=true; persist(); scheduleSave(); render(); });
  v.querySelector('#syncnow').onclick=async()=>{ await pull(); await push(); render(); };
  v.querySelector('#lock').onclick=()=>{ unlockedUntil=0; render(); };
  v.querySelector('#chpin').onclick=()=>{
    v.insertAdjacentHTML('beforeend',`<div class="card" id="pinbox"><label>New 4-digit PIN</label><input type="tel" id="np" maxlength="4" inputmode="numeric"><button style="margin-top:10px" id="npsave">Save new PIN</button></div>`);
    v.querySelector('#npsave').onclick=async()=>{ const p=v.querySelector('#np').value.trim(); if(!/^\d{4}$/.test(p)){ toast('4 digits please'); return; } const salt=Math.random().toString(36).slice(2); S.progress.settings={pinSalt:salt,pinHash:await sha256(salt+':'+p),pinAt:Date.now()}; S.dirty=true; persist(); scheduleSave(); toast('PIN changed'); render(); };
  };
}

// ---------- Start ----------
(async function start(){
  render();
  if('serviceWorker' in navigator){ try{ navigator.serviceWorker.register('sw.js'); }catch(e){} }
  if(await pull()){ setSync(S.token?'Synced ✓':''); render(); if(S.dirty) scheduleSave(); }
  document.addEventListener('visibilitychange',async()=>{ if(document.visibilityState==='visible'){ TODAY=todayStr(); await pull(); render(); } });
})();
