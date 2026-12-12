// End-to-end solver jobs. Needs FSLAB_TOOLS_USERDATA and FSLAB_TOOLS_RESOURCES pointing at installed tools (see README).
const test=require('node:test'),assert=require('node:assert');
const fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');
const {Tools}=require('../lib/tools');const {Runs}=require('../lib/runs');const P=require('../lib/project');
const UD=process.env.FSLAB_TOOLS_USERDATA,RES=process.env.FSLAB_TOOLS_RESOURCES;
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'fslab-run-'));
function job(runs,kind,params,ctx){return new Promise((res,rej)=>{const logs=[];runs.emit=e=>{if(e.type==='log')logs.push(e.text);if(e.type==='done')res({result:e.result,logs});if(e.type==='error')rej(new Error(e.message+'\n'+logs.join('\n')))};runs.start(kind,params,ctx)})}
function boxStl(file,[x0,x1,y0,y1,z0,z1]){const v=[];for(const x of [x0,x1])for(const y of [y0,y1])for(const z of [z0,z1])v.push([x,y,z]);
  const f=[[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],[0,2,6],[0,6,4],[1,5,7],[1,7,3]];
  const STL=require('../lib/stl');fs.writeFileSync(file,STL.write(Float32Array.from(f.flatMap(t=>t.flatMap(i=>v[i])))))}
const ctx=()=>{const t=new Tools({userData:UD,resources:RES});const r=new Runs({tools:t,cacheDir:tmp(),emit:()=>{}});return r};

test('part job: STEP bracket through gmsh and CalculiX, saved into the project',{skip:!UD},async()=>{
  const runs=ctx();const dir=tmp();P.create(dir,'t');
  fs.writeFileSync(path.join(dir,'mk.geo'),'SetFactory("OpenCASCADE");\nBox(1) = {0,0,0, 100,40,10};\nCylinder(2) = {80,20,-1, 0,0,12, 8};\nBooleanDifference{ Volume{1}; Delete; }{ Volume{2}; Delete; }\nSave "bracket.step";\n');
  cp.execFileSync(runs.tools.find('gmsh'),['mk.geo','-parse_and_exit'],{cwd:dir,stdio:'ignore'});
  const model=path.join(dir,'models',path.basename(P.importFile(dir,path.join(dir,'bracket.step'))));
  const f=await job(runs,'faces',{model,size:4});assert.strictEqual(f.result.faces.length,7);
  const {result}=await job(runs,'part',{model,size:3,groups:{FIX1:[1],LOAD1:[7]},fixed:['FIX1'],loads:[{group:'LOAD1',F:[0,0,-1000]}],material:{name:'steel',E:200,nu:0.29,rho:7850,Sy:305},modes:2},{projectDir:dir});
  assert.ok(result.vmMax>100&&result.vmMax<250,'stress '+result.vmMax);assert.strictEqual(result.freq.length,2);
  const proj=P.read(dir);assert.strictEqual(proj.runs.length,1);assert.ok(fs.existsSync(path.join(dir,proj.runs[0].result.surface)));
});

test('aero job: FluidX3D on a box car (CPU OpenCL is slow, so tiny grid)',{skip:!UD||!process.env.FSLAB_TEST_FLUIDX3D},async()=>{
  const runs=ctx();const dir=tmp();P.create(dir,'t');const stl=path.join(dir,'body.stl');boxStl(stl,[-2800,0,-600,600,50,950]);// nose at -x in mm
  const {result}=await job(runs,'aero',{solver:'fluidx3d',body:stl,units:'mm',fwd:'-x',up:'+z',speed:16.7,vramMB:40,flowthroughs:0.5,frames:1,noseToFrontAxle:0.6,wheelbase:1.55},{projectDir:dir});
  assert.ok(result.drag>0,'drag '+result.drag);assert.ok(Object.keys(result.frames).length===3);
  assert.ok(Math.abs(result.refArea-1.2*0.9)<0.02,'area '+result.refArea);
});

test('aero job: OpenFOAM in Docker, half car with symmetry plane',{skip:!UD||!process.env.FSLAB_TEST_OPENFOAM},async()=>{
  const runs=ctx();const dir=tmp();P.create(dir,'t');const stl=path.join(dir,'body.stl');boxStl(stl,[0,2800,-600,600,50,950]);
  const {result,logs}=await job(runs,'aero',{solver:'openfoam',backend:'docker',body:stl,units:'mm',fwd:'-x',up:'+z',speed:16.7,symmetry:true,quality:'coarse',cores:4,iters:60,noseToFrontAxle:0.6,wheelbase:1.55},{projectDir:dir});
  assert.ok(result.Cd>0.6&&result.Cd<1.6,'Cd '+result.Cd);assert.ok(result.cells>1e5);assert.ok(logs.some(l=>/Meshing/.test(l)));
});
