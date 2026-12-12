// FS Design Lab desktop: wraps the website and adds project files, real solvers, shared GitHub projects and auto-update.
const {app,BrowserWindow,ipcMain,dialog,Menu,shell,safeStorage,nativeImage}=require('electron');
const fs=require('fs'),path=require('path');
const P=require('./lib/project');const {Tools}=require('./lib/tools');const {Runs}=require('./lib/runs');
const {GitHub,deviceFlow}=require('./lib/github');const {Sync,readState}=require('./lib/sync');
const CONFIG=JSON.parse(fs.readFileSync(path.join(__dirname,'config.json'),'utf8'));

if(!app.requestSingleInstanceLock()){app.quit()}
let win=null,current=null; // current = {dir}
const userData=()=>app.getPath('userData');
const settingsFile=()=>path.join(userData(),'settings.json');
let settings={};try{settings=JSON.parse(fs.readFileSync(path.join(app.getPath('userData'),'settings.json'),'utf8'))}catch(e){settings={}}
settings.recent=settings.recent||[];settings.paths=settings.paths||{};settings.repoDirs=settings.repoDirs||{};
const saveSettings=()=>{try{fs.writeFileSync(settingsFile(),JSON.stringify(settings,null,1))}catch(e){}};
const send=(ch,d)=>{if(win&&!win.isDestroyed())win.webContents.send(ch,d)};

const resources=app.isPackaged?process.resourcesPath:path.join(__dirname,'build','resources');
const tools=new Tools({userData:userData(),resources,settings});
const runs=new Runs({tools,cacheDir:path.join(userData(),'runs'),emit:e=>send('job',e)});

// ---------------- GitHub auth (token encrypted with the OS keychain via safeStorage) ----------------
const tokenFile=()=>path.join(userData(),'github-token.bin');
function loadToken(){if(memToken)return memToken;try{const b=fs.readFileSync(tokenFile());return safeStorage.isEncryptionAvailable()?safeStorage.decryptString(b):null}catch(e){return null}}
let memToken=null; // used when the OS has no secure storage: the sign-in then lasts until the app closes
function saveToken(t){memToken=t||null;if(!t){fs.rmSync(tokenFile(),{force:true});return}if(!safeStorage.isEncryptionAvailable())return;fs.writeFileSync(tokenFile(),safeStorage.encryptString(t))}
let gh=null,ghUser=null;
const GH_API=!app.isPackaged&&process.env.FSLAB_GITHUB_API||undefined; // tests point this at a local mock
async function initGitHub(){const t=loadToken();if(!t){gh=null;ghUser=null;return}gh=new GitHub({token:t,api:GH_API});try{ghUser=(await gh.user()).login}catch(e){if(e.status===401){saveToken(null);gh=null;ghUser=null}}}
const sync=()=>{if(!gh)throw new Error('Sign in with GitHub first (Team tab).');return new Sync(gh)};
const needProject=()=>{if(!current)throw new Error('Open or create a project first.');return current.dir};

// ---------------- project handling ----------------
function setCurrent(dir){current=dir?{dir}:null;if(dir){settings.lastProject=dir;settings.recent=[dir,...settings.recent.filter(d=>d!==dir)].slice(0,8);const st=readState(dir);if(st)settings.repoDirs[st.repo]=dir;saveSettings()}
  updateTitle();buildMenu();startPolling()}
function updateTitle(){if(!win)return;let t='FS Design Lab';if(current){try{t=P.read(current.dir).name+' · '+t}catch(e){}}win.setTitle(t)}
function projectInfo(){if(!current)return null;const p=P.read(current.dir);const st=readState(current.dir);return {dir:current.dir,project:p,shared:st?{repo:st.repo,base:st.base.commit}:null}}

// poll the shared repo for teammates' saves every 60 s
let pollTimer=null;
function startPolling(){clearInterval(pollTimer);pollTimer=setInterval(async()=>{try{if(!current||!gh||!readState(current.dir))return;const h=await sync().remoteHead(current.dir);if(h&&h.head!==h.base)send('team',{type:'remote-changes'})}catch(e){}},60000)}

// ---------------- window ----------------
function siteIndex(){return app.isPackaged?path.join(__dirname,'site','index.html'):path.join(__dirname,'..','index.html')} // dev runs use the live website files
function createWindow(){
  win=new BrowserWindow({width:1440,height:920,minWidth:900,minHeight:600,title:'FS Design Lab',backgroundColor:'#0f1114',
    icon:path.join(__dirname,'build','icon.png'),webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  win.loadFile(siteIndex());
  win.webContents.setWindowOpenHandler(({url})=>{if(/^https:\/\//.test(url))shell.openExternal(url);return {action:'deny'}});
  win.webContents.on('will-navigate',(e,url)=>{if(!url.startsWith('file://')){e.preventDefault();if(/^https:\/\//.test(url))shell.openExternal(url)}});
  win.on('page-title-updated',e=>e.preventDefault());updateTitle();
}
function buildMenu(){
  const m=a=>()=>send('menu',a);
  const recent=settings.recent.filter(d=>fs.existsSync(path.join(d,P.FILE))).map(d=>({label:d,click:()=>{setCurrent(d);send('project',{type:'opened'})}}));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:'File',submenu:[{label:'New project…',accelerator:'CmdOrCtrl+N',click:m('new')},{label:'Open project…',accelerator:'CmdOrCtrl+O',click:m('open')},
      {label:'Open recent',submenu:recent.length?recent:[{label:'None',enabled:false}]},{type:'separator'},
      {label:'Save',accelerator:'CmdOrCtrl+S',click:m('save')},{label:'Show project folder',click:()=>current&&shell.openPath(current.dir),enabled:!!current},{type:'separator'},{role:'quit'}]},
    {label:'Edit',submenu:[{role:'undo'},{role:'redo'},{type:'separator'},{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}]},
    {label:'Solvers',submenu:[{label:'Solver setup',click:m('solvers:setup')},{label:'Chassis FEA (CalculiX)',click:m('solvers:chassis')},{label:'Part FEA (CalculiX)',click:m('solvers:part')},{label:'Aero CFD',click:m('solvers:aero')},{label:'Run history',click:m('solvers:history')}]},
    {label:'Team',submenu:[{label:'Team and sharing',click:m('team')},{label:'Save and sync now',accelerator:'CmdOrCtrl+Shift+S',click:m('sync')},{label:'Get teammates\' changes',click:m('pull')}]},
    {label:'View',submenu:[{role:'reload'},{role:'toggleDevTools'},{type:'separator'},{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{type:'separator'},{role:'togglefullscreen'}]},
    {label:'Help',submenu:[{label:'Check for updates',click:()=>checkUpdates(true)},{label:`Version ${app.getVersion()}`,enabled:false},{label:'Open the website version',click:()=>shell.openExternal('https://fahedsawalha07-pixel.github.io/fs-design-lab/')}]},
  ]));
}

// ---------------- auto-update (GitHub Releases) ----------------
let updater=null,updateReady=false;
function setupUpdater(){if(!app.isPackaged)return;try{updater=require('electron-updater').autoUpdater}catch(e){return}
  updater.autoDownload=true;updater.autoInstallOnAppQuit=true;
  updater.on('checking-for-update',()=>send('update',{status:'checking'}));
  updater.on('update-available',i=>send('update',{status:'downloading',version:i.version}));
  updater.on('update-not-available',()=>send('update',{status:'latest',version:app.getVersion()}));
  updater.on('download-progress',p=>send('update',{status:'downloading',percent:p.percent}));
  updater.on('error',e=>send('update',{status:'error',message:String(e&&e.message||e).split('\n')[0]}));
  updater.on('update-downloaded',async i=>{updateReady=true;send('update',{status:'ready',version:i.version});
    if(runs.jobs.size)return; // don't interrupt a solver run; it installs when the app closes
    const r=await dialog.showMessageBox(win,{type:'info',buttons:['Restart now','Later'],defaultId:0,cancelId:1,title:'Update ready',message:`FS Design Lab ${i.version} is ready.`,detail:'Restart to use it now, or it will install the next time you close the app. Your project is saved first.'});
    if(r.response===0){send('menu','save');setTimeout(()=>updater.quitAndInstall(),800)}});
  checkUpdates(false)}
async function checkUpdates(manual){if(!updater){if(manual)dialog.showMessageBox(win,{message:'Updates only work in the installed app.'});return}
  try{await updater.checkForUpdates()}catch(e){if(manual)dialog.showMessageBox(win,{type:'warning',message:'Could not check for updates',detail:String(e.message||e)})}}

// ---------------- IPC ----------------
const H=(ch,fn)=>ipcMain.handle(ch,async(_e,...a)=>{try{return {ok:true,value:await fn(...a)}}catch(e){return {ok:false,error:e.message||String(e)}}});
H('app:info',()=>({version:app.getVersion(),platform:process.platform,packaged:app.isPackaged,clientId:!!CONFIG.githubClientId,releasesUrl:CONFIG.releasesUrl,updateReady}));
H('app:openExternal',url=>{if(!/^https:\/\//.test(url))throw new Error('Only https links');return shell.openExternal(url)});
H('project:get',()=>projectInfo());
H('project:recent',()=>settings.recent.filter(d=>fs.existsSync(path.join(d,P.FILE))).map(d=>{try{return {dir:d,name:P.read(d).name}}catch(e){return null}}).filter(Boolean));
H('project:new',async name=>{const r=await dialog.showOpenDialog(win,{title:'Choose where to keep the project folder',properties:['openDirectory','createDirectory']});if(r.canceled)return null;
  const dir=path.join(r.filePaths[0],P.safeName(name||'FS car'));P.create(dir,name||'FS car');setCurrent(dir);return projectInfo()});
H('project:open',async()=>{const r=await dialog.showOpenDialog(win,{title:'Open a project folder',properties:['openDirectory']});if(r.canceled)return null;P.read(r.filePaths[0]);setCurrent(r.filePaths[0]);return projectInfo()});
H('project:openPath',d=>{P.read(d);setCurrent(d);return projectInfo()});
H('project:close',()=>{setCurrent(null);return null});
H('project:saveState',state=>{const dir=needProject();const p=P.read(dir);p.state=state;P.write(dir,p);return {updated:p.updated}});
H('project:import',async kind=>{const filters=kind==='cad'?[{name:'CAD solid',extensions:['step','stp','iges','igs']}]:[{name:'CAD or mesh',extensions:['step','stp','iges','igs','stl']}];
  const r=await dialog.showOpenDialog(win,{title:'Import a model',properties:['openFile'],filters});if(r.canceled)return null;const src=r.filePaths[0];
  if(!current)return {abs:src,rel:null,name:path.basename(src)};const rel=P.importFile(current.dir,src);return {abs:P.resolve(current.dir,rel),rel,name:path.basename(rel)}});
H('project:files',()=>{if(!current)return [];return P.list(current.dir).filter(f=>f.startsWith('models/')).map(rel=>({rel,abs:P.resolve(current.dir,rel),name:path.basename(rel)}))});
H('project:readFile',rel=>{const b=fs.readFileSync(P.resolve(needProject(),rel));return new Uint8Array(b)});
H('project:readAbs',p=>{const ok=[runs.cache,current&&current.dir].filter(Boolean).some(r=>path.resolve(p).startsWith(path.resolve(r)+path.sep));if(!ok)throw new Error('Not allowed');return new Uint8Array(fs.readFileSync(p))});
H('project:reveal',()=>shell.openPath(needProject()));
H('tools:status',()=>tools.status());
let installQ=Promise.resolve();const installing=new Map(); // one install at a time; a repeat click joins the one in progress
H('tools:install',name=>{if(installing.has(name))return installing.get(name);const p=installQ.then(()=>installOne(name));installQ=p.catch(()=>{});installing.set(name,p);p.finally(()=>installing.delete(name)).catch(()=>{});return p});
async function installOne(name){const id='install-'+name;const log=t=>send('job',{id,type:'log',text:t});
  try{const f=name==='ccx'?await tools.installCalculix(log):name==='gmsh'?await tools.installGmsh(log):name==='openfoam-docker'?await tools.pullOpenFoam(log):null;send('job',{id,type:'done',result:{path:f}});return f}
  catch(e){send('job',{id,type:'error',message:e.message});throw e}}
H('tools:locate',async name=>{const r=await dialog.showOpenDialog(win,{title:`Locate ${name}`,properties:['openFile']});if(r.canceled)return null;settings.paths[name]=r.filePaths[0];saveSettings();return r.filePaths[0]});
H('tools:wsl',()=>tools.openWslInstaller());
H('run:start',(kind,params)=>runs.start(kind,params,{projectDir:current&&current.dir}));
H('run:cancel',id=>runs.cancel(id));
H('gh:status',async()=>{if(gh&&!ghUser)await initGitHub();return {signedIn:!!ghUser,login:ghUser,clientId:!!CONFIG.githubClientId}});
H('gh:signIn',async()=>{if(!CONFIG.githubClientId)throw new Error('Device sign-in is not set up in this build. Use a token instead.');
  const t=await deviceFlow(CONFIG.githubClientId,{onCode:c=>{send('gh:code',c);shell.openExternal(c.url)}});saveToken(t);await initGitHub();return ghUser});
H('gh:signInToken',async t=>{t=String(t||'').trim();const g=new GitHub({token:t,api:GH_API});const u=await g.user();saveToken(t);gh=g;ghUser=u.login;return ghUser});
H('gh:signOut',()=>{saveToken(null);gh=null;ghUser=null;return true});
H('team:list',async()=>{const l=await sync().listProjects();return l.map(x=>({...x,localDir:settings.repoDirs[x.full]&&fs.existsSync(settings.repoDirs[x.full])?settings.repoDirs[x.full]:null}))});
H('team:share',async({name,org})=>{const dir=needProject();if(readState(dir))throw new Error('This project is already shared');const s=sync();
  const repo=String(name||P.read(dir).name).toLowerCase().replace(/[^a-z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,90)||'fs-car';
  const full=await s.createRepo({name:repo,org:org||null,description:'FS Design Lab project: '+P.read(dir).name});
  await s.link(dir,full);const r=await s.push(dir,'Share project from FS Design Lab');settings.repoDirs[full]=dir;saveSettings();return {repo:full,...r}});
H('team:invite',u=>sync().invite(needProject(),u));
H('team:members',()=>sync().members(needProject()));
H('team:invites',()=>sync().myInvites());
H('team:accept',id=>sync().accept(id));
H('team:join',async repo=>{const known=settings.repoDirs[repo];if(known&&fs.existsSync(path.join(known,P.FILE))){setCurrent(known);await sync().pull(known);return projectInfo()}
  const r=await dialog.showOpenDialog(win,{title:'Choose where to keep your copy of the shared project',properties:['openDirectory','createDirectory']});if(r.canceled)return null;
  const dir=path.join(r.filePaths[0],P.safeName(repo.split('/')[1]));if(fs.existsSync(dir)&&fs.readdirSync(dir).length)throw new Error(`${dir} already exists and is not empty`);
  fs.mkdirSync(dir,{recursive:true});await sync().link(dir,repo);P.read(dir);settings.repoDirs[repo]=dir;setCurrent(dir);return projectInfo()});
H('team:sync',async msg=>{const dir=needProject();const r=await sync().push(dir,msg||`Update from ${ghUser||'a teammate'}`);return r});
H('team:pull',()=>sync().pull(needProject()));
H('team:history',()=>sync().history(needProject()));
H('team:restore',async sha=>{const dir=needProject();const old=await sync().projectAt(dir,sha);const p=P.read(dir);p.state=old.state;P.write(dir,p);return projectInfo()});
H('update:check',()=>checkUpdates(true));
H('update:install',()=>{if(updater&&updateReady)updater.quitAndInstall()});

app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}});
app.whenReady().then(async()=>{
  if(settings.lastProject&&fs.existsSync(path.join(settings.lastProject,P.FILE)))current={dir:settings.lastProject};
  buildMenu();createWindow();setupUpdater();initGitHub().catch(()=>{});startPolling();
});
app.on('window-all-closed',()=>app.quit());
