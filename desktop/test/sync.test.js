const test=require('node:test'),assert=require('node:assert');
const fs=require('fs'),os=require('os'),path=require('path');
const {GitHub}=require('../lib/github');const {Sync,merge3}=require('../lib/sync');const P=require('../lib/project');
const {createMock}=require('./mock-github');
const tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'fslab-sync-'));
const setState=(dir,key,val)=>{const p=P.read(dir);p.state[key]=val;P.write(dir,p)};

test('merge3 merges disjoint edits and reports conflicts',()=>{
  const base={a:{x:1,y:2},b:[1],c:'s'};
  const r=merge3(base,{a:{x:5,y:2},b:[1],c:'mine'},{a:{x:1,y:9},b:[1,2],c:'theirs'});
  assert.deepStrictEqual(r.value,{a:{x:5,y:9},b:[1,2],c:'mine'});
  assert.deepStrictEqual(r.conflicts,['c']);
});

test('create, invite, join, edit on both sides, history and restore',async()=>{
  const mock=createMock();
  const ali=new Sync(new GitHub({token:'a',fetchImpl:mock.fetchFor('ali')}));
  const sara=new Sync(new GitHub({token:'s',fetchImpl:mock.fetchFor('sara')}));
  // Ali creates the project and shares it
  const dA=tmp();P.create(dA,'FS26 car');setState(dA,'fs.vehicle',{wheelbase:1550,trackF:1200,massCar:220});
  fs.writeFileSync(path.join(dA,'models','body.stl'),Buffer.from('solid a\nendsolid a\n'));
  const full=await ali.createRepo({name:'fs26-car'});
  await ali.link(dA,full);const r1=await ali.push(dA,'Create project');assert.ok(r1.pushed);
  assert.strictEqual((await ali.listProjects()).length,1);
  assert.strictEqual(await ali.invite(dA,'sara'),'invited');
  // Sara accepts and joins into an empty folder
  const inv=await sara.myInvites();assert.strictEqual(inv.length,1);await sara.accept(inv[0].id);
  const dS=tmp();await sara.link(dS,full);
  assert.strictEqual(P.read(dS).state['fs.vehicle'].wheelbase,1550);
  assert.ok(fs.existsSync(path.join(dS,'models','body.stl')));
  // both edit different fields; Sara saves first, Ali's save merges
  setState(dS,'fs.vehicle',{...P.read(dS).state['fs.vehicle'],trackF:1180});await sara.push(dS,'Narrower front track');
  setState(dA,'fs.vehicle',{...P.read(dA).state['fs.vehicle'],massCar:210});
  const r2=await ali.push(dA,'Lighter car');assert.ok(r2.pushed);assert.deepStrictEqual(r2.pulled.conflicts,[]);
  assert.deepStrictEqual(P.read(dA).state['fs.vehicle'],{wheelbase:1550,trackF:1180,massCar:210});
  const r3=await sara.pull(dS);assert.ok(r3.updated);assert.strictEqual(P.read(dS).state['fs.vehicle'].massCar,210);
  // same field edited on both sides: the saver's value wins and the conflict is reported
  setState(dS,'fs.vehicle',{...P.read(dS).state['fs.vehicle'],wheelbase:1600});await sara.push(dS,'Longer');
  setState(dA,'fs.vehicle',{...P.read(dA).state['fs.vehicle'],wheelbase:1530});
  const r4=await ali.push(dA,'Shorter');assert.deepStrictEqual(r4.pulled.conflicts,['state.fs.vehicle.wheelbase']);
  assert.strictEqual(P.read(dA).state['fs.vehicle'].wheelbase,1530);
  // binary file changed on both sides keeps both
  fs.writeFileSync(path.join(dS,'models','body.stl'),'sara');await sara.push(dS,'Sara body');
  fs.writeFileSync(path.join(dA,'models','body.stl'),'ali');const r5=await ali.push(dA,'Ali body');
  assert.deepStrictEqual(r5.pulled.kept,['models/body (teammate).stl']);
  // deleting a file propagates
  fs.rmSync(path.join(dA,'models','body (teammate).stl'));await ali.push(dA,'tidy');await sara.pull(dS);
  assert.ok(!fs.existsSync(path.join(dS,'models','body (teammate).stl')));
  // history and an old version
  const h=await sara.history(dS);assert.ok(h.length>=7);assert.strictEqual(h[h.length-1].message,'Initial commit');
  const old=await sara.projectAt(dS,h.find(c=>c.message==='Narrower front track').sha);
  assert.strictEqual(old.state['fs.vehicle'].trackF,1180);assert.strictEqual(old.state['fs.vehicle'].massCar,220);
  // local-only folder never uploaded
  assert.ok(!Object.keys(mock.repos[full].trees[Object.values(mock.repos[full].commits).at(-1).tree]).some(k=>k.startsWith('.fslab')));
});
