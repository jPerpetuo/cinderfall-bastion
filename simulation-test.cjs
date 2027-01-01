// Exercise the linked production modules in Node. No DOM renderer, Web Audio device or browser.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {link,world,mock} = require('./tools/world.cjs');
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
function waveTest(M,scene,m,cam,plan){
 const V=M.three.Vector3,{sight}=M.tactics,fx=M.effects.makeEffects(new M.three.Scene(),m,cam);
 let shown=0,hidden=0,behind=0,missing=0;
 const wide=[...plan.rooms.values()].filter(r=>r.k&&r.hx*r.hz>90).slice(0,3).map(r=>[r.eye[0],r.eye[2],0,M.collision.floor(r.eye[0],r.eye[2],r.y+3)]);assert(wide.length===3);
 for(let [x,z,lock,y=0] of [[0,2,0],[6,-13,0],[-6,14,0],...wide]){
   // The slam starts under a Warden, so move the sample to where one can stand.
   const free=()=>{for(let k=0;k<16;k++)if(M.collision.solid(x+1.1*Math.cos(k*.3927),y+.3,z+1.1*Math.sin(k*.3927),lock))return false;return true};
   while(!free())z+=.5;
   const from=new V(x,y+.12,z);fx.wave.start(from);
   for(let r=.5;r<29;r+=.1)fx.wave.reach(r,lock);
   for(let k=0;k<224;k++){
     const a=k/224*Math.PI*2,end=fx.wave.limit(a);
     for(let r=1.5;r<28.5;r+=.9){
       if(Math.abs(r-end)<.75)continue;
       const p={x:x+Math.cos(a)*r,y:y+.12,z:z+Math.sin(a)*r},clear=sight(from,p,lock,.18,.34);
       if(end>r){shown++;if(!clear)behind++}
       else if(Math.abs(M.collision.floor(p.x,p.z,y+.4)-y)<.5&&!M.collision.solid(p.x,y+.4,p.z,lock)){hidden++;if(clear)missing++}
     }
   }
 }
 fx.wave.stop();console.log({shown,behind,hidden,missing});
 assert(shown>9000&&hidden>1500&&behind<shown*.004&&missing<hidden*.05);
 console.log('Fire wave matches the damage line:',shown,'burning and',hidden,'sheltered samples')
}
// Every level has to be one somebody can walk: what the plan calls open is open in the walls and floors of the
// fight as well, and the heart is never where one arrives nor in the next room. tools/maze-check.mjs looks at
// many more of them, without the walls.
function mapTest(M,w){
 const {wx,wz}=M.atlas,C=M.collision,rooms=new Set();let tiles=0;
 for(const seed of [2,5,11,17,23,29]){
   const p=M.atlas.draw(seed);C.load(p);M.ground.survey();
   for(let n=0;n<3;n++){
     p.turn(n);C.bar();assert(p.ok,'no way through '+seed+' '+n);for(const k of p.stages[n])rooms.add(p.rooms.get(k).id);
     assert(M.atlas.walkRooms(p,p.stages[n][0]).d.get(p.order[0])>=2,seed+' '+n+': the heart hangs next door');
     assert(p.far>20&&p.far<320,seed+' '+n+' is '+p.far+' steps long');
     for(let i=0;i<p.open.length;i++)if(p.open[i]){
       const x=wx(i),z=wz(i),y=p.h[i];tiles++;
       // The edge of a low step may lie inside a tile. It is less than anyone has to climb.
       assert(Math.abs(C.floor(x,z,y+.25)-y)<.25&&!C.solid(x,y+.5,z)&&!C.solid(x,y+1.7,z),'level '+seed+' stage '+n+': not open at '+[x,y,z])
     }
   }
   // Something breaks: its place belongs to the floor again, and comes back with the next map.
   const s=p.solids.find(o=>o.box&&p.stages[2].includes(o.k)&&o.hi-o.lo>.8),x=(s.x0+s.x1)/2,z=(s.z0+s.z1)/2;
   assert(C.solid(x,s.hi-.1,z));C.fell(s,true);p.fell(s);assert(!C.solid(x,s.hi-.1,z));C.fell(s,false);p.turn(2);assert(C.solid(x,s.hi-.1,z))
 }
 C.load(w.plan);M.ground.survey();w.plan.turn(0);C.bar();M.tactics.chart(w.plan);
 assert(rooms.size>=24,'rooms '+rooms.size);console.log('Map: 6 levels, '+rooms.size+' rooms, '+tiles+' open tiles, each of them free')
}
// Bodies of every size on random walks through every room. Nobody may leave the map, fall through it or
// end up inside something.
function walkTest(M,g,plan){
 const V=M.three.Vector3,{move,vertical,solid}=M.collision,{cell,wx,wz,WALL,W,H}=M.atlas;let fails=0,steps=0;
 for(const stage of plan.islands.map(o=>[...o.ids])){
   g.yard();plan.stages=[stage,[1],[2],[0]];plan.turn(0);M.collision.bar();const p=new V();
   const free=[];for(let i=0;i<W*H;i++)if(plan.open[i]&&plan.reach[i]>=0&&plan.reach[i]<1e9)free.push(i);
   for(const [rad,height] of [[.396,1.82],[.87,1.78],[1.03,2.08],[1.15,4.73]]){
     let x=0,z=0,vy=0,ground=true;
     for(let j=0;j<6000;j++){
       if(j%600===0){for(let t=0;t<400;t++){const i=free[Math.random()*free.length|0];p.set(wx(i),plan.h[i],wz(i));if(![.1,height*.5,height-.05].some(h=>solid(p.x,p.y+h,p.z)||[0,1,2,3].some(q=>solid(p.x+rad*Math.cos(q*1.57),p.y+h,p.z+rad*Math.sin(q*1.57)))))break}ground=true;vy=0}
       if(j%31===0){x=Math.random()*.4-.2;z=Math.random()*.4-.2}
       if(ground&&Math.random()<.06){ground=false;vy=.04+Math.random()*.1}
       move(p,x,z,rad,null,height,null,null,ground?.295:.065);
       const contact=vertical(p,vy-=.002,rad,height,null,ground?.18:0);if(contact)vy=0;ground=contact<0;steps++;
       assert(p.y>-.6&&p.y<20&&Math.abs(p.x)<W/2&&Math.abs(p.z)<H/2,'left the map at '+p.toArray());
       for(const h of [.003,height-.003])if(solid(p.x,p.y+h,p.z)){if(fails<3)console.log('overlap',stage,j,p.toArray(),h,rad);fails++}
     }
   }
 }
 console.log(steps+' randomized capsule steps in every room, overlaps:',fails);assert.equal(fails,0)
}
// Whole runs: guard, heart, organ, portal, three wounds and the Warden, on the maps the seeds give.
function runTest(M,w){
 const {g,s,robot,reseed,cam,view}=w,organs=new Set(),roster=new Set();let crossed=0,skin;
 view.traverse(o=>{if(o.material?.name==='Passage / other side')skin=o});
 // What each picture is drawn with. The eye must be where the player is, above all in the picture of the change
 // of place, and the likeness of the new place must stand before it.
 const advance=g.advance;g.advance=dt=>{
   const f=s.finish;advance(dt);if(!s.alive)return;
   assert(Math.hypot(cam.position.x-s.p.x,cam.position.z-s.p.z)<1.2,'the eye stayed behind');
   if(f?.cross&&f.after===0){crossed++;assert(skin.visible&&skin.material.uniforms.show.value>.99,'nothing covers the change of place')}
 };
 for(const seed of [74,512,33,7]){
   reseed(seed);g.reset(1);robot.reset();let r;
   for(let k=0;k<120;k++){
     r=robot.play(4);for(const e of g.enemies)roster.add(e.kind);assert(g.enemies.filter(e=>!e.dead&&e.code==='s').length<2,'two Seers at once');for(const o of s.signs)organs.add(o.id);
     assert(s.alive);assert(!g.supplies.some(a=>a.type==='health'));if(r.map>1)break
   }
   const log=g.run.r.log.map(l=>l[1]),gains=log.filter(l=>l==='gain').length;
   assert(r.map>1,'seed '+seed+' never got through: '+JSON.stringify(r)+robot.stuck.join());
   assert.equal(log.filter(l=>l==='closed').length,3);assert(gains>=4);assert.equal(s.signs.reduce((n,o)=>n+o.level,0),gains);
   {let n=0;for(const l of g.run.r.log){if(l[1]==='rift')n=0;if(l[1]==='carrier')assert(++n<=2,'more than two carriers in a stage')}assert(log.filter(l=>l==='carrier').length>=3,'carriers '+log.filter(l=>l==='carrier').length)}
   assert(robot.bodies<=16&&robot.over<=0,'crowd '+robot.bodies+' over '+robot.over);assert(robot.stuck.length<6,robot.stuck.join());
   console.log('Run',seed,JSON.stringify(r),'gains',s.signs.map(o=>o.id+o.level).join(' '),'falls',robot.falls)
 }
 g.advance=advance;assert(crossed>=12,'crossings '+crossed);console.log('Every one of '+crossed+' changes of place was covered');
 assert(roster.size===5,[...roster].join());assert(organs.size>5);g.reset(1);
 for(const id of ['heart','tear','stab'])assert(w.played.has(id),'never heard '+id);
 assert.equal(w.voices.size,5)
}
// Taking an organ always leaves its sign, and every one of the twelve has a body and a colour of its own.
function organTest(M,g,s){
 const {GAINS,HUE}=M.gains;g.yard();
 assert.equal(new Set(GAINS.map(o=>HUE[o.id])).size,12);
 for(const {id} of GAINS){
   const o=M.organs.organ(id,{field:new M.three.Texture()}),a=o.mesh.geometry.attributes;
   for(const k of ['position','normal','color','burn'])for(const v of a[k].array)assert(Number.isFinite(v),id+' '+k);
   for(let k=1;k<=3;k++){g.kit.take(id);assert.equal(s.signs.find(o=>o.id===id).level,k)}
 }
 assert.equal(s.signs.length,12);g.kit.clear();assert.equal(s.signs.length,0);console.log('Twelve organs and their signs passed')
}
async function main(){
 const M=await link(process.argv.includes('--rapier')?'Rapier':'Bastion'),w=world(M),{T,V,scene,cam,plan,m,fx,snd,played,voices,result,g,s}=w;
 const {trace}=M.collision,frames=(n,dt=1/60)=>{for(let i=0;i<n;i++)g.advance(dt)};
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
 g.prepareEffects({x:0,y:0,z:7})();
 // The five parts do not need each other: `--part=runs` and so on splits them between processes.
 // Without it everything runs, one after the other.
 const part=(process.argv.find(a=>a.startsWith('--part='))||'').slice(7),wants=name=>!part||part===name;
 assert(!part||['runs','doors','map','foes','rest'].includes(part),'No part '+part);
 if(wants('runs'))runTest(M,w);
 if(wants('doors'))require('./tools/door-test.cjs')(M,w);
 if(wants('map')){mapTest(M,w);organTest(M,g,s);walkTest(M,g,plan);require('./tools/ground-test.cjs')(M,m,g,plan)}
 if(wants('foes')){
   await require('./tools/reaper-test.cjs')(M,g,snd);
   await require('./tools/warden-test.cjs')(M,g,fx);
   await require('./tools/weaver-test.cjs')(M,g);
   await require('./tools/seer-test.cjs')(M,g);
   await require('./tools/breach-test.cjs')(M,g);
   await require('./tools/carrier-test.cjs')(M,g);
   await require('./tools/leave-test.cjs')(M,w);
   await require('./tools/scare-test.cjs')()
 }
 if(!wants('rest'))return;
 // A wide body is pushed off a machine, and left alone on open floor.
 {
   g.yard();const {clearance}=M.collision,out={};clearance(0,0,8,1.5,2.8,.3,null,out);assert(Math.hypot(out.x,out.z)<.003);
   const slope=trace(new V(25,9,-25),new V(0,-1,0),25);assert(Math.abs(slope.distance-6.9)<.003);assert.equal(slope.type,'ramp')
 }
 // Wounds close slowly, armour never does by itself, and the last blow ends the run once.
 g.yard();s.armor=0;s.hp=s.full-40;s.regen=3.6;frames(400);assert.equal(s.hp,s.full);
 {const e=g.arena('m');s.armor=0;let i=0;while(s.alive&&i++<7200)frames(1);assert(!s.alive&&s.hp===0,'the Reaper never won');assert.equal(result.pop(),false)}
 g.reset(1);assert.equal(s.hp,s.full);assert(s.alive);assert.equal(s.stage,0);
 // Blows are felt: harder and closer ones more, thrown away from their source, gone within a second,
 // and never enough to carry the crosshair off a target.
 {
   g.yard();const feel=g.weight,start=new V(0,0,15),still=()=>{g.cleanup();s.p.copy(start);s.v.set(0,0,0);s.yaw=0;s.pitch=0;s.inv=0;s.hp=s.full;s.dash=0;feel.clear()};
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
   feel.scale=0;const off=swing(new V(-3,0,15),38);assert(Math.abs(off.roll)<.004&&off.travel<.002,'turned off');feel.scale=1;still();g.yard();
   console.log('Impact direction, strength, distance, settling and setting passed')
 }
 // Harder settings leave less health and make the same blow cost more. Nothing kills a fresh marine at once.
 {
   const toll=[0,1,2].map(level=>{
     g.reset(level);const full=s.full;s.armor=0;s.inv=0;assert.equal(s.hp,full);
     const f=g.zones.fault();g.zones.strain(f,s.p);for(let k=0;k<150&&s.hp===full;k++){s.inv=0;g.zones.tick(s,1/120)}
     g.zones.clear();return [full,full-s.hp]
   });
   for(const k of [1,2]){assert(toll[k][0]<toll[k-1][0],'health '+toll);assert(toll[k][1]>toll[k-1][1],'damage '+toll)}
   assert(toll.every(([full,lost])=>lost>0&&lost<full*.75),'survivable '+toll);g.reset();
 }
 console.log('Damage cooldown, healing, death and checkpoint reset passed');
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
 looseTest(M,scene,g.vessels);waveTest(M,scene,m,cam,plan);bloodTest(M,scene,fx);
 const audio=M.sound.makeSound([],true).waves,takes=new Map();
 for(const [id] of audio)if(id)takes.set(id.split('~')[0],1+(takes.get(id.split('~')[0])||0));
 let count=0;
 for(const [id,channels] of audio)for(const ch of channels){
   let peak=0;
   for(let i=0;i<ch.length;i++)peak=Math.max(peak,Math.abs(ch[i]));
   assert(peak>0&&Number.isFinite(peak),'Invalid clip '+id);count+=ch.length
 }
 // Every sound the game asks for by name has to be in the bank, and so does what this run asked for.
 for(const file of ['battle.js','tactics.js','tether.js','game.js','run.js'])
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
 console.log(audio.length+' synthesized sources / '+count+' valid samples');

}
main().catch(e=>{console.error(e.stack.split('\n').map(l=>l.slice(0,190)).join('\n'));process.exitCode=1});
