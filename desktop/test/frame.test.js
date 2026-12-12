// CAD frame import: tube centrelines, sizes and joints from gmsh-run --frame-samples output.
// fixtures/frame.geo makes the test frame (rails, cross tubes butted onto them, a diagonal, a bent hoop);
// fixtures/frame-samples.txt is gmsh-run --frame-samples on its STEP export.
const test=require('node:test'),assert=require('node:assert');const fs=require('fs'),path=require('path');
const F=require('../lib/frame');
const text=fs.readFileSync(path.join(__dirname,'fixtures','frame-samples.txt'),'utf8');
const near=(a,b,tol=1)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<tol;

test('circle through three points',()=>{const c=F.circle3([1,0,0],[0,1,0],[-1,0,0]);assert.ok(near(c.c,[0,0,0],1e-9));assert.ok(Math.abs(c.r-1)<1e-9)});

test('test frame: one piece, joints at the tube centrelines, sizes from the solids',()=>{
  const r=F.importFrame(text,{fwd:'-x',up:'+z'});
  assert.strictEqual(r.parts,1);assert.deepStrictEqual(r.warnings,[]);
  assert.strictEqual(r.nodes.length,10);assert.strictEqual(r.members.length,12);
  for(const p of [[0,-250,100],[0,250,100],[1000,-250,100],[1000,250,100],[0,-250,510],[0,250,510],[0,-160,600],[0,160,600]])
    assert.ok(r.nodes.some(n=>near(n.x,p,1.5)),'missing node '+p);
  const size=m=>m.D+'x'+m.t;const count={};r.members.forEach(m=>count[size(m)]=(count[size(m)]||0)+1);
  assert.deepStrictEqual(count,{'25.4x1.65':4,'20x1.25':1,'25.4x2.4':7});
  // the diagonal runs corner to corner
  const diag=r.members.find(m=>m.D===20);const ends=[r.nodes[diag.n1].x,r.nodes[diag.n2].x];
  assert.ok(ends.some(p=>near(p,[0,-250,100],1.5))&&ends.some(p=>near(p,[1000,250,100],1.5)));
});

test('placement: front axle and ground offsets, other axes',()=>{
  const r=F.importFrame(text,{fwd:'-x',up:'+z',frontAxle:-100,ground:50});
  assert.ok(r.nodes.some(n=>near(n.x,[100,-250,50],1.5)));
  const s=F.importFrame(text,{fwd:'+x',up:'+z'});assert.ok(s.nodes.some(n=>near(n.x,[-1000,250,100],1.5)));
});

test('choosing bodies',()=>{const r=F.importFrame(text,{vols:[1,2]});assert.strictEqual(r.members.length,2);assert.ok(r.parts===2);
  assert.ok(r.bodies.length>=6&&r.bodies.every(b=>b.use===(b.vol===1||b.vol===2)))});

test('wireframe (3D sketch) export: lines become tubes with no size',()=>{
  const t=['VERSION 1','C 1 Line 2','Q 0 0 0 0','Q 1 1000 0 0','C 2 Line 2','Q 0 1000 0 0','Q 1 1000 500 0','C 3 Line 2','Q 0 0 0 0','Q 1 1000 500 0','END'].join('\n');
  const r=F.importFrame(t);assert.strictEqual(r.nodes.length,3);assert.strictEqual(r.members.length,3);assert.ok(r.members.every(m=>!m.D));
  assert.ok(r.warnings.some(w=>/no size/.test(w)));
});
