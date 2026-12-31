// Procedural weapon foley, creatures and foundry acoustics. All samples, including the
// room impulse and turbine loops, are synthesized in memory on first use.
export function makeSound(cover=[],baking=false,plan={}){
  // lean: fewer takes, for phones. share and crew: which part of the bank this thread makes.
  // wall: tells whether a spot of the drawn map is solid, for what is heard through it.
  // place: the room over a spot, with its theme, floor and headroom. hums: what still runs, and where.
  const {lean=false,share=0,crew=1,wall=null,place=null,hums=[]}=plan;
  let ctx,master,bus,room,vault,background,muted=false,level=.78,failed=false;
  let gameplay,fxBus,airBus,uiBus,skyTone,downpour,previewNode,previewLevel;
  let fxLevel=1,airLevel=1,precipitation=0,covered=0,lastFlash=0,nextPeal=0;
  let previousRain=-1,previousRoof=-1,previewType='',previewAt=-1;
  let lastAmbient=0,stepSide=1,space=0,bedClock=0,oldZone=-1;
  const head={x:0,y:1.64,z:15,fx:0,fy:0,fz:-1,rx:1,ry:0,rz:0};
  const emitters=new Set();
  const cap=(v,lo=0,hi=1)=>Math.max(lo,Math.min(v,hi));
  const sin=Math.sin;
  let seed=441247821;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const white=()=>rand()*2-1;
  const clips=new Map(),active=new Set(),last=new Map();
  const tau=2*Math.PI,rate=32000;
  // A smooth line through pairs of position and value.
  const path=(...k)=>p=>{
    let i=2;while(i<k.length-2&&p>k[i])i+=2;
    const u=cap((p-k[i-2])/(k[i]-k[i-2]||1));return k[i-1]+(k[i+1]-k[i-1])*u*u*(3-2*u)
  };
  // One pole, and a narrow band that leaves its own pitch as loud as it came.
  const soft=(f,hz=rate)=>{const a=1-Math.exp(-tau*f/hz);let x=0;return v=>x+=a*(v-x)};
  const tuned=(f,q,hz=rate)=>{
    const k=Math.exp(-Math.PI*f/(q*hz)),w=tau*f/hz,c=2*k*Math.cos(w),g=(1-k)*Math.sqrt(1-2*k*Math.cos(2*w)+k*k);let x=0,y=0;
    return v=>{const s=c*x-k*k*y+g*v;y=x;x=s;return s}
  };
  // The worker only needs a writable array per channel. Web Audio nodes
  // and the user-gesture AudioContext stay on the main thread.
  function sampleBuffer(length,count=1,sampleRate=rate){
    if(!baking)return new AudioBuffer({numberOfChannels:count,length,sampleRate});
    const channels=Array.from({length:count},()=>new Float32Array(length));
    return {channels,sampleRate,getChannelData(i){return channels[i]}}
  }
  const dark=new Set(['creak','drag','wail','knock','howl','hammer','wave','clear','mend','tremor','airway','pulse','thunder','gateOpen','gateStop','uiStart','tread','nape','ram','cutoff','radio','bang','engine','above',
    ...['spawn','idle','wind','strike','pain','stagger','death','guard'].map(cue=>'titan/'+cue)]);
  // key moves every pitch of a take. loose shifts the balance between its layers.
  function synth(id,duration,peak,compose,key=1,loose=0){
    const samples=new Float32Array(Math.ceil(duration*rate));
    const lean_=()=>1+loose*white();
    function layer(offset,len,fn){
      let start=Math.round(offset*rate),end=Math.min(samples.length,start+Math.round(len*rate));
      for(let i=start;i<end;i++){
        const t=(i-start)/rate;
        samples[i]+=fn(t,t/len)*Math.min(1,(end-i)/96);
      }
    }
    // Damped modes with an exponential pitch envelope. A short second
    // oscillator modulates the initial impact for metallic inharmonicity.
    function ring(offset,len,hz,end,gain,drop=10,loss=6,fm=0,ratio=1.731){
      let phase=0,env=gain*lean_();
      hz*=key;end*=key;
      const decay=Math.exp(-loss/(len*rate)), glide=Math.exp(-drop/(len*rate));
      let bend=hz-end;
      layer(offset,len,t=>{
        phase+=tau*(end+bend)/rate;bend*=glide;
        env*=decay;
        return Math.sin(phase+fm*Math.sin(phase*ratio)*Math.exp(-8*t/len))*env;
      });
    }
    // A swept band of turbulent noise using cascaded stable one-poles.
    function burst(offset,len,lo,hi,gain,loss=6,attack=.001,fall=0){
      let bass=0,top=0,prev=0,env=gain*lean_();
      const low=1-Math.exp(-tau*lo*key/rate), high=1-Math.exp(-tau*hi*key/rate);
      const decay=Math.exp(-loss/(len*rate));
      layer(offset,len,(t,p)=>{
        const a=high*(1-fall*p);
        top+=a*(white()-top);prev+=a*(top-prev);bass+=low*(prev-bass);
        env*=decay;
        return (prev-bass)*env*Math.min(1,t/attack);
      });
    }
    function latch(time,gain,tune=1){
      burst(time,.044,700,11700,.8*gain,7,.00015);
      burst(time+.006,.066,180,3600,.66*gain);
      for(const [f,d,g] of [[398,.088,.28],[976,.125,.14],[2718,.097,.13],[4571,.168,.055]]){
        ring(time,d,f*tune*1.08,f*tune,g*gain,16,5,.8);
      }
    }
    function thud(time,gain,tune=1){
      ring(time,.23,230*tune,59*tune,gain,20,5,1.2);
      burst(time,.23,65,820,2*gain,6,.0006,.72);
    }
    // The pressure front of anything that goes off.
    const shock=(time,gain,width)=>layer(time,width*12,x=>{const u=x/width;return gain*(1-u)*Math.exp(-u)});
    // What the walls of the works send back: a dark wash and a few slaps, each one duller.
    function tail(at,len,gain,slaps=4,first=.07){
      let a=0,b=0,c=0,t=at+first*(.8+.4*rand());
      layer(at,len,(x,p)=>{
        const w=.42*Math.exp(-p*5)+.03;
        a+=w*(white()-a);b+=w*(a-b);c+=.012*(b-c);
        return (b-c)*1.9*gain*Math.min(1,x/.03)*Math.exp(-p*4.6)
      });
      for(let j=0;j<slaps;j++){
        const v=gain*.62*.62**j;
        burst(t,.16,160,3600/(1+j*.5),v*1.6,5,.0015,.7);ring(t,.14,210,84,v*.4,9,6,1.1);
        t+=.06+.09*rand()
      }
    }
    // Rubbing. Irregular slips strike a set of modes: strained steel, a gate on its rail. Steel keeps
    // its pitch. Bend moves it, for tendon and horn, which are never the same tension twice.
    function bow(at,len,slips,modes,loud,gain,grit=.6,bend=null){
      const set=modes.map(([f,d,g])=>{
        const r=Math.exp(-6.9/(d*rate));
        const w=tau*Math.min(f*key*(1+.03*white()),9000)/rate;
        return {w,r,k:2*r*Math.cos(w),rr:r*r,g:g*(1-r)*18,x:0,y:0}
      });
      let phase=rand(),push=0,hz=0,swell=0,tick=0;
      layer(at,len,(t,p)=>{
        if(!(tick++&31)){hz=slips(p);swell=loud(p);if(bend){const b=bend(p)*(1+.05*white());for(const m of set)m.k=2*m.r*Math.cos(m.w*b)}}
        phase+=hz/rate;
        if(phase>=1){phase-=1+grit*(rand()-.5);push=.5+.8*rand()}
        const d=push*white()+push*.7;push*=.82;
        let s=0;
        for(const m of set){const y=m.k*m.x-m.rr*m.y+d*m.g;m.y=m.x;m.x=y;s+=y}
        return s*swell*gain
      })
    }
    // Horn and shell: a rattle of dry ticks that speeds up or slows down.
    function chitter(at,len,from,to,gain,hz=2400){
      for(let t=0;t<len;){
        const f=hz*(.78+.5*rand());
        ring(at+t,.018+.014*rand(),f*1.25,f,gain*(.4+.7*rand()),10,6,.9,1.47);
        burst(at+t,.007,1900,9600,gain*1.3,5,.0002);
        t+=(.6+.8*rand())/(from+(to-from)*t/len)
      }
    }
    // Spit and membranes.
    function wet(at,len,n,gain){
      for(let i=0;i<n;i++){
        const p=rand(),t=at+p*len,v=gain*(.5+.7*rand())*(1-.5*p);
        burst(t,.02+rand()*.05,340,4600,v,6,.0003,.7);
        ring(t,.02+rand()*.045,300+rand()*800,90+rand()*160,.36*v,7,5,1.1)
      }
    }
    const snap=(t,v)=>{burst(t,.016,900,8200,4*v,5,.00012,.5);ring(t,.034,860-200*rand(),310,.9*v,9,6,1.4,1)};
    // Reflections inside a hollow body, and distance.
    function comb(ms,feed,blend){
      const d=Math.round(ms*rate/1000);let dull=0;
      const line=new Float32Array(samples.length);
      for(let i=0;i<samples.length;i++){
        const back=i>=d?line[i-d]:0;dull+=.45*(back-dull);
        line[i]=samples[i]+feed*dull;samples[i]+=blend*dull
      }
    }
    function dull(hz){const a=1-Math.exp(-tau*hz/rate);let x=0,y=0;for(let i=0;i<samples.length;i++){x+=a*(samples[i]-x);y+=a*(x-y);samples[i]=y}}
    compose({layer,ring,burst,latch,thud,shock,tail,bow,chitter,wet,snap,comb,dull});
    // Soft saturation keeps the leading crack while thickening low modes.
    let high=1e-6,dc=0;
    for(let i=0;i<samples.length;i++){
      dc+=.00285*(samples[i]-dc);
      const s=Math.tanh(samples[i]-dc)*Math.min(1,i/8,(samples.length-i)/176);
      samples[i]=s;high=Math.max(high,Math.abs(s));
    }
    // Keep nothing that cannot be heard: the silence at the end, and the top octave of dark sounds.
    let end=samples.length;while(end>400&&Math.abs(samples[end-1])<high*.0016)end--;
    const half=dark.has(id.split('~')[0]),buffer=sampleBuffer(half?end>>1:end,1,half?rate/2:rate),out=buffer.getChannelData(0),gain=peak/high;
    const at=i=>samples[Math.max(0,Math.min(end-1,i))];
    for(let i=0;i<out.length;i++){
      const j=2*i;
      out[i]=gain*(half?.5*at(j)+.3*(at(j-1)+at(j+1))-.05*(at(j-3)+at(j+3)):samples[i])*Math.min(1,(out.length-i)/120)
    }
    clips.set(id,buffer);
  }
  // One job per clip. Each has a seed of its own, so a clip is the same whichever thread makes it.
  // Takes are named id, id~1, id~2 and so on.
  const jobs=[],spread=[0,-1,1,-.5,.6,-1.5,1.4];
  function make(id,takes,duration,peak,compose,vary=.05,loose=.3){
    for(let i=0,n=lean?Math.min(takes,3):takes;i<n;i++)jobs.push(()=>
      synth(i?id+'~'+i:id,typeof duration==='function'?duration(i):duration,peak,parts=>compose(parts,i),1+vary*spread[i],i?loose:0))
  }
  // Five throats. hz: how fast the folds beat. size: length of the tract, high is short. grit and fry:
  // how hard and how often the false folds choke it. The rest places the voice in the room.
  const beasts={
    hound: {hz:94,size:1.16,grit:.74,fry:46,rough:.1,sub:.2,wave:7.4,chest:.14,press:1.3,air:.5,lift:1.1,ref:7.2,pace:.86,tune:1.14},
    weaver:{hz:128,size:1.5,grit:.55,fry:71,rough:.2,sub:.5,wave:12,chest:.06,press:1.1,air:1.1,lift:1.37,ref:7.8,pace:1.05,tune:1.2},
    reaper:{hz:66,size:.86,grit:.82,fry:27,rough:.13,sub:.42,wave:4.6,chest:.24,press:1.45,air:.5,lift:1.91,ref:7.8,pace:1,tune:1},
    seer:  {hz:172,size:1.22,grit:.16,fry:17,rough:.035,sub:.08,wave:3.1,chest:.10,press:1,air:.9,lift:1.28,ref:8.8,pace:1.16,tune:.92},
    titan: {hz:41,size:.6,grit:.62,fry:15,rough:.08,sub:.3,wave:3.4,chest:.24,press:2.3,air:.7,lift:3.16,ref:11.5,pace:1.3,tune:.72}
  };
  // Takes, seconds and peak level.
  const calls={
    spawn:[3,1.42,.80],idle:[5,1.25,.27],step:[6,.42,.40],wind:[5,.78,.68],
    strike:[4,.56,.70],pain:[5,.44,.50],stagger:[4,.98,.70],death:[3,1.66,.80],guard:[3,.50,.50]
  };
  // How one breath can go. hz is a multiple of the resting pitch, open the jaw, loud the push.
  // No two takes of a cue share a contour. That is what keeps them from sounding like one recording.
  const shapes={
    spawn:[
      {hz:[0,.7,.22,1.6,.6,1.25,1,.5],open:[0,.1,.2,1,.7,.8,1,.1],loud:[0,0,.07,.8,.3,1,.78,.6,1,0]},
      {hz:[0,1,.28,.75,.42,1.9,.8,1.4,1,.6],open:[0,.3,.3,.1,.5,1,.85,.7,1,0],loud:[0,0,.1,.6,.32,.22,.46,1,.82,.7,1,0]},
      {hz:[0,.5,.6,.9,.86,1.7,1,1],open:[0,.05,.55,.4,.86,1,1,.2],loud:[0,0,.4,.38,.82,1,.94,.7,1,0]}],
    idle:[
      {voice:.04,hz:[0,.8,1,.6],open:[0,.35,.4,.5,1,.2],loud:[0,0,.28,.55,.5,.06,.7,.8,1,0]},
      {voice:.30,hz:[0,.7,1,.5],open:[0,.18,1,.08],loud:[0,0,.2,.8,1,0]},
      {voice:0,hz:[0,1,1,1],open:[0,.7,1,.6],loud:[0,0,.06,1,.17,.04,.3,.03,.36,.85,.5,.05,1,0]},
      {voice:.62,hz:[0,.55,.45,.8,1,.5],open:[0,.02,.5,.07,1,.02],loud:[0,0,.35,.7,.7,.5,1,0]},
      {voice:.12,hz:[0,.6,1,.45],open:[0,.5,.3,.7,1,.1],loud:[0,0,.12,.7,.4,.5,1,0]}],
    wind:[
      {hz:[0,.7,.7,1.2,1,1.7],open:[0,.05,.6,.35,1,1],loud:[0,0,.3,.4,.93,1,1,0]},
      {voice:.05,hz:[0,1,1,1.4],open:[0,.9,.8,.5,1,.2],loud:[0,0,.7,.7,.92,1,1,0]},
      {hz:[0,.62,1,.72],open:[0,.03,1,.1],loud:[0,0,.12,.9,.8,.8,1,0]},
      {hz:[0,.9,.3,1.2,.42,.7,1,1.6],open:[0,.2,.3,.5,.45,.1,1,1],loud:[0,0,.12,.8,.34,.6,.45,.14,.92,1,1,0]},
      {voice:.5,hz:[0,.5,1,1],open:[0,.3,1,.7],loud:[0,0,.6,.5,.95,1,1,0]}],
    strike:[
      {hz:[0,1.7,.3,1.5,1,.6],open:[0,.5,.15,1,1,.2],loud:[0,0,.05,1,.5,.7,1,0]},
      {hz:[0,1.1,.14,1.9,.5,1,1,.7],open:[0,.2,.14,1,.5,.2,1,0],loud:[0,0,.1,1,.42,.3,1,0]},
      {voice:.2,hz:[0,1.3,1,.7],open:[0,.8,.3,1,1,.3],loud:[0,0,.06,1,.4,.6,1,0]},
      {hz:[0,1.4,.2,1.2,.36,1.7,1,.8],open:[0,.6,.2,.3,.36,1,1,.1],loud:[0,0,.06,.8,.24,.2,.4,1,1,0]}],
    pain:[
      {hz:[0,2,.3,1.3,1,.7],open:[0,.6,1,.2],loud:[0,0,.05,1,.5,.5,1,0]},
      {hz:[0,1.5,.2,2.5,1,1.2],open:[0,.3,.25,1,1,.3],loud:[0,0,.15,1,.6,.5,1,0]},
      {voice:.35,hz:[0,1.2,1,.8],open:[0,.15,.5,.3,1,0],loud:[0,0,.05,1,.25,.3,.4,.7,1,0]},
      {voice:.1,hz:[0,1,1,1],open:[0,.7,1,.4],loud:[0,0,.04,1,.4,.3,1,0]},
      {hz:[0,1,.6,.7,1,.6],open:[0,.1,1,.05],loud:[0,0,.08,1,.6,.6,1,0]}],
    stagger:[
      {hz:[0,1.9,.3,1.4,1,.5],open:[0,1,.6,.6,1,.1],loud:[0,0,.03,1,.6,.6,1,0]},
      {hz:[0,1.2,.2,2.2,.5,1.3,.6,1.7,1,.6],open:[0,.4,.2,1,.55,.3,.65,.8,1,.1],loud:[0,0,.03,1,.45,.6,.54,.15,.64,.8,1,0]},
      {voice:.5,hz:[0,1.5,1,.45],open:[0,.9,.5,.3,1,.6],loud:[0,0,.03,1,.3,.4,.5,.6,1,0]},
      {hz:[0,2.4,.12,1.2,1,.7],open:[0,1,.2,.4,1,.2],loud:[0,0,.03,1,.2,.5,.7,.6,1,0]}],
    death:[
      {hz:[0,1.8,.25,1.5,1,.35],open:[0,1,.6,.6,1,.1],loud:[0,0,.02,1,.5,.7,.8,.35,1,0]},
      {voice:.7,hz:[0,1.3,.3,2,.6,.8,1,.4],open:[0,.5,.3,1,.7,.3,1,.4],loud:[0,0,.02,.9,.35,1,.52,.2,.6,.55,.74,.1,.82,.35,1,0]},
      {voice:.3,hz:[0,1.4,1,.4],open:[0,.8,.4,.9,1,.3],loud:[0,0,.02,1,.3,.6,.7,.5,1,0]},
      {hz:[0,2.5,.15,1.6,.5,1.1,1,.3],open:[0,1,.5,.8,1,0],loud:[0,0,.02,1,.45,.8,1,0]}],
    guard:[
      {hz:[0,.7,1,.8],open:[0,.05,1,.1],loud:[0,0,.1,1,.7,.7,1,0]},
      {voice:.3,hz:[0,.8,1,.6],open:[0,.3,1,.1],loud:[0,0,.2,1,1,0]},
      {hz:[0,1,.3,.7,1,1.1],open:[0,.1,1,.3],loud:[0,0,.06,1,.4,.5,.8,.9,1,0]}]
  };
  // Folds that snap shut, false folds that choke them, air through the gap, and five resonances
  // that follow the jaw. The level is pressed against itself, which is what makes it a growl.
  function throat({layer},at,len,o){
    const set=[[105,40,60,1.2*o.chest],[230,310,88,1.8],[560,470,140,1.7],[1330,560,220,1.5],[2300,620,360,1.2],[3800,420,560,.9]].map(([f,span,bw,g])=>{
      const r=Math.exp(-Math.PI*bw*o.size/rate);
      return {r,rr:r*r,k:0,x:0,y:0,f:f*(1+.05*white()),span:span*(1+.2*white()),g:g*(1-r)}
    });
    const hz=path(...o.hz),open=path(...o.open),loud=path(...o.loud),side=rand()*9;
    let phase=rand(),odd=0,amp=1,beat=1,choke=rand(),grip=1,old=0,tick=0,pitch=0,jaw=0,push=0,drift=0,air=0,mean=.12,sigh=0;
    layer(at,len,(t,p)=>{
      if(!(tick++&31)){
        drift+=.12*(white()-drift);jaw=cap(open(p)+.12*drift);push=loud(p);
        pitch=o.pitch*hz(p)*(1+o.waver*(.6*sin(tau*o.wave*t+side)+1.2*drift));
        for(const m of set)m.k=2*m.r*Math.cos(tau*Math.min((m.f+m.span*jaw)*o.size*(1+.05*drift),14200)/rate)
      }
      phase+=pitch*beat/rate;
      if(phase>=1){phase-=1;odd^=1;beat=1+o.rough*white();amp=(1-o.rough*2*rand())*(odd?1-o.sub:1)}
      choke+=o.fry*(1+.8*drift)/rate;
      if(choke>=1){choke-=1;grip=.4+1.1*rand()}
      const folds=phase<.46?.5-.5*Math.cos(phase*6.83):phase<.54?Math.cos((phase-.46)*19.6):0;
      const rattle=1-o.grit+o.grit*grip*2.1*Math.exp(-choke*4.4);
      const n=white();air+=.5*(n-air);sigh+=.05*(n-sigh);
      const source=(folds*amp*o.voice*1.5+(.55*n+.45*air-.5*sigh)*o.air*(.16+.6*(1-o.voice)+.5*folds*o.voice))*rattle;
      const drive=source-.96*old;old=source;
      let v=0;
      for(const m of set){const y=m.k*m.x-m.rr*m.y+drive*m.g;m.y=m.x;m.x=y;v+=y}
      mean+=.0007*(Math.abs(v)-mean);
      return push*Math.tanh((o.press??1.15)*v/(.02+mean))*.75
    })
  }
  function call(parts,kind,cue,len,i){
    const {layer,ring,burst,latch,thud,bow,chitter,wet,snap,comb,dull}=parts,b=beasts[kind];
    const s=shapes[cue][i%shapes[cue].length],voice=s.voice??.92,quiet=cue==='idle',hurt=cue==='pain'||cue==='stagger'||cue==='death';
    const o={...b,...s,voice,pitch:b.hz*(1+.09*white()),size:b.size*(1+.05*white()),waver:cue==='death'?.13:.07,air:b.air*(quiet?1.1:1)};
    if(kind==='hound'){
      // A cur built like a bull: panting at rest, a bark on the bite, a yelp when it is hurt.
      if(quiet&&i%2===0){
        for(let k=0,t=.02;t<len-.2;k++){
          const w=.13+.05*rand();
          throat(parts,t,w,{...o,voice:k%2?.1:0,open:[0,k%2?.7:.4,1,.5],loud:[0,0,.35,k%2?1:.6,1,0]});t+=w+.02+.03*rand()
        }
      }else throat(parts,0,len,cue==='pain'||cue==='stagger'?{...o,pitch:o.pitch*2.3,grit:.3,rough:.05}:cue==='strike'?{...o,pitch:o.pitch*1.35}:o);
      if(cue==='strike'){latch(.02+.05*rand(),.5,1.7);latch(len*.55,.4,1.5)}
    }else if(kind==='weaver'){
      // It has no throat worth the name. Plates rub and tick, and wind hisses past them.
      throat(parts,0,len,{...o,voice:voice*.4,loud:s.loud.map((v,k)=>k%2?v*.6:v)});
      const run={spawn:[16,58],idle:[7,3],wind:[14,74],strike:[80,30],pain:[70,40],stagger:[60,14],death:[52,4],guard:[30,30]}[cue];
      chitter(.01,len*.9,run[0]*(.8+.4*rand()),run[1]*(.8+.4*rand()),quiet?1.1:1.5,[2300,1700,3000,2000,2600][i]);
      if(!quiet){
        const f=(cue==='pain'?1180:560)*(1+.16*white());
        bow(0,len,path(0,cue==='wind'?60:190,1,cue==='wind'?240:90),[[f,.03,1],[f*1.47,.025,.9],[f*2.39,.02,.6],[f*3.6,.014,.4]],path(...s.loud),.5,.9);
        ring(.01,len*.6,210,74,.5,5,5,1.3);burst(.005,len*.5,90,700,1.2,4,.02,.6)
      }
    }else if(kind==='reaper'){
      // A chest full of fluid and a second voice an octave under the first.
      throat(parts,0,len,o);
      if(!quiet)throat(parts,.012,len-.012,{...o,pitch:o.pitch*.5,size:o.size*1.25,chest:0,grit:.5,voice:voice*.9});
      if(cue==='wind'||cue==='spawn')for(let k=0;k<3;k++)snap(len*(.12+.6*rand()),.10+.1*rand());
      if(quiet)wet(.05,len*.8,7,.35)
    }else if(kind==='seer'){
      // Several mouths that never quite agree on the note.
      const reach=s.loud,chord=[[1,0],[1.19,.03],[.5,.05],[1.498,.02]];
      for(const [k,late] of quiet?chord.slice(0,2):chord)
        throat(parts,late,len-late,{...o,pitch:o.pitch*k*(1+.012*white()),loud:reach,size:o.size*(1+.1*white()),voice:quiet?Math.min(.75,voice+.3):voice,air:o.air*(k===1?1.3:.3)});
      if(hurt||cue==='strike'){
        // A shriek slides over the choir.
        let ph=0;const line=path(...s.hz),push=path(...s.loud);
        layer(0,len,(t,p)=>{ph+=tau*o.pitch*5.1*line(p)*(1+.02*sin(t*190))/rate;return .3*push(p)*(sin(ph+1.4*sin(ph*.503))+.3*white())})
      }
    }else{
      // A furnace with lungs. Air is drawn past iron and the hull rings with it.
      throat(parts,0,len,o);
      if(!quiet){
        // Iron answers a fifth and an octave up. Small speakers live on this part.
        throat(parts,.02,len-.02,{...o,pitch:o.pitch*3,size:o.size*1.9,chest:0,grit:.8,voice:voice*.8});
        ring(.01,Math.min(1,len),74,31,.3,5,4.4,.8);burst(.01,len*.8,60,520,1.3,4,.04,.3)
      }else bow(.1,len*.8,path(0,5,1,9),[[210,.12,1],[388,.09,.7],[700,.05,.4]],path(0,0,.4,.5,1,0),.35);
      comb(9.7+2*rand(),.62,.55)
    }
    if(hurt){
      // What the lead does on its way in.
      const deep=kind==='titan'?.7:kind==='reaper'?.9:1.15;
      thud(0,.7,deep*1.3);burst(.001,.1,150,5200,1.6,6,.0003,.8);
      for(let k=0;k<(cue==='pain'?1:4);k++)snap(.008+rand()**2*.22,.16+.16*rand());
      wet(.02,len*.8,cue==='pain'?5:13,.6);
      // It lets go of what it was holding, and that takes a while.
      if(cue==='death')for(let k=0;k<8;k++){
        const t=len*(.42+.03*k+.005*k*k)+.03*rand();
        burst(t,.09,83,1260,1.2-k*.1,6,.001,.48);ring(t,.09,(258+rand()*162)*deep,53,.3-k*.026,6,6,2.4)
      }
    }else if(cue==='spawn')wet(0,len*.7,8,.4);
    if(cue==='guard'){latch(0,.9,.8*b.tune);thud(.01,.5,b.tune)}
    if(quiet&&kind!=='weaver')dull(5200)
  }
  function tread({ring,burst,latch,thud,bow,chitter,wet},kind,i){
    const toe=.03+.05*rand();
    if(kind==='weaver'){
      // Three points of horn come down one after the other.
      for(let k=0;k<3;k++){
        const t=.004+k*(.03+.045*rand()),v=.9-.2*k,f=1050*(.75+.6*rand());
        ring(t,.05,f*1.3,f,.4*v,12,6,1.1,1.41);burst(t,.014,900,8200,1.6*v,6,.0002,.5);ring(t,.09,240,118,.5*v,10,6,.8)
      }
      return
    }
    if(kind==='hound'){
      thud(0,.5,1.5);burst(.002,.09,110,1500,1.1,6,.002,.7);
      for(let k=0;k<3+(i%2);k++){const t=.012+rand()*.05;ring(t,.03,2300*(.8+.5*rand()),1500,.2,9,6,1.2);burst(t,.012,1600,8600,.7,6,.0002)}
      return
    }
    if(kind==='titan'){
      // The deck takes it, then everything bolted to the deck.
      thud(0,1.5,.62);ring(.001,.5,96,30,1.6,13,5,.8);burst(.004,.42,34,900,2.8,5,.002,.76);
      latch(.02,.4,.5);thud(.07+.03*rand(),.5,.9);
      for(let k=0;k<4;k++)latch(.09+rand()*.2,.12+.1*rand(),.6+rand()*.5);
      bow(.08,.4,path(0,40,1,12),[[160,.18,1],[290,.12,.7],[530,.08,.4]],path(0,.7,1,0),.3);
      return
    }
    // A hooked foot: the heel, the claws finding steel, and the wet it leaves.
    thud(0,.95,[.95,.86,1.05,.9,1,.82][i]);ring(.002,.3,130,52,.8,13,6,.75);burst(.004,.2,50,1300,2,5,.001,.76);
    for(let k=0;k<2+(i%3);k++){
      const t=toe+k*(.012+rand()*.02);
      burst(t,.03,900,7800,.8,6,.0003);ring(t,.07,2100*(.8+.4*rand()),900+500*rand(),.17,11,5,.9)
    }
    if(i%2)bow(toe,.12,path(0,120,1,60),[[1500,.03,1],[2600,.02,.7]],path(0,.6,1,0),.18);
    wet(.02,.2,3,.4)
  }
  function creatures(){
    for(const kind of Object.keys(beasts))for(const cue of Object.keys(calls)){
      if(kind==='seer'&&cue==='step')continue;
      const [takes,seconds,peak]=calls[cue],b=beasts[kind];
      // The hound runs. Its paws have to stay under everything else.
      const gain=cue!=='step'?(kind==='weaver'?.68:kind==='seer'?.84:1):kind==='hound'?.72:kind==='weaver'?1.05:kind==='titan'?1.6:1.1;
      make(kind+'/'+cue,takes,i=>seconds*(cue==='wind'?1:cue==='step'?(kind==='titan'?1.35:.9):b.pace)*(1+.09*[0,-1,1,-.4,.7,.2][i]),peak*gain,
        (parts,i)=>cue==='step'?tread(parts,kind,i):call(parts,kind,cue,seconds*(cue==='wind'?1:b.pace)*(1+.09*[0,-1,1,-.4,.7,.2][i]),i),0,.12)
    }
  }

  // Every attack has a recognizable gesture independent of the voice. It always warns, so it has to
  // vary more than anything else: other bones, another rhythm, another reach in every take.
  const warning={sweep:.5,charge:.78,leap:.9,volley:.65,cannon:1,hex:1,sunder:2.15,slam:1.12,guard:.61};
  const gestures={
    sweep:[({burst,bow,ring,snap},i,len)=>{
      // Claws part and draw across each other.
      bow(.02,len*.9,path(0,70+30*i,.6,190,1,90),[[1130+170*i,.016,1],[1980,.013,.9],[3300,.01,.7]],path(0,0,.35+.08*i,.9,.8,.5,1,0),.8,.8,path(0,.72,.5,1.05,1,1.4));
      burst(.02,len*.9,240,3200,1.1,2,len*.55,.3);
      for(let k=0;k<2+i%3;k++)snap(len*(.2+.6*rand()),.12+.1*rand())
    },({burst,ring,layer},i,len)=>{
      // Air torn from left to right. The band rises, passes and falls.
      let a=0,b=0,c=0;const mid=.16+.05*i%.12,f=path(0,.05,mid,.34+.05*i,1,.03);
      layer(0,len*.8,(t,p)=>{const w=f(p);a+=w*(white()-a);b+=w*(a-b);c+=.03*(b-c);return (b-c)*5*Math.min(1,p/mid)**2*Math.exp(-Math.max(0,p-mid)*5)});
      for(let k=0;k<2;k++)ring(mid*len*.7+.02*k,.16,900+300*k+120*i,420,.16,5,5,1.2);
      burst(mid*len*.6,.2,60,700,1.6,5,.02,.7)
    }],
    charge:[({thud,latch,burst,bow},i,len)=>{
      // Feet dig in.
      const beats=[[.04,.43,.69,.84],[.10,.36,.80],[.03,.24,.52,.74,.88],[.18,.62,.82],[.05,.5,.62,.86]][i];
      beats.forEach((p,j)=>{const t=len*(p+.02*rand());thud(t,.3+.5*p,1.05+.1*white());latch(t+.008,.2+.3*p,.8);if(j%2)bow(t,.12,path(0,90,1,40),[[520,.02,1],[1080,.015,.7]],path(0,.7,1,0),.4,.8,path(0,1.3,1,.7))});
      burst(len*.25,len*.74,43,900,2.6,1.6,len*.5,.5)
    },({burst,ring,thud,latch},i,len)=>{
      burst(0,.45,60,[3600,2600,4600,3000,2200][i],2.8,4,.05,.85);ring(.004,len*.85,260,58,.8,10,6,1.6);
      latch(.011,.4,.75);thud(.05+.04*rand(),.7,.9);burst(.06,.42,300,3400,1,3,.06,.7)
    }],
    leap:[({burst,latch,ring,bow,snap},i,len)=>{
      // Hind legs fold. Tendon takes the weight and complains.
      bow(.03,len*.92,path(0,16+6*i,.75,48+14*i,1,120),[[190+34*i,.034,1],[410,.028,.9],[905,.018,.7]],path(0,0,.3,.4,.88,1,1,0),.95,.9,path(0,.7,.5,.95,1,1.5));
      burst(.013,len*.89,120,2300,1.2,1.7,len*.62,.4);
      latch(len*(.3+.3*rand()),.4,.7);if(i%2)snap(len*(.5+.3*rand()),.2)
    },({thud,burst,latch},i,len)=>{
      thud(.004,1.2,.72);burst(0,.36,60,1700,2.4,5,.002,.85);latch(.01+.02*i,.4,.6);
      for(let j=0;j<10;j++)burst(.02+.5*rand()**1.6,.05,250,5600,.55,6,.0006,.6)
    }],
    volley:[({layer,ring,snap,wet,bow},i,len)=>{
      // A gland fills until the skin is tight.
      let phase=0;const from=70+16*i,to=[290,220,360,250,320][i],hop=9+5*rand();
      layer(0,len,(t,p)=>{phase+=tau*(from+(to-from)*p*p+22*sin(t*hop*6))/rate;return p*cap((1-p)*20)*.62*sin(phase+1.8*sin(phase*.49))});
      for(let j=0;j<9;j++){const p=1-rand()**1.6;ring(len*p*.95,.05,260+500*p*rand(),600+600*p,.12+.2*p,-8,7,.6,1.4)}
      bow(len*.3,len*.66,path(0,40,1,170),[[610,.02,1],[1240,.015,.7]],path(0,0,.8,.8,1,0),.45,.9,path(0,.7,1,1.45));
      wet(.05,len*.8,6,.4);if(i%2)snap(len*.82,.2)
    },({burst,ring,wet},i)=>{
      burst(0,.05,700,8200,1.7,6,.0004,.6);burst(.002,.24,120,1900,2.3,5,.003,.8);
      ring(0,.18,250,70,.8,11,5,1.3,.7);wet(.03,.34,7+i,.7)
    }],
    cannon:[({latch,ring,burst,layer,thud,bow},i,len)=>{
      // The Warden's breech: a shell drops, the ratchet turns, pressure climbs.
      thud(.02,.8,.7);latch(.03,.8,.55);const n=6+i;
      for(let j=0;j<n;j++)latch(len*(.2+.55*(j/n)**.85),.28+.05*j,.75+.06*j);
      let phase=0;layer(len*.15,len*.85,(t,p)=>{phase+=tau*(48+70*p*p)/rate;return .5*p*cap((1-p)*24)*sin(phase+2*sin(phase*1.5))});
      burst(len*.3,len*.68,180,2600,1.2,1.5,len*.5,.3);latch(len*.9,.9,.5)
    },null],
    hex:[({layer,burst,ring,wet},i,len)=>{
      // Something swells behind bone. The pitch crawls up in uneven steps.
      let phase=0,step=0,goal=0,next=0;const top=[230,180,270,205,250][i];
      layer(0,len,(t,p)=>{
        if(t>=next){goal=p*p*(.75+.5*rand());next=t+.05+.08*rand()}step+=.0012*(goal-step);
        phase+=tau*(64+top*step)/rate;const edge=.55+.45*sin(tau*t*(9+2*i));
        return cap((1-p)*21)*p*(.4+.6*edge)*(.6*sin(phase+1.7*sin(phase*1.43))+.2*white())
      });
      for(let j=0;j<12;j++)burst(len*(1-rand()**1.5),.036,600,6200,.6);ring(len*.1,len*.8,58,38,.6,2,2,.8)
    },({thud,ring,burst,wet},i)=>{
      thud(.001,1.1,.72);ring(0,.4,420,60,.45,7,5,2.4);ring(.006,.57,166,46,.8,8,5,2);burst(0,.41,220,5200,1.3,4,.003,.8);wet(.05,.4,6+i,.5)
    }],
    sunder:[({layer,burst},i,len)=>{
      // Blood coming to a boil behind the eye. It climbs without rest and stops dead before the light.
      let phase=0,low=0,a=0,b=0;const tune=[1,.92,1.08][i%3],race=[5,4,6.4][i%3];
      layer(0,len,(t,p)=>{
        phase+=tau*tune*(52+240*p**2.6)/rate;low+=tau*(31+17*p)/rate;a+=.35*(white()-a);b+=.05*(a-b);
        const flutter=.55+.45*sin(tau*(race*t+7*t*t)),swell=p**1.4*cap((1-p)*26);
        return swell*(.52*sin(phase+2.1*sin(phase*.5))+.55*sin(low+.8*sin(phase))+(a-b)*(.5+1.7*p)*flutter)
      });
      for(let j=0;j<30;j++)burst(len*(1-rand()**1.8*.97)*.96,.02+.03*rand(),500,6200,.25+.6*rand(),6,.0005,.4)
    },({thud,ring,burst})=>{thud(0,1.3,.62);ring(0,.5,210,38,.8,9,5,2);burst(0,.34,140,5200,1.5,5,.001,.8)}],
    slam:[({thud,latch,ring,burst,bow},i,len)=>{
      // The whole hull is hauled upright.
      bow(.02,len*.94,path(0,9+3*i,1,34+8*i),[[118,.12,1],[226+20*i,.09,.9],[455,.05,.6],[890,.03,.4]],path(0,0,.2,.5,.9,1,1,0),.8,.8,path(0,.85,.7,1.05,1,1.2));
      for(const p of [[.08,.7],[.3,.86],[.05,.5,.8],[.42,.9],[.15,.6]][i]){const t=len*(p+.02*rand());thud(t,.5+.3*p,.75);latch(t+.007,.4,.62);ring(t,.37,220,42,.5,5,4,1.4)}
      burst(len*.31,len*.69,40,760,2.8,1.6,len*.47,.56)
    },({thud,burst,latch,ring},i,len)=>{
      thud(.002,1.6,.6);ring(.002,len*.8,140,33,1.2,11,5.4,1.4);burst(0,.5,50,1800,3,5,.002,.85);latch(.012,.6,.5);
      for(let j=0;j<12+2*i;j++)burst(.02+.7*rand()**1.7,.06,220,5200,.6,6,.0006,.6)
    }],
    guard:[({latch,burst,bow},i)=>{
      // Plates close in turn. A tendon holds them.
      for(let k=0;k<2+i%3;k++)latch(k*(.04+.03*rand()),.8-.14*k,.62+.14*k+.08*white());
      bow(.07,.46,path(0,60,1,24),[[330+50*i,.028,1],[720,.022,.8],[1390,.014,.6]],path(0,.2,.3,.8,1,0),.7,.8,path(0,1.3,1,.75));burst(.063,.4,219,1360,1,3,.069,.59)
    },({burst,ring,thud},i)=>{
      const f=[1,.84,1.2,.93,1.1][i];
      burst(.001,.086,1520,12100,1.39,6,.00016,.83);thud(.009,1.1,.9);
      for(const [m,d,g] of [[1,.4,.5],[1.58,.3,.36],[2.76,.2,.24],[4.1,.12,.15]])ring(.002,d*(.7+.6*rand()),940*f*m*1.02,940*f*m,g,9,6,.9)
    }]
  };
  function accents(){
    for(const [action,cues] of Object.entries(gestures))cues.forEach((compose,j)=>{
      if(!compose)return;
      const len=j?action==='slam'?.94:.66:warning[action];
      make(action+(j?':strike':':wind'),action==='sunder'?3:5,len,j?{sweep:.44,charge:.62}[action]??.56:{leap:.36,slam:.38,sweep:.44}[action]??.5,(parts,i)=>compose(parts,i,len),.045,.3)
    })
  }
  function weapons(){
    // Staggered twin chambers, N-wave muzzle shock, barrel resonances, turbulent gas,
    // the slow recovery of the pressure front and the yard answering.
    make('shotgun',4,1.62,.93,({ring,burst,latch,shock,tail})=>{
      latch(0,.5,1.13);
      const gap=.006+.005*rand();
      for(const t of [.0016,.0016+gap]){
        shock(t,4.6,.0011);
        burst(t,.075,2200,13600,8.6,5,.00008,.8);burst(t,.17,1400,7600,2.6,4.6,.0004,.7);
        burst(t,.2,140,5000,3,5,.0002,.86);
        burst(t,.5,55,1500,4.3,5.4,.0006,.72);
        ring(t,.12,560,170,.7,17,5,2.4);
        ring(t,.42,196,45,1.5,19,5.4,1.4);
      }
      ring(.008,.8,86,34,1.8,9,4.6,.6);
      burst(.018,1,24,360,5.8,4.6,.004,.7);
      tail(.05,1.52,1.5,5)
    },.028,.14);
    make('breech',3,.782,.46,({latch,thud,burst,ring})=>{
      const s=.018*white();
      latch(.077,.63,.76);latch(.098,.36,1.36);
      burst(.108,.15,270,8700,.44,3,.039);
      ring(.109,.148,938,349,.094,1,2,2.6);
      latch(.177+s,.56,1.43);latch(.201+s,.43,1.72);
      latch(.434+s,.48,1.2);latch(.466+s,.73,.83);latch(.512,.52,1.46);
      burst(.523,.151,192,4600,.47,2,.045);ring(.537,.12,217,888,.062,1,3,1.1);
      thud(.632,.57,1.57);latch(.638,1,.75);latch(.688,.32,1.36);
    },.03,.3);
    make('case',5,.95,.30,({latch,burst,ring})=>{
      // Spring-loaded ejector and individual brass rims bouncing on the grating.
      latch(0,.68,1.8);burst(.01,.16,1860,13450,.4,4,.003,.84);
      let t=.36+.06*rand(),gap=.13+.07*rand(),v=1;
      while(t<.82&&v>.06){
        burst(t,.037,1200,11500,.45*v,6,.00011,.8);
        for(const [hz,amp] of [[1507,.09],[3163,.13],[4369,.09],[6783,.04],[8147,.025]])ring(t,.169,hz*(1+white()*.03),hz,amp*v*(.6+.8*rand()),12,5,.53);
        t+=gap;gap*=.6+.1*rand();v*=.5+.14*rand()
      }
    },.04,.3);
    // A discharge, not a struck bar: whole-number partials, a low kick and an arc that tears the air.
    make('plasma',5,.52,.76,({ring,burst,layer,shock,tail},i)=>{
      const rough=[1,.55,1.5,.8,1.25][i];
      shock(0,2.8,.0012);
      burst(0,.03,1300,8000,2.2,5,.0002,.6);
      ring(.001,.26,226,50,1.9,15,4.6,1.5,1);
      ring(.002,.17,640,112,1.05,13,5,2.4,1);
      ring(.004,.11,1130,240,.34,11,6,1.7,2);
      let gate=0,edge=0,air=0,arc=0;
      layer(.003,.42,(t,p)=>{
        // Irregular re-strikes, faster at the start of the discharge.
        if(t>=edge){gate=.3+1.1*rand();edge=t+(.0014+rand()*(.003+.018*p))*rough}
        gate*=.9965;
        const n=white();air+=.42*(n-air);arc+=.06*(air-arc);
        return (air-arc)*gate*5.2*Math.exp(-p*(3.4+1.4*rough))
      });
      burst(.006,.4,110,1300,2.2,4.6,.006,.8);
      burst(.012,.48,40,300,2.8,4,.012,.6);
      tail(.04,.46,.5,2,.06+.05*rand())
    },.045,.3);
    // The hammer falls on nothing.
    make('dry',3,.2,.36,({latch,ring,burst})=>{
      latch(.002,.9,1.5);ring(.003,.07,1900,1720,.2,8,6,.5);latch(.052+.012*rand(),.35,1.1);burst(.06,.08,300,2600,.2,5,.01)
    },.05,.3);
    make('switch',3,.38,.37,({burst,latch})=>{
      latch(0,.42,.81);burst(.025,.23,280,2500,1.4,3,.075,.7);
      latch(.149,.81,1.2);latch(.205+.02*white(),1,.69);
    },.05,.3);
  }
  function impacts(){
    // Lead into meat: a slap, a dull knock and a wet pull.
    make('hit',6,.28,.56,({burst,ring,wet},i)=>{
      burst(0,.034,900,7000,3.2,5,.0002);
      ring(0,.15,[230,190,265,170,240,210][i],[74,62,86,58,70,90][i],1.05,16,5,1.4,1);
      burst(.001,.1,110,1500,2.7,5,.001,.6);
      for(let j=0;j<3+i%4;j++)burst(.02+j*.02+rand()*.018,.055,320+rand()*340,1300+rand()*2300,2.4-j*.34,5,.003,.6);
      wet(.03,.18,2+i%3,.5)
    },.05,.35);
    // Horn splits over something soft.
    make('hitShell',4,.27,.56,({burst,ring,snap})=>{
      burst(0,.022,1500,9800,3.4,6,.00012);snap(.001,.5);snap(.012+.016*rand(),.3);
      for(let j=0;j<4;j++){const f=780+1500*rand();ring(.001+.01*j*rand(),.06,f*1.2,f,.5-.08*j,12,6,1.3,1.41)}
      ring(0,.12,210,84,.7,15,5,1.2);burst(.015,.13,260,2100,1.5,5,.004,.7)
    },.07,.35);
    // A slug flattening on plate.
    make('hitPlate',5,.42,.54,({burst,ring,thud})=>{
      burst(0,.02,1800,13000,3.6,6,.0001);thud(0,.9,.95);
      const f=620*(.8+.5*rand());
      for(const [m,d,g] of [[1,.38,.34],[1.59,.3,.3],[2.83,.2,.26],[4.3,.13,.2],[6.1,.08,.12]])ring(.0005,d*(.6+.7*rand()),f*m*1.03,f*m,g*(.6+.7*rand()),10,6,.6);
      burst(.004,.12,300,4200,1,5,.001,.7)
    },.05,.3);
    // Bone gives way under the same hit.
    make('crit',5,.42,.74,({burst,ring,snap,wet},i)=>{
      ring(0,.22,260,56,1.4,15,5,1.5,1);
      burst(0,.13,110,2100,2.9,5,.0008,.6);
      let t=0;for(let j=0;j<4+i%3;j++){snap(t,1-.14*j);t+=.009+.02*rand()}
      wet(.05,.3,8,1.1)
    },.05,.3);
    make('critShell',3,.44,.74,({burst,ring,snap,wet})=>{
      ring(0,.2,300,70,1.1,15,5,1.5,1);burst(0,.03,1400,11000,3.6,6,.0001);
      for(let j=0;j<7;j++){const t=.004+.09*rand()**1.5,f=700+1700*rand();ring(t,.07,f*1.25,f,.5,12,6,1.5,1.41);snap(t,.5)}
      burst(.02,.3,220,2600,1.8,4.6,.008,.7);wet(.04,.32,10,1)
    },.06,.3);
    // Through the iron and into what it feeds.
    make('critPlate',3,.6,.76,({burst,ring,thud,wet,snap})=>{
      thud(0,1.3,.8);burst(0,.03,1500,12000,3.4,6,.0001);
      for(const m of [1,1.52,2.31,3.4])ring(.001,.34,470*m*(1+.05*white()),440*m,.3,9,5,1.3);
      ring(.002,.4,150,40,1.3,12,5,1.2);burst(.01,.4,130,1900,2.4,4.4,.006,.7);snap(.03,.6);wet(.05,.42,10,1)
    },.05,.3);
    make('gib',4,.78,.64,({burst,ring,thud,snap,wet})=>{
      thud(0,1.45,.74);burst(0,.27,80,3900,2.3,6,.00031,.83);
      for(let j=0;j<5;j++)snap(.004+.12*rand(),.5+.5*rand());
      for(let j=0;j<24;j++){
        const t=rand()**2*.5,v=1.1-t*1.8;
        burst(t,.072,310,5200,1.2*v,6,.00031,.54);
        ring(t,.097,360+650*rand(),77+rand()*110,.29*v,6,6,1.2);
      }
      wet(.3,.45,10,.6)
    },.06,.3);
    make('knees',2,.36,.39,({thud,burst,latch})=>{
      thud(0,.72,1.31);burst(.004,.145,240,2900,.62,6,.001);
      latch(.014,.5,.81);thud(.049,.47,1.48)
    },.08,.3);
    make('thud',4,.72,.60,({ring,thud,latch,burst})=>{
      thud(0,1.2,.72);ring(.01,.47,127,44,1.1,11,6,.56);
      burst(.004,.429,48,1570,1.84,5,.002,.71);
      latch(.02,.5,.55);thud(.1+.03*white(),.44,1.24);latch(.138,.3,.79);
      burst(.143,.361,140,4300,.6,6,.033,.88);latch(.272,.14,.7);
    },.06,.35);
    // Shot that found the works instead. A tick, the plate it struck, and one in three sings away.
    make('slug',7,.62,.40,({burst,ring,layer},i)=>{
      burst(0,.012,2200,14000,3.4,6,.00008);
      const f=[840,1260,610,1720,980,720,1430][i];
      for(const [m,d,g] of [[1,.3,.3],[2.76,.16,.26],[5.4,.08,.16]])ring(.0004,d*(.7+.6*rand()),f*m*1.02,f*m,g,9,6,.7);
      ring(0,.09,240,110,.5,14,6,1);burst(.003,.09,400,5200,.9,6,.001,.7);
      if(i%3===1){
        let ph=0;const a=3400+900*rand(),b=1100+500*rand();
        layer(.012,.5,(t,p)=>{ph+=tau*(b+(a-b)*Math.exp(-p*2.6))*(1+.012*sin(t*410))/rate;return .3*sin(ph)*Math.min(1,p*14)*(1-p)**1.8*(.7+.3*sin(t*260))})
      }
      for(let j=0;j<5;j++)burst(.05+.4*rand()**1.4,.012,1400,8800,.3*rand(),6,.0002)
    },.05,.3);
    make('fizz',4,.4,.36,({burst,ring,layer})=>{
      burst(0,.02,900,9000,2.4,6,.0002,.6);ring(0,.12,310,90,.9,15,6,1.5,1);
      let g=0,e=0,a=0;layer(.004,.38,(t,p)=>{if(t>=e){g=.4+rand();e=t+.002+.03*p*rand()}g*=.996;a+=.6*(white()-a);return (white()-a)*g*.8*(1-p)**2.2})
    },.08,.3);
  }
  function marine(){
    // Three floors. Wet plate in the open yard, hollow grating on the galleries, grit in the vaults.
    make('step',6,.36,.29,({burst,latch,thud,ring},i)=>{
      const f=[.92,.84,1,.88,1.06,.8][i],toe=[.05,.075,.03,.09,.06,.042][i];
      // Heel, then the ball of the foot. The gap between them is what makes a walk.
      thud(0,[.8,.55,.9,.6,.7,.95][i],1.16*f);thud(toe,[.3,.6,.2,.5,.42,.16][i],1.5*f);burst(.004,.12,110,2900,1.5,5,.002);burst(toe,.07+.05*rand(),500,4800,.5+.6*rand(),5,.008,.4);
      ring(.003,.3,114,56*f,.7,16,6,.6);if(i%2)ring(.01,.2,338,218*f,.13,4,5,.4);
      latch(.024+.012*rand(),.3+.2*rand(),.61*f);
      // The water it pushes away.
      for(let j=0;j<5;j++)burst(.012+rand()*.1,.028,900+900*rand(),6200,.5*rand()+.12,5,.003,.4);
      if(i%3===0)latch(.15,.12,1.32)
    },.09,.5);
    make('stepGrate',6,.46,.30,({burst,latch,thud,ring},i)=>{
      const f=[1,.9,1.1,.94,1.05,.86][i];
      thud(0,.5,1.4*f);burst(.002,.07,300,5200,.8,6,.001);
      for(const [m,d,g] of [[1,.4,.3],[1.72,.3,.22],[2.9,.2,.15],[4.4,.12,.09]])ring(.002,d*(.7+.5*rand()),252*m*f*1.02,252*m*f*(1+.03*white()),g,8,6,.5);
      latch(.02+.05*rand(),.32,.9*f);if(i%2)latch(.09+.03*rand(),.2,1.5);thud(.05+.04*rand(),.3*rand(),1.6*f)
    },.08,.5);
    make('stepDry',6,.34,.27,({burst,thud,ring},i)=>{
      const f=[1,.88,1.1,.94,1.04,.82][i];
      thud(0,.95,1.05*f);ring(.002,.2,98,50*f,.5,14,6,.5);burst(.003,.08,140,1700,1.2,5,.002);
      thud([.05,.08,.035,.09,.06,.045][i],.3+.3*rand(),1.5*f);
      for(let j=0;j<10;j++)burst(.01+rand()*.14,.014+.03*rand(),900,7600,.3+.6*rand(),6,.0008)
    },.09,.5);
    make('land',3,.42,.44,({burst,latch,thud})=>{
      thud(0,1.1,.9);thud(.031,.62,1.2);burst(.009,.28,190,2900,1.1,6,.002,.76);
      latch(.052,.5,.75);latch(.11,.22,1.23);
    },.06,.3);
    make('jump',3,.35,.26,({burst,latch,ring})=>{
      latch(0,.5,.71);
      burst(.007,.25,100,2900,1.7,5,.019,.56);
      ring(.008,.23,119,233,.3,2,6,1.1);
    },.07,.35);
    make('dash',3,.54,.54,({burst,ring,latch})=>{
      latch(0,.35,1.3);
      ring(0,.34,240,36,.95,5,5,2.2);
      burst(0,.38,89,4200,2.14,4,.02,.92);
      burst(.037,.45,38,770,3.6,6,.014,.78);
      burst(.065,.28,1900,11700,.55,6,.038,.96);
    },.06,.3);
    // It gets through: a blow in the ribs, breath knocked out.
    make('hurt',4,.52,.56,({thud,ring,burst,wet,layer},i)=>{
      thud(0,.8,.92);burst(0,.12,160,6800,2.4,6,.00031);
      ring(.012,.34,150,[60,52,70,56][i],.7,4,6,1.6,.68);
      burst(.021,.4,420,2600,2.2,4.6,.03,.74);
      throat({layer},.05,.34,{...beasts.hound,size:.98,grit:.22,fry:30,rough:.05,sub:.05,wave:5,chest:.7,air:.8,waver:.05,pitch:104*[1,.92,1.08,.97][i],voice:.5,hz:[0,1.5,1,.8],open:[0,[.5,.2,.7,.35][i],1,.1],loud:[0,0,.12,.9,.45,.4,1,0]});
      wet(.02,.2,3,.4)
    },.04,.45);
    // The plates take it and complain.
    make('hurtPlate',4,.5,.52,({thud,ring,burst,latch})=>{
      thud(0,.85,1);burst(0,.03,1200,10500,2.2,6,.0001);
      const f=430*(.85+.4*rand());
      for(const [m,d,g] of [[1,.4,.4],[1.62,.3,.3],[2.7,.2,.2],[4.2,.11,.12]])ring(.001,d,f*m*1.03,f*m,g*(.6+.7*rand()),9,6,.8);
      latch(.03+.07*rand(),.3+.4*rand(),.8);burst(.01,.22,180,1900,1.1,5,.006,.7)
    },.08,.45);
    make('armorBreak',2,1.15,.74,({thud,ring,burst,latch,snap})=>{
      // The last plate goes, and its pieces find the floor.
      thud(0,1.3,.85);burst(0,.07,900,12000,3.2,6,.0001,.6);burst(.002,.3,150,3600,2,5,.001,.8);
      for(const m of [1,1.47,2.2,3.7])ring(.001,.42,560*m,390*m*(1+.05*white()),.32,5,5,2.2);
      for(let j=0;j<5;j++)snap(.004+.06*rand(),.5);
      for(let j=0;j<9;j++){const t=.22+.8*rand()**1.3,f=900+2400*rand();ring(t,.1,f*1.03,f,.22*(1.2-t),12,6,.6);burst(t,.02,1300,8000,.5*(1.2-t),6,.0003)}
      latch(.12,.5,.6)
    },.06,.3);
    // Pressure comes back to the suit and the breath settles.
    make('mend',2,1.7,.16,({burst,ring,layer},i)=>{
      burst(.02,.75,300,2100,3,2.4,.3,.5);burst(.8,.85,220,1300,3.2,2.8,.22,.6);
      let ph=0;layer(.1,1.5,(t,p)=>{ph+=tau*(74+22*p)/rate;return .32*sin(Math.PI*p)**2*(sin(ph)+.35*sin(ph*2.01+.4*sin(t*7)))});
      for(const t of [.35,1.05])ring(t,.2,88,44,.6,8,7,1.2)
    },.05,.2);
    make('airway',3,1.55,.22,({burst})=>{
      burst(.006,.66,197,1344,.92,4,.171,.69);
      burst(.66+.05*white(),.86,113,851,1.16,3,.162,.71);
      burst(.74,.71,412,2140,.38,4,.18,.61)
    },.08,.3);
    make('pulse',1,.53,.61,({ring,burst})=>{
      for(const [t,k] of [[.008,1],[.179,.69]]){
        ring(t,.233,106,42,k,8,7,1.36);burst(t,.18,30,215,k*.63,7,.006,.84)
      }
    });
    // The heart of a rift. It has a body above the bass, so small speakers carry it too.
    make('heart',1,.78,.74,({ring,burst,wet})=>{
      for(const [t,k] of [[.008,1],[.205,.66]]){
        ring(t,.26,132,58,k,9,6,1.5);ring(t+.004,.17,268,158,.52*k,8,7,.9);burst(t,.13,130,640,1.5*k,7,.004,.8);burst(t+.03,.20,60,240,.9*k,6,.02,.7)
      }
      wet(.05,.4,5,.12)
    });
    // What an upgrade says when it does its work.
    make('proc',3,.34,.40,({ring,burst,snap})=>{
      snap(.001,.42);ring(.002,.26,392,370,.55,9,6,.5);ring(.006,.20,588,560,.34,9,7,.4);burst(0,.06,900,6400,.6,6,.0004,.6)
    },.05,.2);
    make('stab',3,.62,.72,({thud,burst,ring,snap,wet})=>{
      thud(0,1.5,.8);burst(0,.10,240,4200,2.6,6,.0004,.8);for(let j=0;j<4;j++)snap(.004+.05*rand(),.7);
      ring(.02,.3,190,70,.6,9,6,1.3);wet(.03,.42,16,1.1);burst(.06,.34,160,1500,1.1,5,.02,.8)
    },.06,.3);
    // Meat that gives way a strand at a time.
    make('rip',4,.66,.62,({burst,ring,snap,wet,bow},i)=>{
      bow(.0,.52,p=>70+190*p,[[210,.05,1],[430,.04,.8],[910,.03,.5],[1720,.02,.3]],p=>Math.sin(Math.PI*Math.min(1,p*1.1))**.6,.16,1.1,p=>1+.5*p);
      for(let t=.01;t<.5;t+=.010+.026*rand()){snap(t,.45+.6*rand());burst(t,.03,520,6400,1.7*(.5+rand()),6,.0004,.6)}
      wet(.05,.5,14,.9);ring(.42,.18,160,60,.7,9,6,1.2)
    },.07,.35);
    // Loose things: bent tube, wood, a hollow drum, cloth and rubber.
    make('clatter',5,.5,.42,({ring,burst,latch},i)=>{
      const f=[1240,980,1530,1130,860][i];for(const [t,k] of [[0,1],[.06+.05*rand(),.5],[.15+.08*rand(),.28]]){burst(t,.02,900,9000,1.5*k,6,.0002);for(const [m,d,g] of [[1,.2,.4],[1.58,.14,.3],[2.63,.09,.22],[4.1,.05,.12]])ring(t,d,f*m*1.03,f*m,g*k,9,6,.6)}
    },.06,.35);
    make('crate',4,.42,.50,({ring,burst,thud})=>{
      thud(0,.7,1.25);for(const f of [210,340,520])ring(.001,.09,f*1.1,f,.5,12,6,.8);burst(0,.05,300,3800,1.7,6,.0005,.7);burst(.04,.2,180,1500,.5,5,.03,.7)
    },.08,.35);
    make('drum',4,.9,.48,({ring,burst},i)=>{
      const f=[148,171,132,160][i];for(const [m,d,g] of [[1,.7,.7],[1.62,.55,.45],[2.41,.4,.32],[3.87,.24,.2],[6.2,.12,.12]])ring(.001,d,f*m*1.03,f*m,g,8,5,.5);burst(0,.06,200,5200,1.6,6,.0004,.7)
    },.06,.3);
    make('soft',2,.28,.30,({burst,thud})=>{thud(0,.4,1.5);burst(0,.10,160,1400,1.1,6,.002,.7)},.08,.3);
    make('flux',3,.42,.42,({latch,ring,burst})=>{
      latch(.017,.37,1.46);burst(.003,.138,940,8700,.34,5,.003);
      ring(.02,.24,300,520,.4,6,3,1.2);ring(.023,.212,511,899,.26,7,3,1.2);ring(.058,.264,1857,1511,.10,6,4,.98)
    },.06,.25);
    // Plate slides over plate and locks.
    make('pickup',2,.62,.40,({latch,ring,burst,thud})=>{
      burst(0,.2,300,3600,.9,3,.05,.5);latch(.02,.4,1.22);thud(.15,.8,1.1);latch(.155,.95,.72);
      ring(.156,.36,430,404,.3,8,5,.7);ring(.156,.24,1130,1090,.13,8,6,.5);
      latch(.31,.6,.95);thud(.312,.45,1.4)
    },.05,.25);
    // The yard is empty. Pressure bleeds off and something far below settles.
    make('clear',1,2.7,0.36,({thud,burst,ring,tail,layer})=>{
      burst(0,1.5,300,5200,1.6,4,.03,.85);thud(.02,1,.6);ring(.02,1.6,64,41,.8,3,4.4,.5);ring(.02,1.2,252,248,.3,3,4,.6);
      let a=0,b=0;layer(.1,2.5,(t,p)=>{a+=tau*98/rate;b+=tau*146.8/rate;return .3*Math.min(1,p*5)*(1-p)**2*(sin(a+1.3*sin(a*2))+.8*sin(b+1.1*sin(b*2)))});
      tail(.05,2.4,1,3,.2)
    });
    // A wave begins: a horn under the ground, two notes that should not be together.
    make('wave',2,3,.62,({layer,thud,burst,tail},i)=>{
      const low=[55,49][i],high=[58.3,69.3][i];let a=0,b=0,c=0,d=0,s=0,q=0;
      thud(0,1.3,.7);burst(.01,1.6,36,900,1.6,3.4,.06,.9);
      layer(.02,2.9,(t,p)=>{
        const bend=1-.05*Math.exp(-t*5);
        a=(a+low*bend/rate)%1;b=(b+low*1.007*bend/rate)%1;c=(c+high*bend/rate)%1;d=(d+low*.5/rate)%1;
        const brass=(a-.5)+(b-.5)+.8*(c-.5)+(d<.5?.4:-.4),w=.03+.20*Math.min(1,t/.5)*(1-p)**1.4;
        s+=w*(brass-s);q+=w*(s-q);return q*1.9*Math.min(1,t/.12)*(1-p)**1.3*(1+.14*sin(t*31))
      });
      tail(.1,2.6,1,3,.16)
    },0,.1);
    make('victory',1,1.94,.56,({thud,latch,burst,ring})=>{
      thud(0,1);latch(.068,.66,.65);
      burst(.015,1.81,112,7600,.98,4,.24,.91);
      ring(.098,1.52,86,64,.6,1.62,4,2.17);
      latch(.76,.51,1.39);thud(.81,.68,.75);
      burst(.803,.99,46,740,2.1,4,.013);
    });
    make('death',1,2.05,.75,({thud,ring,burst,latch})=>{
      thud(0,1.3,.72);burst(0,.53,300,5780,1.52,5,.002,.83);
      ring(0,1.95,289,28,.43,5,5,3.5);
      burst(.047,1.94,52,1100,2.13,5,.081,.93);
      latch(.37,.37,.53);thud(.6,.73,.69);
    });
    // The parked grappling hook.
    make('hook',1,.51,.68,({ring,latch,burst,thud})=>{
      latch(0,.88,1.31);thud(.007,.74,1.38);burst(.013,.28,520,12400,1.3,5,.002);
      ring(.023,.39,1280,137,.61,6,5,1.35);
      for(let k=0;k<6;k++)latch(.028+k*.021,.24-k*.024,1.76-.087*k)
    });
    make('clamp',1,.55,.75,({ring,thud,latch})=>{
      latch(0,.91,.82);thud(.003,.69,1.28);ring(.008,.48,2396,2090,.46,7,3,.55);
      latch(.045,.45,.73);ring(.05,.36,438,372,.34,8,3,1.22)
    });
    make('unhook',1,.34,.36,({latch,ring,burst})=>{
      latch(0,.53,1.38);burst(.006,.211,590,7610,.54,6,.012);
      ring(.008,.23,238,904,.19,5,8,1.06);latch(.17,.46,.77)
    });
    make('dryHook',1,.12,.19,({latch})=>latch(.004,.6,1.21));
  }
  function ordnance(){
    make('rupture',3,.68,.56,({thud,ring,burst})=>{
      burst(0,.106,764,12300,.97,8,.001);thud(.011,.97,.89);
      ring(.003,.361,723,71,.65,8,4,.73);
      burst(.013,.514,121,3310,.93,6,.005,.68);
      ring(.06,.58,206,142,.31,6,4,1.71)
    },.08,.35);
    // The shell tears first. Plates and bolts land later, scattered.
    make('break',2,1.9,.5,({ring,burst,thud})=>{
      burst(0,.24,220,4600,2.3,5,.0004,.7);
      ring(.002,.3,410,128,.9,9,5,2.6,1.41);
      for(let i=0;i<24;i++){
        const t=.3+rand()**1.4*1.45,v=(1.9-t)*(.25+rand()*.5),f=280+rand()**2*2300;
        burst(t,.04,300,5200,v*1.1,6,.0003,.5);
        ring(t,.11+rand()*.1,f*1.03,f,v*.2,14,7,.5);
        if(i<5)thud(t,.4*v,1.5)
      }
    },.06,.3);
    make('bolt',3,.54,.44,({ring,burst})=>{
      ring(0,.41,740,72,.77,4,6,4.2);
      burst(.01,.49,180,4200,1.6,5,.026,.94);
      ring(.01,.29,90,249,.4,2,5,3);
    },.08,.35);
    // Ground hits and boss blows. The low end keeps partials that a phone speaker can carry.
    make('boom',4,1.9,.9,({shock,ring,burst,tail})=>{
      shock(0,3.4,.0016);
      burst(0,.08,500,6000,1.6,6,.0002,.7);
      ring(.001,.55,170,37,2.5,15,5,1.3,1);ring(.003,.34,300,84,1.2,14,5,1.6,2);
      burst(.001,.4,80,1500,4.4,5,.001,.75);
      burst(.01,1.6,30,560,4.8,4.4,.02,.8);
      for(let j=0;j<14;j++)burst(.05+rand()**1.5*1.3,.09,180,3600,.2+rand()*.5,6,.002,.7);
      tail(.06,1.7,.9,3,.11)
    },.05,.25);
    // Something shifts under the plates before they give way.
    make('tremor',4,1.05,.32,({layer,burst,bow},i)=>{
      let a=0,b=0;const beat=[61,47,73,54][i];
      layer(0,1.05,(t,p)=>{
        const n=white();a+=.05*(n-a);b+=.012*(a-b);
        return ((a-b)*2.2+b*7)*(.35+.65*p)*Math.min(1,t/.18)*Math.min(1,(1-p)*9)*(.6+.4*Math.sin(t*beat+3*Math.sin(t*17)))
      });
      bow(.1,.9,path(0,8,1,30+8*i),[[160,.06,1],[330,.045,.8],[720,.03,.5]],path(0,0,.8,.8,1,0),.28,.8,path(0,.85,1,1.25));
      for(let j=0;j<12;j++)burst(.1+.9*Math.sqrt(rand()),.03,240,2600,.12+.34*rand(),6,.001,.5)
    },.05,.3);
    // The deck splits and horn grinds up through it: a crack, then a run of dry snaps.
    make('spikes',3,1.5,.8,({shock,ring,burst,bow,snap})=>{
      shock(0,3.2,.0015);
      ring(.001,.42,158,40,2.2,15,5,1.3,1);burst(.001,.34,80,1500,4.2,5,.001,.75);
      for(let j=0;j<20;j++){
        const t=.015+.34*(j/20)**1.3+rand()*.025,v=1.4-t*2.4;
        snap(t,.34*v*(.5+rand()));if(j%2)ring(t,.05,520+900*rand(),190+160*rand(),.24*v,16,6,1.1,2)
      }
      bow(.03,.5,path(0,150,1,40),[[240,.03,1],[540,.024,.9],[1150,.016,.7]],path(0,.6,.3,1,1,0),.5,.9,path(0,.65,1,1.7));
      for(let j=0;j<16;j++)burst(.35+rand()**1.4*1.05,.05,260,3400,.1+rand()*.34,6,.001,.7)
    },.06,.3);
    // A pressure vessel: crack, fireball, then a long uneven rumble.
    make('blast',2,3.3,.97,({layer,shock,ring,burst,tail})=>{
      shock(0,6.5,.0024);
      burst(0,.07,700,9400,3.2,5,.0001,.6);
      ring(.001,.66,208,34,3.6,15,4.6,1.5,1);
      ring(.003,.46,390,86,2.1,13,5,2,2);
      burst(.001,.46,80,1900,6.4,4.2,.001,.7);
      burst(.02,1.25,150,3100,3.7,4.2,.03,.9);
      let low=0,mid=0,swell=1,goal=1,next=0;
      layer(.03,3.25,(t,p)=>{
        if(t>=next){goal=.45+rand()*1.1;next=t+.045+rand()*.15}
        swell+=.0011*(goal-swell);
        const n=white();mid+=(.24*(1-p)**2+.02)*(n-mid);low+=.021*(mid-low);
        return (low*7.5+(mid-low)*1.5)*swell*Math.min(1,t/.05)*(1-p)**1.7*Math.exp(-p*1.1)
      });
      for(let j=0;j<30;j++){
        const t=.12+rand()**1.5*2.1;
        burst(t,.03+rand()*.07,260,4800,(2.6-t)*.36*rand(),6,.0006,.7)
      }
      tail(.09,2.6,1.3,5,.12)
    },.04,.22);
    // Jaws shutting on meat: two rows of teeth, the skull behind them, then the tear.
    make('bite',4,.62,.55,({ring,burst,latch,thud,wet},i)=>{
      latch(0,.8,1.62);latch(.009+.02*rand(),.6,1.21);thud(.004,1,1.1);
      burst(0,.05,1300,9000,2,6,.0002,.6);ring(.002,.09,760,310,.6,9,6,1.7);
      const pulls=5+i%4;for(let j=0;j<pulls;j++)burst(.03+(.42/pulls)*j+rand()*.03,.07,160,2300,.95*(1-j*.09),4,.006,.8);
      wet(.06,.45,7,.7)
    },.07,.35);
    // The Warden's gun: a mortar cough, the breech ringing, and the sleeve sliding home.
    make('cannon',3,1.9,.95,({shock,ring,burst,latch,thud,tail})=>{
      shock(0,5.6,.0018);
      thud(0,1.5,.58);burst(0,.05,900,8200,2.5,5,.0001,.5);
      burst(.001,.34,70,1500,5.6,4.4,.001,.7);
      ring(.002,.56,164,36,3.3,14,4.4,1.5,1);ring(.004,.74,512,498,.42,6,5,2.4,2);
      burst(.03,1.1,120,2100,2.1,4.1,.04,.9);
      latch(.31+.03*white(),.7,.52);thud(.33,.5,.9);
      tail(.07,1.8,1.2,5,.13)
    },.05,.25);
    // A wall of fire travelling along the floor.
    make('firewave',2,2.7,.72,({layer,burst})=>{
      burst(0,.6,60,1200,3.2,4,.02,.6);
      let a=0,b=0,c=0,swell=.6,goal=1,next=0;
      layer(0,2.7,(t,p)=>{
        if(t>=next){goal=.35+rand();next=t+.018+rand()*.06}
        swell+=.004*(goal-swell);
        const n=white();a+=.3*(n-a);b+=.09*(a-b);c+=.012*(b-c);
        return ((a-b)*.5+(b-c)*2.4+c*2.6)*swell*Math.min(1,t/.14)*(1-p)**1.25
      });
      for(let j=0;j<42;j++)burst(.05+rand()*2.2,.012+rand()*.02,900,7200,.25+rand()*.7,5,.0002)
    },.05,.25);
    // A throat fills, then empties: bubbles under a wet cough.
    make('spit',5,.62,.58,({layer,ring,burst,wet},i)=>{
      let phase=0;const from=[74,60,92,68,82][i],hop=[39,31,47,55,35][i];
      layer(0,.34,(t,p)=>{phase+=tau*(from+46*Math.sin(t*hop)+90*p)/rate;return Math.sin(phase+1.9*Math.sin(phase*.49))*Math.sin(Math.PI*p)*.55});
      for(let j=0;j<5+i%3;j++)ring(.01+.05*j+rand()*.03,.06,240+420*rand(),520+500*rand(),.16+.14*rand(),-9,7,.7,1.4);
      burst(.055,.21,160,2300,2.2,6,.006,.7);burst(.07,.30,900,4600,.6,7,.012,.8);
      ring(.055,.16,210,82,.8,14,6,1.2,.6);wet(.1,.35,4,.5)
    },.05,.35);
    // A slap of thick liquid, drops falling around it, and the hiss of what it eats.
    make('splash',3,1.6,.60,({layer,ring,burst})=>{
      burst(0,.13,90,1500,3.3,6,.0012,.75);ring(0,.15,190,54,1.2,16,6,1.1,.7);burst(.006,.2,700,5200,.7,7,.002,.7);
      for(let j=0;j<14;j++){const t=.03+.42*rand();ring(t,.035+.03*rand(),420+900*rand(),900+1100*rand(),.05+.14*rand()*(1-t),-7,6,.4)}
      let a=0,b=0,crackle=0;
      layer(.05,1.5,(t,p)=>{
        const n=white();a+=.5*(n-a);b+=.16*(a-b);if(rand()<.004)crackle=.6+rand();crackle*=.995;
        return (a-b)*(.3+.75*crackle)*Math.min(1,t/.07)*(1-p)**1.9*.6
      })
    },.07,.35);
    // A gland bursting: a wet crack, then bone whistling away. And bone stopping in steel.
    make('quill',4,.55,.62,({layer,ring,burst,latch,snap},i)=>{
      snap(0,.8);latch(0,.4,1.5);burst(0,.05,900,7600,2.2,6,.0004,.6);burst(.004,.17,130,1900,2.4,6,.002,.8);ring(0,.12,240,88,.7,12,5,1.2,.6);
      for(let j=0;j<4+i;j++)snap(.012+.018*j+rand()*.02,.3+.2*rand());
      let a=0,b=0;const spin=[210,172,248,190][i];layer(.03,.5,(t,p)=>{const n=white();a+=.6*(n-a);b+=.26*(a-b);return (a-b)*(.5+.5*Math.sin(t*spin))*Math.min(1,t/.03)*(1-p)**2*.5})
    },.07,.3);
    make('lodge',4,.34,.5,({ring,burst,thud})=>{
      burst(0,.03,1200,8600,2.2,6,.0002,.5);ring(0,.09,1310,720,.55,9,3,1.8,.6);ring(.001,.14,415,300,.6,12,4,1.4,.8);thud(0,.4,.7);
      for(let j=0;j<5;j++)burst(.02+rand()*.14,.01,1800,7600,.3+.3*rand(),6,.0003,.4)
    },.09,.35);
    // The eye burning: wet matter torn apart, a low throb under it and spatter on the deck.
    for(const [id,hold] of [['beam',.46],['rake',.66]])make(id,3,hold+.75,.68,({layer,ring,burst},i)=>{
      burst(0,.07,240,4800,1.5,6,.001,.7);ring(0,.16,96,410,.7,9,4,1.3,.7);
      let a=0,b=0,c=0,tear=1,goal=1,next=0,phase=0;const root=[61,52,70][i];
      layer(0,hold+.75,(t,p)=>{
        if(t>=next){goal=.25+1.1*rand();next=t+.006+.030*rand()}
        tear+=.012*(goal-tear);
        const body=Math.min(1,t/.012)*(t<hold?1:Math.exp(-(t-hold)*7)),n=white();
        a+=.45*(n-a);b+=.11*(a-b);c+=.016*(b-c);phase+=tau*(root+9*Math.sin(t*83)+13*tear)/rate;
        return ((a-b)*.62*tear+(b-c)*2.1*tear+.5*Math.sin(phase+1.7*Math.sin(phase*.5)))*body
      });
      for(let j=0;j<24;j++){const t=.04+rand()*(hold+.35);burst(t,.014+.03*rand(),700,6800,(.2+.5*rand())*(t<hold?1:.5),6,.0004,.4)}
      burst(hold,.6,420,3000,.34,3.4,.03,.6)
    },.05,.3);
    // The heavy gaze: the same torn matter with far more of it, and the deck groaning under the cut.
    make('sunder',3,1.9,.82,({layer,ring,burst,thud,tail},i)=>{
      thud(0,1.3,.66);burst(0,.1,160,6600,2.1,6,.0008,.7);ring(0,.24,70,300,.8,9,4,1.4,.7);ring(.002,.7,120,32,1.6,9,4.6,.9);
      let a=0,b=0,c=0,tear=1,goal=1,next=0,phase=0;const root=[43,38,48][i];
      layer(0,1.5,(t,p)=>{
        if(t>=next){goal=.35+1.1*rand();next=t+.005+.022*rand()}
        tear+=.014*(goal-tear);
        const body=Math.min(1,t/.008)*(t<.62?1:Math.exp(-(t-.62)*5.5)),n=white();
        a+=.5*(n-a);b+=.09*(a-b);c+=.011*(b-c);phase+=tau*(root+7*Math.sin(t*61)+10*tear)/rate;
        return ((a-b)*.62*tear+(b-c)*2.6*tear+.7*Math.sin(phase+2.1*Math.sin(phase*.5)))*body
      });
      for(let j=0;j<9;j++){const t=.05+.07*j+.03*rand();ring(t,.3+.2*rand(),420+380*rand(),160+90*rand(),.26,6,5,1.6,1.41)}
      for(let j=0;j<30;j++)burst(.04+1.2*rand(),.014+.03*rand(),600,6400,.2+.5*rand(),6,.0004,.4);
      tail(.5,1.4,1,4,.12)
    },.04,.25);
    // Steel splitting and what was under it going straight up.
    make('geyser',4,1.15,.80,({layer,ring,burst,thud,latch},i)=>{
      thud(0,1.7,.58);latch(0,.6,.6);burst(0,.12,90,6200,2.9,6,.0006,.7);ring(0,.4,150,34,1,10,5,1.8,.7);
      let a=0,b=0,c=0;const gush=[167,131,196,150][i];
      layer(0,1.1,(t,p)=>{const n=white();a+=.4*(n-a);b+=.08*(a-b);c+=.012*(b-c);
        return ((a-b)*.7*(.6+.4*Math.sin(t*gush))+(b-c)*2.5)*Math.min(1,t/.02)*Math.exp(-t*4.2)});
      for(let j=0;j<16;j++)burst(.10+rand()**.7*.95,.012+.03*rand(),420,5000,.25+.45*rand(),6,.0005,.5)
    },.06,.3);
    // Venom at work under the skin.
    make('sear',6,.34,.2,({layer,burst,ring},i)=>{
      let a=0,b=0;const hiss=[230,170,290,205,140,260][i];
      layer(0,.32,(t,p)=>{a+=.42*(white()-a);b+=.12*(a-b);return (a-b)*(.7+.3*Math.sin(t*hiss))*Math.min(1,t/.02)*(1-p)**2});
      burst(0,.08,110,640,1.1,6,.003,.5);for(let j=0;j<i%3;j++)ring(.03+.15*rand(),.05,300+300*rand(),700,.16,-8,7,.5)
    },.07,.35);
    // The wound. Long before the skin gives way something leans on it from the other side: a groan
    // too low to place, fibres that part one by one, the ribs at .62, then a throat that breathes
    // out while the thing walks up it.
    make('tear',3,3.3,.72,({layer,ring,burst,thud,bow,snap,wet,tail},i)=>{
      let phase=0,a=0,b=0,c=0,d=0,grip=0,hum=0;const root=[31,27,34][i];
      layer(0,3.25,(t,p)=>{
        const n=white();a+=.36*(n-a);b+=.06*(a-b);c+=.010*(b-c);d+=.0035*(n-d);
        const press=t<.62?(t/.62)**1.6:Math.exp(-(t-.62)*.95);
        phase+=tau*(root+13*Math.min(1,t/.62)-7*Math.max(0,p-.3))/rate;hum+=tau*(root*1.06)/rate;
        if(rand()<(t<.62?.002+.014*t:.013*Math.exp(-(t-.62)*2.4)))grip=.4+rand();grip*=.9982;
        const breath=Math.max(0,sin(Math.PI*cap((t-1.05)/1.9)))**1.4;
        return press*((a-b)*1.2*grip+(b-c)*1.3+1.05*sin(phase+1.5*sin(phase*.51))+.55*sin(hum))
          +breath*((b-c)*2.6*(.6+.4*sin(t*(23+3*i)))+d*9)
      });
      bow(.12,1.5,path(0,7,.33,60,1,9),[[126,.09,1],[247,.07,.8],[520,.04,.6]],path(0,0,.36,1,1,0),.7,.9,path(0,.75,.38,1.35,1,.7));
      for(let j=0;j<26;j++)burst(.1+.9*rand()**.6,.014+.05*rand(),300,4600,.2+.6*rand(),6,.0004,.5);
      for(let j=0;j<5;j++){const t=.6+.09*j+.03*rand();snap(t,.7);ring(t,.12,380-40*j,120,.45,8,6,2.1)}
      thud(.62,1.9,.5);ring(.62,1.1,88,26,1.7,6,4.4,.7);thud(.98,.9,.7);wet(.7,1.6,14,.55);
      tail(.66,2.4,1.1,4,.14)
    },.03,.25);
    make('seal',3,1.15,.58,({layer,ring,burst,thud,snap,wet})=>{
      let a=0,b=0;
      layer(0,.8,(t,p)=>{a+=.26*(white()-a);b+=.045*(a-b);return (a-b)*(.35+.65*Math.sin(t*(64+90*p))**2)*Math.min(1,t/.05)*(1-p)**1.3*1.1});
      for(let j=0;j<7;j++){const t=.44+.035*j+.02*rand();snap(t,.5);ring(t,.07,520-30*j,190,.30,8,6,2.4)}
      thud(.52,1.4,.56);ring(.52,.6,96,31,1,8,5,.7);wet(.55,.5,9,.5)
    },.06,.3);
  }

  function works(){
    // Machinery that still runs, far off.
    make('hammer',2,1.9,.46,({ring,burst,latch,thud})=>{
      burst(0,.58,140,2290,.7,3,.212,.35);latch(.338,.4,.54);
      thud(.353,1.3,.65);ring(.366,1.3,103,36,.9,13,4,.92);
      ring(.353,1.12,381,289,.2,5,5,.83);
      burst(.394,1.2,40,1400,1.71,6,.019,.6);
      latch(.828,.2,.49);latch(.879,.16,.81);
    },.12,.35);
    make('valve',2,2.36,.26,({ring,burst,latch})=>{
      latch(.03,.6,.67);latch(.111,.2,.81);
      burst(.117,1.96,330,6800,.62,4,.044,.86);
      burst(.196,1.48,181,1470,1.7,3,.14,.52);
      ring(.211,1.69,1108,772,.05,2,4,.95);latch(1.93,.24,1.11);
    },.14,.35);
    make('chain',3,1.6,.24,({ring,latch,burst},i)=>{
      let t=0;for(let n=0;n<7+2*i;n++){
        const y=.9-n*.06;
        latch(t,y*.8,.62+rand()*.32);ring(t,.39,1130,1014+rand()*47,y*.2,6,6,.41);burst(t,.12,410,4350,y*.4);
        t+=.04+.09*rand()+(rand()<.18?.2:0)
      }
    },.08,.35);
    // The building carries its own weight badly.
    make('creak',4,3.6,.27,({bow,thud,ring,comb},i)=>{
      const f=[176,132,228,151][i],line=[path(0,3,.35,26,.7,9,1,2),path(0,14,.5,5,.8,38,1,6),path(0,2,.8,19,1,40),path(0,30,.3,8,.55,24,1,3)][i];
      bow(.05,3.1,line,[[f,.5,1],[f*1.61,.42,.8],[f*2.73,.3,.9],[f*4.1,.2,.7],[f*6.3,.1,.5]],
        [path(0,0,.2,.6,.4,1,.6,.3,.75,.7,1,0),path(0,0,.1,.7,.45,.2,.8,1,1,0),path(0,0,.5,.4,.92,1,1,0),path(0,0,.08,1,.35,.2,.55,.8,1,0)][i],1,.95);
      if(i!==1){thud([2.96,0,2.9,.3][i],.35,.7);ring([2.96,0,2.9,.3][i],.5,90,48,.4,6,5,.6)}comb(83,.5,.35);comb(127,.45,.3)
    },0,.2);
    // Something heavy is pulled across a floor that ought to be empty. It stops when it is done.
    make('drag',3,3.7,.25,({bow,layer,thud,comb,dull},i)=>{
      const pulls=[[.05,1.1],[1.45,.9],[2.6,.8]].slice(0,i===1?2:3);
      for(const [t,len] of pulls){
        bow(t,len,path(0,18,.3,34+8*i,1,11),[[118,.12,.7],[214,.1,.9],[422,.06,.9],[930,.03,.6]],path(0,0,.14,1,.7,.7,1,0),.9,.9);
        let a=0,b=0;layer(t,len,(x,p)=>{a+=.12*(white()-a);b+=.02*(a-b);return (a-b)*4*sin(Math.PI*p)**.7*(.6+.4*sin(x*(51+9*i)))});
        thud(t+len*.97,.34,.8)
      }
      comb(97,.45,.3);comb(151,.4,.25);dull(2300)
    },.08,.25);
    // Far away, and it does not last. The distance has taken the edge off it.
    make('wail',4,4,.22,({layer,tail,dull,comb},i)=>{
      const o={...beasts.seer,size:[1.05,1.3,.92,1.16][i],grit:[.1,.5,.2,.35][i],fry:[13,31,19,24][i],rough:.05,chest:.2,air:.5,waver:.05,voice:.9};
      const line=[[0,.7,.2,1.5,.7,1.2,1,.6],[0,1.6,.3,1.3,1,.5],[0,.8,.5,.95,.7,1.7,1,1.1],[0,1.1,.25,1.6,.4,.9,.6,1.5,1,.5]][i],loud=[0,0,.1,.7,.35,1,.7,.6,1,0];
      throat({layer},.05,[2,1.3,2.3,1.8][i],{...o,pitch:[330,410,270,220][i],hz:line,open:[0,.2,.3,1,1,.3],loud});
      throat({layer},.09,[2,1.3,2.3,1.8][i],{...o,pitch:[332,206,404,331][i],hz:line,open:[0,.4,1,.6],loud,size:o.size*.9});
      tail(.5,3.2,.7,5,.22);comb(61,.55,.5);dull(1500)
    },0,.1);
    // Three blows on a pipe. Nothing in the works beats three times.
    make('knock',3,2.7,.24,({thud,ring,comb,dull},i)=>{
      const gap=[.42,.6,.33][i];
      for(let k=0;k<3;k++){
        const t=.02+gap*k*(1+.05*white()),v=[.8,.7,1][k];thud(t,v,.7);
        for(const [m,d,g] of [[1,.6,.4],[2.76,.3,.24],[5.4,.16,.12]])ring(t,d,[176,131,214][i]*m*1.01,[176,131,214][i]*m,g*v,6,5,.4)
      }
      comb(71,.6,.45);comb(113,.55,.4);dull(1900)
    },0,.15);
    // Wind finds a pipe.
    make('howl',2,5.4,.17,({layer},i)=>{
      let x=0,y=0,k=0,rr=0,tick=0;const line=[path(0,210,.3,330,.6,265,1,190),path(0,300,.4,240,.75,410,1,280)][i],r=.9975;
      let x2=0,y2=0,k2=0;layer(0,5.4,(t,p)=>{
        if(!(tick++&63)){const f=line(p)*(1+.02*sin(t*2.3));k=2*r*Math.cos(tau*f/rate);k2=2*r*Math.cos(tau*f*2.02/rate);rr=r*r}
        const n=white(),s=k*x-rr*y+n*.012;y=x;x=s;const q=k2*x2-rr*y2+n*.006;y2=x2;x2=q;
        return (s+q)*sin(Math.PI*p)**1.3*(.8+.2*sin(t*3.7))
      })
    },.04,0);
    // The lock gates have a motor, a rail and a weight of their own.
    make('gateOpen',2,1.35,.56,({latch,thud,bow,layer,burst},i)=>{
      latch(0,.9,.55);thud(.01,.8,.8);latch(.07,.5,.8);
      let ph=0;layer(.06,.95,(t,p)=>{ph+=tau*(46+34*Math.min(1,p*3)+3*sin(t*70))/rate;return .55*Math.min(1,t/.08)*Math.min(1,(1-p)*8)*sin(ph+1.6*sin(ph*2.02)+.6*sin(ph*5))});
      bow(.08,.92,path(0,20,.3,64,1,48),[[230+30*i,.1,1],[461,.07,.8],[1010,.04,.5],[1870,.03,.3]],path(0,0,.12,.9,.9,.8,1,0),.55,.7);
      for(let k=0;k<6;k++)latch(.12+.13*k+.02*rand(),.2,.9+.3*rand());burst(.02,.8,220,2600,.8,2.4,.06,.5)
    },.05,.25);
    make('gateClose',2,.8,.54,({latch,bow,burst,layer},i)=>{
      latch(0,.9,.7);burst(.01,.3,400,4200,1.1,4,.01,.7);
      bow(.02,.62,path(0,30,1,120),[[260,.08,1],[533,.06,.8],[1190,.04,.5]],path(0,.2,.8,1,1,0),.7,.8);
      let ph=0;layer(.02,.6,(t,p)=>{ph+=tau*(52+60*p)/rate;return .5*p*sin(ph+1.5*sin(ph*2))*Math.min(1,(1-p)*12)})
    },.05,.25);
    // Brakes, then the full weight at .35. The runtime starts it early for that.
    make('gateStop',3,1.9,.74,({bow,thud,ring,latch,burst,tail},i)=>{
      bow(0,.34,path(0,210,1,60),[[1180+140*i,.05,1],[1930,.04,.8],[3100,.02,.4]],path(0,.3,.5,.7,1,.1),.35,.5);
      thud(.352,1.6,.56);ring(.352,.8,112,33,1.6,10,4.6,1);latch(.355,.9,.5);latch(.42,.4,.7);
      for(const m of [1,1.63,2.71])ring(.353,.8,186*m*1.01,186*m,.22,6,5,.6);burst(.353,.5,40,1500,2.6,5,.001,.75);tail(.4,1.4,1.1,4,.12)
    },.06,.25);
    // The menu is part of the ship.
    make('uiMove',3,.09,.15,({ring,burst})=>{burst(0,.012,1400,7000,1.2,6,.0004);ring(0,.05,620,540,.5,8,6,.4)},.05,.2);
    make('uiPress',2,.32,.30,({latch,thud,burst})=>{thud(0,.6,1.2);latch(.002,.6,.8);burst(.01,.12,200,2200,.5,5,.01);latch(.09,.3,1.1)},.05,.2);
    make('uiBack',2,.28,.26,({latch,thud})=>{latch(0,.5,.62);thud(.03,.6,.9);latch(.07,.25,.5)},.05,.2);
    make('uiStart',1,2.6,.62,({shock,thud,ring,burst,bow,tail})=>{
      shock(0,2.4,.0018);thud(0,1.6,.55);ring(.001,1.3,110,29,2.2,8,4.4,.8);burst(0,.3,120,3600,1.8,5,.0008,.7);
      bow(.02,1,path(0,90,1,8),[[174,.3,1],[297,.24,.8],[560,.14,.5]],path(0,.9,1,0),.5,.8);tail(.08,2.4,1.4,5,.14)
    })
  }
  function dread(){
    // A bare foot with more weight than a man, and claws that find the grating.
    make('tread',5,1.1,.74,({thud,ring,burst,bow,comb,dull},i)=>{
      thud(0,.8,.7);thud(.07+.02*rand(),.6,1.1);ring(.004,.34,118,52,.6,8,5,.7);burst(.002,.09,260,2600,1.5,5,.002,.5);
      for(let k=0;k<3;k++){const t=.02+.03*k+.014*rand();ring(t,.07,2300+500*rand(),1700,.16,8,6,.8);burst(t,.012,1400,6400,.5,5,.0003)}
      bow(.16,.34,path(0,30,1,9),[[205+20*i,.22,1],[377,.16,.7],[811,.08,.5]],path(0,0,.2,.5,1,0),.5,.9);
      burst(.1,.3,200,1500,.4,3,.05,.5);comb(67,.5,.35);comb(109,.4,.25);dull(4200)
    },.07,.35);
    // Breath on the back of the neck: in, a wait, and out through something wet.
    make('nape',4,2.95,.27,({layer,wet,dull},i)=>{
      const o={...beasts.reaper,voice:0,air:1,chest:.3,rough:.1,waver:.05,grit:[.5,.7,.35,.6][i],fry:[19,13,31,23][i],size:[.8,.72,.9,.66][i],pitch:48};
      throat({layer},.03,[1,.8,1.1,.7][i],{...o,size:o.size*1.18,hz:[0,1,1,1.2],open:[0,.2,.7,.6,1,.3],loud:[0,0,.5,.18,.85,.5,1,0]});
      throat({layer},1.25,[1.4,1.5,1.1,1.55][i],{...o,voice:[.1,.24,.05,.16][i],hz:[0,.9,1,.5],open:[0,.55,.3,.8,1,.1],loud:[0,0,.12,1,.4,.45,.7,.16,1,0]});
      wet(.9,1.4,8,.24);dull(6500)
    },.04,.2);
    // Something runs through a duct, stops to listen, and runs on.
    make('vent',3,2.6,.34,({chitter,ring,thud,comb,dull},i)=>{
      for(const [t,len] of [[[0,.8],[1.12,1.1]],[[0,1.5],[1.86,.3]],[[0,.34],[.62,1.6]]][i]){
        chitter(t,len,[13,17,11][i],25,1.1,1500);
        for(let x=0;x<len;x+=.1+.06*rand()){thud(t+x,.22,1.25);ring(t+x,.14,440+90*rand(),390,.22,4,5,.5)}
      }
      comb(7.3,.6,.5);comb(11.9,.5,.4);comb(89,.4,.3);dull(4300)
    },.07,.3);
    // Two voices without a voice. The words were never there.
    make('hiss',4,2.3,.2,({layer,burst},i)=>{
      for(const [late,size,g] of [[0,1.15,1],[.31+.07*i,1.4,.38]])for(let t=.04+late;t<1.85;){
        const len=.07+.15*rand()**1.5;
        throat({layer},t,len,{...beasts.seer,voice:0,air:1,chest:0,grit:.05,size:size*(1+.06*white()),pitch:120,hz:[0,1,1,1],
          open:[0,rand(),.5,rand(),1,rand()],loud:[0,0,.25,g*(.5+.5*rand()),.6,g*.3,1,0]});
        if(rand()<.4)burst(t+len*.9,.08,4300,9800,.5*g,4,.018);
        t+=len+.02+.05*rand()+(rand()<.28?.2:0)
      }
    },0,.1);
    // The whole weight of something against a shut bulkhead.
    make('ram',3,3.9,.9,({shock,thud,ring,burst,latch,tail,comb},i)=>{
      const hz=[58,71,64][i],hits=i===1?[[0,.6],[.47,1]]:[[0,1]];
      for(const [t,v] of hits){
        shock(t,2.2*v,.002);thud(t,1.7*v,.45);burst(t,.7,40,1300,2.4*v,5,.001,.7);
        for(const [m,d,g] of [[1,1.9,.7],[1.58,1.5,.5],[2.41,1.2,.42],[3.9,.8,.25],[6.1,.5,.14]])ring(t,d,hz*m*1.015,hz*m,g*v,4,5,.5);
        for(let k=0;k<4;k++)latch(t+.05+.06*k+.04*rand(),.3*v/(1+k*.5),.7+.5*rand())
      }
      tail(hits.at(-1)[0]+.09,3,1.5,6,.11);comb(131,.45,.3)
    },.06,.3);
    // Three claws are drawn along a wall, without hurry.
    make('claw',3,3.3,.21,({bow,burst,comb,dull},i)=>{
      for(const [f,g,late] of [[1,1,.05],[1.09,.7,.11],[.93,.6,.02]])
        bow(late,2.9,path(0,14,.3,46+9*i,.5,17,.8,74,1,30),[[512*f,.016,.7],[1130*f,.022,1],[2090*f,.016,.9],[3710*f,.011,.7]],
          [path(0,0,.15,.6,.45,.3,.7,1,.97,.9,1,0),path(0,0,.3,.9,.42,.15,.6,.7,.95,1,1,0),path(0,0,.6,.7,.95,1,1,0)][i],1.3*g,1,path(0,.8,.3,1.12,.48,.84,.8,1.3,1,.95));
      burst(.05,2.8,1500,7000,.1,.5,.4);comb(23,.4,.3);comb(97,.5,.3);dull(5200)
    },.06,.2);
    // Somebody was still alive in here.
    make('cutoff',3,3.7,.34,({layer,snap,wet,thud,tail,comb,dull},i)=>{
      const o={...beasts.seer,size:[1,1.1,.92][i],grit:.25,fry:26,rough:.06,sub:.05,chest:.3,air:.5,wave:5,waver:.06,voice:.95,pitch:[262,338,204][i]};
      const n=[1.15,.85,1.4][i],t=.04+n;
      throat({layer},.04,n,{...o,hz:[0,.7,.25,1.25,.7,1.45,1,1.5],open:[0,.3,.25,.9,1,1],loud:[0,0,.12,.7,.9,1,1,1]});
      snap(t,.9);snap(t+.05,.6);snap(t+.11,.4);wet(t,.4,9,.6);thud(t+.02,.8,.6);
      tail(.3,3.1,.8,5,.2);comb(83,.55,.5);comb(139,.5,.4);dull(1800)
    },0,.1);
    // A loudspeaker that should have no power.
    make('radio',3,3,.31,({layer,burst,latch,comb},i)=>{
      let a=0,b=0,gate=1,tick=0;latch(0,.35,1.3);
      layer(.02,2.8,(t,p)=>{
        if(!(tick++%900))gate=rand()<.2?.1:.5+.5*rand();a+=.4*(white()-a);b+=.08*(a-b);
        return gate*(.24*(a-b)+.05*Math.sign(sin(tau*100*t)))*Math.min(1,(1-p)*12)
      });
      for(let t=.3;t<2.3;){
        const len=.12+.25*rand();
        throat({layer},t,len,{...beasts.seer,size:1.35,chest:0,voice:.75,air:.5,grit:.6,fry:70,rough:.1,waver:.05,pitch:[108,171,90][i],
          hz:[0,.9+.3*rand(),1,.7+.4*rand()],open:[0,rand(),.5,rand(),1,rand()],loud:[0,0,.2,1,.8,.7,1,0]});
        t+=len+(rand()<.3?.27:.04)
      }
      for(let k=0;k<6;k++)burst(2.6*rand(),.01,900,8000,1.6,5,.0002);
      latch(2.84,.3,1.2);comb(4.1,.5,.5);comb(73,.4,.25)
    },.03,.2);
    // A small part comes loose and rolls away. Parts do not come loose by themselves.
    make('loose',3,2.8,.36,({latch,ring,layer,comb},i)=>{
      const f=[2140,1630,2790][i];let t=0,gap=.36,v=1,ph=0;
      for(let k=0;k<7;k++){latch(t,.5*v,1.1);ring(t,.28,f*1.01,f,.5*v,5,5,.3);ring(t,.2,f*2.31,f*2.3,.2*v,5,6,.3);t+=gap;gap*=.66;v*=.72}
      layer(t,1.3,(x,p)=>{ph+=tau*(9+16*p)/rate;return .24*(1-p)**1.4*Math.max(0,sin(ph))**3*(white()*.6+sin(tau*f*.61*x))});
      comb(61,.4,.3)
    },.07,.2)
  }
  // What the works still do by themselves, and what walks above them.
  function plant(){
    // Steam in a main: the pitches of the pipe, and a hiss on top.
    bed('flow',13.7,32000,1,.05,({out,swell,noise})=>{
      const set=[1,2,3,4,5,6].map(n=>[tuned(87*n*(1+.012*n),8+2*n),6/n**.55]),hi=soft(5200),lo=soft(1500),a=swell(.15),b=swell(.44);
      noise(out,t=>{const n=white(),h=hi(n);let v=.1*(h-lo(h));for(const [f,g] of set)v+=g*f(n);return v*(.72+.2*a(t)+.08*b(t))})
    });
    // Iron under current.
    bed('mains',6,32000,1,.05,({out,swell,still,noise})=>{
      const a=swell(.5),hum=[[120,1],[240,.52],[360,.4],[480,.17],[600,.2],[840,.09],[1080,.06]].map(([f,g])=>[tau*f,g,tau*rand()]),hi=soft(6500),lo=soft(1800);
      still(out,t=>{let v=0;for(const [w,g,p] of hum)v+=g*sin(w*t+p);return v*(1+.07*a(t))});
      noise(out,t=>{const h=hi(white());return (h-lo(h))*.5*Math.max(0,sin(tau*120*t))**6})
    });
    // A drive inside its casing. The bearing is worn on one side.
    bed('motor',10.3,16000,1,.05,({out,fit,swell,still,noise,hz})=>{
      const w=tau*fit(24.2),a=swell(.2),b=swell(.5),hi=soft(700,hz),lo=soft(90,hz),worn=tuned(318,5,hz);
      still(out,t=>(.5*sin(w*t)+.34*sin(2*w*t+1.1)+.2*sin(3*w*t+.4)+.16*sin(4*w*t+2)+.06*sin(7*w*t))*(.85+.15*a(t)));
      noise(out,t=>{const n=white(),v=hi(n);return (v-lo(v))*1.2*(.7+.3*sin(w*t))+5*worn(n)*(.5+.5*sin(w*t*.5))**3*(.7+.3*b(t))})
    });
    // A drum with a fire in it.
    bed('fire',12.4,32000,1,.035,({out,swell,noise,blow})=>{
      const a=swell(.4),b=swell(1.7),c=swell(4.3),x=soft(210),y=soft(210),hi=soft(1500),lo=soft(380);
      noise(out,t=>{const n=white(),v=hi(n);return (2.6*y(x(n))+.16*(v-lo(v)))*(.7+.16*a(t)+.14*b(t)+.1*c(t))});
      for(let k=0;k<96;k++){
        const g=.05+.5*rand()**5,len=.002+.009*rand(),w=tau*(700+2900*rand()),h=soft(900);
        blow(12.4*rand(),len*5,.5,x=>{const n=white();return g*Math.exp(-x/len)*(n-h(n)+.5*sin(w*x))})
      }
    });
    // The nest breathes. It has no mouth, only volume.
    bed('flesh',21,16000,2,.05,({out,fit,swell,still,noise,blow,hz})=>{
      const lung=t=>{const p=t/7%1;return p<.42?sin(Math.PI*p/.42)**1.6:.72*sin(Math.PI*(p-.42)/.58)**2.4};
      out.forEach((line,ear)=>{
        const hi=soft(330+40*ear,hz),lo=soft(110,hz),x=tuned(168-9*ear,5,hz),w=tau*fit(36+.09*ear),a=swell(.19);
        still([line],t=>.13*(sin(w*t)+.4*sin(2*w*t+1))*(.7+.3*a(t)));
        noise([line],t=>{const n=white(),v=hi(n);return ((v-lo(v))*1.1+3*x(n))*(.06+lung(t))})
      });
      for(let k=0;k<4;k++){const q=soft(480,hz),r=soft(480,hz);blow(3+5*k+rand(),.5,.2+.6*rand(),(x,p)=>1.7*r(q(white()))*sin(Math.PI*p)**2*(.5+.5*sin(tau*(19+9*p)*x)))}
    });
    // Pressure runs down the main overhead and shakes its brackets.
    make('surge',3,6.2,.27,({layer,latch,comb},i)=>{
      const set=[[118,7,5],[239,8,4.5],[364,9,3],[611,9,2]].map(([f,q,g])=>[tuned(f,q),g]),hi=soft(4200),lo=soft(900),top=[.5,.42,.58][i];
      layer(0,6.2,(t,p)=>{
        const n=white(),h=hi(n),k=p<top?sin(p/top*Math.PI/2)**2.2:Math.cos((p-top)/(1-top)*Math.PI/2)**1.4;
        let v=.22*k*(h-lo(h));for(const [f,g] of set)v+=g*f(n);return k*v
      });
      for(let k=0;k<9+3*i;k++)latch(6.2*(top+.16*white()),.05+.06*rand(),.5+.4*rand());
      comb(29,.5,.35);comb(71,.4,.25)
    },.06,.2);
    // Water hammer in a dead pipe. It runs away along the wall.
    make('bang',4,3.6,.32,({thud,ring,burst,comb,dull},i)=>{
      const f=[148,121,187,133][i];let t=.01,gap=[.16,.34,.11,.24][i];
      for(let k=0;k<[6,4,7,5][i];k++){
        const v=[.5,.8,1,.75,.55,.4,.3][k];thud(t,.9*v,.6);burst(t,.05,300,2600,1.2*v,6,.0004);
        for(const [m,d,g] of [[1,.7,.4],[2.76,.4,.26],[5.4,.22,.12],[8.9,.12,.05]])ring(t,d,f*m*1.012,f*m,g*v,6,5,.4);
        t+=gap*(1+.25*white());gap*=[1.14,.9,1.2,1.05][i]
      }
      comb(47,.55,.4);comb(89,.5,.35);dull(2400)
    },0,.2);
    // A motor that should be dead turns over, catches, runs for a while and chokes.
    make('engine',2,10.5,.3,({layer,latch,comb,dull},i)=>{
      const speed=i?path(0,0,.05,5,.1,1,.16,7,.22,2,.27,9,.36,21,.7,23,.82,12,.92,4,1,0):path(0,0,.06,7,.13,3,.2,11,.3,24,.6,26,.66,17,.72,25,.86,10,1,0);
      const chest=tuned(98,4),pipe=tuned(204,5),low=soft(420);let ph=0,last=0,spark=1;
      latch(.02,.12,.5);
      layer(.05,10.3,(t,p)=>{
        const f=speed(p);ph+=f/rate;const c=ph|0;if(c!==last){last=c;spark=rand()<.1?.25:.7+.45*rand()}
        const x=ph-c,k=Math.exp(-x*5.5)*Math.min(1,x*40)*spark*cap(f/9),e=k*(1+.8*white());
        return 2.4*chest(e)+3*pipe(e)+2.8*k*low(white())
      });
      comb(53,.5,.4);comb(101,.45,.3);dull(1900)
    },.05,.15);
    // Sheet metal comes down in another room.
    make('sheet',3,3.6,.32,({shock,burst,ring,comb,dull},i)=>{
      const f=[207,164,243][i];let t=.01,gap=[.34,.46,.28][i],v=1;
      for(let k=0;k<7;k++){
        shock(t,.8*v,.0012);burst(t,.3*v+.05,120,3400,1.5*v,5,.0006,.6);
        for(const [m,d,g] of [[1,1.1,.34],[1.41,.9,.3],[2.13,.8,.24],[2.94,.6,.2],[3.71,.5,.14],[5.3,.3,.1]])ring(t,d*(.35+.65*v),f*m*(1+.02*v),f*m,g*v,4,5,.8);
        t+=gap*(1+.12*white());gap*=.62;v*=.66
      }
      comb(67,.5,.4);comb(109,.45,.35);dull(2300)
    },.05,.2);
    // One foot on the floor above: the slab takes the weight, the claws find it a moment later.
    make('above',6,1.15,.8,({thud,ring,burst,comb,dull},i)=>{
      const heel=.09+.02*(i%3);thud(0,1,.8);ring(0,.46,112,54,1,7,5,.8);burst(.004,.3,70,760,2.8,5,.002,.6);
      thud(heel,.6,1.1);burst(heel,.12,220,1900,1,6,.001);
      for(const m of [1,1.7,2.6])ring(.02+.03*rand(),.34,[212,187,239,201,226,176][i]*m*1.01,[212,187,239,201,226,176][i]*m,.24/m,7,5,.6);
      comb(23,.45,.35);comb(61,.4,.3);dull(1500)
    },0,.25);
    // What the step shakes loose from the ceiling.
    make('grit',4,1.4,.13,({burst})=>{for(let k=0;k<46;k++){const t=.05+1.2*rand()**1.7;burst(t,.006+.01*rand(),1900,7600,.25+.75*rand(),5,.0004)}},.08,.2)
  }
  // A loop without a seam. What turns or hums fits a whole number of times and closes on itself. Noise runs
  // past the end and is folded over the beginning, and a blow that rings past the end goes on at the start.
  // loud is the level of the whole, not of its peak.
  function bed(id,seconds,hz,ears,loud,compose){
    jobs.push(()=>{
      const n=Math.round(seconds*hz),fade=Math.round(.8*hz),buf=sampleBuffer(n,ears,hz),out=Array.from({length:ears},(_,i)=>buf.getChannelData(i));
      const fit=f=>Math.max(1,Math.round(f*seconds))/seconds;
      const swell=f=>{const w=tau*fit(f),p=tau*rand();return t=>sin(w*t+p)};
      const still=(lines,fn)=>{for(let i=0;i<n;i++){const v=fn(i/hz);for(const l of lines)l[i]+=v}};
      const noise=(lines,fn)=>{
        for(let i=0;i<n+fade;i++){
          const v=fn(i/hz)*(i<fade?Math.sqrt(i/fade):i<n?1:Math.sqrt(1-(i-n)/fade));
          for(const l of lines)l[i<n?i:i-n]+=v
        }
      };
      const blow=(at,len,pan,fn)=>{
        const from=Math.round(at*hz)+n,m=Math.round(len*hz),a=ears>1?Math.sqrt(1-pan):1,b=Math.sqrt(pan);
        for(let i=0;i<m;i++){const v=fn(i/hz,i/m)*Math.min(1,(m-i)/64),j=(from+i)%n;out[0][j]+=a*v;if(ears>1)out[1][j]+=b*v}
      };
      compose({out,fit,swell,still,noise,blow,hz});
      let e=0;for(const l of out)for(let i=0;i<n;i++)e+=l[i]*l[i];
      const g=loud/Math.sqrt(e/(n*ears));for(const l of out)for(let i=0;i<n;i++)l[i]=Math.tanh(l[i]*g);
      clips.set(id,buf)
    })
  }
  // Old ventilation: a weight in the low end that both ears share, breath in the ducts, and the few pitches
  // the ducts like.
  function draught(){
    bed('air',22.7,16000,2,.05,({out,swell,noise,hz})=>{
      const a=swell(.09),b=swell(.18),c=swell(.31),deep=soft(58,hz);
      noise(out,t=>deep(white())*1.6*(1+.3*a(t)));
      out.forEach((line,ear)=>{
        const hi=soft(460+70*ear,hz),lo=soft(125,hz),x=tuned(93+2*ear,14,hz),y=tuned(141-3*ear,18,hz),z=tuned(227+5*ear,16,hz);
        noise([line],t=>{const n=white(),v=hi(n);return (v-lo(v))*(.46+.14*b(t))+4*(x(n)*(1+.5*a(t))+.7*y(n)*(1+.5*b(t))+.35*z(n)*(1+.6*c(t)))})
      })
    })
  }
  // Something heavy still runs under the floors. One stroke down, one back, a breath between them, and now
  // and then it is late. The halls it crosses take everything off it but the weight.
  function engineRoom(){
    bed('works',29.6,16000,2,.05,({out,fit,swell,still,blow,hz})=>{
      const beats=19,turn=29.6/beats,far=swell(.034);
      out.forEach((line,ear)=>{
        const w=[29.3,58.6,87.8,117.3].map(f=>tau*fit(f+.07*ear)),d=swell(.24);
        still([line],t=>(.05*sin(w[0]*t)+.09*sin(w[1]*t+1)+.1*sin(w[2]*t+2)+.08*sin(w[3]*t))*(.8+.2*d(t)))
      });
      const hit=(at,g,pan,dark)=>{
        const p=soft(dark,hz),q=soft(dark,hz);let ph=0;
        blow(at,.9,pan,x=>{ph+=tau*(56+38*Math.exp(-x*22))/hz;return g*Math.min(1,x/.005)*((.7*sin(ph)+.45*sin(2*ph+.6)+.2*sin(3*ph))*Math.exp(-x*7.5)+6*q(p(white()))*Math.exp(-x*8))})
      };
      for(let k=0;k<beats;k++){
        const at=k*turn+.2+(k===7?.12:.02*white()),v=(k===7?.45:k===13?.65:.85+.15*rand())*(.74+.26*far(at));
        hit(at,v,.45,330);hit(at+.21,.34*v,.8,220);hit(at+.39,.2*v,.2,160);
        for(const [f,d,g] of [[83,.13,.5],[117,.11,.42],[189,.08,.24]])blow(at+turn*.53,7*d,.55,x=>1.1*g*v*Math.min(1,x/.012)*sin(tau*f*x)*Math.exp(-x/d));
        const hi=soft(620,hz),lo=soft(240,hz);blow(at+.16,.7,.6,(x,p)=>{const n=hi(white());return (n-lo(n))*1.5*v*sin(Math.PI*p)**2})
      }
    })
  }

  function squall(){
    // Stereo rain on corrugated steel.
    function rainfield(id,seconds){
      const length=Math.ceil(rate*seconds),fade=Math.floor(.23*rate);
      const buf=sampleBuffer(length,2);
      const l=buf.getChannelData(0),r=buf.getChannelData(1);
      for(let channel=0;channel<2;channel++){
        const s=channel?r:l;
        let low=0,mid=0,top=0,bottom=0;
        for(let j=0;j<length+fade;j++){
          const n=white(),t=j/rate;
          top+=.79*(n-top);mid+=.29*(top-mid);
          low+=.052*(mid-low);bottom+=.0056*(low-bottom);
          const gust=.89+.107*sin(t*1.72+channel*.8)+.048*sin(t*6.6);
          const v=gust*(.028*(top-mid)+.103*(mid-low)+.18*(low-bottom));
          if(j<length)s[j]=v*Math.min(1,j/fade);
          else s[j-length]+=v*(1-(j-length)/fade)
        }
      }
      // Each transient has an independent hit position, wet attack and
      // pitched cavity chirp. Wrap every tail to keep loop seams continuous.
      for(let k=0;k<Math.round(seconds*128);k++){
        const start=Math.floor(rand()*length),pan=rand(),a=Math.sqrt(1-pan),b=Math.sqrt(pan);
        const amp=.136*(.15+.85*rand()**2);
        const lengthS=.009+rand()*.022;
        const decay=Math.exp(-6/(lengthS*rate));
        const w=tau*(1630+rand()*5350)/rate;
        let gain=amp,phase=0,impact=1;
        for(let j=0;j<Math.ceil(lengthS*rate);j++){
          phase+=w*(1-.28*impact);
          const t=gain*(white()*impact+.29*sin(phase)+.15*sin(phase*1.86));
          const i=(start+j)%length;l[i]+=a*t;r[i]+=b*t;
          impact*=.985;gain*=decay
        }
      }
      clips.set(id,buf)
    }
    jobs.push(()=>rainfield('downpour',5.87));engineRoom();
    make('thunder',2,4.58,.81,({burst,ring})=>{
      burst(0,.12,940,6800,1.2,6,.002,.87);
      burst(.013,.83,75,1680,1.62,5,.024,.79);
      burst(.06,3.91,21,231,3.1,4,.11,.62);
      for(let i=0;i<8;i++){
        const t=.04+2.21*rand()**2,k=1.25/(1+t);
        burst(t,.81+rand()*1.36,28,320+440*rand(),k*1.65,5,.03+rand()*.12,.76);
        ring(t,.63+rand()*.94,77+38*rand(),28+19*rand(),k*.124,6,5,1.57);
      }
    },.08,.3)
  }

  // The main chamber has multiple long slab returns; the side rooms have
  // denser and earlier metallic echoes, with shorter decay at high frequencies.
  function response(duration,taps,level){
    const hz=ctx.sampleRate,length=Math.ceil(hz*duration),ir=ctx.createBuffer(2,length,hz);
    for(let ch=0;ch<2;ch++){
      const s=ir.getChannelData(ch);let v=0,res=0;
      for(let i=0;i<length;i++){
        const t=i/hz,p=t/duration;
        v+=(.61-.51*p)*(white()-v);res+=.081*(v-res);
        if(t>.016)s[i]=(v*.044+res*.061)*cap((t-.016)*38)*Math.exp(-6.7*p)*Math.sqrt(48000/hz)
      }
      for(const t of taps){
        const j=Math.round(hz*(t+rand()*.0027)),amp=(.33+.18*rand())*Math.exp(-9*t);
        for(let i=0;i<Math.ceil(.018*hz);i++){
          const a=tau*i/hz;
          s[j+i]+=amp*((i===0?1:0)+Math.exp(-i/(hz*.004))*(.037*sin(a*551)+.021*sin(a*1514)+.011*sin(a*2771)));
        }
      }
    }
    const convolution=ctx.createConvolver(),mix=ctx.createGain();
    convolution.normalize=false;convolution.buffer=ir;mix.gain.value=level;
    convolution.connect(mix);mix.connect(fxBus);
    return {convolution,mix}
  }
  function acoustics(){
    room=response(2.14,[.043,.059,.078,.106,.137,.181,.217,.297,.344],.31);
    vault=response(1.24,[.012,.017,.026,.039,.056,.086,.115,.164,.215],0);
  }
  // How much of each air a kind of room holds.
  const airs={yard:{air:.45,works:.7},store:{air:.95,works:.7},quarters:{air:.9,works:.45},hall:{air:.6,works:1.25},nest:{air:.35,works:.3,flesh:1.2},cistern:{air:.85,works:.6},mess:{air:.95,works:.4}};
  const tracks=new Set(),layers={},drifts=new Set(),stations=hums.map(([kind,x,y,z,vol=1,speed=1])=>({kind,point:{x,y,z},vol,speed,live:null}));
  let here=null,theme='',attended=0,mood=1,moodAt=0;
  function ambience(){
    background=ctx.createGain();background.gain.value=.83;background.connect(airBus);
    skyTone=ctx.createBiquadFilter();skyTone.type='lowpass';skyTone.Q.value=-2;
    skyTone.connect(background);
    const loop=(id,destination)=>{
      const src=ctx.createBufferSource(),g=ctx.createGain();g.gain.value=0;
      src.loop=true;src.buffer=clips.get(id);src.connect(g);g.connect(destination);
      src.start(0,rand()*src.buffer.duration);return g
    };
    for(const id of ['air','works','flesh'])layers[id]=loop(id,background);
    downpour=loop('downpour',skyTone);
    climate();
    lastAmbient=ctx.currentTime+5;nextScare=ctx.currentTime+11
  }
  // The room under the listener sets the air. The machine below does not always run as hard.
  function breathe(now){
    here=place?.(head.x,head.z)??null;const name=here?.theme??'yard',turn=now>moodAt;
    if(turn){moodAt=now+22+34*rand();mood=rand()<.22?.12:.6+.5*rand()}
    if(name===theme&&!turn)return;
    const slow=theme===''?.4:name===theme?4:.9;theme=name;const mix=airs[name]??airs.yard;
    for(const id in layers)layers[id].gain.setTargetAtTime((mix[id]??0)*(id==='works'?mood:1),now,slow)
  }
  // Only what stands near is heard, and only that costs anything. Another room counts as further away.
  function attend(now){
    if(now<attended)return;attended=now+.4;
    const near=stations.map(o=>{const {x,y,z}=o.point;return [Math.hypot(x-head.x,y-head.y,z-head.z)+(place&&place(x,z)!==here?9:0),o]}).sort((a,b)=>a[0]-b[0]);
    near.forEach(([d,o],i)=>{
      if(!o.live&&i<6&&d<24){
        const node=ctx.createBufferSource(),fade=ctx.createGain();node.loop=true;node.buffer=clips.get(o.kind);node.playbackRate.value=o.speed;
        fade.gain.value=0;fade.gain.setTargetAtTime(1,now,.5);fade.connect(background);
        const e=spatial(node,o.point,o.vol,fade,3.2);tracks.add(e);node.start(0,rand()*node.buffer.duration);o.live={node,fade,e}
      }else if(o.live&&(i>7||d>28)){
        const {node,fade,e}=o.live;o.live=null;fade.gain.setTargetAtTime(0,now,.4);node.stop(now+2);
        node.onended=()=>{tracks.delete(e);node.disconnect();e.direct.disconnect();e.stereo.disconnect();fade.disconnect();for(const s of e.sides){s.shade.disconnect();s.delay.disconnect();s.amp.disconnect()}}
      }
    })
  }
  function climate(){
    if(!downpour||Math.abs(covered-previousRoof)<.01&&precipitation===previousRain)return;
    previousRoof=covered;previousRain=precipitation;
    const t=ctx.currentTime,amount=Math.sqrt(precipitation);
    // Behind a wall only the weight of it is left.
    skyTone.frequency.setTargetAtTime(Math.min(ctx.sampleRate*.46,14100-13550*covered),t,.108);
    downpour.gain.setTargetAtTime(amount*(1.28-1.12*covered),t,.115)
  }
  function weather(rain,flash){
    precipitation=Number.isFinite(rain)?cap(rain):0;
    climate();
    const lit=Number.isFinite(flash)?cap(flash):0;
    if(ctx&&!failed&&!muted&&lit>.16&&lastFlash<=.16&&ctx.currentTime>nextPeal){
      // Optical and acoustic arrivals are deliberately separated. The
      // softer return in the opposite ear suggests a distant canyon wall.
      const pan=white()*.78,delay=.36+rand()*.78;
      nextPeal=ctx.currentTime+3.2;
      voice('thunder',null,.74,pan,delay,.127);
      voice('thunder',null,.29,-pan*.79,delay+.27,.137)
    }
    lastFlash=lit
  }
  function gain(){
    if(master){
      master.gain.setTargetAtTime(level,ctx.currentTime,.016);
      gameplay.gain.setTargetAtTime(muted?0:1,ctx.currentTime,.016)
    }
  }
  function mix(sfx,air){
    if(Number.isFinite(sfx))fxLevel=cap(sfx);
    if(Number.isFinite(air))airLevel=cap(air);
    if(!fxBus)return;
    const t=ctx.currentTime;
    fxBus.gain.setTargetAtTime(fxLevel,t,.019);
    airBus.gain.setTargetAtTime(airLevel,t,.027);uiBus.gain.setTargetAtTime(fxLevel,t,.019);
    if(previewLevel)previewLevel.gain.setTargetAtTime(previewType==='sfx'?fxLevel:airLevel,t,.018)
  }
  // Build the sound bank in parallel with the geometry and shader work.
  // Environments without Blob workers run the same jobs in short slices.
  weapons();impacts();marine();ordnance();creatures();accents();works();draught();squall();dread();plant();
  const run=i=>{
    seed=(Math.imul(i+1,2654435761)^441247821)>>>0;for(let k=0;k<4;k++)rand();
    jobs[i]()
  };
  if(baking){
    for(let i=share;i<jobs.length;i+=crew)run(i);
    const waves=[];
    for(const [id,buf] of clips)waves.push([id,buf.channels,buf.sampleRate]);
    return {waves}
  }
  function renderBank(factory,plan){
    const data=factory([],true,plan);
    self.postMessage(data,data.waves.flatMap(([,channels])=>channels.map(c=>c.buffer)))
  }
  // What is still to be made here, and the threads that are making the rest.
  let left=jobs.map((_,i)=>i),waiting=false,ear=null;
  const hands=new Set();
  function warm(){
    if(!left.length||failed)return;
    const end=performance.now()+5;
    try{do{run(left.shift())}while(left.length&&performance.now()<end)}
    catch(e){failed=true;console.warn('Synthesis unavailable',e)}
    if(left.length)setTimeout(warm,8)
  }
  function settle(hand){
    hands.delete(hand);hand.onmessage=hand.onerror=hand.onmessageerror=null;hand.terminate();
    if(hands.size)return;
    if(waiting){waiting=false;start()}
    else if(left.length){if(window.requestIdleCallback)window.requestIdleCallback(warm,{timeout:200});else setTimeout(warm,0)}
  }
  if(typeof window!=='undefined'){
    // Two threads halve the wait. A machine with few cores needs them for the shaders.
    const team=(globalThis.navigator?.hardwareConcurrency??2)>3?2:1;
    try{
      // Only the embedded synthesis functions are copied, with no URL
      // lookups, imported scripts, media files or user-supplied code.
      for(let k=0;k<team;k++){
        const code=['"use strict";(',renderBank.toString(),')(',makeSound.toString(),',',JSON.stringify({lean,share:k,crew:team}),');'];
        const url=URL.createObjectURL(new Blob(code,{type:'text/javascript'})),hand=new Worker(url);
        hands.add(hand);
        hand.onerror=hand.onmessageerror=e=>{e?.preventDefault?.();URL.revokeObjectURL(url);settle(hand)};
        hand.onmessage=({data})=>{
          URL.revokeObjectURL(url);
          try{
            const made=[];
            for(const [id,channels,hz] of data.waves){
              const buf=sampleBuffer(channels[0].length,channels.length,hz);
              for(let i=0;i<channels.length;i++)buf.copyToChannel(channels[i],i);
              made.push([id,buf])
            }
            for(const [id,buf] of made)clips.set(id,buf);
            left=left.filter(i=>i%team!==k)
          }catch(e){console.warn('Sound bank made on the main thread',e)}
          settle(hand)
        }
      }
    }catch{if(!hands.size)setTimeout(warm,0)}
  }
  let muffler,threshold=-1,beat=0,breath=0;
  function condition(hp){
    if(!muffler)return;
    const wound=cap((65-hp)/56),now=ctx.currentTime;
    if(Math.abs(wound-threshold)>.009||wound===0&&threshold!==0){
      muffler.frequency.setTargetAtTime(Math.min(ctx.sampleRate*.48,21000*Math.exp(-3.17*wound*wound)),now,wound>threshold?.091:.22);
      threshold=wound
    }
    if(muted||!level||!fxLevel||hp<=0||hp>=42)return;
    const strain=cap((42-hp)/36);
    if(now>=beat){
      voice('pulse',null,.11+.41*strain,0,0,.025);
      beat=now+.91-.416*strain
    }
    if(now>=breath){
      voice('airway',null,.08+.39*strain,-.032,0,.08);
      breath=now+2.48-.93*strain
    }
  }
  function start(){
    if(failed)return;
    try{
      // The context has to be born inside the click. If the bank is not done yet, the sound joins
      // in as soon as it is, and the game does not wait for it.
      ear??=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
      ear.resume().catch(()=>{});
      if(hands.size){waiting=true;return}
      if(!ctx){
        while(left.length)run(left.shift());
        // Another order every time the game is opened.
        seed=(seed^Date.now())>>>0;ctx=ear;
        bus=ctx.createDynamicsCompressor();bus.threshold.value=-9.8;bus.knee.value=8;
        bus.ratio.value=7;bus.attack.value=.003;bus.release.value=.16;
        master=ctx.createGain();master.gain.value=0;
        gameplay=ctx.createGain();gameplay.gain.value=muted?0:1;
        fxBus=ctx.createGain();fxBus.gain.value=fxLevel;fxBus.connect(bus);
        airBus=ctx.createGain();airBus.gain.value=airLevel;airBus.connect(bus);
        const limit=ctx.createWaveShaper(),curve=new Float32Array(4097);
        for(let i=0;i<curve.length;i++){const u=i/2048-1;curve[i]=Math.tanh(u*1.25)*1.04}
        limit.curve=curve;bus.connect(limit);muffler=ctx.createBiquadFilter();muffler.type='lowpass';muffler.Q.value=-1.4;
        muffler.frequency.value=Math.min(ctx.sampleRate*.48,21000);
        limit.connect(muffler);muffler.connect(gameplay);
        gameplay.connect(master);master.connect(ctx.destination);
        uiBus=ctx.createGain();uiBus.gain.value=fxLevel;uiBus.connect(master);
        acoustics();ambience()
      }
      gain()
    }catch(e){failed=true;console.warn('Audio unavailable',e)}
  }
  // Preview slider adjustments without resuming a paused encounter. Both
  // preview paths share the actual master and respect quick mute.
  function endPreview(){
    if(!previewNode)return;
    previewLevel.gain.setTargetAtTime(0,ctx.currentTime,.004);
    previewNode.stop(ctx.currentTime+.024);
    previewNode=previewLevel=null
  }
  function preview(type='sfx'){
    if(!ctx){muted=true;start()}
    if(!ctx||failed||!muted||!level)return;
    const t=ctx.currentTime;
    if(previewType===type&&t-previewAt<.14)return;
    previewAt=t;previewType=type;
    endPreview();
    const node=ctx.createBufferSource(),g=ctx.createGain(),env=ctx.createGain();
    previewNode=node;previewLevel=g;
    const shot=type==='sfx',len=shot?.37:.92,scale=shot?.69:1.74;
    node.buffer=clips.get(shot?take('switch'):'works');g.gain.value=shot?fxLevel:airLevel;
    env.gain.value=0;env.gain.linearRampToValueAtTime(scale,t+.016);
    env.gain.setValueAtTime(scale,t+len-.1);env.gain.linearRampToValueAtTime(0,t+len);
    node.connect(env);env.connect(g);g.connect(master);
    node.onended=()=>{
      node.disconnect();env.disconnect();g.disconnect();
      if(node===previewNode)previewNode=previewLevel=null
    };
    node.start(t,0,len)
  }
  // Binaural renderer. Each ear receives independent time delay, amplitude
  // and angle-dependent low-pass filtering. Keep the reverb send diffuse.
  // thin: the most a wall may take from it. Steel and concrete carry some sounds.
  function spatial(input,point,vol,dest,ref=5,lift=0,wet=0,thin=1){
    const direct=ctx.createGain(),stereo=ctx.createChannelMerger(2),sides=[];
    input.connect(direct);
    for(let ear=0;ear<2;ear++){
      const shade=ctx.createBiquadFilter(),delay=ctx.createDelay(.005),amp=ctx.createGain();
      shade.type='lowpass';shade.Q.value=-1.4;
      direct.connect(shade);shade.connect(delay);delay.connect(amp);amp.connect(stereo,0,ear);
      sides.push({shade,delay,amp});
    }
    stereo.connect(dest);
    const emitter={point,sides,vol,ref,lift,wet,thin,stereo,direct,prev:-1,source:input,base:input.playbackRate.value};
    if(wet){
      const send=ctx.createGain(),shade=ctx.createBiquadFilter();
      shade.type='lowpass';shade.Q.value=-2.4;
      // The diffuse return is fed before head shadow and interaural
      // delays. Its direct-to-reverberant ratio falls with distance.
      input.connect(shade);shade.connect(send);
      send.connect(room.convolution);send.connect(vault.convolution);
      emitter.send=send;emitter.shade=shade
    }
    locate(emitter,0,true);return emitter
  }
  // Intersect the line of sight with the two portal slabs on each side
  // of the hall. The space between them is an open cross-passage.
  function absorption(x,y,z,dx,dy,dz){
    let blocked=0;const invX=1/(dx||1e-8),invZ=1/(dz||1e-8);
    if(wall){
      const n=Math.min(60,Math.ceil(Math.hypot(dx,dz)/1.3));let inside=0;
      for(let i=1;i<n;i++)if(wall(x+dx*i/n,z+dz*i/n))inside++;
      if(inside)blocked=Math.min(1,.42+.07*inside)
    }
    if(blocked>=1)return 1;
    for(let i=0;i<cover.length;i++){
      const box=cover[i];
      if(Math.min(y,y+dy)>box[4])continue;
      const a=(box[0]-box[2]-x)*invX,b=(box[0]+box[2]-x)*invX;
      const c=(box[1]-box[3]-z)*invZ,d=(box[1]+box[3]-z)*invZ;
      const t0=Math.max(0,Math.min(a,b),Math.min(c,d)),t1=Math.min(1,Math.max(a,b),Math.max(c,d));
      if(t0<t1&&Math.min(y+dy*t0,y+dy*t1)<box[4])blocked+=.41;
      if(blocked>=1)return 1
    }
    return blocked
  }
  function locate(e,dt,first=false){
    const p=e.point,h=head,dx=p.x-h.x,dy=p.y+e.lift-h.y,dz=p.z-h.z,d=Math.max(.045,Math.sqrt(dx*dx+dy*dy+dz*dz));
    const right=cap((dx*h.rx+dy*h.ry+dz*h.rz)/d,-1,1);
    const rear=cap(-(dx*h.fx+dy*h.fy+dz*h.fz)/d);
    const blocked=Math.min(e.thin,absorption(h.x,h.y,h.z,dx,dy,dz));
    const falloff=1/(1+Math.max(0,d-e.ref)*.745/e.ref);
    const now=ctx.currentTime;
    const set=(param,v)=>{if(first)param.value=v;else param.setTargetAtTime(v,now,.018)};
    set(e.direct.gain,e.vol*falloff*(1-.77*blocked));
    if(e.send){
      set(e.send.gain,e.wet*Math.pow(falloff,.64)*(.39+.52*cap(d/34))*(1-.34*blocked));
      set(e.shade.frequency,Math.min(ctx.sampleRate*.46,(9280-5420*blocked)/(1+d*.017)))
    }
    for(let i=0;i<2;i++){
      const side=e.sides[i],pan=i?right:-right,shade=cap(-pan);
      const cutoff=(17900-10300*shade-6800*rear)/(1+d*.019)*(1-.88*blocked);
      set(side.shade.frequency,cap(cutoff,650,Math.min(18900,ctx.sampleRate*.45)));
      set(side.delay.delayTime,.00021+.000322*(1-pan));
      set(side.amp.gain,Math.sqrt(.51+.415*pan)*(1-.105*rear))
    }
    if(e.moving&&e.prev>0&&dt>0){
      const speed=cap((d-e.prev)/dt,-41,41);
      set(e.source.playbackRate,e.base*343/(343+speed))
    }
    e.prev=d
  }
  // Every sound with takes draws from a shuffled bag, so none comes back right after itself.
  const bags=new Map(),actors=new WeakMap();
  function take(id){
    let bag=bags.get(id);
    if(!bag){let n=1;while(clips.has(id+'~'+n))n++;bags.set(id,bag={n,list:[],last:-1})}
    const {n,list}=bag;
    if(n===1)return id;
    if(!list.length){
      for(let i=0;i<n;i++){const j=rand()*(i+1)|0;list[i]=list[j];list[j]=i}
      if(list[n-1]===bag.last){list[n-1]=list[0];list[0]=bag.last}
    }
    bag.last=list.pop();return bag.last?id+'~'+bag.last:id
  }
  // A BufferSource is single-use. Reuse its buffer, and reject excess layers
  // before allocating a graph. Preserve eight slots for first-person feedback.
  const spatialCap=48,totalCap=56;
  const minimumGap={hit:.037,crit:.038,gib:.043,break:.05,blast:.05,thud:.062,bolt:.026,rupture:.07,geyser:.09,slug:.05,fizz:.05,dry:.9,sear:.2,proc:.11,clatter:.05,crate:.05,drum:.06,soft:.06};
  const farOff=new Set(['hammer','valve','chain','creak','drag','wail','knock','howl','surge','bang','engine','sheet']);
  // These belong to the air of the place, and are heard even while the works hold their breath.
  const uncanny=new Set(['tread','nape','vent','hiss','ram','claw','cutoff','radio','loose','above','grit']);
  // Metres before a sound starts to fade.
  const reach={blast:12,cannon:12,boom:9,tear:11,seal:8,sunder:9,beam:7,rake:7,geyser:7,spikes:8,firewave:9,gateOpen:9,gateClose:9,gateStop:11,slug:7,fizz:7,
    hammer:11,valve:11,chain:11,creak:17,drag:20,wail:26,knock:22,howl:20,clatter:5,crate:5,drum:6,soft:3,stab:6,rip:6,tread:8,nape:3,vent:8,hiss:3,ram:14,claw:6,cutoff:24,radio:8,loose:6,surge:9,bang:12,engine:24,sheet:20,above:6,grit:3};
  function voice(id,p,volume=1,pan=0,delay=0,variation=.057,options=null){
    if(active.size>=(p?spatialCap:totalCap))return null;
    const node=ctx.createBufferSource();node.buffer=clips.get(take(id));
    node.playbackRate.value=(options?.tune??1)*(1+white()*variation);
    const dry=ctx.createGain();dry.gain.value=volume;
    let spatialVoice=null,local;
    if(p&&Number.isFinite(p.x+p.y+p.z)){
      spatialVoice=spatial(node,p,1,dry,options?.ref??reach[id]??5,options?.lift,options?volume:0,farOff.has(id)?.3:uncanny.has(id)?.5:1);
      spatialVoice.moving=id==='bolt'||!!options;emitters.add(spatialVoice)
    }else if(pan){
      local=ctx.createStereoPanner();local.pan.value=pan;
      node.connect(local);local.connect(dry)
    }else node.connect(dry);
    if(id==='thunder')dry.connect(skyTone);
    else if(farOff.has(id))dry.connect(background);
    else if(uncanny.has(id))dry.connect(airBus);
    else if(spatialVoice?.send)dry.connect(fxBus);
    else{
      dry.connect(fxBus);dry.connect(room.convolution);dry.connect(vault.convolution)
    }
    active.add(node);
    node.onended=()=>{
      active.delete(node);node.disconnect();dry.disconnect();
      if(local)local.disconnect();
      if(spatialVoice){
        emitters.delete(spatialVoice);
        spatialVoice.direct.disconnect();spatialVoice.stereo.disconnect();
        spatialVoice.send?.disconnect();spatialVoice.shade?.disconnect();
        for(const side of spatialVoice.sides){side.shade.disconnect();side.delay.disconnect();side.amp.disconnect()}
      }
    };
    node.start(ctx.currentTime+delay);
    return {node,dry}
  }
  // The room makes way: for an instant when a gun goes off, and for longer before a heavy blow,
  // so that the blow lands in silence.
  let ducked=0,depth=1;
  function duck(floor,attack,hold,release){
    const now=ctx.currentTime,g=background.gain;
    if(now<ducked&&floor>depth)return;
    g.cancelScheduledValues(now);g.setTargetAtTime(floor,now,attack);g.setTargetAtTime(.83,now+hold,release);
    ducked=now+hold;depth=floor
  }
  // A creature does not talk through every move. The gesture always warns. The throat joins in on
  // heavy moves, now and then on the rest, and a silence of no fixed length follows each cry.
  const talk={sweep:.2,volley:.24,charge:.42,leap:.5,slam:.55,hex:.4,sunder:1,guard:.12},heavy={sunder:1,slam:1,hex:1};
  let lastCry=-9,lastMove=-9;
  function speaks(actor,cue,action,now){
    if(cue==='step'||cue==='spawn'||cue==='death')return true;
    const others=now-lastCry<1.1&&actor.cried!==lastCry;
    // Knocked back again and again, it runs out of breath to scream with.
    if(cue==='stagger')return now-actor.cried>3.2||rand()<.45;
    if(cue==='idle')return now>actor.hush&&now-lastCry>2.4&&rand()<.5;
    if(cue==='pain')return now>actor.sore&&rand()<(others?.25:.5);
    if(cue==='guard')return rand()<talk.guard;
    if(cue==='strike')return !actor.warned&&!others&&now>actor.hush&&rand()<.32;
    return rand()<(talk[action]??.3)*(others?.35:1)*(now<actor.hush&&action!=='sunder'?.4:1)
  }
  const throttle={spawn:1.3,idle:1.43,step:.105,wind:.24,strike:.14,pain:.183,stagger:.31,death:2,guard:.149};
  function creature(kind,cue,pos,action=''){
    if(!ctx||failed||muted||!level||!fxLevel||!pos||!Number.isFinite(pos.x+pos.y+pos.z))return;
    if(kind==='reaper'&&action.startsWith('cut'))action='volley';
    const profile=beasts[kind];
    if(!profile||!calls[cue]||!clips.has(kind+'/'+cue))return;
    const now=ctx.currentTime;
    let actor=actors.get(pos);
    if(!actor){actor={tune:1+white()*.06,last:{},muteUntil:0,throat:[],hush:0,sore:0,cried:0,warned:false};actors.set(pos,actor)}
    const minor=cue==='step'||cue==='idle'||cue==='pain'||cue==='guard';
    const rest=cue!=='step'?throttle[cue]:kind==='reaper'&&action==='charge'?.072:kind==='hound'?.15:throttle.step;
    if(active.size>=(minor?32:spatialCap)||now-(actor.last[cue]??-10)<rest)return;
    if(now<actor.muteUntil&&(cue==='idle'||cue==='pain'))return;
    const deflect=cue==='guard'&&now-(actor.last.guard??-10)<1.17;
    actor.last[cue]=now;
    if(cue!=='idle'&&cue!=='step')lastMove=now;
    const wind=cue==='wind',attack=wind||cue==='strike';
    if(!minor){
      // A stagger, death or new attack interrupts the previous breath.
      // Never let a cancelled wind-up finish on the other side of a kill.
      for(const part of actor.throat)if(active.has(part.node)){
        part.dry.gain.setTargetAtTime(0,now,.012);
        part.node.stop(now+.052)
      }
      actor.throat.length=0;
      actor.muteUntil=now+(wind?(warning[action]||.69):cue==='death'?2:cue==='stagger'?.46:.22)
    }
    const foot=cue==='step';
    const lift=foot?.17:profile.lift*(cue==='death'?.56:cue==='pain'?.86:1);
    const point=foot?{x:pos.x,y:pos.y,z:pos.z}:pos;
    const ref=profile.ref*(cue==='idle'?.79:foot?.87:attack?1.18:1);
    const speak=speaks(actor,cue,action,now);
    if(wind)actor.warned=speak;
    if(speak){
      if(!foot){lastCry=actor.cried=now;actor.hush=now+2.2+5.5*rand();actor.sore=now+.9+1.9*rand()}
      const main=voice(kind+'/'+cue,point,.82+.18*rand(),0,0,foot?.1:.055,{ref,lift,tune:actor.tune});
      if(cue==='idle')actor.throat=actor.throat.filter(part=>active.has(part.node));
      if(main&&(!minor||cue==='idle'))actor.throat.push(main)
    }
    if(cue==='guard')voice(deflect?'guard:strike':'guard:wind',point,deflect?.91:.72,0,0,.04,{ref,lift:lift*.79,tune:profile.tune});
    else if(attack){
      const gesture=(kind==='titan'&&action==='volley'?'cannon':action)+(wind?':wind':':strike');
      if(clips.has(gesture)){
        // A landing has the floor to speak for it. What the body adds stays under that.
        const landing=!wind&&(action==='leap'||action==='slam');
        const layer=voice(gesture,point,(landing?.5:wind?.92:.85)*(.88+.12*rand()),0,0,.04,{ref,lift:lift*.79,tune:gesture==='cannon:wind'?1:profile.tune**.7});
        if(layer)actor.throat.push(layer)
      }
      if(wind&&heavy[action])duck(.16,.17,(warning[action]||.7)-.04,.42)
    }
  }
  // note: tune and gain of one call, for a sound that several bodies share.
  function play(id,position,note=null){
    if(id==='growl'||id==='shriek'||id==='roar'){
      const kind=id==='growl'?'reaper':id==='shriek'?'seer':'titan';
      return creature(kind,'spawn',position||head)
    }
    if(!ctx||failed||muted||level===0||!clips.has(id))return;
    const now=ctx.currentTime;
    const rest=minimumGap[id];
    if(rest&&now-(last.get(id)??-10)<rest)return;
    if(active.size>=spatialCap&&position)return;
    last.set(id,now);
    if(id.startsWith('step')){
      stepSide*=-1;voice(id,null,.8+rand()*.2,.15*stepSide,0,.07)
    }else if(id==='shotgun'){
      voice(id,null,1,0,0,.014);voice('breech',null,.89,.12,0,.02);
      voice('case',null,.8,-.67,.19+.04*rand(),.065);voice('case',null,.72,.76,.21+.05*rand(),.067);
    }else if(id==='plasma')voice(id,null,.92+.08*rand(),.067,0,.03);
    else{
      const heard=voice(id,position,(note?.gain??1)*(.9+.1*rand()),position?0:note?.pan??0,0,id==='heart'?.015:.061);
      if(heard&&note?.tune)heard.node.playbackRate.value*=note.tune
    }
    if(id==='tear'){lastMove=now;duck(.2,.24,1.35,.8)}
    else if(fxLevel>0&&(id==='shotgun'||id==='boom'||id==='blast'||id==='cannon'))duck(.28,.013,.104,.27);
    else if(fxLevel>0&&id==='plasma')duck(.56,.013,.104,.27)
  }
  // The menu speaks over a paused game, on a line of its own. The first press wakes the
  // audio with the yard still shut, and start of the run opens it.
  function ui(id){
    if(!ctx){if(id==='uiMove'||hands.size||failed)return;muted=true;start()}
    if(!ctx||failed||!level||!clips.has(id))return;
    const node=ctx.createBufferSource();node.buffer=clips.get(take(id));node.playbackRate.value=1+.03*white();
    node.connect(uiBus);node.onended=()=>node.disconnect();node.start()
  }
  // What the works say to an empty room. The ones that could be somebody only speak when nothing
  // is hunting the player, and none returns until the rest have had their turn.
  const lonely=new Set(['drag','wail','knock']),deck=[];let alone=false;
  function murmur(p,now){
    const calm=now-lastMove>4;
    if(!deck.length)for(const id of ['hammer','valve','chain','creak','howl','surge','bang','engine','sheet','surge','bang','drag','wail','knock','creak'])deck.splice(rand()*(deck.length+1)|0,0,id);
    const strange=calm&&rand()<.35;let i=deck.findIndex(id=>lonely.has(id)===strange);
    if(i<0&&calm)i=0;
    lastAmbient=now+(calm?6.5:10)+rand()*(calm?10:13);
    if(i<0){deck.length=0;return}
    const id=deck.splice(i,1)[0],side=rand()<.5?-1:1;
    // Behind the player as often as not.
    const turn=Math.atan2(head.fx,head.fz)+(rand()<.6?Math.PI:0)+1.3*white(),far=lonely.has(id)?20+14*rand():0;
    const source=far?{x:p.x+sin(turn)*far,y:3+6*rand(),z:p.z+Math.cos(turn)*far}:
      {x:p.x+sin(turn)*(16+9*rand()),y:p.y+3+3*rand(),z:p.z+Math.cos(turn)*(16+9*rand())};
    // What runs inside a pipe crosses the room with it, over the head.
    if(id==='surge'||id==='bang'){
      const y=here?.head?here.y+here.head-.5:p.y+6,wide=.7*white(),a={x:p.x+sin(turn)*13,z:p.z+Math.cos(turn)*13},b={x:p.x+sin(turn+Math.PI+wide)*13,z:p.z+Math.cos(turn+Math.PI+wide)*13};
      Object.assign(source,a,{y});const heard=voice(id,source,.85+.15*rand(),0,0,.09);
      if(heard)drifts.add({p:source,a,b,from:now,len:id==='surge'?6:3,node:heard.node});return
    }
    voice(id,source,.85+.15*rand(),0,0,.09)
  }
  // What follows the player through the empty rooms. Each is a short script that starts out of sight
  // and says whether it goes on. Most of them end the moment somebody looks.
  let scare=null,scareAt=0,nextScare=0,lair=null,pace=0,driftX=0,driftZ=0;const tricks=[],cast=[];
  const facing=()=>Math.atan2(head.fx,head.fz),aside=()=>rand()<.5?-1:1;
  const around=(turn,far,up=0)=>({x:head.x+sin(turn)*far,y:head.y+up,z:head.z+Math.cos(turn)*far});
  const seen=(p,limit)=>{
    const x=p.x-head.x,z=p.z-head.z;
    return x*head.fx+z*head.fz>limit*(Math.hypot(x,z)*Math.hypot(head.fx,head.fz)||1)
  };
  const utter=(id,p,volume=1,options=null)=>{const v=voice(id,p,volume*(.9+.1*rand()),0,0,.05,options);if(v)cast.push(v);return v};
  function hush(slow=.05){for(const v of cast)if(active.has(v.node)){v.dry.gain.setTargetAtTime(0,ctx.currentTime,slow);v.node.stop(ctx.currentTime+slow*6)}cast.length=0}
  const scripts={
    // Steps that keep up. They stop when the player turns round, and one too late when he stops.
    tread(now){
      let left=4+3*rand()|0,far=13,next=now,late=false,turn=facing()+Math.PI+.5*white();const ran=pace>3;
      return t=>{
        if(t<next)return true;
        if(pace>3)turn=Math.atan2(-driftX,-driftZ)+.2*white();
        const p=around(turn,far,-1.5);
        if(late||seen(p,.3))return false;
        late=ran&&pace<1.5;utter('tread',p,.75+.25*(1-far/13));
        far=Math.max(4.5,far-1.5-rand());next=t+(pace>3?.36:.62)*(1+.09*white());
        return --left>0
      }
    },
    nape(){
      const from=facing(),turn=from+Math.PI-.65*aside(),p=around(turn,1.4,.05),v=utter('nape',p);
      return ()=>{
        Object.assign(p,around(turn,1.4,.05));
        if(pace>5||Math.cos(facing()-from)<.55){hush(.03);return false}
        return !!v&&active.has(v.node)
      }
    },
    hiss(){
      const side=1.8*aside(),p=around(facing()+side,.9,0),v=utter('hiss',p,.85);
      return ()=>{Object.assign(p,around(facing()+side,.9,0));return !!v&&active.has(v.node)}
    },
    vent(now){
      const turn=facing()+Math.PI/2*aside()+.6*white(),a=around(turn+Math.PI,10,6),b=around(turn,11,6),p={...a},v=utter('vent',p);
      return t=>{const u=cap((t-now)/2.4);p.x=a.x+(b.x-a.x)*u;p.z=a.z+(b.z-a.z)*u;return !!v&&active.has(v.node)}
    },
    claw(now){
      const turn=facing(),side=aside(),p=around(turn+Math.PI-.5*side,11,.4),v=utter('claw',p);
      return t=>{
        const u=cap((t-now)/3);Object.assign(p,around(turn+(Math.PI-.5-.75*u)*side,11-6*u,.4));
        if(seen(p,.6)){hush(.03);return false}
        return !!v&&active.has(v.node)
      }
    },
    // Something walks on the floor above, or runs. It crosses the room, and it leans towards whoever is under
    // it. Sometimes it stops right there, and listens.
    above(now){
      const way=tau*rand(),run=rand()<.26,beat=run?.25+.05*rand():.8+.2*rand(),step=run?2.2:1.3,n=run?9+5*rand()|0:7+4*rand()|0,off=1.4*white(),up=here.y+here.head+.4,at={x:head.x,z:head.z};
      let k=0,next=now,halt=!run&&rand()<.6;
      return t=>{
        if(t<next)return true;
        const d=(k-n*.5)*step;at.x+=(head.x-at.x)*.3;at.z+=(head.z-at.z)*.3;
        const p={x:at.x+sin(way)*d+Math.cos(way)*off,y:up,z:at.z+Math.cos(way)*d-sin(way)*off};
        utter('above',p,run?.72:1);if(rand()<.38)utter('grit',{x:p.x,y:up-.8,z:p.z},.8);
        k++;next=t+beat*(1+.09*white());if(halt&&d>-.8){halt=false;next+=1.8+1.9*rand()}
        return k<n
      }
    },
    // The works hold their breath first.
    ram(now){
      duck(.1,.3,1.5,1.5);const turn=facing()+Math.PI+1.2*white();
      return t=>{if(t<now+1.15)return true;utter('ram',around(turn,16,1.5));return false}
    },
    cutoff(){utter('cutoff',around(facing()+Math.PI+1.3*white(),30,3));return null},
    radio(){utter('radio',around(facing()+1.9*aside(),9,4));return null},
    loose(){utter('loose',around(facing()+Math.PI+.8*white(),7,-1.5));return null}
  };
  // These need a player who stands still.
  const patient=new Set(['nape','loose','radio']);
  // The next room is not empty. What waits there is heard down the passage before it is seen.
  function omen(kind,x){lair=kind&&beasts[kind]?{kind,x}:null;if(lair&&ctx)nextScare=Math.min(nextScare,Math.max(scareAt+9,ctx.currentTime+2+1.6*rand()))}
  function haunt(now){
    // What waits ahead comes first. Close to its room it cuts short the scare that is still playing.
    const left=lair&&airLevel&&now-lastMove>1.8?Math.abs(head.x-lair.x):99;
    if(left<24||left<36&&!scare&&!cast.some(v=>active.has(v.node))){
      const {kind,x}=lair;hush(.1);scare=lair=null;scareAt=now;nextScare=Math.max(nextScare,now+7);
      utter(kind+'/'+(rand()<.5?'idle':'wind'),{x:x+5*white(),y:.4,z:head.z*.8},.95,{ref:17,lift:beasts[kind].lift,tune:.93});
      return
    }
    if(scare){
      if(lastMove>scareAt){hush();scare=null}
      else if(!scare(now))scare=null;
      // A long walk overhead leaves its own silence behind.
      if(!scare)nextScare=Math.max(nextScare,now+7);
      return
    }
    if(!airLevel||now-lastMove<(lair?1.8:4))return;
    if(cast.some(v=>active.has(v.node)))return;
    if(now<nextScare)return;
    // The blow would drown the creature ahead.
    const fits=id=>(pace<3||!patient.has(id))&&!(lair&&id==='ram')&&(id!=='above'||!!here?.head);
    let i=tricks.findIndex(fits);
    if(i<0){tricks.length=0;for(const id of [...Object.keys(scripts),'above'])tricks.splice(rand()*(tricks.length+1)|0,0,id);i=tricks.findIndex(fits)}
    scareAt=now;nextScare=now+14+15*rand();lastAmbient=Math.max(lastAmbient,now+4.5+3*rand());
    cast.length=0;scare=scripts[tricks.splice(i,1)[0]](now)
  }
  function listener(camera,dt=.016){
    if(!ctx||failed||muted||!camera)return;
    const p=camera.position,{x,y,z,w}=camera.quaternion;
    if(dt>0){
      const k=1-Math.exp(-7*dt);driftX+=k*(cap((p.x-head.x)/dt,-40,40)-driftX);driftZ+=k*(cap((p.z-head.z)/dt,-40,40)-driftZ);
      pace=Math.hypot(driftX,driftZ)
    }
    Object.assign(head,{x:p.x,y:p.y,z:p.z,fx:-2*(x*z+w*y),fy:-2*(y*z-w*x),fz:2*(x*x+y*y)-1,
      rx:1-2*(y*y+z*z),ry:2*(x*y+w*z),rz:2*(x*z-w*y)});
    const now=ctx.currentTime;
    const zone=cap((Math.abs(p.x)-25)/10);
    covered=cap((Math.abs(p.x)-29)*.2);
    climate();
    if(Math.abs(zone-oldZone)>.018||zone!==oldZone&&(zone===0||zone===1)){
      room.mix.gain.setTargetAtTime(.31*(1-zone),now,.18);
      vault.mix.gain.setTargetAtTime(.38*zone,now,.14);oldZone=zone
    }
    // Update spatial cells at a fixed control rate independent of GPU speed.
    space+=dt;bedClock+=dt;
    if(space>=1/75){
      for(const d of drifts){
        const u=cap((now-d.from)/d.len);d.p.x=d.a.x+(d.b.x-d.a.x)*u;d.p.z=d.a.z+(d.b.z-d.a.z)*u;if(!active.has(d.node))drifts.delete(d)
      }
      for(const e of emitters)locate(e,space);
      space=0
    }
    // Distant machinery is static. Keep its control rate independent from
    // the moving projectiles, with less automation traffic while looking around.
    if(bedClock>=1/30){
      breathe(now);attend(now);
      for(const e of tracks)locate(e,bedClock);
      bedClock=0
    }
    // The last cry fades, and a few seconds later the works answer.
    const calm=now-lastMove>4;if(calm&&!alone)lastAmbient=Math.min(lastAmbient,now+.8+3*rand());alone=calm;
    haunt(now);
    if(now>lastAmbient&&!scare)murmur(p,now)
  }
  function pause(v){muted=!!v;if(!muted)endPreview();gain()}
  function volume(v){if(Number.isFinite(v)){level=cap(v);gain()}}
  return {start,volume,pause,listener,play,creature,mix,weather,preview,condition,ui,omen};
}
