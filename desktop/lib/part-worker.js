// Heavy steps in a worker thread (aero: see aeroprep.js; Part FEA below) so the app stays responsive with big meshes:
//  deck:    read gmsh's mesh.inp, check its size, write the CalculiX deck part.inp
//  results: read mesh.inp and stream part.frd, return the surface and the maxima
const {parentPort,workerData}=require('worker_threads');const fs=require('fs'),path=require('path');const C=require('./calculix');
const MAX_TETS=400000; // about 2 M degrees of freedom: minutes and a few GB with CalculiX's default solver
(async()=>{const {task,dir,p}=workerData;
  if(task==='aero'){try{const r=require('./aeroprep').prep(p);parentPort.postMessage({ok:true,value:r},Object.values(r.full).map(a=>a.buffer))}catch(e){parentPort.postMessage({ok:false,error:e.message||String(e)})}return}
  try{const mesh=C.parseInp(fs.readFileSync(path.join(dir,'mesh.inp'),'utf8'));
    const nTet=mesh.blocks.filter(b=>/^C3D/.test(b.type||'')).reduce((s,b)=>s+b.elems.length,0);
    if(task==='deck'){
      if(nTet>MAX_TETS){const size=(p.size||4)*Math.cbrt(nTet/(MAX_TETS*0.6));
        throw new Error(`The mesh has ${nTet.toLocaleString('en')} elements, which is too many to solve on a laptop (limit ${MAX_TETS.toLocaleString('en')}). Use a mesh size of about ${Math.ceil(size)} mm, or check one part instead of an assembly.`)}
      const deck=C.partDeck({mesh,material:p.material,fixed:p.fixed,loads:p.loads,modes:p.modes||0});fs.writeFileSync(path.join(dir,'part.inp'),deck.text);
      parentPort.postMessage({ok:true,value:{nodes:mesh.nodes.size,nTet,applied:deck.applied}})}
    else{const frd=await C.parseFrdFile(path.join(dir,'part.frd'),{first:true});const res=C.partResults(mesh,frd);
      parentPort.postMessage({ok:true,value:{...res,nodes:mesh.nodes.size,nTet}})}}
  catch(e){parentPort.postMessage({ok:false,error:e.message||String(e)})}})();
