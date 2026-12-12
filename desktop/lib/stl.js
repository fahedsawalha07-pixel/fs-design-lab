// STL read/write and the transform to the solver frame (metres, flow +x i.e. car nose at smallest x, z up, ground z = 0, centred on y = 0).
function parse(buf){
  buf=Buffer.isBuffer(buf)?buf:Buffer.from(buf);
  const n=buf.length>=84?buf.readUInt32LE(80):0;
  if(buf.length===84+n*50&&n>0){const t=new Float32Array(n*9);for(let i=0;i<n;i++){const o=84+i*50+12;for(let k=0;k<9;k++)t[i*9+k]=buf.readFloatLE(o+k*4)}return t}
  const s=buf.toString('latin1');const v=[];const re=/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;let m;while((m=re.exec(s)))v.push(+m[1],+m[2],+m[3]);
  if(!v.length)throw new Error('Not a readable STL file');return Float32Array.from(v);
}
function write(tris){const n=tris.length/9;const b=Buffer.alloc(84+n*50);b.write('FS Design Lab',0,'latin1');b.writeUInt32LE(n,80);
  for(let i=0;i<n;i++){const o=84+i*50;const p=k=>tris[i*9+k];
    const ux=p(3)-p(0),uy=p(4)-p(1),uz=p(5)-p(2),vx=p(6)-p(0),vy=p(7)-p(1),vz=p(8)-p(2);let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;
    b.writeFloatLE(nx/l,o);b.writeFloatLE(ny/l,o+4);b.writeFloatLE(nz/l,o+8);for(let k=0;k<9;k++)b.writeFloatLE(p(k),o+12+k*4)}
  return b}
function bounds(t){const mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];for(let i=0;i<t.length;i+=3)for(let k=0;k<3;k++){const v=t[i+k];if(v<mn[k])mn[k]=v;if(v>mx[k])mx[k]=v}return {min:mn,max:mx}}
const UNIT={mm:0.001,cm:0.01,m:1,in:0.0254};
// opts: {units, fwd:'-x'|'+x'|'-y'|'+y'|'+z'|'-z' (direction the nose points), up:'+z'|'+y'|..., ref:{min,max} to align several files the same way}
function axisVec(a){const s=a[0]==='-'?-1:1;const i='xyz'.indexOf(a[1]);const v=[0,0,0];v[i]=s;return v}
function frameMatrix(fwd,up){
  const f=axisVec(fwd),u=axisVec(up);if(f.some((v,i)=>v&&u[i]))throw new Error('Forward and up axes must differ');
  // solver x = -forward (flow goes from nose to tail), z = up, y = z cross x
  const X=f.map(v=>-v),Z=u,Y=[Z[1]*X[2]-Z[2]*X[1],Z[2]*X[0]-Z[0]*X[2],Z[0]*X[1]-Z[1]*X[0]];
  return [X,Y,Z];
}
function toSolver(tris,{units='mm',fwd='-x',up='+z'},align){
  const s=UNIT[units]||1;const R=frameMatrix(fwd,up);const out=new Float32Array(tris.length);
  for(let i=0;i<tris.length;i+=3){const x=tris[i]*s,y=tris[i+1]*s,z=tris[i+2]*s;
    out[i]=R[0][0]*x+R[0][1]*y+R[0][2]*z;out[i+1]=R[1][0]*x+R[1][1]*y+R[1][2]*z;out[i+2]=R[2][0]*x+R[2][1]*y+R[2][2]*z}
  // shift: ground (lowest point of the reference, normally the body with wheels) to z = 0, centre y, keep x relative
  const b=align||bounds(out);const dy=-(b.min[1]+b.max[1])/2,dz=-b.min[2];
  for(let i=0;i<out.length;i+=3){out[i+1]+=dy;out[i+2]+=dz}
  return {tris:out,shift:[0,dy,dz],bounds:bounds(out)};
}
// Mirror a half model (y >= 0 side) about y = 0 to get the full car. Triangle winding is flipped so normals stay outward.
function mirrorY(tris,centreOn=0){const n=tris.length;const out=new Float32Array(n*2);out.set(tris);
  for(let i=0;i<n;i+=9){for(const [a,b] of [[0,0],[1,2],[2,1]]){out[n+i+a*3]=tris[i+b*3];out[n+i+a*3+1]=2*centreOn-tris[i+b*3+1];out[n+i+a*3+2]=tris[i+b*3+2]}}
  return out}
function frontalArea(tris){ // projected area on the y-z plane, rasterised at 5 mm
  const b=bounds(tris),h=0.005;const ny=Math.ceil((b.max[1]-b.min[1])/h)+1,nz=Math.ceil((b.max[2]-b.min[2])/h)+1;if(ny*nz>2e7)return null;
  const g=new Uint8Array(ny*nz);
  for(let i=0;i<tris.length;i+=9){const P=[[tris[i+1],tris[i+2]],[tris[i+4],tris[i+5]],[tris[i+7],tris[i+8]]].map(([y,z])=>[(y-b.min[1])/h,(z-b.min[2])/h]);
    const y0=Math.max(0,Math.floor(Math.min(P[0][0],P[1][0],P[2][0]))),y1=Math.min(ny-1,Math.ceil(Math.max(P[0][0],P[1][0],P[2][0])));
    const z0=Math.max(0,Math.floor(Math.min(P[0][1],P[1][1],P[2][1]))),z1=Math.min(nz-1,Math.ceil(Math.max(P[0][1],P[1][1],P[2][1])));
    const ed=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
    for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++){const p=[y+0.5,z+0.5];const e0=ed(P[0],P[1],p),e1=ed(P[1],P[2],p),e2=ed(P[2],P[0],p);if((e0>=0&&e1>=0&&e2>=0)||(e0<=0&&e1<=0&&e2<=0))g[y*nz+z]=1}}
  let c=0;for(const v of g)c+=v;return c*h*h}
module.exports={parse,write,bounds,toSolver,mirrorY,frontalArea,frameMatrix,UNIT};
