// Finds and installs the external solvers. CalculiX comes from conda-forge through micromamba, gmsh from the official
// gmsh wheel (its shared library, run through the bundled gmsh-run launcher), FluidX3D is built by our CI and shipped with the app,
// OpenFOAM runs in Docker (official opencfd image) or in WSL.
const fs=require('fs'),path=require('path'),os=require('os'),https=require('https');
const {run,which}=require('./proc');
const WIN=process.platform==='win32';
const GMSH_WHEEL={
  win32:'https://files.pythonhosted.org/packages/78/e9/63c763c0d75544680800651d5ea8c7c3203ae4b5e054706f19a54021a7fb/gmsh-4.15.2-py2.py3-none-win_amd64.whl',
  linux:'https://files.pythonhosted.org/packages/ab/d4/336becb1488ac4fbab205043987128839c8c62d54e2036b7e887bd009040/gmsh-4.15.2-py2.py3-none-manylinux_2_24_x86_64.whl'};
const MICROMAMBA={win32:'https://github.com/mamba-org/micromamba-releases/releases/latest/download/micromamba-win-64',linux:'https://github.com/mamba-org/micromamba-releases/releases/latest/download/micromamba-linux-64'};
const OPENFOAM_IMAGE='opencfd/openfoam-default:2412';

function download(url,dest,onProgress,redirects=0){return new Promise((resolve,reject)=>{
  https.get(url,{headers:{'User-Agent':'fs-design-lab-desktop'}},res=>{
    if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location&&redirects<8){res.resume();return resolve(download(new URL(res.headers.location,url).toString(),dest,onProgress,redirects+1))}
    if(res.statusCode!==200){res.resume();return reject(new Error(`Download failed (${res.statusCode}) for ${url}`))}
    const total=+res.headers['content-length']||0;let got=0,last=0;const tmp=dest+'.part';const out=fs.createWriteStream(tmp);
    res.on('data',c=>{got+=c.length;if(onProgress&&Date.now()-last>500){last=Date.now();onProgress(total?got/total:null,got)}});
    res.pipe(out);out.on('finish',()=>out.close(()=>{fs.renameSync(tmp,dest);resolve(dest)}));out.on('error',reject);
  }).on('error',reject)})}

class Tools{
  constructor({userData,resources,settings}){this.root=path.join(userData,'tools');this.resources=resources;this.settings=settings||{};fs.mkdirSync(this.root,{recursive:true})}
  condaPrefix(){return path.join(this.root,'conda')}
  condaBins(){const p=this.condaPrefix();return WIN?[path.join(p,'Library','bin'),path.join(p,'Scripts'),p]:[path.join(p,'bin')]}
  exe(n){return WIN?n+'.exe':n}
  find(name){
    const o=this.settings.paths&&this.settings.paths[name];if(o&&fs.existsSync(o))return o;
    if(name==='ccx'){for(const d of this.condaBins())for(const n of ['ccx','ccx_static','ccx_2.24','ccx_2.23']){const f=path.join(d,this.exe(n));if(fs.existsSync(f))return f}return which('ccx')}
    if(name==='gmsh'){const f=path.join(this.root,'gmsh',this.exe('gmsh-run'));if(fs.existsSync(f)&&this.gmshLib())return f;return which('gmsh')}
    if(name==='fluidx3d'){for(const f of [path.join(this.resources,'fluidx3d',this.exe('FluidX3D')),path.join(this.root,'fluidx3d',this.exe('FluidX3D'))])if(fs.existsSync(f))return f;return null}
    return which(name)}
  // the installed launcher is a copy made at install time; refresh it when the app ships a newer one (e.g. --frame-samples)
  refreshLauncher(){const src=path.join(this.resources,'gmsh',this.exe('gmsh-run')),dst=path.join(this.root,'gmsh',this.exe('gmsh-run'));
    try{if(!fs.existsSync(src)||!fs.existsSync(dst))return false;const a=fs.readFileSync(src),b=fs.readFileSync(dst);if(a.equals(b))return false;fs.copyFileSync(src,dst);if(!WIN)fs.chmodSync(dst,0o755);return true}catch(e){return false}}
  gmshLib(){const d=path.join(this.root,'gmsh');try{return fs.readdirSync(d).find(f=>/^(lib)?gmsh.*\.(dll|so[.\d]*)$/.test(f))}catch(e){return null}}
  async status(){
    const s={ccx:this.find('ccx'),gmsh:this.find('gmsh'),fluidx3d:this.find('fluidx3d'),docker:null,dockerImage:false,wsl:null,cores:os.cpus().length,memGB:Math.round(os.totalmem()/2**30)};
    const docker=which('docker');
    if(docker){try{const r=await run(docker,['version','--format','{{.Server.Version}}']);s.docker=r.code===0?r.tail.trim().split('\n').pop():'not running';
      if(r.code===0){const i=await run(docker,['image','inspect',OPENFOAM_IMAGE,'--format','{{.Id}}']);s.dockerImage=i.code===0}}catch(e){s.docker='not running'}}
    if(WIN&&which('wsl')){try{const r=await run('wsl.exe',['-e','bash','-lc','ls -d /usr/lib/openfoam/openfoam*/etc/bashrc 2>/dev/null | tail -n1']);s.wsl=r.code===0&&/bashrc/.test(r.tail)?r.tail.trim().split('\n').pop():'no OpenFOAM'}catch(e){s.wsl=null}}
    return s}
  async micromamba(onLine){const f=path.join(this.root,this.exe('micromamba'));if(fs.existsSync(f))return f;
    const url=MICROMAMBA[process.platform];if(!url)throw new Error('No CalculiX installer for this system; set the ccx path by hand.');
    onLine&&onLine('Downloading micromamba (package installer)…');await download(url,f,p=>p!=null&&onLine&&onLine(`micromamba ${Math.round(p*100)} %`));if(!WIN)fs.chmodSync(f,0o755);return f}
  async installCalculix(onLine,signal){const mm=await this.micromamba(onLine);const prefix=this.condaPrefix();
    const args=fs.existsSync(path.join(prefix,'conda-meta'))?['install','-y','-r',path.join(this.root,'mamba'),'-p',prefix,'-c','conda-forge','calculix']:['create','-y','-r',path.join(this.root,'mamba'),'-p',prefix,'-c','conda-forge','calculix'];
    onLine&&onLine('Installing CalculiX from conda-forge (about 90 MB)…');
    const r=await run(mm,args,{onLine,signal});if(r.code!==0)throw new Error('CalculiX install failed:\n'+r.tail);
    const f=this.find('ccx');if(!f)throw new Error('CalculiX installed but ccx was not found');return f}
  async installGmsh(onLine,signal){const url=GMSH_WHEEL[process.platform];if(!url)throw new Error('No gmsh download for this system; install gmsh and set its path.');
    const d=path.join(this.root,'gmsh');fs.mkdirSync(d,{recursive:true});const whl=path.join(this.root,'gmsh.whl');
    onLine&&onLine('Downloading gmsh 4.15.2 (about 42 MB)…');await download(url,whl,p=>p!=null&&onLine&&onLine(`gmsh ${Math.round(p*100)} %`));
    const x=path.join(this.root,'gmsh-x');fs.rmSync(x,{recursive:true,force:true});fs.mkdirSync(x);
    const r=WIN?await run('tar',['-xf',whl,'-C',x]):await run('python3',['-I','-c','import sys,zipfile;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',whl,x]);
    if(r.code!==0)throw new Error('Could not unpack gmsh:\n'+r.tail);
    const libDir=fs.readdirSync(x).map(n=>path.join(x,n,'data','lib')).find(p=>fs.existsSync(p));if(!libDir)throw new Error('Unexpected gmsh package layout');
    for(const f of fs.readdirSync(libDir))if(/\.(dll|so[.\d]*)$/.test(f)){fs.copyFileSync(path.join(libDir,f),path.join(d,f));if(!WIN&&/\.so\.\d/.test(f)){try{fs.symlinkSync(f,path.join(d,'libgmsh.so'))}catch(e){}}}
    const launcher=path.join(this.resources,'gmsh',this.exe('gmsh-run'));
    if(!fs.existsSync(launcher))throw new Error('The gmsh launcher is missing from this build. Reinstall the app.');
    fs.copyFileSync(launcher,path.join(d,this.exe('gmsh-run')));if(!WIN)fs.chmodSync(path.join(d,'gmsh-run'),0o755);
    fs.rmSync(x,{recursive:true,force:true});fs.rmSync(whl,{force:true});return this.find('gmsh')}
  async pullOpenFoam(onLine,signal){const docker=which('docker');if(!docker)throw new Error('Docker is not installed');
    onLine&&onLine(`Pulling ${OPENFOAM_IMAGE} (about 2 GB, once)…`);const r=await run(docker,['pull',OPENFOAM_IMAGE],{onLine,signal});if(r.code!==0)throw new Error('docker pull failed:\n'+r.tail)}
  // Opens a WSL terminal that installs OpenFOAM from the official OpenCFD apt repository (asks for the Linux password).
  openWslInstaller(){if(!WIN)throw new Error('WSL is Windows only');
    const script=['#!/bin/bash','set -e',"trap 'echo; echo \"Something went wrong above. Copy the text and send it to the FS Design Lab team.\"; read -p \"Press Enter to close\"' ERR",
      'echo "Installing OpenFOAM v2412 from dl.openfoam.com. Type your Linux password when asked."','curl -s https://dl.openfoam.com/add-debian-repo.sh | sudo bash',
      'sudo apt-get update','sudo apt-get install -y openfoam2412-default','echo','echo "Done. Close this window, then open Solvers, Solver setup again in FS Design Lab."','read -p "Press Enter to close"'].join('\n')+'\n';
    // Hand-built command line: Node's own quoting turns the start title into \"...\" and Windows then looks for a program called setup\.
    // The script travels as base64 (only A-Z a-z 0-9 + / =), so cmd and wsl.exe see no quotes or special characters in it.
    const b64=Buffer.from(script).toString('base64');
    const line=`start "OpenFOAM setup" wsl.exe -e bash -lc "echo ${b64}|base64 -d >/tmp/fslab-openfoam.sh && bash /tmp/fslab-openfoam.sh"`;
    require('child_process').spawn('cmd.exe',['/d','/c',line],{windowsVerbatimArguments:true,detached:true,windowsHide:false,stdio:'ignore'}).unref()}
}
module.exports={Tools,download,OPENFOAM_IMAGE};
