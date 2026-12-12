// Turn a CAD frame (STEP/IGES) into a beam model for the Chassis tab: nodes and tubes with sizes.
// gmsh-run --frame-samples prints points sampled on every face and loose curve; this file does the geometry:
//  - round-tube faces (Cylinder, Torus) -> centreline pieces and radius, from circles fitted through the samples
//  - the outer and inner faces of one body -> outside diameter and wall
//  - 3D-sketch lines and arcs (wireframe export) -> centreline pieces with no size
//  - tube ends that stop short of another tube (coped or butted in a weldment) -> joined at the other tube's centreline
// Output is in the website frame: mm, x rearward from the front axle, z up from the ground.
const STL=require('./stl');
const V={sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul:(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
  dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len:a=>Math.hypot(a[0],a[1],a[2])};
V.dist=(a,b)=>V.len(V.sub(a,b));V.unit=a=>{const l=V.len(a);return l?V.mul(a,1/l):[0,0,0]};

function parseSamples(text){
  const faces=[],curves=[],bodies=[];let cur=null;
  for(const line of text.split(/\r?\n/)){const p=line.trim().split(/\s+/);
    if(p[0]==='V'){const name=line.trim().split(/\s+/).slice(2).join(' ');bodies.push({vol:+p[1],name:name==='-'?'':name.replace(/^Shapes\//,'').split('/').pop()||('Body '+p[1])});cur=null}
    else if(p[0]==='F'){cur={kind:'face',vol:+p[1],tag:+p[2],type:p[3],nu:+p[4],nv:+p[5],pts:[]};faces.push(cur)}
    else if(p[0]==='P'&&cur&&cur.kind==='face'){const x=[+p[3],+p[4],+p[5]];cur.pts.push(x.every(Number.isFinite)?x:null)}
    else if(p[0]==='C'){cur={kind:'curve',tag:+p[1],type:p[2],pts:[]};curves.push(cur)}
    else if(p[0]==='Q'&&cur&&cur.kind==='curve'){const x=[+p[2],+p[3],+p[4]];cur.pts.push(x.every(Number.isFinite)?x:null)}}
  if(!/^VERSION 1/m.test(text))throw new Error('Unexpected output from gmsh (no VERSION line)');
  return {faces,curves,bodies}}

// circle through three points: centre, radius, plane normal
function circle3(a,b,c){const ab=V.sub(b,a),ac=V.sub(c,a),n=V.cross(ab,ac),n2=V.dot(n,n);if(n2<1e-12*Math.pow(V.len(ab)*V.len(ac),2)||n2===0)return null;
  const t=V.add(V.mul(V.cross(n,ab),V.dot(ac,ac)),V.mul(V.cross(ac,n),V.dot(ab,ab)));const o=V.add(a,V.mul(t,1/(2*n2)));return {c:o,r:V.dist(o,a),n:V.unit(n)}}
function fitRing(pts){pts=pts.filter(Boolean);if(pts.length<3)return null;
  // three well-spread points: any, the farthest from it, the farthest from that chord (a full ring repeats its first point)
  const a=pts[0];const b=pts.reduce((x,y)=>V.dist(y,a)>V.dist(x,a)?y:x);const ab=V.unit(V.sub(b,a));
  const off=p=>{const w=V.sub(p,a);return V.len(V.sub(w,V.mul(ab,V.dot(w,ab))))};const c=pts.reduce((x,y)=>off(y)>off(x)?y:x);
  const k=circle3(a,b,c);if(!k)return null;
  let span=0;for(const p of pts)span=Math.max(span,V.dist(p,pts[0]));if(span<0.35*k.r)return null; // arc too short to trust
  let res=0;for(const p of pts)res=Math.max(res,Math.abs(V.dist(p,k.c)-k.r));if(res>0.01*k.r+0.02)return null;return k}

// a Cylinder or Torus face -> centreline points and radius (rings across the tube, whichever parameter direction gives them)
function facePiece(f){if(f.type!=='Cylinder'&&f.type!=='Torus')return null;
  const at=(i,j)=>f.pts[i*f.nv+j];const tries=[];
  const dirs=[[f.nv,f.nu,(j,i)=>at(i,j)],[f.nu,f.nv,(i,j)=>at(i,j)]]; // [rings, points per ring, accessor(ring, k)]
  for(const [nr,np,get] of dirs){const rings=[];let ok=true;for(let r=0;r<nr;r++){const k=fitRing(Array.from({length:np},(_,q)=>get(r,q)));if(!k){ok=false;break}rings.push(k)}
    if(!ok)continue;const rs=rings.map(k=>k.r),rmin=Math.min(...rs),rmax=Math.max(...rs);if(rmax-rmin>0.02*rmax+0.02)continue;
    const cs=rings.map(k=>k.c);if(V.dist(cs[0],cs[cs.length-1])<1e-6)continue; // all rings share a centre: that is the torus's big circle, not the tube
    tries.push({pts:cs,r:(rmin+rmax)/2})}
  if(!tries.length)return null;tries.sort((a,b)=>a.r-b.r);const t=tries[0];
  return {vol:f.vol,tag:f.tag,type:f.type,pts:t.pts,r:t.r}}

// pieces of one body that run along the same centreline (outer and inner faces, faces split in halves)
function sameAxis(a,b,tol){const near=(p,q)=>{for(let i=0;i<q.length-1;i++){const d=segDist(p,q[i],q[i+1]);if(d.d<tol)return true}return false};
  return a.pts.every(p=>near(p,b.pts)||near(p,[b.pts[0],b.pts[b.pts.length-1]]))||b.pts.every(p=>near(p,a.pts))}
function segDist(p,a,b){const ab=V.sub(b,a),L2=V.dot(ab,ab);let t=L2?V.dot(V.sub(p,a),ab)/L2:0;const tc=Math.max(0,Math.min(1,t));const q=V.add(a,V.mul(ab,tc));return {d:V.dist(p,q),t,tc,q}}
function lineLine(p1,d1,p2,d2){const r=V.sub(p1,p2),a=V.dot(d1,d1),e=V.dot(d2,d2),f=V.dot(d2,r),b=V.dot(d1,d2),c=V.dot(d1,r),den=a*e-b*b;
  if(Math.abs(den)<1e-9*a*e)return null;const s=(b*f-c*e)/den,t=(a*f-b*c)/den;return {s,t,p:V.add(p1,V.mul(d1,s)),q:V.add(p2,V.mul(d2,t))}}

const FRAME_NAME=/frame|chassis|tube|space|hoop|roll|weld|brac|member|bulkhead/i;
// which bodies to use: those named like a frame, else every body with round-tube faces (a frame-only file)
function pickBodies(bodies,allPieces){const info=bodies.map(b=>({...b,tubeFaces:allPieces.filter(p=>p.vol===b.vol).length}));
  const named=info.filter(b=>b.tubeFaces&&FRAME_NAME.test(b.name));const use=new Set((named.length?named:info.filter(b=>b.tubeFaces)).map(b=>b.vol));
  return info.map(b=>({...b,use:use.has(b.vol)}))}
function tubesFromSamples(text,{vols}={}){
  const {faces,curves,bodies}=parseSamples(text);const all=faces.map(facePiece).filter(Boolean);const warnings=[];
  const binfo=pickBodies(bodies,all);const use=vols?new Set(vols):new Set(binfo.filter(b=>b.use).map(b=>b.vol));
  binfo.forEach(b=>b.use=use.has(b.vol));const pieces=all.filter(p=>p.vol===0||use.has(p.vol));
  // group by body, then by centreline
  const groups=[];
  for(const p of pieces){const g=groups.find(g=>g.vol===p.vol&&p.vol!==0&&g.type===p.type&&sameAxis(g.pieces[0],p,Math.max(0.6,0.15*Math.min(g.pieces[0].r,p.r))));
    if(g)g.pieces.push(p);else groups.push({vol:p.vol,type:p.type,pieces:[p]})}
  const segs=[];
  for(const g of groups){const rs=g.pieces.map(p=>p.r),Ro=Math.max(...rs),Rmin=Math.min(...rs),Ri=Rmin<0.985*Ro?Rmin:null;
    const ref=g.pieces.reduce((a,b)=>b.r>=a.r?b:a);let line;
    if(g.type==='Cylinder'){// span every piece along the axis
      const a=ref.pts[0],d=V.unit(V.sub(ref.pts[ref.pts.length-1],a));let lo=Infinity,hi=-Infinity;for(const p of g.pieces)for(const q of p.pts){const t=V.dot(V.sub(q,a),d);lo=Math.min(lo,t);hi=Math.max(hi,t)}
      line=[V.add(a,V.mul(d,lo)),V.add(a,V.mul(d,hi))]}else{const q=ref.pts;line=[q[0],q[Math.floor(q.length/2)],q[q.length-1]]} // a bend becomes two straight members
    for(let i=0;i<line.length-1;i++)if(V.dist(line[i],line[i+1])>0.5)segs.push({a:line[i],b:line[i+1],Ro,Ri,vol:g.vol,bend:g.type==='Torus'})}
  // loose curves only when there are no tube bodies (a 3D-sketch export); next to solids they are leftover sweep paths
  if(!pieces.length)for(const c of curves){const pts=c.pts.filter(Boolean);if(pts.length<2)continue;
    const line=c.type==='Line'?[pts[0],pts[pts.length-1]]:[pts[0],pts[Math.floor(pts.length/4)],pts[Math.floor(pts.length/2)],pts[Math.floor(3*pts.length/4)],pts[pts.length-1]];
    for(let i=0;i<line.length-1;i++)if(V.dist(line[i],line[i+1])>0.5)segs.push({a:line[i],b:line[i+1],Ro:null,Ri:null,vol:-c.tag,bend:c.type!=='Line'})}
  if(!segs.length)warnings.push('No round tubes or sketch lines were found. Export the frame as solid bodies (weldment) or the 3D sketch as STEP or IGES.');
  return {segs,warnings,faces:faces.length,tubeFaces:pieces.length,bodies:binfo}}

// join tube ends to the tubes they meet, merge nodes, split tubes at nodes along them
function buildFrame(segs,{defaultRo=12.7,nodeTol}={}){
  const R=s=>s.Ro||defaultRo;
  // slivers (bend pieces left between joints in a fused frame) only confuse the joining; the gap they leave is bridged below
  segs=segs.filter(s=>V.dist(s.a,s.b)>=0.6*R(s)).map(s=>({...s,a:s.a.slice(),b:s.b.slice()}));
  // 1. ends of one body that touch (bends to straights) and sketch lines that meet
  const ends=[];segs.forEach((s,i)=>{ends.push({i,k:'a'});ends.push({i,k:'b'})});
  // 2. an end that stops near another tube: move it onto that tube's centreline
  const splits=segs.map(()=>[]);
  for(const e of ends){const s=segs[e.i],E=s[e.k],O=s[e.k==='a'?'b':'a'],d=V.unit(V.sub(E,O));
    // already meets another end, or lies on another centreline?
    let best=null;
    for(let j=0;j<segs.length;j++){if(j===e.i)continue;const o=segs[j];
      if(V.dist(E,o.a)<0.75*R(s)||V.dist(E,o.b)<0.75*R(s)){const q=V.dist(E,o.a)<V.dist(E,o.b)?o.a:o.b;const sc=V.dist(E,q)*0.5;if(!best||sc<best.score)best={score:sc,p:V.mul(V.add(E,q),0.5),j,end:true};continue}
      const od=V.sub(o.b,o.a),oL=V.len(od);const ll=lineLine(E,d,o.a,V.unit(od));
      if(!ll){// (nearly) parallel: a bend running into a straight, or two pieces of one tube
        const sd=segDist(E,o.a,o.b);if(sd.d<1.3*R(s)){const score=sd.d;if(!best||score<best.score)best={score,p:sd.q,j,end:sd.tc===0||sd.tc===1}}continue}
      {// fallback: the end sits on the outside of another tube (welded onto a bend, say) even if the centrelines miss
        const sd=segDist(E,o.a,o.b);if(sd.d<R(o)+R(s)){const score=sd.d+3*R(s)+10;if(!best||score<best.score)best={score,p:sd.q,j,end:sd.tc===0||sd.tc===1}}}
      const ext=ll.s,gap=V.dist(ll.p,ll.q),reach=R(o)+R(s)+3;
      if(gap>0.5*(R(o)+R(s))||ext<-R(o)-2||ext>reach*1.6)continue;
      if(ll.t<-reach||ll.t>oL+reach)continue;
      const score=Math.abs(ext)+gap;if(!best||score<best.score)best={score,p:ll.q,j,t:ll.t/oL}}
    if(best){s[e.k]=best.p;if(!best.end)splits[best.j].push(best.p)}}
  // 3. cluster nodes
  const tol=nodeTol||Math.max(5,defaultRo);const nodes=[];
  const nodeOf=p=>{for(let i=0;i<nodes.length;i++)if(V.dist(nodes[i].x,p)<tol){const n=nodes[i];n.x=V.mul(V.add(V.mul(n.x,n.w),p),1/(n.w+1));n.w++;return i}nodes.push({x:p.slice(),w:1});return nodes.length-1};
  const ia=segs.map(s=>nodeOf(s.a)),ib=segs.map(s=>nodeOf(s.b));splits.forEach(l=>l.forEach(nodeOf));
  // 4. split every tube at the nodes that lie on it
  const members=[];const seen=new Set();
  segs.forEach((s,i)=>{const a=nodes[ia[i]].x,b=nodes[ib[i]].x;const inner=[];
    nodes.forEach((n,k)=>{if(k===ia[i]||k===ib[i])return;const sd=segDist(n.x,a,b);if(sd.d<tol&&sd.t>0.001&&sd.t<0.999)inner.push([sd.t,k])});
    inner.sort((x,y)=>x[0]-y[0]);const chain=[ia[i],...inner.map(x=>x[1]),ib[i]];
    for(let k=0;k<chain.length-1;k++){const n1=chain[k],n2=chain[k+1];if(n1===n2)continue;const key=Math.min(n1,n2)+'-'+Math.max(n1,n2);if(seen.has(key))continue;seen.add(key);
      members.push({n1,n2,Ro:s.Ro,Ri:s.Ri,bend:s.bend})}});
  // 5. drop nodes no tube uses, count separate pieces
  const used=new Set(members.flatMap(m=>[m.n1,m.n2]));const map={};const out=[];nodes.forEach((n,i)=>{if(used.has(i)){map[i]=out.length;out.push(n.x)}});
  members.forEach(m=>{m.n1=map[m.n1];m.n2=map[m.n2]});
  const parent=out.map((_,i)=>i);const find=i=>parent[i]===i?i:(parent[i]=find(parent[i]));members.forEach(m=>{parent[find(m.n1)]=find(m.n2)});
  const parts=new Set(out.map((_,i)=>find(i))).size;
  return {nodes:out,members,parts}}

// place the frame in the website frame and pick tube sizes
function toChassis(fr,{fwd='-x',up='+z',frontAxle=0,ground=0}={}){
  const M=STL.frameMatrix(fwd,up);const tr=p=>[V.dot(M[0],p)-frontAxle,V.dot(M[1],p),V.dot(M[2],p)-ground];
  const nodes=fr.nodes.map((p,i)=>({id:'N'+(i+1),x:tr(p).map(v=>Math.round(v*10)/10)}));
  const members=fr.members.map(m=>{const out={n1:m.n1,n2:m.n2,g:'rear'};if(m.Ro){out.D=Math.round(m.Ro*2*100)/100;if(m.Ri)out.t=Math.round((m.Ro-m.Ri)*100)/100}return out});
  return {nodes,members}}

function importFrame(samplesText,opts={}){const t=tubesFromSamples(samplesText,opts);const fr=buildFrame(t.segs,opts);const ch=toChassis(fr,opts);
  const warnings=[...t.warnings];if(fr.parts>1)warnings.push(`The frame is in ${fr.parts} separate pieces. Some tube ends did not reach another tube, so check the joints in the Chassis tab.`);
  const sized=ch.members.filter(m=>m.D).length;if(ch.members.length&&sized<ch.members.length)warnings.push(`${ch.members.length-sized} of ${ch.members.length} tubes have no size in the file (sketch lines), so they use their group's size.`);
  return {...ch,parts:fr.parts,warnings,bodies:t.bodies}}

module.exports={parseSamples,circle3,facePiece,tubesFromSamples,buildFrame,toChassis,importFrame};
