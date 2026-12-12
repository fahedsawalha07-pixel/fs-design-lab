// In-memory stand-in for the parts of the GitHub REST API the sync code uses. Each user gets their own fetch with their token.
const crypto=require('crypto');
const h=s=>crypto.createHash('sha1').update(s).digest('hex');
function createMock(){
  const repos={};const invites=[];let nextInvite=1;
  const json=(status,body)=>({ok:status<400,status,statusText:String(status),text:async()=>body==null?'':JSON.stringify(body),json:async()=>body});
  function newRepo(owner,name){const full=`${owner}/${name}`;const r={full,owner,name,topics:[],collaborators:new Set([owner]),blobs:{},trees:{},commits:{},refs:{}};
    const readme=Buffer.from('# '+name+'\n');const bs=h('blob '+readme.length+'\0'+readme);r.blobs[bs]=readme;
    const files={'README.md':bs};const ts=h(JSON.stringify(files));r.trees[ts]=files;const cs=h('c'+ts+Date.now()+Math.random());r.commits[cs]={tree:ts,parents:[],message:'Initial commit',author:owner,date:new Date().toISOString()};r.refs.main=cs;repos[full]=r;return r}
  function fetchFor(login){
    return async(url,opt={})=>{const u=new URL(url);const p=u.pathname;const m=(opt.method||'GET').toUpperCase();const body=opt.body?JSON.parse(opt.body):null;let g;
      const repo=(o,n)=>{const r=repos[`${o}/${n}`];if(!r||!r.collaborators.has(login))return null;return r};
      if(m==='GET'&&p==='/user')return json(200,{login});
      if(m==='POST'&&p==='/user/repos'){if(repos[`${login}/${body.name}`])return json(422,{message:'name already exists'});const r=newRepo(login,body.name);return json(201,{full_name:r.full,name:r.name,owner:{login}})}
      if(m==='GET'&&p==='/user/repos'){return json(200,Object.values(repos).filter(r=>r.collaborators.has(login)).map(r=>({full_name:r.full,name:r.name,owner:{login:r.owner},private:true,topics:r.topics,pushed_at:'',permissions:{push:true}})))}
      if(m==='GET'&&p==='/user/repository_invitations')return json(200,invites.filter(i=>i.to===login).map(i=>({id:i.id,repository:{full_name:i.repo,topics:repos[i.repo].topics},inviter:{login:i.from}})));
      if(m==='PATCH'&&(g=/^\/user\/repository_invitations\/(\d+)$/.exec(p))){const i=invites.findIndex(x=>x.id===+g[1]&&x.to===login);if(i<0)return json(404,{message:'Not Found'});repos[invites[i].repo].collaborators.add(login);invites.splice(i,1);return json(204,null)}
      if(!(g=/^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/.exec(p)))return json(404,{message:'Not Found'});
      const r=repo(g[1],g[2]);if(!r)return json(404,{message:'Not Found'});const rest=g[3]||'';let q;
      if(m==='PUT'&&rest==='/topics'){r.topics=body.names;return json(200,{names:r.topics})}
      if(m==='GET'&&(q=/^\/git\/ref\/heads\/(.+)$/.exec(rest))){const s=r.refs[q[1]];return s?json(200,{object:{sha:s}}):json(404,{message:'Not Found'})}
      if(m==='PATCH'&&(q=/^\/git\/refs\/heads\/(.+)$/.exec(rest))){const cur=r.refs[q[1]];const c=r.commits[body.sha];if(!c)return json(422,{message:'bad sha'});
        if(!body.force&&cur&&!c.parents.includes(cur))return json(422,{message:'Update is not a fast forward'});r.refs[q[1]]=body.sha;return json(200,{object:{sha:body.sha}})}
      if(m==='GET'&&(q=/^\/git\/commits\/(\w+)$/.exec(rest))){const c=r.commits[q[1]];return c?json(200,{sha:q[1],tree:{sha:c.tree},parents:c.parents.map(s=>({sha:s}))}):json(404,{message:'Not Found'})}
      if(m==='GET'&&(q=/^\/git\/trees\/(\w+)$/.exec(rest))){const t=r.trees[q[1]];return t?json(200,{sha:q[1],tree:Object.entries(t).map(([path,sha])=>({path,sha,type:'blob',mode:'100644'}))}):json(404,{message:'Not Found'})}
      if(m==='GET'&&(q=/^\/git\/blobs\/(\w+)$/.exec(rest))){const b=r.blobs[q[1]];return b?json(200,{content:b.toString('base64'),encoding:'base64'}):json(404,{message:'Not Found'})}
      if(m==='POST'&&rest==='/git/blobs'){const b=Buffer.from(body.content,'base64');const s=h('blob '+b.length+'\0'+b);r.blobs[s]=b;return json(201,{sha:s})}
      if(m==='POST'&&rest==='/git/trees'){const files={...(body.base_tree?r.trees[body.base_tree]:{})};for(const e of body.tree){if(e.sha===null)delete files[e.path];else files[e.path]=e.sha}const s=h(JSON.stringify(Object.keys(files).sort().map(k=>[k,files[k]])));r.trees[s]=files;return json(201,{sha:s})}
      if(m==='POST'&&rest==='/git/commits'){const s=h('c'+body.tree+body.parents.join()+Math.random());r.commits[s]={tree:body.tree,parents:body.parents,message:body.message,author:login,date:new Date().toISOString()};return json(201,{sha:s})}
      if(m==='GET'&&rest==='/commits'){const out=[];let s=r.refs[u.searchParams.get('sha')||'main'];while(s&&out.length<(+u.searchParams.get('per_page')||30)){const c=r.commits[s];out.push({sha:s,commit:{message:c.message,author:{name:c.author,date:c.date}},author:{login:c.author}});s=c.parents[0]}return json(200,out)}
      if(m==='PUT'&&(q=/^\/collaborators\/([\w-]+)$/.exec(rest))){if(r.collaborators.has(q[1]))return json(204,null);invites.push({id:nextInvite++,repo:r.full,to:q[1],from:login});return json(201,{})}
      if(m==='GET'&&rest.startsWith('/collaborators'))return json(200,[...r.collaborators].map(l=>({login:l,permissions:{admin:l===r.owner}})));
      if(m==='GET'&&rest.startsWith('/invitations'))return json(200,invites.filter(i=>i.repo===r.full).map(i=>({id:i.id,invitee:{login:i.to}})));
      return json(404,{message:'Not Found: '+m+' '+p});
    }}
  return {repos,fetchFor};
}
module.exports={createMock};
