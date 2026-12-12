// Prepare a FluidX3D checkout for the FS Design Lab build: copy our setup.cpp and set the extensions we need.
// Usage: node configure.js <path-to-FluidX3D-checkout> [--gpu-default]
const fs=require('fs'),path=require('path');
const root=process.argv[2]; if(!root){console.error('usage: node configure.js <FluidX3D dir>');process.exit(1)}
fs.copyFileSync(path.join(__dirname,'setup.cpp'),path.join(root,'src','setup.cpp'));
const dp=path.join(root,'src','defines.hpp'); let d=fs.readFileSync(dp,'utf8');
const on=['FP16S','FORCE_FIELD','EQUILIBRIUM_BOUNDARIES','MOVING_BOUNDARIES','SUBGRID','GRAPHICS'];
const off=['BENCHMARK','FP16C','INTERACTIVE_GRAPHICS','INTERACTIVE_GRAPHICS_ASCII','VOLUME_FORCE','SURFACE','TEMPERATURE','PARTICLES'];
const set=(name,enable)=>{const re=new RegExp('^(\\s*)(//)?(#define '+name+')(\\s|$)','m');if(!re.test(d))throw new Error('define not found: '+name);d=d.replace(re,(m,a,c,def,e)=>a+(enable?'':'//')+def+e)};
on.forEach(n=>set(n,true));off.forEach(n=>set(n,false));
d=d.replace(/#define GRAPHICS_FRAME_WIDTH \d+/,'#define GRAPHICS_FRAME_WIDTH 1280').replace(/#define GRAPHICS_FRAME_HEIGHT \d+/,'#define GRAPHICS_FRAME_HEIGHT 720').replace(/#define GRAPHICS_BACKGROUND_COLOR 0x[0-9A-Fa-f]+/,'#define GRAPHICS_BACKGROUND_COLOR 0xFFFFFF');
fs.writeFileSync(dp,d);
console.log('FluidX3D configured for FS Design Lab in',root);
