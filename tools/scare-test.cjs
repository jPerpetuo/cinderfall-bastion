// The scares on a fake audio clock: how often they come, from where, and what makes them stop.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async function checkScares(){
 let src=fs.readFileSync(path.join(__dirname,'..','sound.js'),'utf8').replace(/\r\n/g,'\n');
 const swap=(a,b)=>{assert.equal(src.split(a).length,2,a);src=src.replace(a,()=>b)};
 // Names and lengths are all that matters here, so no clip is synthesized.
 swap('const samples=new Float32Array(Math.ceil(duration*rate));','clips.set(id,{name:id,duration});return;const samples=[];');
 swap('return {start,volume,pause,','return {emitters,start,volume,pause,');
 const {makeSound}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
 let clock=0;const running=new Set(),started=[];
 const param=v=>({value:v,setTargetAtTime(x){this.value=x},setValueAtTime(x){this.value=x},linearRampToValueAtTime(x){this.value=x},cancelScheduledValues(){}});
 const node=()=>({...Object.fromEntries(['frequency','Q','delayTime','pan','threshold','knee','ratio','attack','release'].map(k=>[k,param(0)])),gain:param(1),playbackRate:param(1),
  connect(){},disconnect(){},start(t=clock){if(this.loop)return;this.from=Math.max(t,clock);this.to=this.from+this.buffer.duration;running.add(this);started.push(this)},stop(t){this.to=Math.min(this.to,t)}});
 class Sound{constructor({numberOfChannels:n=1,length,sampleRate}){const c=Array.from({length:n},()=>new Float32Array(length));Object.assign(this,{length,sampleRate,duration:length/sampleRate,getChannelData:i=>c[i]})}}
 class Audio_{constructor(){this.sampleRate=8000;this.destination=node()}get currentTime(){return clock}resume(){return Promise.resolve()}createBuffer(n,length,sampleRate){return new Sound({numberOfChannels:n,length,sampleRate})}}
 for(const k of ['Gain','DynamicsCompressor','WaveShaper','BiquadFilter','Convolver','BufferSource','StereoPanner','Delay','ChannelMerger'])Audio_.prototype['create'+k]=node;
 const kept=['window','AudioBuffer','Worker'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
 Object.defineProperty(globalThis,'window',{value:{AudioContext:Audio_},configurable:true,writable:true});
 Object.defineProperty(globalThis,'AudioBuffer',{value:Sound,configurable:true,writable:true});
 Object.defineProperty(globalThis,'Worker',{value:undefined,configurable:true,writable:true});
 try{
  const scares=['tread','nape','vent','hiss','ram','claw','cutoff','radio','loose','above'],name=n=>n.buffer.name?.split('~')[0];
  const cam={position:{x:0,y:1.64,z:0},quaternion:{x:0,y:0,z:0,w:1}};let yaw=0;
  // A closed room with a floor above it, or the open yard.
  let indoors=true;const place=()=>indoors?{theme:'store',y:0,head:8.2}:{theme:'yard',y:0,head:0};
  function open(air=.7){running.clear();started.length=0;const snd=makeSound([],false,{place});snd.mix(.8,air);snd.volume(.78);snd.start();snd.pause(false);return snd}
  // Plays on, and returns what began: its name, when, and how far off the view it stood in degrees.
  function run(snd,seconds,each=()=>{}){
   const out=[];
   for(let i=0;i<seconds*60;i++){
    each(i/60);cam.quaternion.y=Math.sin(yaw/2);cam.quaternion.w=Math.cos(yaw/2);started.length=0;snd.listener(cam,1/60);
    for(const n of started){
     const e=[...snd.emitters].find(e=>e.source===n),x=e?e.point.x-cam.position.x:0,z=e?e.point.z-cam.position.z:0;
     out.push({id:name(n),n,t:clock,up:e?e.point.y:0,off:e?Math.abs(Math.acos(Math.max(-1,Math.min(1,(-x*Math.sin(yaw)-z*Math.cos(yaw))/(Math.hypot(x,z)||1)))))*180/Math.PI:0})
    }
    clock+=1/60;for(const n of running)if(clock>=n.to){running.delete(n);n.onended?.()}
   }
   return out
  }
  const only=list=>list.filter(r=>scares.includes(r.id)),begins=list=>only(list).filter((r,i,a)=>!i||r.t-a[i-1].t>(r.id==='above'&&a[i-1].id==='above'?6:3));
  // Standing in an empty room: now and then, never two in a hurry, never in plain view, and each one gets its turn.
  let snd=open();const idle=run(snd,600),first=begins(idle);
  assert(first.length>=20&&first.length<=43,'scares in ten minutes '+first.length);assert(first[0].t>10,'too early');
  for(let i=1;i<first.length;i++)assert(first[i].t-first[i-1].t>10,'too close');
  // The last step overhead is followed by silence, not by the next scare.
  only(idle).forEach((r,i,a)=>{if(i&&r.id!==a[i-1].id)assert(r.t-a[i-1].t>5,a[i-1].id+' ran into '+r.id)});
  for(const r of first)if(r.id==='above')assert(r.up>8.2,'a step below the ceiling');else assert(r.off>45,r.id+' began in view at '+r.off);
  for(const id of scares)assert(idle.some(r=>r.id===id),'never heard '+id);
  // Nobody walks over the open yard.
  indoors=false;snd=open();assert(!run(snd,400).some(r=>r.id==='above'),'steps in the sky');indoors=true;snd=open();
  // Whoever turns round finds nothing, and hears nothing more.
  for(const id of ['tread','nape','claw']){
   let hit=null;for(let i=0;i<90000&&!hit;i++)hit=run(snd,1/60).find(r=>r.id===id);assert(hit,id);
   const back=yaw+Math.PI;run(snd,.4,()=>{yaw=Math.min(back,yaw+.2)});yaw=back;const after=clock;
   assert(!run(snd,5).some(r=>r.id===id),id+' went on');assert(id==='tread'||hit.n.to<after+.6,id+' was not cut short')
  }
  // A fight leaves no room for them, and one that is under way gives in.
  const foe={x:5,y:0,z:5},brawl=run(snd,120,t=>{if(t%1.5<1/60)snd.creature('reaper','wind',foe,'sweep')});assert.equal(only(brawl).length,0,'scared in a fight');
  // The place itself is silent too while something hunts.
  assert(!brawl.some(r=>['fan','gust','settle','chain','creak','howl','sheet','drag','wail','knock'].includes(r.id)),'the building spoke over a fight');
  // Between two rooms: what waits in the next one is heard before it is seen,
  // in a straight sprint as well as at a jog, and in time to be noticed.
  for(const speed of [9.35,7])  for(const [kind,from,to] of [['hound',0,62],['seer',62,0],['weaver',0,-62],['titan',-62,0]]){
   cam.position.x=from;yaw=from<to?-Math.PI/2:Math.PI/2;snd.creature('reaper','death',foe,'');snd.omen(kind,to);
   const arrive=clock+1.2+62/speed,way=run(snd,1.2+62/speed,t=>{cam.position.x=from+Math.sign(to-from)*Math.min(62,Math.max(0,t-1.2)*speed)});
   const calls=way.filter(r=>r.id===kind+'/idle'||r.id===kind+'/wind');
   assert.equal(calls.length,1,kind+' was not heard');assert(calls[0].t<arrive-2,kind+' was heard too late');snd.play('tear',{x:to,y:1,z:5});run(snd,30)
  }
  snd=open(0);cam.position.x=0;assert.equal(only(run(snd,120)).length,0,'heard with the ambience off');
  console.log('Scares passed: '+first.length+' in ten quiet minutes, none in view, none in a fight')
 }finally{for(const [k,d] of kept)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k]}
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1});
