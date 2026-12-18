// Virtual wind tunnel: mesh import, surface-pressure body drag estimate, vortex-lattice wings with ground effect.
(function(){
const LS='fs.aero';
const AX={'+x':[0,1],'-x':[0,-1],'+y':[1,1],'-y':[1,-1],'+z':[2,1],'-z':[2,-1]};
const UNIT_SCALE={mm:1,cm:10,m:1000,in:25.4};
const UNIT_NAMES={mm:'millimetres',cm:'centimetres',m:'metres',in:'inches'};

function defaultAeroState(){
  return {
    V:60, rho:1.15, units:'mm', fwd:'-x', up:'+z', flip:false, noseAhead:650, groundIt:true,
    ClAbody:0, demo:'classic',
    wings:{
      front:{on:true,span:1400,x:-850,z:60,gap:300,ep:240,els:[{c:300,a:1,m:5,g:0,o:0},{c:180,a:14,m:6,g:12,o:15},{c:140,a:28,m:5,g:12,o:15}]},
      rear:{on:true,span:1100,x:1400,z:780,gap:0,ep:300,els:[{c:320,a:5,m:7,g:0,o:0},{c:220,a:25,m:6,g:14,o:20},{c:160,a:38,m:5,g:14,o:20}]}
    },
    tab:'front', mesh:null, raw:null, meshName:'', unitNote:'', body:null, wingRes:{}, wingErr:{front:'',rear:''}
  };
}
function sanitizeWing(w, def){
  if(!w||typeof w!=='object') return FS.clone(def);
  const els = Array.isArray(w.els)&&w.els.length ? w.els.slice(0,4).map((e,i)=>({
    c:FS.clampNum(e.c,10,1500,def.els[Math.min(i,def.els.length-1)].c),
    a:FS.clampNum(e.a,-45,85,def.els[Math.min(i,def.els.length-1)].a),
    m:FS.clampNum(e.m,-15,25,def.els[Math.min(i,def.els.length-1)].m),
    g:i===0?0:FS.clampNum(e.g,0,200,12),
    o:i===0?0:FS.clampNum(e.o,-200,200,15),
  })) : FS.clone(def.els);
  return {
    on: !!w.on,
    span: FS.clampNum(w.span, 0, 3000, def.span),
    x: FS.clampNum(w.x, -2500, 4000, def.x),
    z: FS.clampNum(w.z, -200, 2000, def.z),
    gap: FS.clampNum(w.gap, 0, 2000, def.gap||0),
    ep: FS.clampNum(w.ep, 0, 1000, def.ep),
    els
  };
}
function applyAeroData(target, raw){
  const def=defaultAeroState();
  const s=raw&&typeof raw==='object'?raw:{};
  target.V=FS.clampNum(s.V, 10, 200, def.V);
  target.rho=FS.clampNum(s.rho, 0.8, 1.4, def.rho);
  target.units=UNIT_SCALE[s.units]?s.units:def.units;
  target.fwd=AX[s.fwd]?s.fwd:def.fwd;
  target.up=AX[s.up]?s.up:def.up;
  if(AX[target.fwd][0]===AX[target.up][0]){target.fwd='-x';target.up='+z'}
  target.flip=false; // normals handled winding-independently
  target.noseAhead=FS.clampNum(s.noseAhead, 0, 2000, def.noseAhead);
  target.groundIt=s.groundIt!==undefined?!!s.groundIt:def.groundIt;
  target.ClAbody=FS.clampNum(s.ClAbody, -5, 5, def.ClAbody);
  target.demo=(s.demo==='fs27-evo'||s.demo==='classic')?s.demo:'classic';
  target.wings={
    front:sanitizeWing(s.wings&&s.wings.front, def.wings.front),
    rear:sanitizeWing(s.wings&&s.wings.rear, def.wings.rear)
  };
  target.mesh=null; target.raw=null; target.meshName=''; target.unitNote=''; target.body=null;
  target.wingRes={}; target.wingErr={front:'',rear:''};
}

const st=FS.aero=defaultAeroState();
try{const s=JSON.parse(localStorage.getItem(LS)||'null');if(s)applyAeroData(st,s)}catch(e){}
const save=()=>{try{localStorage.setItem(LS,JSON.stringify({
  V:st.V,rho:st.rho,units:st.units,fwd:st.fwd,up:st.up,flip:false,
  noseAhead:st.noseAhead,groundIt:st.groundIt,ClAbody:st.ClAbody,demo:st.demo,wings:st.wings
}))}catch(e){}};

// ---------- Mesh parsing ----------
function parseSTL(buf){
  const dv=new DataView(buf); const n=buf.byteLength>=84?dv.getUint32(80,true):0;
  if(buf.byteLength===84+n*50&&n>0){
    const p=new Float32Array(n*9);
    for(let i=0;i<n;i++){const o=84+i*50+12;for(let k=0;k<9;k++)p[i*9+k]=dv.getFloat32(o+k*4,true)}
    return p;
  }
  const txt=new TextDecoder().decode(buf);
  const re=/vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g;
  const a=[]; let m; while((m=re.exec(txt)))a.push(+m[1],+m[2],+m[3]);
  if(!a.length||a.length%9!==0) throw new Error('No complete triangles found. Is this an STL file?');
  return new Float32Array(a);
}
function parseOBJ(txt){
  const v=[],out=[];
  for(const line of txt.split('\n')){
    const s=line.trim().split(/\s+/);
    if(s[0]==='v'&&s.length>=4)v.push([+s[1],+s[2],+s[3]]);
    else if(s[0]==='f'&&s.length>=4){
      const ids=s.slice(1).map(t=>{const i=parseInt(t,10);return i<0?v.length+i:i-1});
      for(let k=1;k<ids.length-1;k++)for(const id of [ids[0],ids[k],ids[k+1]]){if(v[id])out.push(...v[id])}
    }
  }
  if(!out.length)throw new Error('No faces found in OBJ.');
  return new Float32Array(out);
}

// Auto-detect STL/OBJ units once on load: pick the unique unit putting longest side in 2.0–4.0 m.
function detectUnits(raw){
  if(!raw||raw.length<9) return {unit:null, lenM:0, note:''};
  const mn=[Infinity,Infinity,Infinity], mx=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<raw.length;i+=3)for(let k=0;k<3;k++){
    const v=raw[i+k]; if(!Number.isFinite(v))continue;
    if(v<mn[k])mn[k]=v; if(v>mx[k])mx[k]=v;
  }
  const span=Math.max(mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]);
  if(!(span>0&&Number.isFinite(span))) return {unit:null, lenM:0, note:'Mesh has zero size.'};
  const matches=[];
  for(const [u,mmPerUnit] of Object.entries(UNIT_SCALE)){
    const lenM=span*mmPerUnit/1000;
    if(lenM>=2.0&&lenM<=4.0) matches.push({u,lenM});
  }
  if(matches.length===1){
    const m=matches[0];
    return {unit:m.u, lenM:m.lenM, note:`Detected ${UNIT_NAMES[m.u]} (${m.lenM.toFixed(2)} m long) — adjust File units below if needed.`};
  }
  const curLenM=span*(UNIT_SCALE[st.units]||1)/1000;
  return {unit:null, lenM:curLenM, note:`Longest dimension is ${curLenM.toFixed(2)} m in ${st.units} (expected 2.0–4.0 m for a full car). Check File units if this looks off.`};
}

// raw -> internal (mm): x rearward (flow direction), y left, z up
function orient(raw, opts){
  const o=opts||st;
  const s=UNIT_SCALE[o.units]||1; const f=AX[o.fwd],u=AX[o.up];
  if(!f||!u||f[0]===u[0]) throw new Error('Forward and up axes must be different.');
  const out=new Float32Array(raw.length);
  for(let i=0;i<raw.length;i+=3){const fx=raw[i+f[0]]*f[1]*s,uz=raw[i+u[0]]*u[1]*s;out[i]=-fx;out[i+2]=uz}
  const fv=[0,0,0],uv=[0,0,0];fv[f[0]]=f[1];uv[u[0]]=u[1];
  const lv=[uv[1]*fv[2]-uv[2]*fv[1],uv[2]*fv[0]-uv[0]*fv[2],uv[0]*fv[1]-uv[1]*fv[0]];
  for(let i=0;i<raw.length;i+=3)out[i+1]=(raw[i]*lv[0]+raw[i+1]*lv[1]+raw[i+2]*lv[2])*s;
  let mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<out.length;i+=3)for(let k=0;k<3;k++){
    if(!Number.isFinite(out[i+k])) throw new Error('Mesh contains non-finite coordinates.');
    mn[k]=Math.min(mn[k],out[i+k]);mx[k]=Math.max(mx[k],out[i+k]);
  }
  const cy=(mn[1]+mx[1])/2;
  const nose=o.noseAhead??650, gnd=o.groundIt!==false;
  for(let i=0;i<out.length;i+=3){out[i]+=-nose-mn[0];out[i+1]-=cy;if(gnd)out[i+2]-=mn[2]}
  // Signed volume flip for clean 3D shading only (pressure drag is winding-independent).
  let vol=0;
  for(let i=0;i<out.length;i+=9){
    const a=[out[i],out[i+1],out[i+2]],b=[out[i+3],out[i+4],out[i+5]],c=[out[i+6],out[i+7],out[i+8]];
    vol+=FS.V.dot(a,FS.V.cross(b,c))/6;
  }
  if(vol<0)for(let i=0;i<out.length;i+=9)for(let k=0;k<3;k++){const t=out[i+3+k];out[i+3+k]=out[i+6+k];out[i+6+k]=t}
  return {pos:out,vol:Math.abs(vol)*1e-9};
}

// ---------- Procedural Demo Bodies (no wings; VLM adds wings) ----------
function demoMesh(kind){
  const v=FS.vehicle,tris=[];const R=v.tyreD/2;
  const fixPart=(start)=>{let c=[0,0,0];for(let i=start;i<tris.length;i++)c=FS.V.add(c,tris[i]);c=FS.V.mul(c,1/Math.max(1,tris.length-start));let vol=0;for(let i=start;i<tris.length;i+=3)vol+=FS.V.dot(FS.V.sub(tris[i],c),FS.V.cross(FS.V.sub(tris[i+1],c),FS.V.sub(tris[i+2],c)));if(vol<0)for(let i=start;i<tris.length;i+=3){const t=tris[i+1];tris[i+1]=tris[i+2];tris[i+2]=t}};
  const ring=(x,w,h,zc,n=20,p=3)=>{const r=[];for(let i=0;i<n;i++){const t=i/n*2*Math.PI;const c=Math.cos(t),s=Math.sin(t);r.push([x,w/2*Math.sign(c)*Math.abs(c)**(2/p),zc+h/2*Math.sign(s)*Math.abs(s)**(2/p)])}return r};
  const loft=(secs,n=20,p=3,yo=0)=>{const st0=tris.length;const rs=secs.map(s=>ring(s[0],s[1],s[2],s[3],n,p).map(q=>[q[0],q[1]+yo,q[2]]));for(let k=0;k<rs.length-1;k++)for(let i=0;i<n;i++){const a=rs[k][i],b=rs[k][(i+1)%n],c=rs[k+1][(i+1)%n],d=rs[k+1][i];tris.push(a,d,c,a,c,b)}
    const f=rs[0],l=rs[rs.length-1];const cf=[secs[0][0],yo,secs[0][3]],cl=[secs[secs.length-1][0],yo,secs[secs.length-1][3]];for(let i=0;i<n;i++){tris.push(cf,f[(i+1)%n],f[i]);tris.push(cl,l[i],l[(i+1)%n])}fixPart(st0)};
  const wheel=(x,yc)=>{const st0=tris.length;const n=28,W=v.tyreW;const a=[],b=[];for(let i=0;i<n;i++){const t=i/n*2*Math.PI;a.push([x+R*Math.cos(t),yc-W/2,R+R*Math.sin(t)]);b.push([x+R*Math.cos(t),yc+W/2,R+R*Math.sin(t)])}
    for(let i=0;i<n;i++){const j=(i+1)%n;tris.push(a[i],a[j],b[j],a[i],b[j],b[i]);tris.push([x,yc-W/2,R],a[j],a[i]);tris.push([x,yc+W/2,R],b[i],b[j])}fixPart(st0)};

  if(kind==='fs27-evo'){
    // FS27-Evo sculpted EV monocoque + wide sidepods + undertray/diffuser + main hoop/TSAC fairing + helmet + 16" wheels
    // Monocoque & nosecone (low nose <350mm forward of front tyres, rising to cockpit & EV TSAC bay)
    loft([
      [-640, 40, 35, 145],
      [-580, 185, 140, 165],
      [-430, 330, 290, 215],
      [-150, 440, 390, 260],
      [ 200, 540, 470, 295],
      [ 460, 660, 560, 335],
      [ 780, 700, 590, 350],
      [1070, 720, 680, 395],
      [1240, 680, 760, 445],
      [1480, 560, 640, 405],
      [1720, 420, 460, 355],
      [1820, 220, 280, 330],
    ], 24, 3.0);
    // Main hoop headrest / roll structure fairing (clean aero taper behind helmet, <1100mm)
    loft([
      [1030, 160, 280, 910],
      [1090, 330, 460, 930],
      [1250, 300, 430, 880],
      [1470, 220, 310, 770],
      [1650, 100, 160, 620],
    ], 16, 2.6);
    // Wide EV sidepods (radiators + cooling ducts, outer edge at y = 475 + 195 = 670 mm <= 685 mm outer tyre!)
    for(const sd of [1,-1]){
      loft([
        [ 320, 110, 150, 240],
        [ 440, 370, 450, 285],
        [ 760, 390, 480, 300],
        [1140, 370, 460, 295],
        [1280, 250, 320, 270],
        [1380, 110, 180, 250],
      ], 16, 3.6, sd*475);
    }
    // Flat floor / undertray + rear diffuser ramps (min clearance 38 mm >= 30 mm, width 1340 mm within outer tyres)
    loft([
      [ 290, 1260, 36, 56],
      [ 600, 1340, 40, 58],
      [1080, 1340, 42, 59],
      [1300, 1180, 55, 68],
      [1520, 1020, 90, 100],
      [1720,  940, 130, 155],
    ], 16, 6.0);
    // Driver helmet (positioned to match FS27-Evo Percy)
    const hx=FS.pack?FS.pack.percy.hx+290:930;
    loft([[hx-145,20,20,865],[hx-115,210,210,865],[hx,285,290,865],[hx+115,220,220,865],[hx+145,20,20,865]],16,2);
  } else {
    // Classic CV demo car (unchanged geometry)
    loft([[-700,20,20,250],[-650,160,140,240],[-500,300,260,250],[-250,380,330,270],[200,460,380,290],[450,560,420,300],[700,620,430,300],[1100,640,440,300],[1250,560,560,360],[1500,420,460,340],[1800,260,300,320],[1850,40,40,320]],24,2.6);
    for(const sd of [1,-1])loft([[650,30,60,260],[730,170,300,260],[1150,180,300,260],[1320,60,140,240]],16,3.5,sd*400);
    const hx=FS.pack?FS.pack.percy.hx+300:1000;loft([[hx-150,20,20,900],[hx-120,200,200,900],[hx,280,290,900],[hx+120,220,220,900],[hx+150,20,20,900]],16,2);
  }
  for(const [x,t] of [[0,v.trackF],[v.wheelbase,v.trackR]])for(const s of [1,-1])wheel(x,s*t/2);
  const pos=new Float32Array(tris.length*3);
  tris.forEach((p,i)=>{pos[i*3]=p[0];pos[i*3+1]=p[1];pos[i*3+2]=p[2]});
  return {pos,vol:0};
}

// ---------- Body pressure estimate (winding-independent normals + dynamic cell scaling) ----------
function bodyAnalysis(pos, V, rho){
  const vKmh=V??st.V, airRho=rho??st.rho;
  const nt=pos?Math.floor(pos.length/9):0;
  if(!nt) return {ok:false,reason:'Body mesh has no triangles.'};
  let mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<nt*9;i+=3)for(let k=0;k<3;k++){
    const val=pos[i+k]; if(!Number.isFinite(val)) return {ok:false,reason:'Body mesh has non-finite vertices.'};
    if(val<mn[k])mn[k]=val; if(val>mx[k])mx[k]=val;
  }
  const W=mx[1]-mn[1],H=mx[2]-mn[2],len=mx[0]-mn[0];
  if(!(W>1e-6&&H>1e-6&&len>1e-6)) return {ok:false,reason:'Body mesh is flat or degenerate (zero width, height, or length).'};
  // Dynamic cell scaling without a 2 mm floor so even small/unscaled meshes rasterize cleanly
  const cell=Math.max(W,H)/420;
  const nx=Math.max(2,Math.ceil(W/cell)+1),ny=Math.max(2,Math.ceil(H/cell)+1);
  const front=new Float32Array(nx*ny).fill(Infinity),back=new Float32Array(nx*ny).fill(-Infinity);
  const fi=new Int32Array(nx*ny).fill(-1),bi=new Int32Array(nx*ny).fill(-1);
  const nrm=new Float32Array(nt*3),area=new Float32Array(nt); let wet=0;
  for(let t=0;t<nt;t++){
    const o=t*9;
    const a=[pos[o],pos[o+1],pos[o+2]],b=[pos[o+3],pos[o+4],pos[o+5]],c=[pos[o+6],pos[o+7],pos[o+8]];
    const n=FS.V.cross(FS.V.sub(b,a),FS.V.sub(c,a)); const l=FS.V.len(n);
    if(!(l>1e-12)) continue;
    area[t]=l/2; wet+=l/2; nrm[t*3]=n[0]/l; nrm[t*3+1]=n[1]/l; nrm[t*3+2]=n[2]/l;
    const P=[a,b,c].map(p=>[(p[1]-mn[1])/cell,(p[2]-mn[2])/cell,p[0]]);
    const x0=Math.max(0,Math.floor(Math.min(P[0][0],P[1][0],P[2][0]))),x1=Math.min(nx-1,Math.ceil(Math.max(P[0][0],P[1][0],P[2][0])));
    const y0=Math.max(0,Math.floor(Math.min(P[0][1],P[1][1],P[2][1]))),y1=Math.min(ny-1,Math.ceil(Math.max(P[0][1],P[1][1],P[2][1])));
    const d=(P[1][1]-P[2][1])*(P[0][0]-P[2][0])+(P[2][0]-P[1][0])*(P[0][1]-P[2][1]); if(Math.abs(d)<1e-12)continue;
    for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++){
      const px=xx+.5,py=yy+.5;
      const l1=((P[1][1]-P[2][1])*(px-P[2][0])+(P[2][0]-P[1][0])*(py-P[2][1]))/d;
      const l2=((P[2][1]-P[0][1])*(px-P[2][0])+(P[0][0]-P[2][0])*(py-P[2][1]))/d;
      const l3=1-l1-l2;
      if(l1<-1e-6||l2<-1e-6||l3<-1e-6)continue;
      const depth=l1*P[0][2]+l2*P[1][2]+l3*P[2][2]; const id=yy*nx+xx;
      if(depth<front[id]){front[id]=depth;fi[id]=t}
      if(depth>back[id]){back[id]=depth;bi[id]=t}
    }
  }
  const dA=cell*cell*1e-6; let A=0,CpF=0,CpB=0; const cpTri=new Float32Array(nt).fill(NaN);
  const Cpb=-0.22;
  for(let id=0;id<nx*ny;id++){
    if(fi[id]<0)continue;
    A+=dA;
    // First-hit ray faces incoming flow; last-hit ray faces wake.
    // Using |nx| makes pressure independent of triangle winding (fixes inverted/non-watertight STLs returning 0 N).
    const tf=fi[id], nf=Math.abs(nrm[tf*3]);
    const cf=nf*nf; CpF+=cf*dA; cpTri[tf]=cf;
    const tb=bi[id], nb=Math.abs(nrm[tb*3]);
    let cb=0;
    if(nb>0){const beta=Math.asin(Math.min(1,nb))*180/Math.PI; const s=Math.min(1,Math.max(0,(beta-10)/20)); cb=Cpb*s*s*(3-2*s)}
    CpB+=cb*dA;
    if(tb!==tf && (isNaN(cpTri[tb])||nb>0)) cpTri[tb]=cb;
  }
  if(!(A>0)) return {ok:false,reason:'Ray-cast hit zero area on the mesh.'};
  const body={ok:true,reason:'',A,CdpA:CpF-CpB,CfA:0,CdA:0,wet:wet*1e-6,len,W,H,mn,mx,cpTri,nt,Re:0,cell};
  updateBodySpeed(body, vKmh, airRho);
  return body;
}
function updateBodySpeed(body, V, rho){
  if(!body||!body.ok) return body;
  const Re=Math.max(1e5, rho*(V/3.6)*(body.len/1000)/1.8e-5);
  const Cf=0.074/Math.pow(Re,0.2);
  body.Re=Re; body.CfA=Cf*body.wet; body.CdA=body.CdpA+body.CfA;
  return body;
}

// ---------- Vortex lattice ----------
function segV(P,A,B,out,G){const r1x=P[0]-A[0],r1y=P[1]-A[1],r1z=P[2]-A[2],r2x=P[0]-B[0],r2y=P[1]-B[1],r2z=P[2]-B[2];
  const cx=r1y*r2z-r1z*r2y,cy=r1z*r2x-r1x*r2z,cz=r1x*r2y-r1y*r2x;const c2=cx*cx+cy*cy+cz*cz;const r0x=B[0]-A[0],r0y=B[1]-A[1],r0z=B[2]-A[2];
  const l0=r0x*r0x+r0y*r0y+r0z*r0z; if(c2<1e-10*l0+1e-14)return; const r1=Math.sqrt(r1x*r1x+r1y*r1y+r1z*r1z),r2=Math.sqrt(r2x*r2x+r2y*r2y+r2z*r2z);
  const k=G/(4*Math.PI*c2)*(r0x*(r1x/r1-r2x/r2)+r0y*(r1y/r1-r2y/r2)+r0z*(r1z/r1-r2z/r2)); out[0]+=k*cx;out[1]+=k*cy;out[2]+=k*cz}
function hsV(P,A,B,out,G,far){const Af=[A[0]+far,A[1],A[2]],Bf=[B[0]+far,B[1],B[2]];segV(P,Af,A,out,G);segV(P,A,B,out,G);segV(P,B,Bf,out,G)}
function hsVg(P,A,B,out,G,far){hsV(P,A,B,out,G,far);hsV(P,[A[0],A[1],-A[2]],[B[0],B[1],-B[2]],out,-G,far)}
FS.vlm=function(surfs,Vinf,rho,ground=true){
  if(!(Vinf>0&&rho>0)) return null;
  const pan=[];
  for(const s of surfs){const g=s.grid;for(let i=0;i<g.length-1;i++)for(let j=0;j<g[0].length-1;j++){
    const p00=g[i][j],p10=g[i+1][j],p01=g[i][j+1],p11=g[i+1][j+1];const L=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
    const A=L(p00,p10,.25),B=L(p01,p11,.25),C=L(L(p00,p10,.75),L(p01,p11,.75),.5);
    const cr=FS.V.cross(FS.V.sub(p11,p00),FS.V.sub(p01,p10)); const area2=FS.V.len(cr);
    if(!(area2>1e-12)) return null;
    const n=FS.V.mul(cr,1/area2);
    pan.push({A,B,C,n,el:s.el,tag:s.tag,area:area2/2,corners:[p00,p10,p11,p01]})}}
  const N=pan.length; if(!N) return null; const far=200; const Vv=[Vinf,0,0];
  const M=Array.from({length:N},()=>new Float64Array(N)),b=new Float64Array(N);const tmp=[0,0,0];const vel=ground?hsVg:hsV;
  for(let k=0;k<N;k++){const pk=pan[k];for(let q=0;q<N;q++){tmp[0]=tmp[1]=tmp[2]=0;vel(pk.C,pan[q].A,pan[q].B,tmp,1,far);M[k][q]=tmp[0]*pk.n[0]+tmp[1]*pk.n[1]+tmp[2]*pk.n[2]}b[k]=-(Vv[0]*pk.n[0])}
  const G=FS.solve(M,b); if(!G) return null;
  let F=[0,0,0];const perEl={};
  for(let p=0;p<N;p++){const pp=pan[p];const mid=[(pp.A[0]+pp.B[0])/2,(pp.A[1]+pp.B[1])/2,(pp.A[2]+pp.B[2])/2];const v=[Vinf,0,0];
    for(let q=0;q<N;q++)vel(mid,pan[q].A,pan[q].B,v,G[q],far);
    const l=FS.V.sub(pp.B,pp.A);const f=FS.V.mul(FS.V.cross(v,l),rho*G[p]);pp.f=f;pp.G=G[p];F=FS.V.add(F,f);
    const e=perEl[pp.el]||(perEl[pp.el]={F:[0,0,0],mx:0,area:0});e.F=FS.V.add(e.F,f);e.mx+=-f[2]*mid[0];if(pp.tag!=='ep')e.area+=pp.area}
  if(!F.every(Number.isFinite)) return null;
  return {F,pan,perEl};
};
function camber(xi,m){const p=0.4;m/=100;return xi<p? m/(p*p)*(2*p*xi-xi*xi) : m/((1-p)*(1-p))*((1-2*p)+2*p*xi-xi*xi)}
function validateWing(w){
  if(!w||!w.els||!w.els.length) return 'Wing has no airfoil elements.';
  if(!Number.isFinite(w.span)||w.span<=20) return 'Wing span must be greater than 20 mm.';
  const gap=w.gap||0;
  if(!Number.isFinite(gap)||gap<0) return 'Centre gap cannot be negative.';
  if(gap>=w.span-20) return `Wing span (${w.span} mm) must be wider than the centre gap (${gap} mm).`;
  if(!Number.isFinite(w.z)||w.z<=5) return 'Leading edge height must be above ground (> 5 mm).';
  if(!Number.isFinite(w.ep)||w.ep<0) return 'Endplate height cannot be negative.';
  for(let i=0;i<w.els.length;i++){
    const e=w.els[i];
    if(!Number.isFinite(e.c)||e.c<=10) return `Element ${i+1} chord must be > 10 mm.`;
    if(!Number.isFinite(e.a)||!Number.isFinite(e.m)) return `Element ${i+1} has invalid angle or camber.`;
    if(i>0&&(e.g===0&&e.o>=e.c)) return `Flap ${i} overlaps the previous element completely (increase gap or reduce overlap).`;
  }
  return '';
}
function wingGeom(w){
  const els=[];let le=[w.x/1000,w.z/1000];
  w.els.forEach((e,i)=>{if(i>0){const pt=els[i-1].te;le=[pt[0]-e.o/1000,pt[1]+e.g/1000]}const a=e.a*Math.PI/180,c=e.c/1000;const t=[Math.cos(a),Math.sin(a)],nn=[-Math.sin(a),Math.cos(a)];
    const pts=[];for(let k=0;k<=4;k++){const xi=k/4;const zc=camber(xi,e.m);pts.push([le[0]+xi*c*t[0]-zc*c*nn[0],le[1]+xi*c*t[1]-zc*c*nn[1]])}
    els.push({le,te:pts[4],pts,c,e})});
  const half=w.span/2000,gap=(w.gap||0)/2000; const Ns=w.gap>0?10:20;
  const spans=w.gap>0?[[-half,-gap],[gap,half]]:[[-half,half]];
  const surfs=[];
  els.forEach((el,ei)=>{for(const [y0,y1] of spans){const ys=[];for(let j=0;j<=Ns;j++){const t=j/Ns;ys.push(y0+(y1-y0)*(w.gap>0?(y0<0?Math.sin(t*Math.PI/2):1-Math.cos(t*Math.PI/2)):(1-Math.cos(t*Math.PI))/2))}
    surfs.push({el:ei,grid:el.pts.map(p=>ys.map(y=>[p[0],y,p[1]]))})}});
  let zmin=Infinity,zmax=-Infinity,xmin=Infinity,xmax=-Infinity;
  els.forEach(el=>el.pts.forEach(p=>{zmin=Math.min(zmin,p[1]);zmax=Math.max(zmax,p[1]);xmin=Math.min(xmin,p[0]);xmax=Math.max(xmax,p[0])}));
  let epXmin=xmin, epXmax=xmax;
  if(w.ep>0){
    const z0=Math.max(0.012,zmin-0.01),z1=Math.max(z0+0.02,zmin+w.ep/1000);
    epXmin=xmin-0.02; epXmax=xmax+0.02;
    for(const s of [1,-1]){
      const y=s*(half+0.006);const xs=[],zs=[];
      for(let i=0;i<=5;i++)xs.push(epXmin+(epXmax-epXmin)*i/5);
      for(let j=0;j<=4;j++)zs.push(z0+(z1-z0)*j/4);
      surfs.push({el:'ep',tag:'ep',grid:xs.map(x=>zs.map(z=>[x,y,z]))});
    }
    zmax=Math.max(zmax,z1);
  }
  return {els,surfs,zmin,zmax,xmin,xmax,epXmin,epXmax};
}
// Solve dimensionless VLM at reference qRef (scales linearly with q = 0.5*rho*V^2 so air-speed slider is instant!)
function solveWingBase(w){
  const err=validateWing(w); if(err) return {res:null,err};
  const g=wingGeom(w);
  if(g.zmin<=0.005) return {res:null,err:`Wing lowest point (${Math.round(g.zmin*1000)} mm) touches or goes below ground.`};
  const Vref=20, rhoRef=1.225, qRef=0.5*rhoRef*Vref*Vref;
  const r=FS.vlm(g.surfs,Vref,rhoRef,true);
  if(!r) return {res:null,err:'Vortex-lattice matrix was singular (check flap gap, overlap, or height above ground).'};
  const span=w.span/1000;
  let mx=0;
  const elsBase=g.els.map((el,i)=>{
    const e=r.perEl[i]||{F:[0,0,0],mx:0,area:el.c*span};
    const S=Math.max(1e-6, el.c*(span-(w.gap||0)/1000));
    const CL=-e.F[2]/(qRef*S);
    const cdp=(0.012+0.01*CL*CL);
    return {CL,S,downOverQ:-e.F[2]/qRef,indOverQ:e.F[0]/qRef,profOverQ:cdp*S};
  });
  Object.values(r.perEl).forEach(e=>mx+=e.mx);
  const downRef=-r.F[2];
  const downOverQ=downRef/qRef;
  const indOverQ=r.F[0]/qRef;
  const profOverQ=elsBase.reduce((s,e)=>s+e.profOverQ,0);
  return {res:{g,r,qRef,downOverQ,indOverQ,profOverQ,cpx:Math.abs(downRef)>1e-9?mx/downRef:(g.xmin+g.xmax)/2,elsBase,S:elsBase.reduce((s,e)=>s+e.S,0)},err:''};
}
function scaleWing(base, V, rho){
  if(!base) return null;
  const q=0.5*rho*(V/3.6)**2;
  return {
    g:base.g, r:base.r, qRef:base.qRef,
    down:base.downOverQ*q, drag:(base.indOverQ+base.profOverQ)*q,
    ind:base.indOverQ*q, prof:base.profOverQ*q, cpx:base.cpx, S:base.S,
    els:base.elsBase.map(e=>({CL:e.CL,S:e.S,down:e.downOverQ*q,drag:(e.indOverQ+e.profOverQ)*q}))
  };
}

let wingBases={front:null,rear:null};
function solveWingsGeometry(){
  for(const key of ['front','rear']){
    const w=st.wings[key];
    if(!w.on){wingBases[key]=null;st.wingErr[key]='';continue}
    const {res,err}=solveWingBase(w);
    wingBases[key]=res; st.wingErr[key]=err;
  }
}
function applyWingSpeed(){
  st.wingRes={
    front:scaleWing(wingBases.front, st.V, st.rho),
    rear:scaleWing(wingBases.rear, st.V, st.rho)
  };
}

// Expose pure aero math for Node unit tests
FS.aeroCalc = {parseSTL, parseOBJ, detectUnits, orient, demoMesh, bodyAnalysis, updateBodySpeed, validateWing, wingGeom, solveWingBase, scaleWing};

// ---------- UI ----------
let vw=null, bodyObj=null, wingObj=null, chartRo=null, winDropBound=false, speedRaf=0;

function ui(){
  const h=document.getElementById('aeroApp');
  if(!h) return;
  if(vw){vw.dispose();vw=null;bodyObj=null;wingObj=null}
  if(chartRo){chartRo.disconnect();chartRo=null}
  const hasRaw=!!st.raw;
  const disCad=hasRaw?'':'disabled';
  h.innerHTML=`<div class="tool"><div class="ctrl">
   <details open><summary>Car body &amp; CAD import</summary><div class="ctrl-body">
    <div class="drop" id="ae-drop">
      <input id="ae-file" class="sr-file" type="file" accept=".stl,.obj,.step,.stp">
      <label for="ae-file" class="drop-label">Drop an STL or OBJ here, or <b>choose a file</b><br><span class="note">SolidWorks: Save As › STL (mm, Fine). Units auto-detect for full cars (2–4 m).</span></label>
    </div>
    <p class="note" id="ae-meshinfo" role="status" aria-live="polite"></p>
    <div class="row2">
      <button class="btn small" id="ae-demo-fs27" type="button" aria-pressed="${!hasRaw&&st.demo==='fs27-evo'}">FS27-Evo body</button>
      <button class="btn small" id="ae-demo" type="button" aria-pressed="${!hasRaw&&st.demo==='classic'}">Classic demo</button>
    </div>
    <p class="note" id="ae-cadhint">${hasRaw?'Adjust units or orientation if the uploaded mesh looks scaled or rotated.':'CAD unit/axis controls activate when you upload an STL or OBJ.'}</p>
    <div class="row2"><div><label for="ae-units">File units</label><select id="ae-units" ${disCad}>${['mm','cm','m','in'].map(u=>`<option ${u===st.units?'selected':''}>${u}</option>`).join('')}</select></div>
    <div><label for="ae-fwd">Car front points to</label><select id="ae-fwd" ${disCad}>${Object.keys(AX).map(a=>`<option ${a===st.fwd?'selected':''}>${a}</option>`).join('')}</select></div></div>
    <div class="row2"><div><label for="ae-up">Up axis</label><select id="ae-up" ${disCad}>${Object.keys(AX).map(a=>`<option ${a===st.up?'selected':''}>${a}</option>`).join('')}</select></div>
    <div><label for="ae-nose">Nose ahead of front axle (mm)</label><input id="ae-nose" type="number" step="10" value="${st.noseAhead}" ${disCad}></div></div>
    <label class="chk"><input id="ae-ground" type="checkbox" ${st.groundIt?'checked':''} ${disCad}> Lowest point sits on ground (tyres in model)</label>
   </div></details>
   <details open><summary>Tunnel conditions</summary><div class="ctrl-body">
    <div class="row"><label for="ae-V">Air speed <b id="ae-Vv">${st.V} km/h</b></label><input id="ae-V" type="range" min="20" max="130" step="5" value="${st.V}"></div>
    ${FS.num('ae-rho','Air density (kg/m³, 0.8–1.4)',st.rho,0.005,'min="0.8" max="1.4"')}
    ${FS.num('ae-cla','Undertray / body lift CL·A (m², − = downforce)',st.ClAbody,0.05,'min="-5" max="5"')}
   </div></details>
   <details open><summary>Wings <span class="tip" tabindex="0" data-tip="Vortex-Lattice Method (VLM): inviscid 3D wing solver with mirror-image ground effect.">?</span></summary><div class="ctrl-body">
    <div class="seg"><button class="btn small" data-wt="front" type="button" aria-pressed="${st.tab==='front'}">Front wing</button><button class="btn small" data-wt="rear" type="button" aria-pressed="${st.tab==='rear'}">Rear wing</button></div>
    <div id="ae-wing"></div>
   </div></details>
  </div>
  <div class="stage-col">
   <div id="ae-warn"></div>
   <div class="kpis kpis-top kpis-8" id="ae-kpis"></div>
   <div class="stage" id="ae-stage"><div class="legend"><div style="display:flex;gap:8px;align-items:center"><span>0</span><span class="ramp"></span><span>peak</span></div><div class="note">Body: impact Cp (0–1), purple base suction, grey side. Wings: |ΔCp| (0–3).</div></div></div>
   <div class="cols"><div class="card"><h3>Breakdown at <span id="ae-sp"></span></h3><div class="scroll" id="ae-break"></div></div><div class="card"><h3>Forces against speed</h3><svg id="ae-chart" style="width:100%;height:240px" role="img" aria-label="Downforce and drag against speed"></svg></div></div>
   <div class="cols"><div class="card"><h3>What it buys you in corners</h3><div id="ae-corner"></div></div><div class="card"><h3>Aero rules checks (FS 2027 T 8.2)</h3><ul class="checks" id="ae-rules"></ul></div></div>
   <details class="card" style="margin-top:18px"><summary><b>How these numbers are made, and how far to trust them</b></summary>
    <p><b>Body.</b> Your mesh is ray-cast along the flow on a fine grid. First-hit surfaces get modified Newtonian stagnation pressure (Cp = cos²θ) independent of triangle winding, so inverted or open CAD meshes still produce valid pressure drag. Last-hit rear surfaces get base suction up to Cp −0.22 for blunt bases. Skin friction uses the turbulent flat-plate law on wetted area. Body/undertray lift is an explicit input (negative = downforce).</p>
    <p><b>Wings.</b> Multi-element cambered horseshoe vortex-lattice with mirror-image ground effect and endplates. Inviscid: elements above CL ≈ 2.0 are flagged as likely to stall in real air. Confirm final designs with CFD (OpenFOAM / FluidX3D in the desktop app) or track testing.</p></details>
  </div></div>`;

  vw=FS.viewer(document.getElementById('ae-stage'), {carSpace:true});
  if(vw) document.getElementById('ae-stage').append(FS.viewButtons(vw));

  const on=(id,ev,f)=>document.getElementById(id).addEventListener(ev,f);
  on('ae-file','change',e=>{const f=e.target.files[0];e.target.value='';if(f)load(f)});
  const dz=document.getElementById('ae-drop');
  dz.addEventListener('dragover',e=>{e.preventDefault();dz.classList.add('over')});
  dz.addEventListener('dragleave',()=>dz.classList.remove('over'));
  dz.addEventListener('drop',e=>{e.preventDefault();dz.classList.remove('over');if(e.dataTransfer.files[0])load(e.dataTransfer.files[0])});
  if(!winDropBound){
    winDropBound=true;
    window.addEventListener('dragover',e=>e.preventDefault());
    window.addEventListener('drop',e=>{if(!e.target.closest('#ae-drop'))e.preventDefault()});
  }
  for(const [id,k] of [['ae-units','units'],['ae-fwd','fwd'],['ae-up','up']])on(id,'change',e=>{
    st[k]=e.target.value; st.unitNote=''; reorient(true);
  });
  on('ae-nose','change',e=>{const r=FS.readNumber(e.target,{min:0,max:2000,fallback:st.noseAhead,label:'Nose ahead'});if(r.ok){st.noseAhead=r.value;reorient(false)}});
  on('ae-ground','change',e=>{st.groundIt=e.target.checked;reorient(false)});
  on('ae-demo-fs27','click',()=>{st.demo='fs27-evo';st.mesh=null;st.meshName='';st.raw=null;st.unitNote='';syncCadControls();reorient(true)});
  on('ae-demo','click',()=>{st.demo='classic';st.mesh=null;st.meshName='';st.raw=null;st.unitNote='';syncCadControls();reorient(true)});
  on('ae-V','input',e=>{
    st.V=+e.target.value;
    document.getElementById('ae-Vv').textContent=st.V+' km/h';
    if(!speedRaf) speedRaf=requestAnimationFrame(()=>{speedRaf=0;updateSpeedOnly()});
  });
  on('ae-V','change',()=>{save();updateSpeedOnly()});
  on('ae-rho','change',e=>{
    const r=FS.readNumber(e.target,{min:0.8,max:1.4,fallback:st.rho,label:'Air density'});
    if(r.ok){st.rho=r.value;save();updateSpeedOnly()}
  });
  on('ae-cla','change',e=>{
    const r=FS.readNumber(e.target,{min:-5,max:5,fallback:st.ClAbody,label:'Body lift'});
    if(r.ok){st.ClAbody=r.value;save();results()}
  });
  h.querySelectorAll('[data-wt]').forEach(b=>b.onclick=()=>{
    st.tab=b.dataset.wt;
    h.querySelectorAll('[data-wt]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.wt===st.tab));
    wingUI();
  });
  chartRo=new ResizeObserver(()=>{if(document.getElementById('ae-chart')&&st.body)drawChart()});
  chartRo.observe(document.getElementById('ae-chart'));
  wingUI();
  reorient(true);
}

function syncCadControls(){
  const hasRaw=!!st.raw;
  for(const id of ['ae-units','ae-fwd','ae-up','ae-nose','ae-ground']){
    const el=document.getElementById(id); if(el) el.disabled=!hasRaw;
  }
  const uSel=document.getElementById('ae-units'); if(uSel) uSel.value=st.units;
  const hint=document.getElementById('ae-cadhint');
  if(hint) hint.textContent=hasRaw?'Adjust units or orientation if the uploaded mesh looks scaled or rotated.':'CAD unit/axis controls activate when you upload an STL or OBJ.';
  const b1=document.getElementById('ae-demo-fs27'), b2=document.getElementById('ae-demo');
  if(b1) b1.setAttribute('aria-pressed',String(!hasRaw&&st.demo==='fs27-evo'));
  if(b2) b2.setAttribute('aria-pressed',String(!hasRaw&&st.demo==='classic'));
}

function wingUI(){
  const w=st.wings[st.tab]; const h=document.getElementById('ae-wing'); if(!h) return;
  h.innerHTML=`<label class="chk" style="margin:6px 0"><input id="aw-on" type="checkbox" ${w.on?'checked':''}> Fit ${st.tab} wing</label>
  ${FS.num('aw-span','Span (mm)',w.span,10,'min="20" max="3000"')}
  ${FS.num('aw-x','Leading edge x (mm from front axle)',w.x,10,'min="-2500" max="4000"')}
  ${FS.num('aw-z','Leading edge height (mm)',w.z,5,'min="10" max="2000"')}
  ${st.tab==='front'?FS.num('aw-gap','Centre gap for nose (mm)',w.gap,10,'min="0" max="2000"'):''}
  ${FS.num('aw-ep','Endplate height (mm, 0 = none)',w.ep,10,'min="0" max="1000"')}
  <div class="scroll"><table><thead><tr><th>Element</th><th>Chord</th><th>Angle °</th><th>Camber %</th><th>Gap</th><th>Overlap</th><th></th></tr></thead><tbody>${w.els.map((e,i)=>`<tr><td>${i?'Flap '+i:'Main'}</td>${['c','a','m','g','o'].map(k=>`<td><input aria-label="Element ${i+1} ${k}" data-i="${i}" data-k="${k}" type="number" step="1" value="${FS.esc(e[k])}" style="width:58px;min-height:36px;padding:3px 4px" ${i===0&&(k==='g'||k==='o')?'disabled':''}></td>`).join('')}<td>${w.els.length>1?`<button class="btn small" data-rm="${i}" type="button" aria-label="Remove element">✕</button>`:''}</td></tr>`).join('')}</tbody></table></div>
  <button class="btn small" id="aw-add" type="button" ${w.els.length>=4?'disabled':''}>Add flap</button>
  <p class="note">Angle is to the airflow, trailing edge up for downforce. Gap and overlap place each flap relative to the previous trailing edge.</p>`;
  const ch=()=>{computeWingsOnly()};
  h.querySelector('#aw-on').onchange=e=>{w.on=e.target.checked;ch()};
  const lims={span:[0,3000],x:[-2500,4000],z:[-200,2000],gap:[0,2000],ep:[0,1000]};
  for(const k of ['span','x','z','gap','ep']){
    const e=h.querySelector('#aw-'+k);
    if(e) e.onchange=()=>{const r=FS.readNumber(e,{min:lims[k][0],max:lims[k][1],fallback:w[k],label:k});if(r.ok){w[k]=r.value;ch()}};
  }
  const elLims={c:[1,1500],a:[-45,85],m:[-15,25],g:[0,200],o:[-200,200]};
  h.querySelector('tbody').onchange=e=>{
    const i=e.target.dataset.i,k=e.target.dataset.k; if(i===undefined||!k)return;
    const r=FS.readNumber(e.target,{min:elLims[k][0],max:elLims[k][1],fallback:w.els[i][k],label:k});
    if(r.ok){w.els[i][k]=r.value;ch()}
  };
  h.querySelector('tbody').onclick=e=>{const r=e.target.dataset.rm;if(r!==undefined){w.els.splice(+r,1);wingUI();ch()}};
  h.querySelector('#aw-add').onclick=()=>{const l=w.els[w.els.length-1];w.els.push({c:Math.max(40,Math.round(l.c*0.75)),a:Math.min(60,l.a+12),m:5,g:14,o:15});wingUI();ch()};
}

async function load(file){
  const info=document.getElementById('ae-meshinfo');
  info.textContent='Reading '+file.name+'…';
  try{
    const ext=file.name.split('.').pop().toLowerCase();
    if(ext==='step'||ext==='stp'){
      info.textContent='STEP files need a CAD kernel that cannot run inside this browser tab. Export as STL (mm, Fine) or OBJ from SolidWorks / Fusion 360 / Onshape, or use the desktop app.';
      return;
    }
    const buf=await file.arrayBuffer();
    st.raw=ext==='obj'?parseOBJ(new TextDecoder().decode(buf)):parseSTL(buf);
    st.meshName=file.name;
    const det=detectUnits(st.raw);
    if(det.unit){st.units=det.unit}
    st.unitNote=det.note;
    syncCadControls();
    reorient(true);
  }catch(e){info.textContent='Could not read file: '+e.message}
}

function reorient(fit){
  let m;
  try{m=st.raw?orient(st.raw):demoMesh(st.demo)}
  catch(e){
    const info=document.getElementById('ae-meshinfo');
    if(info)info.textContent=e.message;
    st.body={ok:false,reason:e.message};
    results();
    return;
  }
  st.mesh=m;
  st.body=bodyAnalysis(m.pos, st.V, st.rho);
  const b=st.body;
  const info=document.getElementById('ae-meshinfo');
  if(info){
    if(b.ok){
      const label=st.meshName||(st.demo==='fs27-evo'?'FS27-Evo procedural body (no wings)':'Classic demo body');
      info.textContent=`${label}: ${FS.fmt(b.nt,0)} triangles, ${FS.fmt(b.len,0)} × ${FS.fmt(b.W,0)} × ${FS.fmt(b.H,0)} mm.${st.unitNote?' '+st.unitNote:''}`;
    } else {
      info.textContent=`Body analysis failed: ${b.reason}`;
    }
  }
  drawBody();
  computeWingsOnly(fit);
}

function computeWingsOnly(fit){
  save();
  solveWingsGeometry();
  applyWingSpeed();
  drawWings();
  results();
  if(fit&&vw&&vw.group.children.length){vw.fit(new THREE.Box3().setFromObject(vw.group))}
}

function updateSpeedOnly(){
  if(st.body&&st.body.ok) updateBodySpeed(st.body, st.V, st.rho);
  applyWingSpeed();
  results();
}

function drawBody(){
  if(!vw)return;
  if(bodyObj){vw.group.remove(bodyObj);bodyObj.geometry.dispose();bodyObj.material.dispose();bodyObj=null}
  if(!st.mesh||!st.body||!st.body.ok){vw.render();return}
  const p=st.mesh.pos,b=st.body;
  const g=new THREE.BufferGeometry();
  const pos=new Float32Array(p.length); for(let i=0;i<p.length;i++)pos[i]=p[i]/1000;
  const col=new Float32Array(p.length);
  for(let t=0;t<b.nt;t++){
    const cp=b.cpTri[t];
    let c; if(isNaN(cp)||Math.abs(cp)<0.02)c=[200,204,210];else if(cp<0)c=[95,80,200];else c=FS.heat(cp);
    for(let k=0;k<3;k++){col[t*9+k*3]=c[0]/255;col[t*9+k*3+1]=c[1]/255;col[t*9+k*3+2]=c[2]/255}
  }
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.BufferAttribute(col,3));
  g.computeVertexNormals();
  bodyObj=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.6,side:THREE.DoubleSide,flatShading:true}));
  vw.group.add(bodyObj);
}

function drawWings(){
  if(!vw)return;
  if(wingObj){vw.group.remove(wingObj);wingObj.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose()});wingObj=null}
  wingObj=new THREE.Group();
  for(const k of ['front','rear']){
    const r=st.wingRes[k]; if(!r) continue;
    const pos=[],col=[];
    for(const p of r.r.pan){
      const dcp=p.tag==='ep'?0:Math.abs(p.f[2])/(r.qRef*p.area);
      const c=p.tag==='ep'?[150,155,165]:FS.heat(dcp/3);
      const [a,b,cc,d]=p.corners;
      for(const v of [a,b,cc,a,cc,d]){pos.push(...v);col.push(c[0]/255,c[1]/255,c[2]/255)}
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    g.computeVertexNormals();
    wingObj.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.5,transparent:true,opacity:.95})));
  }
  vw.group.add(wingObj); vw.render();
}

let lastTotals={Fd:0,D:0};
function drawChart(){
  const s=document.getElementById('ae-chart'); if(!s) return;
  const W=s.clientWidth||420,H=240,pl=48,pb=28;
  s.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const {Fd,D}=lastTotals;
  const Vcur=Math.max(1,st.V);
  const sp=[]; for(let k=0;k<=130;k+=10)sp.push(k);
  const fac=x=>(x/Vcur)**2;
  const ymax=Math.max(Math.abs(Fd),Math.abs(D),1)*fac(130)*1.1;
  const X=x=>pl+(W-pl-10)*x/130, Y=y=>H-pb-(H-pb-10)*Math.max(0,y)/ymax;
  const path=val=>sp.map((x,i)=>`${i?'L':'M'}${X(x).toFixed(1)} ${Y(val*fac(x)).toFixed(1)}`).join('');
  const step=ymax>200?Math.max(50,Math.round(ymax/4/50)*50):Math.max(10,Math.round(ymax/4/10)*10);
  const ticks=[0,step,step*2,step*3,step*4].filter(t=>t<=ymax*1.05);
  s.innerHTML=ticks.map(t=>`<line x1="${pl}" x2="${W-10}" y1="${Y(t)}" y2="${Y(t)}" stroke="currentColor" stroke-opacity=".12"/>${W>320?`<text x="${pl-6}" y="${Y(t)+4}" font-size="11" text-anchor="end" fill="currentColor">${t}</text>`:''}`).join('')+
    [0,40,80,120].map(x=>`<text x="${X(x)}" y="${H-8}" font-size="11" text-anchor="middle" fill="currentColor">${x} km/h</text>`).join('')+
    `<path d="${path(Math.max(0,Fd))}" fill="none" stroke="#1f5fd1" stroke-width="2.5"/><path d="${path(Math.max(0,D))}" fill="none" stroke="#d7261e" stroke-width="2.5"/>`+
    `<text x="${X(128)}" y="${Math.max(14,Y(Math.max(0,Fd)*fac(128))-6)}" font-size="12" text-anchor="end" fill="#1f5fd1">Downforce N</text><text x="${X(128)}" y="${Math.max(28,Y(Math.max(0,D)*fac(128))-6)}" font-size="12" text-anchor="end" fill="#d7261e">Drag N</text>`;
}

function results(){
  const kpiEl=document.getElementById('ae-kpis'); if(!kpiEl) return;
  const q=0.5*st.rho*(st.V/3.6)**2, b=st.body&&st.body.ok?st.body:null, v=FS.vehicle, L=v.wheelbase/1000;
  const fw=st.wingRes.front, rw=st.wingRes.rear;
  const errs=[];
  if(st.body&&!st.body.ok) errs.push(`Body: ${st.body.reason}`);
  if(st.wingErr.front) errs.push(`Front wing not solved: ${st.wingErr.front}`);
  if(st.wingErr.rear) errs.push(`Rear wing not solved: ${st.wingErr.rear}`);
  const incomplete=errs.length>0;
  const warnBox=document.getElementById('ae-warn');
  if(warnBox){
    warnBox.innerHTML=errs.length?`<div class="msg bad" role="alert" style="margin-bottom:10px"><b>Incomplete aero solution:</b> ${errs.map(FS.esc).join(' · ')}</div>`:'';
  }
  const bodyDown=-st.ClAbody*q;
  const rows=[
    {n:'Body, pressure',d:b?b.CdpA*q:0,f:0},
    {n:'Body, skin friction',d:b?b.CfA*q:0,f:0},
    {n:'Body / undertray lift (input)',d:0,f:bodyDown,x:L*0.45},
    fw&&{n:'Front wing',d:fw.drag,f:fw.down,x:fw.cpx,w:fw},
    st.wingErr.front&&{n:'Front wing',d:NaN,f:NaN,err:st.wingErr.front},
    rw&&{n:'Rear wing',d:rw.drag,f:rw.down,x:rw.cpx,w:rw},
    st.wingErr.rear&&{n:'Rear wing',d:NaN,f:NaN,err:st.wingErr.rear},
  ].filter(Boolean);
  const validRows=rows.filter(r=>!r.err);
  const D=validRows.reduce((s,r)=>s+r.d,0), Fd=validRows.reduce((s,r)=>s+r.f,0);
  const mom=validRows.reduce((s,r)=>s+(r.f||0)*(r.x||0),0);
  const front=Math.abs(Fd)>1e-6?100*(1-(mom/Fd)/L):NaN;
  const P=D*(st.V/3.6)/1000;
  const ClA=q>0?Fd/q:NaN, CdA=q>0?D/q:NaN;
  const Cl=b&&b.A>0?ClA/b.A:NaN, Cd=b&&b.A>0?CdA/b.A:NaN;
  lastTotals={Fd,D};

  document.getElementById('ae-sp').textContent=st.V+' km/h';
  const suf=incomplete?' *':'';
  kpiEl.innerHTML=[
    {v:incomplete?'Incomplete':FS.fmt(Fd,0)+' N',l:incomplete?'Fix warning above':`Downforce (${FS.fmt(Fd/9.81,0)} kg)`,c:incomplete?'bad':''},
    {v:incomplete?'Incomplete':FS.fmt(D,0)+' N',l:`Drag (Cd ${FS.fmt(Cd,2)})`,c:incomplete?'bad':''},
    {v:FS.fmt(ClA,2)+' m²'+suf,l:`CL·A (CL ${FS.fmt(Cl,2)} on frontal area)`},
    {v:FS.fmt(CdA,2)+' m²'+suf,l:'CD·A, drag area'},
    {v:D>1e-6?FS.fmt(Fd/D,2):'–',l:'Downforce ÷ drag (L/D)'},
    {v:isFinite(front)?FS.fmt(front,0)+' %':'–',l:`Aero balance on front (static ${v.frontPct} %)`,c:isFinite(front)&&Math.abs(front-v.frontPct)<8?'ok':'warn'},
    {v:FS.fmt(P,2)+' kW',l:'Power to overcome drag'},
    {v:b?FS.fmt(b.A,3)+' m²':'–',l:'Frontal area (from mesh)'},
  ].map(k=>`<div class="kpi ${k.c||''}"><div class="v">${k.v}</div><div class="l">${k.l}</div></div>`).join('');

  document.getElementById('ae-break').innerHTML=`<table class="stack"><thead><tr><th>Part</th><th class="n">Downforce</th><th class="n">Drag</th><th>Detail</th></tr></thead><tbody>${rows.map(r=>r.err?`<tr><td>${FS.esc(r.n)}</td><td class="n"><span class="tag bad">Error</span></td><td class="n">–</td><td style="font-size:13px">${FS.esc(r.err)}</td></tr>`:`<tr><td>${FS.esc(r.n)}</td><td class="n">${FS.fmt(r.f,0)} N</td><td class="n">${FS.fmt(r.d,1)} N</td><td style="font-size:13px">${r.w?r.w.els.map((e,i)=>`${i?'flap '+i:'main'} CL ${FS.fmt(e.CL,2)}${e.CL>2?' <span class="tag warn">may stall</span>':''}`).join(', ')+`; induced ${FS.fmt(r.w.ind,1)} N`:''}${r.n==='Body, pressure'&&b?`Cd ${FS.fmt(b.CdpA/b.A,2)} on frontal area`:''}${r.n==='Body, skin friction'&&b?`wetted ${FS.fmt(b.wet,2)} m², Re ${b.Re.toExponential(1)}`:''}</td></tr>`).join('')}</tbody></table>`;

  drawChart();

  // cornering table (fix A13: proper +/- sign and "not grip-limited" for Infinity)
  const m=v.massCar+v.massDriver, mu=v.mu;
  const vc=(R,cla)=>{
    if(!Number.isFinite(cla)) return NaN;
    const den=1-mu*st.rho*cla*R/(2*m);
    return den>0?Math.sqrt(mu*9.81*R/den)*3.6:Infinity;
  };
  document.getElementById('ae-corner').innerHTML=`<table><thead><tr><th>Corner radius</th><th class="n">No aero</th><th class="n">With package</th><th class="n">Gain</th></tr></thead><tbody>${[9.1,15,30,50].map(R=>{
    const a=vc(R,0), c=vc(R,ClA);
    let cStr, gStr;
    if(!Number.isFinite(c)){cStr='not grip-limited';gStr='unlimited'}
    else{const diff=c-a; cStr=FS.fmt(c,1)+' km/h'; gStr=(diff>=0?'+':'−')+FS.fmt(Math.abs(diff),1)+' km/h'}
    return `<tr><td>${R===9.1?'Skidpad (9.1 m)':R+' m'}</td><td class="n">${FS.fmt(a,1)} km/h</td><td class="n">${cStr}</td><td class="n">${gStr}</td></tr>`;
  }).join('')}</tbody></table><p class="note">Steady-state grip limit with μ = ${mu} and ${m} kg including driver (ignoring tyre load sensitivity &amp; aero kit mass).</p>`;

  // FS Rules 2027 T 8.2 / T 2.2.1 / T 2.1.3 checks
  const R=v.tyreD/2, out=[];
  if(fw){
    const top=fw.g.zmax*1000, xmin=fw.g.epXmin*1000, xmax=fw.g.epXmax*1000, lo=fw.g.zmin*1000;
    const fwdExt=-R-xmin;
    out.push({ok:top<350,t:`Front wing top ${FS.fmt(top,0)} mm, must be < 350 mm ahead of front tyres (T 8.2.1)`});
    out.push({ok:fwdExt<=700,t:`Front wing reaches ${FS.fmt(fwdExt,0)} mm ahead of front tyres (incl. endplates), max 700 mm (T 8.2.3)`});
    out.push({ok:lo>=30,t:`Front wing lowest point ${FS.fmt(lo,0)} mm, min ground clearance 30 mm (T 2.2.1)`});
    const ow=v.trackF/2+v.tyreW/2;
    out.push({ok:st.wings.front.span/2<=ow,t:`Front wing half-span ${FS.fmt(st.wings.front.span/2,0)} mm vs outer front tyre face ${FS.fmt(ow,0)} mm (T 8.2.2)`});
    const koClear=-R-75-xmax;
    out.push({ok:koClear>=0,warn:koClear<0,t:`Front tyre 75 mm keep-out clearance: ${koClear>=0?FS.fmt(koClear,0)+' mm clear':'overlaps by '+FS.fmt(-koClear,0)+' mm — check lateral cut-out'} (T 2.1.3)`});
  } else if(st.wings.front.on&&st.wingErr.front){
    out.push({ok:false,t:`Front wing failed to solve: ${st.wingErr.front}`});
  }
  if(rw){
    const top=rw.g.zmax*1000, xmax=rw.g.epXmax*1000, lo=rw.g.zmin*1000;
    const rearExt=xmax-(v.wheelbase+R);
    out.push({ok:top<1100,t:`Rear wing top ${FS.fmt(top,0)} mm, must be < 1100 mm (T 8.2.1)`});
    out.push({ok:rearExt<=250,t:`Rear wing ends ${FS.fmt(rearExt,0)} mm behind rear tyres (incl. endplates), max 250 mm (T 8.2.3)`});
    const lim=lo>=700?v.trackR/2+v.tyreW/2:v.trackR/2-v.tyreW/2-150;
    out.push({ok:st.wings.rear.span/2<=lim,t:`Rear wing half-span ${FS.fmt(st.wings.rear.span/2,0)} mm, limit ${FS.fmt(lim,0)} mm (lowest point ${lo>=700?'≥':'<'} 700 mm, T 8.2.2)`});
  } else if(st.wings.rear.on&&st.wingErr.rear){
    out.push({ok:false,t:`Rear wing failed to solve: ${st.wingErr.rear}`});
  }
  out.push({ok:true,note:true,t:'Strength & keep-outs: 200 N / 225 cm² ≤ 10 mm deflection, 50 N point ≤ 25 mm (T 8.3); verify 75×250 mm forward variable keep-out cuboids (T 2.1.4) in CAD.'});
  document.getElementById('ae-rules').innerHTML=out.map(x=>`<li><span class="tag ${x.note?'warn':x.ok?'ok':x.warn?'warn':'bad'}">${x.note?'Note':x.ok?'Pass':x.warn?'Check':'Fix'}</span><span>${FS.esc(x.t)}</span></li>`).join('');
}

FS.loadAeroState = (raw, {silent=false}={})=>{
  applyAeroData(st, raw);
  save();
  if(!silent&&document.getElementById('ae-kpis')) ui();
};

FS.on('vehicle',()=>{
  if(!document.getElementById('ae-kpis')) return;
  if(!st.raw) reorient(false);
  else results();
});
FS.on('car',()=>{
  if(document.getElementById('ae-kpis')) ui();
});
FS.initAero=ui;
})();
