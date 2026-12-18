// Shared UI helpers, 3D viewer, toast/undo, car setup drawer & preset header sync.
(function(){
FS.el = (html)=>{const t=document.createElement('template');t.innerHTML=html.trim();return t.content.firstElementChild};
FS.num = (id,label,val,step='any',extra='')=>`<div class="row"><label for="${FS.esc(id)}">${label}</label><input id="${FS.esc(id)}" type="number" step="${FS.esc(step)}" value="${FS.esc(val)}" ${extra}></div>`;
FS.matOptions = (sel)=>FS.allMaterials().map(m=>`<option value="${FS.esc(m.id)}" ${m.id===sel?'selected':''}>${FS.esc(m.name)}</option>`).join('');
FS.bus = new EventTarget();
FS.emit = (n)=>FS.bus.dispatchEvent(new Event(n));
FS.on = (n,f)=>FS.bus.addEventListener(n,f);

// Global toast with optional Undo action
let toastTimer=0;
FS.toast = function(msg, undoFn){
  if(typeof document==='undefined'||!document.body) return;
  let el=document.getElementById('fs-toast');
  if(!el){
    el=document.createElement('div');
    el.id='fs-toast'; el.className='fs-toast';
    el.setAttribute('role','status'); el.setAttribute('aria-live','polite');
    document.body.appendChild(el);
  }
  el.innerHTML=`<span>${FS.esc(msg)}</span>${undoFn?' <button class="btn small" type="button" id="fs-toast-undo">Undo</button>':''}`;
  if(undoFn){
    el.querySelector('#fs-toast-undo').onclick=()=>{clearTimeout(toastTimer);el.classList.remove('on');undoFn()};
  }
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('on'), undoFn?7500:4000);
};

// 3D viewer with WebGL fallback (C4), proper dispose (E1), carSpace right-hand flip (A9), and mobile scroll guard.
FS.viewer = function(host, {carSpace=false}={}){
  if(!window.THREE){
    host.insertAdjacentHTML('afterbegin','<div class="msg" style="margin:16px">3D view needs the three.js library, which did not load. Calculations still run below.</div>');
    return null;
  }
  let renderer;
  try{
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  }catch(e){
    host.insertAdjacentHTML('afterbegin','<div class="msg" style="margin:16px">3D WebGL view is unavailable in this browser. All calculations and tables still work below.</div>');
    return null;
  }
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  host.prepend(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(35,1,0.01,200);
  camera.up.set(0,0,1); camera.position.set(-3.2,-3.4,2.2);
  scene.add(new THREE.HemisphereLight(0xffffff,0x667080,0.9));
  const dl=new THREE.DirectionalLight(0xffffff,0.7); dl.position.set(-3,-2,5); scene.add(dl);
  const grid=new THREE.GridHelper(6,24,0x8890a0,0xb8bec8); grid.rotation.x=Math.PI/2; grid.material.opacity=.35; grid.material.transparent=true; scene.add(grid);
  const group=new THREE.Group();
  if(carSpace) group.scale.y=-1;
  scene.add(group);
  const controls=new THREE.OrbitControls(camera,renderer.domElement);
  controls.target.set(0.8,0,0.35);

  // On touch devices, let users scroll the page naturally until they tap "Orbit 3D"
  let touchBtn=null;
  const isCoarse=window.matchMedia&&window.matchMedia('(pointer: coarse)').matches;
  if(isCoarse){
    controls.enabled=false;
    renderer.domElement.style.touchAction='pan-y';
    touchBtn=FS.el('<button class="btn small touch-3d" type="button" aria-pressed="false">Orbit 3D</button>');
    touchBtn.onclick=()=>{
      const on=!controls.enabled;
      controls.enabled=on;
      renderer.domElement.style.touchAction=on?'none':'pan-y';
      touchBtn.setAttribute('aria-pressed',String(on));
      touchBtn.textContent=on?'Scroll page':'Orbit 3D';
    };
    host.append(touchBtn);
  }

  let raf=0, disposed=false;
  const render=()=>{if(raf||disposed)return;raf=requestAnimationFrame(()=>{raf=0;if(!disposed)renderer.render(scene,camera)})};
  controls.addEventListener('change',render);
  const ro=new ResizeObserver(()=>{if(disposed)return;const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();render()});
  ro.observe(host);

  const fit=(box)=>{
    if(disposed||!box||box.isEmpty())return;
    const c=box.getCenter(new THREE.Vector3()), s=Math.max(0.5,box.getSize(new THREE.Vector3()).length());
    controls.target.copy(c);
    camera.position.set(c.x-s*0.85,c.y-s*0.95,c.z+s*0.6);
    camera.near=Math.max(0.005,s/200); camera.far=s*20;
    camera.updateProjectionMatrix(); controls.update(); render();
  };
  const clear=()=>{
    while(group.children.length){
      const o=group.children.pop();
      o.traverse(x=>{
        if(x.geometry)x.geometry.dispose();
        if(x.material)(Array.isArray(x.material)?x.material:[x.material]).forEach(m=>m.dispose());
      });
    }
  };
  const view=(dir)=>{
    const c=controls.target, d=camera.position.distanceTo(c);
    const v={side:[0,-1,0],top:[0.0001,0,1],front:[-1,0,0],iso:[-0.6,-0.65,0.45]}[dir];
    if(!v)return;
    const n=new THREE.Vector3(...v).normalize();
    camera.position.copy(c.clone().add(n.multiplyScalar(d)));
    controls.update(); render();
  };
  const dispose=()=>{
    if(disposed)return; disposed=true;
    if(raf) cancelAnimationFrame(raf);
    ro.disconnect(); clear(); controls.dispose();
    if(grid.geometry)grid.geometry.dispose();
    if(grid.material)grid.material.dispose();
    renderer.dispose();
    if(renderer.domElement.parentNode) renderer.domElement.remove();
    if(touchBtn&&touchBtn.parentNode) touchBtn.remove();
  };
  return {renderer,scene,camera,controls,group,render,fit,clear,view,grid,dispose};
};

FS.viewButtons = (vw)=>{
  const d=FS.el(`<div class="hud"><button class="btn small" type="button" data-v="iso">3D</button><button class="btn small" type="button" data-v="side">Side</button><button class="btn small" type="button" data-v="top">Top</button><button class="btn small" type="button" data-v="front">Front</button></div>`);
  d.addEventListener('click',e=>{const v=e.target.dataset.v;if(v&&vw)vw.view(v)});
  return d;
};

// Header car summary chip & preset dropdown sync
FS.updateHeaderChip = function(){
  const v=FS.vehicle;
  const btn=document.getElementById('carBtn');
  if(btn){
    const tot=Math.round((v.massCar||0)+(v.massDriver||0));
    btn.innerHTML=`<span class="car-pill">${FS.esc(v.type)} · ${tot} kg · ${Math.round(v.wheelbase)} mm</span> <span class="car-edit">Setup</span>`;
    btn.title=`Car setup: ${v.type}, ${tot} kg total, ${v.wheelbase} mm WB, CG ${v.cgH} mm`;
  }
  const sel=document.getElementById('presetSel');
  if(sel&&FS.getPresetMeta){
    const cur=FS.getPresetMeta().base;
    if(sel.value!==cur) sel.value=cur;
  }
};

// Car setup drawer with input validation, top close button, inert focus management, and 2027 EV metadata
const fields=[
  ['type','Powertrain',null],
  ['massCar','Car mass without driver (kg)',1,60,600],
  ['massDriver','Driver mass (kg)',1,30,150],
  ['wheelbase','Wheelbase (mm)',1,1000,3000],
  ['trackF','Front track (mm)',1,700,2000],
  ['trackR','Rear track (mm)',1,700,2000],
  ['cgH','CG height (mm)',1,50,1200],
  ['frontPct','Static weight on front (%)',0.5,10,90],
  ['tyreD','Tyre diameter (mm)',1,250,800],
  ['tyreW','Tyre width (mm)',1,80,400],
  ['mu','Peak tyre grip μ',0.05,0.2,3.5],
  ['rollFront','Front roll stiffness share (%)',1,5,95]
];

let prevFocus=null;
FS.renderDrawer = function(){
  const v=FS.vehicle, d=document.getElementById('drawer');
  const curPreset=FS.getPresetMeta?FS.getPresetMeta().base:'fs27-evo';
  const presetOpts=FS.PRESETS?Object.values(FS.PRESETS).map(p=>`<option value="${FS.esc(p.id)}" ${p.id===curPreset?'selected':''}>${FS.esc(p.name)}</option>`).join(''):'';
  const evMeta=v.type==='EV'?`<div class="card" style="margin-top:12px;background:var(--panel)"><b>FS Rules 2027 EV limits (reference)</b><p class="note" style="margin:4px 0 0">Max TS power <b>80 kW</b> (EV 2.2.1) · Max TS current <b>500 A</b> (EV 2.2.2) · Max TS voltage <b>600 V DC</b> (EV 4.1.1) · Sections ≤ 120 V / 6 MJ / 12 kg (EV 5.3.4) · Min clearance <b>30 mm</b> (T 2.2.1) · Min travel <b>50 mm / 25 mm jounce</b> (T 2.5.1).</p></div>`:'';
  d.innerHTML=`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">
    <h2 style="font-size:24px;margin:0">Car setup</h2>
    <button class="btn small" id="cvX" type="button" aria-label="Close car setup">✕</button>
   </div>
   <p class="note" style="margin-top:0">Shared across Chassis, Suspension, Packaging, and Wind Tunnel.</p>
   ${presetOpts?`<div class="card" style="margin-bottom:12px;background:var(--panel)"><label for="cv-preset" style="display:block;margin-bottom:4px;font-weight:600;color:var(--ink)">Car model preset</label><div style="display:flex;gap:8px"><select id="cv-preset">${presetOpts}</select><button class="btn small" id="cv-loadp" type="button">Load</button></div><p class="note" style="margin:6px 0 0">${FS.esc(FS.PRESETS[curPreset]?.desc||'')}</p></div>`:''}
   <div class="ctrl">`+
   fields.map(([k,l,s,mn,mx])=>k==='type'
     ? `<div class="row"><label for="cv-type">${l}</label><select id="cv-type"><option ${v.type==='CV'?'selected':''} value="CV">Combustion (CV)</option><option ${v.type==='EV'?'selected':''} value="EV">Electric (EV)</option></select></div>`
     : FS.num('cv-'+k,l,v[k],s,`min="${mn}" max="${mx}"`)).join('')+
   `</div>${evMeta}
   <div id="cvLayoutHint"></div>
   <ul class="checks" id="cvChecks" style="margin-top:14px"></ul>
   <p style="margin-top:16px"><button class="btn primary" id="cvClose" type="button">Done</button></p>`;

  const loadBtn=d.querySelector('#cv-loadp');
  if(loadBtn){
    loadBtn.onclick=()=>{
      const id=d.querySelector('#cv-preset').value;
      if(FS.applyPreset) FS.applyPreset(id);
      FS.renderDrawer();
    };
  }
  const upd=(e)=>{
    const el=e.target;
    if(el.id==='cv-preset') return;
    const prevType=v.type;
    for(const [k,l,,mn,mx] of fields){
      const inp=document.getElementById('cv-'+k); if(!inp) continue;
      if(k==='type'){v.type=inp.value==='EV'?'EV':'CV'}
      else{
        const r=FS.readNumber(inp,{min:mn,max:mx,fallback:v[k],label:l});
        if(r.ok) v[k]=r.value;
      }
    }
    FS.saveVehicle();
    FS.updateHeaderChip();
    checks();
    FS.emit('vehicle');
    if(v.type!==prevType){
      const hint=document.getElementById('cvLayoutHint');
      if(hint) hint.innerHTML=`<div class="msg" style="margin-top:10px">Switched to ${v.type}. <button class="btn small" id="cvSyncPack" type="button">Load ${v.type} packaging layout</button></div>`;
      const sp=document.getElementById('cvSyncPack');
      if(sp) sp.onclick=()=>{
        const presetId=v.type==='EV'?'fs27-evo':'classic-cv';
        if(FS.loadPackState&&FS.PRESETS[presetId]) FS.loadPackState(FS.clone(FS.PRESETS[presetId].state['fs.pack']));
        hint.innerHTML='';
        FS.toast(`Loaded ${v.type} packaging layout`);
      };
    }
  };
  d.querySelectorAll('.ctrl input,.ctrl select').forEach(e=>e.addEventListener('change',upd));
  d.querySelector('#cvClose').onclick=()=>FS.toggleDrawer(false);
  d.querySelector('#cvX').onclick=()=>FS.toggleDrawer(false);
  const checks=()=>{
    const c=FS.vehicleChecks();
    document.getElementById('cvChecks').innerHTML=c.map(x=>`<li><span class="tag ${x.ok?'ok':'bad'}">${x.ok?'Pass':'Fail'}</span><span>${FS.esc(x.t)}</span></li>`).join('');
  };
  checks();
};

FS.vehicleChecks = ()=>{
  const v=FS.vehicle;
  const r=Math.min(v.trackF,v.trackR)/Math.max(1,Math.max(v.trackF,v.trackR));
  const tilt=v.cgH>0?Math.atan(Math.min(v.trackF,v.trackR)/(2*v.cgH))*180/Math.PI:NaN;
  return [
    {ok:v.wheelbase>=1525,t:`Wheelbase ${v.wheelbase} mm, min 1525 mm (T 2.9.1)`},
    {ok:r>=0.75,t:`Smaller track is ${(r*100).toFixed(0)} % of larger, min 75 % (T 2.9.2)`},
    {ok:Number.isFinite(tilt)&&tilt>60,t:`Rigid-body rollover angle ${FS.fmt(tilt,1)}° (tilt table is 60°, IN 7.1.3; keep margin for tyre/suspension compliance).`}
  ];
};

FS.toggleDrawer = (on)=>{
  const dr=document.getElementById('drawer'), sc=document.getElementById('scrim');
  if(!dr||!sc) return;
  if(on){
    prevFocus=document.activeElement;
    dr.removeAttribute('inert'); dr.setAttribute('aria-hidden','false');
    dr.classList.add('on'); sc.classList.add('on');
    FS.renderDrawer();
    const x=document.getElementById('cvX'); if(x) x.focus();
  } else {
    dr.classList.remove('on'); sc.classList.remove('on');
    dr.setAttribute('inert',''); dr.setAttribute('aria-hidden','true');
    if(prevFocus&&typeof prevFocus.focus==='function'){prevFocus.focus();prevFocus=null}
  }
};

FS.on('vehicle',()=>FS.updateHeaderChip());
FS.on('car',()=>FS.updateHeaderChip());
})();
