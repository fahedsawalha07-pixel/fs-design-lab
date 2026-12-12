// Shared projects on private GitHub repos. Each save is a commit on main made with the Git Data API (blobs, tree, commit, ref),
// so no git install is needed. Local changes and teammates' changes are merged: project.json key by key, other files by keeping both.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const P=require('./project');
const TOPIC='fs-design-lab-project';
const MAX_FILE=95*1024*1024;

const blobSha=buf=>crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
const stateFile=dir=>path.join(dir,'.fslab','sync.json');
const baseProjFile=dir=>path.join(dir,'.fslab','base-project.json');
function readState(dir){try{return JSON.parse(fs.readFileSync(stateFile(dir),'utf8'))}catch(e){return null}}
function writeState(dir,s){fs.mkdirSync(path.join(dir,'.fslab'),{recursive:true});fs.writeFileSync(stateFile(dir),JSON.stringify(s,null,1))}
function localIndex(dir){const m=new Map();for(const rel of P.list(dir)){const b=fs.readFileSync(path.join(dir,rel));m.set(rel,{sha:blobSha(b),size:b.length})}return m}

// --- three-way merge of plain JSON values; arrays and scalars are atomic. Conflicts keep "ours" and are reported.
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function merge3(base,ours,theirs,at='',conf=[]){
  if(same(ours,theirs))return {value:ours,conflicts:conf};
  if(same(base,ours))return {value:theirs,conflicts:conf};
  if(same(base,theirs))return {value:ours,conflicts:conf};
  if(isObj(ours)&&isObj(theirs)){const b=isObj(base)?base:{};const out={};
    for(const k of new Set([...Object.keys(ours),...Object.keys(theirs),...Object.keys(b)])){
      const r=merge3(b[k],ours[k],theirs[k],at?at+'.'+k:k,conf);if(r.value!==undefined)out[k]=r.value}
    return {value:out,conflicts:conf}}
  conf.push(at||'(root)');return {value:ours,conflicts:conf};
}
function mergeProject(base,ours,theirs){
  const r=merge3({...base,updated:0},{...ours,updated:0},{...theirs,updated:0});
  const v=r.value;v.updated=new Date().toISOString();
  // run history: union by id
  const runs=new Map();for(const x of [...(theirs.runs||[]),...(ours.runs||[])])runs.set(x.id,x);v.runs=[...runs.values()].sort((a,b)=>String(a.started).localeCompare(String(b.started)));
  return {project:v,conflicts:r.conflicts.filter(c=>!c.startsWith('runs'))};
}

class Sync{
  constructor(gh){this.gh=gh}
  repoPath(full){if(!/^[\w.-]+\/[\w.-]+$/.test(full))throw new Error('Repository must look like owner/name');return '/repos/'+full}
  async listProjects(){const all=[];for(let page=1;page<=5;page++){const r=await this.gh.req('GET',`/user/repos?per_page=100&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member`);all.push(...r);if(r.length<100)break}
    return all.filter(r=>(r.topics||[]).includes(TOPIC)).map(r=>({full:r.full_name,name:r.name,owner:r.owner.login,private:r.private,updated:r.pushed_at,description:r.description||'',canPush:!!(r.permissions&&r.permissions.push)}))}
  async createRepo({name,org,description}){
    const body={name,private:true,auto_init:true,description:description||'FS Design Lab shared project'};
    const r=org?await this.gh.req('POST',`/orgs/${encodeURIComponent(org)}/repos`,body):await this.gh.req('POST','/user/repos',body);
    await this.gh.req('PUT',`/repos/${r.full_name}/topics`,{names:[TOPIC]});
    return r.full_name}
  async ensureBranchHead(full,branch){
    for(let i=0;i<10;i++){try{const ref=await this.gh.req('GET',`${this.repoPath(full)}/git/ref/heads/${branch}`);return ref.object.sha}catch(e){if(e.status!==404&&e.status!==409)throw e;await new Promise(r=>setTimeout(r,800))}}
    throw new Error('The new repository is not ready yet. Try syncing again in a minute.')}
  // Link a local folder to a repo and pull its files.
  async link(dir,full,branch='main'){writeState(dir,{repo:full,branch,base:{commit:null,tree:null,files:{}}});return this.pull(dir)}
  async remoteTree(full,commitSha){const c=await this.gh.req('GET',`${this.repoPath(full)}/git/commits/${commitSha}`);
    const t=await this.gh.req('GET',`${this.repoPath(full)}/git/trees/${c.tree.sha}?recursive=1`);
    const files={};for(const e of t.tree)if(e.type==='blob')files[e.path]=e.sha;return {tree:c.tree.sha,files}}
  async blob(full,sha){const b=await this.gh.req('GET',`${this.repoPath(full)}/git/blobs/${sha}`);return Buffer.from(b.content,b.encoding==='base64'?'base64':'utf8')}
  async pull(dir){
    const st=readState(dir);if(!st)throw new Error('This project is not shared');
    const head=await this.ensureBranchHead(st.repo,st.branch);
    if(head===st.base.commit)return {updated:false,conflicts:[],kept:[]};
    const remote=await this.remoteTree(st.repo,head);const local=localIndex(dir);const base=st.base.files||{};
    const conflicts=[],kept=[],changed=[];
    for(const [rel,rsha] of Object.entries(remote.files)){
      if(rel==='README.md'&&!local.has(rel)&&!base[rel]){/* repo boilerplate: fetch anyway so trees match */}
      const l=local.get(rel),bsha=base[rel];
      if(rsha===bsha)continue;               // teammates did not change it
      if(l&&l.sha===rsha)continue;           // already identical
      const buf=await this.blob(st.repo,rsha);const abs=P.resolve(dir,rel);
      if(!l||l.sha===bsha){fs.mkdirSync(path.dirname(abs),{recursive:true});fs.writeFileSync(abs,buf);changed.push(rel);continue}
      if(rel===P.FILE){let baseProj={};try{baseProj=JSON.parse(fs.readFileSync(baseProjFile(dir),'utf8'))}catch(e){}
        const m=mergeProject(baseProj,JSON.parse(fs.readFileSync(abs,'utf8')),JSON.parse(buf.toString('utf8')));
        fs.writeFileSync(abs,JSON.stringify(m.project,null,1));conflicts.push(...m.conflicts);changed.push(rel);continue}
      // both changed a binary/other file: keep ours, save theirs next to it
      const ext=path.extname(rel),alt=rel.slice(0,rel.length-ext.length)+' (teammate)'+ext;fs.writeFileSync(P.resolve(dir,alt),buf);kept.push(alt);
    }
    for(const rel of Object.keys(base))if(!(rel in remote.files)){const l=local.get(rel);if(l&&l.sha===base[rel]){fs.rmSync(P.resolve(dir,rel));changed.push(rel)}}
    if(remote.files[P.FILE]){const b=await this.blob(st.repo,remote.files[P.FILE]);fs.mkdirSync(path.join(dir,'.fslab'),{recursive:true});fs.writeFileSync(baseProjFile(dir),b)}
    st.base={commit:head,tree:remote.tree,files:remote.files};writeState(dir,st);
    return {updated:changed.length>0,changed,conflicts,kept};
  }
  async push(dir,message,author){
    for(let attempt=0;attempt<4;attempt++){
      const pulled=await this.pull(dir);const st=readState(dir);const local=localIndex(dir);const base=st.base.files||{};
      const entries=[];
      for(const [rel,l] of local){if(base[rel]===l.sha)continue;if(l.size>MAX_FILE)throw new Error(`${rel} is over 95 MB, which GitHub does not accept. Keep big files out of the project folder.`);
        const buf=fs.readFileSync(path.join(dir,rel));const b=await this.gh.req('POST',`${this.repoPath(st.repo)}/git/blobs`,{content:buf.toString('base64'),encoding:'base64'});
        entries.push({path:rel,mode:'100644',type:'blob',sha:b.sha})}
      for(const rel of Object.keys(base))if(!local.has(rel)&&rel!=='README.md')entries.push({path:rel,mode:'100644',type:'blob',sha:null});
      if(!entries.length)return {pushed:false,pulled};
      const tree=await this.gh.req('POST',`${this.repoPath(st.repo)}/git/trees`,{base_tree:st.base.tree,tree:entries});
      const commit=await this.gh.req('POST',`${this.repoPath(st.repo)}/git/commits`,{message:message||'Update design',tree:tree.sha,parents:st.base.commit?[st.base.commit]:[],...(author?{author}:{})});
      try{await this.gh.req('PATCH',`${this.repoPath(st.repo)}/git/refs/heads/${st.branch}`,{sha:commit.sha,force:false})}
      catch(e){if(e.status===422||e.status===409)continue;throw e}
      const files={...base};for(const e of entries){if(e.sha)files[e.path]=e.sha;else delete files[e.path]}
      st.base={commit:commit.sha,tree:tree.sha,files};writeState(dir,st);
      fs.mkdirSync(path.join(dir,'.fslab'),{recursive:true});fs.copyFileSync(path.join(dir,P.FILE),baseProjFile(dir));
      return {pushed:true,commit:commit.sha,pulled};
    }
    throw new Error('Teammates kept saving at the same moment. Try again.');
  }
  async remoteHead(dir){const st=readState(dir);if(!st)return null;const ref=await this.gh.req('GET',`${this.repoPath(st.repo)}/git/ref/heads/${st.branch}`);return {head:ref.object.sha,base:st.base.commit}}
  async history(dir,n=40){const st=readState(dir);const r=await this.gh.req('GET',`${this.repoPath(st.repo)}/commits?sha=${st.branch}&per_page=${n}`);
    return r.map(c=>({sha:c.sha,message:c.commit.message,date:c.commit.author&&c.commit.author.date,name:(c.author&&c.author.login)||(c.commit.author&&c.commit.author.name)||'unknown'}))}
  async projectAt(dir,sha){const st=readState(dir);const c=await this.remoteTree(st.repo,sha);if(!c.files[P.FILE])throw new Error('That version has no project.json');return JSON.parse((await this.blob(st.repo,c.files[P.FILE])).toString('utf8'))}
  async invite(dir,username){const st=readState(dir);if(!/^[A-Za-z0-9-]{1,39}$/.test(username))throw new Error('Not a GitHub username');
    const r=await this.gh.req('PUT',`${this.repoPath(st.repo)}/collaborators/${username}`,{permission:'push'},{raw:true});return r.status===201?'invited':'already a member'}
  async members(dir){const st=readState(dir);const [c,i]=await Promise.all([this.gh.req('GET',`${this.repoPath(st.repo)}/collaborators?per_page=100`),this.gh.req('GET',`${this.repoPath(st.repo)}/invitations?per_page=100`).catch(()=>[])]);
    return {members:c.map(u=>({login:u.login,avatar:u.avatar_url,admin:!!(u.permissions&&u.permissions.admin)})),pending:i.map(x=>({id:x.id,login:x.invitee&&x.invitee.login}))}}
  async myInvites(){const r=await this.gh.req('GET','/user/repository_invitations?per_page=100');return r.map(x=>({id:x.id,repo:x.repository.full_name,from:x.inviter&&x.inviter.login,topics:x.repository.topics||[]}))}
  async accept(id){await this.gh.req('PATCH',`/user/repository_invitations/${+id}`)}
}
module.exports={Sync,merge3,mergeProject,blobSha,readState,writeState,localIndex,TOPIC};
