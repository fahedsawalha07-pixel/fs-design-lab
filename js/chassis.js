// Chassis section: parametric spaceframe, load cases, envelope stresses, lightening.
(function(){
const LS='fs.chassis';
const groups=Object.keys(FS.RULE_MIN);
const defSec={mainHoop:[25.4,2.41],frontHoop:[25.4,2.41],hoopBracing:[25.4,1.65],sideImpact:[25.4,1.65],bulkhead:[25.4,1.65],bulkheadSupport:[25.4,1.25],braceSupport:[25.4,1.25],floor:[25.4,1.25],rear:[25.4,1.25],frontBox:[25.4,1.25]};
const defCases=()=>[
  {id:'bump',name:'Bump 3 g',ax:0,ay:0,nz:3},
  {id:'corner',name:'Cornering 1.5 g',ax:0,ay:1.5,nz:1},
  {id:'brake',name:'Braking 1.5 g',ax:1.5,ay:0,nz:1},
  {id:'combo',name:'Brake + turn 1.1 g each',ax:1.1,ay:1.1,nz:1},
];

function defaultChassisState(){
  const gs={}; for(const g of groups) gs[g]={D:defSec[g][0],t:defSec[g][1],mat:'ses-steel'};
  return {
    params:FS.defaultFrameParams(), groupSec:gs, overrides:{}, custom:null,
    ptMass:60, targetSF:2, cases:defCases(),
    color:'env', caseView:'bump', defScale:0, selected:-1,
    resTab:'overview', tubeFilter:'all', tubeSort:'sf',
  };
}
function sanitizeSec(raw, fallback){
  const D=FS.clampNum(raw?.D, 4, 150, fallback.D);
  let t=FS.clampNum(raw?.t, 0.3, D/2-0.1, fallback.t);
  if(t>=D/2) t=Math.max(0.3, +(D*0.25).toFixed(2));
  const mat=typeof raw?.mat==='string'&&raw.mat ? raw.mat : fallback.mat;
  return {D,t,mat};
}
function applyChassisData(target, raw){
  const def=defaultChassisState();
  const s=raw&&typeof raw==='object'?raw:{};
  target.params=FS.defaultFrameParams();
  if(s.params&&typeof s.params==='object'){
    for(const k of Object.keys(target.params)) target.params[k]=FS.clampNum(s.params[k], -2000, 3000, target.params[k]);
  }
  target.groupSec={};
  for(const g of groups) target.groupSec[g]=sanitizeSec(s.groupSec&&s.groupSec[g], def.groupSec[g]);
  target.overrides={};
  if(s.overrides&&typeof s.overrides==='object'){
    for(const [k,v] of Object.entries(s.overrides)){
      if(!v||typeof v!=='object') continue;
      const o={};
      // Allow D alone (CAD tube import without wall thickness) or t alone, validated against the other dimension in secOf
      const D=v.D!=null?FS.clampNum(v.D,4,150,NaN):NaN;
      const t=v.t!=null?FS.clampNum(v.t,0.3,75,NaN):NaN;
      if(Number.isFinite(D)&&Number.isFinite(t)){if(t<D/2){o.D=D;o.t=t}}
      else if(Number.isFinite(D)){o.D=D}
      else if(Number.isFinite(t)){o.t=t}
      if(typeof v.mat==='string'&&v.mat) o.mat=v.mat;
      if(Object.keys(o).length) target.overrides[k]=o;
    }
  }
  target.custom=null;
  if(s.custom&&typeof s.custom==='object'){
    // On load, check structural validity only (skip connectivity & node cap so saved/CAD frames are never silently dropped)
    try{target.custom=Object.assign(validateCustomFrame(s.custom,{checkConnected:false,maxNodes:0}), s.custom.source?{source:String(s.custom.source)}:{})}
    catch(e){target.custom=null;target.overrides={}}
  }
  target.ptMass=FS.clampNum(s.ptMass, 0, 300, def.ptMass);
  target.targetSF=FS.clampNum(s.targetSF, 1, 10, def.targetSF);
  if(Array.isArray(s.cases)&&s.cases.length){
    target.cases=s.cases.map((c,i)=>({
      id:String(c.id||'c'+i).replace(/[^a-zA-Z0-9_-]/g,'')||'c'+i,
      name:String(c.name||`Case ${i+1}`),
      ax:FS.clampNum(c.ax,-5,5,0),
      ay:FS.clampNum(c.ay,-5,5,0),
      nz:FS.clampNum(c.nz,-3,8,1),
    }));
  } else target.cases=defCases();
  if(!target.cases.some(c=>c.id===target.caseView)) target.caseView=target.cases[0].id;
  target.selected=-1;
}

const st = FS.chassis = defaultChassisState();
try{const s=JSON.parse(localStorage.getItem(LS)||'null');if(s)applyChassisData(st,s)}catch(e){}
let editGen = 0;
const save=()=>{editGen++;try{localStorage.setItem(LS,JSON.stringify({params:st.params,groupSec:st.groupSec,overrides:st.overrides,custom:st.custom,ptMass:st.ptMass,targetSF:st.targetSF,cases:st.cases}))}catch(e){}};
const snapshotChassis=()=>FS.clone({params:st.params,groupSec:st.groupSec,overrides:st.overrides,custom:st.custom,ptMass:st.ptMass,targetSF:st.targetSF,cases:st.cases});

const HP_KEYS=['ucaF','ucaR','ucaO','lcaF','lcaR','lcaO','pushI','pushO','tieI','tieO','cp'];
function safeHp(raw, fallback){
  const out={};
  for(const k of HP_KEYS){
    const pt=raw&&Array.isArray(raw[k])&&raw[k].length===3?raw[k].map(Number):null;
    out[k]=pt&&pt.every(Number.isFinite)?pt:fallback[k].slice();
  }
  return out;
}
FS.getSusp = ()=>{
  if(!FS.susp){
    let s=null;try{s=JSON.parse(localStorage.getItem('fs.susp')||'null')}catch(e){}
    FS.susp={front:safeHp(s?.front,FS.defaultSusp(FS.vehicle,false)), rear:safeHp(s?.rear,FS.defaultSusp(FS.vehicle,true)), links:s?.links&&typeof s.links==='object'?s.links:{}};
  }
  return FS.susp;
};

function frame(){
  if(st.custom){const idx={};st.custom.nodes.forEach((n,i)=>idx[n.id]=i);return {nodes:st.custom.nodes,members:st.custom.members,idx}}
  return FS.buildFrame(st.params,FS.vehicle);
}
function secOf(m,i){
  const g=st.groupSec[m.g]||{D:25.4,t:1.25,mat:'ses-steel'};
  const o=st.overrides[i]||{};
  let D=o.D??g.D, t=o.t??g.t;
  if(!(D>0)) D=25.4;
  if(!(t>0&&t<D/2)) t=Math.min(1.25,D/4);
  const matId=o.mat||g.mat;
  return {...FS.tube(D,t),mat:FS.mat(matId),matId,ownMat:!!o.mat,ownSize:o.D!=null||o.t!=null,over:!!st.overrides[i]};
}
function setOver(i,patch){
  const o={...(st.overrides[i]||{}),...patch};
  for(const k of Object.keys(o))if(o[k]===undefined||o[k]===null||o[k]==='')delete o[k];
  if(Object.keys(o).length)st.overrides[i]=o;else delete st.overrides[i];
}
function migrate(fr){
  for(const k of Object.keys(st.overrides)){
    const m=fr.members[k]; if(!m){delete st.overrides[k];continue}
    const g=st.groupSec[m.g]; const o=st.overrides[k];
    if(g&&o.mat===g.mat)delete o.mat;
    if(g&&o.D===g.D&&o.t===g.t){delete o.D;delete o.t}
    if(!Object.keys(o).length)delete st.overrides[k];
  }
}
const allow=(mat)=> (mat.weld && mat.SyW>0)? mat.SyW : mat.Sy;

// Expose calculated frame mass & CG for Packaging (fixes B4)
FS.chassisMass = function(){
  const fr=frame();
  let frameMass=0, fx=0, fz=0;
  fr.members.forEach((m,i)=>{
    const s=secOf(m,i);
    const a=fr.nodes[m.n1].x, b=fr.nodes[m.n2].x;
    const L=FS.V.len(FS.V.sub(b,a));
    const mm=s.A*1e-6*L*1e-3*s.mat.rho;
    frameMass+=mm; fx+=mm*(a[0]+b[0])/2; fz+=mm*(a[2]+b[2])/2;
  });
  return {mass:frameMass, x:frameMass?fx/frameMass:700, z:frameMass?fz/frameMass:300};
};

// Validate custom frame JSON thoroughly before replacing st.custom (fixes C2).
// Preserves optional per-member D, t, mat into returned memberOverrides (indexed after deduplication).
function validateCustomFrame(j, {checkConnected=true, maxNodes=400}={}){
  if(!j||typeof j!=='object') throw new Error('JSON must be an object with nodes and members.');
  if(!Array.isArray(j.nodes)||j.nodes.length<2) throw new Error('Needs a nodes array with at least 2 nodes.');
  if(maxNodes && j.nodes.length>maxNodes) throw new Error(`Frame has ${j.nodes.length} nodes (max ${maxNodes} for browser beam FEA; simplify or use desktop CalculiX).`);
  if(!Array.isArray(j.members)||j.members.length<1) throw new Error('Needs a members array with at least 1 tube.');
  const nodes=j.nodes.map((nd,i)=>{
    if(!nd||!Array.isArray(nd.x)||nd.x.length!==3) throw new Error(`Node ${i} needs x: [x, y, z].`);
    const coords=nd.x.map(Number);
    if(!coords.every(Number.isFinite)) throw new Error(`Node ${i} has non-finite coordinates.`);
    return {id:String(nd.id??i).slice(0,48), x:coords};
  });
  const seen=new Set();
  const members=[], memberOverrides={};
  for(let i=0;i<j.members.length;i++){
    const m=j.members[i];
    const n1=Number(m.n1), n2=Number(m.n2);
    if(!Number.isInteger(n1)||!Number.isInteger(n2)||!nodes[n1]||!nodes[n2]) throw new Error(`Member ${i} points to a missing node.`);
    if(n1===n2) throw new Error(`Member ${i} connects node ${n1} to itself.`);
    if(FS.V.len(FS.V.sub(nodes[n2].x,nodes[n1].x))<1e-3) throw new Error(`Member ${i} has zero length.`);
    const key=n1<n2?`${n1}|${n2}`:`${n2}|${n1}`;
    if(seen.has(key)) throw new Error(`Duplicate tube between nodes ${n1} and ${n2}.`);
    seen.add(key);
    const idx=members.length;
    members.push({n1,n2,g:groups.includes(m.g)?m.g:'rear'});
    const o={};
    const D=m.D!=null?FS.clampNum(m.D,4,150,NaN):NaN;
    const t=m.t!=null?FS.clampNum(m.t,0.3,75,NaN):NaN;
    if(Number.isFinite(D)&&Number.isFinite(t)){if(t<D/2){o.D=D;o.t=t}}
    else if(Number.isFinite(D)) o.D=D;
    else if(Number.isFinite(t)) o.t=t;
    if(typeof m.mat==='string'&&m.mat) o.mat=m.mat;
    if(Object.keys(o).length) memberOverrides[idx]=o;
  }
  if(checkConnected&&!FS.isConnected({nodes,members})) throw new Error('Frame has disconnected parts; all tubes must form one connected structure.');
  return {nodes,members,memberOverrides};
}

// Parse OBJ wireframe centrelines (v + l records) into custom frame nodes/members
function parseObjWireframe(text, filename){
  const rawV=[], rawEdges=[];
  for(const line of String(text||'').split(/\r?\n/)){
    const s=line.trim(); if(!s||s[0]==='#') continue;
    const parts=s.split(/\s+/);
    if(parts[0]==='v'&&parts.length>=4){
      const x=+parts[1], y=+parts[2], z=+parts[3];
      if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z)) throw new Error('OBJ contains non-finite vertex coordinates.');
      rawV.push([x,y,z]);
    } else if(parts[0]==='l'&&parts.length>=3){
      const ids=parts.slice(1).map(tok=>{
        const idx=parseInt(tok.split('/')[0],10);
        return idx<0?rawV.length+idx:idx-1;
      });
      for(let k=0;k<ids.length-1;k++) rawEdges.push([ids[k],ids[k+1]]);
    }
  }
  if(!rawEdges.length) throw new Error('This OBJ has no wireframe line segments (l). Export tube centrelines as OBJ lines, or use the Wind Tunnel tab for body surface meshes.');
  // Compact to referenced vertices only & deduplicate edges
  const vMap=new Map(), nodes=[], members=[], seen=new Set();
  const getIdx=vi=>{
    if(!Number.isInteger(vi)||!rawV[vi]) throw new Error('OBJ line references a missing vertex.');
    if(vMap.has(vi)) return vMap.get(vi);
    const ni=nodes.length; vMap.set(vi,ni);
    // Negate y from right-handed CAD OBJ into internal +y left coordinates
    const p=rawV[vi];
    nodes.push({id:'V'+(ni+1), x:[p[0],-p[1],p[2]]});
    return ni;
  };
  for(const [a,b] of rawEdges){
    const n1=getIdx(a), n2=getIdx(b);
    if(n1===n2) continue;
    if(FS.V.len(FS.V.sub(nodes[n2].x,nodes[n1].x))<1e-5) continue;
    const key=n1<n2?`${n1}|${n2}`:`${n2}|${n1}`;
    if(seen.has(key)) continue;
    seen.add(key);
    members.push({n1,n2,g:'rear'});
  }
  if(nodes.length<2||!members.length) throw new Error('OBJ wireframe had no valid non-zero tube segments.');
  if(nodes.length>400) throw new Error(`OBJ wireframe has ${nodes.length} nodes (max 400 for browser FEA).`);
  // Auto-detect metres vs mm (if longest axis is 0.5..6.0, scale ×1000 to mm)
  const warnings=[];
  const mn=[Infinity,Infinity,Infinity], mx=[-Infinity,-Infinity,-Infinity];
  for(const nd of nodes)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],nd.x[k]);mx[k]=Math.max(mx[k],nd.x[k])}
  const maxSpan=Math.max(mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2]);
  let finalSpanM=maxSpan/1000;
  if(maxSpan>=0.5&&maxSpan<=6.0){
    for(const nd of nodes)for(let k=0;k<3;k++) nd.x[k]=Math.round(nd.x[k]*1000*10)/10;
    finalSpanM=maxSpan;
    warnings.push(`Detected metres (${maxSpan.toFixed(2)} m span) — scaled to mm.`);
  } else if(finalSpanM<1.0||finalSpanM>4.0){
    warnings.push(`Frame span is ${finalSpanM.toFixed(2)} m (expected 1.0–4.0 m in mm; check export units if scaled wrong).`);
  }
  if(nodes.length>150) warnings.push(`Large frame (${nodes.length} nodes) may solve slowly in the browser.`);
  if(!FS.isConnected({nodes,members})) warnings.push('Multi-piece wireframe (disconnected parts): solver will report unsolved until connected.');
  return {mode:'custom', custom:{nodes,members,source:String(filename||'wireframe.obj').slice(0,80)}, overrides:{}, warnings, sourceLabel:'OBJ wireframe'};
}

const CHASSIS_KEYS=['params','groupSec','overrides','custom','cases','ptMass','targetSF'];

// Export ONLY the current chassis state + referenced custom materials + computed tube frame snapshot
FS.exportChassisData = function(){
  const chassis=snapshotChassis();
  const fr=frame();
  const usedMatIds=new Set();
  for(const g of groups) if(chassis.groupSec[g]?.mat) usedMatIds.add(chassis.groupSec[g].mat);
  for(const o of Object.values(chassis.overrides||{})) if(o&&o.mat) usedMatIds.add(o.mat);
  const customMaterials=(FS.customMaterials||[]).filter(m=>usedMatIds.has(m.id)).map(m=>FS.clone(m));
  return {
    app:'fs-design-lab',
    kind:'chassis',
    version:1,
    exported:new Date().toISOString(),
    context:{wheelbase:FS.vehicle.wheelbase},
    chassis,
    customMaterials,
    frame:{
      nodes:fr.nodes.map(n=>({id:n.id,x:n.x.map(v=>Math.round(v*10)/10)})),
      members:fr.members.map((m,i)=>{const s=secOf(m,i);return {n1:m.n1,n2:m.n2,g:m.g,D:s.D,t:s.t,mat:s.matId}})
    }
  };
};

// Pure parser for chassis-only imports (.json chassis export, full backup, project.json, raw {nodes,members}, or .obj wireframe).
// Never mutates application state.
FS.parseChassisImport = function(text, filename=''){
  if(typeof text!=='string'||!text.trim()) throw new Error('File is empty.');
  if(text.length>5*1024*1024) throw new Error('File is too large (max 5 MB).');
  const ext=String(filename||'').split('.').pop().toLowerCase();
  if(['step','stp','igs','iges'].includes(ext)){
    const err=new Error(window.fsDesktop
      ? 'Use the "Import CAD (STEP/IGES)…" button above to extract tubes with gmsh.'
      : 'STEP/IGES tube extraction requires the Windows Desktop app (uses gmsh). In the browser, import a .json chassis file or .obj centreline wireframe.');
    err.isCad=true; throw err;
  }
  if(ext==='obj') return parseObjWireframe(text, filename);

  let j;
  try{j=JSON.parse(text)}catch(e){throw new Error('Could not parse JSON: '+e.message)}
  if(!j||typeof j!=='object'||Array.isArray(j)) throw new Error('JSON must be an object.');
  if(j.version!=null&&Number(j.version)>1) throw new Error(`Unsupported chassis file version (${j.version}). Update the app first.`);

  const warnings=[];
  const sanitizeCustomMats=arr=>Array.isArray(arr)?arr.map(FS.sanitizeCustomMaterial).filter(Boolean):[];
  const hasChassisKey=obj=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&CHASSIS_KEYS.some(k=>k in obj);

  const validateFullCustom=(ch)=>{
    if(ch.custom){
      const chk=validateCustomFrame(ch.custom,{checkConnected:false});
      if(chk.nodes.length>150) warnings.push(`Large frame (${chk.nodes.length} nodes) may solve slowly.`);
      if(!FS.isConnected({nodes:chk.nodes,members:chk.members})) warnings.push('Multi-piece frame (disconnected parts): solver will report unsolved until connected.');
    }
  };

  // 1. Dedicated chassis export ({ kind:'chassis' } or { type:'fs-chassis' })
  if(j.kind==='chassis'||j.type==='fs-chassis'){
    const ch=j.chassis||j;
    if(!hasChassisKey(ch)) throw new Error('Chassis export is missing chassis settings.');
    if(!ch.custom&&j.context&&Number.isFinite(Number(j.context.wheelbase))&&Math.abs(Number(j.context.wheelbase)-FS.vehicle.wheelbase)>=1){
      warnings.push(`Exported for ${Math.round(Number(j.context.wheelbase))} mm wheelbase; current Car Setup is ${FS.vehicle.wheelbase} mm (Car Setup unchanged).`);
    }
    validateFullCustom(ch);
    return {mode:'full', chassis:ch, customMaterials:sanitizeCustomMats(j.customMaterials), warnings, sourceLabel:'chassis file'};
  }

  // 2. Full FS Design Lab backup ({ data: { 'fs.chassis': ... } })
  if(j.data&&typeof j.data==='object'&&j.data['fs.chassis']){
    const ch=j.data['fs.chassis'];
    if(!hasChassisKey(ch)) throw new Error('Backup contains an invalid fs.chassis section.');
    validateFullCustom(ch);
    warnings.push('Extracted chassis only from full backup (Car Setup, Suspension, Packaging, and Wind Tunnel were not changed).');
    return {mode:'full', chassis:ch, customMaterials:sanitizeCustomMats(j.data['fs.customMaterials']), warnings, sourceLabel:'full backup (chassis only)'};
  }

  // 3. Desktop project.json ({ state: { 'fs.chassis': ... } })
  if(j.state&&typeof j.state==='object'&&j.state['fs.chassis']){
    const ch=j.state['fs.chassis'];
    if(!hasChassisKey(ch)) throw new Error('Project file contains an invalid fs.chassis section.');
    validateFullCustom(ch);
    warnings.push('Extracted chassis only from desktop project (other tabs unchanged).');
    return {mode:'full', chassis:ch, customMaterials:sanitizeCustomMats(j.state['fs.customMaterials']), warnings, sourceLabel:'project file (chassis only)'};
  }

  // 4. Top-level { 'fs.chassis': ... }
  if(j['fs.chassis']&&typeof j['fs.chassis']==='object'){
    const ch=j['fs.chassis'];
    if(!hasChassisKey(ch)) throw new Error('File contains an invalid fs.chassis section.');
    validateFullCustom(ch);
    warnings.push('Extracted chassis only (other tabs unchanged).');
    return {mode:'full', chassis:ch, customMaterials:sanitizeCustomMats(j['fs.customMaterials']), warnings, sourceLabel:'backup (chassis only)'};
  }

  // 5. Raw custom tube-frame JSON ({ nodes: [...], members: [...] })
  if(Array.isArray(j.nodes)&&Array.isArray(j.members)){
    const v=validateCustomFrame(j,{checkConnected:false});
    if(v.nodes.length>150) warnings.push(`Large frame (${v.nodes.length} nodes) may solve slowly.`);
    if(!FS.isConnected({nodes:v.nodes,members:v.members})) warnings.push('Multi-piece frame (disconnected parts): solver will report unsolved until connected.');
    return {
      mode:'custom',
      custom:{nodes:v.nodes,members:v.members,source:String(filename||j.source||'custom JSON').slice(0,80)},
      overrides:v.memberOverrides,
      warnings,
      sourceLabel:'custom tube frame'
    };
  }

  // 6. Raw chassis state object ({ params, groupSec, ... })
  if(hasChassisKey(j)){
    if(j.custom) validateCustomFrame(j.custom,{checkConnected:false});
    return {mode:'full', chassis:j, customMaterials:[], warnings, sourceLabel:'chassis state'};
  }

  throw new Error('Unrecognised file format: expected a chassis JSON export, {nodes, members} frame, full backup, or OBJ wireframe.');
};

// Apply a parsed chassis-only import safely with strict isolation (never touches vehicle/susp/pack/aero) & Undo support
FS.applyChassisImport = function(parsed){
  const prevChassis=snapshotChassis();
  const warnings=[...(parsed.warnings||[])];
  const addedMatIds=[];

  // Import bundled custom materials (remap ID clashes so existing user materials are not overwritten)
  const idRemap={};
  if(Array.isArray(parsed.customMaterials)&&parsed.customMaterials.length){
    for(const m of parsed.customMaterials){
      const existing=FS.allMaterials().find(x=>x.id===m.id);
      if(!existing){
        FS.customMaterials.push(m); addedMatIds.push(m.id);
      } else if(existing.E!==m.E||existing.Sy!==m.Sy||existing.rho!==m.rho){
        const newId='imp_'+m.id+'_'+Math.random().toString(36).slice(2,5);
        idRemap[m.id]=newId;
        FS.customMaterials.push({...m,id:newId}); addedMatIds.push(newId);
      }
    }
    if(addedMatIds.length) FS.saveCustomMaterials();
  }
  const remapMat=id=>(id&&idRemap[id])?idRemap[id]:id;

  let casesChanged=false;
  if(parsed.mode==='custom'){
    const ov={};
    for(const [k,v] of Object.entries(parsed.overrides||{})){
      const ki=Number(k);
      if(!Number.isInteger(ki)||ki<0||ki>=parsed.custom.members.length) continue;
      ov[ki]={...v};
      if(ov[ki].mat) ov[ki].mat=remapMat(ov[ki].mat);
    }
    st.custom=FS.clone(parsed.custom);
    st.overrides=ov;
    st.selected=-1;
  } else {
    const ch=FS.clone(parsed.chassis);
    if(ch.groupSec&&typeof ch.groupSec==='object'){
      for(const g of Object.keys(ch.groupSec)) if(ch.groupSec[g]?.mat) ch.groupSec[g].mat=remapMat(ch.groupSec[g].mat);
    }
    if(ch.overrides&&typeof ch.overrides==='object'){
      for(const o of Object.values(ch.overrides)) if(o&&o.mat) o.mat=remapMat(o.mat);
    }
    const prevCasesStr=JSON.stringify(st.cases);
    applyChassisData(st, ch);
    casesChanged=JSON.stringify(st.cases)!==prevCasesStr;
  }

  // Warn if any referenced material ID does not exist in library
  const knownIds=new Set(FS.allMaterials().map(m=>m.id));
  const missingMats=new Set();
  for(const g of groups) if(!knownIds.has(st.groupSec[g].mat)) missingMats.add(st.groupSec[g].mat);
  for(const o of Object.values(st.overrides)) if(o.mat&&!knownIds.has(o.mat)) missingMats.add(o.mat);
  if(missingMats.size) warnings.push(`Unknown material(s) (${[...missingMats].join(', ')}) fell back to baseline steel.`);

  save();
  if(addedMatIds.length) FS.emit('materials');
  if(document.getElementById('ch-kpis')) FS.initChassis();
  if(casesChanged) FS.emit('cases');

  // Snapshot AFTER UI rebuild & events so normal redraws never falsely invalidate Undo
  const postSnap=JSON.stringify(snapshotChassis());
  const fr=frame();
  const summary=`Imported ${parsed.sourceLabel} (${fr.nodes.length} nodes, ${fr.members.length} tubes).${casesChanged?' Load cases updated (Suspension forces refreshed; hardpoints unchanged).':''}`;
  const undo=()=>{
    if(JSON.stringify(snapshotChassis())!==postSnap){
      if(FS.toast) FS.toast('Undo skipped because you edited the chassis after importing.');
      return;
    }
    if(addedMatIds.length){
      const rm=new Set(addedMatIds);
      FS.customMaterials=(FS.customMaterials||[]).filter(m=>!rm.has(m.id));
      FS.saveCustomMaterials();
    }
    applyChassisData(st, prevChassis);
    lastImpMsg='Restored previous chassis.';
    save();
    if(addedMatIds.length) FS.emit('materials');
    if(document.getElementById('ch-kpis')) FS.initChassis();
    if(casesChanged) FS.emit('cases');
    if(FS.toast) FS.toast('Restored previous chassis');
  };
  return {ok:true, summary, warnings, undo};
};

function analyse(){
  const fr=frame(), veh=FS.vehicle, n=fr.nodes.length;
  const mem=fr.members.map((m,i)=>{const s=secOf(m,i);return {...m,sec:s,mat:s.mat}});
  const model={nodes:fr.nodes,members:mem};
  let frameMass=0;
  const lens=mem.map(m=>FS.V.len(FS.V.sub(fr.nodes[m.n2].x,fr.nodes[m.n1].x)));
  mem.forEach((m,i)=>frameMass+=m.sec.A*1e-6*lens[i]*1e-3*m.mat.rho);

  // Sprung mass distribution (honoring Car Setup mass; reports exact sprung CG used)
  const unsprung=48, Ms=Math.max(50,veh.massCar+veh.massDriver-unsprung);
  const w=new Float64Array(n);
  const pick=(ids,m)=>{const ii=ids.map(id=>fr.idx[id]).filter(i=>i!==undefined);ii.forEach(i=>w[i]+=m/ii.length);return ii.length?0:m};
  let rest=Ms-veh.massDriver-st.ptMass;
  rest+=pick(['CK.loL','CK.loR','MH.loL','MH.loR','FH.loL','FH.loR'],veh.massDriver);
  rest+=pick(['MH.loL','MH.loR','R1.loL','R1.loR','R2.loL','R2.loR','R1.midL','R1.midR'],st.ptMass);
  for(let i=0;i<n;i++)w[i]+=Math.max(0,rest)/n;
  let M=0,xs=0,zs=0;
  for(let i=0;i<n;i++){M+=w[i];xs+=w[i]*fr.nodes[i].x[0];zs+=w[i]*fr.nodes[i].x[2]}
  xs/=M; zs/=M;

  const near=(p)=>{let b=-1,bd=Infinity;fr.nodes.forEach((nd,i)=>{const d=FS.V.len(FS.V.sub(nd.x,p));if(d<bd){bd=d;b=i}});return [b,bd]};
  const susp=FS.getSusp(); const mapWarn=[]; const pickupNodes=new Set();
  const A0=near([veh.wheelbase, 200,100])[0], B0=near([veh.wheelbase,-200,100])[0], C0=near([0,200,100])[0];
  const fixed321=new Set([6*A0,6*A0+1,6*A0+2,6*B0,6*B0+2,6*C0+2]);

  // Map links to nearest nodes once, saving pickup point offset for d x F moment transfer (A7)
  const linkMap={};
  for(const corner of ['FL','FR','RL','RR']){
    const hp=corner[0]==='F'?susp.front:susp.rear; const side=corner[1]==='L'?1:-1;
    linkMap[corner]=FS.SUSP_LINKS.map(([i,o,name])=>{
      const p=[hp[i][0],hp[i][1]*side,hp[i][2]];
      const [ni,d]=near(p); pickupNodes.add(ni);
      if(d>25&&side===1) mapWarn.push({corner:corner[0]==='F'?'Front':'Rear',name,d,node:fr.nodes[ni].id||ni});
      return {ni, offset:FS.V.sub(p, fr.nodes[ni].x)};
    });
  }

  const cases=st.cases.map(c=>{
    const L=new Float64Array(6*n);
    for(let i=0;i<n;i++){L[6*i]-=w[i]*9.81*c.ax;L[6*i+1]-=w[i]*9.81*c.ay;L[6*i+2]-=w[i]*9.81*c.nz}
    const cl=FS.cornerLoads(veh,M,xs,zs,c.ax,c.ay,c.nz);
    let linkOut={}, suspFailed=false;
    for(const corner of ['FL','FR','RL','RR']){
      const hp=corner[0]==='F'?susp.front:susp.rear; const side=corner[1]==='L'?1:-1;
      const r=FS.solveCorner(hp,cl.loads[corner],side);
      if(!r){suspFailed=true;continue}
      linkOut[corner]=r;
      r.forEach((lk,j)=>{
        const {ni, offset}=linkMap[corner][j];
        const F=lk.onChassis;
        L[6*ni]+=F[0]; L[6*ni+1]+=F[1]; L[6*ni+2]+=F[2];
        // Include offset moment d x F (N*mm) when pickup does not sit directly on node (A7)
        const mo=FS.V.cross(offset, F);
        L[6*ni+3]+=mo[0]; L[6*ni+4]+=mo[1]; L[6*ni+5]+=mo[2];
      });
    }
    const sol=suspFailed?null:FS.solveFrame(model,L,fixed321);
    let residF=0, residM=0;
    if(sol){
      let sx=0,sy=0,sz=0,mx=0,my=0,mz=0;
      for(let i=0;i<n;i++){
        const p=fr.nodes[i].x, fx=L[6*i], fy=L[6*i+1], fz=L[6*i+2];
        sx+=fx; sy+=fy; sz+=fz;
        mx+=L[6*i+3]+(p[1]*fz-p[2]*fy); my+=L[6*i+4]+(p[2]*fx-p[0]*fz); mz+=L[6*i+5]+(p[0]*fy-p[1]*fx);
      }
      residF=Math.hypot(sx,sy,sz); residM=Math.hypot(mx,my,mz)/1000; // N and N*m
    }
    return {...c,sol,cl,linkOut,resid:residF,residM,suspFailed};
  });

  // Torsion test
  const Lt=new Float64Array(6*n); const fixT=new Set(); const Tq=1e6;
  const rearN=[...new Set(linkMap.RL.concat(linkMap.RR).map(x=>x.ni))];
  rearN.forEach(i=>{for(let k=0;k<3;k++)fixT.add(6*i+k)});
  const fl=[...new Set(linkMap.FL.slice(0,4).map(x=>x.ni))], fr2=[...new Set(linkMap.FR.slice(0,4).map(x=>x.ni))];
  const yL=fl.reduce((s,i)=>s+fr.nodes[i].x[1],0)/Math.max(1,fl.length);
  const yR=fr2.reduce((s,i)=>s+fr.nodes[i].x[1],0)/Math.max(1,fr2.length);
  const span=yL-yR;
  let solT=null, kt=NaN;
  if(Math.abs(span)>10){
    fl.forEach(i=>Lt[6*i+2]+=Tq/span/fl.length);
    fr2.forEach(i=>Lt[6*i+2]-=Tq/span/fr2.length);
    solT=FS.solveFrame(model,Lt,fixT);
    if(solT){
      const zl=fl.reduce((s,i)=>s+solT.u[6*i+2],0)/fl.length;
      const zr=fr2.reduce((s,i)=>s+solT.u[6*i+2],0)/fr2.length;
      const th=Math.atan((zl-zr)/span)*180/Math.PI;
      if(Math.abs(th)>1e-9) kt=(Tq/1000)/th;
    }
  }
  st._kt=kt;

  const failedCases=cases.filter(c=>!c.sol);
  const solvedAll=failedCases.length===0;

  // Envelope across ALL solved cases (also stores per-case forces for A3 buckling check)
  const env=mem.map((m,i)=>{
    let vm=0,b=0,which='',N=0,Mm=0,T=0,worstComp=0;
    const all=[];
    cases.forEach(c=>{
      if(!c.sol)return;
      const r=c.sol.res[i];
      all.push(r);
      if(r.vm>vm){vm=r.vm;which=c.name;N=r.N;Mm=r.M;T=r.T}
      b=Math.max(b,r.buck);
      if(r.N<worstComp) worstComp=r.N;
    });
    const a=allow(m.mat);
    const u=solvedAll?(vm/a):NaN;
    const sf=solvedAll?(vm>1e-9?a/vm:Infinity):NaN;
    return {vm,u,sf,buck:b,which,N,M:Mm,T,worstComp,all,L:lens[i],allow:a};
  });

  // Rules checks per member (fixes A5: baselineSteel flag vs alternative steel)
  const rules=mem.map((m)=>{
    const r=FS.RULE_MIN[m.g]; if(!r||!r.t)return {ok:true,txt:'Not primary structure'};
    const s=m.sec; const steel=m.mat.cat==='Steel'; const baseline=!!m.mat.baselineSteel;
    if(m.g==='mainHoop'&&!steel) return {ok:false,txt:'Main hoop must be steel tubing (T 3.9.1)'};
    if(baseline){
      const bad=[];
      if(s.t<r.t-1e-6)bad.push(`wall ${s.t} < ${r.t} mm`);
      if(s.A<r.A)bad.push(`area ${s.A.toFixed(0)} < ${r.A} mm²`);
      if(s.I<r.I)bad.push(`I ${s.I.toFixed(0)} < ${r.I} mm⁴`);
      return bad.length?{ok:false,txt:bad.join(', ')+' (T 3.2.1 Table 2)'}:{ok:true,txt:'Meets Table 2'};
    }
    const ei=m.mat.E*s.I/(200*r.I);
    const label=steel?'Alternative steel (T 3.2.2)':'Alternative material';
    return {ok:ei>=1,alt:true,txt:`${label}: EI is ${(ei*100).toFixed(0)} % of steel minimum. Needs SES equivalence (T 3.4).`};
  });

  const geo=geomChecks(fr);
  const liftedAny=cases.filter(c=>c.cl&&c.cl.lifted&&c.cl.lifted.length);
  return {fr,mem,cases,env,frameMass,kt,M,xs,zs,mapWarn,rules,geo,pickupNodes,failedCases,solvedAll,liftedAny};
}

function geomChecks(fr){
  const g=id=>fr.idx[id]!==undefined?fr.nodes[fr.idx[id]].x:null; const out=[];
  const ang=(a,b)=>Math.abs(Math.atan2(b[0]-a[0],b[2]-a[2])*180/Math.PI);
  const mm=g('MH.midL'),mu=g('MH.upL'),fl=g('FH.loL'),fu=g('FH.upL'),rb=g('R1.upL'),sis=g('FH.midL'),mlo=g('MH.loL');
  if(mm&&mu){const a=ang(mm,mu);out.push({ok:a<10,t:`Main hoop above side impact leans ${a.toFixed(1)}° from vertical, max 10° (T 3.9.2)`})}
  else out.push({ok:true,note:true,t:'Not checked: main hoop nodes (MH.midL, MH.upL) not identified in custom frame.'});
  if(fl&&fu){const a=ang(fl,fu);out.push({ok:a<=20,t:`Front hoop leans ${a.toFixed(1)}° from vertical, max 20° (T 3.10.3)`})}
  else out.push({ok:true,note:true,t:'Not checked: front hoop nodes (FH.loL, FH.upL) not identified in custom frame.'});
  if(mu&&rb&&mm){const v1=FS.V.norm(FS.V.sub(mm,mu)),v2=FS.V.norm(FS.V.sub(rb,mu));const a=Math.acos(Math.max(-1,Math.min(1,FS.V.dot(v1,v2))))*180/Math.PI;out.push({ok:a>=30,t:`Main hoop to brace included angle ${a.toFixed(0)}°, min 30° (T 3.11.3)`})}
  // T 3.15 upper side impact height: 240–320 mm above lowest inside chassis point (floorZ)
  if(sis&&fl){
    const hAboveFloor=sis[2]-fl[2];
    const ok=hAboveFloor>=240&&hAboveFloor<=320;
    out.push({ok,t:`Upper side impact member is ${hAboveFloor.toFixed(0)} mm above floor rail (${sis[2].toFixed(0)} mm above ground); required 240–320 mm (T 3.15)`});
  }
  if(fl){
    const floorClear=fl[2]-12.7; // approx bottom of 25.4 mm tube
    out.push({ok:floorClear>=30,t:`Lowest chassis rail clearance ~${floorClear.toFixed(0)} mm (centreline ${fl[2].toFixed(0)} mm), min 30 mm (T 2.2.1)`});
  }
  return out;
}

// Optimiser (fixes A1, A2, A3): checks candidate section against EVERY load case for both yield & Euler buckling,
// and reports shrink, upsize, and impossible tubes!
function suggest(){
  if(!last||!last.solvedAll) return {shrink:[],upsize:[],impossible:[]};
  const shrink=[], upsize=[], impossible=[];
  const {mem,env}=last;
  mem.forEach((m,i)=>{
    const e=env[i]; const r=FS.RULE_MIN[m.g]; const mat=m.mat; const a=e.allow/st.targetSF;
    let best=null;
    const curMass=m.sec.A*e.L*1e-9*mat.rho;
    const curOk=(e.vm<=a)&&(e.buck*st.targetSF<=1)&&last.rules[i].ok;
    for(const D of FS.TUBE_OD)for(const t of FS.TUBE_T){
      if(t>=D/2||t<0.89)continue;
      const s=FS.tube(D,t);
      if(r&&r.t){
        if(mat.baselineSteel){if(t<r.t-1e-6||s.A<r.A||s.I<r.I)continue}
        else if(mat.E*s.I<200*r.I)continue;
      }
      // Check against EVERY load case (fixes A3!)
      const Pcr=Math.PI**2*mat.E*1e3*s.I/(e.L*e.L);
      let pass=true;
      for(const cr of e.all){
        const sig=Math.abs(cr.N)/s.A+cr.M/s.Z, tau=cr.T*(D/2)/s.J, vm=Math.sqrt(sig*sig+3*tau*tau);
        const comp=Math.max(0,-cr.N);
        if(vm>a||comp*st.targetSF>Pcr){pass=false;break}
      }
      if(!pass)continue;
      const mass=s.A*e.L*1e-9*mat.rho;
      if(!best||mass<best.mass) best={D,t,mass};
    }
    if(!best){
      impossible.push({i,g:m.g,cur:`${m.sec.D}×${m.sec.t}`,sug:'exceeds catalogue',save:0,u:e.u,kind:'impossible'});
    } else if(!curOk){
      upsize.push({i,g:m.g,cur:`${m.sec.D}×${m.sec.t}`,sug:`${best.D}×${best.t}`,save:curMass-best.mass,u:e.u,best,kind:'upsize'});
    } else if(curMass-best.mass>0.005){
      shrink.push({i,g:m.g,cur:`${m.sec.D}×${m.sec.t}`,sug:`${best.D}×${best.t}`,save:curMass-best.mass,u:e.u,best,kind:'shrink'});
    }
  });
  shrink.sort((a,b)=>b.save-a.save);
  upsize.sort((a,b)=>b.u-a.u);
  impossible.sort((a,b)=>b.u-a.u);
  return {shrink,upsize,impossible};
}

let vw=null, last=null, meshes=[];
function draw(){
  if(!vw||!last)return; vw.clear(); meshes=[];
  const {fr,mem,env,cases,rules,pickupNodes,solvedAll}=last; const S=1e-3;
  const cs=cases.find(c=>c.id===st.caseView)||cases[0];
  mem.forEach((m,i)=>{
    const a=new THREE.Vector3(...fr.nodes[m.n1].x).multiplyScalar(S), b=new THREE.Vector3(...fr.nodes[m.n2].x).multiplyScalar(S);
    let col;
    if(st.color==='group') col=new THREE.Color(FS.GROUP_COLORS[m.g]||'#888');
    else if(st.color==='rules') col=new THREE.Color(rules[i].ok?(rules[i].alt?'#c49a00':'#3a9d6a'):'#d7261e');
    else if(!solvedAll) col=new THREE.Color('#9aa1ac');
    else {const u=st.color==='case'&&cs&&cs.sol? cs.sol.res[i].vm/env[i].allow : env[i].u; col=new THREE.Color(FS.heatCss(u))}
    const r=m.sec.D/2*S*(i===st.selected?1.8:1);
    const geo=new THREE.CylinderGeometry(r,r,a.distanceTo(b),10,1);
    const mat=new THREE.MeshStandardMaterial({color:col,roughness:.55,metalness:.1,emissive:i===st.selected?0x552200:0});
    const ms=new THREE.Mesh(geo,mat); ms.position.copy(a.clone().add(b).multiplyScalar(.5));
    ms.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize()); ms.userData.i=i; vw.group.add(ms); meshes.push(ms);
  });
  const sg=new THREE.SphereGeometry(0.014,10,8);
  fr.nodes.forEach((nd,i)=>{const ms=new THREE.Mesh(sg,new THREE.MeshStandardMaterial({color:pickupNodes.has(i)?0xd7261e:0x30343a}));ms.position.set(...nd.x.map(v=>v*S));vw.group.add(ms)});
  if(st.defScale>0&&cs&&cs.sol){
    const pts=[]; const u=cs.sol.u;
    mem.forEach(m=>{for(const k of [m.n1,m.n2]){const p=fr.nodes[k].x;pts.push((p[0]+u[6*k]*st.defScale)*S,(p[1]+u[6*k+1]*st.defScale)*S,(p[2]+u[6*k+2]*st.defScale)*S)}});
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    vw.group.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x111111})));
  }
  drawWheels(vw.group); vw.render();
}
function drawWheels(group){
  const v=FS.vehicle,S=1e-3;const R=v.tyreD/2*S,W=v.tyreW*S;
  for(const [x,t] of [[0,v.trackF],[v.wheelbase,v.trackR]])for(const s of [1,-1]){
    const g=new THREE.CylinderGeometry(R,R,W,28,1,true);
    const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x22252a,transparent:true,opacity:.25,side:THREE.DoubleSide}));
    m.position.set(x*S,s*t/2*S,R); group.add(m);
  }
}

function syncCaseControlEnabled(){
  const sel=document.getElementById('ch-case');
  if(!sel) return;
  const active=(st.color==='case'||st.defScale>0);
  sel.disabled=!active;
  sel.title=active?'':'Switch Colour to "Stress in one case" or turn on Deflection to pick a load case.';
}

let lastImpMsg='';
function ui(){
  const host=document.getElementById('chassisApp'); if(!host) return;
  if(vw){vw.dispose();vw=null}
  const p=st.params; const customDis=st.custom?'disabled':'';
  const curSrc=st.custom?(st.custom.source||'Custom JSON frame'):'Parametric spaceframe';
  host.innerHTML=`<div class="tool"><div class="ctrl">
   <div class="card" id="ch-imp-card" style="padding:11px;display:grid;gap:8px;background:var(--bg)">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
     <h3 style="margin:0;font-size:16px">Chassis import &amp; export</h3>
     <span class="tag ${st.custom?'warn':'ok'}">${st.custom?'Custom':'Parametric'}</span>
    </div>
    <p class="note" style="margin:0">${st.custom?`Active: <b>${FS.esc(curSrc)}</b> (${st.custom.nodes.length} nodes, ${st.custom.members.length} tubes).`:'Import only the chassis (.json or .obj wireframe) without changing Car Setup, Suspension, Packaging, or Wind Tunnel.'}</p>
    <div id="ch-imp-drop" class="drop" style="padding:8px 10px">
     <input id="ch-imp-file" class="sr-file" type="file" accept=".json,.obj,.step,.stp,.igs,.iges">
     <div id="ch-imp-btns" style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center">
      <button class="btn primary small" id="ch-imp-btn" type="button">Import chassis</button>
      <button class="btn small" id="ch-exp-btn" type="button">Export chassis</button>
      ${st.custom?'<button class="btn small" id="ch-imp-back" type="button">Back to parametric</button>':''}
     </div>
     <div class="note" style="margin-top:5px">Or drop a <code>.json</code> / <code>.obj</code> chassis file here</div>
    </div>
    <p class="note" id="ch-imp-msg" role="status" aria-live="polite" style="margin:0">${FS.esc(lastImpMsg)}</p>
   </div>
   <details open><summary>Frame geometry (mm)</summary><div class="ctrl-body" id="ch-geom">
    ${FS.num('ch-fbX','Front bulkhead x (− ahead of front axle)',p.fbX,5,customDis)}
    ${FS.num('ch-fbH','Front bulkhead top height',p.fbH,5,customDis)}
    ${FS.num('ch-fbW','Front bulkhead width',p.fbW,5,customDis)}
    ${FS.num('ch-hoopX','Front hoop x',p.hoopX,5,customDis)}
    ${FS.num('ch-hoopTopZ','Front hoop top height',p.hoopTopZ,5,customDis)}
    ${FS.num('ch-mainX','Main hoop x',p.mainX,5,customDis)}
    ${FS.num('ch-mainTopZ','Main hoop top height',p.mainTopZ,5,customDis)}
    ${FS.num('ch-sisZ','Upper side impact height',p.sisZ,5,customDis)}
    ${FS.num('ch-cockpitW','Cockpit width',p.cockpitW,5,customDis)}
    ${FS.num('ch-rearW','Rear frame width',p.rearW,5,customDis)}
    ${FS.num('ch-floorZ','Floor rail height',p.floorZ,5,customDis)}
    <p class="note" id="ch-customNote"></p>
   </div></details>
   <details><summary>Tube sizes &amp; materials by group</summary><div class="ctrl-body">
    <div class="row wide"><label for="ch-allmat">Material for whole frame</label><select id="ch-allmat"><option value="">Mixed, set per group below</option>${FS.matOptions('__none')}</select></div>
    <label class="chk"><input id="ch-keepown" type="checkbox"> Keep tubes with individual materials</label>
    <div id="ch-groups" style="display:grid;gap:8px"></div>
   </div></details>
   <details><summary>Load cases &amp; target SF</summary><div class="ctrl-body">
    <div id="ch-cases" class="scroll"></div>
    <div class="row2"><button class="btn small" id="ch-addcase" type="button">+ Add load case</button><button class="btn small" id="ch-rstcases" type="button">Default cases</button></div>
    ${FS.num('ch-pt','Powertrain mass in rear bay (kg)',st.ptMass,1,'min="0" max="300"')}
    ${FS.num('ch-sf','Target safety factor (welded yield)',st.targetSF,0.1,'min="1" max="10"')}
   </div></details>
   <details><summary>Custom frame (JSON)</summary><div class="ctrl-body">
    <p class="note">Format: <code>{"nodes":[{"id":"A","x":[x,y,z]}],"members":[{"n1":0,"n2":1,"g":"sideImpact"}]}</code>.</p>
    <textarea id="ch-json" rows="5" style="width:100%;font:13px monospace" aria-label="Custom frame JSON"></textarea>
    <div class="row2"><button class="btn small" id="ch-load" type="button">Load JSON</button><button class="btn small" id="ch-copy" type="button">Copy current</button></div>
    <button class="btn small" id="ch-reset" type="button">Back to parametric frame</button>
    <p class="note" id="ch-jsonMsg" role="status" aria-live="polite"></p>
   </div></details>
  </div>
  <div class="stage-col">
   <div id="ch-alert"></div>
   <div class="kpis kpis-top" id="ch-kpis"></div>
   <div class="stage" id="ch-stage"><div class="legend"><div style="display:flex;gap:8px;align-items:center"><span>0</span><span class="ramp"></span><span>yield</span></div><div class="note" id="ch-legendNote">Stress ÷ welded yield, worst load case</div></div></div>
   <div class="row2" style="margin-top:10px;grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">
    <div class="row wide"><label for="ch-color">Colour tubes by</label><select id="ch-color"><option value="env">Worst case stress</option><option value="case">Stress in one case</option><option value="group">Tube group</option><option value="rules">Rules check</option></select></div>
    <div class="row wide"><label for="ch-case">Load case shown</label><select id="ch-case"></select></div>
    <div class="row wide"><label for="ch-def">Deflection scale</label><select id="ch-def"><option value="0">Off</option><option value="20">×20</option><option value="50">×50</option><option value="100">×100</option></select></div>
   </div>
   <div id="ch-sel" style="margin-top:10px"></div>
   <div class="seg" style="margin-top:14px" role="tablist" aria-label="Chassis results views">
    <button class="btn small" data-ctab="overview" type="button" aria-pressed="${st.resTab==='overview'}">Rules &amp; Lighten</button>
    <button class="btn small" data-ctab="tubes" type="button" aria-pressed="${st.resTab==='tubes'}">All Tubes (filter &amp; edit)</button>
   </div>
   <div id="ch-tab-overview" ${st.resTab==='overview'?'':'hidden'}>
    <div class="cols"><div class="card"><h3>Where to make it lighter <span class="tip" tabindex="0" data-tip="Checks every tube against all load cases (von Mises yield + Euler buckling) and Table 2 minimums.">?</span></h3><div id="ch-light"></div></div>
    <div class="card"><h3>Rules &amp; geometry checks <span class="tip" tabindex="0" data-tip="SES: Structural Equivalency Spreadsheet required by Formula Student rules (T 3.2–T 3.15).">?</span></h3><div id="ch-rules"></div></div></div>
   </div>
   <div id="ch-tab-tubes" ${st.resTab==='tubes'?'':'hidden'}>
    <div class="card" style="margin-top:10px"><h3>All frame tubes</h3><div id="ch-list"></div></div>
   </div>
  </div></div>`;

  // Restore dropdown visual states (B6)
  document.getElementById('ch-color').value=st.color;
  document.getElementById('ch-def').value=String(st.defScale);

  // Geometry listeners with validation
  for(const k of Object.keys(p)){
    const e=document.getElementById('ch-'+k);
    if(e) e.addEventListener('change',()=>{
      const r=FS.readNumber(e,{min:-2000,max:3000,fallback:p[k],label:k});
      if(r.ok){p[k]=r.value;run()}
    });
  }
  document.getElementById('ch-pt').onchange=e=>{const r=FS.readNumber(e.target,{min:0,max:300,fallback:st.ptMass,label:'Powertrain mass'});if(r.ok){st.ptMass=r.value;run()}};
  document.getElementById('ch-sf').onchange=e=>{const r=FS.readNumber(e.target,{min:1,max:10,fallback:st.targetSF,label:'Target SF'});if(r.ok){st.targetSF=r.value;run()}};

  renderGroups();
  document.getElementById('ch-allmat').onchange=e=>{
    const v=e.target.value;if(!v)return;const keep=document.getElementById('ch-keepown').checked;
    for(const g of groups)st.groupSec[g].mat=v;
    document.querySelectorAll('#ch-groups select[data-k=mat]').forEach(x=>x.value=v);
    if(!keep)for(const k of Object.keys(st.overrides)){delete st.overrides[k].mat;if(!Object.keys(st.overrides[k]).length)delete st.overrides[k]}
    run();
  };
  document.getElementById('ch-addcase').onclick=()=>{
    const id='c'+Date.now().toString(36);
    st.cases.push({id,name:`Custom case ${st.cases.length+1}`,ax:0,ay:0,nz:2});
    renderCases(true); run(); FS.emit('cases');
  };
  document.getElementById('ch-rstcases').onclick=()=>{
    const prev=FS.clone(st.cases);
    st.cases=defCases(); st.caseView=st.cases[0].id;
    renderCases(true); run(); FS.emit('cases');
    if(FS.toast) FS.toast('Reset load cases to defaults',()=>{st.cases=prev;renderCases(true);run();FS.emit('cases')});
  };

  migrate(frame());
  renderCases(true);

  vw=FS.viewer(document.getElementById('ch-stage'), {carSpace:true});
  if(vw){
    document.getElementById('ch-stage').append(FS.viewButtons(vw));
    const ray=new THREE.Raycaster(),mouse=new THREE.Vector2();let down=null;
    vw.renderer.domElement.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);
    vw.renderer.domElement.addEventListener('pointerup',e=>{
      if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;
      const r=vw.renderer.domElement.getBoundingClientRect();
      mouse.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
      ray.setFromCamera(mouse,vw.camera);
      const h=ray.intersectObjects(meshes)[0];
      st.selected=h?h.object.userData.i:-1;
      draw(); selPanel(); updateTubeListHighlight();
    });
  }
  document.getElementById('ch-color').onchange=e=>{
    st.color=e.target.value;
    document.getElementById('ch-legendNote').textContent=st.color==='case'?'Stress ÷ welded yield, selected case':st.color==='group'?'Colours show tube groups':st.color==='rules'?'Green meets Table 2, amber alternative/SES, red fails':'Stress ÷ welded yield, worst load case';
    syncCaseControlEnabled(); draw();
  };
  document.getElementById('ch-def').onchange=e=>{st.defScale=+e.target.value;syncCaseControlEnabled();draw()};
  document.getElementById('ch-case').onchange=e=>{st.caseView=e.target.value;draw()};
  syncCaseControlEnabled();

  host.querySelectorAll('[data-ctab]').forEach(b=>b.onclick=()=>{
    st.resTab=b.dataset.ctab;
    host.querySelectorAll('[data-ctab]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.ctab===st.resTab)));
    document.getElementById('ch-tab-overview').hidden=st.resTab!=='overview';
    document.getElementById('ch-tab-tubes').hidden=st.resTab!=='tubes';
    if(st.resTab==='tubes') tubeList(true);
  });

  // Prominent chassis-only Import / Export handlers
  const impFile=document.getElementById('ch-imp-file');
  const impMsg=document.getElementById('ch-imp-msg');
  const impDrop=document.getElementById('ch-imp-drop');
  const handleImportFile=async(file)=>{
    if(!file) return;
    if(file.size>5*1024*1024){lastImpMsg='File is too large (max 5 MB).';impMsg.textContent=lastImpMsg;impMsg.style.color='var(--bad)';return}
    try{
      const ext=file.name.split('.').pop().toLowerCase();
      const text=['step','stp','igs','iges'].includes(ext)?'CAD':await file.text();
      const parsed=FS.parseChassisImport(text, file.name);
      const res=FS.applyChassisImport(parsed);
      lastImpMsg=[res.summary, ...res.warnings].join(' ');
      const mEl=document.getElementById('ch-imp-msg');
      if(mEl){mEl.textContent=lastImpMsg;mEl.style.color=''}
      if(FS.toast) FS.toast(res.summary, res.undo);
    }catch(err){
      lastImpMsg='Import failed: '+err.message;
      impMsg.textContent=lastImpMsg;
      impMsg.style.color='var(--bad)';
    }
  };
  document.getElementById('ch-imp-btn').onclick=()=>impFile.click();
  impFile.onchange=e=>{const f=e.target.files[0];e.target.value='';handleImportFile(f)};
  impDrop.addEventListener('dragover',e=>{e.preventDefault();impDrop.classList.add('over')});
  impDrop.addEventListener('dragleave',()=>impDrop.classList.remove('over'));
  impDrop.addEventListener('drop',e=>{e.preventDefault();impDrop.classList.remove('over');if(e.dataTransfer.files[0])handleImportFile(e.dataTransfer.files[0])});
  document.getElementById('ch-exp-btn').onclick=()=>{
    const data=FS.exportChassisData();
    const text=JSON.stringify(data,null,2);
    try{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
      a.download='fs-chassis.json';
      document.body.append(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),2000);
      lastImpMsg=`Exported chassis only (${data.frame.nodes.length} nodes, ${data.frame.members.length} tubes) to fs-chassis.json.`;
      impMsg.textContent=lastImpMsg; impMsg.style.color='';
      if(FS.toast) FS.toast('Exported fs-chassis.json (chassis only)');
    }catch(e){
      lastImpMsg='Download blocked in this viewer; use "Copy current" under Custom frame (JSON).';
      impMsg.textContent=lastImpMsg;
    }
  };
  const backBtn=document.getElementById('ch-imp-back');
  const resetToParam=()=>{
    const prev=snapshotChassis();
    st.custom=null; st.overrides={}; lastImpMsg='Switched back to parametric frame.';
    save();
    FS.initChassis();
    const postSnap=JSON.stringify(snapshotChassis());
    if(FS.toast) FS.toast('Restored parametric frame',()=>{
      if(JSON.stringify(snapshotChassis())!==postSnap) return;
      applyChassisData(st,prev); lastImpMsg='Restored custom frame.'; save(); FS.initChassis();
    });
  };
  if(backBtn) backBtn.onclick=resetToParam;

  document.getElementById('ch-load').onclick=()=>{
    const m=document.getElementById('ch-jsonMsg');
    try{
      const parsed=FS.parseChassisImport(document.getElementById('ch-json').value, 'pasted.json');
      const res=FS.applyChassisImport(parsed);
      lastImpMsg=[res.summary, ...res.warnings].join(' ');
      const mEl=document.getElementById('ch-jsonMsg');
      if(mEl) mEl.textContent=lastImpMsg;
      if(FS.toast) FS.toast(res.summary, res.undo);
    }catch(err){m.textContent='Could not load: '+err.message}
  };
  document.getElementById('ch-copy').onclick=async()=>{
    const fr=frame();
    const t=JSON.stringify({nodes:fr.nodes.map(n=>({id:n.id,x:n.x.map(v=>Math.round(v))})),members:fr.members.map((m,i)=>{const s=secOf(m,i);return {n1:m.n1,n2:m.n2,g:m.g,D:s.D,t:s.t,mat:s.matId}})});
    document.getElementById('ch-json').value=t;
    try{await navigator.clipboard.writeText(t);document.getElementById('ch-jsonMsg').textContent='Copied to clipboard.'}
    catch(e){document.getElementById('ch-jsonMsg').textContent='Copy blocked; the JSON is in the box above.'}
  };
  document.getElementById('ch-reset').onclick=resetToParam;
  run(true);
}

function syncGeomDisabled(){
  const g=document.getElementById('ch-geom');
  if(!g) return;
  g.querySelectorAll('input').forEach(el=>el.disabled=!!st.custom);
}

function renderGroups(){
  const gh=document.getElementById('ch-groups'); if(!gh) return;
  gh.innerHTML=groups.map(g=>{
    const s=st.groupSec[g];
    return `<div style="border-left:4px solid ${FS.GROUP_COLORS[g]};padding-left:8px"><div style="font-size:14px;font-weight:600">${FS.esc(FS.RULE_MIN[g].label)}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1.6fr;gap:6px"><input aria-label="${FS.esc(g)} outside diameter mm" data-g="${FS.esc(g)}" data-k="D" type="number" step="0.01" min="4" max="150" value="${FS.esc(s.D)}"><input aria-label="${FS.esc(g)} wall mm" data-g="${FS.esc(g)}" data-k="t" type="number" step="0.01" min="0.3" max="40" value="${FS.esc(s.t)}"><select aria-label="${FS.esc(g)} material" data-g="${FS.esc(g)}" data-k="mat">${FS.matOptions(s.mat)}</select></div></div>`;
  }).join('')+'<p class="note">OD (mm), wall (mm), material. Click any tube in 3D or in "All Tubes" to override individually.</p>';
  gh.onchange=e=>{
    const g=e.target.dataset.g,k=e.target.dataset.k; if(!g)return;
    if(k==='mat'){st.groupSec[g].mat=e.target.value;syncAllMat();run();return}
    const cur=st.groupSec[g];
    const r=FS.readNumber(e.target,{min:k==='D'?4:0.3,max:k==='D'?150:cur.D/2-0.1,fallback:cur[k],label:`${g} ${k}`});
    if(!r.ok) return;
    if(k==='D'&&cur.t>=r.value/2){e.target.setAttribute('aria-invalid','true');e.target.title='OD must be > 2 × wall';e.target.value=String(cur.D);return}
    cur[k]=r.value; syncAllMat(); run();
  };
  syncAllMat();
}
function syncAllMat(){
  const allEl=document.getElementById('ch-allmat'); if(!allEl) return;
  const ms=[...new Set(groups.map(g=>st.groupSec[g].mat))];
  allEl.innerHTML=`<option value="">Mixed, set per group below</option>${FS.matOptions('__none')}`;
  allEl.value=ms.length===1?ms[0]:'';
}

// Preserves keyboard focus when editing load case numbers (fixes E2!)
function renderCases(rebuild){
  const h=document.getElementById('ch-cases'); if(!h) return;
  const sel=document.getElementById('ch-case');
  if(rebuild||!h.querySelector('table')){
    h.innerHTML=`<table><thead><tr><th>Case</th><th class="n">Brake</th><th class="n">Lat</th><th class="n">Vert</th><th></th></tr></thead><tbody>${st.cases.map((c,i)=>`<tr><td><input aria-label="Case ${i+1} name" data-i="${i}" data-k="name" type="text" value="${FS.esc(c.name)}" style="min-width:110px;min-height:36px;padding:3px 6px"></td>${['ax','ay','nz'].map(k=>`<td><input aria-label="${FS.esc(c.name)} ${k}" data-i="${i}" data-k="${k}" type="number" step="0.1" value="${FS.esc(c[k])}" style="width:62px;min-height:36px;padding:3px 5px"></td>`).join('')}<td>${st.cases.length>1?`<button class="btn small" data-rmc="${i}" type="button" aria-label="Remove ${FS.esc(c.name)}">✕</button>`:''}</td></tr>`).join('')}</tbody></table>`;
    h.onchange=e=>{
      const i=e.target.dataset.i, k=e.target.dataset.k; if(i===undefined||!k) return;
      const c=st.cases[+i]; if(!c) return;
      if(k==='name'){c.name=e.target.value.trim()||`Case ${+i+1}`;syncCaseSelect();save();FS.emit('cases');return}
      const r=FS.readNumber(e.target,{min:-5,max:8,fallback:c[k],label:`Case ${c.name} ${k}`});
      if(!r.ok) return;
      c[k]=r.value; run(); FS.emit('cases');
    };
    h.onclick=e=>{
      const rm=e.target.dataset.rmc;
      if(rm!==undefined&&st.cases.length>1){
        st.cases.splice(+rm,1);
        if(!st.cases.some(c=>c.id===st.caseView)) st.caseView=st.cases[0].id;
        renderCases(true); run(); FS.emit('cases');
      }
    };
  }
  syncCaseSelect();
}
function syncCaseSelect(){
  const sel=document.getElementById('ch-case');
  if(sel) sel.innerHTML=st.cases.map(c=>`<option value="${FS.esc(c.id)}" ${c.id===st.caseView?'selected':''}>${FS.esc(c.name)}</option>`).join('');
}

function run(first){
  const fn=document.getElementById('ch-customNote');
  if(fn)fn.textContent=st.custom?'Using your custom JSON frame. Parametric geometry inputs are disabled until you switch back.':'';
  save(); last=analyse(); syncCaseSelect(); draw();
  if(first&&vw&&vw.group.children.length){const b=new THREE.Box3().setFromObject(vw.group);vw.fit(b)}
  const {env,frameMass,kt,cases,mapWarn,rules,geo,M,xs,zs,failedCases,solvedAll,liftedAny}=last;

  const alertBox=document.getElementById('ch-alert');
  if(alertBox){
    alertBox.innerHTML=!solvedAll
      ? `<div class="msg bad" role="alert" style="margin-bottom:10px"><b>Frame did not solve</b> in ${failedCases.length} case(s) (${failedCases.map(c=>FS.esc(c.name)).join(', ')}). Check frame connectivity, zero-length tubes, or singular suspension hardpoints.</div>`
      : '';
  }

  const umax=solvedAll?Math.max(...env.map(e=>e.u)):NaN;
  const minSF=solvedAll?(umax>1e-9?1/umax:Infinity):NaN;
  const bmax=solvedAll?Math.max(...env.map(e=>e.buck)):NaN;
  const failCount=rules.filter(r=>!r.ok).length + geo.filter(c=>!c.ok).length;

  document.getElementById('ch-kpis').innerHTML=[
    {v:FS.fmt(frameMass,1)+' kg',l:'Tube frame mass (bare tubes)'},
    {v:Number.isFinite(kt)?FS.fmt(kt,0)+' Nm/°':'Not solved',l:'Torsional stiffness (front vs rear)',c:!Number.isFinite(kt)?'bad':kt>1500?'ok':'warn'},
    {v:solvedAll?FS.fmt(minSF,2):'Not solved',l:'Lowest safety factor (welded yield)',c:!solvedAll?'bad':minSF>=st.targetSF?'ok':minSF>=1?'warn':'bad'},
    {v:solvedAll?FS.fmt(bmax*100,0)+' %':'–',l:'Peak compression vs Euler buckling',c:!solvedAll?'bad':bmax<0.5?'ok':bmax<1?'warn':'bad'},
    {v:failCount?`${failCount} fail`:'All pass',l:'Rules & geometry checks',c:failCount?'bad':'ok'},
  ].map(k=>`<div class="kpi ${k.c||''}"><div class="v">${k.v}</div><div class="l">${k.l}</div></div>`).join('');

  // Lighten panel (fixes A1 & A2: hides savings if unsolved; lists impossible & upsize tubes FIRST)
  const lightEl=document.getElementById('ch-light');
  if(!solvedAll){
    lightEl.innerHTML=`<p class="msg bad">Fix the unsolved load case(s) above before running tube lightening.</p>
     <p style="margin-top:10px"><button class="btn primary" id="ch-apply" type="button" disabled>Apply suggested sizes</button> <button class="btn" id="ch-clear" type="button">Reset tube sizes to group</button></p>`;
  } else {
    const sg=suggest();
    const tot=sg.shrink.reduce((s,x)=>s+x.save,0);
    const needUp=[...sg.impossible,...sg.upsize];
    const tableRows=[...sg.impossible,...sg.upsize,...sg.shrink.slice(0,12)];
    lightEl.innerHTML=`<p>Sizing every tube to the lightest standard section that reaches SF ${st.targetSF} across <b>all load cases</b> (buckling + Table 2 minimums included) saves about <b>${FS.fmt(tot,2)} kg</b>.</p>
     ${needUp.length?`<p class="msg">${needUp.length} tube(s) need a bigger section to meet SF ${st.targetSF} or rules minimums (shown first below).</p>`:''}
     <div class="scroll"><table class="stack"><thead><tr><th>Tube</th><th>Group</th><th>Now</th><th>Suggested</th><th class="n">Δ Mass</th></tr></thead><tbody>${tableRows.map(x=>`<tr><td>#${x.i}</td><td>${FS.esc(FS.RULE_MIN[x.g].label)}</td><td>${FS.esc(x.cur)}</td><td>${x.kind==='impossible'?'<span class="tag bad">exceeds catalogue</span>':x.kind==='upsize'?`<span class="tag warn">${FS.esc(x.sug)} (upsize)</span>`:FS.esc(x.sug)}</td><td class="n">${x.kind==='impossible'?'–':(x.save>=0?'−':'+')+FS.fmt(Math.abs(x.save)*1000,0)+' g'}</td></tr>`).join('')||'<tr><td colspan="5">No changes needed at this safety factor.</td></tr>'}</tbody></table></div>
     <p style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px"><button class="btn primary" id="ch-apply" type="button" ${sg.shrink.length||sg.upsize.length?'':'disabled'}>Apply suggested sizes</button> <button class="btn" id="ch-clear" type="button">Reset tube sizes to group</button></p>
     <p class="note">Forces redistribute after resizing; apply, verify, and repeat. Rules-minimum tubes stay at or above Table 2 minimums.</p>`;
    document.getElementById('ch-apply').onclick=()=>{
      const prev=FS.clone(st.overrides);
      [...sg.upsize,...sg.shrink].filter(x=>x.best).forEach(x=>setOver(x.i,{D:x.best.D,t:x.best.t}));
      run();
      if(FS.toast) FS.toast('Applied suggested tube sizes',()=>{st.overrides=prev;run()});
    };
  }
  document.getElementById('ch-clear').onclick=()=>{
    const prev=FS.clone(st.overrides);
    for(const k of Object.keys(st.overrides)){delete st.overrides[k].D;delete st.overrides[k].t;if(!Object.keys(st.overrides[k]).length)delete st.overrides[k]}
    run();
    if(FS.toast) FS.toast('Reset tube sizes to group defaults',()=>{st.overrides=prev;run()});
  };

  // Rules & geometry checks
  const failR=rules.map((r,i)=>({...r,i})).filter(r=>!r.ok);
  const altR=rules.map((r,i)=>({...r,i})).filter(r=>r.ok&&r.alt);
  const groupFails={}; failR.forEach(r=>{groupFails[last.mem[r.i].g]=r.txt});
  const groupAlts={}; altR.forEach(r=>{groupAlts[last.mem[r.i].g]=r.txt});
  const maxRF=Math.max(0,...cases.map(c=>c.resid||0)), maxRM=Math.max(0,...cases.map(c=>c.residM||0));
  document.getElementById('ch-rules').innerHTML=`<ul class="checks">
   ${geo.map(c=>`<li><span class="tag ${c.note?'warn':c.ok?'ok':'bad'}">${c.note?'Note':c.ok?'Pass':'Fail'}</span><span>${FS.esc(c.t)}</span></li>`).join('')}
   ${Object.keys(groupFails).length?Object.entries(groupFails).map(([g,t])=>`<li><span class="tag bad">Fail</span><span>${FS.esc(FS.RULE_MIN[g].label)}: ${FS.esc(t)}</span></li>`).join(''):'<li><span class="tag ok">Pass</span><span>All primary-structure tubes meet Table 2 / stiffness minimums.</span></li>'}
   ${Object.entries(groupAlts).map(([g,t])=>`<li><span class="tag warn">SES</span><span>${FS.esc(FS.RULE_MIN[g].label)}: ${FS.esc(t)}</span></li>`).join('')}
   ${mapWarn.length?`<li><span class="tag warn">Check</span><span>${mapWarn.length} suspension pickup(s) > 25 mm from a node (offset moment d×F applied): ${mapWarn.slice(0,4).map(w=>`${w.corner} ${w.name} ${w.d.toFixed(0)} mm`).join(', ')}${mapWarn.length>4?'…':''}.</span></li>`:''}
   ${liftedAny.length?`<li><span class="tag warn">Lift</span><span>Inside wheel lifted in: ${liftedAny.map(c=>`${FS.esc(c.name)} (${c.cl.lifted.join(',')})`).join('; ')}.</span></li>`:''}
   <li><span class="tag warn">Note</span><span>Sprung mass ${FS.fmt(M,0)} kg · CG (${FS.fmt(xs,0)}, ${FS.fmt(zs,0)}) mm · Max equilibrium residual ${FS.fmt(maxRF,0)} N, ${FS.fmt(maxRM,0)} N·m.</span></li></ul>`;

  selPanel();
  if(st.resTab==='tubes') tubeList(false);
}

function selPanel(){
  const h=document.getElementById('ch-sel'); if(!h) return;
  const i=st.selected;
  if(i<0||!last||!last.mem[i]){h.innerHTML='<p class="note">Click any tube in the 3D frame to inspect its forces or override its size and material.</p>';return}
  const m=last.mem[i],e=last.env[i],s=m.sec; const n1=last.fr.nodes[m.n1],n2=last.fr.nodes[m.n2];
  h.innerHTML=`<div class="card"><h3>Tube #${i} · ${FS.esc(FS.RULE_MIN[m.g].label)}</h3><p class="note">${FS.esc(n1.id||m.n1)} → ${FS.esc(n2.id||m.n2)}, ${FS.fmt(e.L,0)} mm${s.over?' · overridden':''}. Rules: ${FS.esc(last.rules[i].txt)}</p>
  <div class="scroll"><table><thead><tr><th>Case</th><th class="n">Axial</th><th class="n">Bending</th><th class="n">Torsion</th><th class="n">Stress</th></tr></thead><tbody>${last.cases.map(c=>{const r=c.sol?.res[i];return r?`<tr><td>${FS.esc(c.name)}</td><td class="n">${FS.fmt(r.N,0)} N</td><td class="n">${FS.fmt(r.M/1000,1)} Nm</td><td class="n">${FS.fmt(r.T/1000,1)} Nm</td><td class="n">${FS.fmt(r.vm,0)} MPa</td></tr>`:''}).join('')}</tbody></table></div>
  <div style="display:grid;grid-template-columns:1fr 1fr 1.8fr auto;gap:6px;margin-top:8px;align-items:end"><div><label for="ch-oD">OD mm</label><input id="ch-oD" type="number" step="0.01" min="4" max="150" value="${FS.esc(s.D)}"></div><div><label for="ch-ot">Wall mm</label><input id="ch-ot" type="number" step="0.01" min="0.3" max="40" value="${FS.esc(s.t)}"></div><div><label for="ch-om">Material</label><select id="ch-om">${matSel(m.g,s.ownMat?s.matId:'')}</select></div><button class="btn small" id="ch-oset" type="button">Apply</button></div>
  ${s.over?'<button class="btn small" id="ch-ounset" type="button" style="margin-top:6px">Use group size and material</button>':''}</div>`;
  const applySel=()=>{
    const g=st.groupSec[m.g];
    const rD=FS.readNumber(document.getElementById('ch-oD'),{min:4,max:150,fallback:s.D,label:'OD'});
    const rT=FS.readNumber(document.getElementById('ch-ot'),{min:0.3,max:rD.value/2-0.1,fallback:s.t,label:'Wall'});
    if(!rD.ok||!rT.ok) return;
    const D=rD.value, t=rT.value;
    setOver(i,{D:D===g.D&&t===g.t?undefined:D,t:D===g.D&&t===g.t?undefined:t,mat:document.getElementById('ch-om').value||undefined});
    run();
  };
  document.getElementById('ch-oset').onclick=applySel;
  document.getElementById('ch-om').onchange=applySel;
  const u=document.getElementById('ch-ounset');if(u)u.onclick=()=>{delete st.overrides[i];run()};
}

function matSel(g,sel){
  const gm=FS.mat(st.groupSec[g]?.mat);
  return `<option value="" ${sel?'':'selected'}>Same as group (${FS.esc(gm.name)})</option>`+FS.matOptions(sel||'__none');
}

function updateTubeListHighlight(){
  const h=document.getElementById('ch-list'); if(!h) return;
  h.querySelectorAll('tr[data-ti]').forEach(tr=>{
    tr.style.background=(+tr.dataset.ti===st.selected)?'var(--panel)':'';
  });
}

// Unified sortable/filterable tube table — preserves scroll & focus when updating in place (fixes E2!)
function tubeList(forceRebuild){
  const h=document.getElementById('ch-list'); if(!h||!last)return;
  const {mem,env,fr,solvedAll}=last;
  const scroller=h.querySelector('.tube-scroll');
  const prevScroll=scroller?scroller.scrollTop:0;
  // If user is currently focused inside an input in this table and not forcing rebuild, update only readouts in place!
  if(!forceRebuild && scroller && h.contains(document.activeElement) && document.activeElement.matches('input,select')){
    mem.forEach((m,i)=>{
      const tr=h.querySelector(`tr[data-ti="${i}"]`); if(!tr) return;
      const s=m.sec, e=env[i]; const mass=s.A*e.L*1e-9*m.mat.rho;
      const mc=tr.querySelector('.t-mass'), sc=tr.querySelector('.t-stress'), sfc=tr.querySelector('.t-sf');
      if(mc) mc.textContent=FS.fmt(mass*1000,0)+' g';
      if(sc) sc.textContent=solvedAll?FS.fmt(e.vm,0)+' MPa':'–';
      if(sfc) sfc.innerHTML=solvedAll?`<span class="tag ${e.sf>=st.targetSF?'ok':e.sf>=1?'warn':'bad'}">${FS.fmt(e.sf,2)}</span>`:'<span class="tag bad">–</span>';
    });
    return;
  }

  let indices=mem.map((_,i)=>i);
  if(st.tubeFilter==='top') indices=indices.sort((a,b)=>(env[b].u||0)-(env[a].u||0)).slice(0,15);
  else if(st.tubeFilter!=='all') indices=indices.filter(i=>mem[i].g===st.tubeFilter);
  if(st.tubeSort==='sf') indices.sort((a,b)=>(env[a].sf??Infinity)-(env[b].sf??Infinity));
  else if(st.tubeSort==='stress') indices.sort((a,b)=>(env[b].vm||0)-(env[a].vm||0));
  else if(st.tubeSort==='id') indices.sort((a,b)=>a-b);

  const own=Object.values(st.overrides).filter(o=>o.mat).length, sized=Object.values(st.overrides).filter(o=>o.D!=null).length;
  const rows=indices.map(i=>{
    const m=mem[i], s=m.sec, e=env[i]; const mass=s.A*e.L*1e-9*m.mat.rho;
    return `<tr data-ti="${i}" ${i===st.selected?'style="background:var(--panel)"':''}>
      <td><button class="btn small" data-pick="${i}" type="button" aria-label="Show tube ${i}">#${i}</button></td>
      <td>${FS.esc(FS.RULE_MIN[m.g].label)}<div class="note">${FS.esc(fr.nodes[m.n1].id||m.n1)}–${FS.esc(fr.nodes[m.n2].id||m.n2)}</div></td>
      <td><input aria-label="Tube ${i} OD" data-i="${i}" data-k="D" type="number" step="0.01" min="4" max="150" value="${FS.esc(s.D)}" style="width:74px;min-height:36px;padding:3px 5px${s.ownSize?';border-color:var(--warn)':''}"></td>
      <td><input aria-label="Tube ${i} wall" data-i="${i}" data-k="t" type="number" step="0.01" min="0.3" max="40" value="${FS.esc(s.t)}" style="width:68px;min-height:36px;padding:3px 5px${s.ownSize?';border-color:var(--warn)':''}"></td>
      <td><select aria-label="Tube ${i} material" data-i="${i}" data-k="mat" style="min-width:170px;min-height:36px;padding:3px 5px${s.ownMat?';border-color:var(--warn)':''}">${matSel(m.g,s.ownMat?s.matId:'')}</select></td>
      <td class="n t-stress">${solvedAll?FS.fmt(e.vm,0)+' MPa':'–'}</td>
      <td class="n t-mass">${FS.fmt(mass*1000,0)} g</td>
      <td class="n t-sf">${solvedAll?`<span class="tag ${e.sf>=st.targetSF?'ok':e.sf>=1?'warn':'bad'}">${FS.fmt(e.sf,2)}</span>`:'<span class="tag bad">–</span>'}</td>
    </tr>`;
  }).join('');

  h.innerHTML=`<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px">
    <select id="ch-tfilt" aria-label="Filter tubes" style="max-width:210px"><option value="all">All ${mem.length} tubes</option><option value="top">Top 15 most loaded</option>${groups.map(g=>`<option value="${g}">${FS.esc(FS.RULE_MIN[g].label)}</option>`).join('')}</select>
    <select id="ch-tsort" aria-label="Sort tubes" style="max-width:180px"><option value="sf">Sort: lowest SF first</option><option value="stress">Sort: highest stress</option><option value="id">Sort: tube #</option></select>
    <span class="note">${own} custom material · ${sized} custom size</span>
  </div>
  <div class="scroll tube-scroll" style="max-height:480px;overflow-y:auto"><table class="stack"><thead><tr><th>Tube</th><th>Group &amp; Nodes</th><th>OD mm</th><th>Wall mm</th><th>Material</th><th class="n">Stress</th><th class="n">Mass</th><th class="n">SF</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  document.getElementById('ch-tfilt').value=st.tubeFilter;
  document.getElementById('ch-tsort').value=st.tubeSort;
  document.getElementById('ch-tfilt').onchange=e=>{st.tubeFilter=e.target.value;tubeList(true)};
  document.getElementById('ch-tsort').onchange=e=>{st.tubeSort=e.target.value;tubeList(true)};
  const newSc=h.querySelector('.tube-scroll'); if(newSc) newSc.scrollTop=prevScroll;

  h.onchange=e=>{
    const i=e.target.dataset.i; if(i===undefined)return;
    const k=e.target.dataset.k; const m=mem[i];
    if(k==='mat'){setOver(i,{mat:e.target.value||undefined});run();return}
    const g=st.groupSec[m.g], cur=secOf(m,i);
    const r=FS.readNumber(e.target,{min:k==='D'?4:0.3,max:k==='D'?150:cur.D/2-0.1,fallback:cur[k],label:`Tube #${i} ${k}`});
    if(!r.ok) return;
    const D=k==='D'?r.value:cur.D, t=k==='t'?r.value:cur.t;
    if(t>=D/2){e.target.setAttribute('aria-invalid','true');e.target.value=String(cur[k]);return}
    setOver(i,D===g.D&&t===g.t?{D:undefined,t:undefined}:{D,t});
    run();
  };
  h.onclick=e=>{
    const p=e.target.dataset.pick;
    if(p!==undefined){
      st.selected=+p; draw(); selPanel(); updateTubeListHighlight();
      const rm=window.matchMedia&&window.matchMedia('(prefers-reduced-motion:reduce)').matches;
      document.getElementById('ch-stage').scrollIntoView({behavior:rm?'auto':'smooth',block:'center'});
    }
  };
}

FS.chassisAnalyse = analyse;
FS.loadChassisState=(raw, {silent=false}={})=>{
  lastImpMsg='';
  applyChassisData(st,raw);
  save();
  if(!silent&&document.getElementById('ch-kpis')) FS.initChassis();
};

FS.on('vehicle',()=>{if(document.getElementById('ch-kpis'))run()});
FS.on('susp',()=>{if(document.getElementById('ch-kpis'))run()});
FS.on('car',()=>{lastImpMsg='';if(document.getElementById('ch-kpis'))FS.initChassis()});
// Reuse WebGL viewer when materials change (fixes E1 & B6!)
FS.on('materials',()=>{
  if(!document.getElementById('ch-kpis')) return;
  renderGroups();
  if(st.resTab==='tubes') tubeList(true);
  run();
});
FS.initChassis=ui;
})();
