// Thumb stick, multi-touch bookkeeping, aim help and the resolution pacer, without a browser.
const assert=require('node:assert/strict'),fs=require('node:fs');
const near=(a,b,e=1e-9)=>assert(Math.abs(a-b)<=e,a+' != '+b);
(async()=>{
 // The module imports line of sight from the bundle. Here every wall is explicit.
 const load=(file,swap=s=>s)=>import('data:text/javascript;base64,'+Buffer.from(swap(fs.readFileSync(file,'utf8'))).toString('base64'));
 globalThis.blocked=false;
 const {thumb,swipe,touchControls,aimHelp}=await load('touch.js',s=>s.replace(/import \{sight\} from 'tactics';/,'const sight=()=>!globalThis.blocked;'));
 const {device,pacer,packer,strength}=await load('device.js');
 assert.deepEqual(device,{handheld:false,touch:false,lean:false,pack:false,modest:false});
 const chip=name=>strength({getExtension:()=>({UNMASKED_RENDERER_WEBGL:1}),getParameter:()=>name});
 for(const [name,tier] of [['ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Direct3D11)',2],['ANGLE (AMD, AMD Radeon RX 6600 Direct3D11)',2],['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics)',2],['Apple M2',2],['Mozilla',2],
  ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)',1],['ANGLE (Intel, Intel(R) Arc(TM) 140V GPU (16GB))',1],['ANGLE (AMD, AMD Radeon 780M Graphics)',1],
  ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)',0],['ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11)',0],['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))',0]])assert.equal(chip(name),tier,name);

 // Stick: a dead centre, exact headings, full speed before the rim.
 assert.deepEqual(thumb(.1,.1),{x:0,y:0,pace:0});
 for(let a=0;a<6.28;a+=.37){const t=thumb(.5*Math.cos(a),.5*Math.sin(a));near(Math.hypot(t.x,t.y),1,1e-12);near(Math.atan2(t.y,t.x),Math.atan2(Math.sin(a),Math.cos(a)),1e-9);assert(t.pace>.6&&t.pace<.8)}
 assert.equal(thumb(0,-.7).pace,1);assert.equal(thumb(0,-3).pace,1);
 assert(swipe(60,16)>swipe(4,16)*1.5&&swipe(4,16)>0);

 // A stand-in for the layer: enough DOM to receive pointers.
 const el=(act,extra={})=>({dataset:act?{act}:{},style:{},classList:{set:new Set(),add(c){this.set.add(c)},remove(c){this.set.delete(c)}},closest(){return act?this:null},...extra});
 const pads={fire:el('fire'),Space:el('Space'),pause:el('pause')},glass=el(null),knob=el(null),stick=el(null,{firstElementChild:knob});
 const root=Object.assign(new EventTarget(),{ownerDocument:new EventTarget(),dataset:{},clientWidth:800,querySelector:()=>stick,getBoundingClientRect:()=>({left:0,top:0}),setPointerCapture(){}});
 globalThis.getComputedStyle=()=>({getPropertyValue:()=>'1'});
 const log=[];let playing=true,turn=[0,0];
 const c=touchControls(root,{look(x,y){turn[0]+=x;turn[1]+=y},press:k=>log.push('+'+k),release:k=>log.push('-'+k),fire:on=>log.push(on?'fire':'cease'),pause:()=>log.push('pause'),active:()=>playing});
 let now=0;
 const send=(type,id,x,y,target=glass)=>{const e=new Event(type,{cancelable:true});now+=16;
   for(const [k,v] of Object.entries({pointerId:id,clientX:x,clientY:y,pointerType:'touch',timeStamp:now,target}))Object.defineProperty(e,k,{value:v});root.dispatchEvent(e);return e};
 assert(send('pointerdown',1,150,300).defaultPrevented);send('pointermove',1,150,250);
 assert.deepEqual([c.state.x,c.state.y,c.state.pace],[0,-1,1]);
 // Fire with another finger, steer with it, and keep walking.
 send('pointerdown',2,700,300,pads.fire);send('pointermove',2,660,300,pads.fire);
 assert(c.state.firing&&turn[0]<-.2&&turn[1]===0&&c.state.pace===1);
 // A second finger on the left never steals the stick.
 send('pointerdown',3,60,120);send('pointermove',3,90,120);assert.deepEqual([c.state.x,c.state.y],[0,-1]);send('pointerup',3,90,120);
 send('pointerdown',4,760,200,pads.Space);send('pointerup',4,760,200,pads.Space);
 send('pointerup',2,660,300,pads.fire);send('lostpointercapture',2,660,300);
 assert.deepEqual(log,['fire','+Space','-Space','cease']);
 // Past the rim the base follows, so turning back answers within a few pixels.
 send('pointermove',1,150,40);send('pointermove',1,150,130);assert.equal(c.state.y,1);
 send('pointercancel',1,150,130);assert.equal(c.state.pace,0);
 // Paused: fingers do nothing. Clearing drops everything still on the glass.
 send('pointerdown',5,700,300,pads.fire);playing=false;c.clear();turn=[0,0];send('pointermove',5,600,300,pads.fire);send('pointerdown',6,100,100);
 assert(!c.state.firing&&!c.state.pace&&!turn[0]);assert.equal(pads.fire.classList.set.size,0);
 playing=true;log.length=0;send('pointerdown',7,780,20,pads.pause);assert.deepEqual(log,['pause']);

 // Rings: ammo or charge on the trigger, one arc per dash, written only when something changes.
 const rings=['ammo','dash0','dash1'].map(fill=>({dataset:{fill},n:0,setAttribute(k,v){this.v=parseFloat(v);this.n++}}));root.querySelectorAll=()=>rings;
 c.sync({weapon:0,ammo:12,charge:100,dashes:1.5});assert.deepEqual(rings.map(r=>r.v),[50,100,50]);
 c.sync({weapon:0,ammo:12,charge:80,dashes:1.5});assert.equal(rings[0].n,1);
 c.sync({weapon:1,ammo:12,charge:6,dashes:0});assert.deepEqual(rings.map(r=>r.v),[6,0,0]);assert.equal(root.dataset.low,1);

 // Aim help: only near a visible target, only while the player is acting, never past it.
 const s={p:{x:0,y:0,z:0},yaw:.05,pitch:0,lock:0},foe={dead:false,arrival:0,body:.7,center:{x:0,y:1.64,z:-10}};
 const aid=aimHelp(),run=(n,firing,steering)=>{let h;for(let i=0;i<n;i++){h=aid.update(1/60,s,[foe],firing,steering);s.yaw+=h.yaw;s.pitch+=h.pitch}return h};
 run(30,false,false);assert.equal(s.yaw,.05);assert(aid.slow<.8);
 s.yaw=.15;run(120,true,true);assert(s.yaw>0&&s.yaw<.12);
 blocked=true;s.yaw=.15;run(60,true,true);assert.equal(s.yaw,.15);assert(aid.slow>.99);blocked=false;
 foe.dead=true;run(60,true,true);assert.equal(s.yaw,.15);foe.dead=false;s.yaw=1;run(60,true,true);assert.equal(s.yaw,1);

 // Pacer against three machines. Frame time in ms for a given scale.
 const play=(machine,seconds=90)=>{let x=.8,changes=0;const p=pacer(v=>{x=v;changes++});for(let t=0;t<seconds*1000;){const ms=machine(x);p.frame(ms);t+=ms}return {x,changes,thrift:p.thrift}};
 const vsync=ms=>Math.max(1000/60,ms);
 let r=play(()=>1000/60);assert(r.x===1&&!r.thrift,'a fast phone reaches the full picture');
 r=play(x=>vsync(36*x*x));assert(r.x>.55&&r.x<.85&&r.changes<30,'a mid phone settles '+JSON.stringify(r));
 r=play(x=>vsync(120*x*x));assert(r.x===.5&&r.thrift,'a slow phone reaches the floor and drops smoothing');
 r=play(()=>1000/30,40);assert(r.x>=.65,'a 30 Hz power saver keeps its pixels '+JSON.stringify(r));
 { let x=.8;const p=pacer(v=>x=v);for(let i=0;i<4000;i++)p.frame(i%90?1000/60:200);assert.equal(x,1,'hitches are not a trend') }

 // Batches: visible copies first, every copy for shadows, original order on the way back.
 const slots=[],mesh={count:5,instanceMatrix:{},onBeforeShadow(){},onAfterShadow(){}},pack=packer(mesh,5,(slot,i)=>slots[slot]=i);
 pack.show(i=>i%2===1);assert.deepEqual([slots,mesh.count],[[1,3,0,2,4],2]);
 mesh.onBeforeShadow();assert.equal(mesh.count,5);mesh.onAfterShadow();assert.equal(mesh.count,2);
 pack.restore();assert.deepEqual([slots,mesh.count],[[0,1,2,3,4],5]);
 console.log('Thumb stick, multi-touch, aim help, resolution pacer and packed batches passed')
})().catch(e=>{console.error(e);process.exitCode=1});
