// Bridge between the website (renderer) and the desktop features. Only these calls are exposed.
const {contextBridge,ipcRenderer}=require('electron');
const call=(ch,...a)=>ipcRenderer.invoke(ch,...a);
const on=(ch,cb)=>{const f=(_e,d)=>cb(d);ipcRenderer.on(ch,f);return ()=>ipcRenderer.removeListener(ch,f)};
contextBridge.exposeInMainWorld('fsDesktop',{
  info:()=>call('app:info'),
  project:{get:()=>call('project:get'),create:(name)=>call('project:new',name),open:()=>call('project:open'),openPath:(d)=>call('project:openPath',d),
    saveState:(state)=>call('project:saveState',state),close:()=>call('project:close'),importFile:(kind)=>call('project:import',kind),files:()=>call('project:files'),
    readFile:(rel)=>call('project:readFile',rel),readAbs:(p)=>call('project:readAbs',p),reveal:()=>call('project:reveal'),recent:()=>call('project:recent')},
  tools:{status:()=>call('tools:status'),install:(name)=>call('tools:install',name),locate:(name)=>call('tools:locate',name),openWslInstaller:()=>call('tools:wsl')},
  run:{start:(kind,params)=>call('run:start',kind,params),cancel:(id)=>call('run:cancel',id)},
  gh:{status:()=>call('gh:status'),signIn:()=>call('gh:signIn'),signInToken:(t)=>call('gh:signInToken',t),signOut:()=>call('gh:signOut')},
  team:{list:()=>call('team:list'),share:(o)=>call('team:share',o),invite:(u)=>call('team:invite',u),members:()=>call('team:members'),invites:()=>call('team:invites'),
    accept:(id)=>call('team:accept',id),join:(repo)=>call('team:join',repo),sync:(msg)=>call('team:sync',msg),pull:()=>call('team:pull'),history:()=>call('team:history'),restore:(sha)=>call('team:restore',sha)},
  update:{check:()=>call('update:check'),install:()=>call('update:install')},
  openExternal:(url)=>call('app:openExternal',url),
  on:{job:(cb)=>on('job',cb),menu:(cb)=>on('menu',cb),update:(cb)=>on('update',cb),ghCode:(cb)=>on('gh:code',cb),team:(cb)=>on('team',cb),project:(cb)=>on('project',cb)},
});
