// Shared UI helpers, 3D viewer, car setup drawer.
(function(){
FS.el = (html)=>{const t=document.createElement('template');t.innerHTML=html.trim();return t.content.firstElementChild};
FS.num = (id,label,val,step='any',extra='')=>`<div class="row"><label for="${id}">${label}</label><input id="${id}" type="number" step="${step}" value="${val}" ${extra}></div>`;
FS.matOptions = (sel)=>FS.allMaterials().map(m=>`<option value="${FS.esc(m.id)}" ${m.id===sel?'selected':''}>${FS.esc(m.name)}</option>`).join('');
FS.bus = new EventTarget();
FS.emit = (n)=>FS.bus.dispatchEvent(new Event(n));
FS.on = (n,f)=>FS.bus.addEventListener(n,f);

FS.viewer = function(host){
  const ok = !!window.THREE;
  if(!ok){host.innerHTML='<div class="msg" style="margin:20px">3D view needs the three.js library, which did not load. Check your connection and reload.</div>';return null}
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  host.prepend(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(35,1,0.01,200);
  camera.up.set(0,0,1); camera.position.set(-3.2,-3.4,2.2);
  scene.add(new THREE.HemisphereLight(0xffffff,0x667080,0.9));
  const dl=new THREE.DirectionalLight(0xffffff,0.7); dl.position.set(-3,-2,5); scene.add(dl);
  const grid=new THREE.GridHelper(6,24,0x8890a0,0xb8bec8); grid.rotation.x=Math.PI/2; grid.material.opacity=.35; grid.material.transparent=true; scene.add(grid);
  const group=new THREE.Group(); scene.add(group);
  const controls=new THREE.OrbitControls(camera,renderer.domElement); controls.target.set(0.8,0,0.35);
  let raf=0; const render=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;renderer.render(scene,camera)})};
  controls.addEventListener('change',render);
  const ro=new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();render()}); ro.observe(host);
  const fit=(box)=>{const c=box.getCenter(new THREE.Vector3()),s=box.getSize(new THREE.Vector3()).length();controls.target.copy(c);
    camera.position.set(c.x-s*0.85,c.y-s*0.95,c.z+s*0.6);camera.near=s/200;camera.far=s*20;camera.updateProjectionMatrix();controls.update();render()};
  const clear=()=>{while(group.children.length){const o=group.children.pop();o.traverse(x=>{if(x.geometry)x.geometry.dispose();if(x.material)(Array.isArray(x.material)?x.material:[x.material]).forEach(m=>m.dispose())})}};
  const view=(dir)=>{const c=controls.target,d=camera.position.distanceTo(c);const v={side:[0,-1,0],top:[0.0001,0,1],front:[-1,0,0],iso:[-0.6,-0.65,0.45]}[dir];const n=new THREE.Vector3(...v).normalize();camera.position.copy(c.clone().add(n.multiplyScalar(d)));controls.update();render()};
  return {renderer,scene,camera,controls,group,render,fit,clear,view,grid};
};
FS.viewButtons = (vw)=>{const d=FS.el(`<div class="hud"><button class="btn small" data-v="iso">3D</button><button class="btn small" data-v="side">Side</button><button class="btn small" data-v="top">Top</button><button class="btn small" data-v="front">Front</button></div>`);
  d.addEventListener('click',e=>{const v=e.target.dataset.v;if(v&&vw)vw.view(v)});return d};

// Car setup drawer
const fields=[['type','Powertrain',null],['massCar','Car mass without driver (kg)',1],['massDriver','Driver mass (kg)',1],['wheelbase','Wheelbase (mm)',1],['trackF','Front track (mm)',1],['trackR','Rear track (mm)',1],
  ['cgH','CG height (mm)',1],['frontPct','Static weight on front (%)',0.5],['tyreD','Tyre diameter (mm)',1],['tyreW','Tyre width (mm)',1],['mu','Peak tyre grip μ',0.05],['rollFront','Front roll stiffness share (%)',1]];
FS.renderDrawer = function(){
  const v=FS.vehicle, d=document.getElementById('drawer');
  d.innerHTML=`<h2 style="font-size:26px">Car setup</h2><p class="note">Shared by every section. Saved in this browser.</p><div class="ctrl">`+
  fields.map(([k,l,s])=>k==='type'?`<div class="row"><label for="cv-type">${l}</label><select id="cv-type"><option ${v.type==='CV'?'selected':''} value="CV">Combustion (CV)</option><option ${v.type==='EV'?'selected':''} value="EV">Electric (EV)</option></select></div>`:FS.num('cv-'+k,l,v[k],s)).join('')+
  `</div><ul class="checks" id="cvChecks" style="margin-top:14px"></ul><p style="margin-top:16px"><button class="btn primary" id="cvClose" type="button">Done</button></p>`;
  const upd=()=>{for(const [k]of fields){const e=document.getElementById('cv-'+k);v[k]=k==='type'?e.value:parseFloat(e.value)||0}FS.saveVehicle();checks();FS.emit('vehicle')};
  d.querySelectorAll('input,select').forEach(e=>e.addEventListener('change',upd));
  d.querySelector('#cvClose').onclick=()=>FS.toggleDrawer(false);
  const checks=()=>{const c=FS.vehicleChecks();document.getElementById('cvChecks').innerHTML=c.map(x=>`<li><span class="tag ${x.ok?'ok':'bad'}">${x.ok?'Pass':'Fail'}</span><span>${x.t}</span></li>`).join('')};
  checks();
};
FS.vehicleChecks = ()=>{const v=FS.vehicle;const r=Math.min(v.trackF,v.trackR)/Math.max(v.trackF,v.trackR);
  // static rollover threshold estimate (rigid): tan(phi)=t/(2h)
  const tilt=Math.atan(Math.min(v.trackF,v.trackR)/(2*v.cgH))*180/Math.PI;
  return [{ok:v.wheelbase>=1525,t:`Wheelbase ${v.wheelbase} mm, min 1525 mm (T 2.9.1)`},
    {ok:r>=0.75,t:`Smaller track is ${(r*100).toFixed(0)} % of larger, min 75 % (T 2.9.2)`},
    {ok:tilt>60,t:`Rigid-body rollover angle about ${tilt.toFixed(0)}°. Tilt table is 60° with the tallest driver (IN 7.1.3); suspension and tyre compliance lower the real figure, so keep a margin.`}]};
FS.toggleDrawer = (on)=>{document.getElementById('drawer').classList.toggle('on',on);document.getElementById('scrim').classList.toggle('on',on);if(on)FS.renderDrawer()};
})();
