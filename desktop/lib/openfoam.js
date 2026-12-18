// OpenFOAM (OpenCFD/ESI v2406+) external-aero case for the car: snappyHexMesh + simpleFoam k-omega SST, moving ground,
// optional half-car symmetry plane at y = 0. Geometry is the canonical STL (metres, flow +x, z up, ground z = 0, car centred on y = 0).
const fs=require('fs'),path=require('path');
const HDR=(cls,obj,loc)=>`FoamFile\n{\n    version 2.0;\n    format ascii;\n    class ${cls};\n${loc?`    location "${loc}";\n`:''}    object ${obj};\n}\n`;
const n=v=>Number(v).toPrecision(7).replace(/\.?0+$/,'').replace(/\.?0+e/,'e');

const PRESETS={
  coarse:{base:0.20,surf:[4,5],near:3,wake:2,layers:0,iters:600},
  medium:{base:0.16,surf:[5,6],near:4,wake:3,layers:2,iters:1200},
  fine:{base:0.12,surf:[5,7],near:4,wake:3,layers:3,iters:2000},
};

// job: {bounds:{min:[x,y,z],max:[x,y,z]}, speed, rho, nu, half:bool, quality:'coarse'|'medium'|'fine', cores, frontAxleX, wheelbase,
//       refArea (m^2, full car), iters?}
function caseFiles(job){
  const P={...PRESETS[job.quality||'coarse']};if(job.iters)P.iters=job.iters;
  const b=job.bounds,L=b.max[0]-b.min[0],W=Math.max(b.max[1],-b.min[1]),H=b.max[2];
  const dom={x0:b.min[0]-1.5*L,x1:b.max[0]+3.5*L,y0:job.half?0:-(W+1.5*L),y1:W+1.5*L,z0:0,z1:H+1.5*L};
  const cells=k=>Math.max(4,Math.round((dom[k+'1']-dom[k+'0'])/P.base));
  const U=+job.speed,nu=+job.nu||1.6e-5,rho=+job.rho||1.15,cores=Math.max(1,job.cores|0);
  // turbulence inlet: 1 % intensity, length scale 0.02 m
  const k=1.5*(0.01*U)**2,omega=Math.sqrt(k)/(0.09**0.25*0.02);
  const f={};
  f['system/controlDict']=HDR('dictionary','controlDict','system')+`application simpleFoam;\nstartFrom latestTime;\nstartTime 0;\nstopAt endTime;\nendTime ${P.iters};\ndeltaT 1;\nwriteControl timeStep;\nwriteInterval ${P.iters};\npurgeWrite 1;\nwriteFormat binary;\nwritePrecision 7;\nwriteCompression off;\ntimeFormat general;\nrunTimeModifiable true;\n
functions
{
    forces1
    {
        type forces;
        libs (forces);
        writeControl timeStep;
        writeInterval 1;
        patches (car);
        rho rhoInf;
        rhoInf ${n(rho)};
        CofR (${n(job.frontAxleX??b.min[0]+0.6)} 0 0);
        log false;
    }
    yPlus1
    {
        type yPlus;
        libs (fieldFunctionObjects);
        writeControl writeTime;
    }
}
`;
  f['system/fvSchemes']=HDR('dictionary','fvSchemes','system')+`ddtSchemes { default steadyState; }
gradSchemes { default Gauss linear; grad(U) cellLimited Gauss linear 1; grad(k) cellLimited Gauss linear 1; grad(omega) cellLimited Gauss linear 1; }
divSchemes
{
    default none;
    div(phi,U) bounded Gauss linearUpwindV grad(U);
    div(phi,k) bounded Gauss upwind;
    div(phi,omega) bounded Gauss upwind;
    div((nuEff*dev2(T(grad(U))))) Gauss linear;
}
laplacianSchemes { default Gauss linear limited corrected 0.33; }
interpolationSchemes { default linear; }
snGradSchemes { default limited corrected 0.33; }
wallDist { method meshWave; }
`;
  f['system/fvSolution']=HDR('dictionary','fvSolution','system')+`solvers
{
    p { solver GAMG; smoother GaussSeidel; tolerance 1e-7; relTol 0.01; }
    Phi { $p; }
    "(U|k|omega)" { solver smoothSolver; smoother GaussSeidel; tolerance 1e-8; relTol 0.1; nSweeps 1; }
}
SIMPLE { nNonOrthogonalCorrectors 0; consistent yes; residualControl { p 1e-4; U 1e-5; "(k|omega)" 1e-5; } }
potentialFlow { nNonOrthogonalCorrectors 5; }
relaxationFactors { equations { U 0.7; "(k|omega)" 0.5; } fields { p 0.3; } }
`;
  f['system/blockMeshDict']=HDR('dictionary','blockMeshDict','system')+`scale 1;
vertices
(
    (${n(dom.x0)} ${n(dom.y0)} ${n(dom.z0)}) (${n(dom.x1)} ${n(dom.y0)} ${n(dom.z0)}) (${n(dom.x1)} ${n(dom.y1)} ${n(dom.z0)}) (${n(dom.x0)} ${n(dom.y1)} ${n(dom.z0)})
    (${n(dom.x0)} ${n(dom.y0)} ${n(dom.z1)}) (${n(dom.x1)} ${n(dom.y0)} ${n(dom.z1)}) (${n(dom.x1)} ${n(dom.y1)} ${n(dom.z1)}) (${n(dom.x0)} ${n(dom.y1)} ${n(dom.z1)})
);
blocks ( hex (0 1 2 3 4 5 6 7) (${cells('x')} ${cells('y')} ${cells('z')}) simpleGrading (1 1 1) );
boundary
(
    inlet { type patch; faces ((0 4 7 3)); }
    outlet { type patch; faces ((1 2 6 5)); }
    ground { type wall; faces ((0 3 2 1)); }
    top { type patch; faces ((4 5 6 7)); }
    side { type patch; faces ((3 7 6 2)); }
    ${job.half?'symmetry { type symmetryPlane; faces ((0 1 5 4)); }':'side2 { type patch; faces ((0 1 5 4)); }'}
);
`;
  f['system/surfaceFeatureExtractDict']=HDR('dictionary','surfaceFeatureExtractDict','system')+`car.stl { extractionMethod extractFromSurface; includedAngle 150; subsetFeatures { nonManifoldEdges no; openEdges yes; } writeObj no; }\n`;
  const near={min:[b.min[0]-0.3*L,job.half?-0.01:b.min[1]-0.25,0],max:[b.max[0]+0.6*L,b.max[1]+0.25,H+0.25]};
  const wake={min:[b.min[0]-0.6*L,job.half?-0.01:b.min[1]-0.6,0],max:[b.max[0]+2.0*L,b.max[1]+0.6,H+0.6]};
  const v=a=>`(${a.map(n).join(' ')})`;
  const inside=[b.min[0]-1.0*L+0.0123,(job.half?0:-1)*0+ (b.max[1]+0.9*L),H+0.9*L+0.0137];
  f['system/snappyHexMeshDict']=HDR('dictionary','snappyHexMeshDict','system')+`castellatedMesh true;
snap true;
addLayers ${P.layers>0?'true':'false'};
geometry
{
    car.stl { type triSurfaceMesh; name car; }
    nearBox { type searchableBox; min ${v(near.min)}; max ${v(near.max)}; }
    wakeBox { type searchableBox; min ${v(wake.min)}; max ${v(wake.max)}; }
}
castellatedMeshControls
{
    maxLocalCells 4000000;
    maxGlobalCells 30000000;
    minRefinementCells 10;
    maxLoadUnbalance 0.10;
    nCellsBetweenLevels 3;
    features ( { file "car.eMesh"; level ${P.surf[1]}; } );
    refinementSurfaces { car { level (${P.surf[0]} ${P.surf[1]}); patchInfo { type wall; } } }
    resolveFeatureAngle 30;
    refinementRegions
    {
        nearBox { mode inside; levels ((1E15 ${P.near})); }
        wakeBox { mode inside; levels ((1E15 ${P.wake})); }
    }
    locationInMesh ${v(inside)};
    allowFreeStandingZoneFaces true;
}
snapControls { nSmoothPatch 3; tolerance 2.0; nSolveIter 50; nRelaxIter 5; nFeatureSnapIter 10; implicitFeatureSnap false; explicitFeatureSnap true; multiRegionFeatureSnap false; }
addLayersControls
{
    relativeSizes true;
    layers { car { nSurfaceLayers ${P.layers}; } }
    expansionRatio 1.2;
    finalLayerThickness 0.5;
    minThickness 0.1;
    nGrow 0;
    featureAngle 120;
    slipFeatureAngle 30;
    nRelaxIter 3;
    nSmoothSurfaceNormals 1;
    nSmoothNormals 3;
    nSmoothThickness 10;
    maxFaceThicknessRatio 0.5;
    maxThicknessToMedialRatio 0.3;
    minMedialAxisAngle 90;
    nBufferCellsNoExtrude 0;
    nLayerIter 50;
}
meshQualityControls { maxNonOrtho 65; maxBoundarySkewness 20; maxInternalSkewness 4; maxConcave 80; minVol 1e-13; minTetQuality 1e-15; minArea -1; minTwist 0.02; minDeterminant 0.001; minFaceWeight 0.05; minVolRatio 0.01; minTriangleTwist -1; nSmoothScale 4; errorReduction 0.75; relaxed { maxNonOrtho 75; } }
mergeTolerance 1e-6;
`;
  f['system/decomposeParDict']=HDR('dictionary','decomposeParDict','system')+`numberOfSubdomains ${cores};\nmethod scotch;\n`;
  f['system/meshQualityDict']=HDR('dictionary','meshQualityDict','system')+`maxNonOrtho 65;\nmaxBoundarySkewness 20;\nmaxInternalSkewness 4;\nmaxConcave 80;\nminVol 1e-13;\nminTetQuality 1e-15;\nminArea -1;\nminTwist 0.02;\nminDeterminant 0.001;\nminFaceWeight 0.05;\nminVolRatio 0.01;\nminTriangleTwist -1;\nnSmoothScale 4;\nerrorReduction 0.75;\nrelaxed { maxNonOrtho 75;\n}\n`;
  f['constant/transportProperties']=HDR('dictionary','transportProperties','constant')+`transportModel Newtonian;\nnu ${n(nu)};\n`;
  f['constant/turbulenceProperties']=HDR('dictionary','turbulenceProperties','constant')+`simulationType RAS;\nRAS { RASModel kOmegaSST; turbulence on; printCoeffs on; }\n`;
  const sym=job.half?'symmetry { type symmetryPlane; }':'side2 { type slip; }';
  const symS=job.half?'symmetry { type symmetryPlane; }':'side2 { type zeroGradient; }';
  f['0.orig/U']=HDR('volVectorField','U','0.orig')+`dimensions [0 1 -1 0 0 0 0];\ninternalField uniform (${n(U)} 0 0);\nboundaryField\n{\n    #includeEtc "caseDicts/setConstraintTypes"\n    inlet { type fixedValue; value uniform (${n(U)} 0 0); }\n    outlet { type inletOutlet; inletValue uniform (0 0 0); value uniform (${n(U)} 0 0); }\n    ground { type fixedValue; value uniform (${n(U)} 0 0); }\n    top { type slip; }\n    side { type slip; }\n    ${sym}\n    car { type noSlip; }\n}\n`;
  f['0.orig/p']=HDR('volScalarField','p','0.orig')+`dimensions [0 2 -2 0 0 0 0];\ninternalField uniform 0;\nboundaryField\n{\n    #includeEtc "caseDicts/setConstraintTypes"\n    inlet { type zeroGradient; }\n    outlet { type fixedValue; value uniform 0; }\n    ground { type zeroGradient; }\n    top { type zeroGradient; }\n    side { type zeroGradient; }\n    ${symS}\n    car { type zeroGradient; }\n}\n`;
  const sc=(name,dim,val,wall)=>HDR('volScalarField',name,'0.orig')+`dimensions ${dim};\ninternalField uniform ${n(val)};\nboundaryField\n{\n    #includeEtc "caseDicts/setConstraintTypes"\n    inlet { type fixedValue; value uniform ${n(val)}; }\n    outlet { type inletOutlet; inletValue uniform ${n(val)}; value uniform ${n(val)}; }\n    ground { ${wall} value uniform ${n(val)}; }\n    top { type zeroGradient; }\n    side { type zeroGradient; }\n    ${symS}\n    car { ${wall} value uniform ${n(val)}; }\n}\n`;
  f['0.orig/k']=sc('k','[0 2 -2 0 0 0 0]',k,'type kqRWallFunction;');
  f['0.orig/omega']=sc('omega','[0 0 -1 0 0 0 0]',omega,'type omegaWallFunction;');
  f['0.orig/nut']=HDR('volScalarField','nut','0.orig')+`dimensions [0 2 -1 0 0 0 0];\ninternalField uniform 0;\nboundaryField\n{\n    #includeEtc "caseDicts/setConstraintTypes"\n    inlet { type calculated; value uniform 0; }\n    outlet { type calculated; value uniform 0; }\n    ground { type nutkWallFunction; value uniform 0; }\n    top { type calculated; value uniform 0; }\n    side { type calculated; value uniform 0; }\n    ${job.half?'symmetry { type symmetryPlane; }':'side2 { type calculated; value uniform 0; }'}\n    car { type nutkWallFunction; value uniform 0; }\n}\n`;
  const par=cores>1;
  f['Allrun']=`#!/bin/bash
# FS Design Lab OpenFOAM run. Generated by the desktop app.
cd "\${0%/*}" || exit 1
if [ -z "$WM_PROJECT_DIR" ]; then for d in /usr/lib/openfoam/openfoam*/etc/bashrc /opt/openfoam*/etc/bashrc; do [ -f "$d" ] && . "$d" && break; done; fi
command -v simpleFoam >/dev/null || { echo "FSLAB-ERROR OpenFOAM not found"; exit 2; }
set -o pipefail
export OMPI_ALLOW_RUN_AS_ROOT=1 OMPI_ALLOW_RUN_AS_ROOT_CONFIRM=1
step() { echo "FSLAB-STEP $1"; shift; "$@" > "log.$1" 2>&1 || { echo "FSLAB-ERROR $1 failed"; tail -n 30 "log.$1"; exit 3; }; }
mkdir -p constant/triSurface && cp -f car.stl constant/triSurface/car.stl
step "Extracting feature edges" surfaceFeatureExtract
step "Background mesh" blockMesh
rm -rf 0 && cp -r 0.orig 0
${par?`step "Splitting for ${cores} cores" decomposePar -force
echo "FSLAB-STEP Meshing the car (snappyHexMesh)"; mpirun --oversubscribe -np ${cores} snappyHexMesh -overwrite -parallel > log.snappyHexMesh 2>&1 || { echo "FSLAB-ERROR snappyHexMesh failed"; tail -n 30 log.snappyHexMesh; exit 3; }
for d in processor*; do rm -rf "$d/0"; cp -r 0.orig "$d/0"; done
echo "FSLAB-STEP Checking the mesh"; mpirun --oversubscribe -np ${cores} checkMesh -parallel -latestTime > log.checkMesh 2>&1
echo "FSLAB-STEP Starting flow (potentialFoam)"; mpirun --oversubscribe -np ${cores} potentialFoam -parallel > log.potentialFoam 2>&1
echo "FSLAB-STEP Solving (simpleFoam)"; mpirun --oversubscribe -np ${cores} simpleFoam -parallel 2>&1 | tee log.simpleFoam | grep --line-buffered "^Time = " || { echo "FSLAB-ERROR simpleFoam failed"; tail -n 30 log.simpleFoam; exit 3; }
`:`step "Meshing the car (snappyHexMesh)" snappyHexMesh -overwrite
rm -rf 0 && cp -r 0.orig 0
echo "FSLAB-STEP Checking the mesh"; checkMesh -latestTime > log.checkMesh 2>&1
echo "FSLAB-STEP Starting flow (potentialFoam)"; potentialFoam > log.potentialFoam 2>&1
echo "FSLAB-STEP Solving (simpleFoam)"; simpleFoam 2>&1 | tee log.simpleFoam | grep --line-buffered "^Time = " || { echo "FSLAB-ERROR simpleFoam failed"; tail -n 30 log.simpleFoam; exit 3; }
`}grep -m1 "cells:" log.checkMesh | sed 's/^/FSLAB-MESH /'
echo "FSLAB-DONE"
`;
  return {files:f,domain:dom,preset:P};
}

function writeCase(dir,job,stlBuffer){
  const {files,domain,preset}=caseFiles(job);
  for(const [rel,txt] of Object.entries(files)){const p=path.join(dir,rel);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,txt.replace(/\r\n/g,'\n'),{mode:rel==='Allrun'?0o755:0o644})}
  fs.writeFileSync(path.join(dir,'car.stl'),stlBuffer);
  return {domain,preset};
}

// postProcessing/forces1/<t>/force.dat and moment.dat (v2012+ format: "# Time total_x total_y total_z pressure_x ...")
function readTable(file){
  const rows=[];let head=null;
  for(const l of fs.readFileSync(file,'utf8').split(/\r?\n/)){if(!l.trim())continue;
    if(l.startsWith('#')){const h=l.replace(/^#\s*/,'').trim().split(/\s+/);if(h[0]==='Time')head=h;continue}
    const v=l.replace(/[()]/g,' ').trim().split(/\s+/).map(Number);if(v.every(x=>!isNaN(x)))rows.push(v)}
  return {head,rows};
}
function findPP(dir,fo,file){const base=path.join(dir,'postProcessing',fo);if(!fs.existsSync(base))return null;
  const ts=fs.readdirSync(base).filter(t=>!isNaN(+t)).sort((a,b)=>+a-+b);for(let i=ts.length-1;i>=0;i--){const p=path.join(base,ts[i],file);if(fs.existsSync(p))return p}return null}

// Average over the last 30 % of iterations. Returns full-car forces (doubled when half).
function results(dir,job){
  const ff=findPP(dir,'forces1','force.dat'),mf=findPP(dir,'forces1','moment.dat');
  if(!ff)throw new Error('No force output found; the solver probably stopped early. See log.simpleFoam in the run folder.');
  const F=readTable(ff),M=mf?readTable(mf):null;
  if(!F.rows.length)throw new Error('OpenFOAM force.dat has no valid force rows; the solver stopped before recording forces.');
  const col=(T,name,fallback)=>{const i=T.head?T.head.indexOf(name):-1;return i>=0?i:fallback};
  const ix=col(F,'total_x',1),iz=col(F,'total_z',3),iy=col(F,'total_y',2);
  const n0=Math.floor(F.rows.length*0.7);const tail=F.rows.slice(n0);
  const avg=i=>tail.reduce((s,r)=>s+r[i],0)/tail.length;
  const k=job.half?2:1;
  const drag=avg(ix)*k,lift=avg(iz)*k,side=job.half?0:avg(iy);
  let my=null;if(M&&M.rows.length){const im=col(M,'total_y',2);const mt=M.rows.slice(Math.floor(M.rows.length*0.7));my=mt.reduce((s,r)=>s+r[im],0)/mt.length*k}
  const hist=F.rows.filter((r,i)=>i%Math.max(1,Math.floor(F.rows.length/300))===0).map(r=>[r[0],r[ix]*k,r[iz]*k]);
  // convergence: spread of drag over the averaging window
  const dv=tail.map(r=>r[ix]*k);const spread=dv.length?(Math.max(...dv)-Math.min(...dv))/Math.max(1e-9,Math.abs(drag)):null;
  return summarise({drag,lift,side,my,hist,spread,iterations:F.rows.length},job);
}
// shared by OpenFOAM and FluidX3D: downforce, CdA, ClA, balance from forces and the pitching moment about the front axle at ground level
function summarise(r,job){
  const q=0.5*(+job.rho||1.15)*(+job.speed)**2;const down=-r.lift;
  const out={...r,downforce:down,CdA:r.drag/q,ClA:down/q,efficiency:r.drag?down/r.drag:null};
  if(r.my!=null&&job.wheelbase){const rear=r.my/(job.wheelbase);out.frontShare=down?1-rear/down:null}
  if(job.refArea){out.Cd=out.CdA/job.refArea;out.Cl=out.ClA/job.refArea}
  return out;
}
module.exports={caseFiles,writeCase,results,summarise,readTable,PRESETS};
