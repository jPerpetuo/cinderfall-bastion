// Exercises the same synthesis and Web Audio routing as the offline file.
// The export below exists in the test module only. No audio assets are read.
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const audio=fs.readFileSync('sound.js','utf8').replace('return {start,volume,pause,',
 'return {diagnostics:{clips,take,calls,gestures,emitters,active,absorption,actors,get pending(){return hands.size>0},get left(){return left.length},get yard(){return gameplay?gameplay.gain.value:-1}},start,volume,pause,');
fs.mkdirSync('work',{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:process.env.QA_BROWSER||'chrome',headless:true});
 try{
   const p=await browser.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('console',m=>{if(m.type()!=='log')errors.push(m.text())});
   const result=await p.evaluate(async ({source,noWorker})=>{
     if(noWorker)window.Worker=undefined;
     const {makeSound}=await import(source);
     const check=(ok,what)=>{if(!ok)throw Error(what)};
     if(noWorker){
       // A menu button wakes the audio and nothing else.
       const menu=makeSound([]);menu.ui('uiMove');check(menu.diagnostics.yard===-1,'Sound before the first press');
       menu.ui('uiPress');check(menu.diagnostics.yard===0,'The yard plays behind the menu');
     }else{
       // A run started before the bank is ready gets its sound as soon as it is.
       const early=makeSound([]);early.start();check(early.diagnostics.pending&&early.diagnostics.yard===-1,'Bank ready too soon to test');
       for(let i=0;i<900&&early.diagnostics.pending;i++)await new Promise(done=>setTimeout(done,20));
       check(early.diagnostics.yard===1,'Early start lost its sound');
       early.play('hit');check(early.diagnostics.active.size===1,'Early start is silent');
     }
     const rate=32000,seconds=33,ctx=new OfflineAudioContext(2,rate*seconds,rate);
     const resume=ctx.resume.bind(ctx);
     window.AudioContext=function(){ctx.resume=async()=>{};return ctx};
     const cam={position:{x:0,y:1.6,z:0},quaternion:{x:0,y:0,z:0,w:1}};
     const start=performance.now(),snd=makeSound([[5,-4,1,1,2.7]]);
     const background=snd.diagnostics.pending;
     if(background===noWorker)throw Error('Unexpected worker status');
     while(snd.diagnostics.pending&&performance.now()-start<15000)await new Promise(done=>setTimeout(done,20));
     if(background&&snd.diagnostics.left)throw Error('Background bank generation failed');
     const readyMs=performance.now()-start;
     snd.mix(1,0);snd.volume(.78);snd.start();ctx.resume=resume;snd.listener(cam);
     const startMs=performance.now()-start-readyMs;
     const {clips,take,emitters,active,absorption}=snd.diagnostics;
     const kinds=['reaper','seer','titan','hound','weaver'],cues=['spawn','idle','step','wind','strike','pain','stagger','death','guard'];
     // The Seer flies and has no footfall. The cannon only warns: its shot is a sound of its own.
     const count=key=>{let n=0;while(clips.has(n?key+'~'+n:key))n++;return n};
     const keys=kinds.flatMap(kind=>cues.map(cue=>kind+'/'+cue)).filter(key=>key!=='seer/step')
       .concat(['sweep','leap','charge','volley','hex','slam','sunder','guard'].flatMap(action=>[action+':wind',action+':strike']),'cannon:wind')
       .map(key=>[key,count(key)]);
     const traits={},hashes=new Set();
     let samples=0,minimum=1,maximum=0,lowest=1,highest=0;
     for(const [key,n] of keys){
       check(n>2,'Too few takes '+key);
       const rms=[],bass=[],air=[];
       for(let j=0;j<n;j++){
         const buffer=clips.get(j?key+'~'+j:key);
         check(!!buffer,'Missing '+key+j);
         const data=buffer.getChannelData(0);
         let peak=0,power=0,sub=0,top=0,low=0,prev=0,hash=0;
         for(const value of data){
           peak=Math.max(peak,Math.abs(value));power+=value*value;
           low+=.026*(value-low);sub+=low*low;top+=(value-prev)**2;prev=value;
           hash=Math.imul(hash,31)+(value*32767|0)|0;
         }
         check(!hashes.has(hash),'Duplicate PCM '+key+j);hashes.add(hash);
         check(peak>0&&peak<=1&&Number.isFinite(power),'Invalid PCM '+key+j);
         const energy=Math.sqrt(power/data.length);
         check(energy>.014,'Low output level '+key+j);
         minimum=Math.min(minimum,peak);maximum=Math.max(maximum,peak);
         lowest=Math.min(lowest,energy);highest=Math.max(highest,energy);
         samples+=data.length;
         rms.push(energy);bass.push(Math.sqrt(sub/power));air.push(Math.sqrt(top/power));
       }
       const mean=values=>+(values.reduce((a,b)=>a+b)/n).toFixed(3);
       traits[key]={rms:mean(rms),bass:mean(bass),air:mean(air)};
       let last='';
       for(let bag=0;bag<4;bag++){
         const heard=new Set();
         for(let i=0;i<n;i++){
           const clip=take(key);
           check(!heard.has(clip)&&clip!==last&&clips.has(clip),'Bad shuffle '+key);
           heard.add(clip);last=clip;
         }
       }
     }
     check(!absorption(0,1.6,0,62,0,0),'Center passage blocked');
     check(!absorption(0,1.6,16,62,0,0),'Side passage blocked');
     check(absorption(0,1.6,-8,62,0,0)>.95,'Wall leakage');
     check(!absorption(38,1.6,-16,0,0,32),'Cross passage blocked');
     check(absorption(0,1.6,0,10,0,-8)>.3,'No cover');
     check(!absorption(0,4,0,10,0,-8),'Raised path blocked');
     const pos=[{x:-6,y:0,z:-1},{x:6,y:.65,z:-1},{x:0,y:0,z:-7}];
     const timeline=new Map();
     const at=(t,fn)=>{
       const quantum=Math.round(t*rate/128);
       if(!timeline.has(quantum))timeline.set(quantum,[]);
       timeline.get(quantum).push(fn)
     };
     const cue=(t,id,name,action)=>at(t,()=>snd.creature(kinds[id],name,pos[id],action));
     // Render three isolated spatial references after validating all five clip banks.
     for(let i=0;i<3;i++){
       const t=i*9+.04,first=['sweep','volley','slam'][i],second=['charge','hex','leap'][i];
       cue(t,i,'spawn');cue(t+1.74,i,'idle');
       cue(t+2.41,i,'step');cue(t+2.84,i,'step');
       cue(t+3.24,i,'wind',first);cue(t+3.24+[.5,.65,1.12][i],i,'strike',first);
       cue(t+4.85,i,'guard','guard');cue(t+5.11,i,'guard','guard');cue(t+5.43,i,'pain');
       cue(t+5.88,i,'wind',second);cue(t+6.29,i,'stagger');cue(t+7.03,i,'death');
     }
     let peakEmitters=0;
     for(let i=1;i<27*20;i++)at(i/20,()=>{
       snd.listener(cam,.05);peakEmitters=Math.max(peakEmitters,emitters.size)
     });
     const direct=[];
     at(27.46,()=>{
       for(const [x,z] of [[4,0],[16,0],[62,0],[62,-8]]){
         cam.position.z=z;snd.listener(cam,.05);
         snd.creature('titan','spawn',{x,y:0,z});
         const e=[...emitters].at(-1);
         direct.push({x,z,gain:e.direct.gain.value,wet:e.send.gain.value,cutoff:e.shade.frequency.value});
       }
     });
     let stopped=false;
     at(29.7,()=>{snd.creature('reaper','wind',pos[0],'charge')});
     at(29.87,()=>{
       const before=active.size;snd.creature('reaper','wind',pos[0],'charge');
       stopped=active.size===before;snd.creature('reaper','death',pos[0])
     });
     for(const [q,funcs] of timeline)ctx.suspend(q*128/rate).then(()=>{
       for(const fn of funcs)fn();
       return ctx.resume()
     });
     const buf=await ctx.startRendering();
     const left=buf.getChannelData(0),right=buf.getChannelData(1);
     const windowAt=(time,duration)=>{
       let l=0,r=0,peak=0;
       for(let i=time*rate|0;i<(time+duration)*rate;i++){
         l+=left[i]**2;r+=right[i]**2;peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]))
       }
       return {left:Math.sqrt(l/(duration*rate)),right:Math.sqrt(r/(duration*rate)),peak}
     };
     const mix=windowAt(0,seconds),pan=[windowAt(.08,.42),windowAt(9.08,.42),windowAt(18.08,.42)];
     const raw=new Int16Array(left.length*2);
     for(let i=0;i<left.length;i++){raw[2*i]=Math.round(left[i]*32767);raw[2*i+1]=Math.round(right[i]*32767)}
     const bytes=new Uint8Array(raw.buffer);let pcm='';
     for(let i=0;i<bytes.length;i+=24000)pcm+=btoa(String.fromCharCode(...bytes.subarray(i,i+24000)));
     return {background,readyMs,startMs,count:hashes.size,samples,rate,minimum,maximum,lowest,highest,traits,peakEmitters,stopped,direct,pan,mix,pcm};
   },{source:'data:text/javascript;base64,'+Buffer.from(audio).toString('base64'),noWorker:process.argv.includes('--fallback')});
   const {pcm,traits,...stats}=result;
   fs.writeFileSync('work/enemy-audio.json',JSON.stringify({...stats,traits},null,2));
   const bytes=Buffer.from(pcm,'base64'),h=Buffer.alloc(44);
   h.write('RIFF');h.writeUInt32LE(36+bytes.length,4);h.write('WAVEfmt ',8);
   h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(2,22);
   h.writeUInt32LE(stats.rate,24);h.writeUInt32LE(stats.rate*4,28);h.writeUInt16LE(4,32);h.writeUInt16LE(16,34);
   h.write('data',36);h.writeUInt32LE(bytes.length,40);
   fs.writeFileSync('work/enemy-audio.wav',Buffer.concat([h,bytes]));
   console.log(stats);
   assert.deepEqual(errors,[]);
   const [a,b,c,d]=stats.direct;
   assert(stats.count>240&&stats.stopped);
   assert(a.gain>b.gain&&b.gain>c.gain&&c.gain>3*d.gain&&c.cutoff>1.7*d.cutoff);
   assert(c.wet/c.gain>2*a.wet/a.gain&&stats.mix.peak<=1);
   assert(stats.pan[0].left>1.3*stats.pan[0].right&&stats.pan[1].right>1.3*stats.pan[1].left);
   assert(traits['titan/spawn'].bass>traits['seer/spawn'].bass);
   console.log('Verified unique clips, shuffle, spatial falloff, cover, attack cooldown, stereo delivery and levels.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
