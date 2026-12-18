const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadSiteEnv(initialStorage = {}) {
  const store = new Map(Object.entries(initialStorage));
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
    get length() { return store.size; },
    key: i => Array.from(store.keys())[i] ?? null,
  };
  const listeners = {};
  const ctx = {
    console, Math, Number, String, Array, Object, Set, Map, Float32Array, Float64Array, Int32Array, Uint8Array, DataView, ArrayBuffer, TextDecoder, JSON, Date, Error, RegExp, parseFloat, parseInt, isFinite, isNaN,
    EventTarget: class { addEventListener(t,f){(listeners[t]=listeners[t]||[]).push(f)} dispatchEvent(e){(listeners[e.type]||[]).forEach(f=>f(e))} },
    Event: class { constructor(type){this.type=type} },
    localStorage,
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({}) },
    window: null,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const root = path.resolve(__dirname, '..', '..');
  for (const rel of ['js/data.js', 'js/presets.js', 'js/fea.js', 'js/core.js', 'js/chassis.js', 'js/susp.js', 'js/pack.js', 'js/aero.js']) {
    const code = fs.readFileSync(path.join(root, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return { FS: ctx.FS, store };
}

function makeBoxTriangles(L, W, H, invert = false, mixed = false) {
  const x0 = 0, x1 = L, y0 = -W / 2, y1 = W / 2, z0 = 0, z1 = H;
  const v = [
    [x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],
    [x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],
  ];
  const faces = [
    [0,3,2],[0,2,1], // bottom
    [4,5,6],[4,6,7], // top
    [0,4,7],[0,7,3], // front (-x)
    [1,2,6],[1,6,5], // back (+x)
    [0,1,5],[0,5,4], // right (-y)
    [3,7,6],[3,6,2], // left (+y)
  ];
  const out = new Float32Array(faces.length * 9);
  faces.forEach((f, idx) => {
    const flip = mixed ? (idx % 2 === 1) : invert;
    const tri = flip ? [f[0], f[2], f[1]] : f;
    for (let k = 0; k < 3; k++) {
      out[idx*9 + k*3] = v[tri[k]][0];
      out[idx*9 + k*3 + 1] = v[tri[k]][1];
      out[idx*9 + k*3 + 2] = v[tri[k]][2];
    }
  });
  return out;
}

test('Wind Tunnel: normal, inverted, and mixed-winding STLs give identical drag (fixes zero-value bug)', () => {
  const { FS } = loadSiteEnv();
  const { bodyAnalysis, orient } = FS.aeroCalc;
  const normal = orient(makeBoxTriangles(2800, 1400, 1100, false, false), { units: 'mm', fwd: '-x', up: '+z', noseAhead: 650, groundIt: true });
  const invertedRaw = makeBoxTriangles(2800, 1400, 1100, true, false);
  const mixedRaw = makeBoxTriangles(2800, 1400, 1100, false, true);

  const bNorm = bodyAnalysis(normal.pos, 60, 1.225);
  // Test directly on inverted & mixed without relying on signed volume flip
  const bInv = bodyAnalysis(invertedRaw, 60, 1.225);
  const bMix = bodyAnalysis(mixedRaw, 60, 1.225);

  assert.equal(bNorm.ok, true);
  assert.equal(bInv.ok, true);
  assert.equal(bMix.ok, true);
  assert.ok(bNorm.A > 1.4 && bNorm.A < 1.7, `expected A ~1.54 m2, got ${bNorm.A}`);
  assert.ok(bNorm.CdpA > 1.0, `expected CdpA > 1.0, got ${bNorm.CdpA}`);
  assert.ok(Math.abs(bInv.CdpA - bNorm.CdpA) / bNorm.CdpA < 0.001, `inverted CdpA ${bInv.CdpA} vs normal ${bNorm.CdpA}`);
  assert.ok(Math.abs(bMix.CdpA - bNorm.CdpA) / bNorm.CdpA < 0.001, `mixed CdpA ${bMix.CdpA} vs normal ${bNorm.CdpA}`);
});

test('Wind Tunnel: metre-scale STL auto-detects m and matches mm-scale STL', () => {
  const { FS } = loadSiteEnv();
  const { detectUnits, orient, bodyAnalysis } = FS.aeroCalc;
  const rawMm = makeBoxTriangles(2800, 1400, 1100);
  const rawM = makeBoxTriangles(2.8, 1.4, 1.1);

  const detMm = detectUnits(rawMm);
  const detM = detectUnits(rawM);
  assert.equal(detMm.unit, 'mm');
  assert.equal(detM.unit, 'm');

  const bMm = bodyAnalysis(orient(rawMm, { units: detMm.unit, fwd: '-x', up: '+z' }).pos, 60, 1.225);
  const bM = bodyAnalysis(orient(rawM, { units: detM.unit, fwd: '-x', up: '+z' }).pos, 60, 1.225);
  assert.ok(Math.abs(bM.A - bMm.A) / bMm.A < 0.001);
  assert.ok(Math.abs(bM.CdpA - bMm.CdpA) / bMm.CdpA < 0.001);
});

test('Wind Tunnel: VLM invalid wing inputs return clear error instead of silent 0', () => {
  const { FS } = loadSiteEnv();
  const { solveWingBase } = FS.aeroCalc;
  const badSpan = { on: true, span: 300, x: -800, z: 60, gap: 300, ep: 200, els: [{ c: 300, a: 2, m: 5, g: 0, o: 0 }] };
  const r1 = solveWingBase(badSpan);
  assert.equal(r1.res, null);
  assert.match(r1.err, /wider than the centre gap/i);

  const badZ = { on: true, span: 1200, x: -800, z: 0, gap: 0, ep: 200, els: [{ c: 300, a: 2, m: 5, g: 0, o: 0 }] };
  const r2 = solveWingBase(badZ);
  assert.equal(r2.res, null);
  assert.match(r2.err, /above ground/i);
});

test('FEA & Suspension & Packaging trust fixes (A1, A4, A8, A10, A14)', () => {
  const { FS } = loadSiteEnv();
  // Disconnected frame must return null
  const discModel = {
    nodes: [{ x: [0,0,0] }, { x: [100,0,0] }, { x: [500,0,0] }, { x: [600,0,0] }],
    members: [
      { n1: 0, n2: 1, sec: FS.tube(25.4, 2), mat: FS.MATERIALS[0] },
      { n1: 2, n2: 3, sec: FS.tube(25.4, 2), mat: FS.MATERIALS[0] },
    ]
  };
  assert.equal(FS.solveFrame(discModel, new Float64Array(24), new Set([0,1,2,3,4,5])), null);

  // Parallel wishbones must return finite rcz & kpi (no NaN)
  const parHp = {
    lcaF: [-100, 200, 120], lcaR: [100, 200, 120], lcaO: [0, 520, 120],
    ucaF: [-100, 200, 300], ucaR: [100, 200, 300], ucaO: [0, 500, 300],
    pushI: [100, 200, 420], pushO: [0, 500, 140], tieI: [-100, 200, 120], tieO: [-60, 510, 120],
    cp: [0, 600, 0]
  };
  const rc = FS.rollCentre(parHp);
  assert.equal(rc.parallel, true);
  assert.ok(Number.isFinite(rc.rcz), `rcz must be finite, got ${rc.rcz}`);
  assert.ok(Number.isFinite(rc.kpi), `kpi must be finite, got ${rc.kpi}`);

  // Wheel lift equilibrium: FL + FR == FzF
  const cl = FS.cornerLoads(FS.vehicle, 200, 800, 600, 0, 2.5, 1);
  assert.ok(cl.lifted.length > 0, 'expected wheel lift at extreme ay=2.5g, cgH=600');
  const totZ = cl.loads.FL[2] + cl.loads.FR[2] + cl.loads.RL[2] + cl.loads.RR[2];
  assert.ok(Math.abs(totZ - 200 * 9.81) < 1e-4, `vertical equilibrium broken: ${totZ} vs ${200*9.81}`);

  // Signed helmet clearance: helmet ABOVE hoop line must be negative
  const dAbove = FS.packSignedBelowLine([800, 1300], [450, 672], [1080, 1172]);
  const dBelow = FS.packSignedBelowLine([800, 700], [450, 672], [1080, 1172]);
  assert.ok(dAbove < 0, `expected negative clearance above hoop, got ${dAbove}`);
  assert.ok(dBelow > 0, `expected positive clearance below hoop, got ${dBelow}`);
});

test('FS27-Evo preset passes ALL 2027 checks across Vehicle, Chassis, Suspension, Packaging, and Wind Tunnel', () => {
  const { FS } = loadSiteEnv(); // Fresh storage auto-seeds FS27-Evo!
  assert.equal(FS.getPresetMeta().base, 'fs27-evo');
  assert.equal(FS.vehicle.type, 'EV');

  // 1. Vehicle checks
  const vc = FS.vehicleChecks();
  for (const c of vc) assert.equal(c.ok, true, `Vehicle check failed: ${c.t}`);

  // 2. Packaging checks & CG alignment
  const pk = FS.packCalc.checks();
  const pkFails = pk.out.filter(x => !x.ok && !x.note);
  assert.equal(pkFails.length, 0, `Packaging failures:\n${pkFails.map(x => x.t).join('\n')}`);
  const pkCg = FS.packCalc.cg();
  assert.ok(Math.abs(pkCg.z - FS.vehicle.cgH) < 10, `FS27 cgH mismatch: pack ${pkCg.z.toFixed(1)} vs setup ${FS.vehicle.cgH}`);
  assert.ok(Math.abs(pkCg.front - FS.vehicle.frontPct) < 1.5, `FS27 frontPct mismatch: pack ${pkCg.front.toFixed(1)} vs setup ${FS.vehicle.frontPct}`);

  // 3. Suspension front & rear solve cleanly
  for (const ax of ['front', 'rear']) {
    const hp = FS.getSusp()[ax];
    const rc = FS.rollCentre(hp);
    assert.ok(Number.isFinite(rc.rcz) && Number.isFinite(rc.kpi));
    const sol = FS.solveCorner(hp, [0, 1200, 1000], 1);
    assert.ok(sol && sol.length === 6, `${ax} suspension failed to solve`);
  }

  // 4. Chassis frame full FEA solve, rules, geomChecks, and pickup distances
  const chRes = FS.chassisAnalyse();
  assert.equal(chRes.solvedAll, true, 'FS27 chassis did not solve all load cases');
  assert.ok(chRes.kt > 1500, `FS27 torsion stiffness ${chRes.kt} <= 1500`);
  assert.equal(chRes.mapWarn.length, 0, `FS27 pickup offset warnings: ${JSON.stringify(chRes.mapWarn)}`);
  const chRuleFails = chRes.rules.filter(r => !r.ok);
  assert.equal(chRuleFails.length, 0, `FS27 chassis rule failures: ${chRuleFails.map(r => r.txt).join('; ')}`);
  const chGeoFails = chRes.geo.filter(g => !g.ok);
  assert.equal(chGeoFails.length, 0, `FS27 chassis geom failures: ${chGeoFails.map(g => g.t).join('; ')}`);
  const chMinSF = Math.min(...chRes.env.map(e => e.sf));
  assert.ok(chMinSF >= 2.0, `FS27 chassis minSF ${chMinSF.toFixed(2)} < 2.0`);

  // 5. Wind Tunnel body + wings meet FS 2027 T 8.2 rules and realistic aero targets
  const mesh = FS.aeroCalc.demoMesh('fs27-evo');
  const body = FS.aeroCalc.bodyAnalysis(mesh.pos, FS.aero.V, FS.aero.rho);
  assert.equal(body.ok, true);
  assert.ok(body.A >= 0.95 && body.A <= 1.28, `FS27 frontal area ${body.A.toFixed(3)} m2 out of expected range`);

  const fwBase = FS.aeroCalc.solveWingBase(FS.aero.wings.front);
  const rwBase = FS.aeroCalc.solveWingBase(FS.aero.wings.rear);
  assert.ok(fwBase.res, `FS27 front wing failed: ${fwBase.err}`);
  assert.ok(rwBase.res, `FS27 rear wing failed: ${rwBase.err}`);
  const fw = FS.aeroCalc.scaleWing(fwBase.res, FS.aero.V, FS.aero.rho);
  const rw = FS.aeroCalc.scaleWing(rwBase.res, FS.aero.V, FS.aero.rho);

  // Check zero stall flags
  fw.els.forEach((e, i) => assert.ok(e.CL <= 2.0, `FS27 front wing el ${i} CL=${e.CL.toFixed(2)} > 2.0 (stall)`));
  rw.els.forEach((e, i) => assert.ok(e.CL <= 2.0, `FS27 rear wing el ${i} CL=${e.CL.toFixed(2)} > 2.0 (stall)`));

  // Check T 8.2 dimensions strictly
  const R = FS.vehicle.tyreD / 2;
  assert.ok(fw.g.zmax * 1000 < 350, `FW top ${(fw.g.zmax*1000).toFixed(1)} >= 350 mm`);
  assert.ok(-R - fw.g.epXmin * 1000 <= 700, `FW overhang ${(-R - fw.g.epXmin*1000).toFixed(1)} > 700 mm`);
  assert.ok(fw.g.zmin * 1000 >= 30, `FW clearance ${(fw.g.zmin*1000).toFixed(1)} < 30 mm`);
  assert.ok(rw.g.zmax * 1000 < 1100, `RW top ${(rw.g.zmax*1000).toFixed(1)} >= 1100 mm`);
  assert.ok(rw.g.epXmax * 1000 - (FS.vehicle.wheelbase + R) <= 250, `RW overhang ${(rw.g.epXmax*1000 - (FS.vehicle.wheelbase+R)).toFixed(1)} > 250 mm`);

  const q = 0.5 * FS.aero.rho * (FS.aero.V / 3.6) ** 2;
  const Fd = -FS.aero.ClAbody * q + fw.down + rw.down;
  const D = body.CdA * q + fw.drag + rw.drag;
  const CL = (Fd / q) / body.A, CD = (D / q) / body.A;
  console.log(`FS27-Evo aero summary: A=${body.A.toFixed(3)} m2, Fd=${Fd.toFixed(0)} N, D=${D.toFixed(0)} N, L/D=${(Fd/D).toFixed(2)}, CL=${CL.toFixed(2)}, CD=${CD.toFixed(2)}, pkCG=(${pkCg.z.toFixed(1)}mm, ${pkCg.front.toFixed(1)}%)`);
  assert.ok(CL >= 2.2 && CL <= 3.5, `FS27 CL=${CL.toFixed(2)} out of target range`);
  assert.ok(CD >= 0.9 && CD <= 1.6, `FS27 CD=${CD.toFixed(2)} out of target range`);
});

test('Preset round-trip Classic CV -> FS27-Evo -> Classic CV restores identical state', () => {
  const { FS } = loadSiteEnv();
  FS.applyPreset('classic-cv', { silent: true });
  const snap1 = JSON.stringify(FS.captureDesignSnapshot().data);
  FS.applyPreset('fs27-evo', { silent: true });
  assert.equal(FS.vehicle.type, 'EV');
  FS.applyPreset('classic-cv', { silent: true });
  const snap2 = JSON.stringify(FS.captureDesignSnapshot().data);
  assert.equal(snap2, snap1);
});

test('Claude review regressions: XSS material sanitization, D-only CAD overrides, CalculiX moments, EV default body, rear-lift balance', () => {
  const C = require('../lib/calculix');

  // 1. Custom materials sanitized on load (blocks XSS payload in Tmax/name/type)
  const { FS: fs1 } = loadSiteEnv({
    'fs.customMaterials': JSON.stringify([
      { id: 'x1', name: '<img src=x onerror=alert(1)>', cat: 'Steel', E: 200, rho: 7850, Sy: 300, Tmax: '<script>1</script>' },
      { id: 'bad', name: 'Broken', E: -10, rho: 0, Sy: 0 }
    ])
  });
  assert.equal(fs1.customMaterials.length, 1);
  assert.equal(typeof fs1.customMaterials[0].Tmax, 'number');
  assert.equal(fs1.customMaterials[0].Tmax, 100);

  // 2. CalculiX frameDeck writes DOFs 4-6 for offset moments
  const deck = C.frameDeck({
    nodes: [[0,0,0],[500,0,0]],
    members: [{ n1:0, n2:1, D:25.4, t:2.0, E:200, nu:0.29, rho:7850, allow:180 }],
    cases: [{ id:'c1', name:'Moment test', loads:[[1, 0, 0, -100, 1200, -3400, 5600]], fixed:[[0,[1,2,3,4,5,6]]] }],
    nseg: 1
  });
  assert.match(deck.text, /2,4,1200/);
  assert.match(deck.text, /2,5,-3400/);
  assert.match(deck.text, /2,6,5600/);

  // 3. D-only CAD tube override is preserved (not dropped when t is omitted)
  const { FS: fs2 } = loadSiteEnv({
    'fs.chassis': JSON.stringify({ overrides: { '0': { D: 31.75 } } })
  });
  assert.equal(fs2.chassis.overrides['0']?.D, 31.75);
  assert.equal(fs2.chassis.overrides['0']?.t, undefined);

  // 4. Existing EV saved state without `demo` keeps classic body (doesn't silently change drag)
  const { FS: fs3 } = loadSiteEnv({
    'fs.vehicle': JSON.stringify({ type: 'EV' }),
    'fs.aero': JSON.stringify({ V: 60, rho: 1.15 })
  });
  assert.equal(fs3.aero.demo, 'classic');

  // 5. Extreme braking rear-axle lift clamps front load to total weight W
  const clBrake = fs1.cornerLoads(fs1.vehicle, 200, 1200, 500, 4.0, 0, 1);
  const totZ = clBrake.loads.FL[2] + clBrake.loads.FR[2] + clBrake.loads.RL[2] + clBrake.loads.RR[2];
  assert.ok(Math.abs(totZ - 200 * 9.81) < 1e-4, `heavy braking vertical equilibrium broken: ${totZ}`);

  // 6. Two-piece saved custom CAD frame + overrides survive reload and report solvedAll=false
  const twoPiece = {
    nodes: [{ id:'A', x:[0,0,100] }, { id:'B', x:[500,0,100] }, { id:'C', x:[1500,200,100] }, { id:'D', x:[1500,-200,100] }],
    members: [{ n1:0, n2:1, g:'rear' }, { n1:2, n2:3, g:'rear' }],
    source: 'two_piece.step'
  };
  const { FS: fs4 } = loadSiteEnv({
    'fs.chassis': JSON.stringify({ custom: twoPiece, overrides: { '0': { D: 31.75 } } })
  });
  assert.ok(fs4.chassis.custom && fs4.chassis.custom.members.length === 2, 'two-piece custom frame was dropped on load');
  assert.equal(fs4.chassis.overrides['0']?.D, 31.75, 'override on two-piece frame was dropped');
  assert.equal(fs4.chassisAnalyse().solvedAll, false, 'two-piece disconnected frame should report solvedAll=false');
});

test('Chassis-only Import/Export: round-trip, strict isolation, OBJ wireframe, STEP rejection, Undo', () => {
  const { FS, store } = loadSiteEnv();
  const otherKeys = ['fs.vehicle', 'fs.susp', 'fs.pack', 'fs.aero'];
  const snapOther = () => otherKeys.map(k => [k, store.get(k)]);
  const beforeOther = snapOther();

  // 1. Parametric chassis export -> modify -> re-import round-trip (with wheelbase context warning)
  const expParam = FS.exportChassisData();
  assert.equal(expParam.kind, 'chassis');
  assert.equal(expParam.version, 1);
  assert.ok(expParam.chassis && expParam.frame && expParam.frame.nodes.length > 10);
  expParam.context.wheelbase = 1620; // simulate different wheelbase on exporter's car
  FS.chassis.params.mainTopZ = 1220;
  const pParam = FS.parseChassisImport(JSON.stringify(expParam), 'fs-chassis.json');
  assert.equal(pParam.mode, 'full');
  assert.ok(pParam.warnings.some(w => /wheelbase/i.test(w)), 'expected wheelbase mismatch note');
  const rParam = FS.applyChassisImport(pParam);
  assert.equal(FS.chassis.custom, null, 'parametric export must re-import as parametric, not custom');
  assert.equal(FS.chassis.params.mainTopZ, 1150);
  assert.deepEqual(snapOther(), beforeOther, 'parametric import must not touch other sections');

  // Undo restores 1220
  rParam.undo();
  assert.equal(FS.chassis.params.mainTopZ, 1220);
  assert.deepEqual(snapOther(), beforeOther);

  // 2. Full backup JSON extracts ONLY fs.chassis and leaves vehicle/susp/pack/aero byte-identical
  const fullBackup = {
    app: 'fs-design-lab',
    version: 1,
    data: {
      'fs.vehicle': { type: 'CV', massCar: 999, wheelbase: 1999 },
      'fs.susp': { front: {} },
      'fs.pack': { items: [] },
      'fs.aero': { V: 120 },
      'fs.chassis': { params: { ...FS.defaultFrameParams(), mainTopZ: 1185 }, ptMass: 77 }
    }
  };
  const pFull = FS.parseChassisImport(JSON.stringify(fullBackup), 'full-backup.json');
  const rFull = FS.applyChassisImport(pFull);
  assert.equal(FS.chassis.params.mainTopZ, 1185);
  assert.equal(FS.chassis.ptMass, 77);
  assert.equal(FS.vehicle.type, 'EV', 'vehicle must not be modified by full backup chassis import');
  assert.deepEqual(snapOther(), beforeOther, 'other 4 localStorage keys must be byte-identical');
  rFull.undo();
  assert.equal(FS.chassis.params.mainTopZ, 1220);

  // 3. Raw {nodes, members} JSON preserves D-only & missing-material warning without touching groupSec/cases
  const prevCases = JSON.stringify(FS.chassis.cases);
  const rawFrame = {
    nodes: [{ id:'N0', x:[0,200,100] }, { id:'N1', x:[500,200,100] }, { id:'N2', x:[500,-200,100] }],
    members: [
      { n1:0, n2:1, g:'sideImpact', D:31.75 },
      { n1:1, n2:2, g:'rear', D:25.4, t:1.65, mat:'nonexistent-alloy' }
    ]
  };
  const pRaw = FS.parseChassisImport(JSON.stringify(rawFrame), 'custom.json');
  assert.equal(pRaw.mode, 'custom');
  const rRaw = FS.applyChassisImport(pRaw);
  assert.equal(FS.chassis.custom.members.length, 2);
  assert.equal(FS.chassis.overrides[0].D, 31.75);
  assert.equal(FS.chassis.overrides[1].mat, 'nonexistent-alloy');
  assert.ok(rRaw.warnings.some(w => /nonexistent-alloy/i.test(w)), 'expected missing material warning');
  assert.equal(JSON.stringify(FS.chassis.cases), prevCases, 'raw frame import must preserve load cases');
  assert.deepEqual(snapOther(), beforeOther);

  // 4. OBJ wireframe (metres, polylines, negative index, v/vt token) & surface-only OBJ rejection
  const objWire = 'v 0 0.2 0.1\nv 1.5 0.2 0.1\nv 1.5 -0.2 0.1\nl 1/1 2/2 -1\n';
  const pObj = FS.parseChassisImport(objWire, 'frame.obj');
  assert.equal(pObj.mode, 'custom');
  assert.equal(pObj.custom.members.length, 2);
  assert.equal(pObj.custom.nodes[0].x[1], -200, 'OBJ y should be negated and scaled from m to mm');
  assert.throws(() => FS.parseChassisImport('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n', 'body.obj'), /no wireframe line segments/i);

  // 5. STEP rejection in browser mode & invalid JSON rejection (including bad custom frame inside backup)
  assert.throws(() => FS.parseChassisImport('STEP', 'car.step'), /Desktop app/i);
  assert.throws(() => FS.parseChassisImport('{}', 'empty.json'), /Unrecognised/i);
  assert.throws(() => FS.parseChassisImport(JSON.stringify({ kind:'chassis', version:99, chassis:{} }), 'v99.json'), /Unsupported/i);
  assert.throws(() => FS.parseChassisImport(JSON.stringify({ data:{ 'fs.chassis':{ custom:{ nodes:[{id:'a',x:[0,0,0]}], members:[] } } } }), 'bad-backup.json'), /nodes array|members array/i);

  // 6. Undo works even when UI rebuild calls save(), and blocks Undo after a real user edit
  const origInit = FS.initChassis;
  let rebuilds = 0;
  FS.initChassis = () => { rebuilds++; store.set('fs.chassis', JSON.stringify(FS.chassis)); };
  const fakeEnv = loadSiteEnv();
  const prevZ = fakeEnv.FS.chassis.params.mainTopZ;
  let uiRebuilt = false;
  fakeEnv.FS.initChassis = () => { uiRebuilt = true; };
  const pEdit = fakeEnv.FS.parseChassisImport(JSON.stringify({ params: { ...fakeEnv.FS.defaultFrameParams(), mainTopZ: 1210 } }), 'edit.json');
  const rEdit = fakeEnv.FS.applyChassisImport(pEdit);
  assert.equal(fakeEnv.FS.chassis.params.mainTopZ, 1210);
  // Undo succeeds when no edits happened after import
  rEdit.undo();
  assert.equal(fakeEnv.FS.chassis.params.mainTopZ, prevZ);
  // Re-import, then simulate a real user edit -> Undo must NOT overwrite user's newer edit
  const rEdit2 = fakeEnv.FS.applyChassisImport(pEdit);
  fakeEnv.FS.chassis.params.mainTopZ = 1234;
  rEdit2.undo();
  assert.equal(fakeEnv.FS.chassis.params.mainTopZ, 1234);
  FS.initChassis = origInit;

  // 7. Saved frame > 400 nodes is preserved on load (not silently wiped)
  const bigNodes = Array.from({ length: 405 }, (_, i) => ({ id: 'N' + i, x: [i * 10, 0, 100] }));
  const bigMems = Array.from({ length: 404 }, (_, i) => ({ n1: i, n2: i + 1, g: 'rear' }));
  const { FS: fsBig } = loadSiteEnv({
    'fs.chassis': JSON.stringify({ custom: { nodes: bigNodes, members: bigMems, source: 'big.step' } })
  });
  assert.ok(fsBig.chassis.custom && fsBig.chassis.custom.nodes.length === 405, 'saved >400 node frame was silently dropped');
});
