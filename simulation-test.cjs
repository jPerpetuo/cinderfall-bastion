// Exercise the linked production modules in Node. No DOM renderer, Web Audio device or browser.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {runInThisContext} = require('node:vm');
let seed=6123;
Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
// Loose debris stays above the deck, is reused at its cap, expires and resets.
function looseTest(M,scene,vessels){
 const V=M.three.Vector3,at=new V(),meshes=['metal','stone','flesh'].map(k=>scene.getObjectByName('Debris / '+k));
 const matrix=new M.three.Matrix4(),pos=new V(),size=new V(),turn=new M.three.Quaternion();
 const out=mesh=>{
   let n=0;
   for(let i=0;i<mesh.count;i++){
     mesh.getMatrixAt(i,matrix);matrix.decompose(pos,turn,size);
     if(size.x<1e-5)continue;
     n++;assert(Number.isFinite(pos.lengthSq())&&pos.y>-.12&&pos.y<16,mesh.name+' at '+pos.y)
   }
   return n
 };
 vessels.reset();assert(meshes.every(o=>!o.visible));
 vessels.scatter(at.set(0,1.1,12),'metal',9);vessels.scatter(at,'flesh',500);vessels.tick(1/120);
 assert(meshes[0].visible&&!meshes[1].visible);assert.equal(out(meshes[0]),9);assert.equal(out(meshes[2]),meshes[2].count);
 for(let i=0;i<240;i++){vessels.tick(1/120);meshes.forEach(out)}
 for(const mesh of meshes)for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);matrix.decompose(pos,turn,size);if(size.x<1e-5)continue;
   assert(pos.y<1.2,'debris still in the air after two seconds')
 }
 for(let i=0;i<700;i++)vessels.tick(1/120);
 assert(meshes.every(o=>!o.visible&&out(o)===0));
 vessels.scatter(at,'stone',6);vessels.tick(1/120);vessels.reset();assert(meshes.every(o=>!o.visible&&out(o)===0));
 console.log('Loose debris thrown, landed, reused, expired and reset')
}
// Fire is drawn where the wave can hurt and nowhere else. Only rays that graze a corner
// may disagree, because both sides sample the line. The fight asks for both, so such a ray never hurts.
// Every drop has to leave, fall and expire. None may survive a restart of the clock.
function bloodTest(M,scene,fx){
 const V=M.three.Vector3,a=scene.getObjectByName('Blood / spray').geometry.attributes,n=a.from.count;
 const alive=t=>{let k=0;for(let i=0;i<n;i++){const b=t-a.from.getW(i);if(b>=0&&b<a.fate.getY(i))k++}return k};
 fx.clear();fx.update(.016,400,[]);assert.equal(alive(400),0);
 for(let i=0;i<16;i++)fx.bleed(new V(0,1.6,0),new V(0,0,-1),14,i%5===0);
 const shot=alive(400.01);assert(shot>250&&shot<=n,'drops '+shot);
 for(const lane of [a.from,a.go,a.fate])for(const v of lane.array)assert(Number.isFinite(v));
 assert.equal(alive(402),0);
 const spot=new V(0,1.4,0);fx.gush(spot,new V(0,0,-1),1);
 for(let i=1;i<60;i++)fx.update(1/60,400+i/60,[]);
 assert(alive(400.98)>40);assert(alive(403)===0);
 fx.clear();assert.equal(alive(0),0);assert.equal(alive(400.9),0);
 console.log('Blood spray passed:',shot,'drops from one shell')
}
function waveTest(M,scene,m,cam){
 const V=M.three.Vector3,{sight}=M.tactics,fx=M.effects.makeEffects(new M.three.Scene(),m,cam);
 let shown=0,hidden=0,behind=0,missing=0;
 for(let [x,z,lock] of [[0,2,0],[6,-13,0],[-14,8,0],[58,3,62],[-61,-5,-62]]){
   // The slam starts under a Warden, so move the sample to where one can stand.
   const free=()=>{for(let k=0;k<16;k++)if(M.collision.solid(x+1.1*Math.cos(k*.3927),.3,z+1.1*Math.sin(k*.3927),lock))return false;return true};
   while(!free())z+=.5;
   const from=new V(x,.12,z);fx.wave.start(from);
   for(let r=.5;r<29;r+=.1)fx.wave.reach(r,lock);
   for(let k=0;k<224;k++){
     const a=k/224*Math.PI*2,end=fx.wave.limit(a);
     for(let r=1.5;r<28.5;r+=.9){
       if(Math.abs(r-end)<.75)continue;
       const p={x:x+Math.cos(a)*r,y:.12,z:z+Math.sin(a)*r},clear=sight(from,p,lock,.18,.34);
       if(end>r){shown++;if(!clear)behind++}
       else if(M.collision.floor(p.x,p.z,.4)<.6&&!M.collision.solid(p.x,.4,p.z,lock)){hidden++;if(clear)missing++}
     }
   }
 }
 fx.wave.stop();console.log({shown,behind,hidden,missing});
 assert(shown>9000&&hidden>1500&&behind<shown*.004&&missing<hidden*.05);
 console.log('Fire wave matches the damage line:',shown,'burning and',hidden,'sheltered samples')
}
async function main(){
 const name=process.argv.includes('--rapier')?'Rapier':'Bastion';
 const html=fs.readFileSync('outputs/Cinderfall-'+name+'.html','utf8');
 const start=html.indexOf('(async function launchCinderfall()');
 assert(start>0);
 const code=html.slice(start,html.indexOf('// Game entry',start))+'return __bundle;})()';
 // Core creates random UUIDs for meshes, textures and materials. Effects and loose
 // debris only change what is seen. Keep all three on separate deterministic streams
 // so that neither batching nor a new particle can alter combat rolls.
 const isolated=['core','effects','breakage'].reduce((text,name)=>{
   const head='__bundle["'+name+'"]=(()=>{';
   assert(text.includes(head),name);
   return text.replace(head,()=>head+`
   const Math=Object.create(globalThis.Math);let ownSeed=1;
   Math.random=()=>((ownSeed=Math.imul(1664525,ownSeed)+1013904223>>>0)/4294967296);
 `)
 },code);
 const M=await runInThisContext(isolated), T=M.three,V=T.Vector3;
 const {move,vertical,trace,solid}=M.collision;
 const mock=new Proxy({getImageData(x,y,w,h){return {data:new Uint8ClampedArray(4*w*h)}},
   createImageData(w,h){return this.getImageData(0,0,w,h)},createPattern(){return mock},
   createLinearGradient(){return mock},createRadialGradient(){return mock}
 },{get:(obj,key)=>obj[key]??(()=>{})});
 globalThis.document={createElement:()=>({getContext:()=>mock})};
 globalThis.innerHeight=1080;
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(78,16/9,.03,200);
 const m={shadow:new T.MeshBasicMaterial(),steel:new T.MeshStandardMaterial(),rust:new T.MeshStandardMaterial(),blood:new T.MeshBasicMaterial(),soot:new T.MeshBasicMaterial(),field:new T.Texture(),volume:new T.Data3DTexture()};
 const fx=M.effects.makeEffects(scene,m);
 const played=new Set(),voices=new Set(),result=[];
 const snd={play:id=>played.add(id),creature:k=>voices.add(k),listener(){},condition(){}};
 const gun={fire(){},reset(){},update(){}},lights={muzzle:new T.PointLight(),flash:new T.PointLight()};
 // Follow the wall of fire so the scripted player can jump it, as a person would.
 const fire={p:new V(),r:0},{start:ignite,reach:spread}=fx.wave;
 fx.wave.start=p=>{fire.p.copy(p);fire.r=.4;ignite(p)};
 fx.wave.reach=(r,lock)=>{fire.r=r;spread(r,lock)};
 const g=M.battle.battle(scene,cam,gun,lights,fx,m,snd,x=>result.push(x)),s=g.s;
 const frames=(n,dt=1/60)=>{for(let i=0;i<n;i++)g.advance(dt)};
 // Exercise the actual HUD with a recording context. Track the glass origin
 // separately from the crosshair so a layout switch cannot move the aim.
 {
   globalThis.innerWidth=1920;globalThis.devicePixelRatio=1;globalThis.Path2D=class {};
   let at,film,anchor;
   const ctx=Object.create(mock);
   ctx.translate=(x,y)=>{at=[x,y]};
   ctx.drawImage=img=>{film=img;anchor=at};
   const hud=M.screen.interfaceLayer({getContext:()=>ctx},cam);
   for(const [width,height] of [[1920,1080],[1280,720],[3440,1440],[1024,768],[800,900]]){
     globalThis.innerWidth=width;globalThis.innerHeight=height;hud.resize();
     const scale=Math.min(width/1060,height/780);
     for(const layout of ['stacked','row']){
       hud.draw(s,[],0,layout);
       assert.equal(film.width>film.height,layout==='row');
       assert(anchor[0]>=width/scale*.70&&anchor[0]+film.width/scale<width/scale);
       assert(anchor[1]>=height/scale*.75&&anchor[1]+film.height/scale<height/scale);
       assert.deepEqual(at,[width/scale/2,height/scale/2]);
       const plate=film;
       hud.draw({...s,weapon:1,armor:0,dashes:.5},[],0,layout);
       assert.equal(film,plate);
     }
   }
   globalThis.innerHeight=1080;delete globalThis.innerWidth;delete globalThis.devicePixelRatio;delete globalThis.Path2D;
   console.log('Vertical and horizontal visor, plate reuse and centered crosshair passed');
 }
 g.prepareEffects()();
 g.reset();frames(65);
 console.log('First encounter',g.enemies.map(e=>[e.kind,e.arrival]),s.p.toArray());
 const near=(a,b,error=.003)=>assert(Math.abs(a-b)<error,`${a} != ${b}`);
 const r=.396,H=1.82;
 for(const sign of [-1,1]){
   for(const z of [-16,0,16]){
     const p=new V(15*sign,0,z);
     move(p,38*sign,0,r);
     near(p.x,53*sign);
     move(p,-38*sign,0,r);
     near(p.x,15*sign);
     move(p,60*sign,0,r,0);
     near(p.x,(29.67-r)*sign);
     p.x=53*sign;
     move(p,-60*sign,0,r,62*sign);
     near(p.x,(46.33+r)*sign);
   }
   const p=new V(38*sign,0,-16);
   move(p,0,32,r);near(p.z,16);
   for(const side of [-1,1]){
     p.set(sign*26,0,side*31);
     move(p,0,-19*side,r);near(p.y,4.2);near(p.z,side*12);
     p.z=side*10;
     move(p,-10*sign,0,r);near(p.x,sign*(21.32+r));
     p.set(sign*25,4.2,side*2);move(p,-10*sign,0,r);near(p.x,sign*15);
     p.set(sign*49,0,side*16);
     move(p,19*sign,0,r);near(p.y,3.45);near(p.x,sign*68);
   }
   p.set(sign*25,0,0);
   assert.equal(vertical(p,30,r,H),1);near(p.y,3.565-H);
   p.set(sign*25,10,0);
   assert.equal(vertical(p,-30,r,H),-1);near(p.y,4.2);
   p.set(0,0,9);const v=new V(sign*40,0,2);
   move(p,v.x,v.z,r,null,H,null,v);
   near(p.x,sign*(7.85-r));near(p.z,11);near(v.x,0);
   p.set(sign*10,0,10);move(p,0,0,r);assert(!solid(p.x,1,p.z));
 }
 // Hug the long wall on every vault ramp and its overlook. Nobody may drop in behind them, and a
 // step back into the hall has to work from anywhere along the way.
 for(const sign of [-1,1])for(const side of [-1,1]){
   const p=new V(sign*54.6,0,side*19);
   for(let i=0;i<240&&Math.abs(p.x)<75;i++){
     move(p,sign*.1,side*.1,r,sign*62,H);vertical(p,-.02,r,H,null,.18);
     const h=Math.min(3.45,(Math.abs(p.x)-54)*.345);assert(p.y>h-.02&&p.y<h+.16,'fell behind a ramp at '+p.toArray());
     const q=p.clone();move(q,0,-side*1.5,r,sign*62,H);assert(Math.abs(q.z-p.z)>1.45,'stuck beside a ramp at '+p.toArray());
   }
   near(Math.abs(p.z),20.35-r);
   // The kerb is for bodies alone, and walking along the wall into the foot of it costs no more
   // than a moment: a slide, never a stop.
   near(trace(new V(sign*60,3,side*19.5),new V(0,0,side),5).distance,.99);near(M.collision.floor(sign*60,side*20.2),0);
   p.set(sign*51,0,side*(20.49-r));for(let i=0;i<40;i++){const x=p.x;move(p,sign*.156,0,r,sign*62,H);vertical(p,-.02,r,H,null,.18);assert(Math.abs(p.x-x)>.1,'tripped at '+p.toArray())}
 }
 // A wide body is pushed off a machine, and left alone on open floor or by a step it can climb.
 {
   const {clearance}=M.collision,out={},ask=(x,z,r,y=0,over=.3)=>{clearance(x,y,z,r,2.8,over,null,out);return Math.hypot(out.x,out.z)};
   ask(10,12.2,1);near(out.z,1-(12.2-11.77));near(out.x,0);
   near(ask(0,8,1.5),0);near(ask(10,12.2,1,2.45),0);near(ask(25,-28.8,.8,.5,.5),0);
   assert(ask(29,0,1.5)===0&&(clearance(29,0,0,1.5,2.8,.3,0,out),out.x< -.8));
 }
 const tank={hp:1,p:new V(0,0,3)},p=new V();
 move(p,0,55,r,null,H,[tank]);near(p.z,3-.42-r);
 const slope=trace(new V(25,9,-25),new V(0,-1,0),25);
 near(slope.distance,6.9);assert.equal(slope.type,'ramp');near(slope.nz/slope.ny,-.42);
 // From the low end, the camera and incoming bolts are already within the
 // ramp's bounding box. Only the sloped face should stop the ray.
 for(const side of [-1,1])for(const end of [-1,1]){
   for(const [origin,uphill,grade] of [
     [new V(side*25,3,end*29),new V(0,0,-end),.42],
     [new V(side*55,3,end*16),new V(side,0,0),.345]
   ]){
     const down=trace(origin,new V(0,-1,0),5);
     assert.equal(down.type,'ramp');near(down.distance,3-grade);
     near((down.nx*uphill.x+down.nz*uphill.z)/down.ny,-grade);
     const crossing=(3-grade)/grade;
     assert.equal(trace(origin,uphill,crossing-.01),null);
     near(trace(origin,uphill,crossing+.01).distance,crossing);
     const bolt=origin.clone().addScaledVector(uphill,crossing-.04);
     near(trace(bolt,uphill,.08).distance,.04);
     assert.equal(trace(bolt,uphill.clone().negate(),.08),null);
   }
 }
 s.p.set(25,.42,-29);s.yaw=Math.PI;s.pitch=0;g.press('Hook');
 assert(s.hook);near(s.hook.point.z,-30+s.hook.point.y/.42);
 console.log('Gallery routes, all ramps, locks, slides, overlaps, tanks, ceiling and floor sweeps passed');
 // The hook stays in the game without a binding.
 g.reset();g.press('KeyF');assert(!s.hook);
 for(const hz of [30,60,144]){
   const wait=seconds=>frames(Math.round(hz*seconds),1/hz);
   g.reset();g.press('Hook');assert(s.hook);wait(.43);
   assert(s.hook?.attached&&s.p.z<13&&s.v.z< -12);
   g.press('Space');assert(!s.hook&&s.v.y>9);wait(.07);
   assert(s.v.z< -10&&s.p.y>0);
   g.reset();g.press('Hook');wait(.32);g.press('Hook');assert(!s.hook);
   g.reset();s.pitch=1.45;g.press('Hook');assert(!s.hook);
   g.reset();g.press('Space');wait(.26);g.press('Space');wait(.24);
   assert(s.p.y>3.41);g.press('ShiftLeft');wait(.13);assert(s.dashes<2&&s.p.z<12);
   g.reset();g.press('Hook');wait(.41);g.press('ShiftLeft');assert(!s.hook&&s.dash>0);
   g.reset();g.press('Digit2');g.trigger(true);wait(.5);assert(s.charge<98);
   g.reset();s.p.set(5,0,-15);s.ammo=12;s.charge=65;
   const a=g.supplies.find(o=>o.type==='ammo'&&o.home.x===9);
   wait(.12);assert(a.magnet>0&&a.mesh.position.x<9&&s.ammo===12);
   wait(.39);assert(!g.supplies.includes(a)&&s.ammo===18&&s.charge===100);
 }
 console.log('F attach, kick, cancel, dash, double jump, discharge and magnetic ammo passed at 30 / 60 / 144 Hz');
 g.reset();s.armor=0;let i=0;
 while(s.hp===s.full&&i++<720)frames(1);
 assert(s.hp>0&&s.hp<s.full&&s.regen>3.5);
 const low=s.hp;s.inv=16;frames(201);assert.equal(s.hp,low);frames(230);assert.equal(s.hp,s.full);
 g.reset();frames(2400);assert.equal(result.pop(),false);assert.equal(s.hp,0);
 g.reset(true);assert.equal(s.hp,s.full);assert.equal(s.stage,0);
 // Blows are felt: harder and closer ones more, thrown away from their source, gone within a second,
 // and never enough to carry the crosshair off a target.
 {
   g.reset();const feel=g.weight,start=new V(0,0,15),still=()=>{g.cleanup();s.p.copy(start);s.v.set(0,0,0);s.yaw=0;s.pitch=0;s.inv=0;s.hp=s.full;s.dash=0;feel.clear()};
   const swing=(from,power)=>{
     still();feel.struck(from,power);let roll=0,travel=0,turn=0,calm=0;
     for(let k=1;k<=160;k++){
       s.spawn=9;for(const e of g.enemies)e.delay=9;s.inv=1;g.advance(1/120);
       if(Math.abs(cam.rotation.z)>Math.abs(roll))roll=cam.rotation.z;
       travel=Math.max(travel,Math.hypot(cam.position.x-s.p.x,cam.position.z-s.p.z));turn=Math.max(turn,Math.abs(cam.rotation.x)+Math.abs(cam.rotation.y));
       if(Math.abs(cam.rotation.z)>.004)calm=k
     }
     return {roll,travel,turn,calm}
   };
   const left=swing(new V(-3,0,15),38),right=swing(new V(3,0,15),38),light=swing(new V(-3,0,15),9);
   assert(left.roll<-.04&&right.roll>.04,'thrown away '+left.roll+' '+right.roll);
   assert(Math.abs(light.roll)<Math.abs(left.roll)*.75,'light blow '+light.roll);
   assert(left.travel>.05&&left.travel<.22,'travel '+left.travel);assert(left.turn<.05,'crosshair '+left.turn);
   assert(left.calm<125,'settles '+left.calm);
   still();feel.thump(new V(2,0,15),.8,12);const close=feel.level;still();feel.thump(new V(9,0,15),.8,12);const distant=feel.level;still();feel.thump(new V(20,0,15),.8,12);
   assert(close>distant&&distant>0&&feel.level===0,'distance');
   for(let k=0;k<60;k++)feel.jar(1);assert(feel.level<=1);
   feel.scale=0;const off=swing(new V(-3,0,15),38);assert(Math.abs(off.roll)<.004&&off.travel<.002,'turned off');feel.scale=1;still();g.reset();
   console.log('Impact direction, strength, distance, settling and setting passed')
 }
 // Harder settings leave less health and make the same blow cost more. Nothing kills a fresh marine at once.
 {
   const toll=[0,1,2].map(level=>{
     g.reset(false,level);const full=s.full;s.armor=0;s.inv=0;assert.equal(s.hp,full);
     const f=g.zones.fault();g.zones.strain(f,s.p);for(let k=0;k<150&&s.hp===full;k++){s.inv=0;g.zones.tick(s,1/120)}
     g.zones.clear();return [full,full-s.hp]
   });
   for(const k of [1,2]){assert(toll[k][0]<toll[k-1][0],'health '+toll);assert(toll[k][1]>toll[k-1][1],'damage '+toll)}
   assert(toll.every(([full,lost])=>lost>0&&lost<full*.75),'survivable '+toll);g.reset();
 }
 console.log('Damage cooldown, healing, death and checkpoint reset passed');
 const roster=new Set(),moves=new Set();let transitions=0;
 g.reset();
 const transitionsSeen=new Set();
 for(let frame=0;frame<15000&&s.alive;frame++){
   if(s.travel){
     if(!transitionsSeen.has(s.stage)){transitionsSeen.add(s.stage);transitions++}
     g.trigger(false);
     const x=[-62,0,62,0][s.stage],z=s.p.z;
     const tx=Math.abs(z)>1&&Math.abs(s.p.x)<15?0:x;
     g.mouse(s.yaw-Math.atan2(s.p.x-tx,z),s.pitch);
     g.keys.KeyW=true
   }else{
     g.keys.KeyW=false;
     const targets=g.enemies.filter(e=>!e.dead&&!e.arrival).sort((a,b)=>a.pos.distanceTo(s.p)-b.pos.distanceTo(s.p));
     for(const e of targets){
       assert(Number.isFinite(e.weak.length()+e.head.length()+e.pos.length()));
       roster.add(e.kind);if(e.action)moves.add(e.action)
     }
     const e=targets[0];
     if(e){
       const d=e.weak.clone().sub(cam.position),len=d.length();
       g.mouse(s.yaw-Math.atan2(-d.x,-d.z),s.pitch-Math.asin(d.y/len)+s.kick);
       if(s.charge>31&&!s.weapon&&len>8)g.press('Digit2');
       if(s.weapon&&s.ammo&&s.charge<4)g.press('Digit1');
       // Strafe in the last arena instead of standing still under a Warden volley.
       g.keys.KeyA=s.stage===4&&s.p.x>2;
       g.keys.KeyD=s.stage===4&&s.p.x<=2;
       const incoming=g.bolts.some(b=>b.mesh.position.distanceTo(s.p)<5.5);
       const gap=Math.hypot(s.p.x-fire.p.x,s.p.z-fire.p.z)-fire.r,burning=fire.r<28&&gap>.5&&gap<2.1;
       if(s.grounded&&(incoming||burning||targets.some(o=>o.attack>.32&&o.attack<.55)))g.press('Space')
     }
     g.trigger(!!e)
   }
   g.advance(1/60);
   assert(!g.supplies.some(a=>a.type==='health'));
   assert(Number.isFinite(s.p.length())&&!solid(s.p.x,s.p.y+1.4,s.p.z,s.lock));
 }
 console.log({roster:[...roster],actions:[...moves],stage:s.stage,transitions,kills:s.kills,hp:s.hp,position:s.p.toArray(),result});
 assert.equal(s.kills,15);assert.equal(transitions,4);assert.equal(roster.size,5);
 assert.equal(result.pop(),true);
 g.cleanup();
 assert.equal(g.bolts.length+g.enemies.length+g.supplies.length,0);

 const rosterNames=['hound','weaver','reaper','titan','seer'];
 for(const kind of rosterNames){
   const rig=M.battle.createDemon(kind,1),counts=[];
   for(const band of [45,10,2]){
     if(band===10)rig.enter(g.fxGate||(g.fxGate={mouth:new T.Vector4(0,1.4,0,0),tear:new T.Vector4(1.2,1.9,1,0),u:{grow:{value:1}}}));else rig.leave();rig.settle(1/60);
     rig.update(1/60,{distance:band*(kind==='hound'||kind==='weaver'?1:rig.height/2.84),time:1,age:1,speed:.76,attack:.13,action:'leap',seed:1.4});
     rig.root.updateMatrixWorld(true);let n=0;
     rig.root.traverse(o=>{
       assert(o.matrixWorld.elements.every(Number.isFinite));
       if(!o.isSkinnedMesh)return;
       n+=o.geometry.index.count/3;
       const base=T.ShaderLib[o.material.isMeshStandardMaterial?'standard':'basic'];
       const shader={vertexShader:base.vertexShader,fragmentShader:base.fragmentShader,uniforms:{}};
       o.material.onBeforeCompile(shader);
       assert(shader.fragmentShader.includes('breachGloom')&&shader.vertexShader.includes('shelf')&&shader.uniforms.breach)
     });
     counts.push(n)
   }
   rig.dispose();
   assert(counts[0]<counts[1]&&counts[1]<counts[2],kind+' LOD '+counts)
 }
 console.log('Mesh resolution, skin/organ ingress and joint transforms passed');
 g.reset();for(const [i,a] of g.supplies.slice(0,3).entries()){
   a.mesh.position.set((i-1)*1.12,.39,12.22);a.h=0
 }
 s.hp=58;s.regen=3.6;s.armor=22;s.ammo=3;g.press('KeyW');frames(20);
 assert.deepEqual([s.hp,s.armor,s.ammo],[58,75,9]);
 assert(played.has('flux')&&played.has('hook')&&played.has('clamp')&&played.has('unhook'));
 assert.equal(voices.size,5);
 g.cleanup();
 // An intact tank uses one hull batch. A fracture reactivates the moving
 // panels for all tanks, then hides only the destroyed hull on settling.
 const hull=scene.getObjectByName('Vessels / intact shells'),tx=new T.Matrix4();
 const cells=scene.getObjectByName('Ammunition / flux cells');
 assert.equal(cells.count,0);
 assert.equal(hull.count,g.vessels.targets.length);
 const barrel=g.vessels.targets[0],panel=barrel.parts.find(p=>p.batch.castShadow);
 assert(hull.visible&&!panel.batch.visible);
 g.vessels.breakTank(barrel,new V(0,0,-1));
 assert(!hull.visible&&panel.batch.visible);
 for(let i=0;i<490;i++)g.vessels.tick(1/60);
 hull.getMatrixAt(0,tx);assert(hull.visible&&!panel.batch.visible&&tx.determinant()===0);
 g.vessels.reset();hull.getMatrixAt(0,tx);assert.equal(tx.determinant(),1);
 console.log('Grouped pickups, vessel fracture, settling and reset passed');
 looseTest(M,scene,g.vessels);waveTest(M,scene,m,cam);bloodTest(M,scene,fx);
 let fails=0;
 for(const [rad,height] of [[.396,1.82],[.87,1.78],[1.03,2.08],[1.15,4.73]]){
  const p=new V();
  let x=0,z=0,vy=0,ground=true;
  for(let j=0;j<30000;j++){
   if(j%1000===0){p.set((j/1000%3-1)*53,0,0);ground=true}
   if(j%31===0){x=Math.random()*.55-.275;z=Math.random()*.55-.275}
   if(ground&&Math.random()<.06){ground=false;vy=.04+Math.random()*.185}
   const prev=p.toArray();
   move(p,x,z,rad,null,height,null,null,ground?.295:.065);
   const contact=vertical(p,vy-=.002,rad,height,null,ground?.18:0);
   if(contact)vy=0;
   ground=contact<0;
   for(const h of [.003,height-.003])if(solid(p.x,p.y+h,p.z)){
      if(fails<3)console.log('overlap',j,prev,p.toArray(),h,rad);
      fails++;
   }
  }
 }
 console.log('120,000 randomized capsule steps, overlaps:',fails);
 assert.equal(fails,0);
 const audio=M.sound.makeSound([],true).waves,takes=new Map();
 for(const [id] of audio)if(id)takes.set(id.split('~')[0],1+(takes.get(id.split('~')[0])||0));
 let count=0;
 for(const [id,channels] of audio)for(const ch of channels){
   let peak=0;
   for(let i=0;i<ch.length;i++)peak=Math.max(peak,Math.abs(ch[i]));
   assert(peak>0&&Number.isFinite(peak),'Invalid clip '+id);count+=ch.length
 }
 // Every sound the game asks for by name has to be in the bank, and so does what this run asked for.
 for(const file of ['battle.js','tactics.js','tether.js','game.js'])
   for(const [,call] of fs.readFileSync(file,'utf8').matchAll(/(?:snd|sound)\.(?:play|ui)\(([^;]*?)[,;)]/g))
     for(const [,id] of call.matchAll(/'([a-zA-Z]+)'/g))if(!['pause','close','quit'].includes(id))assert(takes.has(id),file+' '+id);
 for(const id of played)assert(takes.has(id),'played '+id);
 for(const id of ['hit','crit'])for(const skin of ['','Shell','Plate'])assert(takes.get(id+skin)>1,id+skin);
 for(const k of ['reaper','seer','hound','weaver','titan'])
   for(const cue of ['death','spawn','pain','wind','strike','stagger','idle','step','guard'])
     if(k+cue!=='seerstep')assert(takes.get(k+'/'+cue)>2,k+' '+cue);
 // Two threads split the work. Together they have to make the same bank, sample by sample.
 const print=([id,[a]])=>id+' '+a.length+' '+a[a.length>>1]+' '+a[a.length>>2];
 const halves=[0,1].flatMap(share=>M.sound.makeSound([],true,{share,crew:2}).waves);
 assert.deepEqual(halves.map(print).sort(),audio.map(print).sort());
 const small=M.sound.makeSound([],true,{lean:true}).waves;
 assert(small.length<audio.length);for(const id of takes.keys())assert(small.some(([a])=>a===id),'lean '+id);
 await require('./tools/reaper-test.cjs')(M,g,snd);
 await require('./tools/warden-test.cjs')(M,g,fx);
 await require('./tools/weaver-test.cjs')(M,g);
 await require('./tools/seer-test.cjs')(M,g);
 await require('./tools/breach-test.cjs')(M,g);
 require('./tools/ground-test.cjs')(M,m,g);
 await require('./tools/scare-test.cjs')();
 console.log(audio.length+' synthesized sources / '+count+' valid samples');

}
main().catch(e=>{console.error(e.stack.split('\n').map(l=>l.slice(0,190)).join('\n'));process.exitCode=1});
