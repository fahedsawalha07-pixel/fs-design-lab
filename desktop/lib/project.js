// A project is a folder: project.json (all the site's saved state plus run history), models/ (CAD and STL files), results/ (run summaries).
// .fslab/ holds local-only data (sync state) and is never shared.
const fs=require('fs'),path=require('path');
const FILE='project.json',FORMAT=1;
const IGNORE=new Set(['.fslab','.git','node_modules','.DS_Store','Thumbs.db','desktop.ini']);
function blank(name){const t=new Date().toISOString();return {format:FORMAT,name:name||'Untitled car',created:t,updated:t,state:{},runs:[]}}
function create(dir,name){fs.mkdirSync(dir,{recursive:true});
  if(fs.existsSync(path.join(dir,FILE)))throw new Error('That folder already has a project. Open it instead.');
  for(const d of ['models','results'])fs.mkdirSync(path.join(dir,d),{recursive:true});
  const p=blank(name);write(dir,p);return p}
function read(dir){const f=path.join(dir,FILE);if(!fs.existsSync(f))throw new Error('No project.json in that folder');
  const p=JSON.parse(fs.readFileSync(f,'utf8'));if(!p||typeof p!=='object'||!p.state)throw new Error('project.json is not an FS Design Lab project');p.runs=p.runs||[];return p}
function write(dir,p){p.updated=new Date().toISOString();const f=path.join(dir,FILE),tmp=f+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(p,null,1));fs.renameSync(tmp,f);return p}
function safeName(n){return String(n).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/^\.+/,'').slice(0,120)||'file'}
function importFile(dir,src,sub='models'){const d=path.join(dir,sub);fs.mkdirSync(d,{recursive:true});
  const ext=path.extname(src),base=safeName(path.basename(src,ext));let name=base+ext,i=2;
  while(fs.existsSync(path.join(d,name))){name=`${base} (${i++})${ext}`}
  fs.copyFileSync(src,path.join(d,name));return path.posix.join(sub,name)}
function resolve(dir,rel){const p=path.resolve(dir,rel);if(!p.startsWith(path.resolve(dir)+path.sep))throw new Error('Path outside the project');return p}
function list(dir,rel=''){const out=[];const abs=path.join(dir,rel);
  for(const e of fs.readdirSync(abs,{withFileTypes:true})){if(IGNORE.has(e.name)||e.name.endsWith('.tmp'))continue;const r=rel?rel+'/'+e.name:e.name;
    if(e.isDirectory())out.push(...list(dir,r));else if(e.isFile())out.push(r)}
  return out}
module.exports={FILE,create,read,write,importFile,resolve,list,blank,safeName,IGNORE};
