// Run external solvers as child processes, stream their output line by line and allow cancelling.
const {spawn}=require('child_process');
const fs=require('fs'),path=require('path');

function run(cmd,args,{cwd,env,onLine,signal,shell=false,low=true}={}){
  return new Promise((resolve,reject)=>{
    let p;
    try{p=spawn(cmd,args,{cwd,env:{...process.env,...(env||{})},shell,windowsHide:true})}catch(e){return reject(e)}
    // solvers run below normal priority so the app and the rest of the laptop stay usable while they work
    if(low&&p.pid){try{require('os').setPriority(p.pid,require('os').constants.priority.PRIORITY_BELOW_NORMAL)}catch(e){}}
    const tail=[];let buf={out:'',err:''};
    const feed=(k,chunk)=>{buf[k]+=chunk.toString();const parts=buf[k].split(/\r?\n|\r/);buf[k]=parts.pop();
      for(const l of parts){if(!l.trim())continue;tail.push(l);if(tail.length>200)tail.shift();onLine&&onLine(l,k)}};
    p.stdout.on('data',c=>feed('out',c));p.stderr.on('data',c=>feed('err',c));
    const kill=()=>{try{if(process.platform==='win32')spawn('taskkill',['/pid',String(p.pid),'/t','/f'],{windowsHide:true});else p.kill('SIGTERM')}catch(e){}};
    if(signal){if(signal.aborted)kill();signal.addEventListener('abort',kill,{once:true})}
    p.on('error',reject);
    p.on('close',code=>{for(const k of ['out','err'])if(buf[k].trim()){tail.push(buf[k]);onLine&&onLine(buf[k],k)}
      if(signal&&signal.aborted)return reject(Object.assign(new Error('Cancelled'),{cancelled:true}));
      resolve({code,tail:tail.join('\n')})});
  });
}

// Find an executable on PATH.
function which(name){
  const exts=process.platform==='win32'?(process.env.PATHEXT||'.EXE;.CMD;.BAT').split(';'):[''];
  for(const dir of (process.env.PATH||'').split(path.delimiter)){if(!dir)continue;
    for(const e of exts){const f=path.join(dir,name+(name.toLowerCase().endsWith(e.toLowerCase())?'':e));try{if(fs.statSync(f).isFile())return f}catch(_){}}}
  return null;
}
const solverThreads=()=>String(Math.max(1,Math.min(8,require('os').cpus().length-2)));
module.exports={run,which,solverThreads};
