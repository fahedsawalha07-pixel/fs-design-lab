// Suspension section: hardpoints, link forces for each load case, geometry.
(function(){
const PTS=[['ucaF','UCA inboard front'],['ucaR','UCA inboard rear'],['ucaO','UCA outboard (ball joint)'],['lcaF','LCA inboard front'],['lcaR','LCA inboard rear'],['lcaO','LCA outboard (ball joint)'],['pushI','Pushrod inboard (rocker)'],['pushO','Pushrod outboard'],['tieI','Tie rod / toe link inboard'],['tieO','Tie rod / toe link outboard'],['cp','Tyre contact patch']];
const defLinks={'UCA front leg':{D:19.05,t:0.89,mat:'4130'},'UCA rear leg':{D:19.05,t:0.89,mat:'4130'},'LCA front leg':{D:19.05,t:0.89,mat:'4130'},'LCA rear leg':{D:19.05,t:0.89,mat:'4130'},'Pushrod':{D:19.05,t:1.25,mat:'4130'},'Tie rod / toe link':{D:15.88,t:1.25,mat:'4130'}};
let axle='front', cornerSide='outer', caseId='corner', svgRo=null;
const save=()=>{try{localStorage.setItem('fs.susp',JSON.stringify(FS.susp))}catch(e){}};
function sanitizeLink(raw, def){
  const D=FS.clampNum(raw?.D, 4, 100, def.D);
  let t=FS.clampNum(raw?.t, 0.3, D/2-0.1, def.t);
  if(t>=D/2) t=Math.max(0.3,+(D*0.2).toFixed(2));
  return {D,t,mat:typeof raw?.mat==='string'&&raw.mat?raw.mat:def.mat};
}
function links(){
  const s=FS.getSusp();
  if(!s.links||typeof s.links!=='object') s.links={};
  for(const k in defLinks) s.links[k]=sanitizeLink(s.links[k], defLinks[k]);
  return s.links;
}
function compute(){
  const s=FS.getSusp(), hp=s[axle], veh=FS.vehicle;
  const cases=FS.chassis.cases; const out=[];
  const M=Math.max(50,veh.massCar+veh.massDriver-48); const xs=veh.wheelbase*(1-veh.frontPct/100), zs=veh.cgH;
  for(const c of cases){
    const cl=FS.cornerLoads(veh,M,xs,zs,c.ax,c.ay,c.nz);
    const key=(axle==='front'?'F':'R')+(cornerSide==='outer'?(c.ay>0?'R':'L'):(c.ay>0?'L':'R'));
    let F=cl.loads[key].slice(); if(key[1]==='R')F[1]=-F[1];
    const r=FS.solveCorner(hp,F,1);
    out.push({c,F,r,lifted:cl.lifted&&cl.lifted.includes(key)});
  }
  return out;
}
function ui(){
  const h=document.getElementById('suspApp'); if(!h) return;
  if(svgRo){svgRo.disconnect();svgRo=null}
  h.innerHTML=`<div class="tool"><div class="ctrl">
   <div class="row2"><div><label for="su-axle">Axle</label><select id="su-axle"><option value="front">Front</option><option value="rear">Rear</option></select></div>
   <div><label for="su-side">Wheel</label><select id="su-side"><option value="outer">Outside of turn</option><option value="inner">Inside of turn</option></select></div></div>
   <details open><summary>Hardpoints, left side (mm)</summary><div class="ctrl-body">
    <p class="note">x rearward from front axle, y outward from centreline, z up from ground. Inboard points also load the chassis tab.</p>
    <div class="scroll" id="su-hp"></div>
    <button class="btn small" id="su-reset" type="button">Reset this axle to defaults</button>
   </div></details>
   <details><summary>Link tubes &amp; materials</summary><div class="ctrl-body"><div id="su-links"></div></div></details>
  </div>
  <div class="stage-col">
   <div id="su-alert"></div>
   <div class="kpis kpis-top" id="su-kpis"></div>
   <div class="split"><div class="card"><h3>Front view <span class="tip" tabindex="0" data-tip="Instant centre (IC) where upper & lower wishbone lines cross; roll centre is where the contact-patch-to-IC line crosses the car centreline.">?</span></h3><svg id="su-fv" style="width:100%;height:300px" role="img" aria-label="Front view of the suspension corner with roll centre"></svg></div>
   <div class="card"><h3>Link forces</h3><div class="row wide"><label for="su-case">Load case</label><select id="su-case"></select></div><svg id="su-bars" style="width:100%;height:240px" role="img" aria-label="Bar chart of link forces"></svg></div></div>
   <div class="card" style="margin-top:14px"><h3>All load cases</h3><div class="scroll" id="su-table"></div><p class="note">Tension is positive. Safety factor uses parent-material yield; check rod-end inserts and bearings separately. Buckling uses pinned ends (K = 1). FS Rules 2027 T 2.5.1 requires ≥ 50 mm usable travel (≥ 25 mm jounce).</p></div>
  </div></div>`;
  const ax=document.getElementById('su-axle'),sd=document.getElementById('su-side');
  ax.value=axle; sd.value=cornerSide;
  ax.onchange=()=>{axle=ax.value;ui()};
  sd.onchange=()=>{cornerSide=sd.value;refresh()};
  document.getElementById('su-reset').onclick=()=>{
    const prev=FS.clone(FS.getSusp()[axle]);
    FS.getSusp()[axle]=FS.defaultSusp(FS.vehicle,axle==='rear');
    save(); ui(); FS.emit('susp');
    if(FS.toast) FS.toast(`Reset ${axle} hardpoints`,()=>{FS.getSusp()[axle]=prev;save();ui();FS.emit('susp')});
  };
  const hp=FS.getSusp()[axle];
  document.getElementById('su-hp').innerHTML=`<table><thead><tr><th>Point</th><th>x</th><th>y</th><th>z</th></tr></thead><tbody>${PTS.map(([k,l])=>`<tr><td style="font-size:13px">${FS.esc(l)}</td>${[0,1,2].map(j=>`<td><input aria-label="${FS.esc(l)} ${'xyz'[j]}" data-k="${k}" data-j="${j}" type="number" step="1" value="${Math.round(hp[k][j])}" style="width:66px;min-height:36px;padding:3px 5px"></td>`).join('')}</tr>`).join('')}</tbody></table>`;
  document.getElementById('su-hp').onchange=e=>{
    const k=e.target.dataset.k; if(!k)return;
    const j=+e.target.dataset.j;
    const r=FS.readNumber(e.target,{min:-2000,max:3500,fallback:hp[k][j],label:`${k} ${'xyz'[j]}`});
    if(!r.ok) return;
    hp[k][j]=r.value; save(); refresh(); FS.emit('susp');
  };
  const L=links();
  document.getElementById('su-links').innerHTML=Object.keys(L).map(k=>`<div style="font-size:14px;font-weight:600;margin-top:6px">${FS.esc(k)}</div><div style="display:grid;grid-template-columns:1fr 1fr 1.6fr;gap:6px"><input aria-label="${FS.esc(k)} OD" data-l="${FS.esc(k)}" data-k="D" type="number" step="0.01" min="4" max="100" value="${FS.esc(L[k].D)}"><input aria-label="${FS.esc(k)} wall" data-l="${FS.esc(k)}" data-k="t" type="number" step="0.01" min="0.3" max="30" value="${FS.esc(L[k].t)}"><select aria-label="${FS.esc(k)} material" data-l="${FS.esc(k)}" data-k="mat">${FS.matOptions(L[k].mat)}</select></div>`).join('');
  document.getElementById('su-links').onchange=e=>{
    const l=e.target.dataset.l,k=e.target.dataset.k; if(!l)return;
    if(k==='mat'){L[l].mat=e.target.value;save();refresh();return}
    const r=FS.readNumber(e.target,{min:k==='D'?4:0.3,max:k==='D'?100:L[l].D/2-0.1,fallback:L[l][k],label:`${l} ${k}`});
    if(!r.ok) return;
    if(k==='D'&&L[l].t>=r.value/2){e.target.setAttribute('aria-invalid','true');e.target.value=String(L[l].D);return}
    L[l][k]=r.value; save(); refresh();
  };
  syncCaseMenu();
  document.getElementById('su-case').onchange=e=>{caseId=e.target.value;refresh()};
  svgRo=new ResizeObserver(()=>{if(document.getElementById('su-fv'))refresh()});
  svgRo.observe(document.getElementById('su-fv'));
  refresh();
}
function syncCaseMenu(){
  const cs=document.getElementById('su-case'); if(!cs) return;
  cs.innerHTML=FS.chassis.cases.map(c=>`<option value="${FS.esc(c.id)}">${FS.esc(c.name)}</option>`).join('');
  if(FS.chassis.cases.some(c=>c.id===caseId)) cs.value=caseId;
  else if(FS.chassis.cases.length){cs.selectedIndex=0;caseId=cs.value}
}
function refresh(){
  if(!document.getElementById('su-kpis')) return;
  const res=compute(), L=links(), hp=FS.getSusp()[axle];
  const anyFail=res.some(x=>!x.r);
  const rows=[]; let minSF=Infinity, minB=Infinity, worst='';
  res.forEach(({c,F,r})=>{
    if(!r)return;
    r.forEach(lk=>{
      const s=FS.tube(L[lk.name].D,L[lk.name].t), m=FS.mat(L[lk.name].mat);
      const sig=lk.force/s.A;
      const sf=Math.abs(sig)>1e-9?m.Sy/Math.abs(sig):Infinity;
      const Pcr=Math.PI**2*m.E*1e3*s.I/(Math.max(1,lk.len)**2);
      const bsf=lk.force<0?Pcr/-lk.force:Infinity;
      if(sf<minSF){minSF=sf;worst=lk.name+' in '+c.name}
      minB=Math.min(minB,bsf);
      rows.push({c,lk,sig,sf,bsf});
    });
  });
  const cur=res.find(x=>x.c.id===caseId)||res[0];
  const rc=FS.rollCentre(hp);
  // Dedicated 1 N vertical solve for exact pushrod motion ratio regardless of load-case edits (fixes A11!)
  const unitV=FS.solveCorner(hp,[0,0,1],1);
  const pushU=unitV&&unitV.find(l=>l.name==='Pushrod');
  const mr=pushU&&Math.abs(pushU.force)>1e-9?Math.abs(1/pushU.force):NaN;
  // Signed camber change per 25 mm jounce (negative = negative camber gain in bump)
  const camberGain=Number.isFinite(rc.fvsaSigned)?(-Math.atan(25/rc.fvsaSigned)*180/Math.PI):0;

  const alertEl=document.getElementById('su-alert');
  if(alertEl){
    alertEl.innerHTML=anyFail
      ? `<div class="msg bad" role="alert" style="margin-bottom:10px"><b>Geometry can't be solved:</b> the 6 suspension links are singular or coplanar. Check hardpoints for duplicate/aligned joints.</div>`
      : '';
  }

  document.getElementById('su-kpis').innerHTML=[
    {v:anyFail?'Not solved':FS.fmt(minSF,2),l:anyFail?'Check hardpoints':'Lowest yield SF'+(worst?': '+worst:''),c:anyFail?'bad':minSF>=2?'ok':minSF>=1.2?'warn':'bad'},
    {v:anyFail?'–':isFinite(minB)?FS.fmt(minB,1):'–',l:'Lowest Euler buckling SF',c:anyFail?'bad':minB>=3?'ok':minB>=1.5?'warn':'bad'},
    {v:FS.fmt(rc.rcz,0)+' mm',l:'Static roll centre height'+(rc.parallel?' (parallel arms)':'')},
    {v:isFinite(rc.fvsa)?FS.fmt(rc.fvsa,0)+' mm':'parallel',l:'Front-view swing arm (FVSA)'},
    {v:(camberGain>0?'+':'')+FS.fmt(camberGain,2)+'°',l:'Camber per 25 mm jounce'},
    {v:FS.fmt(mr,2),l:'Pushrod motion ratio'},
    {v:FS.fmt(rc.kpi,1)+'°',l:'Kingpin inclination (KPI)'},
  ].map(k=>`<div class="kpi ${k.c||''}"><div class="v">${k.v}</div><div class="l">${FS.esc(k.l)}</div></div>`).join('');

  document.getElementById('su-table').innerHTML=anyFail
    ? '<p class="note">No link forces while geometry is singular.</p>'
    : `<table class="stack"><thead><tr><th>Case</th><th>Link</th><th class="n">Force</th><th class="n">Stress</th><th class="n">Yield SF</th><th class="n">Buckling SF</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${FS.esc(r.c.name)}</td><td>${FS.esc(r.lk.name)}</td><td class="n">${FS.fmt(r.lk.force,0)} N</td><td class="n">${FS.fmt(r.sig,0)} MPa</td><td class="n"><span class="tag ${r.sf>=2?'ok':r.sf>=1.2?'warn':'bad'}">${FS.fmt(r.sf,1)}</span></td><td class="n">${isFinite(r.bsf)?`<span class="tag ${r.bsf>=3?'ok':r.bsf>=1.5?'warn':'bad'}">${FS.fmt(r.bsf,1)}</span>`:'tension'}</td></tr>`).join('')}</tbody></table>`;
  drawFV(hp,rc);
  drawBars(cur);
}
function drawFV(hp,rc){
  const s=document.getElementById('su-fv'); if(!s) return;
  const W=s.clientWidth||400,H=300;
  const ymin=-120,ymax=(hp.cp[1]+140),zmax=Math.max(hp.pushI[2],hp.ucaO[2],FS.vehicle.tyreD)+40;
  const sc=Math.min(W/(ymax-ymin),(H-20)/(zmax+60));
  const X=y=>(y-ymin)*sc, Y=z=>H-10-(z+20)*sc;
  const R=FS.vehicle.tyreD/2, tw=FS.vehicle.tyreW;
  const mid=(a,b)=>[(a[1]+b[1])/2,(a[2]+b[2])/2];
  const ui=mid(hp.ucaF,hp.ucaR), li=mid(hp.lcaF,hp.lcaR);
  let svg=`<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="currentColor" stroke-opacity=".4"/>`;
  svg+=`<rect x="${X(hp.cp[1]-tw/2)}" y="${Y(2*R)}" width="${tw*sc}" height="${2*R*sc}" rx="${12*sc}" fill="#888" fill-opacity=".25" stroke="#888"/>`;
  svg+=`<line x1="${X(0)}" x2="${X(0)}" y1="${Y(0)}" y2="${Y(zmax)}" stroke="currentColor" stroke-dasharray="4 4" stroke-opacity=".5"/>`;
  const ln=(a,b,c,w=3)=>`<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  svg+=ln(ui,[hp.ucaO[1],hp.ucaO[2]],'#1f5fd1')+ln(li,[hp.lcaO[1],hp.lcaO[2]],'#1f5fd1')+ln([hp.pushI[1],hp.pushI[2]],[hp.pushO[1],hp.pushO[2]],'#d7261e')+ln([hp.tieI[1],hp.tieI[2]],[hp.tieO[1],hp.tieO[2]],'#0a7d4f',2)+ln([hp.lcaO[1],hp.lcaO[2]],[hp.ucaO[1],hp.ucaO[2]],'#555',5);
  if(rc.ic&&Math.abs(rc.ic[0])<6000){
    svg+=`<line x1="${X(ui[0])}" y1="${Y(ui[1])}" x2="${X(rc.ic[0])}" y2="${Y(rc.ic[1])}" stroke="currentColor" stroke-opacity=".3" stroke-dasharray="3 3"/><line x1="${X(li[0])}" y1="${Y(li[1])}" x2="${X(rc.ic[0])}" y2="${Y(rc.ic[1])}" stroke="currentColor" stroke-opacity=".3" stroke-dasharray="3 3"/>`;
  }
  if(Number.isFinite(rc.rcz)){
    const rczClamped=Math.max(-150,Math.min(zmax,rc.rcz));
    svg+=`<line x1="${X(hp.cp[1])}" y1="${Y(0)}" x2="${X(0)}" y2="${Y(rczClamped)}" stroke="#c49a00" stroke-width="1.5"/>`;
    svg+=`<circle cx="${X(0)}" cy="${Y(rczClamped)}" r="5" fill="#c49a00"/><text x="${X(0)+8}" y="${Math.max(18,Y(rczClamped)-8)}" font-size="13" fill="currentColor">Roll centre ${FS.fmt(rc.rcz,0)} mm</text>`;
  }
  svg+=`<text x="${W-6}" y="16" font-size="12" text-anchor="end" fill="currentColor"><tspan fill="#1f5fd1">Wishbones</tspan> · <tspan fill="#d7261e">Pushrod</tspan> · <tspan fill="#0a7d4f">Tie rod</tspan></text>`;
  s.setAttribute('viewBox',`0 0 ${W} ${H}`); s.innerHTML=svg;
}
function drawBars(cur){
  const s=document.getElementById('su-bars'); if(!s) return;
  if(!cur||!cur.r){s.innerHTML='';return}
  const W=s.clientWidth||400, H=240;
  const mx=Math.max(...cur.r.map(l=>Math.abs(l.force)),1);
  const lab=W<420?90:130, cx=lab+(W-lab)/2, half=Math.max(20,(W-lab-130)/2);
  const bh=(H-20)/cur.r.length;
  s.setAttribute('viewBox',`0 0 ${W} ${H}`);
  s.innerHTML=`<line x1="${cx}" x2="${cx}" y1="0" y2="${H-14}" stroke="currentColor" stroke-opacity=".4"/>`+cur.r.map((l,i)=>{
    const w=Math.abs(l.force)/mx*half, y=i*bh+4, x=l.force<0?cx-w:cx;
    return `<text x="4" y="${y+bh/2+4}" font-size="12" fill="currentColor">${FS.esc(l.name.replace('Tie rod / toe link','Tie/toe rod'))}</text><rect x="${x}" y="${y}" width="${Math.max(1,w)}" height="${bh-8}" fill="${l.force<0?'#d7261e':'#1f5fd1'}" rx="2"/><text x="${l.force<0?x-4:x+w+4}" y="${y+bh/2+2}" font-size="12" text-anchor="${l.force<0?'end':'start'}" fill="currentColor">${FS.fmt(l.force/1000,2)} kN</text>`;
  }).join('')+`<text x="${cx-6}" y="${H-2}" font-size="11" text-anchor="end" fill="currentColor">compression</text><text x="${cx+6}" y="${H-2}" font-size="11" fill="currentColor">tension</text>`;
}

function sanitizeHp(raw, fallback){
  const out={};
  for(const [k] of PTS){
    const pt=raw&&Array.isArray(raw[k])&&raw[k].length===3?raw[k].map(Number):null;
    out[k]=pt&&pt.every(Number.isFinite)?pt:fallback[k].slice();
  }
  return out;
}
FS.loadSuspState=(raw, {silent=false}={})=>{
  const s=raw&&typeof raw==='object'?raw:{};
  FS.susp={
    front:sanitizeHp(s.front, FS.defaultSusp(FS.vehicle,false)),
    rear:sanitizeHp(s.rear, FS.defaultSusp(FS.vehicle,true)),
    links:s.links&&typeof s.links==='object'?FS.clone(s.links):FS.clone(defLinks)
  };
  save();
  if(!silent&&document.getElementById('su-kpis')) ui();
};

FS.on('vehicle',()=>{if(document.getElementById('su-kpis'))refresh()});
FS.on('cases',()=>{if(document.getElementById('su-kpis')){syncCaseMenu();refresh()}});
FS.on('materials',()=>{if(document.getElementById('su-kpis'))ui()});
FS.on('car',()=>{if(document.getElementById('su-kpis'))ui()});
FS.initSusp=ui;
})();
