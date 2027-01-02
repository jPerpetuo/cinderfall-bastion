const fs=require('node:fs');
const {Script}=require('node:vm');
const read=f=>fs.readFileSync(f,'utf8');
const base='node_modules/three/';
const rapier=process.argv.includes('--rapier');
// The levels are drawn by maze.js, which the other modules know under the name atlas. --atlas builds the same
// game on the nine fixed rooms that came before, to compare the two.
const maze=!process.argv.includes('--atlas');
if(!maze&&(process.argv.includes('--pages')||process.argv.includes('--preview')))throw Error('The fixed rooms are for comparison only. Use --atlas alone.');
if(rapier&&process.argv.includes('--pages'))throw Error('Rapier is a preview only. Use --rapier --preview.');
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
const assetStart=modules.length;
const vessel=read('vessel.json');JSON.parse(vessel);
modules.push('__bundle.vessel={default:'+vessel+'};\n');
declared.add('vessel');
link('bestiary',read('bestiary.js'));
link('motion',read('motion.js'));
link('bastion',read('bastion.js'));
link('blight',read('blight.js'));
// The pieces of the rooms: one file each in stock/, so a new piece never rewrites the others.
const raw=f=>fs.readFileSync('stock/'+f).toString('base64');
const stock=JSON.parse(read('stock/index.json'));
for(const [name,g] of Object.entries(stock.geo))g.data=raw('geo/'+name+'.bin');
for(const [name,t] of Object.entries(stock.tex)){t.c=raw('tex/'+name+'.c.webp');t.n=raw('tex/'+name+'.n.webp')}
link('stock','export const stock='+JSON.stringify(stock)+';');
const assetEnd=modules.length;
link('packed',read('packed.js'));
for(const f of ['device','surfaces','hide','atlas','collision','ground','terrain','blood','tether','upheaval','rift','tactics','pointer','touch','settings','lamps','bounce','storm','architecture','foundry','gains','signs','props','heart','passage','organs','loose','dressing','coats','nest','masonry','furnish','rooms','smaa','compression','reaper','seer','fiends','arachnid','beasts','weapons','webgpu-visibility','clarity','temporal-gl','prepass','graphics','sound','equipment','stare','quills','breach','effects','breakage','scrap','impact','run','battle','screen','game']){
 if(f==='breakage'){
   if(rapier){
     // The compat package embeds its WASM. Keep both experimental builds
     // self-contained and leave the normal distribution free of Rapier.
     const physics=read(require.resolve('@dimforge/rapier3d-compat')).replace(/^\/\/# sourceMappingURL=.*$/gm,'');
     modules.push('__bundle.rapier=(()=>{const module={exports:{}},exports=module.exports;\n'+
       physics+'\nreturn module.exports;})();\nawait __bundle.rapier.init();\n');
     declared.add('rapier');
     link('fragment-physics',read('fragment-physics.js'))
   }else link('fragment-physics','export function createFragmentPhysics(){return null}')
 }
 if(f==='atlas'&&maze)link('suites',read('suites.js'));
 link(f,read((f==='atlas'&&maze?'maze':f)+'.js'))
}
const wrap=chunks=>'(async function launchCinderfall(){\n"use strict";\nconst __bundle=Object.create(null);\n'+chunks.join('\n')+
 '\n})().catch(function(error){console.error(error);const loading=document.getElementById("loading");loading.hidden=false;loading.textContent=String(error.message||error).slice(0,168)});';
const js=wrap(modules);
new Script(js,{filename:'cinderfall-bundle.js'});
if(/\bimport\s*\(|<\/script/i.test(js))throw Error('Unexpected runtime import or closing script tag');
let license='<!-- Three.js\n'+read(base+'LICENSE')+'-->';
if(rapier)license+='\n<!-- Rapier 3D by Dimforge (Apache-2.0)\n'+
 read('RAPIER-LICENSE.txt')+'-->';
// The number on the menu tells whoever reports something which game was played.
const shell=read('shell.html').replace('<!--VERSION-->',JSON.parse(read('package.json')).version.replace(/\.0$/,''));
const html=shell.replace('/*GAME_BUNDLE*/',()=>js).replace('<!--LICENSE-->',license);
if(!html.includes(js)||/type=["'](?:importmap|module)["']/.test(html))throw Error('Incorrect offline shell');
fs.mkdirSync('outputs',{recursive:true});
fs.writeFileSync(!maze?'outputs/Cinderfall-Atlas.html':rapier?'outputs/Cinderfall-Rapier.html':'outputs/Cinderfall-Bastion.html',html);
console.log('Built offline HTML, '+Buffer.byteLength(html)+' bytes');


// Standalone downloads still work on file://. Pages caches the runtime and
// the immutable asset packs independently, without a server build.
if(process.argv.includes('--pages')||process.argv.includes('--preview')){
 const out=rapier?'work/rapier':process.argv.includes('--preview')?'work/site':'docs';
 const {createHash}=require('node:crypto'),{gzipSync}=require('node:zlib');
 fs.mkdirSync(out+'/assets',{recursive:true});
 const files=new Map();
 function emit(name,data,ext){
   const digest=createHash('sha256').update(data).digest('hex').slice(0,16);
   const url='assets/'+name+'.'+digest+'.'+ext;
   files.set(url,data);return url
 }
 function pack(value){
   // Align all slices to allow typed views without a base64 round trip.
   const parts=[];let bytes=0;
   const meta=Buffer.from(JSON.stringify(value,(_,v)=>{
     if(typeof v!=='string'||v.length<64||!/^[A-Za-z0-9+/]+={0,2}$/.test(v))return v;
     const raw=Buffer.from(v,'base64');
     if(raw.toString('base64')!==v)return v;
     const offset=bytes,align=(-raw.length)&3;
     parts.push(raw,Buffer.alloc(align));bytes+=raw.length+align;
     return {$slice:[offset,raw.length]}
   }));
   const header=Buffer.alloc(4);header.writeUInt32LE(meta.length);
   return gzipSync(Buffer.concat([header,meta,Buffer.alloc((-meta.length)&3),...parts]),{level:9})
 }
 const manifest={};
 for(const name of ['bestiary','bastion','blight','motion','vessel','stock']){
   const obj=name==='stock'?stock:name==='vessel'?JSON.parse(vessel):JSON.parse(read(name+'.js').split('export const '+name+'=')[1].trim().slice(0,-1));
   manifest[name]=emit(name,pack(obj),'bin')
 }
 const programs=modules.filter((_,i)=>i<assetStart||i>=assetEnd);
 programs.splice(assetStart,0,read('pages-loader.js'));
 const web=wrap(programs);new Script(web,{filename:'cinderfall-web.js'});
 const runtime=emit('game',web,'js');
 const preload=Object.values(manifest).map(url=>'<link rel="preload" as="fetch" crossorigin href="'+url+'">').join('\n');
 const entry='<script type="application/json" id="assets">'+JSON.stringify(manifest)+'</script>\n'+
   '<script defer src="'+runtime+'"></script>';
 const page=shell.replace('<!--LICENSE-->',license).replace('</head>',preload+'\n</head>')
   .replace('<script>/*GAME_BUNDLE*/</script>',entry);
 if(!page.includes(entry)||!page.includes(preload))throw Error('Invalid Pages entry');
 for(const [path,data] of files)fs.writeFileSync(out+'/'+path,data);
 fs.writeFileSync(out+'/index.html',page);
 fs.writeFileSync(out+'/.nojekyll','');
 console.log('Pages HTML',Buffer.byteLength(page),'bytes',Array.from(files.keys()))
}
