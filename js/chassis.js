// Chassis section: parametric spaceframe, load cases, envelope stresses, lightening.
(function(){
const LS='fs.chassis';
const groups=Object.keys(FS.RULE_MIN);
const defSec={mainHoop:[25.4,2.41],frontHoop:[25.4,2.41],hoopBracing:[25.4,1.65],sideImpact:[25.4,1.65],bulkhead:[25.4,1.65],bulkheadSupport:[25.4,1.25],braceSupport:[25.4,1.25],floor:[25.4,1.25],rear:[25.4,1.25],frontBox:[25.4,1.25]};
const st = FS.chassis = {
  params:FS.defaultFrameParams(), groupSec:{}, overrides:{}, custom:null,
  ptMass:60, targetSF:2, cases:[
    {id:'bump',name:'Bump 3 g',ax:0,ay:0,nz:3},{id:'corner',name:'Cornering 1.5 g',ax:0,ay:1.5,nz:1},
    {id:'brake',name:'Braking 1.5 g',ax:1.5,ay:0,nz:1},{id:'combo',name:'Brake + turn 1.1 g each',ax:1.1,ay:1.1,nz:1}],
  color:'env', caseView:'bump', defScale:0, selected:-1,
};
for(const g of groups) st.groupSec[g]={D:defSec[g][0],t:defSec[g][1],mat:'ses-steel'};
try{const s=JSON.parse(localStorage.getItem(LS)||'null');if(s){Object.assign(st.params,s.params||{});Object.assign(st.groupSec,s.groupSec||{});st.overrides=s.overrides||{};st.custom=s.custom||null;st.ptMass=s.ptMass??st.ptMass;st.targetSF=s.targetSF??2;if(s.cases)st.cases=s.cases}}catch(e){}
const save=()=>{try{localStorage.setItem(LS,JSON.stringify({params:st.params,groupSec:st.groupSec,overrides:st.overrides,custom:st.custom,ptMass:st.ptMass,targetSF:st.targetSF,cases:st.cases}))}catch(e){}};

FS.getSusp = ()=>{ if(!FS.susp){let s=null;try{s=JSON.parse(localStorage.getItem('fs.susp')||'null')}catch(e){}
  FS.susp={front:s?.front||FS.defaultSusp(FS.vehicle,false), rear:s?.rear||FS.defaultSusp(FS.vehicle,true), links:s?.links||{}}} return FS.susp};

function frame(){ if(st.custom){const idx={};st.custom.nodes.forEach((n,i)=>idx[n.id]=i);return {nodes:st.custom.nodes,members:st.custom.members,idx}} return FS.buildFrame(st.params,FS.vehicle)}
function secOf(m,i){const g=st.groupSec[m.g]||{D:25.4,t:1.25,mat:'ses-steel'};const o=st.overrides[i]||{};
  const D=o.D??g.D,t=o.t??g.t,matId=o.mat||g.mat;return {...FS.tube(D,t),mat:FS.mat(matId),matId,ownMat:!!o.mat,ownSize:o.D!=null||o.t!=null,over:!!st.overrides[i]}}
function setOver(i,patch){const o={...(st.overrides[i]||{}),...patch};for(const k of Object.keys(o))if(o[k]===undefined||o[k]===null||o[k]==='')delete o[k];if(Object.keys(o).length)st.overrides[i]=o;else delete st.overrides[i]}
function migrate(fr){for(const k of Object.keys(st.overrides)){const m=fr.members[k];if(!m){delete st.overrides[k];continue}const g=st.groupSec[m.g];const o=st.overrides[k];if(g&&o.mat===g.mat)delete o.mat;if(g&&o.D===g.D&&o.t===g.t){delete o.D;delete o.t}if(!Object.keys(o).length)delete st.overrides[k]}}
const allow=(mat)=> (mat.weld && mat.SyW>0)? mat.SyW : mat.Sy;

function analyse(){
  const fr=frame(), veh=FS.vehicle, n=fr.nodes.length;
  const mem=fr.members.map((m,i)=>{const s=secOf(m,i);return {...m,sec:s,mat:s.mat}});
  const model={nodes:fr.nodes,members:mem};
  // mass
  let frameMass=0; const lens=mem.map(m=>FS.V.len(FS.V.sub(fr.nodes[m.n2].x,fr.nodes[m.n1].x)));
  mem.forEach((m,i)=>frameMass+=m.sec.A*1e-6*lens[i]*1e-3*m.mat.rho);
  // sprung mass points
  const unsprung=48, Ms=Math.max(50,veh.massCar+veh.massDriver-unsprung);
  const w=new Float64Array(n); const pick=(ids,m)=>{const ii=ids.map(id=>fr.idx[id]).filter(i=>i!==undefined);ii.forEach(i=>w[i]+=m/ii.length);return ii.length?0:m};
  let rest=Ms-veh.massDriver-st.ptMass;
  rest+=pick(['CK.loL','CK.loR','MH.loL','MH.loR','FH.loL','FH.loR'],veh.massDriver);
  rest+=pick(['MH.loL','MH.loR','R1.loL','R1.loR','R2.loL','R2.loR','R1.midL','R1.midR'],st.ptMass);
  for(let i=0;i<n;i++)w[i]+=Math.max(0,rest)/n;
  let M=0,xs=0,zs=0; for(let i=0;i<n;i++){M+=w[i];xs+=w[i]*fr.nodes[i].x[0];zs+=w[i]*fr.nodes[i].x[2]}xs/=M;zs/=M;
  // supports (3-2-1) chosen from lowest rear and front nodes
  const near=(p)=>{let b=-1,bd=1e9;fr.nodes.forEach((nd,i)=>{const d=FS.V.len(FS.V.sub(nd.x,p));if(d<bd){bd=d;b=i}});return [b,bd]};
  const susp=FS.getSusp(); const mapWarn=[]; const pickupNodes=new Set();
  const A0=near([veh.wheelbase,  200,100])[0], B0=near([veh.wheelbase,-200,100])[0], C0=near([0,200,100])[0];
  const fixed321=new Set([6*A0,6*A0+1,6*A0+2,6*B0,6*B0+2,6*C0+2]);
  // map links to nodes once
  const linkMap={};
  for(const corner of ['FL','FR','RL','RR']){const hp=corner[0]==='F'?susp.front:susp.rear;const side=corner[1]==='L'?1:-1;
    linkMap[corner]=FS.SUSP_LINKS.map(([i,o,name])=>{const p=[hp[i][0],hp[i][1]*side,hp[i][2]];const [ni,d]=near(p);pickupNodes.add(ni);if(d>25&&side===1)mapWarn.push({corner:corner[0]==='F'?'Front':'Rear',name,d,node:fr.nodes[ni].id||ni});return ni})}
  const cases=st.cases.map(c=>{
    const L=new Float64Array(6*n);
    for(let i=0;i<n;i++){L[6*i]-=w[i]*9.81*c.ax;L[6*i+1]-=w[i]*9.81*c.ay;L[6*i+2]-=w[i]*9.81*c.nz}
    const cl=FS.cornerLoads(veh,M,xs,zs,c.ax,c.ay,c.nz);
    let linkOut={};
    for(const corner of ['FL','FR','RL','RR']){const hp=corner[0]==='F'?susp.front:susp.rear;const side=corner[1]==='L'?1:-1;
      const r=FS.solveCorner(hp,cl.loads[corner],side); if(!r) continue; linkOut[corner]=r;
      r.forEach((lk,j)=>{const ni=linkMap[corner][j];for(let k=0;k<3;k++)L[6*ni+k]+=lk.onChassis[k]})}
    const sol=FS.solveFrame(model,L,fixed321);
    let resid=0; if(sol){/* reaction = imbalance */let sx=0,sy=0,sz=0;for(let i=0;i<n;i++){sx+=L[6*i];sy+=L[6*i+1];sz+=L[6*i+2]}resid=Math.hypot(sx,sy,sz)}
    return {...c,sol,cl,linkOut,resid};
  });
  // torsion
  const Lt=new Float64Array(6*n); const fixT=new Set(); const Tq=1e6;
  const rearN=[...new Set(linkMap.RL.concat(linkMap.RR))]; rearN.forEach(i=>{for(let k=0;k<3;k++)fixT.add(6*i+k)});
  const fl=[...new Set(linkMap.FL.slice(0,4))], fr2=[...new Set(linkMap.FR.slice(0,4))];
  const yL=fl.reduce((s,i)=>s+fr.nodes[i].x[1],0)/fl.length, yR=fr2.reduce((s,i)=>s+fr.nodes[i].x[1],0)/fr2.length; const span=yL-yR;
  fl.forEach(i=>Lt[6*i+2]+=Tq/span/fl.length); fr2.forEach(i=>Lt[6*i+2]-=Tq/span/fr2.length);
  const solT=FS.solveFrame(model,Lt,fixT); let kt=NaN;
  if(solT){const zl=fl.reduce((s,i)=>s+solT.u[6*i+2],0)/fl.length, zr=fr2.reduce((s,i)=>s+solT.u[6*i+2],0)/fr2.length;const th=Math.atan((zl-zr)/span)*180/Math.PI;kt=(Tq/1000)/th}
  // envelope
  const env=mem.map((m,i)=>{let vm=0,b=0,which='',N=0,Mm=0,T=0;cases.forEach(c=>{if(!c.sol)return;const r=c.sol.res[i];if(r.vm>vm){vm=r.vm;which=c.name;N=r.N;Mm=r.M;T=r.T}b=Math.max(b,r.buck);});
    const a=allow(m.mat); return {vm,u:vm/a,sf:a/Math.max(vm,1e-9),buck:b,which,N,M:Mm,T,L:lens[i],allow:a}});
  // rules checks per member
  const rules=mem.map((m)=>{const r=FS.RULE_MIN[m.g];if(!r||!r.t)return {ok:true,txt:'Not primary structure'};
    const s=m.sec; const steel=m.mat.cat==='Steel';
    if(m.g==='mainHoop'&&!steel) return {ok:false,txt:'Main hoop must be steel tubing (T 3.9.1)'};
    if(steel){const bad=[];if(s.t<r.t-1e-6)bad.push(`wall ${s.t} < ${r.t} mm`);if(s.A<r.A)bad.push(`area ${s.A.toFixed(0)} < ${r.A} mm²`);if(s.I<r.I)bad.push(`I ${s.I.toFixed(0)} < ${r.I} mm⁴`);
      return bad.length?{ok:false,txt:bad.join(', ')+' (T 3.2.1 Table 2)'}:{ok:true,txt:'Meets Table 2'}}
    const ei=m.mat.E*s.I/(200*r.I); return {ok:ei>=1,alt:true,txt:`Alternative material: EI is ${(ei*100).toFixed(0)} % of the steel minimum. Needs SES equivalence (T 3.4).`}});
  const geo=geomChecks(fr);
  return {fr,mem,cases,env,frameMass,kt,M,xs,zs,mapWarn,rules,geo,pickupNodes};
}
function geomChecks(fr){
  const g=id=>fr.idx[id]!==undefined?fr.nodes[fr.idx[id]].x:null; const out=[];
  const ang=(a,b)=>Math.abs(Math.atan2(b[0]-a[0],b[2]-a[2])*180/Math.PI);
  const mm=g('MH.midL'),mu=g('MH.upL'),fl=g('FH.loL'),fu=g('FH.upL'),rb=g('R1.upL');
  if(mm&&mu) {const a=ang(mm,mu);out.push({ok:a<10,t:`Main hoop above side impact leans ${a.toFixed(1)}° from vertical, max 10° (T 3.9.2)`})}
  if(fl&&fu) {const a=ang(fl,fu);out.push({ok:a<=20,t:`Front hoop leans ${a.toFixed(1)}° from vertical, max 20° (T 3.10.3)`})}
  if(mu&&rb&&mm){const v1=FS.V.norm(FS.V.sub(mm,mu)),v2=FS.V.norm(FS.V.sub(rb,mu));const a=Math.acos(FS.V.dot(v1,v2))*180/Math.PI;out.push({ok:a>=30,t:`Main hoop to brace included angle ${a.toFixed(0)}°, min 30° (T 3.11.3)`})}
  const sis=g('FH.midL'); if(sis) out.push({ok:true,t:`Upper side impact member at ${sis[2].toFixed(0)} mm. Check against T 3.15 zone and your seat.`});
  return out;
}

let vw=null, last=null, meshes=[];
function draw(){
  if(!vw||!last)return; vw.clear(); meshes=[];
  const {fr,mem,env,cases,rules,pickupNodes}=last; const S=1e-3;
  const cs=cases.find(c=>c.id===st.caseView)||cases[0];
  mem.forEach((m,i)=>{
    const a=new THREE.Vector3(...fr.nodes[m.n1].x).multiplyScalar(S), b=new THREE.Vector3(...fr.nodes[m.n2].x).multiplyScalar(S);
    let col;
    if(st.color==='group') col=new THREE.Color(FS.GROUP_COLORS[m.g]||'#888');
    else if(st.color==='rules') col=new THREE.Color(rules[i].ok?(rules[i].alt?'#c49a00':'#3a9d6a'):'#d7261e');
    else {const u=st.color==='case'&&cs.sol? cs.sol.res[i].vm/env[i].allow : env[i].u; col=new THREE.Color(FS.heatCss(u))}
    const r=m.sec.D/2*S*(i===st.selected?1.8:1);
    const geo=new THREE.CylinderGeometry(r,r,a.distanceTo(b),10,1);
    const mat=new THREE.MeshStandardMaterial({color:col,roughness:.55,metalness:.1,emissive:i===st.selected?0x552200:0});
    const ms=new THREE.Mesh(geo,mat); ms.position.copy(a.clone().add(b).multiplyScalar(.5));
    ms.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize()); ms.userData.i=i; vw.group.add(ms); meshes.push(ms);
  });
  const sg=new THREE.SphereGeometry(0.014,10,8);
  fr.nodes.forEach((nd,i)=>{const ms=new THREE.Mesh(sg,new THREE.MeshStandardMaterial({color:pickupNodes.has(i)?0xd7261e:0x30343a}));ms.position.set(...nd.x.map(v=>v*S));vw.group.add(ms)});
  if(st.defScale>0&&cs.sol){const pts=[];const u=cs.sol.u;mem.forEach(m=>{for(const k of [m.n1,m.n2]){const p=fr.nodes[k].x;pts.push((p[0]+u[6*k]*st.defScale)*S,(p[1]+u[6*k+1]*st.defScale)*S,(p[2]+u[6*k+2]*st.defScale)*S)}});
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));vw.group.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x111111})))}
  drawWheels(vw.group); vw.render();
}
function drawWheels(group){const v=FS.vehicle,S=1e-3;const R=v.tyreD/2*S,W=v.tyreW*S;
  for(const [x,t] of [[0,v.trackF],[v.wheelbase,v.trackR]])for(const s of [1,-1]){const g=new THREE.CylinderGeometry(R,R,W,28,1,true);const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x22252a,transparent:true,opacity:.25,side:THREE.DoubleSide}));m.position.set(x*S,s*t/2*S,R);group.add(m)}}

function ui(){
  const host=document.getElementById('chassisApp'); const p=st.params;
  host.innerHTML=`<div class="tool"><div class="ctrl">
   <h3>Frame geometry (mm)</h3>
   ${FS.num('ch-fbX','Front bulkhead x (− = ahead of front axle)',p.fbX,5)}${FS.num('ch-fbH','Front bulkhead top height',p.fbH,5)}${FS.num('ch-fbW','Front bulkhead width',p.fbW,5)}
   ${FS.num('ch-hoopX','Front hoop x',p.hoopX,5)}${FS.num('ch-hoopTopZ','Front hoop top height',p.hoopTopZ,5)}
   ${FS.num('ch-mainX','Main hoop x',p.mainX,5)}${FS.num('ch-mainTopZ','Main hoop top height',p.mainTopZ,5)}
   ${FS.num('ch-sisZ','Upper side impact height',p.sisZ,5)}${FS.num('ch-cockpitW','Cockpit width',p.cockpitW,5)}${FS.num('ch-rearW','Rear frame width',p.rearW,5)}${FS.num('ch-floorZ','Floor rail height',p.floorZ,5)}
   <p class="note" id="ch-customNote"></p>
   <h3>Tube sizes by group</h3>
   <div class="row wide"><label for="ch-allmat">Material for the whole frame</label><select id="ch-allmat"><option value="">Mixed, set per group below</option>${FS.matOptions('__none')}</select></div>
   <label style="display:flex;gap:8px;align-items:center;font-size:14px"><input id="ch-keepown" type="checkbox"> Keep tubes that have their own material</label>
   <div id="ch-groups" style="display:grid;gap:8px"></div>
   <h3>Load cases (g)</h3><div id="ch-cases" class="scroll"></div>
   ${FS.num('ch-pt','Powertrain mass in rear bay (kg)',st.ptMass,1)}
   ${FS.num('ch-sf','Target safety factor on welded yield',st.targetSF,0.1)}
   <details><summary>Use your own frame (JSON)</summary><p class="note">Paste nodes and members exported from here or from your CAD notes. Format: {"nodes":[{"id":"A","x":[x,y,z]}],"members":[{"n1":0,"n2":1,"g":"sideImpact"}]}. Groups: ${groups.join(', ')}.</p>
     <textarea id="ch-json" rows="6" style="width:100%;font:13px monospace"></textarea>
     <div class="row2"><button class="btn small" id="ch-load" type="button">Load JSON</button><button class="btn small" id="ch-copy" type="button">Copy current frame</button></div>
     <button class="btn small" id="ch-reset" type="button" style="margin-top:6px">Back to parametric frame</button><p class="note" id="ch-jsonMsg"></p></details>
  </div>
  <div><div class="stage" id="ch-stage"><div class="legend"><div style="display:flex;gap:8px;align-items:center"><span>0</span><span class="ramp"></span><span>yield</span></div><div class="note" id="ch-legendNote">Stress ÷ welded yield, worst load case</div></div></div>
   <div class="row2" style="margin-top:10px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
    <div class="row wide"><label for="ch-color">Colour tubes by</label><select id="ch-color"><option value="env">Worst case stress</option><option value="case">Stress in one case</option><option value="group">Tube group</option><option value="rules">Rules check</option></select></div>
    <div class="row wide"><label for="ch-case">Load case shown</label><select id="ch-case"></select></div>
    <div class="row wide"><label for="ch-def">Deflection scale</label><select id="ch-def"><option value="0">Off</option><option value="20">×20</option><option value="50">×50</option><option value="100">×100</option></select></div>
   </div>
   <div class="kpis" id="ch-kpis"></div>
   <div id="ch-sel"></div>
  </div></div>
  <div class="cols"><div class="card"><h3>Where to make it lighter</h3><div id="ch-light"></div></div><div class="card"><h3>Rules and geometry checks</h3><div id="ch-rules"></div></div></div>
  <div class="card" style="margin-top:18px"><h3>Most loaded tubes</h3><div class="scroll" id="ch-top"></div></div>
  <div class="card" style="margin-top:18px"><h3>Every tube: size and material</h3><div id="ch-list"></div></div>`;
  for(const k of Object.keys(p)){const e=document.getElementById('ch-'+k);if(e)e.addEventListener('change',()=>{p[k]=parseFloat(e.value)||0;run()})}
  document.getElementById('ch-pt').onchange=e=>{st.ptMass=parseFloat(e.target.value)||0;run()};
  document.getElementById('ch-sf').onchange=e=>{st.targetSF=Math.max(1,parseFloat(e.target.value)||2);run()};
  const gh=document.getElementById('ch-groups');
  gh.innerHTML=groups.map(g=>{const s=st.groupSec[g];return `<div style="border-left:4px solid ${FS.GROUP_COLORS[g]};padding-left:8px"><div style="font-size:14px;font-weight:600">${FS.RULE_MIN[g].label}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1.6fr;gap:6px"><input aria-label="${g} outside diameter mm" data-g="${g}" data-k="D" type="number" step="0.01" value="${s.D}"><input aria-label="${g} wall mm" data-g="${g}" data-k="t" type="number" step="0.01" value="${s.t}"><select aria-label="${g} material" data-g="${g}" data-k="mat">${FS.matOptions(s.mat)}</select></div></div>`}).join('')+'<p class="note">Outside diameter, wall (mm), material. Tubes without their own setting follow their group. Set a single tube by clicking it in the 3D view or in the tube list below.</p>';
  gh.addEventListener('change',e=>{const g=e.target.dataset.g,k=e.target.dataset.k;if(!g)return;st.groupSec[g][k]=k==='mat'?e.target.value:parseFloat(e.target.value);syncAll();run()});
  const syncAll=()=>{const ms=[...new Set(groups.map(g=>st.groupSec[g].mat))];document.getElementById('ch-allmat').value=ms.length===1?ms[0]:''};
  document.getElementById('ch-allmat').onchange=e=>{const v=e.target.value;if(!v)return;const keep=document.getElementById('ch-keepown').checked;
    for(const g of groups)st.groupSec[g].mat=v; gh.querySelectorAll('select[data-k=mat]').forEach(x=>x.value=v);
    if(!keep)for(const k of Object.keys(st.overrides)){delete st.overrides[k].mat;if(!Object.keys(st.overrides[k]).length)delete st.overrides[k]}
    run()};
  syncAll(); migrate(frame());
  renderCases();
  vw=FS.viewer(document.getElementById('ch-stage'));
  if(vw){document.getElementById('ch-stage').append(FS.viewButtons(vw));
    const ray=new THREE.Raycaster(),mouse=new THREE.Vector2();let down=null;
    vw.renderer.domElement.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);
    vw.renderer.domElement.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;const r=vw.renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,vw.camera);const h=ray.intersectObjects(meshes)[0];st.selected=h?h.object.userData.i:-1;draw();selPanel();tubeList()});}
  document.getElementById('ch-color').onchange=e=>{st.color=e.target.value;document.getElementById('ch-legendNote').textContent=st.color==='case'?'Stress ÷ welded yield, selected case':st.color==='group'?'Colours show tube groups':st.color==='rules'?'Green meets Table 2, amber alternative material, red fails':'Stress ÷ welded yield, worst load case';draw()};
  document.getElementById('ch-def').onchange=e=>{st.defScale=+e.target.value;draw()};
  document.getElementById('ch-case').onchange=e=>{st.caseView=e.target.value;draw()};
  document.getElementById('ch-load').onclick=()=>{const m=document.getElementById('ch-jsonMsg');try{const j=JSON.parse(document.getElementById('ch-json').value);if(!Array.isArray(j.nodes)||!Array.isArray(j.members))throw new Error('needs nodes and members arrays');
      j.nodes=j.nodes.map((n,i)=>({id:String(n.id??i),x:n.x.map(Number)}));j.members=j.members.map(m=>({n1:+m.n1,n2:+m.n2,g:groups.includes(m.g)?m.g:'rear'}));
      if(j.members.some(m=>!j.nodes[m.n1]||!j.nodes[m.n2]))throw new Error('a member points to a missing node');st.custom=j;st.overrides={};m.textContent='Loaded '+j.nodes.length+' nodes and '+j.members.length+' members.';run()}catch(err){m.textContent='Could not load: '+err.message}};
  document.getElementById('ch-copy').onclick=async()=>{const fr=frame();const t=JSON.stringify({nodes:fr.nodes.map(n=>({id:n.id,x:n.x.map(v=>Math.round(v))})),members:fr.members.map(m=>({n1:m.n1,n2:m.n2,g:m.g}))});document.getElementById('ch-json').value=t;try{await navigator.clipboard.writeText(t);document.getElementById('ch-jsonMsg').textContent='Copied to clipboard.'}catch(e){document.getElementById('ch-jsonMsg').textContent='Copy blocked; the JSON is in the box above.'}};
  document.getElementById('ch-reset').onclick=()=>{st.custom=null;st.overrides={};run()};
  run(true);
}
function renderCases(){const h=document.getElementById('ch-cases');
  h.innerHTML=`<table><thead><tr><th>Case</th><th class="n">Brake</th><th class="n">Lateral</th><th class="n">Vertical</th></tr></thead><tbody>${st.cases.map((c,i)=>`<tr><td>${FS.esc(c.name)}</td>${['ax','ay','nz'].map(k=>`<td><input aria-label="${FS.esc(c.name)} ${k}" data-i="${i}" data-k="${k}" type="number" step="0.1" value="${c[k]}" style="width:64px;min-height:32px;padding:3px 5px"></td>`).join('')}</tr>`).join('')}</tbody></table>`;
  h.onchange=e=>{const i=e.target.dataset.i;if(i===undefined)return;st.cases[i][e.target.dataset.k]=parseFloat(e.target.value)||0;const c=st.cases[i];c.name=`${c.ax?'Brake '+c.ax+' g ':''}${c.ay?'Lat '+c.ay+' g ':''}${c.nz!==1||(!c.ax&&!c.ay)?'Vert '+c.nz+' g':''}`.trim();renderCases();run()};
  const sel=document.getElementById('ch-case');if(sel)sel.innerHTML=st.cases.map(c=>`<option value="${c.id}" ${c.id===st.caseView?'selected':''}>${FS.esc(c.name)}</option>`).join('');
}
function suggest(){
  const out=[];const {mem,env,rules}=last;
  mem.forEach((m,i)=>{const e=env[i];const r=FS.RULE_MIN[m.g];const mat=m.mat;const a=e.allow/st.targetSF;let best=null;
    const curMass=m.sec.A*e.L*1e-9*mat.rho;
    for(const D of FS.TUBE_OD)for(const t of FS.TUBE_T){if(t>=D/2)continue;const s=FS.tube(D,t);
      if(r&&r.t){if(mat.cat==='Steel'){if(t<r.t||s.A<r.A||s.I<r.I)continue}else if(mat.E*s.I<200*r.I)continue}
      if(t<0.89)continue;
      const sig=Math.abs(e.N)/s.A+e.M/s.Z, tau=e.T*(D/2)/s.J, vm=Math.sqrt(sig*sig+3*tau*tau);
      const Pcr=Math.PI**2*mat.E*1e3*s.I/(e.L*e.L); const comp=Math.max(0,-e.N);
      if(vm>a||comp*st.targetSF>Pcr)continue;
      const mass=s.A*e.L*1e-9*mat.rho; if(!best||mass<best.mass)best={D,t,mass}}
    if(best&&curMass-best.mass>0.005) out.push({i,g:m.g,cur:`${m.sec.D}×${m.sec.t}`,sug:`${best.D}×${best.t}`,save:curMass-best.mass,u:e.u,best,matId:m.sec.matId});
    else if(!best) out.push({i,g:m.g,cur:`${m.sec.D}×${m.sec.t}`,sug:'needs bigger tube',save:0,u:e.u,up:true});
  });
  return out;
}
function run(first){
  const fn=document.getElementById('ch-customNote');if(fn)fn.textContent=st.custom?'Using your own frame from JSON. Geometry fields are ignored until you go back to the parametric frame.':'';
  save(); last=analyse(); renderCases(); draw(); if(first&&vw){const b=new THREE.Box3().setFromObject(vw.group);vw.fit(b)}
  const {env,frameMass,kt,cases,mapWarn,rules,geo,M,xs,zs}=last;
  const umax=Math.max(...env.map(e=>e.u)); const minSF=1/umax; const bmax=Math.max(...env.map(e=>e.buck));
  document.getElementById('ch-kpis').innerHTML=[
    {v:FS.fmt(frameMass,1)+' kg',l:'Tube frame mass (no gussets, tabs or welds)'},
    {v:FS.fmt(kt,0)+' Nm/°',l:'Torsional stiffness, front axle vs rear',c:kt>1500?'ok':'warn'},
    {v:FS.fmt(minSF,2),l:'Lowest safety factor on welded yield',c:minSF>=st.targetSF?'ok':minSF>=1?'warn':'bad'},
    {v:FS.fmt(bmax*100,0)+' %',l:'Highest compression vs Euler buckling load',c:bmax<0.5?'ok':bmax<1?'warn':'bad'},
  ].map(k=>`<div class="kpi ${k.c||''}"><div class="v">${k.v}</div><div class="l">${k.l}</div></div>`).join('');
  const sg=suggest(); const tot=sg.reduce((s,x)=>s+x.save,0); const ups=sg.filter(x=>x.up);
  const bySave=sg.filter(x=>x.save>0).sort((a,b)=>b.save-a.save);
  document.getElementById('ch-light').innerHTML=`<p>Sizing every tube to the lightest standard size that keeps a safety factor of ${st.targetSF} in these load cases, buckling included, and never below the rules minimum for its group, saves about <b>${FS.fmt(tot,2)} kg</b>.</p>
   ${ups.length?`<p class="msg">${ups.length} tube(s) need a bigger section to reach the target. They are listed in the table below as "needs bigger tube".</p>`:''}
   <div class="scroll"><table class="stack"><thead><tr><th>Tube</th><th>Group</th><th>Now</th><th>Suggested</th><th class="n">Saves</th></tr></thead><tbody>${bySave.slice(0,12).map(x=>`<tr><td>#${x.i}</td><td>${FS.RULE_MIN[x.g].label}</td><td>${x.cur}</td><td>${x.sug}</td><td class="n">${FS.fmt(x.save*1000,0)} g</td></tr>`).join('')||'<tr><td colspan="5">No savings found at this safety factor.</td></tr>'}</tbody></table></div>
   <p style="margin-top:10px"><button class="btn primary" id="ch-apply" type="button">Apply suggested sizes</button> <button class="btn" id="ch-clear" type="button">Reset tube sizes to group</button></p>
   <p class="note">Forces redistribute after resizing, so apply, check the new result and repeat. The load cases here cover driving loads only; the SES still has to prove impact, roll-over and harness loads, so rules-minimum tubes stay at the minimum.</p>`;
  document.getElementById('ch-apply').onclick=()=>{sg.filter(x=>x.best).forEach(x=>setOver(x.i,{D:x.best.D,t:x.best.t}));run()};
  document.getElementById('ch-clear').onclick=()=>{for(const k of Object.keys(st.overrides)){delete st.overrides[k].D;delete st.overrides[k].t;if(!Object.keys(st.overrides[k]).length)delete st.overrides[k]}run()};
  const failR=rules.map((r,i)=>({...r,i})).filter(r=>!r.ok); const groupFails={};failR.forEach(r=>{groupFails[last.mem[r.i].g]=r.txt});
  document.getElementById('ch-rules').innerHTML=`<ul class="checks">${geo.map(c=>`<li><span class="tag ${c.ok?'ok':'bad'}">${c.ok?'Pass':'Fail'}</span><span>${c.t}</span></li>`).join('')}
   ${Object.keys(groupFails).length?Object.entries(groupFails).map(([g,t])=>`<li><span class="tag bad">Fail</span><span>${FS.RULE_MIN[g].label}: ${FS.esc(t)}</span></li>`).join(''):'<li><span class="tag ok">Pass</span><span>All primary-structure tubes meet the Table 2 minimums for their group.</span></li>'}
   ${mapWarn.length?`<li><span class="tag warn">Check</span><span>${mapWarn.length} suspension pickup(s) are more than 25 mm from a frame node, so the load goes into a tube mid-span or needs a bracket: ${mapWarn.slice(0,4).map(w=>`${w.corner} ${w.name} ${w.d.toFixed(0)} mm`).join(', ')}${mapWarn.length>4?'…':''}.</span></li>`:''}
   <li><span class="tag warn">Note</span><span>Sprung mass ${FS.fmt(M,0)} kg with CG ${FS.fmt(xs,0)} mm behind the front axle at ${FS.fmt(zs,0)} mm height in this load model.</span></li></ul>`;
  const order=env.map((e,i)=>({...e,i})).sort((a,b)=>b.u-a.u).slice(0,10);
  document.getElementById('ch-top').innerHTML=`<table class="stack"><thead><tr><th>Tube</th><th>Group</th><th>Section</th><th class="n">Stress</th><th class="n">Safety factor</th><th>Worst case</th><th class="n">Axial</th></tr></thead><tbody>${order.map(e=>{const m=last.mem[e.i];return `<tr><td>#${e.i}</td><td>${FS.RULE_MIN[m.g].label}</td><td>${m.sec.D}×${m.sec.t} ${FS.esc(m.mat.name.split(' (')[0])}</td><td class="n">${FS.fmt(e.vm,0)} MPa</td><td class="n"><span class="tag ${e.sf>=st.targetSF?'ok':e.sf>=1?'warn':'bad'}">${FS.fmt(e.sf,2)}</span></td><td>${FS.esc(e.which)}</td><td class="n">${FS.fmt(e.N/1000,2)} kN</td></tr>`}).join('')}</tbody></table>`;
  selPanel(); tubeList();
}
function selPanel(){const h=document.getElementById('ch-sel');const i=st.selected;if(i<0||!last||!last.mem[i]){h.innerHTML='<p class="note">Click a tube in the 3D view to see its forces and change its size.</p>';return}
  const m=last.mem[i],e=last.env[i],s=m.sec;const n1=last.fr.nodes[m.n1],n2=last.fr.nodes[m.n2];
  h.innerHTML=`<div class="card"><h3>Tube #${i}: ${FS.RULE_MIN[m.g].label}</h3><p class="note">${FS.esc(n1.id||m.n1)} to ${FS.esc(n2.id||m.n2)}, ${FS.fmt(e.L,0)} mm long${s.over?', overridden':''}. Rules: ${FS.esc(last.rules[i].txt)}</p>
  <div class="scroll"><table><thead><tr><th>Case</th><th class="n">Axial</th><th class="n">Bending</th><th class="n">Torsion</th><th class="n">Stress</th></tr></thead><tbody>${last.cases.map(c=>{const r=c.sol?.res[i];return r?`<tr><td>${FS.esc(c.name)}</td><td class="n">${FS.fmt(r.N,0)} N</td><td class="n">${FS.fmt(r.M/1000,1)} Nm</td><td class="n">${FS.fmt(r.T/1000,1)} Nm</td><td class="n">${FS.fmt(r.vm,0)} MPa</td></tr>`:''}).join('')}</tbody></table></div>
  <div style="display:grid;grid-template-columns:1fr 1fr 1.8fr auto;gap:6px;margin-top:8px;align-items:end"><div><label for="ch-oD">OD mm</label><input id="ch-oD" type="number" step="0.01" value="${s.D}"></div><div><label for="ch-ot">Wall mm</label><input id="ch-ot" type="number" step="0.01" value="${s.t}"></div><div><label for="ch-om">Material</label><select id="ch-om">${matSel(m.g,s.ownMat?s.matId:'')}</select></div><button class="btn small" id="ch-oset" type="button">Set</button></div>
  ${s.over?'<button class="btn small" id="ch-ounset" type="button" style="margin-top:6px">Use group size and material</button>':''}</div>`;
  document.getElementById('ch-oset').onclick=()=>{const g=st.groupSec[m.g];const D=+document.getElementById('ch-oD').value,t=+document.getElementById('ch-ot').value;setOver(i,{D:D===g.D&&t===g.t?undefined:D,t:D===g.D&&t===g.t?undefined:t,mat:document.getElementById('ch-om').value||undefined});run()};
  const u=document.getElementById('ch-ounset');if(u)u.onclick=()=>{delete st.overrides[i];run()};
}
function matSel(g,sel){const gm=FS.mat(st.groupSec[g]?.mat);return `<option value="" ${sel?'':'selected'}>Same as group (${FS.esc(gm.name)})</option>`+FS.matOptions(sel||'__none')}
function tubeList(){const h=document.getElementById('ch-list');if(!h||!last)return;const {mem,env,fr}=last;
  const rows=mem.map((m,i)=>{const s=m.sec,e=env[i];const mass=s.A*e.L*1e-9*m.mat.rho;return `<tr ${i===st.selected?'style="background:var(--panel)"':''}><td><button class="btn small" data-pick="${i}" type="button" aria-label="Show tube ${i}">#${i}</button></td><td>${FS.RULE_MIN[m.g].label}</td><td style="white-space:nowrap">${FS.esc(fr.nodes[m.n1].id||m.n1)} – ${FS.esc(fr.nodes[m.n2].id||m.n2)}</td><td><input aria-label="Tube ${i} OD" data-i="${i}" data-k="D" type="number" step="0.01" value="${s.D}" style="width:76px;min-height:32px;padding:3px 5px${s.ownSize?';border-color:var(--red)':''}"></td><td><input aria-label="Tube ${i} wall" data-i="${i}" data-k="t" type="number" step="0.01" value="${s.t}" style="width:70px;min-height:32px;padding:3px 5px${s.ownSize?';border-color:var(--red)':''}"></td><td><select aria-label="Tube ${i} material" data-i="${i}" data-k="mat" style="min-width:190px;min-height:32px;padding:3px 5px${s.ownMat?';border-color:var(--red)':''}">${matSel(m.g,s.ownMat?s.matId:'')}</select></td><td class="n">${FS.fmt(mass*1000,0)} g</td><td class="n"><span class="tag ${e.sf>=st.targetSF?'ok':e.sf>=1?'warn':'bad'}">${FS.fmt(e.sf,2)}</span></td></tr>`}).join('');
  const own=Object.values(st.overrides).filter(o=>o.mat).length, sized=Object.values(st.overrides).filter(o=>o.D!=null).length;
  h.innerHTML=`<p class="note">${own} tube(s) have their own material and ${sized} their own size (red outline). Every other tube follows its group, so changing a group or the all-tubes material updates it.</p><div class="scroll" style="max-height:520px;overflow-y:auto"><table class="stack"><thead><tr><th>Tube</th><th>Group</th><th>Nodes</th><th>OD mm</th><th>Wall mm</th><th>Material</th><th class="n">Mass</th><th class="n">Safety factor</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  h.onchange=e=>{const i=e.target.dataset.i;if(i===undefined)return;const k=e.target.dataset.k;const m=mem[i];
    if(k==='mat')setOver(i,{mat:e.target.value||undefined});else{const g=st.groupSec[m.g];const cur=secOf(m,i);const D=k==='D'?+e.target.value:cur.D,t=k==='t'?+e.target.value:cur.t;setOver(i,D===g.D&&t===g.t?{D:undefined,t:undefined}:{D,t})}run()};
  h.onclick=e=>{const p=e.target.dataset.pick;if(p!==undefined){st.selected=+p;draw();selPanel();tubeList();document.getElementById('ch-stage').scrollIntoView({behavior:'smooth',block:'center'})}};
}
FS.on('vehicle',()=>{if(last)run()});
FS.on('susp',()=>{if(last)run()});
FS.on('materials',()=>{if(last)ui()});
FS.initChassis=ui;
})();
