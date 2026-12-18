// 3D frame (beam) FEA, spaceframe generator, double-wishbone statics.
window.FS = window.FS || {};
(function(){
const V = {
  sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],
  mul:(a,s)=>[a[0]*s,a[1]*s,a[2]*s], dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
  len:a=>Math.hypot(a[0],a[1],a[2]), norm:a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
};
FS.V = V;

// Dense Gaussian elimination with partial pivoting and relative singularity tolerance. A is array of Float64Array rows (modified).
function solve(A,b){
  const n=b.length; if(!n) return null;
  let normA=0;
  for(let i=0;i<n;i++){const ri=A[i];for(let j=0;j<n;j++){const v=Math.abs(ri[j]);if(!Number.isFinite(v))return null;if(v>normA)normA=v}}
  const tol=Math.max(1e-12, normA*1e-12);
  for(let k=0;k<n;k++){
    let p=k,mx=Math.abs(A[k][k]);
    for(let i=k+1;i<n;i++){const v=Math.abs(A[i][k]);if(v>mx){mx=v;p=i}}
    if(!Number.isFinite(mx)||mx<tol) return null;
    if(p!==k){const t=A[k];A[k]=A[p];A[p]=t;const tb=b[k];b[k]=b[p];b[p]=tb}
    const rk=A[k],piv=rk[k];
    for(let i=k+1;i<n;i++){const ri=A[i];const f=ri[k]/piv;if(f===0)continue;for(let j=k;j<n;j++)ri[j]-=f*rk[j];b[i]-=f*b[k]}
  }
  const x=new Float64Array(n);
  for(let i=n-1;i>=0;i--){let s=b[i];const ri=A[i];for(let j=i+1;j<n;j++)s-=ri[j]*x[j];const xi=s/ri[i];if(!Number.isFinite(xi))return null;x[i]=xi}
  return x;
}
FS.solve = solve;

// ---------- Spaceframe generator ----------
// x: rearward from front axle (mm), y: left (+), z: up from ground.
FS.defaultFrameParams = ()=>({
  fbX:-450, fbW:300, fbH:430, frontBoxW:400, hoopX:450, hoopTopZ:660, hoopW:540, sisZ:320, cockpitW:600,
  mainX:1080, mainTopZ:1160, mainTopW:300, shoulderZ:620, rearW:500, rearTopZ:520, floorZ:100,
});
FS.buildFrame = function(p, veh){
  const L=veh.wheelbase;
  const S=[
    {k:'FB', x:p.fbX, pts:{lo:[p.fbW/2,p.floorZ+20], up:[p.fbW/2,p.fbH]}},
    {k:'F1', x:-110, pts:{lo:[p.frontBoxW/2,p.floorZ+10], mid:[p.frontBoxW/2,300], up:[p.frontBoxW/2*0.95,p.fbH]}},
    {k:'F2', x:150, pts:{lo:[p.frontBoxW/2+20,p.floorZ+5], mid:[p.frontBoxW/2+20,300], up:[p.frontBoxW/2,p.fbH]}},
    {k:'FH', x:p.hoopX, pts:{lo:[p.cockpitW/2-30,p.floorZ], mid:[p.cockpitW/2,p.sisZ], up:[p.hoopW/2*0.75,p.hoopTopZ]}},
    {k:'CK', x:(p.hoopX+p.mainX)/2, pts:{lo:[p.cockpitW/2-10,p.floorZ], mid:[p.cockpitW/2+5,p.sisZ]}},
    {k:'MH', x:p.mainX, pts:{lo:[p.cockpitW/2-10,p.floorZ], mid:[p.cockpitW/2,p.sisZ], sh:[p.cockpitW/2-50,p.shoulderZ], up:[p.mainTopW/2,p.mainTopZ]}},
    {k:'R1', x:L-80, pts:{lo:[p.rearW/2,p.floorZ+20], mid:[p.rearW/2,300], up:[p.rearW/2,p.rearTopZ]}},
    {k:'R2', x:L+120, pts:{lo:[p.rearW/2-20,p.floorZ+30], mid:[p.rearW/2-20,300], up:[p.rearW/2-20,p.rearTopZ]}},
  ];
  const nodes=[], idx={};
  for(const s of S) for(const lv in s.pts) for(const side of ['L','R']){
    const [y,z]=s.pts[lv]; const id=`${s.k}.${lv}${side}`; idx[id]=nodes.length;
    nodes.push({id, x:[s.x, side==='L'?y:-y, z], st:s.k, lv});
  }
  const mem=[]; const seen=new Set();
  const add=(a,b,g,both=true)=>{for(const sd of both?['L','R']:['']){
      const A=sd?a+sd:a, B=sd?b+sd:b; const key=[A,B].sort().join('|'); if(seen.has(key)||!(A in idx)||!(B in idx))continue; seen.add(key);
      mem.push({n1:idx[A],n2:idx[B],g})}};
  const cross=(a,b,g)=>add(a+'L',b+'R',g,false);
  // longitudinals
  add('FB.lo','F1.lo','bulkheadSupport');add('F1.lo','F2.lo','bulkheadSupport');add('F2.lo','FH.lo','bulkheadSupport');
  add('FB.up','F1.up','bulkheadSupport');add('F1.up','F2.up','bulkheadSupport');add('F2.up','FH.mid','bulkheadSupport');
  add('F1.mid','F2.mid','frontBox');add('F2.mid','FH.mid','frontBox');
  add('FH.lo','CK.lo','sideImpact');add('CK.lo','MH.lo','sideImpact');
  add('FH.mid','CK.mid','sideImpact');add('CK.mid','MH.mid','sideImpact');
  add('FH.mid','CK.lo','sideImpact');add('CK.lo','MH.mid','sideImpact');
  add('MH.lo','R1.lo','rear');add('R1.lo','R2.lo','rear');add('R1.mid','R2.mid','rear');add('R1.up','R2.up','rear');
  add('MH.mid','R1.mid','rear');add('MH.lo','R1.mid','rear');
  // hoops
  add('FH.lo','FH.mid','frontHoop');add('FH.mid','FH.up','frontHoop');cross('FH.up','FH.up','frontHoop');
  add('MH.lo','MH.mid','mainHoop');add('MH.mid','MH.sh','mainHoop');add('MH.sh','MH.up','mainHoop');cross('MH.up','MH.up','mainHoop');cross('MH.sh','MH.sh','mainHoop');
  // bracing
  add('FH.up','F2.up','hoopBracing');add('F2.up','F1.up','hoopBracing');
  add('MH.up','R1.up','hoopBracing');add('R1.up','R1.mid','braceSupport');add('R1.mid','R1.lo','braceSupport');add('R1.up','MH.mid','braceSupport');
  // bulkhead & stations
  add('FB.lo','FB.up','bulkhead');cross('FB.lo','FB.lo','bulkhead');cross('FB.up','FB.up','bulkhead');cross('FB.lo','FB.up','bulkhead');
  for(const k of ['F1','F2']){add(k+'.lo',k+'.mid','frontBox');add(k+'.mid',k+'.up','frontBox');cross(k+'.lo',k+'.lo','frontBox');cross(k+'.up',k+'.up','frontBox');}
  cross('F1.lo','F2.lo','frontBox');cross('F1.up','F2.up','frontBox');
  add('FB.lo','F1.mid','bulkheadSupport');add('F1.lo','F2.mid','frontBox');add('F2.lo','FH.mid','bulkheadSupport');
  cross('FB.lo','F1.lo','frontBox');cross('FB.up','F1.up','frontBox');
  cross('FH.lo','FH.lo','floor');cross('CK.lo','CK.lo','floor');cross('MH.lo','MH.lo','floor');
  cross('FH.lo','CK.lo','floor');cross('CK.lo','MH.lo','floor');add('CK.lo','CK.mid','floor');
  for(const k of ['R2']){add(k+'.lo',k+'.mid','rear');add(k+'.mid',k+'.up','rear');cross(k+'.lo',k+'.lo','rear');cross(k+'.up',k+'.up','rear');cross(k+'.lo',k+'.up','rear');}
  cross('R1.lo','R1.lo','rear');cross('MH.lo','R1.lo','rear');cross('R1.lo','R2.lo','rear');
  add('R1.lo','R2.mid','rear');add('R1.mid','R2.up','rear');
  return {nodes, members:mem, idx};
};

// ---------- Frame solver ----------
// model: {nodes:[{x}], members:[{n1,n2,sec:{A,Iy,Iz,J}, mat:{E,G}}]}, loads: Float64Array(6n), fixed: Set of dof indices
FS.isConnected = function(model, fixed){
  const nn=model&&model.nodes?model.nodes.length:0;
  if(!nn||!model.members||!model.members.length) return false;
  const adj=Array.from({length:nn},()=>[]);
  const used=new Set();
  for(const m of model.members){
    if(m.n1<0||m.n1>=nn||m.n2<0||m.n2>=nn||m.n1===m.n2) return false;
    adj[m.n1].push(m.n2); adj[m.n2].push(m.n1); used.add(m.n1); used.add(m.n2);
  }
  const seeds=[];
  if(fixed&&fixed.size){for(const dof of fixed){const ni=Math.floor(dof/6);if(used.has(ni))seeds.push(ni)}}
  else seeds.push(used.values().next().value);
  if(!seeds.length) return false;
  const vis=new Set(seeds); const q=[...seeds];
  while(q.length){const u=q.pop();for(const v of adj[u])if(!vis.has(v)){vis.add(v);q.push(v)}}
  for(const u of used) if(!vis.has(u)) return false;
  return true;
};
FS.solveFrame = function(model, loads, fixed){
  if(!model||!model.nodes||!model.nodes.length||!model.members||!model.members.length) return null;
  if(!FS.isConnected(model, fixed)) return null;
  const nn=model.nodes.length, nd=6*nn;
  const K=Array.from({length:nd},()=>new Float64Array(nd));
  const elems=[];
  const usedNodes=new Uint8Array(nn);
  for(const m of model.members){
    const a=model.nodes[m.n1].x,b=model.nodes[m.n2].x; const d=V.sub(b,a); const L=V.len(d);
    if(!(L>1e-6)) return null;
    const ex=V.mul(d,1/L);
    let ref=Math.abs(ex[2])>0.95?[1,0,0]:[0,0,1]; const ey=V.norm(V.cross(ref,ex)); const ez=V.cross(ex,ey);
    const R=[ex,ey,ez];
    const {A,I,J}=m.sec; const E=m.mat.E*1e3, G=m.mat.E*1e3/(2*(1+m.mat.nu)); // N/mm2
    if(!(A>0&&I>0&&J>0&&E>0&&G>0)) return null;
    usedNodes[m.n1]=1; usedNodes[m.n2]=1;
    const k=localK(E,G,A,I,I,J,L);
    // T = blockdiag(R x4); Kg = T^T k T
    const T=new Float64Array(144); for(let blk=0;blk<4;blk++)for(let i=0;i<3;i++)for(let j=0;j<3;j++)T[(blk*3+i)*12+blk*3+j]=R[i][j];
    const kT=mm(k,T,12), Kg=mtm(T,kT,12);
    const dofs=[]; for(let i=0;i<6;i++)dofs.push(6*m.n1+i); for(let i=0;i<6;i++)dofs.push(6*m.n2+i);
    for(let i=0;i<12;i++){const Ki=K[dofs[i]];for(let j=0;j<12;j++)Ki[dofs[j]]+=Kg[i*12+j]}
    elems.push({k,T,dofs,L,R});
  }
  const b=Float64Array.from(loads);
  for(const f of fixed){for(let j=0;j<nd;j++){K[f][j]=0;K[j][f]=0}K[f][f]=1;b[f]=0}
  // Stabilize only completely unused isolated nodes so they do not make K singular
  for(let i=0;i<nn;i++){if(!usedNodes[i]){for(let c=0;c<6;c++){const d=6*i+c;K[d][d]=1;b[d]=0}}}
  const u=solve(K,b); if(!u) return null;
  let bad=false;
  const res=model.members.map((m,ei)=>{
    const e=elems[ei]; const ug=new Float64Array(12); for(let i=0;i<12;i++)ug[i]=u[e.dofs[i]];
    const ul=new Float64Array(12); for(let i=0;i<12;i++){let s=0;for(let j=0;j<12;j++)s+=e.T[i*12+j]*ug[j];ul[i]=s}
    const f=new Float64Array(12); for(let i=0;i<12;i++){let s=0;for(let j=0;j<12;j++)s+=e.k[i*12+j]*ul[j];f[i]=s}
    const N=-f[0]; // tension positive
    const sec=m.sec; const Mi=Math.hypot(f[4],f[5]), Mj=Math.hypot(f[10],f[11]); const Mmax=Math.max(Mi,Mj); const Tq=Math.abs(f[3]);
    const sig=Math.abs(N)/sec.A + Mmax/sec.Z; const tau=Tq*(sec.D/2)/sec.J; const vm=Math.sqrt(sig*sig+3*tau*tau);
    const Pcr=Math.PI**2*m.mat.E*1e3*sec.I/(e.L*e.L);
    const buck=N<0?-N/Pcr:0;
    if(!Number.isFinite(vm)||!Number.isFinite(N)||!Number.isFinite(buck)) bad=true;
    return {N,M:Mmax,T:Tq,vm,sigAx:N/sec.A,L:e.L,buck};
  });
  if(bad) return null;
  return {u,res};
};
function localK(E,G,A,Iy,Iz,J,L){
  const k=new Float64Array(144); const s=(i,j,v)=>{k[i*12+j]+=v; if(i!==j)k[j*12+i]+=v};
  const a=E*A/L, t=G*J/L;
  s(0,0,a);s(6,6,a);s(0,6,-a); s(3,3,t);s(9,9,t);s(3,9,-t);
  // bending in local xy plane (v, rz): dofs 1,5,7,11 with Iz
  let c1=12*E*Iz/L**3,c2=6*E*Iz/L**2,c3=4*E*Iz/L,c4=2*E*Iz/L;
  s(1,1,c1);s(7,7,c1);s(1,7,-c1);s(1,5,c2);s(1,11,c2);s(5,7,-c2);s(7,11,-c2);s(5,5,c3);s(11,11,c3);s(5,11,c4);
  // bending in local xz plane (w, ry): dofs 2,4,8,10 with Iy
  c1=12*E*Iy/L**3;c2=6*E*Iy/L**2;c3=4*E*Iy/L;c4=2*E*Iy/L;
  s(2,2,c1);s(8,8,c1);s(2,8,-c1);s(2,4,-c2);s(2,10,-c2);s(4,8,c2);s(8,10,c2);s(4,4,c3);s(10,10,c3);s(4,10,c4);
  return k;
}
function mm(A,B,n){const C=new Float64Array(n*n);for(let i=0;i<n;i++)for(let k=0;k<n;k++){const a=A[i*n+k];if(!a)continue;for(let j=0;j<n;j++)C[i*n+j]+=a*B[k*n+j]}return C}
function mtm(A,B,n){const C=new Float64Array(n*n);for(let k=0;k<n;k++)for(let i=0;i<n;i++){const a=A[k*n+i];if(!a)continue;for(let j=0;j<n;j++)C[i*n+j]+=a*B[k*n+j]}return C}

// ---------- Double wishbone statics ----------
// hp (left corner, mm): {ucaF,ucaR,ucaO,lcaF,lcaR,lcaO,pushI,pushO,tieI,tieO,cp}
FS.SUSP_LINKS=[['ucaF','ucaO','UCA front leg'],['ucaR','ucaO','UCA rear leg'],['lcaF','lcaO','LCA front leg'],['lcaR','lcaO','LCA rear leg'],['pushI','pushO','Pushrod'],['tieI','tieO','Tie rod / toe link']];
FS.defaultSusp = (veh, rear)=>{
  const t=(rear?veh.trackR:veh.trackF)/2, x0=rear?veh.wheelbase:0, R=veh.tyreD/2;
  return rear? {
    lcaF:[x0-80,240,140], lcaR:[x0+120,230,150], lcaO:[x0,t-75,125],
    ucaF:[x0-80,240,300], ucaR:[x0+120,230,300], ucaO:[x0+10,t-95,335],
    pushO:[x0,t-95,150], pushI:[x0+110,225,500], tieO:[x0+75,t-80,140], tieI:[x0+120,230,130],
    cp:[x0,t,0]
  }:{
    lcaF:[-110,200,120], lcaR:[150,220,115], lcaO:[0,t-70,125],
    ucaF:[-110,200,300], ucaR:[150,220,300], ucaO:[-10,t-90,330],
    pushO:[0,t-90,145], pushI:[150,200,430], tieO:[-70,t-75,150], tieI:[-110,200,110],
    cp:[0,t,0]
  };
};
// Solve 6 link forces (tension +) for contact force F [Fx,Fy,Fz] (N) at cp. side: +1 left, -1 right (mirror y)
FS.solveCorner = function(hp, F, side=1){
  const m=p=>[p[0],p[1]*side,p[2]];
  const A=Array.from({length:6},()=>new Float64Array(6)); const b=new Float64Array(6);
  const cp=m(hp.cp);
  FS.SUSP_LINKS.forEach(([i,o],j)=>{
    const pi=m(hp[i]),po=m(hp[o]); const u=V.norm(V.sub(pi,po)); const r=V.sub(po,cp); const mo=V.cross(r,u);
    for(let k=0;k<3;k++){A[k][j]=u[k];A[3+k][j]=mo[k]}
  });
  for(let k=0;k<3;k++){b[k]=-F[k];b[3+k]=0}
  const x=solve(A,b); if(!x) return null;
  return FS.SUSP_LINKS.map(([i,o,name],j)=>{const pi=m(hp[i]),po=m(hp[o]);const u=V.norm(V.sub(pi,po));
    return {name,force:x[j],inb:pi,out:po,len:V.len(V.sub(pi,po)),onChassis:V.mul(u,-x[j])}});
};
// Front-view roll centre & camber geometry (left corner)
FS.rollCentre = function(hp){
  const mid=(a,b)=>[(a[1]+b[1])/2,(a[2]+b[2])/2];
  const ui=mid(hp.ucaF,hp.ucaR), uo=[hp.ucaO[1],hp.ucaO[2]], li=mid(hp.lcaF,hp.lcaR), lo=[hp.lcaO[1],hp.lcaO[2]];
  const kpi=Math.atan2(hp.lcaO[1]-hp.ucaO[1], hp.ucaO[2]-hp.lcaO[2])*180/Math.PI;
  const cp=[hp.cp[1],0];
  const ic=intersect(ui,uo,li,lo);
  if(!ic){
    // Parallel wishbones: IC at infinity along arm slope; RC line passes through contact patch parallel to arms
    const dy=uo[0]-ui[0], dz=uo[1]-ui[1];
    const rcz=Math.abs(dy)>1e-9 ? -cp[0]*(dz/dy) : 0;
    return {ic:null, rcz, fvsa:Infinity, fvsaSigned:Infinity, kpi, parallel:true};
  }
  // line from cp to IC, crosses y=0
  const denom=cp[0]-ic[0];
  const rcz=Math.abs(denom)>1e-9 ? cp[1]+(cp[0]/denom)*(ic[1]-cp[1]) : 0;
  const fvsa=Math.hypot(ic[0]-cp[0],ic[1]);
  // Positive when IC is inboard of contact patch (normal negative camber gain in bump), negative if outboard
  const fvsaSigned=ic[0]<cp[0]?fvsa:-fvsa;
  return {ic, rcz, fvsa, fvsaSigned, kpi, parallel:false};
};
function intersect(a,b,c,d){const r=[b[0]-a[0],b[1]-a[1]],s=[d[0]-c[0],d[1]-c[1]];const den=r[0]*s[1]-r[1]*s[0];if(Math.abs(den)<1e-9)return null;const t=((c[0]-a[0])*s[1]-(c[1]-a[1])*s[0])/den;return [a[0]+t*r[0],a[1]+t*r[1]]}

// Corner contact loads for a load case. masses: sprung mass kg, xs (mm from front axle), zs (cg height)
// ax: braking decel g (+ = braking), ay: lateral g (+ = turning left => load to right wheels), nz: vertical g
FS.cornerLoads = function(veh, M, xs, zs, ax, ay, nz){
  const g=9.81, L=Math.max(1,veh.wheelbase), W=M*g*nz;
  const FzFraw=W*(L-xs)/L + M*g*ax*zs/L, FzRraw=W*xs/L - M*g*ax*zs/L;
  const Wpos=Math.max(0,W);
  const FzF=Math.max(0,Math.min(Wpos,FzFraw)), FzR=Math.max(0,Math.min(Wpos,FzRraw));
  const dLat=M*g*ay*zs; const lf=veh.rollFront/100;
  const dFraw=dLat*lf/Math.max(1,veh.trackF), dRraw=dLat*(1-lf)/Math.max(1,veh.trackR);
  // Cap lateral load transfer at each axle's vertical load so wheel lift preserves total vertical/lateral equilibrium
  const dF=Math.sign(dFraw)*Math.min(Math.abs(dFraw), FzF/2);
  const dR=Math.sign(dRraw)*Math.min(Math.abs(dRraw), FzR/2);
  const Fz={FL:FzF/2-dF, FR:FzF/2+dF, RL:FzR/2-dR, RR:FzR/2+dR};
  const lifted=[];
  if(FzFraw<0||FzF/2-Math.abs(dFraw)<-1e-3) lifted.push(dFraw>=0?'FL':'FR');
  if(FzRraw<0||FzR/2-Math.abs(dRraw)<-1e-3) lifted.push(dRraw>=0?'RL':'RR');
  const FyF=M*g*ay*(L-xs)/L, FyR=M*g*ay*xs/L;
  const out={}; const sumF=FzF||1, sumR=FzR||1, sumAll=(FzF+FzR)||1;
  for(const c of ['FL','FR','RL','RR']){const fz=Math.max(0,Fz[c]);const front=c[0]==='F';
    // x rearward: braking force on the car points +x; lateral tyre force points toward the turn centre (+y for ay>0)
    out[c]=[M*g*ax*fz/sumAll, (front?FyF*fz/sumF:FyR*fz/sumR), fz];}
  return {loads:out, Fz, lifted};
};
})();
