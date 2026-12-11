// Virtual wind tunnel: mesh import, surface-pressure body drag estimate, vortex-lattice wings with ground effect.
(function(){
const LS='fs.aero';
const st=FS.aero={V:60,rho:1.15,units:'mm',fwd:'-x',up:'+z',flip:false,noseAhead:650,groundIt:true,ClAbody:0,
  wings:{front:{on:true,span:1400,x:-850,z:60,gap:300,ep:240,els:[{c:300,a:1,m:5,g:0,o:0},{c:180,a:14,m:6,g:12,o:15},{c:140,a:28,m:5,g:12,o:15}]},
         rear:{on:true,span:1100,x:1400,z:780,gap:0,ep:300,els:[{c:320,a:5,m:7,g:0,o:0},{c:220,a:25,m:6,g:14,o:20},{c:160,a:38,m:5,g:14,o:20}]}},
  tab:'front',mesh:null,meshName:'',body:null,wingRes:{}};
try{const s=JSON.parse(localStorage.getItem(LS)||'null');if(s){for(const k of ['V','rho','units','fwd','up','flip','noseAhead','groundIt','ClAbody'])if(k in s)st[k]=s[k];if(s.wings)st.wings=s.wings}}catch(e){}
const save=()=>{try{localStorage.setItem(LS,JSON.stringify({V:st.V,rho:st.rho,units:st.units,fwd:st.fwd,up:st.up,flip:st.flip,noseAhead:st.noseAhead,groundIt:st.groundIt,ClAbody:st.ClAbody,wings:st.wings}))}catch(e){}};

// ---------- Mesh parsing ----------
function parseSTL(buf){
  const dv=new DataView(buf); const n=buf.byteLength>=84?dv.getUint32(80,true):0;
  if(buf.byteLength===84+n*50&&n>0){const p=new Float32Array(n*9);for(let i=0;i<n;i++){const o=84+i*50+12;for(let k=0;k<9;k++)p[i*9+k]=dv.getFloat32(o+k*4,true)}return p}
  const txt=new TextDecoder().decode(buf);const re=/vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g;const a=[];let m;while((m=re.exec(txt)))a.push(+m[1],+m[2],+m[3]);
  if(!a.length) throw new Error('No triangles found. Is this an STL file?'); return new Float32Array(a)}
function parseOBJ(txt){const v=[],out=[];for(const line of txt.split('\n')){const s=line.trim().split(/\s+/);if(s[0]==='v')v.push([+s[1],+s[2],+s[3]]);else if(s[0]==='f'){const ids=s.slice(1).map(t=>{const i=parseInt(t);return i<0?v.length+i:i-1});for(let k=1;k<ids.length-1;k++)for(const id of [ids[0],ids[k],ids[k+1]])out.push(...v[id])}}
  if(!out.length)throw new Error('No faces found in OBJ.');return new Float32Array(out)}
const AX={'+x':[0,1],'-x':[0,-1],'+y':[1,1],'-y':[1,-1],'+z':[2,1],'-z':[2,-1]};
// raw -> internal (mm): x rearward (flow direction), y left, z up
function orient(raw){
  const s={mm:1,m:1000,in:25.4,cm:10}[st.units]||1; const f=AX[st.fwd],u=AX[st.up];
  if(f[0]===u[0]) throw new Error('Forward and up axes must be different.');
  const out=new Float32Array(raw.length);
  // internal x = -forward, z = up, y = z × x (left when facing forward)
  for(let i=0;i<raw.length;i+=3){const fx=raw[i+f[0]]*f[1]*s,uz=raw[i+u[0]]*u[1]*s;out[i]=-fx;out[i+2]=uz}
  // y: left = up × forward
  const fv=[0,0,0],uv=[0,0,0];fv[f[0]]=f[1];uv[u[0]]=u[1];const lv=[uv[1]*fv[2]-uv[2]*fv[1],uv[2]*fv[0]-uv[0]*fv[2],uv[0]*fv[1]-uv[1]*fv[0]];
  for(let i=0;i<raw.length;i+=3)out[i+1]=(raw[i]*lv[0]+raw[i+1]*lv[1]+raw[i+2]*lv[2])*s;
  let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];for(let i=0;i<out.length;i+=3)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],out[i+k]);mx[k]=Math.max(mx[k],out[i+k])}
  const cy=(mn[1]+mx[1])/2;
  for(let i=0;i<out.length;i+=3){out[i]+=-st.noseAhead-mn[0];out[i+1]-=cy;if(st.groundIt)out[i+2]-=mn[2]}
  // winding: make signed volume positive
  let vol=0;for(let i=0;i<out.length;i+=9){const a=[out[i],out[i+1],out[i+2]],b=[out[i+3],out[i+4],out[i+5]],c=[out[i+6],out[i+7],out[i+8]];vol+=FS.V.dot(a,FS.V.cross(b,c))/6}
  let flip=vol<0; if(st.flip)flip=!flip;
  if(flip)for(let i=0;i<out.length;i+=9)for(let k=0;k<3;k++){const t=out[i+3+k];out[i+3+k]=out[i+6+k];out[i+6+k]=t}
  return {pos:out,vol:Math.abs(vol)*1e-9};
}

// ---------- Demo body ----------
function demoMesh(){
  const v=FS.vehicle,tris=[];const R=v.tyreD/2;
  const fixPart=(start)=>{let c=[0,0,0];for(let i=start;i<tris.length;i++)c=FS.V.add(c,tris[i]);c=FS.V.mul(c,1/Math.max(1,tris.length-start));let vol=0;for(let i=start;i<tris.length;i+=3)vol+=FS.V.dot(FS.V.sub(tris[i],c),FS.V.cross(FS.V.sub(tris[i+1],c),FS.V.sub(tris[i+2],c)));if(vol<0)for(let i=start;i<tris.length;i+=3){const t=tris[i+1];tris[i+1]=tris[i+2];tris[i+2]=t}};
  const ring=(x,w,h,zc,n=20,p=3)=>{const r=[];for(let i=0;i<n;i++){const t=i/n*2*Math.PI;const c=Math.cos(t),s=Math.sin(t);r.push([x,w/2*Math.sign(c)*Math.abs(c)**(2/p),zc+h/2*Math.sign(s)*Math.abs(s)**(2/p)])}return r};
  const loft=(secs,n=20,p=3,yo=0)=>{const st0=tris.length;const rs=secs.map(s=>ring(s[0],s[1],s[2],s[3],n,p).map(q=>[q[0],q[1]+yo,q[2]]));for(let k=0;k<rs.length-1;k++)for(let i=0;i<n;i++){const a=rs[k][i],b=rs[k][(i+1)%n],c=rs[k+1][(i+1)%n],d=rs[k+1][i];tris.push(a,d,c,a,c,b)}
    const f=rs[0],l=rs[rs.length-1];const cf=[secs[0][0],yo,secs[0][3]],cl=[secs[secs.length-1][0],yo,secs[secs.length-1][3]];for(let i=0;i<n;i++){tris.push(cf,f[(i+1)%n],f[i]);tris.push(cl,l[i],l[(i+1)%n])}fixPart(st0)};
  loft([[-700,20,20,250],[-650,160,140,240],[-500,300,260,250],[-250,380,330,270],[200,460,380,290],[450,560,420,300],[700,620,430,300],[1100,640,440,300],[1250,560,560,360],[1500,420,460,340],[1800,260,300,320],[1850,40,40,320]],24,2.6);
  for(const sd of [1,-1])loft([[650,30,60,260],[730,170,300,260],[1150,180,300,260],[1320,60,140,240]],16,3.5,sd*400);
  // helmet
  const hx=FS.pack?FS.pack.percy.hx+300:1000;loft([[hx-150,20,20,900],[hx-120,200,200,900],[hx,280,290,900],[hx+120,220,220,900],[hx+150,20,20,900]],16,2);
  // wheels: cylinders along y
  const wheel=(x,yc)=>{const st0=tris.length;const n=28,W=v.tyreW;const a=[],b=[];for(let i=0;i<n;i++){const t=i/n*2*Math.PI;a.push([x+R*Math.cos(t),yc-W/2,R+R*Math.sin(t)]);b.push([x+R*Math.cos(t),yc+W/2,R+R*Math.sin(t)])}
    for(let i=0;i<n;i++){const j=(i+1)%n;tris.push(a[i],a[j],b[j],a[i],b[j],b[i]);tris.push([x,yc-W/2,R],a[j],a[i]);tris.push([x,yc+W/2,R],b[i],b[j])}fixPart(st0)};
  for(const [x,t] of [[0,v.trackF],[v.wheelbase,v.trackR]])for(const s of [1,-1])wheel(x,s*t/2);
  const pos=new Float32Array(tris.length*3);tris.forEach((p,i)=>{pos[i*3]=p[0];pos[i*3+1]=p[1];pos[i*3+2]=p[2]});
  // fix winding to outward per part via signed volume is global; demo built outward except where noted
  return {pos,vol:0};
}

// ---------- Body pressure estimate ----------
function bodyAnalysis(pos){
  const nt=pos.length/9; let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
  for(let i=0;i<pos.length;i+=3)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],pos[i+k]);mx[k]=Math.max(mx[k],pos[i+k])}
  const W=mx[1]-mn[1],H=mx[2]-mn[2],len=mx[0]-mn[0]; const cell=Math.max(2,Math.max(W,H)/420); const nx=Math.ceil(W/cell)+1,ny=Math.ceil(H/cell)+1;
  const front=new Float32Array(nx*ny).fill(1e12),back=new Float32Array(nx*ny).fill(-1e12),fi=new Int32Array(nx*ny).fill(-1),bi=new Int32Array(nx*ny).fill(-1);
  const nrm=new Float32Array(nt*3),area=new Float32Array(nt); let wet=0;
  for(let t=0;t<nt;t++){const o=t*9;const a=[pos[o],pos[o+1],pos[o+2]],b=[pos[o+3],pos[o+4],pos[o+5]],c=[pos[o+6],pos[o+7],pos[o+8]];
    const n=FS.V.cross(FS.V.sub(b,a),FS.V.sub(c,a));const l=FS.V.len(n)||1;area[t]=l/2;wet+=l/2;nrm[t*3]=n[0]/l;nrm[t*3+1]=n[1]/l;nrm[t*3+2]=n[2]/l;
    // rasterize in y-z
    const P=[a,b,c].map(p=>[(p[1]-mn[1])/cell,(p[2]-mn[2])/cell,p[0]]);
    const x0=Math.max(0,Math.floor(Math.min(P[0][0],P[1][0],P[2][0]))),x1=Math.min(nx-1,Math.ceil(Math.max(P[0][0],P[1][0],P[2][0])));
    const y0=Math.max(0,Math.floor(Math.min(P[0][1],P[1][1],P[2][1]))),y1=Math.min(ny-1,Math.ceil(Math.max(P[0][1],P[1][1],P[2][1])));
    const d=(P[1][1]-P[2][1])*(P[0][0]-P[2][0])+(P[2][0]-P[1][0])*(P[0][1]-P[2][1]); if(Math.abs(d)<1e-12)continue;
    for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++){const px=xx+.5,py=yy+.5;
      const l1=((P[1][1]-P[2][1])*(px-P[2][0])+(P[2][0]-P[1][0])*(py-P[2][1]))/d,l2=((P[2][1]-P[0][1])*(px-P[2][0])+(P[0][0]-P[2][0])*(py-P[2][1]))/d,l3=1-l1-l2;
      if(l1<-1e-6||l2<-1e-6||l3<-1e-6)continue; const depth=l1*P[0][2]+l2*P[1][2]+l3*P[2][2]; const id=yy*nx+xx;
      if(depth<front[id]){front[id]=depth;fi[id]=t} if(depth>back[id]){back[id]=depth;bi[id]=t}}}
  const dA=cell*cell*1e-6; let A=0,CpF=0,CpB=0; const cpTri=new Float32Array(nt).fill(NaN);
  const Cpb=-0.22;
  for(let id=0;id<nx*ny;id++){if(fi[id]<0)continue;A+=dA;
    const tf=fi[id],nxf=nrm[tf*3]; const cf=nxf<0?nxf*nxf:0; CpF+=cf*dA; cpTri[tf]=cf;
    const tb=bi[id],nxb=nrm[tb*3]; let cb=0; if(nxb>0){const beta=Math.asin(Math.min(1,nxb))*180/Math.PI; const s=Math.min(1,Math.max(0,(beta-10)/20)); cb=Cpb*s*s*(3-2*s)}
    CpB+=cb*dA; if(isNaN(cpTri[tb])||nxb>0)cpTri[tb]=cb;}
  const Re=st.rho*(st.V/3.6)*(len/1000)/1.8e-5; const Cf=0.074/Math.pow(Math.max(Re,1e5),0.2); const CfA=Cf*wet*1e-6;
  return {A,CdpA:CpF-CpB,CfA,CdA:CpF-CpB+CfA,wet:wet*1e-6,len,W,H,mn,mx,cpTri,nt,Re,cell};
}

// ---------- Vortex lattice ----------
function segV(P,A,B,out,G){const r1x=P[0]-A[0],r1y=P[1]-A[1],r1z=P[2]-A[2],r2x=P[0]-B[0],r2y=P[1]-B[1],r2z=P[2]-B[2];
  const cx=r1y*r2z-r1z*r2y,cy=r1z*r2x-r1x*r2z,cz=r1x*r2y-r1y*r2x;const c2=cx*cx+cy*cy+cz*cz;const r0x=B[0]-A[0],r0y=B[1]-A[1],r0z=B[2]-A[2];
  const l0=r0x*r0x+r0y*r0y+r0z*r0z; if(c2<1e-10*l0+1e-14)return; const r1=Math.sqrt(r1x*r1x+r1y*r1y+r1z*r1z),r2=Math.sqrt(r2x*r2x+r2y*r2y+r2z*r2z);
  const k=G/(4*Math.PI*c2)*(r0x*(r1x/r1-r2x/r2)+r0y*(r1y/r1-r2y/r2)+r0z*(r1z/r1-r2z/r2)); out[0]+=k*cx;out[1]+=k*cy;out[2]+=k*cz}
function hsV(P,A,B,out,G,far){const Af=[A[0]+far,A[1],A[2]],Bf=[B[0]+far,B[1],B[2]];segV(P,Af,A,out,G);segV(P,A,B,out,G);segV(P,B,Bf,out,G)}
function hsVg(P,A,B,out,G,far){hsV(P,A,B,out,G,far);hsV(P,[A[0],A[1],-A[2]],[B[0],B[1],-B[2]],out,-G,far)}
FS.vlm=function(surfs,Vinf,rho,ground=true){
  // surfs: [{grid:[[P]] (i chordwise, j spanwise), el:index}]
  const pan=[];
  for(const s of surfs){const g=s.grid;for(let i=0;i<g.length-1;i++)for(let j=0;j<g[0].length-1;j++){
    const p00=g[i][j],p10=g[i+1][j],p01=g[i][j+1],p11=g[i+1][j+1];const L=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
    const A=L(p00,p10,.25),B=L(p01,p11,.25),C=L(L(p00,p10,.75),L(p01,p11,.75),.5);const n=FS.V.norm(FS.V.cross(FS.V.sub(p11,p00),FS.V.sub(p01,p10)));
    pan.push({A,B,C,n,el:s.el,tag:s.tag,area:FS.V.len(FS.V.cross(FS.V.sub(p11,p00),FS.V.sub(p01,p10)))/2,corners:[p00,p10,p11,p01]})}}
  const N=pan.length; const far=200; const Vv=[Vinf,0,0];
  const M=Array.from({length:N},()=>new Float64Array(N)),b=new Float64Array(N);const tmp=[0,0,0];const vel=ground?hsVg:hsV;
  for(let k=0;k<N;k++){const pk=pan[k];for(let q=0;q<N;q++){tmp[0]=tmp[1]=tmp[2]=0;vel(pk.C,pan[q].A,pan[q].B,tmp,1,far);M[k][q]=tmp[0]*pk.n[0]+tmp[1]*pk.n[1]+tmp[2]*pk.n[2]}b[k]=-(Vv[0]*pk.n[0])}
  const G=FS.solve(M,b); if(!G) return null;
  let F=[0,0,0];const perEl={};
  for(let p=0;p<N;p++){const pp=pan[p];const mid=[(pp.A[0]+pp.B[0])/2,(pp.A[1]+pp.B[1])/2,(pp.A[2]+pp.B[2])/2];const v=[Vinf,0,0];
    for(let q=0;q<N;q++)vel(mid,pan[q].A,pan[q].B,v,G[q],far);
    const l=FS.V.sub(pp.B,pp.A);const f=FS.V.mul(FS.V.cross(v,l),rho*G[p]);pp.f=f;pp.G=G[p];F=FS.V.add(F,f);
    const e=perEl[pp.el]||(perEl[pp.el]={F:[0,0,0],mx:0,area:0});e.F=FS.V.add(e.F,f);e.mx+=-f[2]*mid[0];if(pp.tag!=='ep')e.area+=pp.area}
  return {F,pan,perEl};
};
function camber(xi,m){const p=0.4;m/=100;return xi<p? m/(p*p)*(2*p*xi-xi*xi) : m/((1-p)*(1-p))*((1-2*p)+2*p*xi-xi*xi)}
function wingGeom(w){ // returns element LE/TE (m) and lattice surfaces
  const els=[];let le=[w.x/1000,w.z/1000];
  w.els.forEach((e,i)=>{if(i>0){const pt=els[i-1].te;le=[pt[0]-e.o/1000,pt[1]+e.g/1000]}const a=e.a*Math.PI/180,c=e.c/1000;const t=[Math.cos(a),Math.sin(a)],nn=[-Math.sin(a),Math.cos(a)];
    const pts=[];for(let k=0;k<=4;k++){const xi=k/4;const zc=camber(xi,e.m);pts.push([le[0]+xi*c*t[0]-zc*c*nn[0],le[1]+xi*c*t[1]-zc*c*nn[1]])}
    els.push({le,te:pts[4],pts,c,e})});
  const half=w.span/2000,gap=(w.gap||0)/2000; const Ns=w.gap>0?10:20;
  const spans=w.gap>0?[[-half,-gap],[gap,half]]:[[-half,half]];
  const surfs=[];
  els.forEach((el,ei)=>{for(const [y0,y1] of spans){const ys=[];for(let j=0;j<=Ns;j++){const t=j/Ns;ys.push(y0+(y1-y0)*(w.gap>0?(y0<0?Math.sin(t*Math.PI/2):1-Math.cos(t*Math.PI/2)):(1-Math.cos(t*Math.PI))/2))}
    surfs.push({el:ei,grid:el.pts.map(p=>ys.map(y=>[p[0],y,p[1]]))})}});
  let zmin=1e9,zmax=-1e9,xmin=1e9,xmax=-1e9;els.forEach(el=>el.pts.forEach(p=>{zmin=Math.min(zmin,p[1]);zmax=Math.max(zmax,p[1]);xmin=Math.min(xmin,p[0]);xmax=Math.max(xmax,p[0])}));
  if(w.ep>0){const z0=Math.max(0.012,zmin-0.01),z1=Math.max(z0+0.02,zmin+w.ep/1000);for(const s of [1,-1]){const y=s*(half+0.006);const xs=[],zs=[];for(let i=0;i<=5;i++)xs.push(xmin-0.02+(xmax-xmin+0.04)*i/5);for(let j=0;j<=4;j++)zs.push(z0+(z1-z0)*j/4);
    surfs.push({el:'ep',tag:'ep',grid:xs.map(x=>zs.map(z=>[x,y,z]))})}zmax=Math.max(zmax,z1)}
  return {els,surfs,zmin,zmax,xmin,xmax};
}
function solveWing(key){const w=st.wings[key];if(!w.on||!w.els.length)return null;const g=wingGeom(w);
  const r=FS.vlm(g.surfs,st.V/3.6,st.rho,true);if(!r)return null;const q=0.5*st.rho*(st.V/3.6)**2;
  const span=w.span/1000;let down=0,ind=0,prof=0,mx=0;const els=g.els.map((el,i)=>{const e=r.perEl[i]||{F:[0,0,0],mx:0,area:el.c*span};const S=el.c*(span-(w.gap||0)/1000);const CL=-e.F[2]/(q*S);const cdp=(0.012+0.01*CL*CL);prof+=cdp*q*S;return {CL,S,down:-e.F[2],drag:e.F[0]+cdp*q*S}});
  const ep=r.perEl.ep;down=-r.F[2];ind=r.F[0];Object.values(r.perEl).forEach(e=>mx+=e.mx);
  return {g,r,down,drag:ind+prof,ind,prof,cpx:down?mx/down:0,els,S:els.reduce((s,e)=>s+e.S,0)};
}

// ---------- UI ----------
let vw=null,bodyObj=null,wingObj=null;
function ui(){
  const h=document.getElementById('aeroApp');
  h.innerHTML=`<div class="tool"><div class="ctrl">
   <h3>Car body</h3>
   <label class="drop" id="ae-drop" for="ae-file">Drop an STL or OBJ here, or tap to choose.<br><span class="note">From SolidWorks: File › Save As › STL, Options › Units: millimetres, Resolution: Fine. Export the whole assembly as one file.</span><input id="ae-file" type="file" accept=".stl,.obj,.step,.stp" style="display:none"></label>
   <p class="note" id="ae-meshinfo"></p>
   <div class="row2"><div><label for="ae-units">File units</label><select id="ae-units">${['mm','cm','m','in'].map(u=>`<option ${u===st.units?'selected':''}>${u}</option>`).join('')}</select></div>
   <div><label for="ae-fwd">Car front points to</label><select id="ae-fwd">${Object.keys(AX).map(a=>`<option ${a===st.fwd?'selected':''}>${a}</option>`).join('')}</select></div></div>
   <div class="row2"><div><label for="ae-up">Up axis</label><select id="ae-up">${Object.keys(AX).map(a=>`<option ${a===st.up?'selected':''}>${a}</option>`).join('')}</select></div>
   <div><label for="ae-nose">Nose ahead of front axle (mm)</label><input id="ae-nose" type="number" step="10" value="${st.noseAhead}"></div></div>
   <label style="display:flex;gap:8px;align-items:center"><input id="ae-ground" type="checkbox" ${st.groundIt?'checked':''}> Lowest point sits on the ground (tyres in model)</label>
   <label style="display:flex;gap:8px;align-items:center"><input id="ae-flip" type="checkbox" ${st.flip?'checked':''}> Flip surface normals (if the front shows blue)</label>
   <button class="btn small" id="ae-demo" type="button">Use the demo car</button>
   <h3>Tunnel</h3>
   <div class="row"><label for="ae-V">Air speed <b id="ae-Vv">${st.V} km/h</b></label><input id="ae-V" type="range" min="20" max="130" step="5" value="${st.V}"></div>
   ${FS.num('ae-rho','Air density (kg/m³). 1.225 at sea level, about 1.10 at Amman in summer',st.rho,0.005)}
   ${FS.num('ae-cla','Body lift CL·A assumed (m², negative = downforce)',st.ClAbody,0.05)}
   <h3>Wings</h3>
   <div style="display:flex;gap:6px"><button class="btn small" data-wt="front" type="button" aria-pressed="${st.tab==='front'}">Front wing</button><button class="btn small" data-wt="rear" type="button" aria-pressed="${st.tab==='rear'}">Rear wing</button></div>
   <div id="ae-wing"></div>
  </div>
  <div><div class="stage" id="ae-stage"><div class="legend"><div style="display:flex;gap:8px;align-items:center"><span>Cp 0</span><span class="ramp"></span><span>1</span></div><div class="note">Body: impact pressure on the front; purple is base suction, grey is side flow. Wings: loading.</div></div></div>
  <div class="kpis" id="ae-kpis"></div>
  <div class="cols"><div class="card"><h3>Breakdown at <span id="ae-sp"></span></h3><div class="scroll" id="ae-break"></div></div><div class="card"><h3>Forces against speed</h3><svg id="ae-chart" style="width:100%;height:240px" role="img" aria-label="Downforce and drag against speed"></svg></div></div>
  <div class="cols"><div class="card"><h3>What it buys you in corners</h3><div id="ae-corner"></div></div><div class="card"><h3>Aero rules checks (T 8.2)</h3><ul class="checks" id="ae-rules"></ul></div></div>
  <details class="card" style="margin-top:18px"><summary><b>How these numbers are made, and how far to trust them</b></summary>
   <p><b>Body.</b> Your mesh is ray-cast along the flow on a fine grid. Surfaces first hit by the air get a stagnation pressure from the impact angle (modified Newtonian, Cp = cos²θ). The last surfaces the air leaves get a base suction that grows with how abruptly the body ends (up to Cp −0.22 for a blunt base, near zero for gentle tapers). Skin friction uses the turbulent flat-plate law on the full wetted area. The frontal area is exact. Drag is typically within ±30–50 % of a wind tunnel for bluff open-wheel cars, and much better than that for comparing two versions of the same car. It cannot predict body lift, wheel wake effects or diffuser performance, so body lift is an input.</p>
   <p><b>Wings.</b> Each element is a cambered lattice of horseshoe vortices with a mirror image under the ground plane, so ground effect, multi-element interaction, endplates and finite span are all solved. It is inviscid: it does not know about stall or slot flow separation, so element lift coefficients above about 2 are flagged and real values will be lower. Profile drag is estimated per element. Front and rear wings are solved separately, so the rear wing does not see the front wing's wake.</p>
   <p>Use it to size the package, set balance and rank ideas. Confirm the chosen design with CFD (for example OpenFOAM or SimScale) or a coast-down and constant-radius test on track.</p></details>
  </div></div>`;
  vw=FS.viewer(document.getElementById('ae-stage'));if(vw)document.getElementById('ae-stage').append(FS.viewButtons(vw));
  const on=(id,ev,f)=>document.getElementById(id).addEventListener(ev,f);
  on('ae-file','change',e=>{if(e.target.files[0])load(e.target.files[0])});
  const dz=document.getElementById('ae-drop');dz.addEventListener('dragover',e=>{e.preventDefault();dz.classList.add('over')});dz.addEventListener('dragleave',()=>dz.classList.remove('over'));dz.addEventListener('drop',e=>{e.preventDefault();dz.classList.remove('over');if(e.dataTransfer.files[0])load(e.dataTransfer.files[0])});
  for(const [id,k] of [['ae-units','units'],['ae-fwd','fwd'],['ae-up','up']])on(id,'change',e=>{st[k]=e.target.value;reorient()});
  on('ae-nose','change',e=>{st.noseAhead=parseFloat(e.target.value)||0;reorient()});
  on('ae-ground','change',e=>{st.groundIt=e.target.checked;reorient()});on('ae-flip','change',e=>{st.flip=e.target.checked;reorient()});
  on('ae-demo','click',()=>{st.mesh=null;st.meshName='';st.raw=null;reorient()});
  on('ae-V','input',e=>{st.V=+e.target.value;document.getElementById('ae-Vv').textContent=st.V+' km/h'});on('ae-V','change',()=>compute());
  on('ae-rho','change',e=>{st.rho=parseFloat(e.target.value)||1.2;compute()});on('ae-cla','change',e=>{st.ClAbody=parseFloat(e.target.value)||0;results()});
  h.querySelectorAll('[data-wt]').forEach(b=>b.onclick=()=>{st.tab=b.dataset.wt;h.querySelectorAll('[data-wt]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.wt===st.tab));wingUI()});
  wingUI(); reorient(true);
}
function wingUI(){const w=st.wings[st.tab];const h=document.getElementById('ae-wing');
  h.innerHTML=`<label style="display:flex;gap:8px;align-items:center;margin:8px 0"><input id="aw-on" type="checkbox" ${w.on?'checked':''}> Fit this wing</label>
  ${FS.num('aw-span','Span (mm)',w.span,10)}${FS.num('aw-x','Leading edge x (mm from front axle)',w.x,10)}${FS.num('aw-z','Leading edge height (mm)',w.z,5)}${st.tab==='front'?FS.num('aw-gap','Centre gap for the nose (mm)',w.gap,10):''}${FS.num('aw-ep','Endplate height (mm, 0 = none)',w.ep,10)}
  <div class="scroll"><table><thead><tr><th>Element</th><th>Chord</th><th>Angle °</th><th>Camber %</th><th>Gap</th><th>Overlap</th><th></th></tr></thead><tbody>${w.els.map((e,i)=>`<tr><td>${i?'Flap '+i:'Main'}</td>${['c','a','m','g','o'].map(k=>`<td><input aria-label="Element ${i} ${k}" data-i="${i}" data-k="${k}" type="number" step="1" value="${e[k]}" style="width:58px;min-height:32px;padding:3px 4px" ${i===0&&(k==='g'||k==='o')?'disabled':''}></td>`).join('')}<td>${w.els.length>1?`<button class="btn small" data-rm="${i}" type="button" aria-label="Remove element">✕</button>`:''}</td></tr>`).join('')}</tbody></table></div>
  <button class="btn small" id="aw-add" type="button" ${w.els.length>=4?'disabled':''}>Add flap</button>
  <p class="note">Angle is to the airflow, trailing edge up for downforce. Gap and overlap place each flap's leading edge relative to the previous element's trailing edge.</p>`;
  const ch=()=>{compute()};
  h.querySelector('#aw-on').onchange=e=>{w.on=e.target.checked;ch()};
  for(const k of ['span','x','z','gap','ep']){const e=h.querySelector('#aw-'+k);if(e)e.onchange=()=>{w[k]=parseFloat(e.value)||0;ch()}}
  h.querySelector('tbody').onchange=e=>{const i=e.target.dataset.i;if(i===undefined)return;w.els[i][e.target.dataset.k]=parseFloat(e.target.value)||0;ch()};
  h.querySelector('tbody').onclick=e=>{const r=e.target.dataset.rm;if(r!==undefined){w.els.splice(+r,1);wingUI();ch()}};
  h.querySelector('#aw-add').onclick=()=>{const l=w.els[w.els.length-1];w.els.push({c:Math.round(l.c*0.75),a:l.a+15,m:6,g:12,o:15});wingUI();ch()};
}
async function load(file){const info=document.getElementById('ae-meshinfo');info.textContent='Reading '+file.name+'…';
  try{const ext=file.name.split('.').pop().toLowerCase();
    if(ext==='step'||ext==='stp'){info.innerHTML='STEP files need a CAD kernel that cannot be loaded inside this page. In SolidWorks use File › Save As › STL (units mm) and drop the STL here. In Fusion 360 or Onshape, export as STL or OBJ.';return}
    const buf=await file.arrayBuffer();st.raw=ext==='obj'?parseOBJ(new TextDecoder().decode(buf)):parseSTL(buf);st.meshName=file.name;reorient(true)}
  catch(e){info.textContent='Could not read the file: '+e.message}}
function reorient(fit){let m;
  try{m=st.raw?orient(st.raw):demoMesh()}catch(e){document.getElementById('ae-meshinfo').textContent=e.message;return}
  st.mesh=m;const t0=performance.now();st.body=bodyAnalysis(m.pos);const b=st.body;
  document.getElementById('ae-meshinfo').textContent=`${st.meshName?FS.esc(st.meshName):'Demo car'}: ${FS.fmt(b.nt,0)} triangles, ${FS.fmt(b.len,0)} × ${FS.fmt(b.W,0)} × ${FS.fmt(b.H,0)} mm. If the size looks wrong, change the units; if the car is sideways, change the axes.`;
  drawBody();compute(fit)}
function drawBody(){if(!vw)return;if(bodyObj){vw.group.remove(bodyObj);bodyObj.geometry.dispose();bodyObj.material.dispose()}
  const p=st.mesh.pos,b=st.body;const g=new THREE.BufferGeometry();const pos=new Float32Array(p.length);for(let i=0;i<p.length;i++)pos[i]=p[i]/1000;
  const col=new Float32Array(p.length);for(let t=0;t<b.nt;t++){const cp=b.cpTri[t];let c;if(isNaN(cp)||Math.abs(cp)<0.02)c=[200,204,210];else if(cp<0)c=[95,80,200];else c=FS.heat(cp);for(let k=0;k<3;k++){col[t*9+k*3]=c[0]/255;col[t*9+k*3+1]=c[1]/255;col[t*9+k*3+2]=c[2]/255}}
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.computeVertexNormals();
  bodyObj=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.6,side:THREE.DoubleSide,flatShading:true}));vw.group.add(bodyObj)}
function compute(fit){save();st.wingRes={front:solveWing('front'),rear:solveWing('rear')};if(st.body){st.body=bodyAnalysis(st.mesh.pos)}drawWings();results();if(fit&&vw){vw.fit(new THREE.Box3().setFromObject(vw.group))}}
function drawWings(){if(!vw)return;if(wingObj){vw.group.remove(wingObj);wingObj.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose()})}
  wingObj=new THREE.Group();const q=0.5*st.rho*(st.V/3.6)**2;
  for(const k of ['front','rear']){const r=st.wingRes[k];if(!r)continue;const pos=[],col=[];
    for(const p of r.r.pan){const dcp=p.tag==='ep'?0:Math.abs(p.f[2])/(q*p.area);const c=p.tag==='ep'?[150,155,165]:FS.heat(dcp/4);const [a,b,cc,d]=p.corners;for(const v of [a,b,cc,a,cc,d]){pos.push(...v);col.push(c[0]/255,c[1]/255,c[2]/255)}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();
    wingObj.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.5,transparent:true,opacity:.95})))}
  vw.group.add(wingObj);vw.render()}
function results(){
  const q=0.5*st.rho*(st.V/3.6)**2,b=st.body,v=FS.vehicle,L=v.wheelbase/1000;const fw=st.wingRes.front,rw=st.wingRes.rear;
  const bodyDrag=b?b.CdA*q:0,bodyDown=-st.ClAbody*q+0;
  const rows=[{n:'Body, pressure',d:b?b.CdpA*q:0,f:0},{n:'Body, skin friction',d:b?b.CfA*q:0,f:0},{n:'Body lift (your input)',d:0,f:bodyDown,x:L*0.45},
    fw&&{n:'Front wing',d:fw.drag,f:fw.down,x:fw.cpx,w:fw},rw&&{n:'Rear wing',d:rw.drag,f:rw.down,x:rw.cpx,w:rw}].filter(Boolean);
  const D=rows.reduce((s,r)=>s+r.d,0),Fd=rows.reduce((s,r)=>s+r.f,0);const mom=rows.reduce((s,r)=>s+(r.f||0)*(r.x||0),0);const front=Fd?100*(1-(mom/Fd)/L):NaN;
  const P=D*st.V/3.6/1000;
  document.getElementById('ae-sp').textContent=st.V+' km/h';
  document.getElementById('ae-kpis').innerHTML=[{v:FS.fmt(Fd,0)+' N',l:`Downforce (${FS.fmt(Fd/9.81,0)} kg)`},{v:FS.fmt(D,0)+' N',l:'Drag'},{v:FS.fmt(Fd/q,2)+' m²',l:'CL·A, downforce area'},{v:FS.fmt(D/q,2)+' m²',l:'CD·A, drag area'},{v:FS.fmt(Fd/Math.max(D,1e-6),2),l:'Downforce ÷ drag'},
    {v:isFinite(front)?FS.fmt(front,0)+' %':'–',l:`Aero balance on front axle (static weight ${v.frontPct} %)`,c:isFinite(front)&&Math.abs(front-v.frontPct)<8?'ok':'warn'},{v:FS.fmt(P,2)+' kW',l:'Power to overcome drag'},{v:b?FS.fmt(b.A,3)+' m²':'–',l:'Frontal area (exact, from mesh)'}]
    .map(k=>`<div class="kpi ${k.c||''}"><div class="v">${k.v}</div><div class="l">${k.l}</div></div>`).join('');
  document.getElementById('ae-break').innerHTML=`<table class="stack"><thead><tr><th>Part</th><th class="n">Downforce</th><th class="n">Drag</th><th>Detail</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${r.n}</td><td class="n">${FS.fmt(r.f,0)} N</td><td class="n">${FS.fmt(r.d,1)} N</td><td style="font-size:13px">${r.w?r.w.els.map((e,i)=>`${i?'flap '+i:'main'} CL ${FS.fmt(e.CL,2)}${e.CL>2?' <span class="tag warn">may stall</span>':''}`).join(', ')+`; induced ${FS.fmt(r.w.ind,1)} N`:''}${r.n==='Body, pressure'&&b?`Cd ${FS.fmt(b.CdpA/b.A,2)} on frontal area`:''}${r.n==='Body, skin friction'&&b?`wetted ${FS.fmt(b.wet,2)} m², Re ${b.Re.toExponential(1)}`:''}</td></tr>`).join('')}</tbody></table>`;
  // chart
  const s=document.getElementById('ae-chart');const W=s.clientWidth||420,H=240,pl=48,pb=28;s.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const sp=[];for(let k=0;k<=130;k+=10)sp.push(k);const fac=x=>(x/st.V)**2;const ymax=Math.max(Fd,D)*fac(130)*1.1||1;
  const X=x=>pl+(W-pl-10)*x/130,Y=y=>H-pb-(H-pb-10)*y/ymax;const path=val=>sp.map((x,i)=>`${i?'L':'M'}${X(x).toFixed(1)} ${Y(val*fac(x)).toFixed(1)}`).join('');
  const ticks=[0,0.25,0.5,0.75,1].map(t=>Math.round(ymax*t/50)*50);
  s.innerHTML=ticks.map(t=>`<line x1="${pl}" x2="${W-10}" y1="${Y(t)}" y2="${Y(t)}" stroke="currentColor" stroke-opacity=".12"/>${W>360?`<text x="${pl-6}" y="${Y(t)+4}" font-size="11" text-anchor="end" fill="currentColor">${t}</text>`:''}`).join('')+
   [0,40,80,120].map(x=>`<text x="${X(x)}" y="${H-8}" font-size="11" text-anchor="middle" fill="currentColor">${x} km/h</text>`).join('')+
   `<path d="${path(Fd)}" fill="none" stroke="#1f5fd1" stroke-width="2.5"/><path d="${path(D)}" fill="none" stroke="#d7261e" stroke-width="2.5"/>`+
   `<text x="${X(128)}" y="${Y(Fd*fac(128))-6}" font-size="12" text-anchor="end" fill="#1f5fd1">Downforce N</text><text x="${X(128)}" y="${Y(D*fac(128))-6}" font-size="12" text-anchor="end" fill="#d7261e">Drag N</text>`;
  // cornering
  const m=v.massCar+v.massDriver,mu=v.mu,ClA=Fd/q;const vc=(R,cla)=>{const den=1-mu*st.rho*cla*R/(2*m);return den>0?Math.sqrt(mu*9.81*R/den)*3.6:Infinity};
  document.getElementById('ae-corner').innerHTML=`<table><thead><tr><th>Corner radius</th><th class="n">No aero</th><th class="n">With this package</th><th class="n">Gain</th></tr></thead><tbody>${[9.1,15,30,50].map(R=>{const a=vc(R,0),c=vc(R,ClA);return `<tr><td>${R===9.1?'Skidpad, about 9.1 m':R+' m'}</td><td class="n">${FS.fmt(a,1)} km/h</td><td class="n">${FS.fmt(c,1)} km/h</td><td class="n">+${FS.fmt(c-a,1)}</td></tr>`}).join('')}</tbody></table><p class="note">Steady-state grip limit with μ = ${mu} and ${m} kg including the driver, ignoring load sensitivity and the extra mass of the aero kit. Skidpad time on a 9.125 m radius circle drops roughly in proportion to the speed gain.</p>`;
  // rules
  const R=v.tyreD/2,out=[];
  if(fw){const top=fw.g.zmax*1000,xmin=fw.g.xmin*1000;out.push({ok:top<350,t:`Front wing top ${FS.fmt(top,0)} mm, must be below 350 mm ahead of the front tyres`});out.push({ok:xmin>=-R-700,t:`Front wing reaches ${FS.fmt(-R-xmin,0)} mm ahead of the front tyres, max 700 mm`});out.push({ok:fw.g.zmin*1000>=30,t:`Front wing lowest point ${FS.fmt(fw.g.zmin*1000,0)} mm, min ground clearance 30 mm (T 2.2.1)`});const ow=v.trackF/2+v.tyreW/2;out.push({ok:st.wings.front.span/2<=ow,t:`Front wing half-span ${st.wings.front.span/2} mm vs outer tyre face ${FS.fmt(ow,0)} mm`})}
  if(rw){const top=rw.g.zmax*1000,xmax=rw.g.xmax*1000+20,lo=rw.g.zmin*1000;out.push({ok:top<=1100,t:`Rear wing top ${FS.fmt(top,0)} mm, max 1100 mm`});out.push({ok:xmax<=v.wheelbase+R+250,t:`Rear wing ends ${FS.fmt(xmax-(v.wheelbase+R),0)} mm behind the rear tyres, max 250 mm`});
    const lim=lo>=700?v.trackR/2+v.tyreW/2:v.trackR/2-v.tyreW/2-150;out.push({ok:st.wings.rear.span/2<=lim,t:`Rear wing half-span ${st.wings.rear.span/2} mm, limit ${FS.fmt(lim,0)} mm for a wing whose lowest point is ${lo>=700?'above':'below'} 700 mm`})}
  out.push({ok:true,t:'Every aero device must also take 200 N over 225 cm² with under 10 mm deflection, and 50 N anywhere with under 25 mm (T 8.3). Check mounts in the chassis or a separate FEA.'});
  document.getElementById('ae-rules').innerHTML=out.map(x=>`<li><span class="tag ${x.ok?'ok':'bad'}">${x.ok?'Pass':'Fix'}</span><span>${x.t}</span></li>`).join('');
}
FS.on('vehicle',()=>{if(document.getElementById('ae-kpis'))reorient()});
FS.initAero=ui;
})();
