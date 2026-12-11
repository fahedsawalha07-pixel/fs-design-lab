// Routing, materials, lessons and rules views.
(function(){
const inited={};
const views={demo:demoUI,chassis:()=>FS.initChassis(),suspension:()=>FS.initSusp(),packaging:()=>FS.initPack(),tunnel:()=>FS.initAero(),materials:matUI,lessons:lessonUI,rules:rulesUI};
function route(){let h=location.hash.slice(1);if(!views[h]){let s=null;try{s=localStorage.getItem('fs.vehicle')}catch(e){}h=s?'chassis':'demo'}
  document.querySelectorAll('section.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+h));
  document.querySelectorAll('nav a').forEach(a=>a.toggleAttribute('aria-current',a.getAttribute('href')==='#'+h)&&a.setAttribute('aria-current','page'));
  if(!inited[h]){inited[h]=true;try{views[h]()}catch(e){console.error(e);document.getElementById('v-'+h).insertAdjacentHTML('beforeend',`<p class="msg">This section hit an error: ${FS.esc(e.message)}</p>`)}}
  else if(h==='packaging'&&FS.packRefresh)FS.packRefresh();
  try{localStorage.setItem('fs.tab',h)}catch(e){}}
window.addEventListener('hashchange',route);
document.getElementById('carBtn').onclick=()=>FS.toggleDrawer(true);
document.getElementById('scrim').onclick=()=>FS.toggleDrawer(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape')FS.toggleDrawer(false)});
FS.on('materials',()=>{if(inited.materials)matUI()});

function demoUI(){const v=FS.DEMO_VEHICLE;const p=FS.defaultFrameParams();
  const spec=[['Powertrain','Combustion, 600 cc class motorcycle engine with integrated gearbox, chain drive to a differential','CV 1'],
   ['Intake','20 mm restrictor for 98 RON petrol','CV 1.7.2'],
   ['Wheelbase and track',`${v.wheelbase} mm wheelbase; ${v.trackF} mm front and ${v.trackR} mm rear track (${Math.round(Math.min(v.trackF,v.trackR)/Math.max(v.trackF,v.trackR)*100)} %)`,'T 2.9.1–2.9.2'],
   ['Mass',`${v.massCar} kg car plus ${v.massDriver} kg driver; CG ${v.cgH} mm high, ${v.frontPct} % on the front axle`,'IN 8'],
   ['Tyres',`${v.tyreD} mm (18 in) diameter, ${v.tyreW} mm wide on 10 in rims`,'T 2.7'],
   ['Chassis','Steel tube spaceframe: hoops and shoulder bar 25.4 × 2.41 mm, impact structure and hoop bracing 25.4 × 1.65 mm, supports and the rest 25.4 × 1.25 mm, all rules baseline steel','T 3.2.1'],
   ['Hoops',`Front hoop at ${p.hoopX} mm, top ${p.hoopTopZ} mm; main hoop at ${p.mainX} mm, top ${p.mainTopZ} mm, braced rearward at about 31°`,'T 3.9–3.11'],
   ['Driver',`95th percentile template seated 35° reclined, about 920 mm from hip to pedal face (min 915), helmet clear of both hoop lines by 50 mm or more`,'T 4.3'],
   ['Suspension','Double wishbones front and rear with pushrod-operated dampers; every inboard pickup sits on or near a frame node','T 2.5'],
   ['Aero','Three-element front wing (1400 mm span, 300 mm nose gap) and three-element rear wing (1100 mm span, top below 1100 mm)','T 8.2'],
   ['Body','Simple nose, tub, sidepods and engine cover with the helmet and four wheels, for the wind tunnel','T 2.3']];
  document.getElementById('demoApp').innerHTML=`<div class="cols"><div class="card"><h3>Specification</h3><div class="scroll"><table class="stack"><thead><tr><th>Item</th><th>Demo car</th><th>Rule</th></tr></thead><tbody>${spec.map(r=>`<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td style="white-space:nowrap">${r[2]}</td></tr>`).join('')}</tbody></table></div></div>
   <div class="card"><h3>Try it</h3><p><button class="btn primary" id="demoLoad" type="button">Load the demo car into every section</button></p>
   <p class="note">This replaces the settings saved in this browser for the car setup, chassis, suspension, packaging and wind tunnel. Your custom materials stay.</p>
   <p><a href="demo-car.stl" download>Download the demo body as STL</a> (${'72 KB'}), then drop it into the wind tunnel to practise the upload. It is in millimetres with the front pointing to −X and up +Z, like a typical SolidWorks export. If the link does not download here, open the team website.</p>
   <ol style="padding-left:20px;display:grid;gap:6px">
    <li><a href="#chassis">Chassis</a>: everything passes with a safety factor of about 2. Press <i>Apply suggestions</i> to see roughly 5 kg come out of the frame, then try moving a rear pushrod pickup in Suspension and watch a tube turn red.</li>
    <li><a href="#suspension">Suspension</a>: compare front and rear link loads in braking; the LCA legs carry most of it.</li>
    <li><a href="#packaging">Packaging</a>: drag the engine forward into the main hoop and see the clash and CG warnings appear.</li>
    <li><a href="#tunnel">Wind tunnel</a>: the balance is front-heavy on purpose. Add rear wing angle or a flap until it matches the 43 % weight on the front.</li>
    <li><a href="#materials">Materials</a>: swap the rear frame to aluminium 6061-T6 in Chassis and see the welded-strength penalty.</li></ol>
   <p class="note">"Passes" means it passes the checks this site makes. A real car still needs the full SES, ESF and scrutineering checklist.</p></div></div>`;
  document.getElementById('demoLoad').onclick=()=>{try{localStorage.setItem('fs.vehicle',JSON.stringify(FS.DEMO_VEHICLE));for(const k of ['fs.chassis','fs.susp','fs.pack','fs.aero'])localStorage.removeItem(k)}catch(e){}
    Object.assign(FS.vehicle,FS.DEMO_VEHICLE);location.hash='#chassis';location.reload()};
}
function matUI(){const h=document.getElementById('matApp');const all=FS.allMaterials();
  const maxS=Math.max(...all.map(m=>m.E/m.rho)),maxT=Math.max(...all.map(m=>m.Sy/m.rho));
  h.innerHTML=`<div class="cols"><div class="card"><h3>Stiffness and strength per kilogram</h3><p class="note">What matters for light structures. Longer bar is better.</p>
   <div style="display:grid;gap:6px;margin-top:8px">${all.map(m=>`<div style="display:grid;grid-template-columns:minmax(0,180px) 1fr;gap:10px;align-items:center;font-size:13px"><span>${FS.esc(m.name)}</span><span style="display:grid;gap:2px"><span style="display:block;height:8px;border-radius:2px;background:#1f5fd1;width:${(m.E/m.rho/maxS*100).toFixed(1)}%" title="Specific stiffness"></span><span style="display:block;height:8px;border-radius:2px;background:#d7261e;width:${(m.Sy/m.rho/maxT*100).toFixed(1)}%" title="Specific strength"></span></span></div>`).join('')}</div>
   <p class="note" style="margin-top:8px"><span style="color:#1f5fd1">■</span> stiffness E/ρ &nbsp; <span style="color:#d7261e">■</span> yield strength/ρ</p></div>
   <div class="card"><h3>Add a material</h3><p class="note">For your supplier's certificate values or a tested laminate. Saved in this browser and offered in every section.</p>
   <form id="mt-form" style="display:grid;gap:8px">${FS.num('mt-name','Name','','any','type="text" required').replace('type="number" step="any"','')}
    <div class="row"><label for="mt-cat">Category</label><select id="mt-cat">${['Steel','Aluminium','Other metals','Composite','Plastic'].map(c=>`<option>${c}</option>`).join('')}</select></div>
    ${FS.num('mt-E','Young\'s modulus E (GPa)',200,'any','required')}${FS.num('mt-nu','Poisson\'s ratio',0.3)}${FS.num('mt-rho','Density (kg/m³)',7850,'any','required')}${FS.num('mt-Sy','Yield or design strength (MPa)',300,'any','required')}${FS.num('mt-Su','Ultimate strength (MPa)',400)}${FS.num('mt-SyW','Welded yield (MPa, 0 if not welded)',0)}${FS.num('mt-Tmax','Max service temperature (°C)',100)}
    <button class="btn primary" type="submit">Add material</button></form></div></div>
   <div class="card" style="margin-top:18px"><h3>Library</h3><div class="scroll"><table class="stack"><thead><tr><th>Material</th><th>Type</th><th class="n">E GPa</th><th class="n">Density</th><th class="n">Yield MPa</th><th class="n">UTS MPa</th><th class="n">Welded yield</th><th class="n">Max °C</th><th>Notes</th><th></th></tr></thead><tbody>${all.map(m=>`<tr><td><b>${FS.esc(m.name)}</b></td><td>${FS.esc(m.cat)}</td><td class="n">${m.E}</td><td class="n">${m.rho}</td><td class="n">${m.Sy}</td><td class="n">${m.Su}</td><td class="n">${m.SyW||'–'}</td><td class="n">${m.Tmax??'–'}</td><td style="font-size:13px">${FS.esc(m.note||'Custom')}</td><td>${m.custom?`<button class="btn small" data-del="${FS.esc(m.id)}" type="button">Delete</button>`:''}</td></tr>`).join('')}</tbody></table></div>
   <p class="note">Typical handbook values for preliminary design. Composite values depend heavily on layup and process; use your own coupon tests for anything structural. The rules require the SES to use the T 3.2.4 values for baseline steel.</p></div>`;
  h.querySelector('#mt-form').addEventListener('submit',e=>{e.preventDefault();const g=id=>document.getElementById('mt-'+id).value;
    const m={id:'c'+Date.now(),custom:true,name:g('name').trim()||'Custom material',cat:g('cat'),E:+g('E'),nu:+g('nu')||0.3,rho:+g('rho'),Sy:+g('Sy'),Su:+g('Su')||+g('Sy'),SyW:+g('SyW')||0,Tmax:+g('Tmax'),weld:+g('SyW')>0,note:'Custom'};
    if(!(m.E>0&&m.rho>0&&m.Sy>0))return;FS.customMaterials.push(m);FS.saveCustomMaterials();FS.emit('materials')});
  h.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{FS.customMaterials=FS.customMaterials.filter(m=>m.id!==b.dataset.del);FS.saveCustomMaterials();FS.emit('materials')});
}
function lessonUI(){const h=document.getElementById('lessonApp');const syss=[...new Set(FS.LESSONS.map(l=>l.sys))];let f='All',q='';
  const tabName={chassis:'Chassis',suspension:'Suspension',packaging:'Packaging',tunnel:'Wind tunnel',rules:'Rules sheet'};
  h.innerHTML=`<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><input id="ls-q" type="search" placeholder="Search, for example radiator or connector" style="max-width:360px" aria-label="Search lessons"><div class="filters" id="ls-f">${['All',...syss].map(s=>`<button class="btn small" type="button" aria-pressed="${s==='All'}">${s}</button>`).join('')}</div></div><p class="note" id="ls-n"></p><div id="ls-list" style="display:grid;gap:12px"></div>`;
  const draw=()=>{const ql=q.toLowerCase();const items=FS.LESSONS.filter(l=>(f==='All'||l.sys===f)&&(!ql||JSON.stringify(l).toLowerCase().includes(ql)));
    document.getElementById('ls-n').textContent=`${items.length} of ${FS.LESSONS.length} problems`;
    document.getElementById('ls-list').innerHTML=items.map(l=>`<article class="lesson"><div class="note">${FS.esc(l.sys)}</div><h3>${FS.esc(l.t)}</h3><dl><dt>Symptoms</dt><dd>${FS.esc(l.sym)}</dd><dt>Why</dt><dd>${FS.esc(l.why)}</dd><dt>Fixes teams use</dt><dd><ul style="margin:0;padding-left:18px">${l.fix.map(x=>`<li>${FS.esc(x)}</li>`).join('')}</ul></dd><dt>Rules</dt><dd>${FS.esc(l.rules)}</dd></dl>${l.tab?`<p style="margin:8px 0 0"><a href="#${l.tab}">Work on this in ${tabName[l.tab]}</a></p>`:''}</article>`).join('')||'<p>No matches.</p>'};
  h.querySelector('#ls-q').addEventListener('input',e=>{q=e.target.value;draw()});
  h.querySelector('#ls-f').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;f=b.textContent;h.querySelectorAll('#ls-f button').forEach(x=>x.setAttribute('aria-pressed',x===b));draw()});
  draw();
  h.insertAdjacentHTML('beforeend','<p class="note" style="margin-top:14px">Compiled from widely shared Formula Student design and scrutineering experience, not from any one team\'s report. Add your own team\'s lessons to your handover documents; that is where this list is most valuable.</p>');
}
function rulesUI(){const rows=[
  ['General','Wheelbase','≥ 1525 mm','T 2.9.1'],['General','Smaller track vs larger','≥ 75 %','T 2.9.2'],['General','Static ground clearance','≥ 30 mm, driver included','T 2.2.1'],['General','Wheel travel','≥ 50 mm usable, ≥ 25 mm jounce with driver','T 2.5.1'],
  ['General','Tilt test','60° with tallest driver, fluids full, no leaks, all wheels on table','IN 7.1'],
  ['Chassis','Main and front hoop, shoulder bar (steel)','wall ≥ 2.0 mm, A ≥ 173 mm², I ≥ 11 320 mm⁴','T 3.2.1'],
  ['Chassis','Impact structure, bulkhead, hoop bracing, harness attachment (steel)','wall ≥ 1.2 mm, A ≥ 119 mm², I ≥ 8509 mm⁴','T 3.2.1'],
  ['Chassis','Bulkhead support, main hoop bracing support (steel)','wall ≥ 1.2 mm, A ≥ 91 mm², I ≥ 6695 mm⁴','T 3.2.1'],
  ['Chassis','SES steel properties','E 200 GPa, Sy 305 MPa, Su 365 MPa; welded Sy 180, Su 300 MPa','T 3.2.4'],
  ['Chassis','Steel definition','Unalloyed: C ≤ 0.3 %, Mn ≤ 1.7 %, other ≤ 0.6 %. Otherwise alternative material','T 3.2.2'],
  ['Chassis','Non-structural tube','wall < 1.2 mm or I < 6695 mm⁴ is ignored for structure rules','T 3.2.5'],
  ['Chassis','Tube bend radius','≥ 3 × tube OD at the centreline','T 3.8.2'],
  ['Chassis','Main hoop','one piece of uncut steel tube; above side impact < 10° from vertical','T 3.9.1–3.9.2'],
  ['Chassis','Front hoop','no part more than 20° from vertical','T 3.10.3'],
  ['Chassis','Main hoop bracing','attached ≤ 160 mm below the top, included angle ≥ 30°, straight','T 3.11.3–3.11.4'],
  ['Chassis','Front hoop bracing','attached ≤ 50 mm below the top of the front hoop','T 3.12.2'],
  ['Cockpit','Percy template','200 mm hip and shoulder circles 490 mm apart, 300 mm head 280 mm from shoulders; hip to pedals ≥ 915 mm','T 4.3.2–4.3.4'],
  ['Cockpit','Helmet clearance','≥ 50 mm from the main hoop to front hoop line (and to the brace line if bracing goes rearward)','T 4.3.1'],
  ['Cockpit','Steering wheel','≤ 250 mm behind the front hoop; top not above the front hoop','T 2.8.6, T 2.8.8'],
  ['Cockpit','Steering free play','≤ 7° at the wheel','T 2.8.4'],
  ['Aero','Ahead of front tyres','below 350 mm; ≤ 700 mm ahead of the front tyres','T 8.2.1, T 8.2.3'],
  ['Aero','Behind the head restraint','below 1100 mm; ≤ 250 mm behind the rear tyres','T 8.2.1, T 8.2.3'],
  ['Aero','Width between rear tyre top and 700 mm','at least 150 mm inboard of the inner face of the rear tyres','T 8.2.2'],
  ['Aero','Width between 700 and 1100 mm','not outboard of the outer face of the rear tyres','T 8.2.2'],
  ['Aero','Strength','200 N over 225 cm² with ≤ 10 mm deflection; 50 N anywhere with ≤ 25 mm','T 8.3'],
  ['Aero','Edge radii','≥ 3 mm on forward-facing edges, ≥ 1 mm elsewhere','T 2.4.1'],
  ['CV','Restrictor','20 mm petrol, 19 mm E85, single circular, fixed','CV 1.7.2'],
  ['CV','Fuels','98 RON unleaded or E85, supplied at the event','CV 2.1'],
  ['CV','Noise','110 dB(C) up to the rpm at 15.25 m/s mean piston speed; 103 dB(C) at idle','CV 3.2'],
  ['CV','Exhaust','no fibrous header wrap','CV 3.1.4'],
  ['EV','Cell temperature','max 60 °C or the datasheet limit, whichever is lower','EV 5.8.4'],
  ['EV','Rain test','120 s spray and 120 s after without the IMD triggering','IN 9.2.7'],
  ['All','Brake test','all four wheels lock; EV stops on mechanical brakes with TS off','IN 11.1'],
  ['All','Firewall','between the driver and fuel, hydraulic and coolant systems (and TS for EV)','T 4.8'],
 ];
 document.getElementById('rulesApp').innerHTML=`<div class="scroll"><table class="stack"><thead><tr><th>Area</th><th>Item</th><th>Requirement</th><th>Rule</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td style="white-space:nowrap">${r[3]}</td></tr>`).join('')}</tbody></table></div><p class="note">Source: Formula Student Rules 2027 Version 1.0. Event handbooks and later rule versions can change these; check the competition website.</p>`}
route();
})();
