import {architecture} from 'architecture';
import {device,pacer,strength} from 'device';
import {pointer} from 'pointer';
import {touchControls,aimHelp} from 'touch';
import {settings} from 'settings';
import {storm} from 'storm';
import {clarity} from 'clarity';
import * as T from 'three';
import {makeWeapons} from 'weapons';
import {makeFoundry} from 'foundry';
import {draw,cell,rng,roomAt,outward,SEED,HUMS,WALL,YARD} from 'atlas';
import {load,bar,solid,fell} from 'collision';
import {bake} from 'bounce';
import {makeRip} from 'heart';
import {makePassage,SILL} from 'passage';
import {HUE} from 'gains';
import {survey} from 'ground';
import {chart} from 'tactics';
import {makeRooms} from 'rooms';
import {pictures} from 'props';
import {terrain,boxes} from 'terrain';
import {worldLights,composite,finishes} from 'graphics';
import {makeEffects} from 'effects';
import {gore,soakAll} from 'blood';
import {makeSound} from 'sound';
import {battle,createDemon} from 'battle';
import {shakeScale} from 'impact';
import {interfaceLayer,timer} from 'screen';
const $=id=>document.getElementById(id),canvas=$('frame'),V=T.Vector3;
const menu=$('menu'),modal=$('modal'),sub=$('sub'),label=$('start').firstElementChild;
let r=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',alpha:false});
// Asking the driver about every shader it built costs the loading a round trip each. The tests still ask.
r.debug.checkShaderErrors=location.search.includes('check');
const muscle=strength(r.getContext());device.modest=!device.handheld&&muscle<2;
const sc=new T.Scene(),view=new T.Scene(),cam=new T.PerspectiveCamera(69,1,.05,160),gunCam=new T.PerspectiveCamera(62,1,.01,10);
const progress=async phase=>{
  $('phase').textContent=phase;
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
};
// The sample has one map. The order of its rooms is drawn for every run.
const plan=draw(SEED()),level={plan};
load(plan);survey();chart(plan);
const snd=makeSound(boxes,false,{lean:device.handheld,wall:(x,z)=>plan.h[cell(x,z)]===WALL,place:(x,z)=>plan.rooms.get(roomAt(x,z)),hums:HUMS,outward,sky:(x,z)=>plan.sky[cell(x,z)]}),preparingAA=device.handheld?null:clarity(canvas);
// Read before anything else: later the browser answers only when the driver lets it.
const kept=(()=>{try{return localStorage.getItem('cinderfall-settings')}catch{return null}})();
await progress('FORGING STEEL');
const m=finishes(r);sc.userData.field=m.field;
await progress("BUILDING THE FOUNDRY");
const lights=worldLights(r,sc,view,m),startOfFoundry=sc.children.length,foundry=makeFoundry(sc,m);
const terrainPass=terrain(sc,m),facilities=architecture(sc,m,cam),weather=storm(sc,m,cam);
// Everything built so far belongs to the yard, and leaves the picture with it.
const yard=new T.Group();yard.name='Yard';yard.add(...sc.children.slice(startOfFoundry));sc.add(yard);
const fx=makeEffects(sc,m,cam);
// The number of lights is settled and that is all a shader needs to know about the map. The driver builds them
// on its own threads from here on, while this one goes on with the rooms, the weapons and the enemies.
const hardware=await preparingAA,post=composite(r,sc,cam,view,gunCam,hardware),photos=await pictures();
const ahead=root=>{soakAll(root);post.prepare(root)};ahead(sc);
await progress('OPENING THE ROOMS');
const scenery=makeRooms(sc,m,photos,plan,ahead);scenery.yard.push(yard);
lights.load(plan.lamps);sc.userData.lamps.gate.open=k=>scenery.shown.has(k);
// The single pieces that no doorway shows are taken out while the picture is drawn, and put back for the shadows.
const yardSeen=b=>scenery.sees(YARD,b.center,b.radius);
{
 const all=[],gone=[],ball=new T.Sphere();let on=false;
 const gather=(k,root)=>root.traverse(o=>{if(o.isMesh&&o.frustumCulled&&!o.children.length&&!o.isSkinnedMesh){const b=o.isInstancedMesh?o:o.geometry;if(!b.boundingSphere)b.computeBoundingSphere();all.push([k,o,root])}});
 const put=()=>{for(const o of gone)o.visible=true;gone.length=0};
 const take=()=>{for(const [k,o,root] of all)if(root.visible&&o.visible){ball.copy(o.isInstancedMesh?o.boundingSphere:o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);if(!scenery.sees(k,ball.center,ball.radius)){o.visible=false;gone.push(o)}}};
 sc.userData.veil=want=>{if(!all.length){gather(YARD,yard);for(const [k,g] of scenery.groups)gather(k,g)}on=want;if(want)take();else put()};
 const shade=r.shadowMap.render;r.shadowMap.render=function(lit,root,cam_){if(!on||!gone.length||!lit.some(l=>l.shadow.needsUpdate||l.shadow.autoUpdate))return shade.call(this,lit,root,cam_);const kept=gone.slice();put();shade.call(this,lit,root,cam_);for(const o of kept){o.visible=false;gone.push(o)}}
}
// The light between the rooms is worked out with every door open.
{const shut=plan.doors.map(d=>d.shut);for(const d of plan.doors)d.shut=false;bar();sc.userData.bounce=bake(plan,lights.lamps,solid);plan.doors.forEach((d,i)=>{d.shut=shut[i]});bar()}
function map(t,dt=0){
 cam.updateMatrixWorld();scenery.update(lights.lamps,cam,dt);
 if(yard.visible){terrainPass(t);facilities(t,null,0,yardSeen);foundry(t)}
}
soakAll(sc);sc.add(gore.walls);for(const a of sc.userData.stains)gore.past(...a);gore.fit(plan);
post.prepare(sc);
await progress("ASSEMBLING THE ARMORY");
const gun=makeWeapons(view,gunCam);
{
 const spot=new V();gun.rip=makeRip(view,m);gun.pass=makePassage(view,m,gunCam);
 // The gloves that reach into the wound: what is behind its edge is cut away.
 r.localClippingEnabled=true;gun.edges.forEach((list,i)=>{for(const o of list)o.clippingPlanes=gun.pass.cuts[1-i]});
 // Where a point of the world is seen, in front of the camera of the gun.
 gun.rip.seen=p=>{spot.copy(p).applyMatrix4(cam.matrixWorldInverse);const a=cam.projectionMatrix.elements,b=gunCam.projectionMatrix.elements,z=Math.max(.3,-spot.z);return spot.set(spot.x/z*a[0]/b[0]*.84,spot.y/z*a[5]/b[5]*.84,-.84)}
}
// A look into the place on the other side of a way out: all six sides of it, from where one will step
// in. One side per picture, while the wound is still opening, so nobody has to wait for it.
const glimpse=(()=>{
 const WET=['Wind-driven rain','Capillary ripples','Spray'],target=new T.WebGLCubeRenderTarget(768,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),cube=new T.CubeCamera(.1,120,target);let job=null;
 cube.coordinateSystem=r.coordinateSystem;cube.updateCoordinateSystem();
 function side(){
   if(!job)return true;
   const {k,n,at}=job,old=r.getRenderTarget(),env=sc.environmentIntensity,hidden=[];
   // Rain would stand still in a picture. It is left out here and falls again in whoever shows it.
   // It belongs to the yard, so the yard is searched as well as the scene.
   for(const o of [...sc.children,...yard.children])if(o.visible&&(/^(Rift|Breach)/.test(o.name)||WET.includes(o.name))){o.visible=false;hidden.push(o)}
   scenery.only(k,n);lights.settle(at);lights.update(s.t,at);lights.adjust(opts,0,at);
   target.texture.generateMipmaps=job.i===5;r.setRenderTarget(target,job.i);r.clear();r.render(sc,cube.children[job.i]);r.setRenderTarget(old);
   for(const o of hidden)o.visible=true;scenery.only(null);lights.settle(s.p);lights.adjust(opts,0,cam.position);sc.environmentIntensity=env;map(s.t);post.invalidate();
   if(++job.i===6)job=null;return !job
 }
 return {side,open(n){
   const k=plan.stages[n][0],o=plan.rooms.get(k),{x,y,z,yaw}=plan.arrive(k),at=new V(x+SILL*Math.sin(yaw),y+1.64,z+SILL*Math.cos(yaw));
   cube.position.copy(at);cube.updateMatrixWorld(true);job={k,n,at,i:0};
   return {place:target.texture,yaw,at,rain:k===YARD?(opts.rain??100)/100:0,lo:new V(o.x-o.hx-at.x,o.y-at.y,o.z-o.hz-at.z),hi:new V(o.x+o.hx-at.x,o.y+(o.head?o.head-o.y:19)-at.y,o.z+o.hz-at.z)}
 }}
})();
view.traverse(o=>{if(o.isMesh&&o.material?.isMeshStandardMaterial&&!o.material.transparent){o.castShadow=true;o.receiveShadow=true}});
const ui=interfaceLayer($('hud'),cam);
let state='title',time=0,prev=performance.now(),hard=1,locked=false,muted=false,released=0,fps=0,windowStart=prev,frames=0;
const game=battle(sc,cam,gun,lights,fx,m,snd,finish,{lead:scenery.lead,yard,loose:scenery.loose,deal:()=>{plan.deal(Math.random)},glimpse,
 exit:{open(){plan.way.shut=false;bar()},set:k=>scenery.exit.set(k)},
 enter(n){plan.turn(n);scenery.exit.set(0);bar();chart(plan);gore.fit(plan);post.invalidate();return plan}}),s=game.s,opts={};
game.vessels.place(plan.tanks);
// What a blast took away stands in nobody's way any more.
scenery.loose.onfall((f,p)=>{fell(f.s,!!p);if(p){plan.fell(f.s);chart(plan)}});
{
 // Under which lamp does anything move that throws a shadow? The machines of the yard never rest.
 const gate=sc.userData.lamps.gate,{enemies,run,scrap}=game,bodies=scenery.loose.bodies;gate.mark=()=>scenery.mark;
 gate.stir=({k,p,cone})=>{
   if(k===YARD||game.vessels.moving)return true;
   const near=(q,more)=>Math.hypot(q.x-p.x,q.z-p.z)<Math.tan(cone)*Math.max(0,p.y-q.y+1)+more;
   return enemies.some(e=>near(e.pos,3.5))||bodies.some(o=>!o.asleep&&near(o.p,1))||scrap.list.some(o=>o.rest<=1&&near(o.mesh.position,1))||run.stirs(p.x,p.z,Math.tan(cone)*p.y+4)
 }
}
function save(){try{localStorage.setItem('cinderfall-settings',JSON.stringify({...opts,hard,muted,handheld:device.handheld}))}catch{}}
let prefs={};try{prefs=JSON.parse(kept)||{}}catch{}
// Choices saved before the phone had its own defaults were made for another machine.
if(device.handheld&&!prefs.handheld)prefs={hard:prefs.hard,muted:prefs.muted,volume:prefs.volume};
// The shake was rated on a weaker scale before. Whoever had turned it off keeps it off.
if(prefs.shake===0)prefs.jolt??=0;
hard=prefs.hard??1;muted=prefs.muted??false;
// Start large displays at a playable scale, but make 100% mean native
// pixels. The size readout includes the allocation cap for ultrawide panels.
const resolutionLimit=3840*2160;
// The render scale is a ceiling. With adaptive resolution on, the pacer picks how much of it to use.
const pace=pacer(()=>fit(),{target:()=>Math.min(60,opts.cap||60),...device.handheld?{}:{start:1,floor:.6}});
function volume(){
 muted=opts.silence;snd.mix(opts.sfx*.01,opts.ambience*.01);
 $('muter').classList.toggle('off',muted||!opts.volume);
 $('muter').title=muted?'Enable audio':'Mute audio';
 $('waves').setAttribute('d',muted||!opts.volume?'M16 9L22 15M16 15L22 9':'M15 8Q19 12 15 16M18 5Q25 12 18 19');
 snd.volume(muted?0:opts.volume*.01)
}
function resize(){
 let aspect=innerWidth/innerHeight;
 for(let c of [cam,gunCam]){c.aspect=aspect;c.updateProjectionMatrix()}
 const root=$('touch'),unit=Math.max(.7,Math.min(1.25,innerHeight/390,innerWidth/760));
 root.style.setProperty('--u',unit.toFixed(3));
 root.style.setProperty('--inset',parseFloat(getComputedStyle($('gap')).width)||0);
 fit();ui.resize()
}
function fit(){
 const limit=Math.min(r.capabilities.maxTextureSize,8192);
 let scale=Math.min(devicePixelRatio*opts.quality/100*(opts.adaptive?pace.scale:1),Math.sqrt(resolutionLimit/innerWidth/innerHeight),limit/Math.max(innerWidth,innerHeight));
 const width=Math.max(2,Math.round(innerWidth*scale)),height=Math.max(2,Math.round(innerHeight*scale));
 post.resize(width,height);
 $('pixels').textContent=width+' × '+height
}
settings($,opts,prefs,hardware,post,resize,save,volume,snd,muscle);
const look=pointer(canvas,(x,y)=>{
 const k=.0021*opts.sens/100;
 game.mouse(x*k,y*k*(opts.invert?-1:1))
},()=>state==='play');
const panel=$('touch'),aid=aimHelp();
const touchPads=touchControls(panel,{active:()=>state==='play'&&!turned(),pause:()=>showMenu('pause'),
 press:k=>game.press(k),release:k=>{game.keys[k]=false},fire:on=>game.trigger(on),
 look(x,y){const k=opts.sens/100*(opts.assist?aid.slow:1);game.mouse(x*k,y*k*(opts.invert?-1:1))}});
game.steer(touchPads.state);
// Held upright, the view is a slot. The run waits until the phone is turned.
function turned(){return device.touch&&innerHeight>innerWidth}
function setTouch(on){
 device.touch=on;document.body.dataset.touch=on?1:0;
 if(!on)touchPads.clear();
 ui.resize()
}
setTouch(device.touch);
window.addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'&&!device.touch)setTouch(true);
 else if(e.pointerType==='mouse'&&device.touch&&!device.handheld)setTouch(false)
},true);
function setLevel(i){hard=(i+3)%3;document.body.dataset.level=String(hard);$('level').lastElementChild.textContent=['RECRUIT','VETERAN','INFERNO'][hard]}
setLevel(hard);
$('down').onclick=()=>{setLevel(hard-1);save()};$('up').onclick=()=>{setLevel(hard+1);save()};
$('muter').onclick=()=>{opts.silence=$('silence').checked=!!opts.volume&&!muted;if(!opts.silence&&!opts.volume){opts.volume=72;$('volume').value=72;$('volume').nextElementSibling.value='72%'}volume();save()};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('full').title='Press F11 for fullscreen'}};
function popup(controls){
 $('heading').textContent=controls?'CONTROLS':'SETTINGS';$('guide').hidden=!controls||device.touch;$('thumbs').hidden=!controls||!device.touch;$('prefs').hidden=controls;modal.hidden=false;$('close').focus()
}
$('controls').onclick=()=>popup(true);$('settings').onclick=()=>popup(false);$('close').onclick=()=>modal.hidden=true;
modal.onclick=e=>{if(e.target===modal)modal.hidden=true};
// The menu answers. Start has a sound of its own, in start().
let touched=null;
for(const box of [menu,modal]){
 box.addEventListener('pointerover',e=>{const b=e.target.closest?.('button');if(b&&b!==touched)snd.ui('uiMove');touched=b});
 box.addEventListener('click',e=>{const b=e.target.closest?.('button');if(b&&b.id!=='start')snd.ui(b.id==='close'||b.id==='quit'?'uiBack':'uiPress')},true)
}
function scar(){
 let d='',seed=31,rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<2200;i++){
  let x=rand()*647|0,y=rand()*115|0,sz=(rand()**4*2.7+.25).toFixed(1);d+='M'+x+' '+y+'l'+sz+' -.4v'+sz+'z'
 }
 for(let i=0;i<90;i++){d+='M'+(rand()*661|0)+' '+(rand()*112|0)+'l'+(rand()*13|0)+' -4 -2 1.8z'}
 $('scratches').setAttribute('d',d)
}
scar();
// The best score of this browser, next to the one just made.
function best(score){let old=0;try{old=+localStorage.getItem('cinderfall-best')||0;if(score>old)localStorage.setItem('cinderfall-best',score)}catch{}return old?'\n'+(score>old?'New best':'Best   '+old.toLocaleString('en-US')):''}
function showMenu(which){
 look.reset();state=which;document.body.dataset.mode=which;game.clearInputs();touchPads.clear();ui.clear();
 let title=which==='title',pause=which==='pause',dead=which==='dead',win=which==='win';
 $('shade').hidden=menu.hidden=false;$('shade').style.opacity=title?'1':'.93';
 $('title').style.display=title?'':'none';$('result').hidden=title;$('difficulty').hidden=!title;$('quit').hidden=title;
 $('flag').textContent='Bastion';
 $('result').textContent=pause?'Paused':dead?'Signal lost':'Breach sealed';
 sub.style.whiteSpace='pre-line';sub.textContent=title?'':pause?timer(s.elapsed)+'   /   '+s.score.toLocaleString('en-US')+' points'+(game.kit.tally().length?'\n'+game.kit.tally().join('   '):''):s.kills+' kills   /   '+s.score.toLocaleString('en-US')+' points   /   '+timer(s.elapsed)+best(s.score);
 label.textContent=title?'Start run':pause?'Resume':'Play again';
 canvas.style.cursor='default';
 if(document.pointerLockElement)document.exitPointerLock();
 if(pause||title)snd.pause(true)
}
function lock(){look.lock()}
// Phones: fill the glass and stay sideways. iPhones offer neither call, so both may fail quietly.
async function immerse(){
 try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen({navigationUI:'hide'})}catch{}
 try{await screen.orientation.lock('landscape')}catch{}
}
if(!document.fullscreenEnabled)$('full').hidden=true;
document.addEventListener('fullscreenchange',()=>{if(device.handheld&&!document.fullscreenElement&&state==='play')showMenu('pause')});
// One more room gets its reflections. What the title shows is put back afterwards.
function mirror(){
 const at=cam.position.clone();if(!lights.more())return false;
 scenery.only(null);cam.position.copy(at);cam.updateMatrixWorld();lights.settle(at);lights.adjust(opts,0,at);return true
}
function start(){
 if(state==='play'||!modal.hidden)return;
 while(mirror());
 let prevState=state;finale=0;nextDue=0;state='play';if(device.touch){if(device.handheld)immerse()}else lock();pace.reset();snd.start();snd.pause(false);volume();snd.ui(prevState==='pause'?'uiPress':'uiStart');
 document.body.dataset.mode='play';
 if(prevState!=='pause')game.reset(hard,1);
 menu.hidden=$('shade').hidden=true;document.activeElement?.blur();canvas.style.cursor='crosshair';
 cam.fov=opts.fovy;cam.updateProjectionMatrix();prev=performance.now();windowStart=prev;frames=0
}
let finale=0;
function finish(win){finale=0;showMenu(win?'win':'dead')}
$('start').onclick=start;$('quit').onclick=()=>{game.cleanup();showMenu('title')};
document.addEventListener('pointerlockchange',()=>{
 const was=locked;locked=document.pointerLockElement===canvas;
 if(was&&!locked&&state==='play'){released=performance.now();showMenu('pause')}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='play')showMenu('pause')});
window.addEventListener('blur',()=>{if(state==='play'&&!device.touch)showMenu('pause')});
window.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('keydown',e=>{
 if(e.repeat)return;
 let k=e.code;
 if(!modal.hidden){if(k==='Escape')modal.hidden=true;return}
 if(state!=='play'){
   if(k==='Enter'&&!e.target.closest('button')||k==='KeyP'&&state==='pause')start();
   return
 }
 if(k==='KeyP'||k==='Escape'){if(performance.now()-released>100)showMenu('pause');return}
 if(k==='KeyM'){$('muter').click();return}
 if(k==='Space'||k.startsWith('Arrow'))e.preventDefault();
 game.press(k)
});
window.addEventListener('keyup',e=>{game.keys[e.code]=false});
window.addEventListener('mousedown',e=>{if(state!=='play'||device.touch)return;if(!locked)lock();if(e.button===0)game.trigger(true);if(e.button===2)game.press('ShiftLeft')});
window.addEventListener('mouseup',e=>{if(e.button===0)game.trigger(false)});
window.addEventListener('wheel',e=>{if(state==='play'&&e.deltaY)game.press('KeyQ')},{passive:true});
let previousDraw=0,nextDue=0;
function loop(now){
 requestAnimationFrame(loop);
 if(document.hidden)return;
 if(state!=='play'&&now-previousDraw<30)return;
 if(state==='play'&&opts.cap){
   const period=1000/opts.cap;
   if(now+.85<nextDue)return;
   nextDue=nextDue&&now-nextDue<period?nextDue+period:now+period
 }else nextDue=0;
 previousDraw=now;
 const dt=Math.min(.065,Math.max(.0001,(now-prev)*.001));
 if(state==='play'&&opts.adaptive)pace.frame(now-prev);
 if(state!=='play')mirror();
 prev=now;
 frames++;if(now-windowStart>650){fps=Math.round(frames*1000/(now-windowStart));windowStart=now;frames=0}
 const intro=state==='title';
 device.pack=true;
 let exposure=.754*opts.light/100;
 if(intro){
  time+=dt;
  cam.position.set(.37*Math.sin(time*.135),2.35+.087*Math.sin(time*.34),10.9+.42*Math.cos(time*.19));
  cam.rotation.set(.061,.009*Math.sin(time*.21),0,'YXZ');
  cam.fov=49+Math.max(0,1.56-cam.aspect)*23;cam.updateProjectionMatrix();
  fx.update(dt,time);map(time,dt);lights.update(time,cam.position);exposure*=[1.25,1.4,1.55][hard]
 }else if(state==='win'){
  finale+=dt;let close=T.MathUtils.smootherstep(finale,0,1.93);
  cam.position.set(0,2.64,-7+close*4);cam.rotation.set(.206,.34,0,'YXZ');cam.fov=51;cam.updateProjectionMatrix();
  if(finale<1.65)fx.burst(new V(0,8.3,-31.6),close<.5?'fire':'plasma',13);
  fx.update(dt,s.t+finale);map(s.t+finale,dt);lights.update(s.t+finale,cam.position,close);lights.flash.intensity=0;
  exposure*=.73+Math.exp(-((finale-.87)**2)*72);
 }else{
  if(state==='play'&&!turned()){
    if(device.touch){
      touchPads.sync(s);
      const t=touchPads.state,h=aid.update(dt,s,game.enemies,t.firing,now-t.steered<120);
      if(opts.assist)game.mouse(-h.yaw,-h.pitch)
    }
    let k=game.keys;game.mouse(((k.ArrowRight?1:0)-(k.ArrowLeft?1:0))*dt*2.26,((k.ArrowDown?1:0)-(k.ArrowUp?1:0))*dt*1.8);
    game.weight.scale=shakeScale(opts.jolt);
    game.advance(dt);
    if(state==='play'){ui.draw(s,game.enemies,opts.stats?fps:0,opts.visor);if(s.veil)ui.veil(s.veil)}
    const want=opts.fovy+Math.min(s.dash*85,10)-(s.finish?.zoom||0);
    cam.fov+=(want-cam.fov)*(1-Math.exp(-dt*22));cam.updateProjectionMatrix()
  }else exposure*=.51;
  map(s.t,state==='play'?dt:0);lights.update(s.t,cam.position)
 }
 const bolt=weather(intro?time:s.t+finale,opts)||0;
 sc.userData.thrift=opts.adaptive&&pace.thrift;sc.userData.single=opts.adaptive&&pace.single;
 // The poisoned edge of the image beats with every bite of the venom.
 sc.userData.venom=intro?0:Math.min(1,s.venom*1.6)*(.72+.28*Math.exp((s.sear-.5)*7));
 sc.userData.bolt=bolt;sc.userData.fxDensity=opts.particles*.01;
 lights.adjust(opts,bolt,cam.position);lights.hold(dt,!!s.finish?.cross);
 snd.weather(opts.rain*.01,bolt);
 cam.updateMatrixWorld();game.vessels.cull(cam,(p,d)=>scenery.sees(roomAt(p.x,p.z),p,d));
 gore.flush(r);
 post.draw(intro?time:s.t+finale,intro?0:s.hurt,intro?0:s.dash*6.3,!intro&&state!=='win',exposure,opts,state);
 if(!$('loading').hidden)$('loading').hidden=true
}
await progress('IGNITING THE BREACH');
// Allocate motion buffers, compile the skinned/instanced variants and upload
// both first-person rigs behind the loader. No audio or simulation advances.
cam.position.set(0,1.64,15);cam.fov=opts.fovy;cam.updateProjectionMatrix();
scenery.only(YARD);map(0);weather(0,opts);lights.update(0,cam.position);lights.adjust(opts,0,cam.position);
const releaseEffects=game.prepareEffects({x:0,y:0,z:7}),pinned=new Set();
// Whatever joined since the first call: barrels, supplies, effects and both weapons.
post.prepare(sc);post.prepare(view);
window.addEventListener('pagehide',e=>{if(!e.persisted){for(const mat of pinned)mat.dispose();pinned.clear()}});
{
 // A new skin can enter view at any distance. Upload all three resolutions
 // under the loader to avoid buffer creation at attack range. On reduced
 // presets prepare only the base strains to limit resident geometry.
 const warm=[];
 // Disposing the final material releases its program from Three's cache.
 // Retain one pair per shader family, but free every temporary skeleton.
 for(const kind of ['reaper','seer','titan','hound','weaver'])for(const strain of (opts.preset==='low'||opts.preset==='medium'?[0]:[0,1,2])){
   if(kind!=='reaper'&&strain)continue;
   const actor=createDemon(kind,strain);
   actor.root.position.set(.31*warm.length-1.24,0,1+.21*warm.length);
   sc.add(actor.root);warm.push(actor);post.prepare(actor.root)
 }
 await post.ready();
 game.run.warm(true,new V(0,1.6,11));
 for(const distance of [48,10,2]){
   const weapon=distance===48?1:0;
   gun.update(.205,{weapon,charge:.75});gun.fire(weapon);gun.update(.002,{weapon,charge:.75});
   // The hands without a gun are only ever seen on a heart and in a wound, each with gloves of its own.
   if(distance===10)gun.update(.002,{weapon,charge:0,stow:.3,hands:[-1,1].map(s=>({x:s*.2,y:-.1,z:-.5,rx:0,ry:0,rz:0,curl:[.2,.2,.2,.2],hook:.2,fan:.2,thumb:[.2,.5]}))});
   if(distance===2)gun.update(.002,{weapon,charge:0,stow:.3,hands:[-1,1].map(s=>({x:s*.2,y:-.1,z:-.6,rx:0,ry:0,rz:0,grip:.5}))});
   for(const actor of warm)actor.update(.001,{distance:distance*actor.height/2.84});
   post.draw(0,0,0,true,.754,opts,'preload');
   // Rasterize the rare ground, directional and kill cues behind the loading screen.
   ui.draw({...s,visor:[0,1,2,3,4,5,6,7].map(i=>({x:.1+.1*i,y:.5,k:1,i,a:0,t:s.t-.3})),signs:Object.keys(HUE).map((id,i)=>({id,level:1+i%3,t:-9,used:-9})),hp:95,armor:50,dashes:2,ammo:18,charge:68,hit:.11,kill:true,
            pickupFlash:.2,danger:distance===2?.94:.54,weapon,damageDir:.32,hurt:.48,
            speed:0,kick:0,cool:.55,travel:false},[],0,opts.visor);
   await new Promise(done=>requestAnimationFrame(done))
 }
 game.run.warm(false,new V());
 for(const [i,actor] of warm.entries()){
   sc.remove(actor.root);
   if(i===0||actor.root.name==='weaver'){
     actor.root.traverse(o=>{
       if(o.isSkinnedMesh){pinned.add(o.material);if(o.skeleton.boneTexture)o.skeleton.dispose()}
     })
   }else actor.dispose()
 }
}
// Reflections: capture each room once, with its own lamps burning and the others closed off.
// Those of the first stage are taken now. The others follow behind the title, one with each picture.
// The air of a room lies on that room's own floor.
sc.userData.lowest=at=>{const k=roomAt(at.x,at.z),o=plan.rooms.get(k);return o?.head?o.y:0};
sc.userData.bounce=await sc.userData.bounce;
lights.capture([...plan.rooms.values()].map(o=>({at:o.eye?new V(...o.eye):o.head?new V(o.x,o.y+3.4,o.z):new V(0,5.2,4),prepare(at){
 scenery.only(o.k);cam.position.copy(at);lights.settle(at);map(0);lights.adjust(opts,0,at)
}})),Math.max(...plan.stages[0])+1);
scenery.only(null);cam.position.set(0,2.35,10.9);cam.rotation.set(.061,0,0);map(0);lights.settle(cam.position);
ui.clear();releaseEffects();gun.reset();post.invalidate();
prev=performance.now();
showMenu('title');requestAnimationFrame(loop);
