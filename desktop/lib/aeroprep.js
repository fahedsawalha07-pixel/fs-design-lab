// Aero geometry prep (runs in a worker): read the STLs, rotate and scale into the solver frame, put the car on the ground and centre it,
// mirror a half model, and measure bounds and frontal area. Works on typed arrays only, so 100 MB STLs stay fast.
const fs=require('fs');const STL=require('./stl');
function prep({srcs,fwd,up,halfModel}){
  const R=STL.frameMatrix(fwd||'-x',up||'+z');const parts={};
  for(const k of Object.keys(srcs)){const s=srcs[k];if(!s)continue;const t=STL.parse(fs.readFileSync(s.file));const sc=STL.UNIT[s.units]||1;const o=new Float32Array(t.length);
    for(let i=0;i<t.length;i+=3){const x=t[i]*sc,y=t[i+1]*sc,z=t[i+2]*sc;o[i]=R[0][0]*x+R[0][1]*y+R[0][2]*z;o[i+1]=R[1][0]*x+R[1][1]*y+R[1][2]*z;o[i+2]=R[2][0]*x+R[2][1]*y+R[2][2]*z}parts[k]=o}
  const box=arrs=>{const mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];for(const a of arrs)for(let i=0;i<a.length;i+=3)for(let k=0;k<3;k++){const v=a[i+k];if(v<mn[k])mn[k]=v;if(v>mx[k])mx[k]=v}return {min:mn,max:mx}};
  const bb=box(Object.values(parts));let dy=-(bb.min[1]+bb.max[1])/2;
  if(halfModel){dy=0;if(bb.max[1]<=1e-3&&bb.min[1]<0)for(const k in parts){const a=parts[k];for(let i=1;i<a.length;i+=3)a[i]=-a[i]}} // half model on y<0 side -> flip to y>0
  const dz=-bb.min[2],dx=-bb.min[0];for(const k in parts){const a=parts[k];for(let i=0;i<a.length;i+=3){a[i]+=dx;a[i+1]+=dy;a[i+2]+=dz}}
  const full={};for(const k in parts)full[k]=halfModel?STL.mirrorY(parts[k]):parts[k];
  const all=Object.values(full);const fb=box(all);
  let n=0;for(const a of all)n+=a.length;const cat=new Float32Array(n);let o=0;for(const a of all){cat.set(a,o);o+=a.length}
  return {full,fb,area:STL.frontalArea(cat)}}
module.exports={prep};
