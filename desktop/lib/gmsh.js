// gmsh scripts: STEP/IGES -> per-face surface STL (for picking faces and for aero), and -> second-order tet mesh in Abaqus .inp
const q=s=>'"'+String(s).replace(/\\/g,'/').replace(/"/g,'')+'"';
function header(file,{coherence=true}={}){return `Geometry.OCCTargetUnit = "MM";\nGeometry.Tolerance = 1e-4;\nSetFactory("OpenCASCADE");\nMerge ${q(file)};\n${coherence?'Coherence;\n':''}`}
// Surface mesh with one STL solid per CAD face: lets the app show face ids for picking supports and loads.
function facesScript({step,size,out,binary=false}){
  return header(step)+`Mesh.MeshSizeMax = ${+size||5};\nMesh.MeshSizeMin = ${(+size||5)/20};\nMesh.MeshSizeFromCurvature = 12;\nMesh.StlOneSolidPerSurface = 1;\nMesh.Binary = ${binary?1:0};\nMesh 2;\nSave ${q(out)};\n`;
}
// Whole-body surface STL for aero (single solid, binary). Optional uniform scale (e.g. CAD in mm -> m happens later in JS).
function aeroSurfaceScript({step,size,out}){
  // no Coherence here: the flow solvers only need the outside skin, and fusing a whole car's faces took minutes and printed thousands of warnings
  return header(step,{coherence:false})+`Mesh.MeshSizeMax = ${+size||10};\nMesh.MeshSizeMin = ${(+size||10)/20};\nMesh.MeshSizeFromCurvature = 8;\nMesh.Algorithm = 5;\nMesh.MaxNumThreads2D = 8;\nMesh.Binary = 1;\nMesh 2;\nSave ${q(out)};\n`;
}
// groups: {NAME:[surface ids]}. Every volume goes into PART.
function volumeScript({step,groups,size,order=2,out}){
  let s=header(step)+'Physical Volume("PART") = Volume{:};\n';
  for(const [name,ids] of Object.entries(groups||{})){if(!/^[A-Z][A-Z0-9_]*$/.test(name))throw new Error('bad group name '+name);
    const list=ids.map(Number).filter(n=>Number.isInteger(n)&&n>0);if(list.length)s+=`Physical Surface("${name}") = {${list.join(',')}};\n`}
  s+=`Mesh.MeshSizeMax = ${+size||5};\nMesh.MeshSizeMin = ${(+size||5)/10};\nMesh.MeshSizeFromCurvature = 8;\nMesh.ElementOrder = ${order};\nMesh.HighOrderOptimize = 1;\nMesh.SaveGroupsOfNodes = 1;\nMesh.SaveGroupsOfElements = 1;\nMesh 3;\nSave ${q(out)};\n`;
  return s;
}
// Parse an ASCII STL that has one "solid Gmsh Surface N" per face -> [{id, tris:Float32Array (9 per tri)}]
function parseFaceStl(text){
  const faces=[];let cur=null,v=[];
  for(const raw of text.split(/\r?\n/)){const l=raw.trim();
    if(l.startsWith('solid')){const m=/Surface\s+(\d+)/.exec(l);cur={id:m?+m[1]:faces.length+1,v:[]};faces.push(cur);continue}
    if(l.startsWith('vertex')&&cur){const p=l.split(/\s+/);cur.v.push(+p[1],+p[2],+p[3])}}
  return faces.map(f=>({id:f.id,tris:f.v}));
}
module.exports={facesScript,aeroSurfaceScript,volumeScript,parseFaceStl};
