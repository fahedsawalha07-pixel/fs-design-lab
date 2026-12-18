// Built-in car presets (FS27-Evo 2027 EV compliant baseline & Classic CV baseline) + safe in-place switching & seeding.
window.FS = window.FS || {};
(function(){
const DEF_CASES = [
  {id:'bump',name:'Bump 3 g',ax:0,ay:0,nz:3},
  {id:'corner',name:'Cornering 1.5 g',ax:0,ay:1.5,nz:1},
  {id:'brake',name:'Braking 1.5 g',ax:1.5,ay:0,nz:1},
  {id:'combo',name:'Brake + turn 1.1 g each',ax:1.1,ay:1.1,nz:1},
];
const DEF_GROUP_SEC = {
  mainHoop:{D:25.4,t:2.41,mat:'ses-steel'},
  frontHoop:{D:25.4,t:2.41,mat:'ses-steel'},
  hoopBracing:{D:25.4,t:1.65,mat:'ses-steel'},
  sideImpact:{D:25.4,t:1.65,mat:'ses-steel'},
  bulkhead:{D:25.4,t:1.65,mat:'ses-steel'},
  bulkheadSupport:{D:25.4,t:1.25,mat:'ses-steel'},
  braceSupport:{D:25.4,t:1.25,mat:'ses-steel'},
  floor:{D:25.4,t:1.25,mat:'ses-steel'},
  rear:{D:25.4,t:1.25,mat:'ses-steel'},
  frontBox:{D:25.4,t:1.25,mat:'ses-steel'},
};
const DEF_SUSP_LINKS = {
  'UCA front leg':{D:19.05,t:0.89,mat:'4130'},
  'UCA rear leg':{D:19.05,t:0.89,mat:'4130'},
  'LCA front leg':{D:19.05,t:0.89,mat:'4130'},
  'LCA rear leg':{D:19.05,t:0.89,mat:'4130'},
  'Pushrod':{D:19.05,t:1.25,mat:'4130'},
  'Tie rod / toe link':{D:15.88,t:1.25,mat:'4130'},
};

const CLASSIC_PACK_CV = [
  {name:'Engine with integrated gearbox',x:1380,y:0,z:360,l:380,w:420,h:440,mass:55,c:'#d7261e',k:'power'},
  {name:'Differential and sprocket',x:1600,y:0,z:230,l:60,w:220,h:160,mass:5,c:'#e86a1c',k:'power'},
  {name:'Fuel tank (with fuel)',x:1140,y:0,z:420,l:100,w:300,h:260,mass:8,c:'#c49a00',k:'fuel'},
  {name:'Intake and restrictor',x:1380,y:0,z:680,l:360,w:200,h:160,mass:1.5,c:'#8a5cd6',k:'power'},
  {name:'Exhaust muffler',x:1560,y:-330,z:450,l:380,w:120,h:120,mass:3,c:'#6c7380',k:'hot'},
  {name:'Radiator (sidepod)',x:1000,y:-380,z:300,l:300,w:60,h:300,mass:3,c:'#1f5fd1',k:'cool'},
  {name:'12 V battery',x:900,y:370,z:200,l:150,w:90,h:130,mass:2,c:'#0a7d4f',k:'elec'},
  {name:'ECU',x:700,y:380,z:250,l:160,w:120,h:40,mass:0.6,c:'#0a7d4f',k:'elec'},
  {name:'Fuse box / PDM',x:520,y:200,z:380,l:150,w:100,h:60,mass:0.5,c:'#0a7d4f',k:'cock'},
  {name:'Dash / steering wheel',x:520,y:0,z:520,l:80,w:260,h:160,mass:1.5,c:'#59a8c9',k:'cock'},
  {name:'Pedal box',x:-330,y:0,z:230,l:180,w:240,h:200,mass:4,c:'#59a8c9',k:'cock'},
  {name:'Steering rack',x:-60,y:0,z:170,l:60,w:420,h:60,mass:1.8,c:'#59a8c9',k:'cock'},
];

const FS27_PACK_EV = [
  {name:'Accumulator (TSAC 588 V / 80 kW)',x:1265,y:0,z:265,l:270,w:420,h:310,mass:42,c:'#d7261e',k:'power'},
  {name:'Traction motor & diff',x:1555,y:0,z:210,l:180,w:240,h:200,mass:19,c:'#e86a1c',k:'power'},
  {name:'SiC inverter',x:1555,y:0,z:405,l:240,w:200,h:90,mass:5.5,c:'#8a5cd6',k:'power'},
  {name:'HV junction / AIRs',x:1220,y:175,z:480,l:130,w:110,h:80,mass:1.5,c:'#8a5cd6',k:'power'},
  {name:'Radiator & fan (sidepod)',x:980,y:-395,z:245,l:280,w:60,h:260,mass:3.0,c:'#1f5fd1',k:'cool'},
  {name:'Coolant pump',x:980,y:-395,z:430,l:110,w:70,h:70,mass:0.8,c:'#1f5fd1',k:'cool'},
  {name:'LV battery (24 V)',x:890,y:390,z:180,l:140,w:80,h:110,mass:1.4,c:'#0a7d4f',k:'elec'},
  {name:'VCU / BMS / IMD',x:700,y:390,z:220,l:190,w:110,h:55,mass:1.0,c:'#0a7d4f',k:'elec'},
  {name:'Dash & steering wheel',x:520,y:0,z:500,l:80,w:260,h:150,mass:1.4,c:'#59a8c9',k:'cock'},
  {name:'Pedal box',x:-310,y:0,z:205,l:170,w:230,h:190,mass:3.5,c:'#59a8c9',k:'cock'},
  {name:'Steering rack',x:-60,y:0,z:150,l:55,w:360,h:55,mass:1.6,c:'#59a8c9',k:'cock'},
];

FS.PRESETS = {
  'fs27-evo': {
    id: 'fs27-evo',
    name: 'FS27-Evo (2027 EV)',
    short: 'FS27-Evo · 2027 EV',
    desc: 'Formula Student Rules 2027 v1.0 electric baseline: 80 kW / 500 A / 600 V DC limits, 185 kg car, 1550 mm WB, 1200/1180 mm track, 16″ slicks, T 3.2/3.15 steel spaceframe, T 8.2 aero package & 3D body.',
    meta: {
      ev: true,
      maxPowerKw: 80,
      maxCurrentA: 500,
      maxVoltageV: 600,
      groundClearanceMm: 35,
      wheelTravelMm: 60,
      jounceMm: 30,
    },
    state: {
      'fs.vehicle': {
        type:'EV', massCar:185, massDriver:75, wheelbase:1550, trackF:1200, trackR:1180,
        cgH:290, frontPct:43.0, tyreD:406, tyreW:190, mu:1.55, rollFront:50
      },
      'fs.chassis': {
        params:{
          fbX:-430, fbW:300, fbH:420, frontBoxW:400, hoopX:460, hoopTopZ:660, hoopW:540,
          sisZ:340, cockpitW:600, mainX:1070, mainTopZ:1150, mainTopW:300, shoulderZ:620,
          rearW:500, rearTopZ:490, floorZ:65
        },
        groupSec: FS.clone(DEF_GROUP_SEC),
        overrides: {},
        custom: null,
        ptMass: 68,
        targetSF: 2,
        cases: FS.clone(DEF_CASES),
      },
      'fs.susp': {
        front: {
          lcaF:[-110,200,80], lcaR:[150,220,75], lcaO:[0,535,105],
          ucaF:[-110,200,295], ucaR:[150,220,295], ucaO:[-10,515,300],
          pushO:[0,515,125], pushI:[150,200,420], tieO:[-65,530,130], tieI:[-110,200,85],
          cp:[0,600,0]
        },
        rear: {
          lcaF:[1470,250,90], lcaR:[1670,230,100], lcaO:[1550,525,110],
          ucaF:[1470,250,295], ucaR:[1670,230,295], ucaO:[1560,505,300],
          pushO:[1550,505,130], pushI:[1670,230,480], tieO:[1620,520,130], tieI:[1670,230,105],
          cp:[1550,590,0]
        },
        links: FS.clone(DEF_SUSP_LINKS),
      },
      'fs.pack': {
        items: FS.clone(FS27_PACK_EV),
        percy: {hx:640, hz:165, back:35, neck:15, px:-275, pz:230},
      },
      'fs.aero': {
        V:60, rho:1.225, units:'mm', fwd:'-x', up:'+z', flip:false, noseAhead:640, groundIt:true,
        ClAbody:-0.85, demo:'fs27-evo',
        wings:{
          front:{on:true, span:1360, x:-840, z:55, gap:280, ep:245, els:[
            {c:270,a:0,m:4,g:0,o:0},
            {c:165,a:9.5,m:4.5,g:14,o:14},
            {c:125,a:19,m:4.5,g:14,o:14}
          ]},
          rear:{on:true, span:1060, x:1340, z:725, gap:0, ep:330, els:[
            {c:300,a:3,m:5,g:0,o:0},
            {c:200,a:18,m:5,g:15,o:18},
            {c:150,a:30,m:5,g:15,o:18}
          ]}
        }
      }
    }
  },
  'classic-cv': {
    id: 'classic-cv',
    name: 'Classic CV Baseline',
    short: 'Classic CV',
    desc: 'Original combustion baseline: 210 kg car, 1550 mm WB, 1240/1210 mm track, 18″ slicks, classic steel spaceframe and aero package.',
    meta: { ev: false },
    state: {
      'fs.vehicle': {
        type:'CV', massCar:210, massDriver:75, wheelbase:1550, trackF:1240, trackR:1210,
        cgH:330, frontPct:43, tyreD:457, tyreW:205, mu:1.5, rollFront:50
      },
      'fs.chassis': {
        params:{
          fbX:-450, fbW:300, fbH:430, frontBoxW:400, hoopX:450, hoopTopZ:660, hoopW:540,
          sisZ:320, cockpitW:600, mainX:1080, mainTopZ:1160, mainTopW:300, shoulderZ:620,
          rearW:500, rearTopZ:520, floorZ:100
        },
        groupSec: FS.clone(DEF_GROUP_SEC),
        overrides: {},
        custom: null,
        ptMass: 60,
        targetSF: 2,
        cases: FS.clone(DEF_CASES),
      },
      'fs.susp': {
        front: {
          lcaF:[-110,200,120], lcaR:[150,220,115], lcaO:[0,550,125],
          ucaF:[-110,200,300], ucaR:[150,220,300], ucaO:[-10,530,330],
          pushO:[0,530,145], pushI:[150,200,430], tieO:[-70,545,150], tieI:[-110,200,110],
          cp:[0,620,0]
        },
        rear: {
          lcaF:[1470,240,140], lcaR:[1670,230,150], lcaO:[1550,530,125],
          ucaF:[1470,240,300], ucaR:[1670,230,300], ucaO:[1560,510,335],
          pushO:[1550,510,150], pushI:[1660,225,500], tieO:[1625,525,140], tieI:[1670,230,130],
          cp:[1550,605,0]
        },
        links: FS.clone(DEF_SUSP_LINKS),
      },
      'fs.pack': {
        items: FS.clone(CLASSIC_PACK_CV),
        percy: {hx:640, hz:190, back:35, neck:15, px:-280, pz:260},
      },
      'fs.aero': {
        V:60, rho:1.15, units:'mm', fwd:'-x', up:'+z', flip:false, noseAhead:650, groundIt:true,
        ClAbody:0, demo:'classic',
        wings:{
          front:{on:true, span:1400, x:-850, z:60, gap:300, ep:240, els:[
            {c:300,a:1,m:5,g:0,o:0},
            {c:180,a:14,m:6,g:12,o:15},
            {c:140,a:28,m:5,g:12,o:15}
          ]},
          rear:{on:true, span:1100, x:1400, z:780, gap:0, ep:300, els:[
            {c:320,a:5,m:7,g:0,o:0},
            {c:220,a:25,m:6,g:14,o:20},
            {c:160,a:38,m:5,g:14,o:20}
          ]}
        }
      }
    }
  }
};

FS.getPresetMeta = ()=>{
  try{
    const p = JSON.parse(localStorage.getItem('fs.preset')||'null');
    if(p && p.base && FS.PRESETS[p.base]) return p;
  }catch(e){}
  return {base:'classic-cv', v:1};
};
FS.setPresetMeta = (base)=>{
  try{localStorage.setItem('fs.preset', JSON.stringify({base, v:1}))}catch(e){}
};

// Seed FS27-Evo ONLY when none of the five design keys exist (brand-new user).
// Existing users who already have saved design keys without fs.preset stay on their saved Classic CV data.
(function seedIfFresh(){
  try{
    const hasAny = FS.DESIGN_KEYS.some(k => localStorage.getItem(k) !== null);
    if(!hasAny){
      const p = FS.PRESETS['fs27-evo'];
      for(const k of FS.DESIGN_KEYS) localStorage.setItem(k, JSON.stringify(p.state[k]));
      FS.setPresetMeta('fs27-evo');
      Object.assign(FS.vehicle, FS.sanitizeVehicle(p.state['fs.vehicle']));
    }
  }catch(e){}
})();

// Snapshot all 5 design keys + preset for Undo
FS.captureDesignSnapshot = ()=>{
  const snap = {preset: FS.getPresetMeta(), data:{}};
  for(const k of FS.DESIGN_KEYS){
    try{const v=localStorage.getItem(k); if(v!==null) snap.data[k]=JSON.parse(v)}catch(e){}
  }
  return snap;
};

FS.restoreDesignSnapshot = (snap)=>{
  if(!snap||!snap.data) return;
  const s = snap.data;
  if(s['fs.vehicle']) Object.assign(FS.vehicle, FS.sanitizeVehicle(s['fs.vehicle']));
  if(FS.loadChassisState) FS.loadChassisState(s['fs.chassis']||null, {silent:true});
  if(FS.loadSuspState) FS.loadSuspState(s['fs.susp']||null, {silent:true});
  if(FS.loadPackState) FS.loadPackState(s['fs.pack']||null, {silent:true});
  if(FS.loadAeroState) FS.loadAeroState(s['fs.aero']||null, {silent:true});
  for(const k of FS.DESIGN_KEYS){
    if(s[k]!==undefined){try{localStorage.setItem(k, JSON.stringify(s[k]))}catch(e){}}
    else {try{localStorage.removeItem(k)}catch(e){}}
  }
  if(snap.preset&&snap.preset.base) FS.setPresetMeta(snap.preset.base);
  FS.emit('car');
};

// Apply a preset cleanly in-place (no page reload, single 'car' event, undoable)
FS.applyPreset = (id, {silent=false}={})=>{
  const p = FS.PRESETS[id];
  if(!p) return false;
  if(!silent && FS.aero && FS.aero.raw && typeof confirm==='function'){
    if(!confirm(`Switch to ${p.name}? Your uploaded STL/OBJ in Wind Tunnel will be cleared.`)){
      if(FS.updateHeaderChip) FS.updateHeaderChip();
      return false;
    }
  }
  const prev = FS.captureDesignSnapshot();
  const s = FS.clone(p.state);
  Object.assign(FS.vehicle, FS.sanitizeVehicle(s['fs.vehicle']));
  if(FS.loadChassisState) FS.loadChassisState(s['fs.chassis'], {silent:true});
  if(FS.loadSuspState) FS.loadSuspState(s['fs.susp'], {silent:true});
  if(FS.loadPackState) FS.loadPackState(s['fs.pack'], {silent:true});
  if(FS.loadAeroState) FS.loadAeroState(s['fs.aero'], {silent:true});
  for(const k of FS.DESIGN_KEYS){
    try{localStorage.setItem(k, JSON.stringify(s[k]))}catch(e){}
  }
  FS.setPresetMeta(id);
  FS.emit('car');
  if(!silent && FS.toast){
    FS.toast(`Loaded ${p.name}`, ()=>{ FS.restoreDesignSnapshot(prev); FS.toast('Restored previous car'); });
  }
  return true;
};
})();
