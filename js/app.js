// Routing, header preset sync, workflow strip, materials, lessons and FS 2027 rules views.
(function(){
const inited={};
const TITLES={
  chassis:'Chassis — FS Design Lab',
  suspension:'Suspension — FS Design Lab',
  packaging:'Packaging — FS Design Lab',
  tunnel:'Wind Tunnel — FS Design Lab',
  materials:'Materials — FS Design Lab',
  lessons:'Lessons Learned — FS Design Lab',
  rules:'FS Rules 2027 Sheet — FS Design Lab',
  terms:'Terms — FS Design Lab',
  privacy:'Privacy & Data — FS Design Lab',
  licences:'Licences — FS Design Lab',
  solvers:'Solvers — FS Design Lab',
  team:'Team Projects — FS Design Lab',
};
const views=Object.assign({chassis:()=>FS.initChassis(),suspension:()=>FS.initSusp(),packaging:()=>FS.initPack(),tunnel:()=>FS.initAero(),materials:matUI,lessons:lessonUI,rules:rulesUI,terms:()=>FS.initTerms(),privacy:()=>FS.initPrivacy(),licences:()=>FS.initLicences()},FS.extraViews||{});

function route(){
  let h=location.hash.slice(1); if(!views[h])h='chassis';
  document.querySelectorAll('section.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+h));
  document.querySelectorAll('nav a, .flow-bar a').forEach(a=>{
    const on=a.getAttribute('href')==='#'+h;
    if(on) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  document.title=TITLES[h]||'FS preliminary design lab';
  if(!inited[h]){
    inited[h]=true;
    try{views[h]()}catch(e){console.error(e);document.getElementById('v-'+h).insertAdjacentHTML('beforeend',`<p class="msg bad">This section hit an error: ${FS.esc(e.message)}</p>`)}
  } else if(h==='packaging'&&FS.packRefresh){
    FS.packRefresh();
  }
  window.scrollTo(0,0);
}
window.addEventListener('hashchange',route);
// Global drop guard so dropping a file outside a dropzone never navigates the browser away
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{if(!e.target.closest('.drop'))e.preventDefault()});
document.getElementById('carBtn').onclick=()=>FS.toggleDrawer(true);
document.getElementById('scrim').onclick=()=>FS.toggleDrawer(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape')FS.toggleDrawer(false)});
FS.on('materials',()=>{if(inited.materials)matUI()});

// Header preset switcher
const ps=document.getElementById('presetSel');
if(ps&&FS.PRESETS){
  ps.innerHTML=Object.values(FS.PRESETS).map(p=>`<option value="${FS.esc(p.id)}">${FS.esc(p.short||p.name)}</option>`).join('');
  ps.value=FS.getPresetMeta().base;
  ps.onchange=()=>{if(FS.applyPreset)FS.applyPreset(ps.value)};
}
if(FS.updateHeaderChip) FS.updateHeaderChip();

// Dismissible workflow strip
const flowBar=document.getElementById('flowBar');
if(flowBar){
  try{if(localStorage.getItem('fs.flowHidden')==='1')flowBar.hidden=true}catch(e){}
  const fbClose=document.getElementById('flowClose');
  if(fbClose) fbClose.onclick=()=>{flowBar.hidden=true;try{localStorage.setItem('fs.flowHidden','1')}catch(e){}};
  const fbSetup=document.getElementById('flowSetup');
  if(fbSetup) fbSetup.onclick=()=>FS.toggleDrawer(true);
}

// Slim combined top banner dismiss (persists fs.noticeSeen)
const noticeBtn=document.getElementById('fidDismiss');
const noticeDetail=document.getElementById('fidLocal');
if(noticeBtn&&noticeDetail){
  try{if(localStorage.getItem('fs.noticeSeen'))noticeDetail.hidden=true}catch(e){}
  noticeBtn.onclick=()=>{try{localStorage.setItem('fs.noticeSeen','1')}catch(e){}noticeDetail.hidden=true};
}

function matUI(){
  const h=document.getElementById('matApp'); const all=FS.allMaterials();
  const maxS=Math.max(...all.map(m=>m.E/m.rho)), maxT=Math.max(...all.map(m=>m.Sy/m.rho));
  h.innerHTML=`<div class="cols"><div class="card"><h3>Stiffness and strength per kilogram</h3><p class="note">What matters for light structures. Longer bar is better.</p>
   <div style="display:grid;gap:6px;margin-top:8px">${all.map(m=>`<div style="display:grid;grid-template-columns:minmax(0,180px) 1fr;gap:10px;align-items:center;font-size:13px"><span>${FS.esc(m.name)}</span><span style="display:grid;gap:2px"><span style="display:block;height:8px;border-radius:2px;background:#1f5fd1;width:${(m.E/m.rho/maxS*100).toFixed(1)}%" title="Specific stiffness"></span><span style="display:block;height:8px;border-radius:2px;background:#d7261e;width:${(m.Sy/m.rho/maxT*100).toFixed(1)}%" title="Specific strength"></span></span></div>`).join('')}</div>
   <p class="note" style="margin-top:8px"><span style="color:#1f5fd1">■</span> stiffness E/ρ &nbsp; <span style="color:#d7261e">■</span> yield strength/ρ</p></div>
   <div class="card"><h3>Add a custom material</h3><p class="note">For supplier certificate values or a tested laminate. Used by Chassis and Suspension and saved in this browser.</p>
   <form id="mt-form" style="display:grid;gap:8px" novalidate>
    <div class="row"><label for="mt-name">Name</label><input id="mt-name" type="text" required placeholder="e.g. 25CrMo4 tube"></div>
    <div class="row"><label for="mt-cat">Category</label><select id="mt-cat">${['Steel','Aluminium','Other metals','Composite','Plastic'].map(c=>`<option>${c}</option>`).join('')}</select></div>
    ${FS.num('mt-E','Young\'s modulus E (GPa)',200,'any','min="0.1" max="1000" required')}
    ${FS.num('mt-nu','Poisson\'s ratio ν (0–0.49)',0.3,0.01,'min="0" max="0.49"')}
    ${FS.num('mt-rho','Density (kg/m³)',7850,'any','min="100" max="25000" required')}
    ${FS.num('mt-Sy','Yield or design strength (MPa)',300,'any','min="1" max="5000" required')}
    ${FS.num('mt-Su','Ultimate strength (MPa)',400,'any','min="1" max="6000"')}
    ${FS.num('mt-SyW','Welded yield (MPa, 0 if not welded)',0,'any','min="0" max="5000"')}
    ${FS.num('mt-Tmax','Max service temperature (°C)',100,'any','min="-100" max="2000"')}
    <p id="mt-msg" class="note" role="status" aria-live="polite" style="margin:0"></p>
    <button class="btn primary" type="submit">Add material</button></form></div></div>
   <div class="card" style="margin-top:18px"><h3>Library</h3><div class="scroll"><table class="stack"><thead><tr><th>Material</th><th>Type</th><th class="n">E GPa</th><th class="n">Density</th><th class="n">Yield MPa</th><th class="n">UTS MPa</th><th class="n">Welded yield</th><th class="n">Max °C</th><th>Notes</th><th></th></tr></thead><tbody>${all.map(m=>`<tr><td><b>${FS.esc(m.name)}</b></td><td>${FS.esc(m.cat)}</td><td class="n">${FS.fmt(m.E,1)}</td><td class="n">${FS.fmt(m.rho,0)}</td><td class="n">${FS.fmt(m.Sy,0)}</td><td class="n">${FS.fmt(m.Su,0)}</td><td class="n">${m.SyW?FS.fmt(m.SyW,0):'–'}</td><td class="n">${m.Tmax!=null?FS.esc(FS.fmt(Number(m.Tmax),0)):'–'}</td><td style="font-size:13px">${FS.esc(m.note||'Custom')}</td><td>${m.custom?`<button class="btn small" data-del="${FS.esc(m.id)}" type="button">Delete</button>`:''}</td></tr>`).join('')}</tbody></table></div>
   <p class="note">Typical handbook values for preliminary design. Custom steels are treated as alternative materials (T 3.2.2) requiring SES equivalence; baseline steel properties are defined in T 3.2.4.</p></div>`;

  h.querySelector('#mt-form').addEventListener('submit',e=>{
    e.preventDefault();
    const msg=document.getElementById('mt-msg');
    const name=document.getElementById('mt-name').value.trim();
    const E=parseFloat(document.getElementById('mt-E').value);
    const nu=parseFloat(document.getElementById('mt-nu').value);
    const rho=parseFloat(document.getElementById('mt-rho').value);
    const Sy=parseFloat(document.getElementById('mt-Sy').value);
    const Su=parseFloat(document.getElementById('mt-Su').value);
    const SyW=parseFloat(document.getElementById('mt-SyW').value)||0;
    const Tmax=parseFloat(document.getElementById('mt-Tmax').value);
    if(!name){msg.textContent='Please enter a material name.';msg.style.color='var(--bad)';return}
    if(!(E>0&&Number.isFinite(E))){msg.textContent='Young\'s modulus E must be greater than 0.';msg.style.color='var(--bad)';return}
    if(!(rho>0&&Number.isFinite(rho))){msg.textContent='Density must be greater than 0.';msg.style.color='var(--bad)';return}
    if(!(Sy>0&&Number.isFinite(Sy))){msg.textContent='Yield strength must be greater than 0.';msg.style.color='var(--bad)';return}
    if(!Number.isFinite(nu)||nu<0||nu>=0.5){msg.textContent='Poisson\'s ratio must be between 0 and 0.49.';msg.style.color='var(--bad)';return}
    const m={id:'c'+Date.now(),custom:true,baselineSteel:false,name,cat:document.getElementById('mt-cat').value,E,nu,rho,Sy,Su:Su>0?Su:Sy,SyW:Math.max(0,SyW),Tmax:Number.isFinite(Tmax)?Tmax:100,weld:SyW>0,note:'Custom'};
    FS.customMaterials.push(m); FS.saveCustomMaterials(); FS.emit('materials');
    if(FS.toast) FS.toast(`Added material: ${m.name}`);
  });
  h.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{
    const id=b.dataset.del;
    const removed=FS.customMaterials.find(m=>m.id===id);
    if(!removed) return;
    const prev=FS.clone(FS.customMaterials);
    FS.customMaterials=FS.customMaterials.filter(m=>m.id!==id);
    FS.saveCustomMaterials(); FS.emit('materials');
    if(FS.toast) FS.toast(`Deleted ${removed.name} (any tubes using it fell back to baseline steel)`,()=>{FS.customMaterials=prev;FS.saveCustomMaterials();FS.emit('materials')});
  });
}

function lessonUI(){
  const h=document.getElementById('lessonApp'); const syss=[...new Set(FS.LESSONS.map(l=>l.sys))]; let f='All',q='';
  const tabName={chassis:'Chassis',suspension:'Suspension',packaging:'Packaging',tunnel:'Wind tunnel',rules:'Rules sheet'};
  h.innerHTML=`<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><input id="ls-q" type="search" placeholder="Search, for example radiator or connector" style="max-width:360px" aria-label="Search lessons"><div class="filters" id="ls-f">${['All',...syss].map(s=>`<button class="btn small" type="button" aria-pressed="${s==='All'}">${FS.esc(s)}</button>`).join('')}</div></div><p class="note" id="ls-n"></p><div id="ls-list" style="display:grid;gap:12px"></div>`;
  const draw=()=>{
    const ql=q.trim().toLowerCase();
    // Search lesson values ONLY, never JSON field keys like "why"/"fix"/"rules" (fixes F2!)
    const items=FS.LESSONS.filter(l=>{
      if(f!=='All'&&l.sys!==f) return false;
      if(!ql) return true;
      const hay=[l.sys,l.t,l.sym,l.why,l.rules,...(Array.isArray(l.fix)?l.fix:[])].join(' ').toLowerCase();
      return hay.includes(ql);
    });
    document.getElementById('ls-n').textContent=`${items.length} of ${FS.LESSONS.length} problems`;
    document.getElementById('ls-list').innerHTML=items.map(l=>`<article class="lesson"><div class="note">${FS.esc(l.sys)}</div><h3>${FS.esc(l.t)}</h3><dl><dt>Symptoms</dt><dd>${FS.esc(l.sym)}</dd><dt>Why</dt><dd>${FS.esc(l.why)}</dd><dt>Fixes teams use</dt><dd><ul style="margin:0;padding-left:18px">${l.fix.map(x=>`<li>${FS.esc(x)}</li>`).join('')}</ul></dd><dt>Rules</dt><dd>${FS.esc(l.rules)}</dd></dl>${l.tab?`<p style="margin:8px 0 0"><a href="#${l.tab}">Work on this in ${tabName[l.tab]}</a></p>`:''}</article>`).join('')||'<p>No matches.</p>';
  };
  h.querySelector('#ls-q').addEventListener('input',e=>{q=e.target.value;draw()});
  h.querySelector('#ls-f').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;f=b.textContent;h.querySelectorAll('#ls-f button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));draw()});
  draw();
  h.insertAdjacentHTML('beforeend','<p class="note" style="margin-top:14px">Compiled from widely shared Formula Student design and scrutineering experience, not from any one team\'s report.</p>');
}

function rulesUI(){const rows=[
  ['General','Wheelbase','≥ 1525 mm','T 2.9.1'],
  ['General','Smaller track vs larger','≥ 75 %','T 2.9.2'],
  ['General','Static ground clearance','≥ 30 mm, driver included; no sliding skirts','T 2.2.1–2.2.2'],
  ['General','Wheel travel','≥ 50 mm usable, ≥ 25 mm jounce with driver','T 2.5.1'],
  ['General','Side & rear tyre keep-out','75 mm fore/aft of tyres laterally; rear 150 mm inboard up to 700 mm height','T 2.1.3'],
  ['General','Variable forward keep-out (2027)','Two 75 × 250 mm cuboids on ground ahead of front tyres','T 2.1.4'],
  ['General','Tilt test','60° with tallest driver, fluids full, no leaks, all wheels on table','T 2.9.3, IN 7.1'],
  ['Chassis','Main and front hoop, shoulder bar (steel)','wall ≥ 2.0 mm, A ≥ 173 mm², I ≥ 11 320 mm⁴','T 3.2.1'],
  ['Chassis','Impact structure, bulkhead, hoop bracing, harness (steel)','wall ≥ 1.2 mm, A ≥ 119 mm², I ≥ 8509 mm⁴','T 3.2.1'],
  ['Chassis','Bulkhead support, main hoop bracing support (steel)','wall ≥ 1.2 mm, A ≥ 91 mm², I ≥ 6695 mm⁴','T 3.2.1'],
  ['Chassis','SES steel properties','E 200 GPa, Sy 305 MPa, Su 365 MPa; welded Sy 180, Su 300 MPa','T 3.2.4'],
  ['Chassis','Steel definition','Unalloyed: C ≤ 0.3 %, Mn ≤ 1.7 %, other ≤ 0.6 %. Otherwise alternative material','T 3.2.2'],
  ['Chassis','Critical mounting load cases','40 g longitudinal, 40 g lateral, 20 g vertical','T 3.3.1'],
  ['Chassis','Upper side impact structure','240–320 mm above lowest inside chassis point','T 3.15'],
  ['Chassis','Main hoop','One piece uncut steel tube; above SIS < 10° from vertical','T 3.9.1–3.9.2'],
  ['Chassis','Front hoop','No part more than 20° from vertical','T 3.10.3'],
  ['Chassis','Main hoop bracing','Attached ≤ 160 mm below top, included angle ≥ 30°, straight','T 3.11.3–3.11.4'],
  ['Chassis','Impact attenuator','≥ 100 H × 200 W × 200 L mm, ≤ 350 mm above ground, 300 kg @ 7 m/s ≤ 20 g avg / 40 g peak','T 3.17–3.19'],
  ['Cockpit','Percy template','200 mm hip & shoulder circles 490 mm apart, 300 mm head 280 mm from shoulders; hip to pedals ≥ 915 mm','T 4.3.2–4.3.4'],
  ['Cockpit','Helmet clearance','≥ 50 mm below main–front hoop line and main–brace line','T 4.3.1'],
  ['Cockpit','Steering wheel & free play','≤ 250 mm behind front hoop, ≤ 7° free play','T 2.8.4–2.8.8'],
  ['Aero','Ahead of front tyres (2027)','Height < 350 mm; forward extension ≤ 700 mm ahead of front tyres','T 8.2.1, T 8.2.3'],
  ['Aero','Behind head restraint (2027)','Height < 1100 mm; rearward extension ≤ 250 mm behind rear tyres','T 8.2.1, T 8.2.3'],
  ['Aero','Width between rear tyre top and 700 mm','At least 150 mm inboard of inner face of rear tyres','T 8.2.2'],
  ['Aero','Width between 700 and 1100 mm','Not outboard of outer face of rear tyres','T 8.2.2'],
  ['Aero','Strength & deflection','200 N over 225 cm² ≤ 10 mm deflection; 50 N anywhere ≤ 25 mm','T 8.3'],
  ['Aero','Active air devices','Combined max rated power of fans/turbines ≤ 500 W','T 11.11.1'],
  ['Aero','Edge radii','≥ 3 mm forward-facing edges, ≥ 1 mm elsewhere; ≥ 38 mm nose radius','T 2.3.4, T 2.4.1'],
  ['EV','Max TS power','≤ 80 kW at accumulator outlet (regen unrestricted)','EV 2.2.1, EV 2.2.3'],
  ['EV','Max TS current','≤ 500 A at accumulator outlet','EV 2.2.2'],
  ['EV','Max TS voltage','≤ 600 V DC','EV 4.1.1'],
  ['EV','Accumulator sections','≤ 120 V DC, ≤ 6 MJ, ≤ 12 kg per section','EV 5.3.4'],
  ['EV','Cell temperature','Max 60 °C or datasheet limit, whichever is lower','EV 5.8.4'],
  ['EV','Rain test','120 s spray + 120 s after without IMD triggering','IN 9.2.7'],
  ['CV','Engine & restrictor','4-stroke piston ≤ 710 cm³; 20 mm petrol / 19 mm E85 single circular restrictor','CV 1.1.1, CV 1.7.2'],
  ['CV','Noise','110 dB(C) at 15.25 m/s mean piston speed; 103 dB(C) at idle','CV 3.2'],
  ['All','Brakes & BSPD','4-wheel dual hydraulic; 2 kN pedal; BSPD ≤ 30 bar + ≥ 5 kW (EV) or > 25% throttle > 500 ms','T 6.1, T 11.6'],
  ['All','Firewall','Between driver and fuel, hydraulic, coolant, and TS systems','T 4.8'],
 ];
 document.getElementById('rulesApp').innerHTML=`<div class="scroll"><table class="stack"><thead><tr><th>Area</th><th>Item</th><th>Requirement</th><th>Rule</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${FS.esc(r[0])}</td><td>${FS.esc(r[1])}</td><td>${FS.esc(r[2])}</td><td style="white-space:nowrap">${FS.esc(r[3])}</td></tr>`).join('')}</tbody></table></div><p class="note">Summarised from Formula Student Rules 2027, Version 1.0 (Formula Student Germany). Official rules always take priority. <a href="#licences">Credits</a></p>`;
}
route();
})();
