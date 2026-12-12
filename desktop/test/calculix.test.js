// Runs real CalculiX when CCX (path to ccx) is set, e.g. CCX=/usr/bin/ccx node --test test/
const test=require('node:test'),assert=require('node:assert');
const fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');
const C=require('../lib/calculix');
const CCX=process.env.CCX;const GMSH=process.env.GMSH;
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'fslab-'));

test('frame deck: cantilever pipe matches beam theory',{skip:!CCX},()=>{
  const D=25.4,t=1.65,d=D-2*t,I=Math.PI/64*(D**4-d**4),A=Math.PI/4*(D*D-d*d);
  const model={nodes:[[0,0,0],[500,0,0],[1000,0,0]],members:[{n1:0,n2:1,D,t,E:200,nu:0.29,rho:7850,allow:305},{n1:1,n2:2,D,t,E:200,nu:0.29,rho:7850,allow:305}],
    cases:[{id:'tip',name:'Tip load',fixed:[[0,[1,2,3,4,5,6]]],loads:[[2,0,-100,0]]},{id:'ax',name:'Axial',fixed:[[0,[1,2,3,4,5,6]]],loads:[[2,1000,0,0]]}],nseg:2};
  const deck=C.frameDeck(model);const dir=tmp();fs.writeFileSync(path.join(dir,'frame.inp'),deck.text);
  cp.execFileSync(CCX,['frame'],{cwd:dir,stdio:'ignore'});
  const r=C.frameResults(model,deck,fs.readFileSync(path.join(dir,'frame.dat'),'utf8'));
  const tip=-r.cases[0].disp[2][1], tipTh=100*1000**3/(3*200000*I);
  const sTh=100*1000*(D/2)/I;
  assert.ok(Math.abs(tip-tipTh)/tipTh<0.08,`tip ${tip} vs ${tipTh}`);
  assert.ok(Math.abs(r.cases[0].members[0].vm-sTh)/sTh<0.03,`root stress ${r.cases[0].members[0].vm} vs ${sTh}`);
  assert.ok(Math.abs(r.cases[1].members[1].vm-1000/A)/(1000/A)<0.03,`axial ${r.cases[1].members[1].vm} vs ${1000/A}`);
});

test('part: bracket from STEP via gmsh, CalculiX stress near hand calc',{skip:!(CCX&&GMSH)},()=>{
  const dir=tmp();
  fs.writeFileSync(path.join(dir,'mk.geo'),'SetFactory("OpenCASCADE");\nBox(1) = {0,0,0, 100,40,10};\nCylinder(2) = {80,20,-1, 0,0,12, 8};\nBooleanDifference{ Volume{1}; Delete; }{ Volume{2}; Delete; }\nSave "bracket.step";\n');
  cp.execFileSync(GMSH,['mk.geo','-parse_and_exit'],{cwd:dir,stdio:'ignore'});
  const G=require('../lib/gmsh');
  const vol=G.volumeScript({step:'bracket.step',groups:{FIX:[1],LOAD1:[7]},size:3,order:2,out:'mesh.inp'});
  fs.writeFileSync(path.join(dir,'vol.geo'),vol);cp.execFileSync(GMSH,['vol.geo','-parse_and_exit'],{cwd:dir,stdio:'ignore'});
  const mesh=C.parseInp(fs.readFileSync(path.join(dir,'mesh.inp'),'utf8'));
  // which face is FIX? check it is x=0
  const fixN=mesh.nsets.FIX.map(n=>mesh.nodes.get(n));assert.ok(fixN.every(p=>Math.abs(p[0])<1e-6),'surface 1 is x=0');
  const deck=C.partDeck({mesh,material:{E:200,nu:0.29,rho:7850},fixed:['FIX'],loads:[{group:'LOAD1',F:[0,0,-1000]}],modes:3});
  assert.ok(Math.abs(deck.applied[2]+1000)<1e-6,'applied load sums to F');
  fs.writeFileSync(path.join(dir,'part.inp'),deck.text);cp.execFileSync(CCX,['part'],{cwd:dir,stdio:'ignore'});
  const r=C.partResults(mesh,fs.readFileSync(path.join(dir,'part.frd'),'utf8'));
  const sHand=1000*80*5/(40*10**3/12); // M c / I at the root
  assert.ok(r.vmMax>0.8*sHand&&r.vmMax<2.0*sHand,`vm ${r.vmMax} vs hand ${sHand}`);
  const dHand=1000*80**3/(3*200000*(40*10**3/12)); // tip deflection at the load point (lower bound for max)
  assert.ok(r.uMax>0.9*dHand&&r.uMax<2*dHand,`u ${r.uMax} vs ${dHand}`);
  assert.ok(r.surface.idx.length>0);
  const freq=C.parseDat(fs.readFileSync(path.join(dir,'part.dat'),'utf8')).flatMap(s=>s.freq);
  const fHand=1.875**2/(2*Math.PI*80**2)*Math.sqrt(200000*(40*10**3/12)/(7850e-12*400))*0.6; // plate with hole, rough lower bound
  assert.ok(freq.length>=1&&freq[0]>fHand,`freq ${freq} vs >${fHand}`);
});
