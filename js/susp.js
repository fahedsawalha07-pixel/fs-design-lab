// Suspension section: hardpoints, link forces for each load case, geometry.
(function(){
const PTS=[['ucaF','UCA inboard front'],['ucaR','UCA inboard rear'],['ucaO','UCA outboard (ball joint)'],['lcaF','LCA inboard front'],['lcaR','LCA inboard rear'],['lcaO','LCA outboard (ball joint)'],['pushI','Pushrod inboard (rocker)'],['pushO','Pushrod outboard'],['tieI','Tie rod / toe link inboard'],['tieO','Tie rod / toe link outboard'],['cp','Tyre contact patch']];
const defLinks={'UCA front leg':{D:19.05,t:0.89,mat:'4130'},'UCA rear leg':{D:19.05,t:0.89,mat:'4130'},'LCA front leg':{D:19.05,t:0.89,mat:'4130'},'LCA rear leg':{D:19.05,t:0.89,mat:'4130'},'Pushrod':{D:19.05,t:1.25,mat:'4130'},'Tie rod / toe link':{D:15.88,t:1.25,mat:'4130'}};
let axle='front', cornerSide='outer', caseId='corner';
const save=()=>{try{localStorage.setItem('fs.susp',JSON.stringify(FS.susp))}catch(e){}};
function links(){const s=FS.getSusp();for(const k in defLinks)if(!s.links[k])s.links[k]={...defLinks[k]};return s.links}
function compute(){
  const s=FS.getSusp(), hp=s[axle], veh=FS.vehicle;
  const cases=FS.chassis.cases; const out=[];
  const M=Math.max(50,veh.massCar+veh.massDriver-48); const xs=veh.wheelbase*(1-veh.frontPct/100), zs=veh.cgH;
  for(const c of cases){const cl=FS.cornerLoads(veh,M,xs,zs,c.ax,c.ay,c.nz);
    // turning left (ay>0) loads the right wheels: outer = right. Mirror right corner onto the left hardpoints.
    const key=(axle==='front'?'F':'R')+(cornerSide==='outer'?(c.ay>0?'R':'L'):(c.ay>0?'L':'R'));
    let F=cl.loads[key].slice(); if(key[1]==='R')F[1]=-F[1];
    const r=FS.solveCorner(hp,F,1); out.push({c,F,r})}
  return out;
}
function ui(){
  const h=document.getElementById('suspApp');
  h.innerHTML=`<div class="tool"><div class="ctrl">
   <div class="row2"><div><label for="su-axle">Axle</label><select id="su-axle"><option value="front">Front</option><option value="rear">Rear</option></select></div>
   <div><label for="su-side">Wheel</label><select id="su-side"><option value="outer">Outside of turn</option><option value="inner">Inside of turn</option></select></div></div>
   <h3>Hardpoints, left side (mm)</h3><p class="note">x rearward from the front axle, y outward from the centreline, z up from the ground. Inboard points also load the chassis tab.</p>
   <div class="scroll" id="su-hp"></div>
   <button class="btn small" id="su-reset" type="button">Reset this axle to defaults</button>
   <h3>Link tubes</h3><div id="su-links"></div>
  </div>
  <div><div class="split"><div class="card"><h3>Front view</h3><svg id="su-fv" style="width:100%;height:300px" role="img" aria-label="Front view of the suspension corner with roll centre"></svg></div><div class="card"><h3>Link forces</h3><div class="row wide"><label for="su-case">Load case</label><select id="su-case"></select></div><svg id="su-bars" style="width:100%;height:240px" role="img" aria-label="Bar chart of link forces"></svg></div></div>
  <div class="kpis" id="su-kpis"></div>
  <div class="card"><h3>All load cases</h3><div class="scroll" id="su-table"></div><p class="note">Tension is positive. Safety factor uses the parent-material yield of each link tube; welded or bonded rod-end inserts and the rod ends themselves are often the weak point, so check them separately. Buckling uses pinned ends (K = 1).</p></div></div></div>`;
  const ax=document.getElementById('su-axle'),sd=document.getElementById('su-side');ax.value=axle;sd.value=cornerSide;
  ax.onchange=()=>{axle=ax.value;ui()};sd.onchange=()=>{cornerSide=sd.value;refresh()};
  document.getElementById('su-reset').onclick=()=>{FS.getSusp()[axle]=FS.defaultSusp(FS.vehicle,axle==='rear');save();ui();FS.emit('susp')};
  const hp=FS.getSusp()[axle];
  document.getElementById('su-hp').innerHTML=`<table><thead><tr><th>Point</th><th>x</th><th>y</th><th>z</th></tr></thead><tbody>${PTS.map(([k,l])=>`<tr><td style="font-size:13px">${l}</td>${[0,1,2].map(j=>`<td><input aria-label="${l} ${'xyz'[j]}" data-k="${k}" data-j="${j}" type="number" step="1" value="${Math.round(hp[k][j])}" style="width:68px;min-height:32px;padding:3px 5px"></td>`).join('')}</tr>`).join('')}</tbody></table>`;
  document.getElementById('su-hp').onchange=e=>{const k=e.target.dataset.k;if(!k)return;hp[k][+e.target.dataset.j]=parseFloat(e.target.value)||0;save();refresh();FS.emit('susp')};
  const L=links();
  document.getElementById('su-links').innerHTML=Object.keys(L).map(k=>`<div style="font-size:14px;font-weight:600;margin-top:6px">${k}</div><div style="display:grid;grid-template-columns:1fr 1fr 1.6fr;gap:6px"><input aria-label="${k} OD" data-l="${k}" data-k="D" type="number" step="0.01" value="${L[k].D}"><input aria-label="${k} wall" data-l="${k}" data-k="t" type="number" step="0.01" value="${L[k].t}"><select aria-label="${k} material" data-l="${k}" data-k="mat">${FS.matOptions(L[k].mat)}</select></div>`).join('');
  document.getElementById('su-links').onchange=e=>{const l=e.target.dataset.l,k=e.target.dataset.k;if(!l)return;L[l][k]=k==='mat'?e.target.value:parseFloat(e.target.value);save();refresh()};
  const cs=document.getElementById('su-case');cs.innerHTML=FS.chassis.cases.map(c=>`<option value="${c.id}">${FS.esc(c.name)}</option>`).join('');cs.value=caseId;if(!cs.value){cs.selectedIndex=0;caseId=cs.value}
  cs.onchange=()=>{caseId=cs.value;refresh()};
  refresh();
}
function refresh(){
  const res=compute(), L=links(), hp=FS.getSusp()[axle];
  const rows=[]; let minSF=Infinity, minB=Infinity, worst='';
  res.forEach(({c,F,r})=>{if(!r)return;r.forEach(lk=>{const s=FS.tube(L[lk.name].D,L[lk.name].t),m=FS.mat(L[lk.name].mat);const sig=lk.force/s.A;const sf=m.Sy/Math.abs(sig||1e-9);
    const Pcr=Math.PI**2*m.E*1e3*s.I/(lk.len**2);const bsf=lk.force<0?Pcr/-lk.force:Infinity;
    if(sf<minSF){minSF=sf;worst=lk.name+' in '+c.name}minB=Math.min(minB,bsf);rows.push({c,lk,sig,sf,bsf})})});
  const cur=res.find(x=>x.c.id===caseId)||res[0];
  const rc=FS.rollCentre(hp); const bump=res.find(x=>x.c.nz>0&&!x.c.ax&&!x.c.ay)||res[0];
  const push=bump?.r?.find(l=>l.name==='Pushrod'); const mr=push?Math.abs(bump.F[2]/push.force):NaN;
  const camberGain=rc.fvsa&&isFinite(rc.fvsa)?(Math.atan(25/rc.fvsa)*180/Math.PI):0;
  document.getElementById('su-kpis').innerHTML=[
    {v:FS.fmt(minSF,2),l:'Lowest link safety factor (yield): '+worst,c:minSF>=2?'ok':minSF>=1.2?'warn':'bad'},
    {v:isFinite(minB)?FS.fmt(minB,1):'–',l:'Lowest buckling safety factor',c:minB>=3?'ok':minB>=1.5?'warn':'bad'},
    {v:FS.fmt(rc.rcz,0)+' mm',l:'Static roll centre height'},
    {v:isFinite(rc.fvsa)?FS.fmt(rc.fvsa,0)+' mm':'parallel',l:'Front-view swing arm length'},
    {v:FS.fmt(camberGain,2)+'°',l:'Camber change per 25 mm bump (approx.)'},
    {v:FS.fmt(mr,2),l:'Pushrod motion ratio (pushrod ÷ wheel travel)'},
    {v:FS.fmt(rc.kpi,1)+'°',l:'Kingpin inclination'},
  ].map(k=>`<div class="kpi ${k.c||''}"><div class="v">${k.v}</div><div class="l">${FS.esc(k.l)}</div></div>`).join('');
  document.getElementById('su-table').innerHTML=`<table class="stack"><thead><tr><th>Case</th><th>Link</th><th class="n">Force</th><th class="n">Stress</th><th class="n">Yield SF</th><th class="n">Buckling SF</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${FS.esc(r.c.name)}</td><td>${r.lk.name}</td><td class="n">${FS.fmt(r.lk.force,0)} N</td><td class="n">${FS.fmt(r.sig,0)} MPa</td><td class="n"><span class="tag ${r.sf>=2?'ok':r.sf>=1.2?'warn':'bad'}">${FS.fmt(r.sf,1)}</span></td><td class="n">${isFinite(r.bsf)?`<span class="tag ${r.bsf>=3?'ok':r.bsf>=1.5?'warn':'bad'}">${FS.fmt(r.bsf,1)}</span>`:'tension'}</td></tr>`).join('')}</tbody></table>`;
  drawFV(hp,rc); drawBars(cur);
}
function drawFV(hp,rc){const s=document.getElementById('su-fv');const W=s.clientWidth||400,H=300;
  const ymin=-120,ymax=(hp.cp[1]+140),zmax=Math.max(hp.pushI[2],hp.ucaO[2],FS.vehicle.tyreD)+40;const sc=Math.min(W/(ymax-ymin),(H-20)/(zmax+60));
  const X=y=>(y-ymin)*sc,Y=z=>H-10-(z+20)*sc; const R=FS.vehicle.tyreD/2,tw=FS.vehicle.tyreW;
  const mid=(a,b)=>[(a[1]+b[1])/2,(a[2]+b[2])/2];const ui=mid(hp.ucaF,hp.ucaR),li=mid(hp.lcaF,hp.lcaR);
  let svg=`<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="currentColor" stroke-opacity=".4"/>`;
  svg+=`<rect x="${X(hp.cp[1]-tw/2)}" y="${Y(2*R)}" width="${tw*sc}" height="${2*R*sc}" rx="${12*sc}" fill="#888" fill-opacity=".25" stroke="#888"/>`;
  svg+=`<line x1="${X(0)}" x2="${X(0)}" y1="${Y(0)}" y2="${Y(zmax)}" stroke="currentColor" stroke-dasharray="4 4" stroke-opacity=".5"/>`;
  const ln=(a,b,c,w=3)=>`<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  svg+=ln(ui,[hp.ucaO[1],hp.ucaO[2]],'#1f5fd1')+ln(li,[hp.lcaO[1],hp.lcaO[2]],'#1f5fd1')+ln([hp.pushI[1],hp.pushI[2]],[hp.pushO[1],hp.pushO[2]],'#d7261e')+ln([hp.tieI[1],hp.tieI[2]],[hp.tieO[1],hp.tieO[2]],'#0a7d4f',2)+ln([hp.lcaO[1],hp.lcaO[2]],[hp.ucaO[1],hp.ucaO[2]],'#555',5);
  if(rc.ic&&Math.abs(rc.ic[0])<6000){const icx=Math.max(ymin,Math.min(ymax,rc.ic[0]));svg+=`<line x1="${X(ui[0])}" y1="${Y(ui[1])}" x2="${X(rc.ic[0])}" y2="${Y(rc.ic[1])}" stroke="currentColor" stroke-opacity=".3" stroke-dasharray="3 3"/><line x1="${X(li[0])}" y1="${Y(li[1])}" x2="${X(rc.ic[0])}" y2="${Y(rc.ic[1])}" stroke="currentColor" stroke-opacity=".3" stroke-dasharray="3 3"/><line x1="${X(hp.cp[1])}" y1="${Y(0)}" x2="${X(0)}" y2="${Y(rc.rcz)}" stroke="#c49a00" stroke-width="1.5"/>`}
  svg+=`<circle cx="${X(0)}" cy="${Y(rc.rcz)}" r="5" fill="#c49a00"/><text x="${X(0)+8}" y="${Y(rc.rcz)-8}" font-size="13" fill="currentColor">Roll centre ${FS.fmt(rc.rcz,0)} mm</text>`;
  svg+=`<text x="${X(ymax)-6}" y="16" font-size="12" text-anchor="end" fill="currentColor"><tspan fill="#1f5fd1">Wishbones</tspan> · <tspan fill="#d7261e">Pushrod</tspan> · <tspan fill="#0a7d4f">Tie rod</tspan></text>`;
  s.setAttribute('viewBox',`0 0 ${W} ${H}`);s.innerHTML=svg}
function drawBars(cur){const s=document.getElementById('su-bars');if(!cur||!cur.r){s.innerHTML='';return}const W=s.clientWidth||400,H=240;const mx=Math.max(...cur.r.map(l=>Math.abs(l.force)),1);
  const lab=W<420?90:130, cx=lab+(W-lab)/2, half=(W-lab-150)/2; const bh=(H-20)/cur.r.length;
  s.setAttribute('viewBox',`0 0 ${W} ${H}`);
  s.innerHTML=`<line x1="${cx}" x2="${cx}" y1="0" y2="${H-14}" stroke="currentColor" stroke-opacity=".4"/>`+cur.r.map((l,i)=>{const w=Math.abs(l.force)/mx*half;const y=i*bh+4;const x=l.force<0?cx-w:cx;
    return `<text x="4" y="${y+bh/2+4}" font-size="12" fill="currentColor">${l.name.replace('Tie rod / toe link','Tie/toe rod')}</text><rect x="${x}" y="${y}" width="${Math.max(1,w)}" height="${bh-8}" fill="${l.force<0?'#d7261e':'#1f5fd1'}" rx="2"/><text x="${l.force<0?x-4:x+w+4}" y="${y+bh/2+2}" font-size="12" text-anchor="${l.force<0?'end':'start'}" fill="currentColor">${FS.fmt(l.force/1000,2)} kN</text>`}).join('')+`<text x="${cx-6}" y="${H-2}" font-size="11" text-anchor="end" fill="currentColor">compression</text><text x="${cx+6}" y="${H-2}" font-size="11" fill="currentColor">tension</text>`}
FS.on('vehicle',()=>{if(document.getElementById('su-kpis'))refresh()});
FS.on('materials',()=>{if(document.getElementById('su-kpis'))ui()});
FS.initSusp=ui;
})();
