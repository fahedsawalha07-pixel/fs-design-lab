// Desktop app features: project files, real solvers (CalculiX, gmsh, FluidX3D, OpenFOAM) and shared team projects.
// On the website this file only adds a link to the desktop download; everything else runs inside the desktop app.
(function(){
const D=window.fsDesktop;
const esc=s=>FS.esc(s==null?'':s);

// ---- capture the browser frame solver's inputs so the chassis can be re-solved in CalculiX with identical loads ----
if(FS.solveFrame&&!FS.solveFrame.__fsCapture){
  const orig=FS.solveFrame;
  FS.solveFrame=function(model,loads,fixed){const res=orig.apply(this,arguments);
    if(!FS._frameCapture||FS._frameCapture.model!==model)FS._frameCapture={model,calls:[],at:Date.now()};
    FS._frameCapture.calls.push({loads:Float64Array.from(loads),fixed:[...fixed],res});return res};
  FS.solveFrame.__fsCapture=true;
}

if(!D){ // website: offer the desktop app
  document.addEventListener('DOMContentLoaded',()=>{const cb=document.getElementById('carBtn');if(!cb||!cb.parentNode)return;
    const a=document.createElement('a');a.href='https://github.com/fahedsawalha07-pixel/fs-design-lab/releases/latest';a.className='btn small dk-dl-link';a.textContent='Desktop app';a.title='Windows app with CalculiX, FluidX3D and OpenFOAM solvers and shared team projects';a.style.textDecoration='none';a.style.display='inline-flex';a.style.alignItems='center';
    cb.parentNode.insertBefore(a,cb)});
  return;
}

// ---------------------------------------------------------------- helpers ----------------------------------------------------------------
const call=async(p)=>{const r=await p;if(!r||!r.ok)throw new Error(r?r.error:'No answer from the app');return r.value};
const $=(sel,root=document)=>root.querySelector(sel);
const toast=(msg,kind='')=>{let t=$('#dk-toast');if(!t){t=document.createElement('div');t.id='dk-toast';document.body.appendChild(t)}
  t.className='dk-toast on '+kind;t.textContent=msg;clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('on'),kind==='bad'?9000:4500)};
const fail=e=>{console.error(e);toast(e.message||String(e),'bad')};
const fmt=(v,d=0)=>FS.fmt?FS.fmt(v,d):Number(v).toFixed(d);
const STATE_KEYS=k=>k.startsWith('fs.')&&k!=='fs.tab'&&k!=='fs.desktopAero'&&k!=='fs.flowHidden'&&k!=='fs.noticeSeen';
function captureState(){const s={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!STATE_KEYS(k))continue;const v=localStorage.getItem(k);try{s[k]=JSON.parse(v)}catch(e){s[k]=v}}return s}
function applyState(state){const rm=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(STATE_KEYS(k))rm.push(k)}rm.forEach(k=>localStorage.removeItem(k));
  for(const [k,v] of Object.entries(state||{}))localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v))}
const jobs=new Map(); // id -> {onLog,onProgress,resolve,reject}
// a job's first events can arrive before run.start has returned its id: keep them and replay them when the job is registered
const early=new Map();
D.on.job(e=>{const j=jobs.get(e.id);if(!j){if(!/^install-/.test(e.id)){const l=early.get(e.id)||[];l.push(e);if(l.length>200)l.shift();early.set(e.id,l);if(early.size>20)early.delete(early.keys().next().value)}return}handleJob(j,e)});
function handleJob(j,e){if(e.type==='log')j.onLog&&j.onLog(e.text);else if(e.type==='progress')j.onProgress&&j.onProgress(e);
  else if(e.type==='done'){jobs.delete(e.id);j.resolve(e.result)}else if(e.type==='error'){jobs.delete(e.id);j.reject(Object.assign(new Error(e.message),{cancelled:e.cancelled}))}}
function startJob(kind,params,{onLog,onProgress}={}){return call(D.run.start(kind,params)).then(id=>new Promise((resolve,reject)=>{const j={onLog,onProgress,resolve,reject};jobs.set(id,j);cur.job=id;
  const l=early.get(id);if(l){early.delete(id);for(const e of l)if(jobs.get(id))handleJob(j,e)}}))}
const cur={job:null};

// ---------------------------------------------------------------- styles ----------------------------------------------------------------
document.head.insertAdjacentHTML('beforeend',`<style>
@media(min-width:900px){header{flex-wrap:nowrap}header nav{flex:1 1 0}header nav a{padding:10px 9px}}
.dk-proj{display:flex;align-items:center;gap:8px;color:#c9ccd2;font-size:14px;white-space:nowrap}
.dk-proj b{color:#fff;font-weight:600;max-width:220px;overflow:hidden;text-overflow:ellipsis}
.dk-dot{width:9px;height:9px;border-radius:50%;background:#7a808a;display:inline-block}.dk-dot.ok{background:#3ccf8e}.dk-dot.warn{background:#ffc247}.dk-dot.bad{background:#ff6a5f}
.dk-toast{position:fixed;left:50%;bottom:22px;transform:translate(-50%,40px);opacity:0;background:#16181c;color:#fff;padding:10px 16px;border-radius:8px;z-index:60;max-width:min(680px,92vw);transition:.2s;white-space:pre-wrap;font-size:14px;pointer-events:none}
.dk-toast.on{opacity:1;transform:translate(-50%,0)}.dk-toast.bad{background:#7a1612}
.dk-sub{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}.dk-sub button[aria-pressed=true],.ctrl button[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.dk-log{font:12px/1.45 ui-monospace,Consolas,monospace;background:light-dark(#f6f6f4,#111316);border:1px solid var(--line);border-radius:8px;padding:8px 10px;max-height:220px;overflow:auto;white-space:pre-wrap;margin:0}
.dk-bar{height:8px;background:var(--line);border-radius:4px;overflow:hidden}.dk-bar>i{display:block;height:100%;background:var(--red);width:0;transition:width .3s}
.dk-tools td{vertical-align:middle}.dk-imgs{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}.dk-imgs img{width:100%;border-radius:8px;border:1px solid var(--line)}
.dk-banner{background:light-dark(#eef4ff,#18213a);border:1px solid var(--line);border-radius:8px;padding:10px 12px;font-size:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:10px 0}
.dk-code{font:700 28px ui-monospace,Consolas,monospace;letter-spacing:3px}
.dk-chart{width:100%;height:180px;display:block}
.dk-modal{position:fixed;inset:0;background:#0007;z-index:55;display:grid;place-items:center}.dk-modal>div{background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:18px;width:min(460px,92vw);display:grid;gap:12px}
</style>`);

// ---------------------------------------------------------------- header: project chip ----------------------------------------------------------------
const chip=document.createElement('div');chip.className='dk-proj';chip.innerHTML='<span class="dk-dot" id="dk-dot"></span><b id="dk-name">No project</b><button class="btn small" id="dk-projbtn" type="button">Project</button>';
const carBtnEl=document.getElementById('carBtn');(carBtnEl?carBtnEl.parentNode:document.querySelector('header')).insertBefore(chip,carBtnEl);
const nav=document.querySelector('header nav');
nav.insertAdjacentHTML('beforeend','<a href="#solvers">Solvers</a><a href="#team">Team</a>');
document.querySelector('main').insertAdjacentHTML('beforeend',`
<section class="view" id="v-solvers"><h2>Solvers</h2><p class="lead">Full solvers on your computer: CalculiX for the frame and machined parts, FluidX3D on your GPU for quick aero comparisons and OpenFOAM for final checks. Results are saved in the project so the whole team can see them.</p><div id="solverApp"></div></section>
<section class="view" id="v-team"><h2>Team projects</h2><p class="lead">Share a project with teammates through a private GitHub repository. Every save is a version you can go back to, and changes from different people are merged.</p><div id="teamApp"></div></section>`);
document.querySelector('.fid').innerHTML='<b>Desktop app.</b> The quick tools in each tab still use simplified physics. Use the <a href="#solvers">Solvers</a> tab to confirm with CalculiX FEA and FluidX3D or OpenFOAM CFD before you build.';

const st={project:null,dirty:false,shared:null,remote:false,gh:null};
function renderChip(){const p=st.project;$('#dk-name').textContent=p?p.project.name:'No project';
  const dot=$('#dk-dot');dot.className='dk-dot '+(!p?'':st.remote?'warn':st.dirty?'warn':'ok');
  chip.title=!p?'No project open: work is kept in this app only':st.remote?'Teammates saved changes':st.dirty?'Saving…':st.shared?'Shared project, saved':'Saved';$('#dk-projbtn').textContent=st.remote?'Project (new changes)':'Project'}

async function refreshProject(){st.project=await call(D.project.get());st.shared=st.project&&st.project.shared;renderChip();return st.project}
// autosave: watch localStorage writes from the site
let saveTimer=null;const origSet=Storage.prototype.setItem;
Storage.prototype.setItem=function(k,v){origSet.apply(this,arguments);if(this===localStorage&&STATE_KEYS(k)&&st.project){st.dirty=true;renderChip();clearTimeout(saveTimer);saveTimer=setTimeout(saveLocal,1200)}};
async function saveLocal(){if(!st.project)return;try{await call(D.project.saveState(captureState()));st.dirty=false;renderChip()}catch(e){fail(e)}}
async function saveAndSync(msg){await saveLocal();if(!st.shared){toast(st.project?'Saved.':'Create or open a project to save to a file.');return}
  try{toast('Saving to the team…');const r=await call(D.team.sync(msg));st.remote=false;renderChip();reportPull(r.pulled);toast(r.pushed?'Saved for the team.':'Nothing new to save. You have the latest version.')}catch(e){fail(e)}}
function reportPull(r){if(!r)return;if(r.conflicts&&r.conflicts.length)toast(`You and a teammate both changed: ${r.conflicts.map(c=>c.replace(/^state\.fs\./,'')).join(', ')}. Your values were kept; open Team › History to compare.`,'bad');
  else if(r.kept&&r.kept.length)toast(`A teammate changed the same file. Their copy was saved as ${r.kept.join(', ')}.`,'bad');
  if(r.updated){openApplied(true)}}
// load the project's state into the site (reloads the page once)
async function openApplied(force){const p=await refreshProject();if(!p)return;const key=p.dir+'|'+p.project.updated;
  if(!force&&sessionStorage.getItem('fslab.applied')===key)return;
  const same=JSON.stringify(Object.entries(captureState()).sort())===JSON.stringify(Object.entries(p.project.state||{}).sort());
  sessionStorage.setItem('fslab.applied',key);if(same&&!force)return;
  applyState(p.project.state);location.reload()}
async function afterOpen(p){if(!p)return;if(!Object.keys(p.project.state||{}).length){await call(D.project.saveState(captureState()))} // new project starts from what is on screen
  openApplied(true)}

function projectMenu(){modal(`<h3>Project</h3>${st.project?`<p class="note">${esc(st.project.dir)}</p>`:'<p class="note">Work is kept inside this app until you create a project file.</p>'}
  <div style="display:grid;gap:8px"><button class="btn primary" data-a="new">New project…</button><button class="btn" data-a="open">Open project folder…</button>
  ${st.project?'<button class="btn" data-a="save">Save'+(st.shared?' for the team':'')+'</button><button class="btn" data-a="reveal">Show folder</button><button class="btn" data-a="close">Close project</button>':''}<button class="btn" data-a="team">Team and sharing</button></div><div id="dk-recent"></div>`,async(a,close)=>{
    close();if(a==='new')newProject();else if(a==='open')openProject();else if(a==='save')saveAndSync();else if(a==='reveal')call(D.project.reveal()).catch(fail);
    else if(a==='close'){await call(D.project.close());await refreshProject()}else if(a==='team')location.hash='#team'});
  call(D.project.recent()).then(r=>{const h=$('#dk-recent');if(h&&r.length){h.innerHTML='<p class="note">Recent</p>'+r.map(x=>`<button class="btn small" data-dir="${esc(x.dir)}" style="margin:0 6px 6px 0">${esc(x.name)}</button>`).join('');
    h.querySelectorAll('[data-dir]').forEach(b=>b.onclick=async()=>{$('.dk-modal')&&$('.dk-modal').remove();afterOpen(await call(D.project.openPath(b.dataset.dir)).catch(fail))})}}).catch(()=>{})}
function modal(html,onAction){const m=document.createElement('div');m.className='dk-modal';m.innerHTML=`<div role="dialog" aria-modal="true">${html}<button class="btn small" data-a="x" style="justify-self:end">Close</button></div>`;
  const close=()=>m.remove();m.addEventListener('click',e=>{if(e.target===m)return close();const b=e.target.closest('[data-a]');if(b){if(b.dataset.a==='x')close();else onAction(b.dataset.a,close,m)}});document.body.appendChild(m);return m}
async function newProject(){modal(`<h3>New project</h3><div class="row wide"><label for="dk-pn">Project name</label><input id="dk-pn" value="FS ${new Date().getFullYear()+1} car"></div><p class="note">Starts from what is on screen now. You choose where the folder goes next.</p><button class="btn primary" data-a="ok">Choose folder and create</button>`,async(a,close)=>{
  const name=$('#dk-pn').value.trim();close();try{afterOpen(await call(D.project.create(name)))}catch(e){fail(e)}})}
async function openProject(){try{const p=await call(D.project.open());if(p)afterOpen(p)}catch(e){fail(e)}}
$('#dk-projbtn').onclick=projectMenu;

D.on.menu(a=>{if(a==='new')newProject();else if(a==='open')openProject();else if(a==='save')saveAndSync();else if(a==='sync')saveAndSync();else if(a==='pull')pullNow();
  else if(a==='team')location.hash='#team';else if(a.startsWith('solvers:')){solverTab=a.split(':')[1];location.hash='#solvers';if(inited.solvers)drawSolvers()}});
D.on.project(()=>afterOpen(null).then(()=>{openApplied(true)}));
D.on.team(e=>{if(e.type==='remote-changes'){st.remote=true;renderChip();if(!st.dirty)pullNow(true);else toast('A teammate saved changes. Press Save to merge them with yours.')}});
D.on.update(u=>{if(u.status==='ready')toast(`Update ${u.version} downloaded. It installs when you restart the app.`);else if(u.status==='error')console.warn('update',u.message)});
async function pullNow(quiet){if(!st.shared)return;try{await saveLocal();const r=await call(D.team.pull());st.remote=false;renderChip();if(r.updated){if(!quiet)toast('Loaded teammates\' changes.');reportPull(r)}else if(!quiet)toast('You already have the latest version.')}catch(e){fail(e)}}

// ---------------------------------------------------------------- Solvers tab ----------------------------------------------------------------
const inited={};let solverTab=sessionStorage.getItem('dk.solverTab')||'setup';sessionStorage.removeItem('dk.solverTab');
FS.extraViews={solvers:()=>{inited.solvers=true;drawSolvers()},team:()=>{inited.team=true;drawTeam()}};
window.addEventListener('hashchange',()=>{if(location.hash==='#team'&&inited.team)drawTeam()});
function drawSolvers(){const h=$('#solverApp');const tabs=[['setup','Solver setup'],['chassis','Chassis FEA'],['part','Part FEA'],['aero','Aero CFD'],['history','Run history']];
  h.innerHTML=`<div class="dk-sub" role="tablist">${tabs.map(([k,l])=>`<button class="btn small" data-t="${k}" aria-pressed="${k===solverTab}">${l}</button>`).join('')}</div><div id="dk-pane"></div>`;
  h.querySelector('.dk-sub').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;solverTab=b.dataset.t;drawSolvers()};
  ({setup:paneSetup,chassis:paneChassis,part:panePart,aero:paneAero,history:paneHistory})[solverTab]($('#dk-pane'))}
const runBox=()=>`<div class="card" id="dk-run" hidden><div style="display:flex;gap:10px;align-items:center;justify-content:space-between"><b id="dk-rl">Starting…</b><button class="btn small" id="dk-cancel" type="button">Cancel</button></div><div class="dk-bar" style="margin:8px 0"><i id="dk-rb"></i></div><pre class="dk-log" id="dk-log"></pre></div>`;
function runUi(){const box=$('#dk-run');box.hidden=false;$('#dk-log').textContent='';$('#dk-rb').style.width='2%';$('#dk-rl').textContent='Starting…';$('#dk-cancel').hidden=false;
  $('#dk-cancel').onclick=()=>cur.job&&D.run.cancel(cur.job);
  // the log keeps the last 400 lines and redraws at most once a frame, so a chatty solver cannot freeze the window
  const lines=[];let queued=false;const flush=()=>{queued=false;const l=$('#dk-log');if(!l)return;l.textContent=lines.join('\n');l.scrollTop=l.scrollHeight};
  return {onLog:t=>{for(const x of String(t).split('\n'))lines.push(x.length>400?x.slice(0,400)+'…':x);if(lines.length>400)lines.splice(0,lines.length-400);if(!queued){queued=true;requestAnimationFrame(flush)}},onProgress:e=>{if(e.p!=null&&$('#dk-rb'))$('#dk-rb').style.width=Math.round(e.p*100)+'%';if(e.label&&$('#dk-rl'))$('#dk-rl').textContent=e.label+(e.live?` · drag ${fmt(e.live.drag)} N, lift ${fmt(e.live.lift)} N`:'')},
    end:(ok,msg)=>{if($('#dk-rl'))$('#dk-rl').textContent=msg||(ok?'Finished':'Stopped');if($('#dk-rb'))$('#dk-rb').style.width=ok?'100%':$('#dk-rb').style.width;if($('#dk-cancel'))$('#dk-cancel').hidden=true}}}
async function guardedRun(kind,params,onDone){const ui=runUi();try{const r=await startJob(kind,params,ui);ui.end(true,r.saved?'Finished and saved to the project':'Finished (open a project to keep results)');onDone(r)}catch(e){ui.end(false,e.cancelled?'Cancelled':'Failed');if(!e.cancelled){ui.onLog(e.message);fail(new Error(e.message.split('\n')[0]))}}}
const noProjectNote=()=>st.project?'':'<div class="dk-banner">Results are kept only for this session until you create a project. <button class="btn small" type="button" onclick="document.getElementById(\'dk-projbtn\').click()">Create a project</button></div>';

// --- setup
const installs={q:Promise.resolve(),pending:new Set()};
async function paneSetup(h){h.innerHTML='<p>Checking your computer…</p>';let s;try{s=await call(D.tools.status())}catch(e){h.innerHTML=`<p class="msg">${esc(e.message)}</p>`;return}
  const row=(name,ok,detail,btns)=>`<tr><td><b>${name}</b></td><td><span class="tag ${ok?'ok':'warn'}">${ok?'Ready':'Not set up'}</span></td><td class="note">${detail}</td><td style="white-space:nowrap">${btns}</td></tr>`;
  h.innerHTML=`<div class="card" style="margin-bottom:12px"><h3>Which tab do I use?</h3><ul class="note" style="margin:0;padding-left:18px">
    <li><b>Chassis FEA</b>: the tube frame. Uses the frame from the Chassis tab, or imports one from CAD. Needs CalculiX, and gmsh to import.</li>
    <li><b>Part FEA</b>: one solid part, such as an upright or rocker (fs-test-car/fea_parts). Needs CalculiX and gmsh.</li>
    <li><b>Aero CFD</b>: drag and downforce of the whole car body (fs-test-car/aero). Needs FluidX3D, or OpenFOAM for the slower final check.</li></ul></div>
  <div class="card"><table class="dk-tools"><thead><tr><th>Tool</th><th>Status</th><th>Used for</th><th></th></tr></thead><tbody>
  ${row('CalculiX 2.24',s.ccx,s.ccx?esc(s.ccx):'Frame and part FEA. About 90 MB from conda-forge.',`<button class="btn small" data-i="ccx">${s.ccx?'Reinstall':'Install'}</button> <button class="btn small" data-l="ccx">Locate…</button>`)}
  ${row('gmsh 4.15',s.gmsh,s.gmsh?esc(s.gmsh):'Reads STEP and IGES, makes FEA meshes. About 42 MB.',`<button class="btn small" data-i="gmsh">${s.gmsh?'Reinstall':'Install'}</button> <button class="btn small" data-l="gmsh">Locate…</button>`)}
  ${row('FluidX3D',s.fluidx3d,s.fluidx3d?'Included with the app. Runs on your graphics card (OpenCL).':'Not included in this build.','')}
  ${row('OpenFOAM v2412 in Docker',s.docker&&s.docker!=='not running'&&s.dockerImage,!s.docker?'Install Docker Desktop to use this.':s.docker==='not running'?'Docker is installed but not running. Start Docker Desktop.':s.dockerImage?'Official OpenCFD image is ready.':'Docker is ready. The OpenFOAM image is about 2 GB, downloaded once.',s.docker&&s.docker!=='not running'?`<button class="btn small" data-i="openfoam-docker">${s.dockerImage?'Update image':'Download image'}</button>`:'<button class="btn small" data-x="https://www.docker.com/products/docker-desktop/">Get Docker</button>')}
  ${s.wsl!==null||navigator.userAgent.includes('Windows')?row('OpenFOAM in WSL',s.wsl&&s.wsl!=='no OpenFOAM',s.wsl&&s.wsl!=='no OpenFOAM'?esc(s.wsl):s.wsl==='no OpenFOAM'?'WSL is installed, OpenFOAM is not.':'Needs WSL (run "wsl --install" in PowerShell as administrator, then restart).',`<button class="btn small" data-w="1">Install in WSL</button>`):''}
  </tbody></table><p class="note">This computer: ${s.cores} CPU threads, ${s.memGB} GB RAM. Use one of Docker or WSL for OpenFOAM; both run the same case.</p></div>${runBox()}`;
  // Installs run one at a time: a second click queues it, and the button says so until its turn.
  h.querySelectorAll('[data-i]').forEach(b=>{if(installs.pending.has(b.dataset.i)){b.disabled=true;b.textContent='Queued'}
    b.onclick=()=>{const name=b.dataset.i;if(installs.pending.has(name))return;installs.pending.add(name);b.disabled=true;b.textContent='Queued';
      installs.q=installs.q.then(async()=>{const btn=document.querySelector(`#dk-pane [data-i="${name}"]`);if(btn)btn.textContent='Installing…';
        const ui=runUi();ui.onProgress({p:0.05,label:'Installing '+name});const id='install-'+name;
        jobs.set(id,{onLog:ui.onLog,onProgress:ui.onProgress,resolve:()=>{},reject:()=>{}});$('#dk-cancel').hidden=true;
        try{await call(D.tools.install(name));ui.end(true,'Installed '+name)}catch(e){ui.end(false,'Install of '+name+' failed');ui.onLog(e.message)}
        finally{jobs.delete(id);installs.pending.delete(name);const pane=$('#dk-pane');if(!installs.pending.size&&pane&&solverTab==='setup')paneSetup(pane)}})}});
  h.querySelectorAll('[data-l]').forEach(b=>b.onclick=async()=>{try{await call(D.tools.locate(b.dataset.l));paneSetup(h)}catch(e){fail(e)}});
  h.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>D.openExternal(b.dataset.x));
  h.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>call(D.tools.openWslInstaller()).then(()=>toast('A terminal opened. Follow it, then come back and reopen this tab.')).catch(fail));
}

// --- chassis
function chassisModel(){const cap=FS._frameCapture;if(!cap||!cap.calls.length)return null;
  const allow=m=>(m.weld&&m.SyW>0)?m.SyW:m.Sy;const nCases=(FS.chassis&&FS.chassis.cases||[]).length;
  // Guard against skipped solves (e.g. singular suspension hardpoints) mislabeling torsion as case 0
  if(cap.calls.length!==nCases+1||cap.calls.slice(0,nCases).some(c=>!c.res))return null;
  const model={nodes:cap.model.nodes.map(n=>n.x.slice()),members:cap.model.members.map((m,i)=>({n1:m.n1,n2:m.n2,D:m.sec.D,t:m.sec.t,E:m.mat.E,nu:m.mat.nu??0.29,rho:m.mat.rho,allow:allow(m.mat),g:m.g,name:(m.g||'tube')+' '+(i+1)})),cases:[]};
  cap.calls.forEach((c,ci)=>{const loads=[];for(let n=0;n<model.nodes.length;n++){const f=[c.loads[6*n],c.loads[6*n+1],c.loads[6*n+2],c.loads[6*n+3],c.loads[6*n+4],c.loads[6*n+5]];if(f.some(v=>Math.abs(v)>1e-9))loads.push([n,...f])}
    const fx={};for(const d of c.fixed){const n=Math.floor(d/6);(fx[n]=fx[n]||[]).push(d%6+1)}
    const torsion=ci===nCases;model.cases.push({id:torsion?'torsion':(FS.chassis.cases[ci]||{}).id||'c'+ci,name:torsion?'Torsion test (1 kN·m)':(FS.chassis.cases[ci]||{}).name||'Case '+(ci+1),torsion,loads,fixed:Object.entries(fx).map(([n,d])=>[+n,d])})});
  return {model,browser:cap.calls.map(c=>c.res?c.res.res.map(r=>r.vm):null)}}
function chassisInfo(){let c=null;try{c=JSON.parse(localStorage.getItem('fs.chassis')||'null')}catch(e){}
  if(c&&c.custom&&c.custom.nodes)return {custom:true,nodes:c.custom.nodes.length,members:c.custom.members.length,src:c.custom.source||''};return {custom:false}}
const frameImp={model:'',fwd:'-x',up:'+z',frontAxle:0,ground:0,res:null,vols:null,auto:false};
// Chassis tab: an import button right next to the frame, which hands the file to Solvers > Chassis FEA and finds the tubes straight away
if(FS.initChassis&&!FS.initChassis.__dk){const orig=FS.initChassis;FS.initChassis=function(){const r=orig.apply(this,arguments);try{addChassisImport()}catch(e){console.error(e)}return r};FS.initChassis.__dk=true}
function addChassisImport(){
  const btns=$('#ch-imp-btns'); if(!btns||$('#dk-chimp'))return;
  const b=document.createElement('button'); b.className='btn small'; b.id='dk-chimp'; b.type='button'; b.textContent='Import CAD (STEP/IGES)…';
  b.onclick=async()=>{try{const f=await call(D.project.importFile('cad'));if(!f)return;Object.assign(frameImp,{model:f.abs,vols:null,res:null,auto:true});solverTab='chassis';location.hash='#solvers';if(inited.solvers)drawSolvers()}catch(e){fail(e)}};
  btns.appendChild(b);
}
function paneChassis(h){const ci=chassisInfo();
  h.innerHTML=`${noProjectNote()}<p class="note" style="max-width:90ch">Chassis FEA checks the <b>tube frame</b> with CalculiX. Step 1 picks the frame, step 2 solves it with the load cases from the Chassis tab. For one machined part (upright, rocker, bracket) use <b>Part FEA</b> instead.</p>
  <div class="cols"><div class="card"><h3>1. The frame to check</h3>
   <p id="dk-ch-now">${ci.custom?`Now using <b>your imported frame</b>${ci.src?' from '+esc(ci.src):''}: ${ci.nodes} nodes, ${ci.members} tubes.`:'Now using the <b>parametric frame</b> from the Chassis tab.'} <button class="btn small" type="button" id="dk-ch-open">Open the Chassis tab</button></p>
   <details id="dk-fi" ${frameImp.res||frameImp.auto?'open':''}><summary style="cursor:pointer;font-weight:600;margin:8px 0">Import a frame from CAD (STEP or IGES)…</summary>
    <p class="note">Best: the frame on its own, as weldment tube bodies or as the 3D sketch of tube centrelines. A whole car also works if the frame body has frame, chassis or spaceframe in its name (try fs_test_car_assembly.step). Only round tubes are found.</p>
    ${fileSlot('dk-fm','',frameImp.model,{btn:'Choose STEP/IGES…'})}
    <div class="row"><label for="dk-ffwd">Nose points along</label><select id="dk-ffwd">${[['-x','−X'],['+x','+X'],['-y','−Y'],['+y','+Y'],['-z','−Z'],['+z','+Z']].map(([v,l])=>`<option value="${v}" ${frameImp.fwd===v?'selected':''}>${l}</option>`).join('')}</select></div>
    <div class="row"><label for="dk-fup">Up is</label><select id="dk-fup">${[['+z','+Z'],['+y','+Y'],['-y','−Y'],['-z','−Z']].map(([v,l])=>`<option value="${v}" ${frameImp.up===v?'selected':''}>${l}</option>`).join('')}</select></div>
    ${FS.num('dk-fax','Front axle position in the CAD file (mm along the car)',frameImp.frontAxle)}${FS.num('dk-fgr','Ground height in the CAD file (mm)',frameImp.ground)}
    <p><button class="btn" id="dk-ffind" type="button">Find the tubes</button></p><div id="dk-fres"></div></details></div>
   <div class="card"><h3>2. Solve</h3><p class="note">Uses the tube sizes, materials and load cases from the Chassis tab and solves them with CalculiX pipe beam elements, to confirm the quick numbers before you order tube.</p>
   <div class="row"><label for="dk-nseg">Elements per tube</label><select id="dk-nseg"><option>1</option><option selected>2</option><option>4</option></select></div>
   <p style="margin-top:10px"><button class="btn primary" id="dk-ch-run" type="button">Run CalculiX</button></p><div id="dk-ch-kpi"><p class="note">Results appear here.</p></div></div></div>
  ${runBox()}<div class="stage" id="dk-ch-stage" style="margin-top:14px" hidden><div class="legend"><div class="ramp"></div><div style="display:flex;justify-content:space-between"><span>0</span><span>Stress ÷ allowable</span><span>1</span></div></div></div><div id="dk-ch-table" style="margin-top:14px"></div>`;
  $('#dk-ch-open').onclick=()=>{location.hash='#chassis'};
  bindSlot('dk-fm','cad',v=>{frameImp.model=v;frameImp.vols=null;frameImp.res=null;$('#dk-fres').innerHTML='';if(v)findTubes()});
  $('#dk-ffind').onclick=()=>findTubes();if(frameImp.res)showFrameRes();else if(frameImp.auto&&frameImp.model){frameImp.auto=false;findTubes()}
  async function findTubes(){frameImp.fwd=$('#dk-ffwd').value;frameImp.up=$('#dk-fup').value;frameImp.frontAxle=+$('#dk-fax').value||0;frameImp.ground=+$('#dk-fgr').value||0;
    if(!frameImp.model){toast('Choose a STEP or IGES file first.');return}const ui=runUi();
    try{frameImp.res=await startJob('frame',{model:frameImp.model,fwd:frameImp.fwd,up:frameImp.up,frontAxle:frameImp.frontAxle,ground:frameImp.ground,vols:frameImp.vols},ui);ui.end(true,`${frameImp.res.members.length} tubes found`);showFrameRes()}
    catch(e){ui.end(false,'Failed');ui.onLog(e.message);fail(new Error(e.message.split('\n')[0]))}}
  function showFrameRes(){const r=frameImp.res;const box=$('#dk-fres');if(!r)return;
    const sizes={};r.members.forEach(m=>{const k=m.D?(m.t?`${m.D} × ${m.t} mm`:`${m.D} mm (wall not in the file)`):'no size';sizes[k]=(sizes[k]||0)+1});
    const bodies=r.bodies.filter(b=>b.tubeFaces).sort((a,b)=>(b.use-a.use)||(b.tubeFaces-a.tubeFaces));
    box.innerHTML=`<p><b>${r.nodes.length} nodes, ${r.members.length} tubes</b> (${Object.entries(sizes).map(([k,v])=>`${v} × ${esc(k)}`).join(', ')}).</p>
     ${r.warnings.map(w=>`<p class="msg">${esc(w)}</p>`).join('')}
     ${bodies.length>1?`<p class="note">Bodies with round tubes. Tick the ones that are the frame, then press Find the tubes again.</p><div class="scroll" style="max-height:160px">${bodies.map(b=>`<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-vol="${b.vol}" ${b.use?'checked':''}> ${esc(b.name||'Body '+b.vol)} <span class="note">(${b.tubeFaces} tube faces)</span></label>`).join('')}</div>`:''}
     ${framePreview(r)}
     <p><button class="btn primary" id="dk-fuse" type="button" ${r.members.length?'':'disabled'}>Use this frame</button></p>
     <p class="note">This replaces the frame in the Chassis tab. Tube sizes from the file are set per tube; tubes with no size use the rear-frame group size until you change them there. Going back to the parametric frame is one click in the Chassis tab.</p>`;
    box.querySelectorAll('[data-vol]').forEach(c=>c.onchange=()=>{frameImp.vols=[...box.querySelectorAll('[data-vol]:checked')].map(x=>+x.dataset.vol)});
    $('#dk-fuse').onclick=useFrame}
  function useFrame(){const r=frameImp.res;if(!r||!r.nodes||!r.members||!r.members.length){toast('No tubes found to load.','bad');return}
    if(r.nodes.length>400){toast(`Imported CAD frame has ${r.nodes.length} nodes (max 400 for browser beam FEA). Simplify or pick only the frame body.`,'bad');return}
    let c={};try{c=JSON.parse(localStorage.getItem('fs.chassis')||'{}')||{}}catch(e){}
    c.custom={nodes:r.nodes.map(nd=>({...nd,x:[nd.x[0],-nd.x[1],nd.x[2]]})),members:r.members.map(m=>({n1:m.n1,n2:m.n2,g:m.g||'rear'})),source:frameImp.model.split(/[\\/]/).pop()};
    c.overrides={};r.members.forEach((m,i)=>{if(m.D){const o={D:m.D};if(m.t)o.t=m.t;c.overrides[i]=o}});
    frameImp.res=null;
    if(FS.loadChassisState) FS.loadChassisState(c);
    else localStorage.setItem('fs.chassis',JSON.stringify(c));
    toast('CAD frame loaded into the Chassis tab.');
    if(inited.solvers&&solverTab==='chassis') drawSolvers()}
  $('#dk-ch-run').onclick=async()=>{let cm=chassisModel();
    if(!cm){const back=location.hash;location.hash='#chassis';await new Promise(r=>setTimeout(r,600));location.hash=back;await new Promise(r=>setTimeout(r,200));cm=chassisModel()}
    if(!cm){toast(FS._frameCapture?'The frame has unsolved load cases in the Chassis tab. Fix those before running CalculiX.':'Open the Chassis tab once so the frame is built, then come back.','bad');return}
    cm.model.nseg=+$('#dk-nseg').value;guardedRun('chassis',cm.model,r=>showChassis(r,cm))}}
// side and top views of an imported frame, as a quick check that the tubes and joints look right
function framePreview(r){if(!r.nodes.length)return '';const P=r.nodes.map(n=>n.x);const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),zs=P.map(p=>p[2]);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),z0=Math.min(...zs,0),z1=Math.max(...zs);const W=460,pad=8;
  const view=(a,b,b0,b1,label)=>{const s=(W-2*pad)/Math.max(x1-x0,1),H=Math.max(40,(b1-b0)*s+2*pad);const X=v=>pad+(v-x0)*s,Y=v=>H-pad-(v-b0)*s;
    return `<figure style="margin:6px 0"><svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;background:#f3f4f6;border-radius:6px">${r.members.map(m=>{const p=P[m.n1],q=P[m.n2];return `<line x1="${X(p[a]).toFixed(1)}" y1="${Y(p[b]).toFixed(1)}" x2="${X(q[a]).toFixed(1)}" y2="${Y(q[b]).toFixed(1)}" stroke="${m.D?'#3a3f47':'#e07b00'}" stroke-width="1.8"/>`}).join('')}${P.map(p=>`<circle cx="${X(p[a]).toFixed(1)}" cy="${Y(p[b]).toFixed(1)}" r="2" fill="#d7261e"/>`).join('')}</svg><figcaption class="note">${label}</figcaption></figure>`};
  return view(0,2,z0,z1,'Side view (front on the left, ground at the bottom)')+view(0,1,y0,y1,'Top view')}
function showChassis(r,cm){
  const real=r.cases.filter(c=>c.ok&&!c.torsion);const n=cm.model.members.length;
  if(!real.length){$('#dk-ch-kpi').innerHTML='<div class="msg bad">CalculiX did not produce a solved load case. Check the solver log above.</div>';$('#dk-ch-table').innerHTML='';return}
  const envC=new Array(n).fill(0),envB=new Array(n).fill(0);
  r.cases.forEach((c,ci)=>{if(!c.ok||c.torsion)return;c.members.forEach((m,i)=>{envC[i]=Math.max(envC[i],m.vm);const b=cm.browser[ci];if(b)envB[i]=Math.max(envB[i],b[i])})});
  const utilC=envC.map((v,i)=>v/cm.model.members[i].allow),utilB=envB.map((v,i)=>v/cm.model.members[i].allow);
  const worst=utilC.indexOf(Math.max(...utilC));const kB=FS.chassis&&FS.chassis._kt;
  $('#dk-ch-kpi').innerHTML=`<h3>Result</h3><div class="kpis"><div class="kpi ${utilC[worst]>1?'bad':utilC[worst]>0.5?'warn':'ok'}"><div class="v">${fmt(1/Math.max(utilC[worst],1e-9),2)}</div><div class="l">Lowest safety factor, CalculiX (${esc(cm.model.members[worst].g)})</div></div>
   <div class="kpi"><div class="v">${fmt(1/Math.max(utilB[worst],1e-9),2)}</div><div class="l">Same tube, quick solver</div></div>${r.kt?`<div class="kpi"><div class="v">${fmt(r.kt)}</div><div class="l">Torsional stiffness, N·m/°</div></div>`:''}
   <div class="kpi"><div class="v">${fmt(Math.max(...real.map(c=>c.umax)),2)}</div><div class="l">Largest deflection, mm</div></div></div>
   <p class="note">Differences of a few percent are normal: CalculiX includes shear deformation and uses curved stress recovery at the tube ends. Large differences point to a tube with very short length or a load path the quick model simplifies.</p>`;
  const rows=cm.model.members.map((m,i)=>({i,g:m.g,size:`${m.D} × ${m.t}`,b:envB[i],c:envC[i],u:utilC[i],d:envB[i]?(envC[i]-envB[i])/envB[i]*100:0})).sort((a,b)=>b.u-a.u);
  $('#dk-ch-table').innerHTML=`<div class="card"><h3>Tubes, worst first</h3><div class="scroll"><table class="stack"><thead><tr><th>#</th><th>Group</th><th>Tube OD × wall (mm)</th><th class="n">Quick solver σvm (MPa)</th><th class="n">CalculiX σvm (MPa)</th><th class="n">Difference</th><th class="n">Safety factor</th></tr></thead><tbody>
   ${rows.slice(0,40).map(x=>`<tr><td>${x.i+1}</td><td>${esc(x.g)}</td><td>${x.size}</td><td class="n">${fmt(x.b,1)}</td><td class="n">${fmt(x.c,1)}</td><td class="n">${x.b?(x.d>0?'+':'')+fmt(x.d,1)+' %':'–'}</td><td class="n"><span class="tag ${x.u>1?'bad':x.u>0.5?'warn':'ok'}">${fmt(1/Math.max(x.u,1e-9),2)}</span></td></tr>`).join('')}</tbody></table></div>${rows.length>40?`<p class="note">Showing 40 of ${rows.length} tubes.</p>`:''}</div>`;
  const stage=$('#dk-ch-stage');stage.hidden=false;if(!stage._vw){stage._vw=FS.viewer(stage,{carSpace:true});if(stage._vw)stage.appendChild(FS.viewButtons(stage._vw))}const vw=stage._vw;if(!vw)return;vw.clear();
  const S=1e-3;const box=new THREE.Box3();cm.model.members.forEach((m,i)=>{const a=new THREE.Vector3(...cm.model.nodes[m.n1]).multiplyScalar(S),b=new THREE.Vector3(...cm.model.nodes[m.n2]).multiplyScalar(S);
    const geo=new THREE.CylinderGeometry(m.D/2*S,m.D/2*S,a.distanceTo(b),10,1);const ms=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:new THREE.Color(FS.heatCss(utilC[i])),roughness:.55}));
    ms.position.copy(a.clone().add(b).multiplyScalar(.5));ms.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize());vw.group.add(ms);box.expandByPoint(a);box.expandByPoint(b)});
  vw.fit(box);
}

// --- part FEA
const part={model:null,faces:null,sel:{},mode:'FIX'};
// one file per slot: shows the chosen file's name and a Choose button, instead of a list that grows with every import
const baseName=v=>String(v||'').split(/[\\/]/).pop();
function fileSlot(id,label,value,{optional=false,btn='Choose file…'}={}){return `<div class="dk-file" id="${id}" data-v="${esc(value||'')}">${label?`<div class="note" style="margin:6px 0 2px">${label}</div>`:''}<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="dk-fname" style="font-weight:600;overflow-wrap:anywhere">${value?esc(baseName(value)):'<span class="note">No file chosen</span>'}</span><button class="btn small" type="button" data-pick>${btn}</button>${optional?`<button class="btn small" type="button" data-clear ${value?'':'hidden'}>Remove</button>`:''}</div></div>`}
function bindSlot(id,kind,onSet){const el=$('#'+id);const set=v=>{el.dataset.v=v||'';el.querySelector('.dk-fname').innerHTML=v?esc(baseName(v)):'<span class="note">No file chosen</span>';const c=el.querySelector('[data-clear]');if(c)c.hidden=!v;onSet(v||'')};
  el.querySelector('[data-pick]').onclick=async()=>{try{const f=await call(D.project.importFile(kind));if(f)set(f.abs)}catch(e){fail(e)}};
  const c=el.querySelector('[data-clear]');if(c)c.onclick=()=>set('');return set}
function panePart(h){
  h.innerHTML=`${noProjectNote()}<p class="note" style="max-width:90ch">Part FEA checks <b>one solid part</b>, such as an upright, rocker, wishbone or wing element, with CalculiX. Try the files in fs-test-car/fea_parts, for example front_upright.step. Not for a whole car: use Chassis FEA for the tube frame.</p><div class="tool"><div class="ctrl"><h3>1. Choose the part</h3>${fileSlot('dk-pm','',part.model,{btn:'Choose STEP/IGES…'})}
   <div class="row"><label for="dk-psz">Mesh size (mm)</label><input id="dk-psz" type="number" step="any" value="4"></div><p class="note" id="dk-psug">Smaller is more accurate but slower. After step 2 the app suggests a size for this part.</p>
   <h3>2. Show the part</h3><button class="btn" id="dk-pload" type="button">Show faces</button><p class="msg" id="dk-pwarn" hidden></p>
   <h3>3. Click the supports and the load</h3><p class="note">Choose Fixed faces and click the faces that are bolted or held. Then choose Loaded faces and click where the force goes in. Click a face again to remove it.</p>
   <div class="row2"><button class="btn small" id="dk-mfix" aria-pressed="true" type="button">Fixed faces</button><button class="btn small" id="dk-mload" aria-pressed="false" type="button">Loaded faces</button></div>
   <div class="row2">${FS.num('dk-fx','Fx (N)',0)}${FS.num('dk-fy','Fy (N)',0)}</div>${FS.num('dk-fz','Fz (N)',-1000)}<p class="note">The force is spread evenly over the loaded faces. Axes are the CAD file's axes.</p>
   <h3>4. Material, then run</h3><div class="row wide"><select id="dk-pmat">${FS.matOptions('al7075')}</select></div>${FS.num('dk-pmodes','Natural frequencies to find',3,1)}
   <button class="btn primary" id="dk-prun" type="button">Run CalculiX</button><p class="note" id="dk-psel"></p></div>
   <div><div class="stage" id="dk-pstage"><div class="legend" id="dk-plegend" hidden><div class="ramp"></div><div style="display:flex;justify-content:space-between"><span>0</span><span id="dk-plmax">σvm</span></div></div></div><div id="dk-pres"></div></div></div>${runBox()}`;
  bindSlot('dk-pm','cad',v=>{part.model=v||null;part.faces=null;part.sel={};part.result=null;if(v)loadFaces()});
  const setMode=m=>{part.mode=m;$('#dk-mfix').setAttribute('aria-pressed',m==='FIX');$('#dk-mload').setAttribute('aria-pressed',m==='LOAD')};
  $('#dk-mfix').onclick=()=>setMode('FIX');$('#dk-mload').onclick=()=>setMode('LOAD');
  $('#dk-pload').onclick=loadFaces;
  async function loadFaces(){if(!part.model){toast('Choose a STEP or IGES file first.');return}const ui=runUi();
    try{const r=await startJob('faces',{model:part.model,size:+$('#dk-psz').value||4},ui);ui.end(true,`${r.faces.length} faces`);part.faces=r.faces;part.sel={};drawFaces();
      const w=$('#dk-pwarn');w.hidden=!r.warning;w.textContent=r.warning||'';if(r.suggest)$('#dk-psug').textContent=`Suggested mesh size for this part: about ${r.suggest} mm (it is ${Math.round(r.diag)} mm across). Smaller is more accurate but slower.`}catch(e){ui.end(false,'Failed');ui.onLog(e.message)}}
  function drawFaces(result){const stage=$('#dk-pstage');if(!stage._vw){stage._vw=FS.viewer(stage);if(stage._vw){stage.appendChild(FS.viewButtons(stage._vw));stage._vw.grid.visible=false;
      stage._vw.renderer.domElement.addEventListener('click',ev=>pick(ev,stage._vw))}}const vw=stage._vw;if(!vw)return;vw.clear();const S=1e-3;const box=new THREE.Box3();
    if(result){const s=result.surface;const g=new THREE.BufferGeometry();const pos=new Float32Array(s.pos.length);const k=+($('#dk-pdef')&&$('#dk-pdef').value)||0;
      for(let i=0;i<pos.length;i++)pos[i]=(s.pos[i]+s.u[i]*k)*S;g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setIndex(s.idx);
      const col=new Float32Array(s.vm.length*3);s.vm.forEach((v,i)=>{const c=FS.heat(v/result.vmMax);col[i*3]=c[0]/255;col[i*3+1]=c[1]/255;col[i*3+2]=c[2]/255});g.setAttribute('color',new THREE.BufferAttribute(col,3));g.computeVertexNormals();
      vw.group.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.6,side:THREE.DoubleSide})));g.computeBoundingBox();box.union(g.boundingBox);$('#dk-plegend').hidden=false;$('#dk-plmax').textContent=fmt(result.vmMax)+' MPa'}
    else if(part.faces){for(const f of part.faces){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(f.tris,v=>v*S),3));g.computeVertexNormals();
      const s=part.sel[f.id];const ms=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:s==='FIX'?0x1f5fd1:s==='LOAD'?0xd7261e:0xb8bcc4,roughness:.6,side:THREE.DoubleSide}));ms.userData.face=f.id;vw.group.add(ms);g.computeBoundingBox();box.union(g.boundingBox)}$('#dk-plegend').hidden=true}
    if(!stage._fitted&&!box.isEmpty()){vw.fit(box);stage._fitted=true}vw.render();
    const fx=Object.entries(part.sel).filter(([,v])=>v==='FIX').map(([k])=>k),ld=Object.entries(part.sel).filter(([,v])=>v==='LOAD').map(([k])=>k);
    $('#dk-psel').textContent=part.faces?`Fixed faces: ${fx.join(', ')||'none'} · Loaded faces: ${ld.join(', ')||'none'}`:''}
  function pick(ev,vw){if(!part.faces||part.result)return;const r=vw.renderer.domElement.getBoundingClientRect();const m=new THREE.Vector2(((ev.clientX-r.left)/r.width)*2-1,-((ev.clientY-r.top)/r.height)*2+1);
    const rc=new THREE.Raycaster();rc.setFromCamera(m,vw.camera);const hit=rc.intersectObjects(vw.group.children)[0];if(!hit)return;const id=hit.object.userData.face;
    part.sel[id]=part.sel[id]===part.mode?undefined:part.mode;if(!part.sel[id])delete part.sel[id];drawFaces()}
  $('#dk-prun').onclick=()=>{part.result=null;const fx=Object.keys(part.sel).filter(k=>part.sel[k]==='FIX').map(Number),ld=Object.keys(part.sel).filter(k=>part.sel[k]==='LOAD').map(Number);
    if(!part.faces){toast('Press Show faces and pick supports and loads first.');return}if(!fx.length||!ld.length){toast('Pick at least one fixed face and one loaded face.');return}
    const m=FS.mat($('#dk-pmat').value);const F=['fx','fy','fz'].map(k=>+$('#dk-'+k).value||0);
    guardedRun('part',{model:part.model,size:+$('#dk-psz').value||4,groups:{FIX1:fx,LOAD1:ld},fixed:['FIX1'],loads:[{group:'LOAD1',F}],material:{name:m.name,E:m.E,nu:m.nu??0.3,rho:m.rho,Sy:m.Sy},modes:+$('#dk-pmodes').value||0},r=>{
      part.result=r;$('#dk-pres').innerHTML=`<div class="kpis"><div class="kpi ${r.sf<1?'bad':r.sf<1.5?'warn':'ok'}"><div class="v">${fmt(r.sf,2)}</div><div class="l">Safety factor on yield (${esc(m.name)}, ${fmt(m.Sy)} MPa)</div></div><div class="kpi"><div class="v">${fmt(r.vmMax)} MPa</div><div class="l">Peak von Mises stress</div></div><div class="kpi"><div class="v">${fmt(r.uMax,3)} mm</div><div class="l">Largest displacement</div></div>${r.freq.length?`<div class="kpi"><div class="v">${fmt(r.freq[0])} Hz</div><div class="l">First natural frequency</div></div>`:''}</div>
        <div class="row" style="max-width:420px"><label for="dk-pdef">Deformation scale</label><input id="dk-pdef" type="range" min="0" max="${Math.max(1,Math.round(30/Math.max(r.uMax,1e-6)))}" value="0"></div>
        <p class="note">Mesh: ${fmt(r.nodes)} nodes, ${fmt(r.elements)} quadratic tetrahedra. Peak stress at a sharp inside corner keeps rising as the mesh gets finer; add a fillet in CAD or judge the stress a little away from the corner. ${r.freq.length?'Frequencies: '+r.freq.map(f=>fmt(f)+' Hz').join(', ')+'.':''} <button class="btn small" id="dk-pback" type="button">Back to faces</button></p>`;
      drawFaces(r);$('#dk-pdef').oninput=()=>drawFaces(r);$('#dk-pback').onclick=()=>{part.result=null;$('#dk-pres').innerHTML='';drawFaces()}})};
  if(part.faces)drawFaces();
}

// --- aero
const aeroP=()=>{const v=FS.vehicle||{};const a=FS.aero||{};let saved={};try{saved=JSON.parse(localStorage.getItem('fs.desktopAero')||'{}')}catch(e){}
  return Object.assign({solver:'fluidx3d',units:a.units||'mm',fwd:a.fwd||'-x',up:a.up||'+z',halfModel:false,symmetry:true,speedKmh:Math.round((a.V||60)),rho:a.rho||1.15,noseToFrontAxle:a.noseAhead||650,
    vramMB:6000,flowthroughs:4,quality:'coarse',backend:navigator.userAgent.includes('Windows')?'docker':'docker',cores:Math.max(1,(navigator.hardwareConcurrency||4)-2),body:'',frontWheels:'',rearWheels:''},saved,{wheelbase:v.wheelbase||1550})};
function paneAero(h){const p=aeroP();const sv=()=>localStorage.setItem('fs.desktopAero',JSON.stringify(p));
  const sel=(id,label,opts,val)=>`<div class="row"><label for="${id}">${label}</label><select id="${id}">${opts.map(([v,l])=>`<option value="${v}" ${String(v)===String(val)?'selected':''}>${l}</option>`).join('')}</select></div>`;
  h.innerHTML=`${noProjectNote()}<p class="note" style="max-width:90ch">Aero CFD runs real CFD on the <b>outside shape of the car</b>: drag, downforce and balance. Load the body as STL or STEP (for the test car: fs-test-car/aero/body.stl, plus front_wheels.stl and rear_wheels.stl). The website's Wind tunnel is the quick estimate; this is the full simulation.</p><div class="tool"><div class="ctrl"><h3>Car model</h3>
   ${['body','frontWheels','rearWheels'].map(k=>fileSlot('dk-a-'+k,{body:'Body (required)',frontWheels:'Front wheels (optional, rotate)',rearWheels:'Rear wheels (optional, rotate)'}[k],p[k],{optional:k!=='body',btn:'Choose STL/STEP…'})).join('')}
   ${sel('dk-a-units','STL units',[['mm','mm'],['cm','cm'],['m','m'],['in','inch']],p.units)}${sel('dk-a-fwd','Nose points along',[['-x','−X'],['+x','+X'],['-y','−Y'],['+y','+Y']],p.fwd)}${sel('dk-a-up','Up is',[['+z','+Z'],['+y','+Y']],p.up)}
   <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="dk-a-half" ${p.halfModel?'checked':''}> The model is one half of the car (cut on the centre line)</label>
   ${FS.num('dk-a-nose','Nose to front axle (mm)',p.noseToFrontAxle)}${FS.num('dk-a-wb','Wheelbase (mm)',p.wheelbase)}
   <h3>Conditions</h3>${FS.num('dk-a-v','Speed (km/h)',p.speedKmh)}${FS.num('dk-a-rho','Air density (kg/m³)',p.rho)}
   <h3>Solver</h3><div class="row2"><button class="btn small" id="dk-s-fx" aria-pressed="${p.solver==='fluidx3d'}" type="button">FluidX3D (GPU)</button><button class="btn small" id="dk-s-of" aria-pressed="${p.solver==='openfoam'}" type="button">OpenFOAM</button></div>
   <div id="dk-a-fxo" ${p.solver!=='fluidx3d'?'hidden':''}><p class="note">Lattice Boltzmann LES on your graphics card. Minutes per run, best for comparing design A against B. Drag tends to read high on coarse grids. If the memory you set is more than the card can use in one run, the app lowers it automatically.</p>${FS.num('dk-a-vram','Graphics memory to use (MB)',p.vramMB,100)}${FS.num('dk-a-ft','Simulated time (car lengths of travel)',p.flowthroughs)}</div>
   <div id="dk-a-ofo" ${p.solver!=='openfoam'?'hidden':''}><p class="note">Steady RANS (k-ω SST) with snappyHexMesh. Slower; use it to check the design you pick.</p>
    ${sel('dk-a-be','Run OpenFOAM in',[['docker','Docker'],['wsl','WSL']],p.backend)}${sel('dk-a-q','Mesh',[['coarse','Coarse (about 0.5 to 1 M cells)'],['medium','Medium (2 to 4 M cells)'],['fine','Fine (6 M+ cells)']],p.quality)}
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="dk-a-sym" ${p.symmetry?'checked':''}> Half-car symmetry (half the cells, no side force)</label>${FS.num('dk-a-cores','CPU cores',p.cores,1)}</div>
   <button class="btn primary" id="dk-a-run" type="button">Run</button></div>
   <div><div class="card" id="dk-a-res"><h3>Result</h3><p class="note">Run a case to see drag, downforce and balance. Results are saved to the project's run history.</p></div></div></div>${runBox()}`;
  for(const k of ['body','frontWheels','rearWheels'])bindSlot('dk-a-'+k,'any',v=>{p[k]=v;sv()});
  const read=()=>{p.units=$('#dk-a-units').value;p.fwd=$('#dk-a-fwd').value;p.up=$('#dk-a-up').value;p.halfModel=$('#dk-a-half').checked;
    p.noseToFrontAxle=+$('#dk-a-nose').value;p.wheelbase=+$('#dk-a-wb').value;p.speedKmh=+$('#dk-a-v').value;p.rho=+$('#dk-a-rho').value;p.vramMB=+$('#dk-a-vram').value;p.flowthroughs=+$('#dk-a-ft').value;
    p.backend=$('#dk-a-be').value;p.quality=$('#dk-a-q').value;p.symmetry=$('#dk-a-sym').checked;p.cores=+$('#dk-a-cores').value;sv()};
  h.addEventListener('change',read);
  const solver=s=>{p.solver=s;sv();$('#dk-s-fx').setAttribute('aria-pressed',s==='fluidx3d');$('#dk-s-of').setAttribute('aria-pressed',s==='openfoam');$('#dk-a-fxo').hidden=s!=='fluidx3d';$('#dk-a-ofo').hidden=s!=='openfoam'};
  $('#dk-s-fx').onclick=()=>solver('fluidx3d');$('#dk-s-of').onclick=()=>solver('openfoam');
  $('#dk-a-run').onclick=()=>{read();if(!p.body){toast('Choose the car body file first.');return}
    guardedRun('aero',{solver:p.solver,body:p.body,frontWheels:p.frontWheels||null,rearWheels:p.rearWheels||null,units:p.units,fwd:p.fwd,up:p.up,halfModel:p.halfModel,symmetry:p.symmetry,
      speed:p.speedKmh/3.6,rho:p.rho,vramMB:p.vramMB,flowthroughs:p.flowthroughs,quality:p.quality,cores:p.cores,backend:p.backend,noseToFrontAxle:p.noseToFrontAxle/1000,wheelbase:p.wheelbase/1000},r=>showAero(r))};
}
function chart(hist){if(!hist||hist.length<4)return '';hist=hist.slice(Math.floor(hist.length*0.1)); // skip the start-up transient
  const W=600,H=180,pad=34;const xs=hist.map(r=>r[0]),a=hist.map(r=>r[1]),b=hist.map(r=>-r[2]);
  const x0=Math.min(...xs),x1=Math.max(...xs);const lo=Math.min(0,...a,...b),hi=Math.max(...a,...b);const X=v=>pad+(v-x0)/(x1-x0||1)*(W-pad-8),Y=v=>H-20-(v-lo)/(hi-lo||1)*(H-34);
  const path=arr=>arr.map((v,i)=>(i?'L':'M')+X(xs[i]).toFixed(1)+','+Y(v).toFixed(1)).join('');
  return `<svg class="dk-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Drag and downforce history"><line x1="${pad}" x2="${W-8}" y1="${Y(0)}" y2="${Y(0)}" stroke="currentColor" opacity=".25"/><path d="${path(a)}" fill="none" stroke="#1f5fd1" stroke-width="2"/><path d="${path(b)}" fill="none" stroke="#d7261e" stroke-width="2"/>
   <text x="${pad}" y="12" font-size="12" fill="#1f5fd1">Drag (N)</text><text x="${pad+80}" y="12" font-size="12" fill="#d7261e">Downforce (N)</text><text x="${pad-4}" y="${Y(hi)+4}" font-size="11" text-anchor="end" fill="currentColor">${fmt(hi)}</text><text x="${pad-4}" y="${Y(lo)+4}" font-size="11" text-anchor="end" fill="currentColor">${fmt(lo)}</text></svg>`}
async function imgSrc(p){try{const b=await call(p.startsWith('results/')?D.project.readFile(p):D.project.readAbs(p));return URL.createObjectURL(new Blob([b],{type:'image/png'}))}catch(e){return ''}}
async function showAero(r,target){const h=target||$('#dk-a-res');const conv=r.spread==null?'':r.spread<0.03?'<span class="tag ok">settled</span>':r.spread<0.1?'<span class="tag warn">still moving a little</span>':'<span class="tag bad">not settled, run longer</span>';
  h.innerHTML=`<h3>${esc(r.solver)} result</h3><div class="kpis"><div class="kpi"><div class="v">${fmt(r.drag)} N</div><div class="l">Drag at ${fmt(r.speed*3.6)} km/h</div></div><div class="kpi ${r.downforce>0?'ok':'warn'}"><div class="v">${fmt(r.downforce)} N</div><div class="l">Downforce (negative is lift)</div></div>
   <div class="kpi"><div class="v">${fmt(r.CdA,3)}</div><div class="l">Cd·A (m²)</div></div><div class="kpi"><div class="v">${fmt(r.ClA,3)}</div><div class="l">Cl·A (m²)</div></div>${r.efficiency!=null?`<div class="kpi"><div class="v">${fmt(r.efficiency,2)}</div><div class="l">Downforce ÷ drag</div></div>`:''}
   ${r.frontShare!=null&&r.downforce>20&&r.frontShare>-0.2&&r.frontShare<1.2?`<div class="kpi"><div class="v">${fmt(r.frontShare*100)} %</div><div class="l">Downforce on the front axle</div></div>`:''}</div>
   <p class="note">Frontal area ${r.refArea?fmt(r.refArea,3)+' m²':'n/a'}${r.Cd?`, Cd ${fmt(r.Cd,2)}, Cl ${fmt(r.Cl,2)}`:''}. ${r.cells?`Mesh ${fmt(r.cells)} cells${r.half?' (half car)':''}. `:''}Convergence ${conv}.</p>${chart(r.hist)}<div class="dk-imgs" id="dk-imgs"></div>`;
  if(r.frames){const box=h.querySelector('#dk-imgs');for(const [v,f] of Object.entries(r.frames)){const src=await imgSrc(f);if(src)box.insertAdjacentHTML('beforeend',`<figure style="margin:0"><img src="${src}" alt="FluidX3D ${esc(v)} view"><figcaption class="note">${{side:'Centre-line side view, velocity',floor:'80 mm above the ground, velocity',wake:'Vortices (Q-criterion)'}[v]||esc(v)}</figcaption></figure>`)}}}

// --- history
async function paneHistory(h){const p=await refreshProject();if(!p){h.innerHTML=noProjectNote()||'<p>No project open.</p>';return}const runs=(p.project.runs||[]).slice().reverse();
  if(!runs.length){h.innerHTML='<p class="note">No runs yet. Results from every solver run are listed here and shared with the team.</p>';return}
  const key=r=>r.kind==='aero'?`${esc(r.result.solver)} · drag ${fmt(r.result.drag)} N · downforce ${fmt(r.result.downforce)} N · Cd·A ${fmt(r.result.CdA,3)}`:r.kind==='part'?`SF ${fmt(r.result.sf,2)} · ${fmt(r.result.vmMax)} MPa · ${esc(r.result.material||r.params.material&&r.params.material.name||'')}`:r.kind==='chassis'?`${r.result.kt?'kt '+fmt(r.result.kt)+' N·m/° · ':''}${(r.result.cases||[]).map(c=>esc(c.name)+' '+(c.maxU!=null?fmt(1/Math.max(c.maxU,1e-9),2):'–')).join(' · ')}`:'';
  const name=r=>r.kind==='aero'?(r.params.body||'').split('/').pop():r.kind==='part'?(r.params.model||'').split('/').pop():'Chassis';
  h.innerHTML=`<div class="card"><div class="scroll"><table class="stack"><thead><tr><th>When</th><th>Who</th><th>Run</th><th>Model</th><th>Key numbers</th><th></th></tr></thead><tbody>${runs.map((r,i)=>`<tr><td style="white-space:nowrap">${esc(new Date(r.started).toLocaleString())}</td><td>${esc(r.by||'')}</td><td>${esc({aero:'Aero CFD',part:'Part FEA',chassis:'Chassis FEA'}[r.kind]||r.kind)}</td><td>${esc(name(r))}</td><td>${key(r)}</td><td>${r.kind==='aero'?`<button class="btn small" data-v="${i}" type="button">View</button>`:''}</td></tr>`).join('')}</tbody></table></div></div><div class="card" id="dk-hv" style="margin-top:14px" hidden></div>`;
  h.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{const r=runs[+b.dataset.v];const v=$('#dk-hv');v.hidden=false;showAero(r.result,v)})}

// ---------------------------------------------------------------- Team tab ----------------------------------------------------------------
async function drawTeam(){const h=$('#teamApp');h.innerHTML='<p>Loading…</p>';let s;try{s=await call(D.gh.status())}catch(e){h.innerHTML=`<p class="msg">${esc(e.message)}</p>`;return}st.gh=s;
  if(!s.signedIn){h.innerHTML=`<div class="cols"><div class="card"><h3>Sign in with GitHub</h3><p class="note">Each teammate needs a free GitHub account. Shared projects are private repositories, so only people you invite can see them.</p>
    ${s.clientId?'<p><button class="btn primary" id="dk-gh" type="button">Sign in with GitHub</button></p><div id="dk-ghcode"></div>':''}
    <details ${s.clientId?'':'open'}><summary>Use a personal access token instead</summary><p class="note">Create a classic token with the <b>repo</b> scope at GitHub › Settings › Developer settings › Personal access tokens, then paste it here. It is stored encrypted on this computer.</p>
    <div class="row wide"><input id="dk-tok" type="password" placeholder="ghp_…" autocomplete="off"></div><p><button class="btn" id="dk-tokb" type="button">Sign in with token</button> <button class="btn small" id="dk-toklink" type="button">Open the token page</button></p></details></div></div>`;
    const gb=$('#dk-gh');if(gb){const off=D.on.ghCode(c=>{$('#dk-ghcode').innerHTML=`<div class="dk-banner"><div>Enter this code on the GitHub page that just opened:<div class="dk-code">${esc(c.code)}</div></div><button class="btn small" type="button" id="dk-reopen">Open GitHub again</button></div>`;$('#dk-reopen').onclick=()=>D.openExternal(c.url)});
      gb.onclick=async()=>{gb.disabled=true;try{await call(D.gh.signIn());off();drawTeam()}catch(e){fail(e);gb.disabled=false}}}
    $('#dk-tokb').onclick=async()=>{try{await call(D.gh.signInToken($('#dk-tok').value));drawTeam()}catch(e){fail(e)}};
    $('#dk-toklink').onclick=()=>D.openExternal('https://github.com/settings/tokens/new?scopes=repo,read:org&description=FS%20Design%20Lab');return}
  const p=await refreshProject();
  h.innerHTML=`<p class="note">Signed in as <b>${esc(s.login)}</b>. <button class="btn small" id="dk-out" type="button">Sign out</button></p>
  <div class="cols"><div class="card" id="dk-this"></div><div class="card"><h3>Invitations for you</h3><div id="dk-inv"><p class="note">Checking…</p></div><h3 style="margin-top:14px">Your shared projects</h3><div id="dk-list"><p class="note">Loading…</p></div></div></div>
  <div class="card" id="dk-hist" style="margin-top:18px" hidden></div>`;
  $('#dk-out').onclick=async()=>{await call(D.gh.signOut());drawTeam()};
  const me=$('#dk-this');
  if(!p)me.innerHTML='<h3>This project</h3><p class="note">Open or create a project first, then share it here.</p><button class="btn" type="button" onclick="document.getElementById(\'dk-projbtn\').click()">Project…</button>';
  else if(!p.shared){me.innerHTML=`<h3>Share “${esc(p.project.name)}”</h3><p class="note">Creates a private GitHub repository and uploads the project. Teammates you invite can open it from their own app.</p>
    ${FS.num('dk-repo','Repository name',esc(p.project.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')),'any','type="text"').replace('type="number" step="any"','')}
    <div class="row"><label for="dk-org">Owner</label><input id="dk-org" type="text" placeholder="${esc(s.login)} (you)"></div><p class="note">Leave owner empty for your own account, or type your club's GitHub organisation.</p><button class="btn primary" id="dk-share" type="button">Share project</button>`;
    $('#dk-share').onclick=async()=>{const b=$('#dk-share');b.disabled=true;try{await saveLocal();const r=await call(D.team.share({name:$('#dk-repo').value,org:$('#dk-org').value.trim()}));toast(`Shared as ${r.repo}. Invite your teammates next.`);drawTeam()}catch(e){fail(e);b.disabled=false}}}
  else{me.innerHTML=`<h3>${esc(p.project.name)}</h3><p class="note">Shared as <a href="https://github.com/${esc(p.shared.repo)}" id="dk-repolink">${esc(p.shared.repo)}</a>. Ctrl+S saves for everyone. Teammates' saves are picked up every minute.</p>
    <p><button class="btn primary" id="dk-sync" type="button">Save for the team</button> <button class="btn" id="dk-pull" type="button">Get latest</button> <button class="btn" id="dk-histb" type="button">History</button></p>
    <h3>Members</h3><div id="dk-mem"><p class="note">Loading…</p></div><div class="row" style="margin-top:8px"><input id="dk-invu" type="text" placeholder="GitHub username" aria-label="GitHub username to invite"><button class="btn" id="dk-invb" type="button">Invite</button></div>`;
    $('#dk-repolink').onclick=e=>{e.preventDefault();D.openExternal(`https://github.com/${p.shared.repo}`)};
    $('#dk-sync').onclick=()=>saveAndSync();$('#dk-pull').onclick=()=>pullNow();$('#dk-histb').onclick=showHistory;
    $('#dk-invb').onclick=async()=>{const u=$('#dk-invu').value.trim().replace(/^@/,'');if(!u)return;try{const r=await call(D.team.invite(u));toast(r==='invited'?`Invitation sent to ${u}. They accept it in their app's Team tab.`:`${u} is already a member.`);$('#dk-invu').value='';members()}catch(e){fail(e)}};
    const members=async()=>{try{const m=await call(D.team.members());$('#dk-mem').innerHTML=`<ul class="checks">${m.members.map(x=>`<li><span class="tag ok">${x.admin?'Owner':'Member'}</span><span>${esc(x.login)}</span></li>`).join('')}${m.pending.map(x=>`<li><span class="tag warn">Invited</span><span>${esc(x.login)}</span></li>`).join('')}</ul>`}catch(e){$('#dk-mem').innerHTML=`<p class="note">${esc(e.message)}</p>`}};members()}
  call(D.team.invites()).then(inv=>{const box=$('#dk-inv');if(!box)return;box.innerHTML=inv.length?inv.map(x=>`<div class="dk-banner"><span><b>${esc(x.from)}</b> invited you to <b>${esc(x.repo)}</b></span><button class="btn small primary" data-acc="${x.id}" data-repo="${esc(x.repo)}" type="button">Accept and open</button></div>`).join(''):'<p class="note">No invitations.</p>';
    box.querySelectorAll('[data-acc]').forEach(b=>b.onclick=async()=>{try{await call(D.team.accept(b.dataset.acc));const pj=await call(D.team.join(b.dataset.repo));if(pj){openApplied(true)}}catch(e){fail(e)}})}).catch(e=>{const b=$('#dk-inv');if(b)b.innerHTML=`<p class="note">${esc(e.message)}</p>`});
  call(D.team.list()).then(list=>{const box=$('#dk-list');if(!box)return;box.innerHTML=list.length?`<table><tbody>${list.map(x=>`<tr><td><b>${esc(x.name)}</b><div class="note">${esc(x.full)}${x.localDir?' · on this computer':''}</div></td><td style="text-align:right"><button class="btn small" data-open="${esc(x.full)}" type="button">${p&&p.shared&&p.shared.repo===x.full?'Open now':x.localDir?'Open':'Download and open'}</button></td></tr>`).join('')}</tbody></table>`:'<p class="note">None yet.</p>';
    box.querySelectorAll('[data-open]').forEach(b=>b.onclick=async()=>{try{await saveLocal();const pj=await call(D.team.join(b.dataset.open));if(pj){openApplied(true)}}catch(e){fail(e)}})}).catch(e=>{const b=$('#dk-list');if(b)b.innerHTML=`<p class="note">${esc(e.message)}</p>`});
}
async function showHistory(){const h=$('#dk-hist');h.hidden=false;h.innerHTML='<p class="note">Loading history…</p>';
  try{const list=await call(D.team.history());h.innerHTML=`<h3>History</h3><p class="note">Every team save. Loading an old version replaces what is on screen; press Save for the team afterwards to make it the current version, or Get latest to go back.</p><div class="scroll"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th></th></tr></thead><tbody>${list.map(c=>`<tr><td style="white-space:nowrap">${esc(new Date(c.date).toLocaleString())}</td><td>${esc(c.name)}</td><td>${esc(c.message.split('\n')[0])}</td><td><button class="btn small" data-sha="${esc(c.sha)}" type="button">Load this version</button></td></tr>`).join('')}</tbody></table></div>`;
    h.querySelectorAll('[data-sha]').forEach(b=>b.onclick=async()=>{try{await call(D.team.restore(b.dataset.sha));toast('Old version loaded. Save for the team to keep it.');openApplied(true)}catch(e){fail(e)}})}catch(e){h.innerHTML=`<p class="msg">${esc(e.message)}</p>`}}

// ---------------------------------------------------------------- start ----------------------------------------------------------------
openApplied(false).then(()=>{renderChip()}).catch(fail);
})();
