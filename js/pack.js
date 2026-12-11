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
  {name:'Accumulator (TSAC)',x:1280,y:0,z:310,l:280,w:460,h:360,mass:48,c:'#d7261e',k:'power'},
  {name:'Motor',x:1560,y:0,z:260,l:190,w:260,h:260,mass:22,c:'#e86a1c',k:'power'},
  {name:'Inverter',x:1520,y:0,z:500,l:300,w:200,h:100,mass:6,c:'#8a5cd6',k:'power'},
  {name:'HV distribution / fuse box',x:1180,y:240,z:530,l:150,w:120,h:90,mass:1.5,c:'#8a5cd6',k:'power'},
  {name:'Radiator and fan (sidepod)',x:1000,y:-380,z:300,l:300,w:60,h:300,mass:3,c:'#1f5fd1',k:'cool'},
  {name:'Coolant pump',x:1000,y:-380,z:520,l:120,w:80,h:80,mass:0.8,c:'#1f5fd1',k:'cool'},
  {name:'LV battery',x:900,y:370,z:200,l:150,w:90,h:130,mass:1.5,c:'#0a7d4f',k:'elec'},
  {name:'VCU / BMS master / IMD',x:700,y:380,z:250,l:200,w:120,h:60,mass:1,c:'#0a7d4f',k:'elec'},
  {name:'Dash / steering wheel',x:520,y:0,z:520,l:80,w:260,h:160,mass:1.5,c:'#59a8c9',k:'cock'},
  {name:'Pedal box',x:-330,y:0,z:230,l:180,w:240,h:200,mass:4,c:'#59a8c9',k:'cock'},
  {name:'Steering rack',x:-60,y:0,z:170,l:60,w:420,h:60,mass:1.8,c:'#59a8c9',k:'cock'},
 ]};
const st=FS.pack={items:[],percy:{hx:640,hz:190,back:35,neck:15,px:-280,pz:260},sel:-1};
try{const s=JSON.parse(localStorage.getItem(LS)||'null');if(s){st.items=s.items;Object.assign(st.percy,s.percy)}}catch(e){}
if(!st.items.length) st.items=presets[FS.vehicle.type||'CV'].map(o=>({...o}));
const save=()=>{try{localStorage.setItem(LS,JSON.stringify({items:st.items,percy:st.percy}))}catch(e){}};

function percyGeo(){const p=st.percy,a=p.back*Math.PI/180,b=(p.back-p.neck)*Math.PI/180;
  const hip=[p.hx,p.hz],sh=[p.hx+490*Math.sin(a),p.hz+490*Math.cos(a)],head=[sh[0]+280*Math.sin(b),sh[1]+280*Math.cos(b)];return {hip,sh,head}}
function frameNodes(){try{const c=FS.chassis;return c.custom?{nodes:c.custom.nodes,members:c.custom.members,idx:Object.fromEntries(c.custom.nodes.map((n,i)=>[n.id,i]))}:FS.buildFrame(c.params,FS.vehicle)}catch(e){return null}}
function distLine(p,a,b){const dx=b[0]-a[0],dz=b[1]-a[1];return Math.abs(dz*(p[0]-a[0])-dx*(p[1]-a[1]))/Math.hypot(dx,dz)}
function checks(){
  const out=[];const fr=frameNodes();const g=percyGeo();const p=st.percy;
  const pd=Math.hypot(g.hip[0]-p.px,g.hip[1]-p.pz);out.push({ok:pd>=915,t:`Hip circle to pedal face ${pd.toFixed(0)} mm, min 915 mm (T 4.3.4)`});
  if(fr){const n=id=>fr.idx[id]!==undefined?fr.nodes[fr.idx[id]].x:null;const mh=n('MH.upL'),fh=n('FH.upL'),br=n('R1.upL');
    if(mh&&fh){const d=distLine(g.head,[mh[0],mh[2]+12],[fh[0],fh[2]+12])-150;out.push({ok:d>=50,t:`Helmet to main hoop–front hoop line ${d.toFixed(0)} mm, min 50 mm (T 4.3.1)`})}
    if(mh&&br&&br[0]>mh[0]){const d=distLine(g.head,[mh[0],mh[2]+12],[br[0],br[2]])-150;out.push({ok:d>=50,t:`Helmet to main hoop–brace line ${d.toFixed(0)} mm, min 50 mm (T 4.3.1)`})}
    if(mh&&g.head[0]+150>mh[0]+12&&br&&br[0]<mh[0])out.push({ok:false,t:'Helmet is behind the main hoop while bracing goes forward (T 4.3.1)'});
  }
  st.items.forEach(it=>{if(it.z-it.h/2<30)out.push({ok:false,t:`${it.name}: bottom is ${(it.z-it.h/2).toFixed(0)} mm above ground, min 30 mm (T 2.2.1)`})});
  // box-box clashes
  const bb=it=>[it.x-it.l/2,it.x+it.l/2,it.y-it.w/2,it.y+it.w/2,it.z-it.h/2,it.z+it.h/2];
  const clashes=new Set();
  for(let i=0;i<st.items.length;i++)for(let j=i+1;j<st.items.length;j++){const a=bb(st.items[i]),b=bb(st.items[j]);if(a[0]<b[1]&&b[0]<a[1]&&a[2]<b[3]&&b[2]<a[3]&&a[4]<b[5]&&b[4]<a[5]){clashes.add(i);clashes.add(j);out.push({ok:false,t:`${st.items[i].name} overlaps ${st.items[j].name}`})}}
  // driver box (rough envelope from Percy hip to head)
  let dx0=g.hip[0]-100,dx1=g.head[0]+150;const mhx=fr&&fr.idx['MH.loL']!==undefined?fr.nodes[fr.idx['MH.loL']].x[0]:null;if(mhx!==null)dx1=Math.min(dx1,mhx-15);
  const drv={x:(dx0+dx1)/2,y:0,z:(g.hip[1]+g.head[1])/2,l:Math.max(50,dx1-dx0),w:360,h:Math.abs(g.head[1]-g.hip[1])+250};
  st.items.forEach((it,i)=>{if(it.k==='cock')return;const a=bb(it),b=bb(drv);if(a[0]<b[1]&&b[0]<a[1]&&a[2]<b[3]&&b[2]<a[3]&&a[4]<b[5]&&b[4]<a[5]){clashes.add(i);out.push({ok:false,t:`${it.name} sits inside the driver's space`})}});
  // tube clashes
  if(fr){st.items.forEach((it,i)=>{const b=bb(it);let hit=0;fr.members.forEach(m=>{const a=fr.nodes[m.n1].x,c=fr.nodes[m.n2].x;for(let s=0;s<=16;s++){const t=s/16,x=a[0]+(c[0]-a[0])*t,y=a[1]+(c[1]-a[1])*t,z=a[2]+(c[2]-a[2])*t;if(x>b[0]+13&&x<b[1]-13&&y>b[2]+13&&y<b[3]-13&&z>b[4]+13&&z<b[5]-13){hit++;break}}});if(hit){clashes.add(i);out.push({ok:false,t:`${it.name} is crossed by ${hit} frame tube(s)`})}})}
  if(FS.vehicle.type==='CV'){const ft=st.items.find(i=>/fuel/i.test(i.name));const mh=fr&&fr.idx['MH.loL']!==undefined?fr.nodes[fr.idx['MH.loL']].x[0]:null;if(ft&&mh!==null)out.push({ok:ft.x-ft.l/2>mh-20,t:`Fuel tank ${ft.x-ft.l/2>mh-20?'is':'is not'} behind the main hoop; a firewall must separate it from the driver (T 4.8.1)`})}
  return {out,clashes,drv};
}
function cg(){const v=FS.vehicle;let m=0,mx=0,mz=0;const add=(mass,x,z)=>{m+=mass;mx+=mass*x;mz+=mass*z};
  st.items.forEach(it=>add(+it.mass||0,it.x,it.z));const g=percyGeo();add(v.massDriver,(g.hip[0]*2+g.sh[0])/3,(g.hip[1]*2+g.sh[1])/3+40);
  const R=v.tyreD/2;add(24,0,R);add(24,v.wheelbase,R);
  let frameMass=0,fx=0,fz=0;const fr=frameNodes();if(fr){fr.members.forEach(mb=>{const a=fr.nodes[mb.n1].x,b=fr.nodes[mb.n2].x;const L=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const mm=L*1e-3*0.9;frameMass+=mm;fx+=mm*(a[0]+b[0])/2;fz+=mm*(a[2]+b[2])/2});add(frameMass,fx/frameMass,fz/frameMass)}
  const listed=m-v.massDriver; const other=Math.max(0,v.massCar-listed);
  if(fr&&other>0)add(other,fx/frameMass,fz/frameMass+30);
  return {m,x:mx/m,z:mz/m,front:100*(1-(mx/m)/v.wheelbase),listed,other}}

let drag=null;
function views(){
  const fr=frameNodes();const {clashes,drv}=checks();const g=percyGeo();const v=FS.vehicle;const c=cg();
  for(const [id,ax2] of [['pk-side','z'],['pk-top','y']]){
    const svg=document.getElementById(id);const W=svg.clientWidth||600,H=svg.clientHeight||300;
    const x0=-800,x1=v.wheelbase+700, y0=ax2==='z'?-40:-Math.max(v.trackF,v.trackR)/2-200, y1=ax2==='z'?1300:Math.max(v.trackF,v.trackR)/2+200;
    const sc=Math.min(W/(x1-x0),H/(y1-y0));const ox=(W-(x1-x0)*sc)/2,oy=(H-(y1-y0)*sc)/2;
    const X=x=>ox+(x-x0)*sc,Y=y=>H-oy-(y-y0)*sc;svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg._map={sc,X,Y,x0,y0,ox,oy,H};
    let s='';const R=v.tyreD/2;
    if(ax2==='z'){s+=`<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="currentColor" stroke-opacity=".5"/><line x1="0" x2="${W}" y1="${Y(30)}" y2="${Y(30)}" stroke="#d7261e" stroke-opacity=".5" stroke-dasharray="4 4"/>`;
      for(const x of [0,v.wheelbase])s+=`<circle cx="${X(x)}" cy="${Y(R)}" r="${R*sc}" fill="#888" fill-opacity=".18" stroke="#888"/>`}
    else for(const [x,t] of [[0,v.trackF],[v.wheelbase,v.trackR]])for(const sd of [1,-1])s+=`<rect x="${X(x-R)}" y="${Y(sd*t/2+v.tyreW/2)}" width="${2*R*sc}" height="${v.tyreW*sc}" fill="#888" fill-opacity=".18" stroke="#888" rx="3"/>`;
    if(fr){fr.members.forEach(m=>{const a=fr.nodes[m.n1].x,b=fr.nodes[m.n2].x;const j=ax2==='z'?2:1;if(ax2==='z'&&(a[1]<-1||b[1]<-1))return;s+=`<line x1="${X(a[0])}" y1="${Y(a[j])}" x2="${X(b[0])}" y2="${Y(b[j])}" stroke="${FS.GROUP_COLORS[m.g]}" stroke-width="2" stroke-opacity=".75"/>`})}
    if(ax2==='z'){const circ=(p,r)=>`<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="${r*sc}" fill="#ffb400" fill-opacity=".35" stroke="#9a6b00" stroke-width="1.5"/>`;
      s+=`<g data-drag="percy" style="cursor:move">${circ(g.hip,100)}${circ(g.sh,100)}${circ(g.head,150)}<line x1="${X(g.hip[0])}" y1="${Y(g.hip[1])}" x2="${X(g.sh[0])}" y2="${Y(g.sh[1])}" stroke="#9a6b00" stroke-width="2"/><line x1="${X(g.sh[0])}" y1="${Y(g.sh[1])}" x2="${X(g.head[0])}" y2="${Y(g.head[1])}" stroke="#9a6b00" stroke-width="2"/></g>`;
      s+=`<g data-drag="pedal" style="cursor:move"><line x1="${X(st.percy.px)}" y1="${Y(st.percy.pz-80)}" x2="${X(st.percy.px)}" y2="${Y(st.percy.pz+80)}" stroke="#9a6b00" stroke-width="5"/><circle cx="${X(st.percy.px)}" cy="${Y(st.percy.pz)}" r="9" fill="#ffb400" fill-opacity=".01"/></g>`;
      if(fr){const n=id=>fr.idx[id]!==undefined?fr.nodes[fr.idx[id]].x:null;const mh=n('MH.upL'),fh=n('FH.upL'),br=n('R1.upL');if(mh&&fh){const ext=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[2]+(b[2]-a[2])*k];const p1=ext(mh,fh,-0.2),p2=ext(mh,fh,1.1);s+=`<line x1="${X(p1[0])}" y1="${Y(p1[1])}" x2="${X(p2[0])}" y2="${Y(p2[1])}" stroke="#d7261e" stroke-dasharray="5 4"/>`}if(mh&&br)s+=`<line x1="${X(mh[0])}" y1="${Y(mh[2])}" x2="${X(br[0])}" y2="${Y(br[2])}" stroke="#d7261e" stroke-dasharray="5 4"/>`}
      s+=`<g><circle cx="${X(c.x)}" cy="${Y(c.z)}" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M${X(c.x)-9} ${Y(c.z)}h18M${X(c.x)} ${Y(c.z)-9}v18" stroke="currentColor" stroke-width="2"/><text x="${X(c.x)+12}" y="${Y(c.z)-10}" font-size="12" fill="currentColor">CG</text></g>`;}
    else{s+=`<rect x="${X(drv.x-drv.l/2)}" y="${Y(drv.w/2)}" width="${drv.l*sc}" height="${drv.w*sc}" fill="#ffb400" fill-opacity=".25" stroke="#9a6b00" rx="8"/><text x="${X(drv.x)}" y="${Y(0)+4}" font-size="12" text-anchor="middle" fill="currentColor">Driver</text>`}
    st.items.forEach((it,i)=>{const yy=ax2==='z'?it.z:it.y,hh=ax2==='z'?it.h:it.w;const bad=clashes.has(i);
      s+=`<g data-drag="${i}" style="cursor:move"><rect x="${X(it.x-it.l/2)}" y="${Y(yy+hh/2)}" width="${it.l*sc}" height="${hh*sc}" fill="${it.c}" fill-opacity="${i===st.sel?.55:.32}" stroke="${bad?'#d7261e':it.c}" stroke-width="${bad||i===st.sel?3:1.5}" ${bad?'stroke-dasharray="6 3"':''} rx="3"/>${it.l*sc>60&&hh*sc>16?`<text x="${X(it.x)}" y="${Y(yy)+4}" font-size="11" text-anchor="middle" fill="currentColor" pointer-events="none">${FS.esc(it.name.split(/[ (\/]/)[0])}</text>`:''}</g>`});
    svg.innerHTML=s;
  }
}
function list(){const h=document.getElementById('pk-list');
  h.innerHTML=`<table class="stack"><thead><tr><th>Part</th><th>x</th><th>y</th><th>z</th><th>L</th><th>W</th><th>H</th><th>kg</th><th></th></tr></thead><tbody>${st.items.map((it,i)=>`<tr ${i===st.sel?'style="background:var(--panel)"':''}><td><input aria-label="Name" data-i="${i}" data-k="name" value="${FS.esc(it.name)}" style="min-width:150px"></td>${['x','y','z','l','w','h','mass'].map(k=>`<td><input aria-label="${k}" data-i="${i}" data-k="${k}" type="number" step="${k==='mass'?0.1:5}" value="${Math.round(it[k]*10)/10}" style="width:74px;min-height:32px;padding:3px 5px"></td>`).join('')}<td><button class="btn small" data-del="${i}" type="button" aria-label="Remove ${FS.esc(it.name)}">Remove</button></td></tr>`).join('')}</tbody></table>`;
}
function refresh(){views();const {out}=checks();const c=cg();const v=FS.vehicle;
  document.getElementById('pk-checks').innerHTML=out.map(x=>`<li><span class="tag ${x.ok?'ok':'bad'}">${x.ok?'Pass':'Fix'}</span><span>${FS.esc(x.t)}</span></li>`).join('')||'<li>No checks.</li>';
  document.getElementById('pk-kpis').innerHTML=[{v:FS.fmt(c.front,1)+' %',l:`Weight on front axle (setup says ${v.frontPct} %)`},{v:FS.fmt(c.z,0)+' mm',l:`CG height with driver (setup says ${v.cgH} mm)`},{v:FS.fmt(c.m,0)+' kg',l:'Total with driver'},{v:FS.fmt(c.other,0)+' kg',l:'Car mass not yet listed as parts, spread over the frame'}].map(k=>`<div class="kpi"><div class="v">${k.v}</div><div class="l">${k.l}</div></div>`).join('');
  save()}
function ui(){const h=document.getElementById('packApp');const p=st.percy;
  h.innerHTML=`<div class="split" style="grid-template-columns:minmax(0,3fr) minmax(0,2fr)"><div class="card"><h3>Side view</h3><svg id="pk-side" class="pack-stage" style="width:100%;touch-action:none" role="img" aria-label="Side view of the car with draggable parts"></svg></div><div class="card"><h3>Top view</h3><svg id="pk-top" class="pack-stage" style="width:100%;touch-action:none" role="img" aria-label="Top view of the car with draggable parts"></svg></div></div>
  <div class="kpis" id="pk-kpis"></div>
  <div class="tool" style="grid-template-columns:minmax(0,1fr) 360px"><div class="card"><h3>Parts</h3><p class="note">Centre position and size in mm. x rearward from the front axle, y to the left, z up. Drag in the views or type.</p><div class="scroll" id="pk-list"></div>
   <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px"><button class="btn" id="pk-add" type="button">Add part</button><button class="btn" id="pk-cv" type="button">Load CV layout</button><button class="btn" id="pk-ev" type="button">Load EV layout</button><button class="btn" id="pk-cg" type="button">Send CG to car setup</button></div></div>
   <div class="ctrl"><h3>Driver template (Percy)</h3>${FS.num('pk-hx','Hip circle x',p.hx,5)}${FS.num('pk-hz','Hip circle z',p.hz,5)}${FS.num('pk-back','Seat back angle from vertical (°)',p.back,1)}${FS.num('pk-neck','Head forward of back line (°)',p.neck,1)}${FS.num('pk-px','Pedal face x',p.px,5)}${FS.num('pk-pz','Pedal face z',p.pz,5)}
   <p class="note">Two 200 mm circles 490 mm apart and a 300 mm helmet circle 280 mm from the shoulders (T 4.3.2–4.3.3). Drag the yellow figure or the pedal line in the side view.</p>
   <h3>Checks</h3><ul class="checks" id="pk-checks"></ul></div></div>`;
  list();
  for(const k of ['hx','hz','back','neck','px','pz'])document.getElementById('pk-'+k).onchange=e=>{st.percy[k]=parseFloat(e.target.value)||0;refresh()};
  document.getElementById('pk-list').addEventListener('change',e=>{const i=e.target.dataset.i;if(i===undefined)return;const k=e.target.dataset.k;st.items[i][k]=k==='name'?e.target.value:parseFloat(e.target.value)||0;refresh()});
  document.getElementById('pk-list').addEventListener('click',e=>{const d=e.target.dataset.del;if(d!==undefined){st.items.splice(+d,1);st.sel=-1;list();refresh()}});
  document.getElementById('pk-add').onclick=()=>{st.items.push({name:'New part',x:900,y:0,z:300,l:200,w:150,h:100,mass:1,c:'#6c7380',k:'misc'});st.sel=st.items.length-1;list();refresh()};
  document.getElementById('pk-cv').onclick=()=>{st.items=presets.CV.map(o=>({...o}));list();refresh()};
  document.getElementById('pk-ev').onclick=()=>{st.items=presets.EV.map(o=>({...o}));list();refresh()};
  document.getElementById('pk-cg').onclick=()=>{const c=cg();FS.vehicle.frontPct=Math.round(c.front*10)/10;FS.vehicle.cgH=Math.round(c.z);FS.saveVehicle();FS.emit('vehicle');refresh()};
  for(const id of ['pk-side','pk-top']){const svg=document.getElementById(id);
    svg.addEventListener('pointerdown',e=>{const g=e.target.closest('[data-drag]');if(!g)return;const m=svg._map;const r=svg.getBoundingClientRect();const k=g.dataset.drag;
      drag={id,k,sx:e.clientX,sy:e.clientY,sc:m.sc*r.width/(svg.viewBox.baseVal.width||r.width),orig:k==='percy'?{...st.percy}:k==='pedal'?{...st.percy}:{...st.items[+k]}};if(!isNaN(+k)){st.sel=+k;list()}svg.setPointerCapture(e.pointerId)});
    svg.addEventListener('pointermove',e=>{if(!drag||drag.id!==id)return;const dx=(e.clientX-drag.sx)/drag.sc,dy=-(e.clientY-drag.sy)/drag.sc;const o=drag.orig;const r5=v=>Math.round(v/5)*5;
      if(drag.k==='percy'){st.percy.hx=r5(o.hx+dx);st.percy.hz=r5(o.hz+dy)}else if(drag.k==='pedal'){st.percy.px=r5(o.px+dx);st.percy.pz=r5(o.pz+dy)}
      else{const it=st.items[+drag.k];it.x=r5(o.x+dx);if(id==='pk-side')it.z=r5(o.z+dy);else it.y=r5(o.y+dy)}views()});
    svg.addEventListener('pointerup',()=>{if(drag){drag=null;list();ui_sync();refresh()}});}
  new ResizeObserver(()=>views()).observe(document.getElementById('pk-side'));
  refresh();
}
function ui_sync(){const p=st.percy;for(const k of ['hx','hz','px','pz']){const e=document.getElementById('pk-'+k);if(e)e.value=p[k]}}
FS.on('vehicle',()=>{if(document.getElementById('pk-kpis'))refresh()});
FS.initPack=ui; FS.packRefresh=()=>{if(document.getElementById('pk-kpis'))refresh()};
})();
