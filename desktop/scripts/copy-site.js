// Copy the website into desktop/site so the installed app works offline and matches this commit.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..','..'),out=path.join(__dirname,'..','site');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
for(const f of ['index.html'])fs.copyFileSync(path.join(root,f),path.join(out,f));
for(const d of ['js','vendor','fonts'])fs.cpSync(path.join(root,d),path.join(out,d),{recursive:true});
console.log('site copied to',out);
