const {chromium}=require('playwright'),fs=require('fs');
fs.mkdirSync('work',{recursive:true});
(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true});
try{
const p=await b.newPage();
p.on('console',m=>console.log(m.text()));p.on('pageerror',e=>console.error(e));
const out=await p.evaluate(async(data)=>{
const {makeSound}=await import(data);
// The bank is made here and now. The other test covers the threads.
window.Worker=undefined;
// The order of the takes follows the clock. Hold it, so that every run hears the same ones.
Date.now=()=>20261229;
const rate=48000,duration=21;
const ctx=new OfflineAudioContext(2,duration*rate,rate);
const original=ctx.resume.bind(ctx);window.AudioContext=function(){ctx.resume=async()=>{};return ctx};
const s=makeSound(),cam={position:{x:0,y:1.62,z:0},quaternion:{x:0,y:0,z:0,w:1}};
const voice={x:-4,y:1.6,z:-1},bolt={x:0,y:1,z:-3};
s.volume(.84);s.start();ctx.resume=original;s.listener(cam,.02);
const events=new Map([
[2,['growl',voice]],[32,['shriek',{x:5,y:1,z:-1}]],
[68,['roar',{x:0,y:2,z:-5}]],[112,['shotgun']],[142,['shotgun']],
[173,['step']],[180,['step']],[187,['step']],[194,['step']],
[203,['jump']],[211,['dash']],[219,['land']],[228,['switch']],
[237,['plasma']],[239,['plasma']],[241,['plasma']],[243,['plasma']],[245,['plasma']],[247,['plasma']],[248,['hit']],[249,['plasma']],[250,['crit']],[251,['plasma']],[252,['gib',{x:3,y:0,z:-2}]],[257,['thud',{x:2,y:0,z:-2}]],
[272,['break',{x:-3,y:1,z:0}]],[296,['bolt',bolt]],[313,['hurt']],
[329,['roar',{x:48,y:3,z:-10}]],[342,['boom',{x:42,y:1,z:0}]],[365,['shotgun']],[368,['gib',{x:47,y:1,z:-2}]],
[396,['pickup']]
]);
const stops=[];
for(let i=1;i<duration*20;i++){
 const j=i;stops.push(ctx.suspend(i*.05).then(()=>{
 if(j>298&&j<312){bolt.x=(j-305);bolt.z=(j-303)*.79;}
 if(j>315&&j<330){cam.position.x=3.2*(j-315)}
 s.listener(cam,.05);
 s.weather(.76,j===105||j===293?1:0);
 const ev=events.get(j);if(ev)s.play(...ev);
 return ctx.resume()
 }))
}
const buf=await ctx.startRendering();
const l=buf.getChannelData(0),r=buf.getChannelData(1);
// Arrivals swell. Listen once the throat is open. Chest tones reach both ears alike, so the side is
// read above 400 Hz.
const logs=[];
for(let j of [.5,1.9,3.65,5.615,6.31,8.66,12,12.66,13.7,14.85,15.25,16.61,18.36,20.4]){
let pk=0,a=0,b=0,c=0,lp=0,ll=0,lr=0;
for(let i=(j*rate)|0;i<Math.floor((j+.18)*rate);i++){
 const x=(l[i]+r[i])/2;pk=Math.max(pk,Math.abs(l[i]),Math.abs(r[i]));ll+=.051*(l[i]-ll);lr+=.051*(r[i]-lr);a+=(l[i]-ll)**2;b+=(r[i]-lr)**2;
 lp+=.0163*(x-lp);c+=lp**2;
}
logs.push([j,pk.toFixed(3),Math.sqrt(a/(rate*.18)).toFixed(3),Math.sqrt(b/(rate*.18)).toFixed(3),Math.sqrt(c/(rate*.18)).toFixed(3)])
}
const pcm=new Int16Array(l.length*2);
for(let i=0;i<l.length;i++){pcm[2*i]=l[i]*32767;pcm[2*i+1]=r[i]*32767}
let base64='',bytes=new Uint8Array(pcm.buffer);
for(let i=0;i<bytes.length;i+=24000)base64+=btoa(String.fromCharCode(...bytes.subarray(i,i+24000)));
// Exercise gain changes on a running graph, including samples mixed while
// paused. This render is isolated from the combat recording above.
const probe=new OfflineAudioContext(2,rate*11.5,rate),resume=probe.resume.bind(probe);
window.AudioContext=function(){probe.resume=async()=>{};return probe};
const sound=makeSound();
sound.mix(0,1);sound.volume(1);sound.weather(1,0);sound.start();probe.resume=resume;
cam.position.x=0;sound.listener(cam,.016);
for(const [time,action] of [
 [.82,()=>{cam.position.x=30;sound.listener(cam,.1)}],
 [1.74,()=>{cam.position.x=0;sound.listener(cam,.1);sound.mix(0,0)}],
 [2.05,()=>sound.play('shotgun')],
 [2.53,()=>sound.mix(1,0)],
 [2.73,()=>sound.play('shotgun')],
 [3.42,()=>sound.volume(0)],
 [3.61,()=>sound.play('shotgun')],
 [4.23,()=>{sound.mix(0,1);sound.weather(0,0);sound.volume(1)}],
 [5.1,()=>sound.weather(0,1)],
 [5.23,()=>sound.weather(0,0)],
 [7.92,()=>sound.pause(true)],
 [8.64,()=>{sound.mix(1,1);sound.preview('sfx')}],
 [9.4,()=>sound.preview('ambience')],
 [10.62,()=>{sound.weather(.52,0);sound.pause(false)}]
])probe.suspend(time).then(()=>{action();return probe.resume()});
const signal=await probe.startRendering(),left=signal.getChannelData(0),right=signal.getChannelData(1);
const profile={};
for(const [name,t0,t1] of [
 ['rain',.39,.8],['shelter',1.3,1.7],['busesOff',2.09,2.43],['sfx',2.75,2.89],
 ['zeroVolume',3.76,4.13],['industry',4.86,5.09],['thunder',5.52,7.88],['paused',8.36,8.62],
 ['previewSFX',8.67,8.91],['previewAir',9.44,10.19],['resumed',11,11.48]
]){
 let energy=0,top=0,peak=0;
 for(let i=t0*rate|0;i<t1*rate;i++){
   const x=left[i],y=right[i];
   energy+=x*x+y*y;top+=(x-left[i-1])**2+(y-right[i-1])**2;peak=Math.max(peak,Math.abs(x),Math.abs(y))
 }
 profile[name]={rms:Math.sqrt(energy/(2*rate*(t1-t0))),treble:Math.sqrt(top/(2*rate*(t1-t0))),peak}
}
return {logs,base64,profile}
},'data:text/javascript;base64,'+fs.readFileSync('sound.js').toString('base64'));
console.log('time | peak | left RMS | right RMS | low-pass RMS');console.log(out.logs);
const pcm=Buffer.from(out.base64,'base64'),h=Buffer.alloc(44);
h.write('RIFF');h.writeUInt32LE(36+pcm.length,4);h.write('WAVEfmt ',8);
h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(2,22);
h.writeUInt32LE(48000,24);h.writeUInt32LE(192000,28);h.writeUInt16LE(4,32);
h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);
fs.writeFileSync('work/foley.wav',Buffer.concat([h,pcm]));
const a=out.logs[0],b0=out.logs[1];
if(+a[2]<1.3*a[3]||+b0[3]<1.3*b0[2]||+out.logs[3][4]<.1)throw Error('Stereo or impact band regression');
console.log('Live controls',JSON.stringify(out.profile,(key,v)=>typeof v==='number'?+v.toFixed(5):v));
const v=out.profile;
if(!Object.values(v).every(s=>Number.isFinite(s.rms)&&s.peak<=1))throw Error('Nonfinite PCM or peak overflow');
if(v.busesOff.peak>1e-4||v.zeroVolume.peak>1e-4||v.paused.peak>1e-4)throw Error('Mix bus leakage');
if(v.rain.treble<1.35*v.shelter.treble||v.rain.treble<1.35*v.industry.treble||v.thunder.peak<1.5*v.industry.peak)throw Error('Weather or shelter regression');
if(v.sfx.peak<.45||v.previewSFX.rms<.01||v.previewAir.rms<.01||v.resumed.rms<.01)throw Error('Gain recovery regression');
}finally{await b.close()}
})().catch(e=>{console.error(e.toString());process.exitCode=1})
