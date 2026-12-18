// Shared data: materials, tube catalogue, rule constants. Units: E,G in GPa; strengths in MPa; density kg/m3.
window.FS = window.FS || {};
FS.MATERIALS = [
  {id:'ses-steel', name:'Rules baseline steel (SES values)', cat:'Steel', baselineSteel:true, E:200, nu:0.29, rho:7850, Sy:305, Su:365, SyW:180, SuW:300, k:50, cte:12, Tmax:400, cost:1, weld:true,
   note:'Values the SES must use for unalloyed carbon steel tubing (T 3.2.4). Welded values apply at joints.'},
  {id:'s355', name:'Structural steel S355 / E355', cat:'Steel', baselineSteel:true, E:210, nu:0.29, rho:7850, Sy:355, Su:490, SyW:250, SuW:400, k:50, cte:12, Tmax:400, cost:1, weld:true,
   note:'Unalloyed if C, Mn and other elements are within T 3.2.2, otherwise treated as an alternative material.'},
  {id:'4130', name:'AISI 4130 chromoly (normalised)', cat:'Steel', baselineSteel:false, E:205, nu:0.29, rho:7850, Sy:435, Su:670, SyW:300, SuW:450, k:43, cte:12, Tmax:450, cost:2, weld:true,
   note:'Alloyed steel, so an alternative material under T 3.2.2: needs extra documentation and testing (T 3.4).'},
  {id:'al6061', name:'Aluminium 6061-T6', cat:'Aluminium', E:68.9, nu:0.33, rho:2700, Sy:276, Su:310, SyW:110, SuW:165, k:167, cte:23.6, Tmax:150, cost:2, weld:true,
   note:'Welding drops the heat-affected zone to roughly O-temper strength unless the part is re-heat-treated.'},
  {id:'al7075', name:'Aluminium 7075-T6', cat:'Aluminium', E:71.7, nu:0.33, rho:2810, Sy:503, Su:572, SyW:0, SuW:0, k:130, cte:23.4, Tmax:120, cost:3, weld:false,
   note:'Not weldable. Good for machined uprights, rockers and brackets.'},
  {id:'mgaz31', name:'Magnesium AZ31B', cat:'Other metals', E:45, nu:0.35, rho:1770, Sy:200, Su:260, SyW:100, SuW:180, k:96, cte:26, Tmax:120, cost:3, weld:true,
   note:'Light but corrosion and fire concerns; mostly used for wheels centres and housings.'},
  {id:'ti64', name:'Titanium Ti-6Al-4V', cat:'Other metals', E:114, nu:0.34, rho:4430, Sy:880, Su:950, SyW:800, SuW:900, k:6.7, cte:8.6, Tmax:350, cost:5, weld:true,
   note:'Needs inert-gas back-purging to weld. Used for exhaust parts, fasteners and highly loaded small parts.'},
  {id:'cfrp-qi', name:'CFRP quasi-isotropic laminate', cat:'Composite', E:50, nu:0.3, rho:1550, Sy:350, Su:450, SyW:0, SuW:0, k:5, cte:2, Tmax:120, cost:4, weld:false,
   note:'Typical design allowables for a T300-class/epoxy QI layup. Bonded joints need the 50 % reduction of T 3.2.8.'},
  {id:'cfrp-tube', name:'CFRP tube (mostly 0° plies)', cat:'Composite', E:100, nu:0.3, rho:1550, Sy:600, Su:900, SyW:0, SuW:0, k:7, cte:0.5, Tmax:120, cost:4, weld:false,
   note:'Roll-wrapped or pultruded tube. Good for wishbones and pushrods with bonded inserts.'},
  {id:'gfrp', name:'GFRP (E-glass/epoxy, QI)', cat:'Composite', E:20, nu:0.3, rho:1900, Sy:200, Su:250, SyW:0, SuW:0, k:0.4, cte:12, Tmax:110, cost:2, weld:false,
   note:'Cheaper and more forgiving than carbon. Common for first bodywork and seats.'},
  {id:'aramid', name:'Aramid (Kevlar 49)/epoxy', cat:'Composite', E:30, nu:0.3, rho:1380, Sy:250, Su:400, SyW:0, SuW:0, k:0.3, cte:-2, Tmax:150, cost:4, weld:false,
   note:'Weak in compression but excellent impact and abrasion resistance. Used in skid plates and anti-intrusion layers.'},
  {id:'pa12', name:'PA12 nylon (SLS printed)', cat:'Plastic', E:1.7, nu:0.4, rho:1010, Sy:48, Su:48, SyW:0, SuW:0, k:0.25, cte:100, Tmax:80, cost:2, weld:false,
   note:'Intake plenums (rated for fuel vapour), ducts, housings.'},
  {id:'pa6gf', name:'PA6-GF30 glass-filled nylon', cat:'Plastic', E:9, nu:0.38, rho:1360, Sy:160, Su:160, SyW:0, SuW:0, k:0.3, cte:30, Tmax:130, cost:2, weld:false,
   note:'Stiff injection-moulding grade. Properties fall when it absorbs moisture.'},
  {id:'abs', name:'ABS (printed or moulded)', cat:'Plastic', E:2.2, nu:0.38, rho:1050, Sy:40, Su:40, SyW:0, SuW:0, k:0.17, cte:90, Tmax:80, cost:1, weld:false,
   note:'Prototype parts, enclosures and wind-tunnel models.'},
  {id:'pc', name:'Polycarbonate', cat:'Plastic', E:2.3, nu:0.38, rho:1200, Sy:62, Su:65, SyW:0, SuW:0, k:0.2, cte:65, Tmax:115, cost:1, weld:false,
   note:'Impact resistant. Used for visors and dash covers.'},
  {id:'peek', name:'PEEK', cat:'Plastic', E:3.6, nu:0.4, rho:1300, Sy:100, Su:100, SyW:0, SuW:0, k:0.25, cte:47, Tmax:250, cost:5, weld:false,
   note:'High-temperature plastic for parts near the engine or brakes.'},
];
FS.TUBE_OD = [15.88,19.05,22.23,25.4,28.58,31.75,34.93,38.1];
FS.TUBE_T  = [0.89,1.25,1.65,2.11,2.41,3.05];
// Table 2 of T 3.2.1 (steel tubing). wall mm, area mm2, I mm4
FS.RULE_MIN = {
  mainHoop:{t:2.0,A:173,I:11320,label:'Main hoop / shoulder bar'},
  frontHoop:{t:2.0,A:173,I:11320,label:'Front hoop'},
  hoopBracing:{t:1.2,A:119,I:8509,label:'Roll hoop bracing'},
  sideImpact:{t:1.2,A:119,I:8509,label:'Side impact structure'},
  bulkhead:{t:1.2,A:119,I:8509,label:'Front bulkhead'},
  bulkheadSupport:{t:1.2,A:91,I:6695,label:'Front bulkhead support'},
  braceSupport:{t:1.2,A:91,I:6695,label:'Main hoop bracing support'},
  floor:{t:0,A:0,I:0,label:'Floor / cockpit (non-primary)'},
  rear:{t:0,A:0,I:0,label:'Rear frame (non-primary)'},
  frontBox:{t:0,A:0,I:0,label:'Front box triangulation'},
};
FS.GROUP_COLORS = {mainHoop:'#d7261e',frontHoop:'#e86a1c',hoopBracing:'#c49a00',sideImpact:'#0a7d4f',bulkhead:'#1f5fd1',bulkheadSupport:'#4c86e8',braceSupport:'#8a5cd6',floor:'#6c7380',rear:'#8b9099',frontBox:'#59a8c9'};
FS.tube = (D,t)=>{const d=D-2*t;const A=Math.PI/4*(D*D-d*d);const I=Math.PI/64*(D**4-d**4);return {D,t,A,I,J:2*I,Z:I/(D/2)}};
FS.mat = id => FS.allMaterials().find(m=>m.id===id) || FS.MATERIALS[0];
FS.allMaterials = ()=> FS.MATERIALS.concat(FS.customMaterials||[]);
FS.DESIGN_KEYS = ['fs.vehicle','fs.chassis','fs.susp','fs.pack','fs.aero'];
FS.clone = o => JSON.parse(JSON.stringify(o));
FS.safeHex = (c, fallback='#6c7380') => /^#[0-9a-fA-F]{3,8}$/.test(String(c||'')) ? String(c) : fallback;
FS.clampNum = (v, min, max, fallback) => {
  const n = typeof v === 'number' ? v : parseFloat(v);
  if(!Number.isFinite(n)) return fallback;
  if(min != null && n < min) return min;
  if(max != null && n > max) return max;
  return n;
};
// Validate a numeric input element: restores fallback and marks inline error if invalid.
FS.readNumber = (el, {min=-Infinity, max=Infinity, integer=false, fallback=0, label=''}={}) => {
  const raw = String(el.value ?? '').trim();
  let v = raw === '' ? NaN : Number(raw);
  let err = '';
  if(!Number.isFinite(v)) err = 'Enter a valid number';
  else if(integer && !Number.isInteger(v)) err = 'Must be a whole number';
  else if(v < min) err = `Must be ≥ ${min}`;
  else if(v > max) err = `Must be ≤ ${max}`;
  if(err){
    el.setAttribute('aria-invalid','true');
    el.title = (label ? label + ': ' : '') + err;
    el.value = String(fallback);
    return {ok:false, value:fallback, err};
  }
  el.removeAttribute('aria-invalid');
  el.title = '';
  return {ok:true, value:v, err:''};
};

FS.sanitizeCustomMaterial = (m)=>{
  if(!m||typeof m!=='object') return null;
  const E=Number(m.E), rho=Number(m.rho), Sy=Number(m.Sy);
  if(!(Number.isFinite(E)&&E>0&&E<=2000&&Number.isFinite(rho)&&rho>0&&rho<=30000&&Number.isFinite(Sy)&&Sy>0&&Sy<=10000)) return null;
  const SyW=FS.clampNum(m.SyW,0,10000,0);
  const Tmax=FS.clampNum(m.Tmax,-200,3000,100);
  return {
    id:String(m.id||'c'+Math.random().toString(36).slice(2,8)).slice(0,64),
    custom:true,
    baselineSteel:false,
    name:String(m.name||'Custom material').slice(0,80),
    cat:['Steel','Aluminium','Other metals','Composite','Plastic'].includes(m.cat)?m.cat:'Other metals',
    E, nu:FS.clampNum(m.nu,0,0.49,0.3), rho, Sy, Su:FS.clampNum(m.Su,0.1,12000,Sy),
    SyW, SuW:FS.clampNum(m.SuW,0,12000,SyW), Tmax, weld:SyW>0,
    note:String(m.note||'Custom').slice(0,240),
  };
};
try{
  const rawM=JSON.parse(localStorage.getItem('fs.customMaterials')||'[]');
  FS.customMaterials=Array.isArray(rawM)?rawM.map(FS.sanitizeCustomMaterial).filter(Boolean):[];
}catch(e){FS.customMaterials=[]}
FS.saveCustomMaterials = ()=>{try{localStorage.setItem('fs.customMaterials',JSON.stringify(FS.customMaterials))}catch(e){}};

// Shared vehicle parameters (mm, kg, g)
FS.defaultVehicle = ()=>({type:'CV', massCar:210, massDriver:75, wheelbase:1550, trackF:1240, trackR:1210, cgH:330, frontPct:43,
  tyreD:457, tyreW:205, mu:1.5, rollFront:50});
FS.sanitizeVehicle = (raw)=>{
  const d = FS.defaultVehicle();
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    type: s.type === 'EV' ? 'EV' : 'CV',
    massCar: FS.clampNum(s.massCar, 60, 600, d.massCar),
    massDriver: FS.clampNum(s.massDriver, 30, 150, d.massDriver),
    wheelbase: FS.clampNum(s.wheelbase, 1000, 3000, d.wheelbase),
    trackF: FS.clampNum(s.trackF, 700, 2000, d.trackF),
    trackR: FS.clampNum(s.trackR, 700, 2000, d.trackR),
    cgH: FS.clampNum(s.cgH, 50, 1200, d.cgH),
    frontPct: FS.clampNum(s.frontPct, 10, 90, d.frontPct),
    tyreD: FS.clampNum(s.tyreD, 250, 800, d.tyreD),
    tyreW: FS.clampNum(s.tyreW, 80, 400, d.tyreW),
    mu: FS.clampNum(s.mu, 0.2, 3.5, d.mu),
    rollFront: FS.clampNum(s.rollFront, 5, 95, d.rollFront),
  };
};
FS.vehicle = FS.defaultVehicle();
try{const sv=JSON.parse(localStorage.getItem('fs.vehicle')||'null');if(sv)Object.assign(FS.vehicle, FS.sanitizeVehicle(sv))}catch(e){}
FS.saveVehicle = ()=>{try{localStorage.setItem('fs.vehicle',JSON.stringify(FS.vehicle))}catch(e){}};
FS.esc = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
FS.fmt = (v,d=0)=>Number.isFinite(v)?v.toLocaleString('en-GB',{minimumFractionDigits:d,maximumFractionDigits:d}):'–';
FS.heat = u=>{ // 0..1+ -> blue..green..yellow..red
  const t=Math.max(0,Math.min(1,u));const stops=[[0,[45,90,200]],[0.35,[30,170,110]],[0.6,[235,200,30]],[0.8,[240,120,20]],[1,[215,30,30]]];
  for(let i=1;i<stops.length;i++){if(t<=stops[i][0]){const [a,ca]=stops[i-1],[b,cb]=stops[i];const f=(t-a)/(b-a);return ca.map((c,j)=>Math.round(c+(cb[j]-c)*f))}}
  return [215,30,30]};
FS.heatCss = u=>`rgb(${FS.heat(u).join(',')})`;
