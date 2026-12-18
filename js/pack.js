// Packaging section: drag components in side/top views, clash + Percy checks, CG.
(function(){
const LS='fs.pack';
const presets={
 CV:[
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
 ],
 EV:[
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
 ]};

function sanitizeItem(it){
  return {
    name:String(it?.name||'Part').slice(0,80),
    x:FS.clampNum(it?.x,-1500,3000,900),
    y:FS.clampNum(it?.y,-1200,1200,0),
    z:FS.clampNum(it?.z,0,1600,300),
    l:FS.clampNum(it?.l,10,2000,150),
    w:FS.clampNum(it?.w,10,2000,150),
    h:FS.clampNum(it?.h,10,2000,100),
    mass:FS.clampNum(it?.mass,0,300,1),
    c:FS.safeHex(it?.c,'#6c7380'),
    k:String(it?.k||'misc')
  };
}
const defPercy=()=>({hx:640,hz:190,back:35,neck:15,px:-280,pz:260});
const st=FS.pack={items:[],percy:defPercy(),sel:-1};
function applyPackData(target, raw){
  if(raw&&typeof raw==='object'&&Array.isArray(raw.items)){
    // Empty saved array [] is valid (fixes B8!)
    target.items=raw.items.map(sanitizeItem);
  } else {
    target.items=presets[FS.vehicle.type==='EV'?'EV':'CV'].map(o=>({...o}));
  }
  const dp=defPercy();
  const rp=raw&&typeof raw.percy==='object'&&raw.percy?raw.percy:{};
  target.percy={
    hx:FS.clampNum(rp.hx,-500,2000,dp.hx),
    hz:FS.clampNum(rp.hz,50,1200,dp.hz),
    back:FS.clampNum(rp.back,0,75,dp.back),
    neck:FS.clampNum(rp.neck,-30,45,dp.neck),
    px:FS.clampNum(rp.px,-1200,800,dp.px),
    pz:FS.clampNum(rp.pz,30,1000,dp.pz),
  };
  target.sel=-1;
}
try{const s=JSON.parse(localStorage.getItem(LS)||'null');applyPackData(st,s)}catch(e){applyPackData(st,null)}
const save=()=>{try{localStorage.setItem(LS,JSON.stringify({items:st.items,percy:st.percy}))}catch(e){}};

function percyGeo(){
  const p=st.percy, a=p.back*Math.PI/180, b=(p.back-p.neck)*Math.PI/180;
  const hip=[p.hx,p.hz], sh=[p.hx+490*Math.sin(a),p.hz+490*Math.cos(a)], head=[sh[0]+280*Math.sin(b),sh[1]+280*Math.cos(b)];
  return {hip,sh,head};
}
function frameNodes(){
  try{
    const c=FS.chassis;
    return c.custom
      ? {nodes:c.custom.nodes,members:c.custom.members,idx:Object.fromEntries(c.custom.nodes.map((n,i)=>[n.id,i]))}
      : FS.buildFrame(c.params,FS.vehicle);
  }catch(e){return null}
}
// Signed distance below the line through a and b (positive on protected side BELOW line, negative ABOVE line — fixes A4!)
function signedBelowLine(p, a, b){
  let p1=a, p2=b;
  if(p1[0]>p2[0]){p1=b;p2=a}
  const dx=p2[0]-p1[0], dz=p2[1]-p1[1];
  const len=Math.hypot(dx,dz)||1;
  return ((p[0]-p1[0])*dz - (p[1]-p1[1])*dx)/len;
}
FS.packSignedBelowLine = signedBelowLine;

function checks(){
  const out=[]; const fr=frameNodes(); const g=percyGeo(); const p=st.percy;
  const pd=Math.hypot(g.hip[0]-p.px,g.hip[1]-p.pz);
  out.push({ok:pd>=915,t:`Hip circle to pedal face ${pd.toFixed(0)} mm, min 915 mm (T 4.3.4)`});
  if(fr){
    const n=id=>fr.idx[id]!==undefined?fr.nodes[fr.idx[id]].x:null;
    const mh=n('MH.upL'),fh=n('FH.upL'),br=n('R1.upL');
    if(mh&&fh){
      const d=signedBelowLine(g.head,[mh[0],mh[2]+12],[fh[0],fh[2]+12])-150;
      out.push({ok:d>=50,t:`Helmet clearance below main–front hoop line ${d.toFixed(0)} mm, min 50 mm (T 4.3.1)`});
    } else {
      out.push({ok:true,note:true,t:'Not checked: main/front hoop nodes not identified in custom frame.'});
    }
    if(mh&&br&&br[0]>mh[0]){
      const d=signedBelowLine(g.head,[mh[0],mh[2]+12],[br[0],br[2]])-150;
      out.push({ok:d>=50,t:`Helmet clearance below main hoop–brace line ${d.toFixed(0)} mm, min 50 mm (T 4.3.1)`});
    }
    if(mh&&g.head[0]+150>mh[0]+12&&br&&br[0]<mh[0]){
      out.push({ok:false,t:'Helmet is behind the main hoop while bracing goes forward (T 4.3.1)'});
    }
  }
  st.items.forEach(it=>{
    const bottom=it.z-it.h/2;
    if(bottom<30) out.push({ok:false,t:`${it.name}: bottom is ${bottom.toFixed(0)} mm above ground, min 30 mm (T 2.2.1)`});
  });
  const bb=it=>[it.x-it.l/2,it.x+it.l/2,it.y-it.w/2,it.y+it.w/2,it.z-it.h/2,it.z+it.h/2];
  const clashes=new Set();
  for(let i=0;i<st.items.length;i++)for(let j=i+1;j<st.items.length;j++){
    const a=bb(st.items[i]),b=bb(st.items[j]);
    if(a[0]<b[1]&&b[0]<a[1]&&a[2]<b[3]&&b[2]<a[3]&&a[4]<b[5]&&b[4]<a[5]){
      clashes.add(i); clashes.add(j);
      out.push({ok:false,t:`${st.items[i].name} overlaps ${st.items[j].name}`});
    }
  }
  let dx0=g.hip[0]-100,dx1=g.head[0]+150;
  const mhx=fr&&fr.idx['MH.loL']!==undefined?fr.nodes[fr.idx['MH.loL']].x[0]:null;
  if(mhx!==null)dx1=Math.min(dx1,mhx-15);
  const drv={x:(dx0+dx1)/2,y:0,z:(g.hip[1]+g.head[1])/2,l:Math.max(50,dx1-dx0),w:360,h:Math.abs(g.head[1]-g.hip[1])+250};
  st.items.forEach((it,i)=>{
    if(it.k==='cock')return;
    const a=bb(it),b=bb(drv);
    if(a[0]<b[1]&&b[0]<a[1]&&a[2]<b[3]&&b[2]<a[3]&&a[4]<b[5]&&b[4]<a[5]){
      clashes.add(i); out.push({ok:false,t:`${it.name} sits inside the driver's space`});
    }
  });
  if(fr){
    st.items.forEach((it,i)=>{
      const b=bb(it); let hit=0;
      fr.members.forEach(m=>{
        const a=fr.nodes[m.n1].x, c=fr.nodes[m.n2].x;
        for(let s=0;s<=16;s++){
          const t=s/16, x=a[0]+(c[0]-a[0])*t, y=a[1]+(c[1]-a[1])*t, z=a[2]+(c[2]-a[2])*t;
          if(x>b[0]+13&&x<b[1]-13&&y>b[2]+13&&y<b[3]-13&&z>b[4]+13&&z<b[5]-13){hit++;break}
        }
      });
      if(hit){clashes.add(i);out.push({ok:false,t:`${it.name} is crossed by ${hit} frame tube(s)`})}
    });
  }
  if(FS.vehicle.type==='CV'){
    const ft=st.items.find(i=>/fuel/i.test(i.name));
    const mh=fr&&fr.idx['MH.loL']!==undefined?fr.nodes[fr.idx['MH.loL']].x[0]:null;
    if(ft&&mh!==null) out.push({ok:ft.x-ft.l/2>mh-20,t:`Fuel tank ${ft.x-ft.l/2>mh-20?'is':'is not'} behind the main hoop; firewall required (T 4.8.1)`});
  } else {
    const ts=st.items.find(i=>/accum|tsac/i.test(i.name));
    const mh=fr&&fr.idx['MH.loL']!==undefined?fr.nodes[fr.idx['MH.loL']].x[0]:null;
    if(ts&&mh!==null) out.push({ok:ts.x-ts.l/2>mh-10,t:`Accumulator (TSAC) ${ts.x-ts.l/2>mh-10?'is':'is not'} behind main hoop with firewall separation (T 4.8 / EV 5)`});
  }
  const c=cg();
  if(c.overMass>0.5) out.push({ok:false,warn:true,t:`Listed parts + frame + wheels (${FS.fmt(c.listed,1)} kg) exceed Car setup mass (${FS.vehicle.massCar} kg) by ${FS.fmt(c.overMass,1)} kg.`});
  return {out,clashes,drv};
}

function cg(){
  const v=FS.vehicle; let m=0,mx=0,mz=0;
  const add=(mass,x,z)=>{m+=mass;mx+=mass*x;mz+=mass*z};
  st.items.forEach(it=>add(+it.mass||0,it.x,it.z));
  const g=percyGeo();
  add(v.massDriver,(g.hip[0]*2+g.sh[0])/3,(g.hip[1]*2+g.sh[1])/3+40);
  const R=v.tyreD/2; add(24,0,R); add(24,v.wheelbase,R);
  // Use actual calculated chassis frame mass instead of hardcoded 0.9 kg/m (fixes B4!)
  const cm=FS.chassisMass?FS.chassisMass():{mass:32,x:700,z:300};
  if(cm.mass>0) add(cm.mass,cm.x,cm.z);
  const listed=m-v.massDriver;
  const other=Math.max(0,v.massCar-listed);
  const overMass=Math.max(0,listed-v.massCar);
  if(other>0) add(other,cm.x,cm.z+30);
  return {m,x:mx/m,z:mz/m,front:100*(1-(mx/m)/v.wheelbase),listed,other,overMass,frameMass:cm.mass};
}
FS.packCalc={checks,cg,percyGeo,signedBelowLine};

let drag=null, dragRaf=0, packRo=null;
function views(){
  const fr=frameNodes(); const {clashes,drv}=checks(); const g=percyGeo(); const v=FS.vehicle; const c=cg();
  for(const [id,ax2] of [['pk-side','z'],['pk-top','y']]){
    const svg=document.getElementById(id); if(!svg) continue;
    const W=svg.clientWidth||500, H=svg.clientHeight||300;
    const x0=-800,x1=v.wheelbase+700, y0=ax2==='z'?-40:-Math.max(v.trackF,v.trackR)/2-200, y1=ax2==='z'?1300:Math.max(v.trackF,v.trackR)/2+200;
    const sc=Math.min(W/(x1-x0),H/(y1-y0)); const ox=(W-(x1-x0)*sc)/2, oy=(H-(y1-y0)*sc)/2;
    const X=x=>ox+(x-x0)*sc;
    // Top view: front is left (-x), so left side (+y) is UP in plan view (screen top = +y? Wait: facing left (-x), left side of car is DOWN (+y -> screen down)!)
    // Keep right-handed plan view (looking from +z down onto x-right, y-down): Y(y) = oy + (y - y0)*sc for top view (fixes A9!).
    const Y=ax2==='z' ? (z=>H-oy-(z-y0)*sc) : (y=>oy+(y-y0)*sc);
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
    svg._map={sc,X,Y,x0,y0,ox,oy,H,ax2};
    let s=''; const R=v.tyreD/2;
    if(ax2==='z'){
      s+=`<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="currentColor" stroke-opacity=".5"/><line x1="0" x2="${W}" y1="${Y(30)}" y2="${Y(30)}" stroke="#d7261e" stroke-opacity=".5" stroke-dasharray="4 4"/>`;
      for(const x of [0,v.wheelbase])s+=`<circle cx="${X(x)}" cy="${Y(R)}" r="${R*sc}" fill="#888" fill-opacity=".18" stroke="#888"/>`;
    } else {
      for(const [x,t] of [[0,v.trackF],[v.wheelbase,v.trackR]])for(const sd of [1,-1]){
        const yTop=Math.min(Y(sd*t/2-v.tyreW/2),Y(sd*t/2+v.tyreW/2));
        s+=`<rect x="${X(x-R)}" y="${yTop}" width="${2*R*sc}" height="${v.tyreW*sc}" fill="#888" fill-opacity=".18" stroke="#888" rx="3"/>`;
      }
      s+=`<text x="8" y="16" font-size="11" fill="currentColor" opacity=".55">Right (−y)</text><text x="8" y="${H-8}" font-size="11" fill="currentColor" opacity=".55">Left (+y)</text>`;
    }
    if(fr){fr.members.forEach(m=>{
      const a=fr.nodes[m.n1].x, b=fr.nodes[m.n2].x; const j=ax2==='z'?2:1;
      if(ax2==='z'&&(a[1]<-1||b[1]<-1))return;
      s+=`<line x1="${X(a[0])}" y1="${Y(a[j])}" x2="${X(b[0])}" y2="${Y(b[j])}" stroke="${FS.GROUP_COLORS[m.g]}" stroke-width="2" stroke-opacity=".75"/>`;
    })}
    if(ax2==='z'){
      const circ=(p,r)=>`<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="${r*sc}" fill="#ffb400" fill-opacity=".35" stroke="#9a6b00" stroke-width="1.5"/>`;
      s+=`<g data-drag="percy" style="cursor:move">${circ(g.hip,100)}${circ(g.sh,100)}${circ(g.head,150)}<line x1="${X(g.hip[0])}" y1="${Y(g.hip[1])}" x2="${X(g.sh[0])}" y2="${Y(g.sh[1])}" stroke="#9a6b00" stroke-width="2"/><line x1="${X(g.sh[0])}" y1="${Y(g.sh[1])}" x2="${X(g.head[0])}" y2="${Y(g.head[1])}" stroke="#9a6b00" stroke-width="2"/></g>`;
      s+=`<g data-drag="pedal" style="cursor:move"><line x1="${X(st.percy.px)}" y1="${Y(st.percy.pz-80)}" x2="${X(st.percy.px)}" y2="${Y(st.percy.pz+80)}" stroke="#9a6b00" stroke-width="5"/><circle cx="${X(st.percy.px)}" cy="${Y(st.percy.pz)}" r="9" fill="#ffb400" fill-opacity=".01"/></g>`;
      if(fr){
        const n=id=>fr.idx[id]!==undefined?fr.nodes[fr.idx[id]].x:null;
        const mh=n('MH.upL'),fh=n('FH.upL'),br=n('R1.upL');
        if(mh&&fh){const ext=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[2]+(b[2]-a[2])*k];const p1=ext(mh,fh,-0.2),p2=ext(mh,fh,1.1);s+=`<line x1="${X(p1[0])}" y1="${Y(p1[1])}" x2="${X(p2[0])}" y2="${Y(p2[1])}" stroke="#d7261e" stroke-dasharray="5 4"/>`}
        if(mh&&br)s+=`<line x1="${X(mh[0])}" y1="${Y(mh[2])}" x2="${X(br[0])}" y2="${Y(br[2])}" stroke="#d7261e" stroke-dasharray="5 4"/>`;
      }
      s+=`<g><circle cx="${X(c.x)}" cy="${Y(c.z)}" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M${X(c.x)-9} ${Y(c.z)}h18M${X(c.x)} ${Y(c.z)-9}v18" stroke="currentColor" stroke-width="2"/><text x="${X(c.x)+12}" y="${Y(c.z)-10}" font-size="12" fill="currentColor">CG</text></g>`;
    } else {
      const yTop=Math.min(Y(-drv.w/2),Y(drv.w/2));
      s+=`<rect x="${X(drv.x-drv.l/2)}" y="${yTop}" width="${drv.l*sc}" height="${drv.w*sc}" fill="#ffb400" fill-opacity=".25" stroke="#9a6b00" rx="8"/><text x="${X(drv.x)}" y="${Y(0)+4}" font-size="12" text-anchor="middle" fill="currentColor">Driver</text>`;
    }
    st.items.forEach((it,i)=>{
      const col=FS.safeHex(it.c,'#6c7380');
      const yy=ax2==='z'?it.z:it.y, hh=ax2==='z'?it.h:it.w; const bad=clashes.has(i);
      const yRect=Math.min(Y(yy-hh/2),Y(yy+hh/2));
      s+=`<g data-drag="${i}" style="cursor:move"><rect x="${X(it.x-it.l/2)}" y="${yRect}" width="${it.l*sc}" height="${hh*sc}" fill="${col}" fill-opacity="${i===st.sel?.55:.32}" stroke="${bad?'#d7261e':col}" stroke-width="${bad||i===st.sel?3:1.5}" ${bad?'stroke-dasharray="6 3"':''} rx="3"/>${it.l*sc>60&&hh*sc>16?`<text x="${X(it.x)}" y="${Y(yy)+4}" font-size="11" text-anchor="middle" fill="currentColor" pointer-events="none">${FS.esc(it.name.split(/[ (\/]/)[0])}</text>`:''}</g>`;
    });
    svg.innerHTML=s;
  }
}
function list(){
  const h=document.getElementById('pk-list'); if(!h) return;
  h.innerHTML=`<table class="stack"><thead><tr><th>Part</th><th>x</th><th>y</th><th>z</th><th>L</th><th>W</th><th>H</th><th>kg</th><th></th></tr></thead><tbody>${st.items.map((it,i)=>`<tr ${i===st.sel?'style="background:var(--panel)"':''}><td><input aria-label="Part ${i+1} name" data-i="${i}" data-k="name" value="${FS.esc(it.name)}" style="min-width:150px"></td>${['x','y','z','l','w','h','mass'].map(k=>`<td><input aria-label="${FS.esc(it.name)} ${k}" data-i="${i}" data-k="${k}" type="number" step="${k==='mass'?0.1:5}" ${k==='l'||k==='w'||k==='h'?'min="10"':k==='mass'?'min="0"':''} value="${Math.round(it[k]*10)/10}" style="width:72px;min-height:36px;padding:3px 5px"></td>`).join('')}<td><button class="btn small" data-del="${i}" type="button" aria-label="Remove ${FS.esc(it.name)}">Remove</button></td></tr>`).join('')||'<tr><td colspan="9" class="note">No parts listed. Add a part or load a CV/EV layout.</td></tr>'}</tbody></table>`;
}
function updateReadouts(){
  const kpiEl=document.getElementById('pk-kpis'), chkEl=document.getElementById('pk-checks');
  if(!kpiEl||!chkEl) return;
  const {out}=checks(); const c=cg(); const v=FS.vehicle;
  chkEl.innerHTML=out.map(x=>`<li><span class="tag ${x.note?'warn':x.ok?'ok':x.warn?'warn':'bad'}">${x.note?'Note':x.ok?'Pass':x.warn?'Warn':'Fix'}</span><span>${FS.esc(x.t)}</span></li>`).join('')||'<li>No checks.</li>';
  kpiEl.innerHTML=[
    {v:FS.fmt(c.front,1)+' %',l:`Front axle weight (setup: ${v.frontPct} %)`},
    {v:FS.fmt(c.z,0)+' mm',l:`CG height with driver (setup: ${v.cgH} mm)`},
    {v:FS.fmt(c.m,0)+' kg',l:`Total with driver (frame ${FS.fmt(c.frameMass,1)} kg)`},
    {v:c.overMass>0.5?'+'+FS.fmt(c.overMass,1)+' kg over':FS.fmt(c.other,0)+' kg',l:c.overMass>0.5?'Listed parts exceed Car setup mass':'Unlisted car mass spread on frame',c:c.overMass>0.5?'warn':''}
  ].map(k=>`<div class="kpi ${k.c||''}"><div class="v">${k.v}</div><div class="l">${k.l}</div></div>`).join('');
}
function refresh(){
  views();
  updateReadouts();
  save();
}
function ui(){
  const h=document.getElementById('packApp'); if(!h) return;
  if(packRo){packRo.disconnect();packRo=null}
  const p=st.percy;
  h.innerHTML=`<div class="pack-views"><div class="card"><h3>Side view</h3><svg id="pk-side" class="pack-stage" style="width:100%;touch-action:none" role="img" aria-label="Side view of the car with draggable parts"></svg></div><div class="card"><h3>Top view</h3><svg id="pk-top" class="pack-stage" style="width:100%;touch-action:none" role="img" aria-label="Top view of the car with draggable parts"></svg></div></div>
  <div class="kpis" id="pk-kpis"></div>
  <div class="pack-tool"><div class="card"><h3>Parts</h3><p class="note">Centre position and size in mm (x rearward from front axle, y left, z up). Drag in the views or edit numbers.</p><div class="scroll" id="pk-list"></div>
   <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px"><button class="btn" id="pk-add" type="button">Add part</button><button class="btn" id="pk-cv" type="button">Load CV layout</button><button class="btn" id="pk-ev" type="button">Load EV layout</button><button class="btn primary" id="pk-cg" type="button">Send CG to car setup</button></div></div>
   <div class="ctrl">
    <details open><summary>Driver template (Percy) <span class="tip" tabindex="0" data-tip="Percy 95th-percentile male template (FS Rules T 4.3): 200 mm hip & shoulder circles 490 mm apart, 300 mm helmet circle 280 mm from shoulders.">?</span></summary><div class="ctrl-body">
     ${FS.num('pk-hx','Hip circle x',p.hx,5)}${FS.num('pk-hz','Hip circle z',p.hz,5)}${FS.num('pk-back','Seat back angle (°)',p.back,1)}${FS.num('pk-neck','Head forward (°)',p.neck,1)}${FS.num('pk-px','Pedal face x',p.px,5)}${FS.num('pk-pz','Pedal face z',p.pz,5)}
     <p class="note">Drag the yellow Percy figure or pedal line in the side view.</p>
    </div></details>
    <h3>Checks</h3><ul class="checks" id="pk-checks"></ul></div></div>`;
  list();
  for(const k of ['hx','hz','back','neck','px','pz']){
    document.getElementById('pk-'+k).onchange=e=>{
      const r=FS.readNumber(e.target,{min:-1200,max:2000,fallback:st.percy[k],label:`Percy ${k}`});
      if(r.ok){st.percy[k]=r.value;refresh()}
    };
  }
  document.getElementById('pk-list').addEventListener('change',e=>{
    const i=e.target.dataset.i; if(i===undefined)return;
    const k=e.target.dataset.k;
    if(k==='name'){st.items[i].name=e.target.value.trim()||'Part';refresh();return}
    const min=(k==='l'||k==='w'||k==='h')?10:k==='mass'?0:-2000;
    const r=FS.readNumber(e.target,{min,max:3000,fallback:st.items[i][k],label:`${st.items[i].name} ${k}`});
    if(r.ok){st.items[i][k]=r.value;refresh()}
  });
  document.getElementById('pk-list').addEventListener('click',e=>{
    const d=e.target.dataset.del;
    if(d!==undefined){
      const prev=FS.clone(st.items);
      const removed=st.items.splice(+d,1)[0]; st.sel=-1; list(); refresh();
      if(FS.toast) FS.toast(`Removed ${removed.name}`,()=>{st.items=prev;list();refresh()});
    }
  });
  document.getElementById('pk-add').onclick=()=>{st.items.push({name:'New part',x:900,y:0,z:300,l:200,w:150,h:100,mass:1,c:'#6c7380',k:'misc'});st.sel=st.items.length-1;list();refresh()};
  document.getElementById('pk-cv').onclick=()=>{
    const prev=FS.clone(st.items);
    st.items=presets.CV.map(o=>({...o})); st.sel=-1; list(); refresh();
    if(FS.toast) FS.toast('Loaded CV parts layout',()=>{st.items=prev;st.sel=-1;list();refresh()});
  };
  document.getElementById('pk-ev').onclick=()=>{
    const prev=FS.clone(st.items);
    st.items=presets.EV.map(o=>({...o})); st.sel=-1; list(); refresh();
    if(FS.toast) FS.toast('Loaded EV parts layout',()=>{st.items=prev;st.sel=-1;list();refresh()});
  };
  document.getElementById('pk-cg').onclick=()=>{
    const c=cg();
    FS.vehicle.frontPct=Math.round(c.front*10)/10;
    FS.vehicle.cgH=Math.round(c.z);
    FS.saveVehicle(); FS.emit('vehicle'); refresh();
    if(FS.toast) FS.toast(`Car setup updated: CG ${FS.vehicle.cgH} mm, ${FS.vehicle.frontPct} % front`);
  };

  // Drag handling with live checks/KPIs (B9) and pointercancel/lostpointercapture (E7)
  const finishDrag=()=>{if(!drag)return; drag=null; list(); ui_sync(); refresh()};
  for(const id of ['pk-side','pk-top']){
    const svg=document.getElementById(id);
    svg.addEventListener('pointerdown',e=>{
      if(e.button!==0) return;
      const g=e.target.closest('[data-drag]'); if(!g)return;
      const m=svg._map; const r=svg.getBoundingClientRect(); const k=g.dataset.drag;
      drag={id,k,sx:e.clientX,sy:e.clientY,sc:m.sc*r.width/(svg.viewBox.baseVal.width||r.width),orig:k==='percy'||k==='pedal'?{...st.percy}:{...st.items[+k]}};
      if(!isNaN(+k)){st.sel=+k;list()}
      try{svg.setPointerCapture(e.pointerId)}catch(_){}
    });
    svg.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==id)return;
      const dx=(e.clientX-drag.sx)/drag.sc;
      const dy=(id==='pk-side'?-(e.clientY-drag.sy):(e.clientY-drag.sy))/drag.sc;
      const o=drag.orig; const r5=v=>Math.round(v/5)*5;
      if(drag.k==='percy'){st.percy.hx=r5(o.hx+dx);st.percy.hz=Math.max(50,r5(o.hz+dy))}
      else if(drag.k==='pedal'){st.percy.px=r5(o.px+dx);st.percy.pz=Math.max(30,r5(o.pz+dy))}
      else{const it=st.items[+drag.k];it.x=r5(o.x+dx);if(id==='pk-side')it.z=Math.max(0,r5(o.z+dy));else it.y=r5(o.y+dy)}
      if(!dragRaf) dragRaf=requestAnimationFrame(()=>{dragRaf=0;views();updateReadouts()});
    });
    svg.addEventListener('pointerup',finishDrag);
    svg.addEventListener('pointercancel',finishDrag);
    svg.addEventListener('lostpointercapture',finishDrag);
  }
  packRo=new ResizeObserver(()=>views());
  packRo.observe(document.getElementById('pk-side'));
  packRo.observe(document.getElementById('pk-top'));
  refresh();
}
function ui_sync(){const p=st.percy;for(const k of ['hx','hz','px','pz']){const e=document.getElementById('pk-'+k);if(e)e.value=p[k]}}
FS.loadPackState=(raw, {silent=false}={})=>{applyPackData(st,raw);save();if(!silent&&document.getElementById('pk-kpis'))ui()};
FS.on('vehicle',()=>{if(document.getElementById('pk-kpis'))refresh()});
FS.on('car',()=>{if(document.getElementById('pk-kpis'))ui()});
FS.initPack=ui; FS.packRefresh=()=>{if(document.getElementById('pk-kpis'))refresh()};
})();
