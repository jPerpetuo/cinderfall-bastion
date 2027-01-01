// The linked game in Node: every production module, one drawn map, the fight and the run. No renderer,
// no audio device, no browser. What only makes a picture is replaced by something that stays quiet.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {runInThisContext}=require('node:vm');
const {makeRobot}=require('./robot.cjs');
let seed=6123;
const reseed=n=>{seed=n};
Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const mock=new Proxy({getImageData(x,y,w,h){return {data:new Uint8ClampedArray(4*w*h)}},
  createImageData(w,h){return this.getImageData(0,0,w,h)},createPattern(){return mock},
  createLinearGradient(){return mock},createRadialGradient(){return mock}
},{get:(obj,key)=>obj[key]??(()=>{})});
async function link(name='Bastion'){
  globalThis.document={createElement:()=>({getContext:()=>mock})};
  globalThis.innerHeight=1080;
  const html=fs.readFileSync('outputs/Cinderfall-'+name+'.html','utf8');
  const start=html.indexOf('(async function launchCinderfall()');assert(start>0);
  const code=html.slice(start,html.indexOf('// Game entry',start))+'return __bundle;})()';
  // Core creates random UUIDs. Effects and loose debris only change what is seen. All of them keep a
  // stream of their own, so neither batching nor a new particle can alter combat rolls.
  return runInThisContext(['core','effects','breakage'].reduce((text,name)=>{
    const head='__bundle["'+name+'"]=(()=>{';assert(text.includes(head),name);
    return text.replace(head,()=>head+`
   const Math=Object.create(globalThis.Math);let ownSeed=1;
   Math.random=()=>((ownSeed=Math.imul(1664525,ownSeed)+1013904223>>>0)/4294967296);
 `)
  },code))
}
function world(M,level=1){
  const T=M.three,V=T.Vector3,scene=new T.Scene(),view=new T.Scene(),cam=new T.PerspectiveCamera(78,16/9,.03,200);
  const plan=M.atlas.draw(level);M.collision.load(plan);M.ground.survey();M.tactics.chart(plan);
  const m={shadow:new T.MeshBasicMaterial(),steel:new T.MeshStandardMaterial(),rust:new T.MeshStandardMaterial(),blood:new T.MeshBasicMaterial(),soot:new T.MeshBasicMaterial(),field:new T.Texture()};
  const fx=M.effects.makeEffects(scene,m,cam),played=new Set(),voices=new Set(),result=[];
  const snd={play:id=>played.add(id),creature:k=>voices.add(k),listener(){},condition(){}};
  const gun={fire(){},reset(){},update(){},rip:M.heart.makeRip(view,m),pass:M.passage.makePassage(view,m,new T.PerspectiveCamera(62,16/9,.01,10))};gun.rip.seen=()=>new V(0,.1,-.84);
  const lights={muzzle:new T.PointLight(),flash:new T.PointLight(),rift:new T.PointLight()},yard=new T.Group();scene.add(yard);
  const loose={bodies:[],last:new V(),listen(){},gate(){},reset(){},tick(){},shove:()=>0,probe:()=>null,strike(){},blast(){},onfall(){},flying(hit){for(const o of air)hit(o,o.v.length())}},air=[];
  const glimpse={side:()=>true,open:()=>({place:null,yaw:0,at:new V(),rain:0,lo:new V(-9,-2,-9),hi:new V(9,6,9)})};
  const g=M.battle.battle(scene,cam,gun,lights,fx,m,snd,x=>result.push(x),{lead(){},yard,loose,glimpse,exit:{open(){if(plan.way){plan.way.shut=false;M.collision.bar()}},set(){}},
    deal:()=>plan.deal(Math.random),enter(n){plan.turn(n);M.collision.bar();M.tactics.chart(plan);return plan}});
  g.vessels.place(plan.tanks);
  // One creature in the open yard, already out of its wound, with nobody else around and no run going on.
  g.yard=(rooms=[0])=>{g.reset(1);plan.stages=[rooms,[6],[5],[0]];g.run.enter(0);g.run.stop();g.s.p.set(0,0,15);g.s.yaw=g.s.pitch=0};
  g.arena=(code,at={x:0,y:0,z:4.5})=>{
    g.yard();const e=g.spawn(code,at);for(let i=0;i<900&&e.arrival;i++){g.s.hp=g.s.full;g.s.inv=1;g.advance(1/120)}
    assert(!e.arrival&&g.enemies.length===1,code+' arrived');return e
  };
  return {air,M,T,V,scene,view,cam,plan,m,fx,snd,played,voices,result,g,s:g.s,reseed,robot:makeRobot({game:g,plan,B:M,V})}
}
module.exports={link,world,mock,reseed};
