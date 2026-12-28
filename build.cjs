const fs=require('node:fs');
const {Script}=require('node:vm');
const read=f=>fs.readFileSync(f,'utf8');
const base='node_modules/three/';
const modules=[];
const declared=new Set();

// Static linker for the local Three.js r180 distribution and Cinderfall.
// Each source gets a lexical scope. The HTML needs no module resolver,
// external resource URLs, eval(), external workers or browser import maps.
function items(list){
 return list.split(',').map(n=>n.trim()).filter(Boolean).map(n=>{
   const m=n.match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
   if(!m)throw new Error('Unsupported import or export '+n);
   return [m[1],m[2]||m[1]]
 });
}
function sourceOf(name){
 if(name==='./three.core.min.js')name='core';
 if(!declared.has(name))throw Error('Missing dependency '+name);
 return '__bundle['+JSON.stringify(name)+']';
}
function link(name,source){
 let properties=[];
 const code=source.replace(/\/\*\*[\s\S]*?\*\//g,"")
 .replace(/\bimport\s*\{([^{}]*)\}\s*from\s*['"]([^'"]+)['"]\s*;/g,(_,fields,path)=>
    'const {'+items(fields).map(([a,b])=>a+':'+b).join(',')+'}='+sourceOf(path)+';')
 .replace(/\bimport\s+\*\s+as\s+(\w+)\s+from\s+['"]([^'"]+)['"]\s*;/g,(_,id,path)=>
    'const '+id+'='+sourceOf(path)+';')
 .replace(/\bimport\s+(\w+)\s+from\s+['"]([^'"]+)['"]\s*;/g,(_,id,path)=>
    'const '+id+'='+sourceOf(path)+'.default;')
 .replace(/\bexport\s*\{([^{}]*)\}(?:\s*from\s*['"]([^'"]+)['"])?\s*;/g,(_,fields,path)=>{
   const owner=path?sourceOf(path)+'.':'';
   for(const [local,id] of items(fields))properties.push(id+':'+owner+local);
   return '';
 })
 .replace(/^export ((?:async )?function|const) (\w+)/gm,(_,type,id)=>{
   properties.push(id+':'+id);return type+' '+id
 });
 if(name==='terrain')properties.push('sectors:sectors');
 if(name==='game'){
   modules.push('// Game entry\n'+code+'\n/* TEST_HOOK */\n');
 }else{
   modules.push('__bundle['+JSON.stringify(name)+']=(()=>{\n'+code+'\nreturn {'+properties.join(',')+'};\n})();\n');
 }
 declared.add(name)
}
link('core',read(base+'build/three.core.min.js'));
link('three',read(base+'build/three.module.min.js'));
link('three/addons/geometries/RoundedBoxGeometry.js',read(base+'examples/jsm/geometries/RoundedBoxGeometry.js'));
const vessel=read('vessel.json');JSON.parse(vessel);
modules.push('__bundle.vessel={default:'+vessel+'};\n');
declared.add('vessel');
link('bestiary',read('bestiary.js'));
for(const f of ['bastion','architecture','collision','terrain','tether','tactics','pointer','settings','blight','storm','smaa','compression','fiends','beasts','weapons','foundry','webgpu-visibility','clarity','temporal-gl','graphics','sound','equipment','effects','breakage','battle','screen','game']){
 link(f,read(f+'.js'))
}
const js='(async function launchCinderfall(){\n"use strict";\nconst __bundle=Object.create(null);\n'+modules.join('\n')+
 '\n})().catch(function(error){console.error(error);const loading=document.getElementById("loading");loading.hidden=false;loading.textContent=String(error.message||error).slice(0,168)});';
new Script(js,{filename:'cinderfall-bundle.js'});
if(/\bimport\s*\(|<\/script/i.test(js))throw Error('Unexpected runtime import or closing script tag');
const html=read('shell.html').replace('/*GAME_BUNDLE*/',()=>js).replace('<!--LICENSE-->',()=>'<!-- Three.js\n'+read(base+'LICENSE')+'-->');
if(!html.includes(js)||/type=["'](?:importmap|module)["']/.test(html))throw Error('Incorrect offline shell');
fs.mkdirSync('outputs',{recursive:true});
fs.writeFileSync('outputs/Cinderfall-Bastion.html',html);
console.log('Built offline HTML, '+Buffer.byteLength(html)+' bytes');


// Publish exactly the same standalone artifact on a static HTTPS origin.
if(process.argv.includes('--pages')){
 fs.mkdirSync('docs',{recursive:true});
 fs.writeFileSync('docs/index.html',html);
 fs.writeFileSync('docs/.nojekyll','');
}
