// CalculiX (ccx) decks and result parsing for the chassis tube frame (B32R pipe beams) and solid parts (C3D10 from gmsh).
const fs=require('fs'),path=require('path');
const V={sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],len:a=>Math.hypot(a[0],a[1],a[2]),dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm:a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}};
const f6=v=>Number(v).toPrecision(9);

// ---------------------------------------------------------------------------------------------------------------
// Frame model: {nodes:[[x,y,z] mm], members:[{n1,n2,D,t,E (GPa),nu,rho,allow (MPa),name?}],
//   cases:[{id,name,loads:[[node,fx,fy,fz]] N, fixed:[[node,[dofs 1..6]]]}], nseg:int}
// (ccx 2.21-2.24 gives wrong buckling factors and crashes on free-free modes with expanded B32R pipes, so the frame run is static only.)
// Each member becomes nseg B32R elements (2*nseg+1 nodes). Member end nodes keep their index+1 as ccx node ids.
function frameDeck(model){
  const nseg=Math.max(1,model.nseg||2);
  const L=[];const nn=model.nodes.length;let nid=nn;
  L.push('** FS Design Lab chassis frame, units mm N MPa t','*NODE, NSET=NALL');
  model.nodes.forEach((p,i)=>L.push(`${i+1},${f6(p[0])},${f6(p[1])},${f6(p[2])}`));
  const elems=[];// {member, id, nodes:[a,m,b]}
  const extra=[];
  model.members.forEach((m,mi)=>{
    const a=model.nodes[m.n1],b=model.nodes[m.n2];const ids=[m.n1+1];
    for(let k=1;k<2*nseg;k++){const s=k/(2*nseg);nid++;extra.push(`${nid},${f6(a[0]+(b[0]-a[0])*s)},${f6(a[1]+(b[1]-a[1])*s)},${f6(a[2]+(b[2]-a[2])*s)}`);ids.push(nid)}
    ids.push(m.n2+1);
    for(let e=0;e<nseg;e++)elems.push({member:mi,id:elems.length+1,nodes:[ids[2*e],ids[2*e+1],ids[2*e+2]]});
  });
  L.push(...extra);
  // one element set per member so each gets its own section, material and orientation
  model.members.forEach((m,mi)=>{
    L.push(`*ELEMENT, TYPE=B32R, ELSET=M${mi+1}`);
    elems.filter(e=>e.member===mi).forEach(e=>L.push(`${e.id},${e.nodes.join(',')}`));
  });
  const mats=new Map();
  model.members.forEach(m=>{const k=`${m.E}|${m.nu}|${m.rho}`;if(!mats.has(k))mats.set(k,'MAT'+(mats.size+1))});
  for(const [k,name] of mats){const [E,nu,rho]=k.split('|').map(Number);L.push(`*MATERIAL, NAME=${name}`,'*ELASTIC',`${f6(E*1000)},${f6(nu)}`,'*DENSITY',`${f6(rho*1e-12)}`)}
  model.members.forEach((m,mi)=>{
    const a=model.nodes[m.n1],b=model.nodes[m.n2];const ex=V.norm(V.sub(b,a));
    const ref=Math.abs(ex[2])>0.95?[1,0,0]:[0,0,1];const n1=V.norm(V.cross(ref,ex));
    L.push(`*BEAM SECTION, ELSET=M${mi+1}, MATERIAL=${mats.get(`${m.E}|${m.nu}|${m.rho}`)}, SECTION=PIPE`,`${f6(m.D/2)},${f6(m.t)}`,`${f6(n1[0])},${f6(n1[1])},${f6(n1[2])}`);
  });
  const cases=model.cases||[];
  cases.forEach((c,ci)=>{
    L.push(`** case ${ci+1}: ${String(c.name).replace(/[\r\n]/g,' ')}`,'*STEP','*STATIC','*BOUNDARY, OP=NEW');
    for(const [n,dofs] of c.fixed)for(const d of dofs)L.push(`${n+1},${d},${d},0.`);
    L.push('*CLOAD, OP=NEW');
    for(const [n,fx,fy,fz,mx,my,mz] of c.loads){if(fx)L.push(`${n+1},1,${f6(fx)}`);if(fy)L.push(`${n+1},2,${f6(fy)}`);if(fz)L.push(`${n+1},3,${f6(fz)}`);if(mx)L.push(`${n+1},4,${f6(mx)}`);if(my)L.push(`${n+1},5,${f6(my)}`);if(mz)L.push(`${n+1},6,${f6(mz)}`)}
    L.push('*NODE PRINT, NSET=NALL','U','*EL PRINT, ELSET=EALL','S','*END STEP');
  });
  // EALL set must come before use
  const eall=['*ELSET, ELSET=EALL'];model.members.forEach((m,mi)=>eall.push(`M${mi+1}`));
  const firstStep=L.findIndex(l=>l==='*STEP');
  L.splice(firstStep<0?L.length:firstStep,0,...eall);
  return {text:L.join('\n')+'\n',elems,nseg};
}

// Parse a ccx .dat file into steps: [{disp:Map(node->[ux,uy,uz]), stress:Map(elem->[[sxx,syy,szz,sxy,sxz,syz] per ip]), buckle:[factors], freq:[Hz]}]
function parseDat(text){
  const lines=text.split(/\r?\n/);const steps=[];let cur=null,mode=null,lastTime=null;
  const newStep=()=>{cur={disp:new Map(),stress:new Map(),buckle:[],freq:[]};steps.push(cur)};
  for(let i=0;i<lines.length;i++){const l=lines[i];const t=l.trim();
    if(/^S T E P/.test(t)){newStep();mode=null;continue}
    if(!cur)newStep();
    if(/^displacements \(vx,vy,vz\)/.test(t)){mode='u';continue}
    if(/^stresses \(elem, integ\.pnt\./.test(t)){mode='s';continue}
    if(/B U C K L I N G   F A C T O R/.test(t)){mode='b';continue}
    if(/E I G E N V A L U E   O U T P U T/.test(t)){mode='f';continue}
    if(!t){continue}
    const p=t.split(/\s+/);
    if(mode==='u'&&p.length===4&&/^\d+$/.test(p[0]))cur.disp.set(+p[0],[+p[1],+p[2],+p[3]]);
    else if(mode==='s'&&p.length===8&&/^\d+$/.test(p[0])){const e=+p[0];if(!cur.stress.has(e))cur.stress.set(e,[]);cur.stress.get(e)[+p[1]-1]=p.slice(2).map(Number)}
    else if(mode==='b'&&p.length===2&&/^\d+$/.test(p[0]))cur.buckle.push(+p[1]);
    else if(mode==='f'&&p.length>=5&&/^\d+$/.test(p[0])&&/E[+-]/i.test(p[1]))cur.freq.push(+p[3]);
    else if(/^[a-z]/i.test(t)&&mode!=='b'&&mode!=='f')mode=null;
  }
  return steps.filter(s=>s.disp.size||s.stress.size||s.buckle.length||s.freq.length);
}

// Beam extreme-fibre von Mises per member from B32R pipe integration-point stresses.
// ccx integrates a PIPE section at 8 points round the mid-wall circle at two Gauss stations (xi = -+1/sqrt3).
// We take the traction on the cross-section (axial stress and shear), split axial into mean + bending,
// extrapolate linearly to the element ends and scale the bending and shear parts from mid-wall to the outer radius.
function memberStress(model,deck,step){
  const k=(Math.sqrt(3)-1)/2;
  return model.members.map((m,mi)=>{
    const a=model.nodes[m.n1],b=model.nodes[m.n2];const t=V.norm(V.sub(b,a));
    const rOut=m.D/2,rMid=m.D/2-m.t/2,sc=rOut/rMid;
    let vmMax=0,axial=0;
    for(const e of deck.elems){if(e.member!==mi)continue;const ips=step.stress.get(e.id);if(!ips||ips.length<16)continue;
      const st=[0,1].map(s=>ips.slice(s*8,s*8+8).map(S=>{const [xx,yy,zz,xy,xz,yz]=S;
        const St=[xx*t[0]+xy*t[1]+xz*t[2],xy*t[0]+yy*t[1]+yz*t[2],xz*t[0]+yz*t[1]+zz*t[2]];
        const sig=V.dot(St,t);const tau=V.len(V.sub(St,[sig*t[0],sig*t[1],sig*t[2]]));return {sig,tau}}));
      const mean=st.map(pts=>pts.reduce((s,p)=>s+p.sig,0)/pts.length);
      axial=Math.abs(mean[0])>Math.abs(axial)?mean[0]:axial;
      for(let j=0;j<8;j++)for(const [s0,s1] of [[0,1],[1,0]]){
        const sigEnd=st[s0][j].sig+k*(st[s0][j].sig-st[s1][j].sig), mEnd=mean[s0]+k*(mean[s0]-mean[s1]);
        const tauEnd=st[s0][j].tau+k*(st[s0][j].tau-st[s1][j].tau);
        const sig=mEnd+(sigEnd-mEnd)*sc, tau=Math.abs(tauEnd)*sc;
        vmMax=Math.max(vmMax,Math.sqrt(sig*sig+3*tau*tau));
      }}
    return {vm:vmMax,sigAx:axial,u:m.allow?vmMax/m.allow:null};
  });
}

function frameResults(model,deck,datText){
  const steps=parseDat(datText);const nc=(model.cases||[]).length;
  const cases=(model.cases||[]).map((c,ci)=>{const s=steps[ci];if(!s)return {id:c.id,name:c.name,ok:false};
    const disp=[];let umax=0;for(let i=0;i<model.nodes.length;i++){const u=s.disp.get(i+1)||[0,0,0];disp.push(u);umax=Math.max(umax,V.len(u))}
    return {id:c.id,name:c.name,ok:true,torsion:!!c.torsion,members:memberStress(model,deck,s),disp,umax}});
  return {cases};
}

// ---------------------------------------------------------------------------------------------------------------
// Solid parts. gmsh writes mesh.inp with C3D10 volume elements, CPS6 triangles for each physical surface and NSET/ELSET groups.
function parseInp(text){
  const nodes=new Map();const blocks=[];const nsets={},elsets={};let cur=null;
  for(const raw of text.split(/\r?\n/)){const l=raw.trim();if(!l||l.startsWith('**'))continue;
    if(l[0]==='*'){const kw=l.toUpperCase();
      if(kw.startsWith('*NODE')&&!kw.startsWith('*NODE ')||kw==='*NODE'||/^\*NODE\s*,/.test(kw)){cur={k:'node'};continue}
      if(kw.startsWith('*ELEMENT')){const type=(/TYPE=([A-Z0-9]+)/.exec(kw)||[])[1];const es=(/ELSET=([^,\s]+)/i.exec(l)||[])[1];cur={k:'elem',type,elset:es,elems:[]};blocks.push(cur);continue}
      if(kw.startsWith('*NSET')){const n=(/NSET=([^,\s]+)/i.exec(l)||[])[1];cur={k:'nset',name:n};nsets[n]=nsets[n]||[];continue}
      if(kw.startsWith('*ELSET')){const n=(/ELSET=([^,\s]+)/i.exec(l)||[])[1];cur={k:'elset',name:n};elsets[n]=elsets[n]||[];continue}
      cur=null;continue}
    if(!cur)continue;const p=l.split(',').map(s=>s.trim()).filter(Boolean);
    if(cur.k==='node')nodes.set(+p[0],[+p[1],+p[2],+p[3]]);
    else if(cur.k==='elem')cur.elems.push(p.map(Number));
    else if(cur.k==='nset')nsets[cur.name].push(...p.map(Number));
    else if(cur.k==='elset')elsets[cur.name].push(...p.map(v=>isNaN(+v)?v:+v));
  }
  return {nodes,blocks,nsets,elsets};
}

// Consistent nodal forces for a uniform traction on 6-node triangles: corners 0, midside nodes area/3 each.
function tractionLoads(mesh,elsetName,force){
  const ids=new Set(mesh.elsets[elsetName]||[]);const tris=[];
  for(const b of mesh.blocks){if(!/^(CPS6|STRI65|S6|CPE6)$/.test(b.type||''))continue;for(const e of b.elems)if(ids.has(e[0])||b.elset===elsetName)tris.push(e.slice(1))}
  let total=0;const share=new Map();
  for(const t of tris){const [a,b,c]=t.slice(0,3).map(n=>mesh.nodes.get(n));const A=V.len(V.cross(V.sub(b,a),V.sub(c,a)))/2;total+=A;
    if(t.length>=6)for(const n of t.slice(3,6))share.set(n,(share.get(n)||0)+A/3);
    else for(const n of t.slice(0,3))share.set(n,(share.get(n)||0)+A/3)}
  const out=[];if(total<=0)return {loads:out,area:0};
  for(const [n,a] of share)out.push([n,force[0]*a/total,force[1]*a/total,force[2]*a/total]);
  return {loads:out,area:total};
}

// part: {mesh: parsed inp, material:{E GPa,nu,rho}, fixed:[groupName], loads:[{group,F:[fx,fy,fz] N}], modes:int}
function partDeck(part){
  const m=part.mesh;const L=['** FS Design Lab part, units mm N MPa t','*NODE, NSET=NALL'];
  for(const [id,p] of m.nodes)L.push(`${id},${f6(p[0])},${f6(p[1])},${f6(p[2])}`);
  let nvol=0;
  for(const b of m.blocks){if(!/^C3D/.test(b.type||''))continue;L.push(`*ELEMENT, TYPE=${b.type}, ELSET=PART`);for(const e of b.elems){L.push(e.join(','));nvol++}}
  if(!nvol)throw new Error('The mesh has no solid elements. Check that the STEP file contains a closed solid.');
  const usedN=new Set();for(const b of m.blocks)if(/^C3D/.test(b.type||''))for(const e of b.elems)for(const n of e.slice(1))usedN.add(n);
  for(const g of part.fixed){const ns=(m.nsets[g]||[]).filter(n=>usedN.has(n));if(!ns.length)throw new Error(`Support face group ${g} has no nodes`);L.push(`*NSET, NSET=${g}`);for(let i=0;i<ns.length;i+=12)L.push(ns.slice(i,i+12).join(','))}
  const mat=part.material;L.push('*MATERIAL, NAME=M1','*ELASTIC',`${f6(mat.E*1000)},${f6(mat.nu)}`,'*DENSITY',`${f6(mat.rho*1e-12)}`,'*SOLID SECTION, ELSET=PART, MATERIAL=M1');
  L.push('*STEP','*STATIC','*BOUNDARY');for(const g of part.fixed)L.push(`${g},1,3,0.`);
  L.push('*CLOAD');let applied=[0,0,0];
  for(const ld of part.loads){const r=tractionLoads(m,ld.group,ld.F);if(!r.area)throw new Error(`Load face group ${ld.group} has no surface triangles`);
    for(const [n,fx,fy,fz] of r.loads){L.push(`${n},1,${f6(fx)}`,`${n},2,${f6(fy)}`,`${n},3,${f6(fz)}`);applied[0]+=fx;applied[1]+=fy;applied[2]+=fz}}
  L.push('*NODE FILE','U','*EL FILE','S','*END STEP');
  if(part.modes>0){L.push('*STEP','*FREQUENCY',String(part.modes),'*BOUNDARY');for(const g of part.fixed)L.push(`${g},1,3,0.`);L.push('*END STEP')}
  return {text:L.join('\n')+'\n',applied,usedNodes:usedN};
}

// Minimal ASCII .frd reader, fed one line at a time so big files can be streamed: results [{name:'DISP'|'STRESS', step, values:Map(node->array)}], plus nodes.
// first:true keeps only the first block of each name (the static step), which skips the mode shapes of a frequency step.
class FrdParser{
  constructor({first=false}={}){this.first=first;this.nodes=new Map();this.results=[];this.step=0;this.mode=null;this.block=null;this.last=null;this.skip=false}
  line(l){
    if(this.mode==='nodes'){if(l.startsWith(' -3')){this.mode=null;return}if(l.startsWith(' -1'))this.nodes.set(parseInt(l.slice(3,13)),[+l.slice(13,25),+l.slice(25,37),+l.slice(37,49)]);return}
    if(this.mode==='block'){
      if(l.startsWith(' -3')){this.mode=null;if(!this.skip)this.results.push(this.block);this.block=null;this.last=null;return}
      if(this.skip)return;
      if(l.startsWith(' -1')){const arr=[];for(let k=13;k+12<=l.length;k+=12)arr.push(+l.slice(k,k+12));this.last=arr;this.block.values.set(parseInt(l.slice(3,13)),arr);return}
      if(l.startsWith(' -2')&&this.last){for(let k=13;k+12<=l.length;k+=12)this.last.push(+l.slice(k,k+12));return}
      return}
    if(/^\s+2C/.test(l)){this.mode='nodes';return}
    if(/^\s+1PSTEP/.test(l)){this.step=parseInt(l.slice(24,36))||this.step+1;return}
    if(l.startsWith(' -4')){const name=l.slice(5,13).trim();this.block={name,step:this.step,ncomp:parseInt(l.slice(13,18)),values:new Map()};
      this.skip=this.first&&this.results.some(r=>r.name===name);this.mode='block';return}}
  done(){return {nodes:this.nodes,results:this.results}}
}
function parseFrd(text,opts){const p=new FrdParser(opts);for(const l of text.split(/\r?\n/))p.line(l);return p.done()}
async function parseFrdFile(file,opts){const rl=require('readline').createInterface({input:require('fs').createReadStream(file),crlfDelay:Infinity});const p=new FrdParser(opts);for await(const l of rl)p.line(l);return p.done()}
const vonMises=([xx,yy,zz,xy,yz,zx])=>Math.sqrt(0.5*((xx-yy)**2+(yy-zz)**2+(zz-xx)**2)+3*(xy*xy+yz*yz+zx*zx));

// Boundary triangles of a tet mesh (each quadratic face split into 4 linear triangles), for colouring in three.js.
function boundaryFaces(mesh){
  const faces=new Map();
  const F10=[[0,1,2,4,5,6],[0,1,3,4,8,7],[1,2,3,5,9,8],[0,2,3,6,9,7]];const F4=[[0,1,2],[0,1,3],[1,2,3],[0,2,3]];
  for(const b of mesh.blocks){if(!/^C3D(4|10)$/.test(b.type||''))continue;const q=b.type==='C3D10';
    for(const e of b.elems){const n=e.slice(1);for(const f of (q?F10:F4)){const fn=f.map(k=>n[k]);const key=fn.slice(0,3).slice().sort((a,b)=>a-b).join(',');
      if(faces.has(key))faces.delete(key);else faces.set(key,fn)}}}
  const tris=[];for(const fn of faces.values()){if(fn.length===6){const [a,b,c,ab,bc,ca]=fn;tris.push([a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca])}else tris.push(fn)}
  return tris;
}

function partResults(mesh,frdIn){
  const frd=typeof frdIn==='string'?parseFrd(frdIn):frdIn;
  const disp=frd.results.find(r=>r.name==='DISP'),str=frd.results.find(r=>r.name==='STRESS');
  if(!disp||!str)throw new Error('CalculiX did not write displacement and stress results.');
  const tris=boundaryFaces(mesh);const used=new Set();tris.forEach(t=>t.forEach(n=>used.add(n)));
  const ids=[...used];const index=new Map(ids.map((id,i)=>[id,i]));
  const pos=new Float32Array(ids.length*3),u=new Float32Array(ids.length*3),vm=new Float32Array(ids.length);
  let vmMax=0,uMax=0,vmAt=null;
  ids.forEach((id,i)=>{const p=mesh.nodes.get(id);pos.set(p,i*3);const d=disp.values.get(id)||[0,0,0];u.set(d.slice(0,3),i*3);
    const s=str.values.get(id);const v=s?vonMises(s):0;vm[i]=v;if(v>vmMax){vmMax=v;vmAt=p}uMax=Math.max(uMax,Math.hypot(d[0],d[1],d[2]))});
  // global max over all nodes (interior too)
  for(const [id,s] of str.values){const v=vonMises(s);if(v>vmMax){vmMax=v;vmAt=mesh.nodes.get(id)||vmAt}}
  for(const [,d] of disp.values)uMax=Math.max(uMax,Math.hypot(d[0],d[1],d[2]));
  const idx=new Uint32Array(tris.length*3);tris.forEach((t,k)=>t.forEach((n,j)=>idx[k*3+j]=index.get(n)));
  return {vmMax,vmAt,uMax,surface:{pos:Array.from(pos),u:Array.from(u),vm:Array.from(vm),idx:Array.from(idx)}};
}

module.exports={frameDeck,parseDat,frameResults,memberStress,parseInp,partDeck,tractionLoads,parseFrd,parseFrdFile,FrdParser,partResults,boundaryFaces,vonMises};
