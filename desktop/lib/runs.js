// Solver jobs: CAD face preview, part FEA (gmsh + CalculiX), chassis frame FEA (CalculiX), car aero (FluidX3D or OpenFOAM).
// Heavy working folders live in the app's cache (runs/<id>); small results are copied into the project's results/<id>/.
const fs=require('fs'),path=require('path'),os=require('os');
const {run,solverThreads}=require('./proc');const C=require('./calculix');const G=require('./gmsh');const STL=require('./stl');const OF=require('./openfoam');
const {OPENFOAM_IMAGE}=require('./tools');const F=require('./frame');
const WIN=process.platform==='win32';
const isCad=f=>/\.(step|stp|iges|igs|brep)$/i.test(f);
const newId=kind=>new Date().toISOString().replace(/[-:T]/g,'').slice(0,14)+'-'+kind+'-'+Math.random().toString(36).slice(2,6);

class Runs{
  constructor({tools,cacheDir,emit}){this.tools=tools;this.cache=cacheDir;this.emit=emit;this.jobs=new Map();fs.mkdirSync(cacheDir,{recursive:true})}
  start(kind,params,ctx={}){
    const id=newId(kind);const ac=new AbortController();const dir=path.join(this.cache,id);fs.mkdirSync(dir,{recursive:true});
    const job={id,kind,dir,ac,started:new Date().toISOString()};this.jobs.set(id,job);
    const log=(text)=>this.emit({id,type:'log',text});const progress=(p,label,extra)=>this.emit({id,type:'progress',p,label,...(extra||{})});
    const fn={faces:()=>this.faces(job,params,log),frame:()=>this.frame(job,params,log),part:()=>this.part(job,params,log,progress),chassis:()=>this.chassis(job,params,log,progress),aero:()=>this.aero(job,params,log,progress)}[kind];
    if(!fn)throw new Error('Unknown job '+kind);
    Promise.resolve().then(fn).then(result=>{
      if(ctx.projectDir&&result&&kind!=='faces'&&kind!=='frame')this.saveToProject(ctx.projectDir,job,params,result);
      this.emit({id,type:'done',result})}).catch(e=>{this.emit({id,type:'error',cancelled:!!e.cancelled,message:e.message||String(e)})}).finally(()=>this.jobs.delete(id));
    return id}
  cancel(id){const j=this.jobs.get(id);if(j)j.ac.abort()}
  need(name){const f=this.tools.find(name);if(!f)throw new Error({ccx:'CalculiX is not installed yet. Open Solver setup and press Install.',gmsh:'gmsh is not installed yet. Open Solver setup and press Install.',fluidx3d:'FluidX3D is not in this build.'}[name]||name+' missing');return f}
  async gmsh(job,script,name,log){const g=this.need('gmsh');const f=path.join(job.dir,name);fs.writeFileSync(f,script);
    const seen=new Map();const r=await run(g,[name,'-parse_and_exit'],{cwd:job.dir,signal:job.ac.signal,onLine:l=>{if(!/Error|Warning|Meshing (surface|volume)|nodes/.test(l))return;
      // OpenCASCADE repeats the same warning thousands of times on messy CAD; show each kind once
      const key=l.replace(/\d+/g,'#').slice(0,80);const n=(seen.get(key)||0)+1;seen.set(key,n);if(n===1)log(l.length>300?l.slice(0,300)+'…':l);else if(n===2)log('(more warnings like the one above are hidden)')}});
    if(r.code!==0)throw new Error('gmsh failed:\n'+r.tail.split('\n').slice(-8).join('\n'))}
  copyIn(job,src){const dst=path.join(job.dir,'model'+path.extname(src).toLowerCase());fs.copyFileSync(src,dst);return path.basename(dst)}

  // CAD faces for picking supports/loads (STEP/IGES) -> [{id,tris}] in mm
  async faces(job,{model,size},log){
    if(!isCad(model))throw new Error('Part FEA needs a STEP or IGES file so faces can be picked.');
    const mb=fs.statSync(model).size/1e6;
    if(mb>8)throw new Error(`This file is ${mb.toFixed(0)} MB, which looks like a whole car or assembly. Part FEA checks one part, for example fs-test-car/fea_parts/front_upright.step. Export just the part you want to check. For the tube frame, use Chassis FEA.`);
    const m=this.copyIn(job,model);await this.gmsh(job,G.facesScript({step:m,size:size||4,out:'faces.stl'}),'faces.geo',log);
    const faces=G.parseFaceStl(fs.readFileSync(path.join(job.dir,'faces.stl'),'utf8'));if(!faces.length)throw new Error('No faces found. Is it a solid?');
    // overall size -> a mesh size that gives a few tens of thousands of elements, and a warning for assemblies
    let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const f of faces)for(let i=0;i<f.tris.length;i+=3)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],f.tris[i+k]);hi[k]=Math.max(hi[k],f.tris[i+k])}
    const diag=Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]);const suggest=Math.max(1,Math.min(20,Math.round(diag/45)));
    const warning=faces.length>250||diag>1200?`This has ${faces.length} faces and is ${Math.round(diag)} mm across, which looks like an assembly. Part FEA is for one part; meshing all of this may take very long or run out of memory.`:'';
    return {faces,diag,suggest,warning}}

  // CAD frame -> beam model for the Chassis tab. params: {model, fwd, up, frontAxle, ground, vols?}. Samples are cached per file.
  async frame(job,p,log){
    if(!isCad(p.model))throw new Error('Frame import needs a STEP or IGES file.');
    const g=this.need('gmsh');this.tools.refreshLauncher();const st=fs.statSync(p.model);const key=p.model+'|'+st.size+'|'+st.mtimeMs;
    this.frameCache=this.frameCache||new Map();let text=this.frameCache.get(key);
    if(!text){log('Reading the CAD file with gmsh…');const m=this.copyIn(job,p.model);const out=[];const r=await run(this.tools.find('gmsh'),['--frame-samples',m],{cwd:job.dir,signal:job.ac.signal,onLine:(l,k)=>{if(k==='out')out.push(l)}});
      r.out=out.join('\n');if(r.code!==0||!/^VERSION 1/m.test(r.out))throw new Error('gmsh could not read the frame:\n'+(r.tail||'').split('\n').slice(-6).join('\n'));
      text=r.out;this.frameCache.clear();this.frameCache.set(key,text)}
    const res=F.importFrame(text,{fwd:p.fwd,up:p.up,frontAxle:+p.frontAxle||0,ground:+p.ground||0,vols:p.vols||undefined});
    log(`Found ${res.nodes.length} nodes and ${res.members.length} tubes`);return res}

  // params: {model, size, groups:{FIX1:[ids],LOAD1:[ids]}, fixed:['FIX1'], loads:[{group:'LOAD1',F:[fx,fy,fz]}], material:{name,E,nu,rho,Sy}, modes}
  async part(job,p,log,progress){
    const ccx=this.need('ccx');const m=this.copyIn(job,p.model);
    progress(0.05,'Meshing with gmsh');await this.gmsh(job,G.volumeScript({step:m,groups:p.groups,size:p.size||4,order:2,out:'mesh.inp'}),'mesh.geo',log);
    progress(0.2,'Checking the mesh');const prep=await this.worker(job,'deck',p);const nTet=prep.nTet;log(`Mesh: ${prep.nodes} nodes, ${nTet} tetrahedra`);
    progress(0.3,'Solving with CalculiX (this can take a few minutes; Cancel stops it)');
    const r=await run(ccx,['part'],{cwd:job.dir,signal:job.ac.signal,env:{OMP_NUM_THREADS:solverThreads()},onLine:l=>{if(/error|warning|Factoring|frequency/i.test(l))log(l)}});
    if(r.code!==0||!fs.existsSync(path.join(job.dir,'part.frd')))throw new Error('CalculiX failed:\n'+r.tail.split('\n').slice(-10).join('\n'));
    progress(0.9,'Reading results');
    const res=await this.worker(job,'results',p);
    const freq=C.parseDat(fs.readFileSync(path.join(job.dir,'part.dat'),'utf8')).flatMap(s=>s.freq).slice(0,p.modes||0);
    const allow=p.material.Sy;
    return {kind:'part',vmMax:res.vmMax,vmAt:res.vmAt,uMax:res.uMax,sf:allow?allow/Math.max(res.vmMax,1e-9):null,allow,freq,nodes:prep.nodes,elements:nTet,applied:prep.applied,surface:res.surface}}
  // run a part-worker task off the main thread; Cancel terminates it
  worker(job,task,p){return new Promise((resolve,reject)=>{const {Worker}=require('worker_threads');const w=new Worker(path.join(__dirname,'part-worker.js').replace(/app\.asar([\\/])/,'app.asar.unpacked$1'),{workerData:{task,dir:job.dir,p}});
    const stop=()=>{w.terminate();const e=new Error('Cancelled');e.cancelled=true;reject(e)};if(job.ac.signal.aborted)return stop();job.ac.signal.addEventListener('abort',stop,{once:true});
    w.once('message',m=>{job.ac.signal.removeEventListener('abort',stop);w.terminate();m.ok?resolve(m.value):reject(new Error(m.error))});
    w.once('error',e=>{job.ac.signal.removeEventListener('abort',stop);reject(e)})})}

  // params: frame model from the website's chassis section (see calculix.frameDeck)
  async chassis(job,model,log,progress){
    const ccx=this.need('ccx');const deck=C.frameDeck({...model,nseg:model.nseg||2});fs.writeFileSync(path.join(job.dir,'frame.inp'),deck.text);
    log(`${model.nodes.length} nodes, ${model.members.length} tubes, ${model.cases.length} load cases`);progress(0.2,'Solving with CalculiX');
    const r=await run(ccx,['frame'],{cwd:job.dir,signal:job.ac.signal,onLine:l=>{if(/error|warning/i.test(l))log(l)}});
    if(r.code!==0||!fs.existsSync(path.join(job.dir,'frame.dat')))throw new Error('CalculiX failed:\n'+r.tail.split('\n').slice(-10).join('\n'));
    const out=C.frameResults(model,deck,fs.readFileSync(path.join(job.dir,'frame.dat'),'utf8'));
    // torsional stiffness from the torsion case: loads +z on the left front pickups, -z on the right
    const tc=model.cases.findIndex(c=>c.torsion);
    if(tc>=0&&out.cases[tc].ok){const c=model.cases[tc];const L=c.loads.filter(l=>l[3]>0),R=c.loads.filter(l=>l[3]<0);
      const avg=(arr,f)=>arr.reduce((s,l)=>s+f(l),0)/arr.length;const yL=avg(L,l=>model.nodes[l[0]][1]),yR=avg(R,l=>model.nodes[l[0]][1]);
      const zL=avg(L,l=>out.cases[tc].disp[l[0]][2]),zR=avg(R,l=>out.cases[tc].disp[l[0]][2]);const T=L.reduce((s,l)=>s+l[3],0)*(yL-yR);
      const th=Math.atan((zL-zR)/(yL-yR))*180/Math.PI;out.kt=(T/1000)/th}
    return {kind:'chassis',...out}}

  // Car aero. params: {solver:'fluidx3d'|'openfoam', body, frontWheels?, rearWheels?, units, fwd, up, halfModel, symmetry,
  //   speed, rho, nu, vramMB, flowthroughs, quality, cores, iters?, noseToFrontAxle (m), wheelbase (m), backend:'docker'|'wsl'}
  async aero(job,p,log,progress){
    progress(0.02,'Preparing geometry');
    const load=async(file,tag)=>{if(!file)return null;if(isCad(file)){const m=path.basename(this.copyIn(job,file));const out=tag+'.stl';
        fs.renameSync(path.join(job.dir,m),path.join(job.dir,tag+path.extname(m)));await this.gmsh(job,G.aeroSurfaceScript({step:tag+path.extname(m),size:10,out}),tag+'.geo',log);
        return {file:path.join(job.dir,out),units:'mm'}}
      return {file,units:p.units||'mm'}};
    const srcs={body:await load(p.body,'body_src'),front:await load(p.frontWheels,'fw_src'),rear:await load(p.rearWheels,'rw_src')};
    if(!srcs.body)throw new Error('Pick the car body model first.');
    // reading, rotating and measuring big STLs (the test car body is 87 MB) happens in a worker so the window never locks
    const {full,fb,area}=await this.worker(job,'aero',{srcs,units:p.units||'mm',fwd:p.fwd||'-x',up:p.up||'+z',halfModel:!!p.halfModel});
    const carLen=fb.max[0]-fb.min[0];
    log(`Car: length ${carLen.toFixed(3)} m, width ${(fb.max[1]-fb.min[1]).toFixed(3)} m, height ${(fb.max[2]).toFixed(3)} m, frontal area ${area?area.toFixed(3)+' m²':'n/a'}`);
    if(carLen>8||carLen<0.5)throw new Error(`Car length is ${carLen.toFixed(3)} m (expected 0.5–8.0 m). Check the STL units setting.`);
    const spd=+p.speed, airRho=+p.rho;
    if(!(spd>0&&Number.isFinite(spd)))throw new Error('Air speed must be greater than 0.');
    if(!(airRho>0&&Number.isFinite(airRho)))throw new Error('Air density must be greater than 0.');
    const job0={speed:spd,rho:airRho,nu:+p.nu||1.6e-5,wheelbase:+p.wheelbase||1.55,refArea:area,frontAxleX:fb.min[0]+(+p.noseToFrontAxle||0.6)};
    if(p.solver==='fluidx3d')return this.fluidx3d(job,p,full,fb,job0,log,progress);
    if(p.solver==='openfoam')return this.openfoam(job,p,full,fb,job0,log,progress);
    throw new Error('Unknown solver')}

  async fluidx3d(job,p,full,fb,j,log,progress){
    const exe=this.need('fluidx3d');const files={body:'body.stl',front:'front_wheels.stl',rear:'rear_wheels.stl'};
    for(const k in full)fs.writeFileSync(path.join(job.dir,files[k]),STL.write(full[k]));
    const L=fb.max[0]-fb.min[0];const ft=+p.flowthroughs||4;
    const ini=[`body_stl=${files.body}`,full.front?`front_wheels_stl=${files.front}`:'',full.rear?`rear_wheels_stl=${files.rear}`:'',`speed=${j.speed}`,`rho=${j.rho}`,`nu=${j.nu}`,
      `car_xmin=${fb.min[0]}`,`car_xmax=${fb.max[0]}`,`car_width=${fb.max[1]-fb.min[1]}`,`car_height=${fb.max[2]}`,`vram_mb=${Math.round(+p.vramMB||5000)}`,
      `flowthroughs=${ft}`,`frames=${p.frames??6}`,`front_axle_x=${j.frontAxleX}`,`wheelbase=${j.wheelbase}`].filter(Boolean).join('\n')+'\n';
    fs.writeFileSync(path.join(job.dir,'job.ini'),ini);const T=ft*L/j.speed;const csv=path.join(job.dir,'forces.csv');
    progress(0.05,'Running FluidX3D on the GPU');
    const timer=setInterval(()=>{try{const rows=fs.readFileSync(csv,'utf8').trim().split('\n').slice(1).map(l=>l.split(',').map(Number));if(!rows.length)return;
      const last=rows[rows.length-1];progress(0.05+0.9*Math.min(1,last[0]/T),'Running FluidX3D on the GPU',{live:{t:last[0],drag:last[1],lift:last[3]}})}catch(e){}},2000);
    let r;try{r=await run(exe,[],{cwd:job.dir,env:{FSLAB_JOB:path.join(job.dir,'job.ini')},signal:job.ac.signal,onLine:l=>{if(/FSLAB|Error|Warning|Device|VRAM/i.test(l))log(l.replace(/\x1b\[[0-9;]*m/g,'').replace(/^\|\s*|\s*\|$/g,''))}})}finally{clearInterval(timer)}
    if(!fs.existsSync(path.join(job.dir,'done.txt')))throw new Error('FluidX3D stopped before the end.\n'+(r?r.tail.replace(/\x1b\[[0-9;]*m/g,'').split('\n').slice(-6).join('\n'):''));
    const all=fs.readFileSync(csv,'utf8').trim().split('\n').slice(1).map(l=>l.split(',').map(Number)).filter(r=>r.length>=5);
    const bad=all.find(r=>!r.every(Number.isFinite));
    if(bad)throw new Error(`The simulation went unstable at t = ${Number.isFinite(bad[0])?bad[0].toFixed(3):'n/a'} s (forces became NaN), so there are no results. `+
      (full.front||full.rear?'Check the wheel files are the tyres and rims only.':'The tyres in the body touch the moving ground without spinning. Load the body without tyres and pick separate front and rear wheel files so they rotate.'));
    const rows=all;
    if(!rows.length)throw new Error('FluidX3D wrote no valid force samples to forces.csv.');
    let tail=rows.filter(r=>r[0]>=0.6*T);
    if(!tail.length)tail=rows.slice(Math.floor(rows.length*0.7));
    const avg=i=>tail.reduce((s,r)=>s+r[i],0)/tail.length;
    const dv=tail.map(r=>r[1]);const drag=avg(1);
    const res=OF.summarise({drag,lift:avg(3),side:avg(2),my:avg(4),hist:rows.filter((r,i)=>i%Math.max(1,Math.floor(rows.length/300))===0).map(r=>[r[0],r[1],r[3]]),spread:dv.length?(Math.max(...dv)-Math.min(...dv))/Math.max(1e-9,Math.abs(drag)):null},j);
    const frames={};const fd=path.join(job.dir,'frames');if(fs.existsSync(fd))for(const v of fs.readdirSync(fd)){const imgs=fs.readdirSync(path.join(fd,v)).filter(f=>f.endsWith('.png')).sort();if(imgs.length)frames[v]=path.join(fd,v,imgs[imgs.length-1])}
    return {kind:'aero',solver:'FluidX3D',...res,refArea:j.refArea,speed:j.speed,frames}}

  async openfoam(job,p,full,fb,j,log,progress){
    const bounds=p.symmetry?{min:[fb.min[0],0,fb.min[2]],max:fb.max}:fb;
    // Typed-array concatenation avoids V8 stack overflow / OOM on large STLs
    const parts=[full.body,full.front,full.rear].filter(Boolean);
    const totalLen=parts.reduce((s,a)=>s+a.length,0);
    const body=new Float32Array(totalLen); let off=0;
    for(const a of parts){body.set(a,off);off+=a.length}
    const cores=Math.max(1,Math.min(+p.cores||os.cpus().length-1,os.cpus().length));
    const cdir=path.join(job.dir,'case');fs.mkdirSync(cdir,{recursive:true});
    const cfg={bounds,speed:j.speed,rho:j.rho,nu:j.nu,half:!!p.symmetry,quality:p.quality||'coarse',cores,frontAxleX:j.frontAxleX,wheelbase:j.wheelbase,refArea:j.refArea,iters:p.iters};
    const {preset}=OF.writeCase(cdir,cfg,STL.write(body));const iters=p.iters||preset.iters;
    const steps={'Extracting feature edges':0.03,'Background mesh':0.05,'Splitting':0.07,'Meshing the car (snappyHexMesh)':0.1,'Checking the mesh':0.3,'Starting flow (potentialFoam)':0.32,'Solving (simpleFoam)':0.35};
    let label='Starting OpenFOAM';
    const onLine=l=>{let m;if((m=/^FSLAB-STEP (.*)/.exec(l))){label=m[1];const k=Object.keys(steps).find(s=>m[1].startsWith(s));progress(k?steps[k]:null,label);log(m[1])}
      else if((m=/^Time = (\d+)/.exec(l))){const it=+m[1];if(it%10===0)progress(0.35+0.63*Math.min(1,it/iters),`Solving (simpleFoam), iteration ${it} of ${iters}`)}
      else if(/FSLAB-(ERROR|MESH)|FOAM FATAL|error/i.test(l))log(l.replace(/^FSLAB-\w+ /,''))};
    let r;
    if(p.backend==='wsl'){
      if(!WIN)throw new Error('WSL is only on Windows');
      const wp=s=>{const m=/^([A-Za-z]):\\(.*)$/.exec(s);if(!m)throw new Error('Run folder must be on a drive letter path');return `/mnt/${m[1].toLowerCase()}/${m[2].replace(/\\/g,'/')}`};
      const src=wp(cdir).replace(/'/g,"'\\''");const name=path.basename(job.dir);
      const script=`set -e; D="$HOME/fslab-runs/${name}"; rm -rf "$D"; mkdir -p "$D"; cp -r '${src}/.' "$D/"; cd "$D"; set +e; bash ./Allrun; rc=$?; mkdir -p '${src}/postProcessing'; cp -r postProcessing/. '${src}/postProcessing/' 2>/dev/null; cp log.* '${src}/' 2>/dev/null; exit $rc`;
      r=await run('wsl.exe',['-e','bash','-lc',script],{onLine,signal:job.ac.signal});
    } else {
      const docker=require('./proc').which('docker');if(!docker)throw new Error('Docker is not installed. Install Docker Desktop or use WSL.');
      const cname='fslab-'+path.basename(job.dir);
      const stopContainer=()=>{try{require('child_process').spawn(docker,['stop',cname],{windowsHide:true})}catch(_){}};
      job.ac.signal.addEventListener('abort',stopContainer,{once:true});
      try{r=await run(docker,['run','--rm','--name',cname,'-v',`${cdir}:/case`,OPENFOAM_IMAGE,'bash','-lc','cd /case && ./Allrun'],{onLine,signal:job.ac.signal})}
      finally{job.ac.signal.removeEventListener('abort',stopContainer)}
    }
    if(r.code!==0){const tail=(()=>{try{return fs.readFileSync(path.join(cdir,'log.simpleFoam'),'utf8').split('\n').slice(-12).join('\n')}catch(e){return r.tail.split('\n').slice(-12).join('\n')}})();throw new Error('OpenFOAM failed:\n'+tail)}
    const res=OF.results(cdir,cfg);let cells=null;try{cells=+(/cells:\s+(\d+)/.exec(fs.readFileSync(path.join(cdir,'log.checkMesh'),'utf8'))||[])[1]||null}catch(e){}
    return {kind:'aero',solver:'OpenFOAM',...res,refArea:j.refArea,speed:j.speed,cells,half:!!p.symmetry,caseDir:cdir}}

  // copy the small outputs into the project and record the run in project.json
  saveToProject(dir,job,params,result){
    const P=require('./project');const rel=`results/${job.id}`;const out=path.join(dir,rel);fs.mkdirSync(out,{recursive:true});
    const r={...result};
    if(r.frames){const fr={};for(const [v,f] of Object.entries(r.frames)){const n=`${v}.png`;fs.copyFileSync(f,path.join(out,n));fr[v]=`${rel}/${n}`}r.frames=fr}
    if(job.kind==='aero'){for(const f of ['forces.csv','job.ini'])if(fs.existsSync(path.join(job.dir,f)))fs.copyFileSync(path.join(job.dir,f),path.join(out,f));delete r.caseDir}
    if(r.surface){const s=JSON.stringify(r.surface);if(s.length<25e6){fs.writeFileSync(path.join(out,'surface.json'),s);r.surface=`${rel}/surface.json`}else delete r.surface}
    if(r.cases){fs.writeFileSync(path.join(out,'frame-results.json'),JSON.stringify(r.cases));r.cases=r.cases.map(c=>({id:c.id,name:c.name,ok:c.ok,umax:c.umax,maxU:c.members?Math.max(...c.members.map(m=>m.u||0)):null}));r.detail=`${rel}/frame-results.json`}
    const p2={...params};for(const k of ['body','frontWheels','rearWheels','model'])if(p2[k]){try{const rp=path.relative(dir,p2[k]).replace(/\\/g,'/');p2[k]=rp.startsWith('..')?path.basename(p2[k]):rp}catch(e){}}
    if(job.kind==='chassis')p2.nodes=params.nodes?params.nodes.length:0,delete p2.members,delete p2.cases;
    const entry={id:job.id,kind:job.kind,started:job.started,finished:new Date().toISOString(),by:os.userInfo().username,params:p2,result:r};
    fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(entry,null,1));
    const proj=P.read(dir);proj.runs.push(entry);P.write(dir,proj);
    result.saved=rel;
  }
}
module.exports={Runs,isCad};
