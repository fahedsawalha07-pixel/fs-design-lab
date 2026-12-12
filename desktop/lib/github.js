// Small GitHub REST client (no dependencies). Device-flow sign-in needs an OAuth App client id with device flow enabled.
class GitHubError extends Error{constructor(status,msg,body){super(msg);this.status=status;this.body=body}}
class GitHub{
  constructor({token,api='https://api.github.com',fetchImpl}={}){this.token=token;this.api=api.replace(/\/$/,'');this.fetch=fetchImpl||globalThis.fetch}
  async req(method,p,body,{raw=false,okStatuses=[]}={}){
    const r=await this.fetch(this.api+p,{method,headers:{'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'fs-design-lab-desktop',...(this.token?{Authorization:'Bearer '+this.token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
    if(r.status===204)return null;
    const txt=await r.text();let j=null;try{j=txt?JSON.parse(txt):null}catch(e){j=txt}
    if(!r.ok&&!okStatuses.includes(r.status)){const m=(j&&j.message)||r.statusText;throw new GitHubError(r.status,`GitHub ${r.status}: ${m}`,j)}
    return raw?{status:r.status,body:j}:j;
  }
  user(){return this.req('GET','/user')}
}
// https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow
async function deviceFlow(clientId,{onCode,signal,fetchImpl,base='https://github.com'}={}){
  const f=fetchImpl||globalThis.fetch;const form=o=>new URLSearchParams(o).toString();
  const h={'Accept':'application/json','Content-Type':'application/x-www-form-urlencoded','User-Agent':'fs-design-lab-desktop'};
  const r=await f(base+'/login/device/code',{method:'POST',headers:h,body:form({client_id:clientId,scope:'repo read:org'})});
  const d=await r.json();if(!d.device_code)throw new Error(d.error_description||'GitHub did not start sign-in');
  onCode&&onCode({code:d.user_code,url:d.verification_uri,expiresIn:d.expires_in});
  let wait=(d.interval||5)*1000;const end=Date.now()+d.expires_in*1000;
  while(Date.now()<end){await new Promise(res=>setTimeout(res,wait));if(signal&&signal.aborted)throw new Error('Sign-in cancelled');
    const t=await(await f(base+'/login/oauth/access_token',{method:'POST',headers:h,body:form({client_id:clientId,device_code:d.device_code,grant_type:'urn:ietf:params:oauth:grant-type:device_code'})})).json();
    if(t.access_token)return t.access_token;
    if(t.error==='slow_down')wait+=5000;else if(t.error!=='authorization_pending')throw new Error(t.error_description||t.error)}
  throw new Error('Sign-in code expired. Try again.');
}
module.exports={GitHub,GitHubError,deviceFlow};
