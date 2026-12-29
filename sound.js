// Procedural weapon foley and foundry acoustics. All samples, including the
// room impulse and turbine loops, are synthesized in memory on first use.
export function makeSound(cover=[],baking=false){
  let ctx,master,bus,room,vault,background,muted=false,level=.78,failed=false;
  let gameplay,fxBus,airBus,skyTone,downpour,runoff,previewNode,previewLevel;
  let fxLevel=1,airLevel=1,precipitation=0,covered=0,lastFlash=0,nextPeal=0;
  let previousRain=-1,previousRoof=-1,previewType='',previewAt=-1;
  let lastAmbient=0,stepSide=1,boot=0,cycle=0,space=0,bedClock=0,oldZone=-1;
  const head={x:0,y:1.64,z:15,fx:0,fy:0,fz:-1,rx:1,ry:0,rz:0};
  const emitters=new Set(),soundBeds=[];
  const cap=(v,lo=0,hi=1)=>Math.max(lo,Math.min(v,hi));
  const sin=Math.sin;
  let seed=441247821;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const white=()=>rand()*2-1;
  const clips=new Map(),active=new Set(),last=new Map();
  const tau=2*Math.PI,rate=32000;
  // The worker only needs a writable array per channel. Web Audio nodes
  // and the user-gesture AudioContext stay on the main thread.
  function sampleBuffer(length,count=1){
    if(!baking)return new AudioBuffer({numberOfChannels:count,length,sampleRate:rate});
    const channels=Array.from({length:count},()=>new Float32Array(length));
    return {channels,getChannelData(i){return channels[i]}}
  }
  function synth(id,duration,peak,compose){
    const buffer=sampleBuffer(Math.ceil(duration*rate));
    const samples=buffer.getChannelData(0);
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
      let phase=0,env=gain;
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
      let bass=0,top=0,prev=0,env=gain;
      const low=1-Math.exp(-tau*lo/rate), high=1-Math.exp(-tau*hi/rate);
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
    compose({layer,ring,burst,latch,thud});
    // Soft saturation keeps the leading crack while thickening low modes.
    let high=1e-6,dc=0;
    for(let i=0;i<samples.length;i++){
      dc+=.00285*(samples[i]-dc);
      const s=Math.tanh(samples[i]-dc)*Math.min(1,i/8,(samples.length-i)/176);
      samples[i]=s;high=Math.max(high,Math.abs(s));
    }
    for(let i=0;i<samples.length;i++)samples[i]*=peak/high;
    clips.set(id,buffer);
  }
  function weapons(){
    // Staggered twin chambers, N-wave muzzle shock, barrel resonances,
    // turbulent gas and the slow recovery of the pressure front.
    synth('shotgun',1.04,.98,({ring,burst,latch,layer})=>{
      latch(0,.6,1.13);
      for(const t of [.0018,.0104]){
        layer(t,.018,x=>{const u=x/.00118;return 3.7*(1-u)*Math.exp(-u)});
        burst(t,.074,2100,14300,4,6,.00009,.82);
        burst(t,.19,126,5900,2.64,5,.00026,.86);
        burst(t,.47,59,1670,3.65,6,.0007,.71);
        ring(t,.108,599,182,.64,17,5,2.6);
        ring(t,.38,206,47,1.06,21,6,1.56);
      }
      ring(.012,.75,92,39,1.16,10,5,.73);
      ring(.023,.31,138,74,.45,12,5,.51);
      burst(.021,.88,25,428,4.9,5,.005,.73);
      for(const [t,v] of [[.047,.83],[.075,.56],[.139,.32],[.227,.18]]){
        burst(t,.33,175,4700,v,5,.001,.76);
        ring(t,.18,231,81,v*.3,9,6,1.1);
      }
    });
    synth('breech',.782,.46,({latch,thud,burst,ring})=>{
      latch(.077,.63,.76);latch(.098,.36,1.36);
      burst(.108,.15,270,8700,.44,3,.039);
      ring(.109,.148,938,349,.094,1,2,2.6);
      latch(.177,.56,1.43);latch(.201,.43,1.72);
      latch(.434,.48,1.2);latch(.466,.73,.83);latch(.512,.52,1.46);
      burst(.523,.151,192,4600,.47,2,.045);ring(.537,.12,217,888,.062,1,3,1.1);
      thud(.632,.57,1.57);latch(.638,1,.75);latch(.688,.32,1.36);
    });
    synth('case',.95,.34,({latch,burst,ring})=>{
      // Spring-loaded ejector and individual brass rims bouncing on the grating.
      latch(0,.68,1.8);burst(.01,.16,1860,13450,.5,4,.003,.84);
      for(const [t,v] of [[.391,1],[.562,.54],[.672,.33],[.736,.18],[.773,.1]]){
        burst(t,.037,1200,11500,.49*v,6,.00011,.8);
        for(const [hz,amp] of [[1507,.08],[3163,.13],[4369,.094],[6783,.045],[8147,.031]]){
          ring(t,.169,hz*(1+white()*.018),hz,amp*v,12,5,.53);
        }
      }
    });
    // A discharge, not a struck bar: whole-number partials, a low kick and an arc that tears the air.
    for(let i=0;i<3;i++)synth(i?'plasma'+i:'plasma',.46,.74,({ring,burst,layer})=>{
      const k=1+.05*(i-1);
      layer(0,.012,x=>{const u=x/.0011;return 2.6*(1-u)*Math.exp(-u)});
      burst(0,.03,1300,7200,1.5,5,.0002,.6);
      ring(.001,.2,265*k,66,1.5,17,5,1.5,1);
      ring(.002,.17,720*k,118,1.05,13,5,2.4,1);
      ring(.004,.12,1180*k,240,.42,11,6,1.7,2);
      let gate=0,edge=0,air=0,arc=0;
      layer(.003,.4,(t,p)=>{
        // Irregular re-strikes, faster at the start of the discharge.
        if(t>=edge){gate=.35+rand();edge=t+.0016+rand()*(.003+.016*p)}
        gate*=.9965;
        const n=white();air+=.42*(n-air);arc+=.06*(air-arc);
        return (air-arc)*gate*4*Math.exp(-p*4.4)
      });
      burst(.006,.38,120,1500,1.7,4.6,.006,.8);
      burst(.02,.42,60,420,1.5,4,.02,.6);
    });
  }
  function bank(){
    synth('rupture',.68,.59,({thud,ring,burst})=>{
      burst(0,.106,764,13300,.97,8,.001);thud(.011,.97,.89);
      ring(.003,.361,723,71,.65,8,4,.73);
      burst(.013,.514,121,3310,.93,6,.005,.68);
      ring(.06,.58,206,142,.31,6,4,1.71)
    });
    synth('hook',.51,.68,({ring,latch,burst,thud})=>{
      latch(0,.88,1.31);thud(.007,.74,1.38);burst(.013,.28,520,12400,1.3,5,.002);
      ring(.023,.39,1280,137,.61,6,5,1.35);
      for(let k=0;k<6;k++)latch(.028+k*.021,.24-k*.024,1.76-.087*k)
    });
    synth('clamp',.55,.75,({ring,thud,latch})=>{
      latch(0,.91,.82);thud(.003,.69,1.28);ring(.008,.48,2396,2090,.46,7,3,.55);
      latch(.045,.45,.73);ring(.05,.36,438,372,.34,8,3,1.22)
    });
    synth('unhook',.34,.36,({latch,ring,burst})=>{
      latch(0,.53,1.38);burst(.006,.211,590,7610,.54,6,.012);
      ring(.008,.23,238,904,.19,5,8,1.06);latch(.17,.46,.77)
    });
    synth('dryHook',.12,.19,({latch})=>latch(.004,.6,1.21));
    synth('flux',.38,.45,({latch,ring,burst})=>{
      latch(.017,.37,1.46);burst(.003,.138,940,9700,.38,5,.003);
      ring(.023,.212,511,899,.32,7,3,1.2);ring(.058,.264,1857,1511,.17,6,4,.98)
    });
    synth('pulse',.53,.61,({ring,burst})=>{
      for(const [t,k] of [[.008,1],[.179,.69]]){
        ring(t,.233,106,42,k,8,7,1.36);burst(t,.18,30,215,k*.63,7,.006,.84)
      }
    });
    synth('airway',1.55,.22,({burst})=>{
      burst(.006,.66,197,1344,.92,4,.171,.69);
      burst(.66,.86,113,851,1.16,3,.162,.71);
      burst(.74,.71,412,2140,.38,4,.18,.61)
    });
    synth('switch',.38,.37,({burst,latch})=>{
      latch(0,.42,.81);burst(.025,.23,280,2500,1.4,3,.075,.7);
      latch(.149,.81,1.2);latch(.205,1,.69);
    });
    for(let i=0;i<4;i++)synth(i?'step'+i:'step',.369,.29,({burst,latch,thud,ring})=>{
      const f=.85+i*.06;
      thud(0,.77,1.16*f);burst(.004,.124,110,2700,1.04,5,.002);
      ring(.003,.31,114,59*f,.68,16,6,.61);
      ring(.01,.22,338,218*f,.157,4,5,.4);
      latch(.028+.004*i,.51,.61*f);
      burst(.067,.133,510,8000,.41,5,.002,.49);
      for(let j=0;j<6;j++)burst(.063+rand()*.073,.024,1100,7700,.31);
      latch(.15,.13,1.32);
    });
    synth('land',.39,.41,({burst,latch,thud})=>{
      thud(0,1);thud(.031,.62,1.2);burst(.009,.28,210,3100,1.1,6,.002,.76);
      latch(.052,.62,.75);latch(.11,.27,1.23);
    });
    synth('jump',.35,.28,({burst,latch,ring})=>{
      latch(0,.6,.71);
      burst(.007,.25,100,3100,1.7,5,.019,.56);
      ring(.008,.23,119,233,.32,2,6,1.1);
    });
    synth('dash',.52,.54,({burst,ring,latch})=>{
      latch(0,.35,1.3);
      ring(0,.32,250,38,.75,5,5,2.2);
      burst(0,.38,89,4400,2.14,4,.02,.92);
      burst(.037,.45,38,770,3.4,6,.014,.78);
      burst(.065,.28,1900,12700,.69,6,.038,.96);
    });
    // Lead into meat: a slap, a dull knock and a wet pull.
    synth('hit',.27,.56,({burst,ring})=>{
      burst(0,.034,900,7000,3.4,5,.0002);
      ring(0,.15,230,74,.95,16,5,1.4,1);
      burst(.001,.1,110,1500,2.6,5,.001,.6);
      for(let j=0;j<5;j++){
        const t=.022+j*.017+rand()*.014;
        burst(t,.055,360+rand()*340,1500+rand()*2000,2.5-j*.34,5,.003,.6)
      }
    });
    // Bone gives way under the same hit.
    synth('crit',.4,.72,({burst,ring})=>{
      ring(0,.2,260,64,1.2,15,5,1.5,1);
      burst(0,.12,120,2100,2.8,5,.0008,.6);
      for(const [t,v] of [[0,1],[.011,.8],[.027,.92],[.052,.5],[.071,.36]]){
        burst(t,.016,900,8200,4.2*v,5,.00012,.5);ring(t,.034,860-t*3400,310,.9*v,9,6,1.4,1)
      }
      for(let j=0;j<8;j++){
        const t=.05+j*.028+rand()*.02;
        burst(t,.07,320+rand()*320,1300+rand()*1900,1.9-j*.18,5,.004,.6)
      }
    });
    synth('gib',.68,.61,({burst,ring,thud})=>{
      thud(0,1.35,.78);burst(0,.27,86,4120,2.1,6,.00031,.83);
      for(let j=0;j<27;j++){
        const t=rand()**2*.45,v=1.1-t*1.95;
        burst(t,.072,310,5400,1.21*v,6,.00031,.54);
        ring(t,.097,360+650*rand(),77+rand()*110,.29*v,6,6,1.2);
      }
    });
    synth('knees',.36,.39,({thud,burst,latch})=>{
      thud(0,.72,1.31);burst(.004,.145,240,2900,.62,6,.001);
      latch(.014,.5,.81);thud(.049,.47,1.48)
    });
    synth('thud',.72,.59,({ring,thud,latch,burst})=>{
      thud(0,1.2,.72);ring(.01,.47,127,48,1.01,11,6,.56);
      burst(.004,.429,48,1570,1.84,5,.002,.71);
      latch(.02,.6,.55);thud(.11,.44,1.24);latch(.138,.36,.79);
      burst(.143,.361,140,4700,.69,6,.033,.88);latch(.272,.17,.7);
    });
    // The shell tears first. Plates and bolts land later, scattered.
    synth('break',1.9,.5,({ring,burst,thud})=>{
      burst(0,.24,220,4600,2.3,5,.0004,.7);
      ring(.002,.3,410,128,.9,9,5,2.6,1.41);
      for(let i=0;i<26;i++){
        const t=.32+rand()**1.4*1.45,v=(1.9-t)*(.25+rand()*.5),f=280+rand()**2*2300;
        burst(t,.04,300,5200,v*1.1,6,.0003,.5);
        ring(t,.11+rand()*.1,f*1.03,f,v*.2,14,7,.5);
        if(i<5)thud(t,.4*v,1.5)
      }
    });
    synth('bolt',.54,.46,({ring,burst})=>{
      ring(0,.41,826,79,.77,4,6,4.8);
      burst(.01,.49,220,4810,1.47,5,.026,.94);
      ring(.01,.29,90,269,.34,2,5,3);
    });
    // Ground hits and boss blows. The low end keeps partials that a phone speaker can carry.
    synth('boom',1.9,.9,({layer,ring,burst})=>{
      layer(0,.016,x=>{const u=x/.0016;return 3.4*(1-u)*Math.exp(-u)});
      burst(0,.08,500,6400,1.6,6,.0002,.7);
      ring(.001,.5,176,41,2.3,15,5,1.3,1);ring(.003,.34,300,84,1.2,14,5,1.6,2);
      burst(.001,.4,80,1500,4.4,5,.001,.75);
      burst(.01,1.8,34,620,4.6,4.4,.02,.8);
      for(let j=0;j<16;j++)burst(.05+rand()**1.5*1.3,.09,180,3600,.2+rand()*.5,6,.002,.7)
    });
    // Something shifts under the plates before they give way.
    synth('tremor',1.05,.3,({layer,burst})=>{
      let a=0,b=0;
      layer(0,1.05,(t,p)=>{
        const n=white();a+=.05*(n-a);b+=.012*(a-b);
        return ((a-b)*2.2+b*7)*(.35+.65*p)*Math.min(1,t/.18)*Math.min(1,(1-p)*9)*(.6+.4*Math.sin(t*61+3*Math.sin(t*17)))
      });
      for(let j=0;j<15;j++)burst(.1+.9*Math.sqrt(rand()),.03,240,2600,.12+.34*rand(),6,.001,.5)
    });
    // The deck splits and horn grinds up through it: a crack, then a run of dry snaps.
    synth('spikes',1.5,.86,({layer,ring,burst})=>{
      layer(0,.014,x=>{const u=x/.0015;return 3.2*(1-u)*Math.exp(-u)});
      ring(.001,.42,158,42,2.1,15,5,1.3,1);burst(.001,.34,80,1500,4.2,5,.001,.75);
      for(let j=0;j<24;j++){
        const t=.015+.3*(j/24)**1.3+rand()*.02,v=1.5-t*2.6;
        burst(t,.022+.02*rand(),700,6200,(.5+rand())*v,6,.0002,.6);
        ring(t,.05,520+900*rand(),190+160*rand(),.24*v,16,6,1.1,2)
      }
      burst(.03,.5,220,2100,1.7,4,.05,.8);
      for(let j=0;j<18;j++)burst(.35+rand()**1.4*1.05,.05,260,3400,.1+rand()*.34,6,.001,.7)
    });
    // A pressure vessel: crack, fireball, then a long uneven rumble.
    synth('blast',3.3,.97,({layer,ring,burst})=>{
      layer(0,.03,x=>{const u=x/.0024;return 6.5*(1-u)*Math.exp(-u)});
      burst(0,.07,700,9800,3.4,5,.0001,.6);
      ring(.001,.62,215,38,3.3,15,4.6,1.5,1);
      ring(.003,.46,390,86,2.2,13,5,2,2);
      burst(.001,.46,80,1900,6.4,4.2,.001,.7);
      burst(.02,1.25,150,3300,3.7,4.2,.03,.9);
      let low=0,mid=0,swell=1,goal=1,next=0;
      layer(.03,3.25,(t,p)=>{
        if(t>=next){goal=.45+rand()*1.1;next=t+.045+rand()*.15}
        swell+=.0011*(goal-swell);
        const n=white();mid+=(.24*(1-p)**2+.02)*(n-mid);low+=.021*(mid-low);
        return (low*7.5+(mid-low)*1.5)*swell*Math.min(1,t/.05)*(1-p)**1.7*Math.exp(-p*1.1)
      });
      for(let j=0;j<34;j++){
        const t=.12+rand()**1.5*2.1;
        burst(t,.03+rand()*.07,260,4800,(2.6-t)*.36*rand(),6,.0006,.7)
      }
    });
    // Jaws shutting on meat: two rows of teeth, the skull behind them, then the tear.
    synth('bite',.62,.55,({ring,burst,latch,thud})=>{
      latch(0,.95,1.62);latch(.009,.7,1.21);thud(.004,.95,1.18);
      burst(0,.05,1300,9800,2.2,6,.0002,.6);ring(.002,.09,760,310,.6,9,6,1.7);
      for(let j=0;j<8;j++)burst(.03+.05*j+rand()*.03,.07,160,2300,.9*(1-j*.09),4,.006,.8)
    });
    // The Warden's gun: a mortar cough, the breech ringing, and the sleeve sliding home.
    synth('cannon',1.7,.95,({layer,ring,burst,latch,thud})=>{
      layer(0,.02,x=>{const u=x/.0018;return 5.6*(1-u)*Math.exp(-u)});
      thud(0,1.5,.58);burst(0,.05,900,8600,2.6,5,.0001,.5);
      burst(.001,.34,70,1500,5.6,4.4,.001,.7);
      ring(.002,.5,168,41,3,14,4.4,1.5,1);ring(.004,.74,512,498,.5,6,5,2.4,2);
      burst(.03,1.1,120,2100,2.1,4.1,.04,.9);
      latch(.31,.8,.52);thud(.33,.5,.9);
      for(let j=0;j<10;j++)burst(.3+rand()*.9,.03,300,3600,.16+rand()*.2,6,.001,.7)
    });
    // A wall of fire travelling along the floor.
    synth('firewave',2.7,.72,({layer,burst})=>{
      burst(0,.6,70,1300,3,4,.02,.6);
      let a=0,b=0,c=0,swell=.6,goal=1,next=0;
      layer(0,2.7,(t,p)=>{
        if(t>=next){goal=.35+rand();next=t+.018+rand()*.06}
        swell+=.004*(goal-swell);
        const n=white();a+=.3*(n-a);b+=.09*(a-b);c+=.012*(b-c);
        return ((a-b)*.5+(b-c)*2.4+c*2)*swell*Math.min(1,t/.14)*(1-p)**1.25
      });
      for(let j=0;j<46;j++)burst(.05+rand()*2.2,.012+rand()*.02,900,7600,.25+rand()*.7,5,.0002)
    });
    // A throat fills, then empties: bubbles under a wet cough.
    synth('spit',.62,.62,({layer,ring,burst})=>{
      let phase=0;
      layer(0,.34,(t,p)=>{phase+=tau*(74+46*Math.sin(t*39)+90*p)/rate;return Math.sin(phase+1.9*Math.sin(phase*.49))*Math.sin(Math.PI*p)*.55});
      for(let j=0;j<7;j++)ring(.01+.05*j+rand()*.03,.06,240+420*rand(),520+500*rand(),.16+.14*rand(),-9,7,.7,1.4);
      burst(.055,.21,160,2300,2.2,6,.006,.7);burst(.07,.30,900,5200,.75,7,.012,.8);
      ring(.055,.16,210,82,.8,14,6,1.2,.6)
    });
    // A slap of thick liquid, drops falling around it, and the hiss of what it eats.
    synth('splash',1.7,.66,({layer,ring,burst})=>{
      burst(0,.13,90,1500,3.1,6,.0012,.75);ring(0,.15,190,58,1.1,16,6,1.1,.7);burst(.006,.2,700,6100,.85,7,.002,.7);
      for(let j=0;j<15;j++){const t=.03+.42*rand();ring(t,.035+.03*rand(),420+900*rand(),900+1100*rand(),.05+.14*rand()*(1-t),-7,6,.4)}
      let a=0,b=0,crackle=0;
      layer(.05,1.62,(t,p)=>{
        const n=white();a+=.62*(n-a);b+=.21*(a-b);if(rand()<.004)crackle=.6+rand();crackle*=.995;
        return (a-b)*(.42+.75*crackle)*Math.min(1,t/.07)*(1-p)**1.7*.62
      })
    });
    // A gland bursting: a wet crack, then bone whistling away. And bone stopping in steel.
    synth('quill',.55,.66,({layer,ring,burst,latch})=>{
      latch(0,.7,1.5);burst(0,.05,900,8200,2.5,6,.0004,.6);burst(.004,.17,130,1900,2.4,6,.002,.8);ring(0,.12,240,88,.7,12,5,1.2,.6);
      for(let j=0;j<6;j++)burst(.012+.018*j+rand()*.02,.012,1500,7800,.7+.5*rand(),7,.0003,.4);
      let a=0,b=0;layer(.03,.5,(t,p)=>{const n=white();a+=.7*(n-a);b+=.32*(a-b);return (a-b)*(.5+.5*Math.sin(t*210))*Math.min(1,t/.03)*(1-p)**2*.55})
    });
    synth('lodge',.34,.5,({ring,burst,thud})=>{
      burst(0,.03,1200,9000,2.2,6,.0002,.5);ring(0,.09,1310,720,.55,9,3,1.8,.6);ring(.001,.14,415,300,.6,12,4,1.4,.8);thud(0,.22,.5);
      for(let j=0;j<5;j++)burst(.02+rand()*.14,.01,1800,7600,.3+.3*rand(),6,.0003,.4)
    });
    // The eye burning: wet matter torn apart, a low throb under it and spatter on the deck.
    for(const [id,hold] of [['beam',.46],['rake',.66]])synth(id,hold+.75,.7,({layer,ring,burst})=>{
      burst(0,.07,240,5200,1.5,6,.001,.7);ring(0,.16,96,410,.7,9,4,1.3,.7);
      let a=0,b=0,c=0,tear=1,goal=1,next=0,phase=0;
      layer(0,hold+.75,(t,p)=>{
        if(t>=next){goal=.25+1.1*rand();next=t+.006+.030*rand()}
        tear+=.012*(goal-tear);
        const body=Math.min(1,t/.012)*(t<hold?1:Math.exp(-(t-hold)*7)),n=white();
        a+=.55*(n-a);b+=.13*(a-b);c+=.016*(b-c);phase+=tau*(61+9*Math.sin(t*83)+13*tear)/rate;
        return ((a-b)*.62*tear+(b-c)*2.1*tear+.42*Math.sin(phase+1.7*Math.sin(phase*.5)))*body
      });
      for(let j=0;j<26;j++){const t=.04+rand()*(hold+.35);burst(t,.014+.03*rand(),700,7400,(.2+.5*rand())*(t<hold?1:.5),6,.0004,.4)}
      burst(hold,.6,420,3400,.34,3.4,.03,.6)
    });
    // The heavy gaze: the same torn matter with far more of it, and the deck groaning under the cut.
    synth('sunder',1.5,.78,({layer,ring,burst,thud})=>{
      thud(0,1.2,.7);burst(0,.1,160,7200,2.1,6,.0008,.7);ring(0,.24,70,300,.8,9,4,1.4,.7);
      let a=0,b=0,c=0,tear=1,goal=1,next=0,phase=0;
      layer(0,1.5,(t,p)=>{
        if(t>=next){goal=.35+1.1*rand();next=t+.005+.022*rand()}
        tear+=.014*(goal-tear);
        const body=Math.min(1,t/.008)*(t<.62?1:Math.exp(-(t-.62)*5.5)),n=white();
        a+=.6*(n-a);b+=.10*(a-b);c+=.011*(b-c);phase+=tau*(43+7*Math.sin(t*61)+10*tear)/rate;
        return ((a-b)*.7*tear+(b-c)*2.6*tear+.62*Math.sin(phase+2.1*Math.sin(phase*.5)))*body
      });
      for(let j=0;j<9;j++){const t=.05+.07*j+.03*rand();ring(t,.3+.2*rand(),420+380*rand(),160+90*rand(),.26,6,5,1.6,1.41)}
      for(let j=0;j<34;j++)burst(.04+1.2*rand(),.014+.03*rand(),600,7000,.2+.5*rand(),6,.0004,.4)
    });
    // Steel splitting and what was under it going straight up.
    synth('geyser',1.15,.82,({layer,ring,burst,thud,latch})=>{
      thud(0,1.7,.58);latch(0,.8,.6);burst(0,.12,90,6800,2.9,6,.0006,.7);ring(0,.4,150,34,.9,10,5,1.8,.7);
      let a=0,b=0,c=0;
      layer(0,1.1,(t,p)=>{const n=white();a+=.45*(n-a);b+=.09*(a-b);c+=.012*(b-c);
        return ((a-b)*.75*(.6+.4*Math.sin(t*167))+(b-c)*2.4)*Math.min(1,t/.02)*Math.exp(-t*4.2)});
      for(let j=0;j<18;j++)burst(.10+rand()**.7*.95,.012+.03*rand(),420,5200,.25+.45*rand(),6,.0005,.5)
    });
    // The air gives way like wet hide: a groan, fibres that part one by one, then the ribs.
    synth('tear',1.75,.66,({layer,ring,burst,thud})=>{
      let phase=0,a=0,b=0,c=0,grip=0;
      layer(0,1.7,(t,p)=>{
        const n=white();a+=.42*(n-a);b+=.07*(a-b);c+=.010*(b-c);phase+=tau*(38+22*p)/rate;
        if(rand()<.004+.012*p)grip=.4+rand();grip*=.9982;
        const swell=Math.min(1,t/.08)*Math.exp(-Math.max(0,t-.85)*3.4);
        return swell*((a-b)*(.16+1.25*grip)*(.5+p)+(b-c)*1.6+.34*Math.sin(phase+1.6*Math.sin(phase*.51)))});
      for(let j=0;j<34;j++)burst(.05+.95*rand()**.6,.014+.05*rand(),380,5600,.22+.7*rand(),6,.0004,.5);
      for(let j=0;j<5;j++){const t=.60+.09*j+.03*rand();burst(t,.05,240,3900,.95,7,.0003,.6);ring(t,.09,420-40*j,150,.34,8,6,2.1)}
      thud(.62,1.5,.55);thud(.98,.9,.7)
    });
    synth('seal',.95,.56,({layer,ring,burst,thud})=>{
      let a=0,b=0;
      layer(0,.8,(t,p)=>{a+=.3*(white()-a);b+=.045*(a-b);return (a-b)*(.35+.65*Math.sin(t*(64+90*p))**2)*Math.min(1,t/.05)*(1-p)**1.3*1.1});
      for(let j=0;j<7;j++){const t=.44+.035*j+.02*rand();burst(t,.04,300,4600,.9,7,.0003,.6);ring(t,.07,520-30*j,190,.30,8,6,2.4)}
      thud(.52,1.25,.62);for(let j=0;j<8;j++)burst(.55+.3*rand(),.03+.04*rand(),420,4200,.3+.3*rand(),6,.0005,.4)
    });
    // Venom at work under the skin.
    synth('sear',.34,.2,({layer,burst})=>{
      let a=0,b=0;
      layer(0,.32,(t,p)=>{a+=.5*(white()-a);b+=.12*(a-b);return (a-b)*(.7+.3*Math.sin(t*230))*Math.min(1,t/.02)*(1-p)**2});
      burst(.0,.08,110,640,.9,6,.003,.5)
    });
    synth('hurt',.48,.54,({thud,ring,burst})=>{
      thud(0,.92);burst(0,.2,130,8350,.97,7,.00031);
      ring(.018,.345,166,68,.54,3,6,2,.68);
      burst(.021,.41,310,1740,1.02,5,.037,.74);
    });
    synth('pickup',.48,.33,({latch,ring,burst,thud})=>{
      latch(0,.42,1.22);thud(.016,.52,1.62);
      burst(.024,.21,440,8100,.47,5,.053,.83);
      ring(.042,.158,610,944,.094,3,3,1.69);
      latch(.124,.58,.83);ring(.138,.236,1723,1500,.076,4,6,.7);
    });
    synth('wave',1.58,.55,({layer,thud,burst})=>{
      thud(0,1.2,.81);burst(.012,1.45,43,1100,1.04,3,.1,.92);
      layer(.06,1.44,(t,p)=>Math.sin(Math.PI*p)**.74*
        (.19*Math.sin(tau*(76*t-8*t*t)+1.6*Math.sin(t*448))+.16*Math.sin(tau*79*t))*(.82+.18*Math.sin(t*22)));
    });
    synth('victory',1.94,.56,({thud,latch,burst,ring})=>{
      thud(0,1);latch(.068,.66,.65);
      burst(.015,1.81,112,7600,.98,4,.24,.91);
      ring(.098,1.52,86,645,.28,1.62,4,2.17);
      latch(.76,.51,1.39);thud(.81,.68,.75);
      burst(.803,.99,46,740,2.1,4,.013);
    });
    synth('death',2.05,.75,({thud,ring,burst,latch})=>{
      thud(0,1.3,.72);burst(0,.53,300,5780,1.52,5,.002,.83);
      ring(0,1.95,289,28,.43,5,5,3.5);
      burst(.047,1.94,52,1100,2.13,5,.081,.93);
      latch(.37,.37,.53);thud(.6,.73,.69);
    });
  }
  // Three vocal tracts in metres of game space. The body cavity and
  // glottal mass vary independently of each utterance's jaw movement.
  const beasts={
    hound: {pitch:106,size:1.08,chest:.81,lift:1.1,ref:7.45,pace:.84},
    weaver:{pitch:139,size:1.56,chest:.54,lift:1.37,ref:8.15,pace:1.08},
    reaper:{pitch:82,size:.92,chest:.68,lift:1.91,ref:7.6,pace:1},
    seer:  {pitch:162,size:1.32,chest:.31,lift:1.28,ref:8.6,pace:.96},
    titan: {pitch:57,size:.67,chest:.94,lift:3.16,ref:11,pace:1.21}
  };
  // Duration, peak level, pitch multiplier, voiced/breath ratio.
  const calls={
    spawn:[1.34,.77,1.05,.91],idle:[1.12,.34,.78,.26],
    step:[.44,.50,.83,0],wind:[.74,.71,1,.76],
    strike:[.53,.72,1.16,.9],pain:[.44,.54,1.45,.81],
    stagger:[.98,.79,1.30,.89],death:[1.66,.84,.9,.76],
    guard:[.52,.62,.85,.26]
  };
  const warning={sweep:.5,charge:.78,leap:.9,volley:.65,hex:1,sunder:2.15,slam:1.12,guard:.61};
  const takes=4,accents=3;

  // Two irregular folds, a slower ventricular rattle, and aspirated air
  // excite five independently moving throat, mouth and nasal resonances.
  // Jaw openness and voicing have separate contours to keep breaths,
  // snarls, barks and air escaping through a torn throat distinct.
  function tract(instruments,kind,cue,len,take){
    const {ring,burst,layer}=instruments;
    const profile=beasts[kind],big=kind==='titan',thin=kind==='seer'||kind==='weaver';
    const [, ,ratio,voicing]=calls[cue];
    const pitch=profile.pitch*ratio*(1+.084*white());
    const formants=profile.size*(.994+.086*white());
    const modes=[[203,306,83,1.86],[540,396,139,1.35],[1310,538,211,1.05],
                 [2040,603,312,.78],[3690,408,511,.63]].map(([hz,span,bw,gain])=>{
      const r=Math.exp(-Math.PI*bw*formants/rate);
      return {r,rr:r*r,k:0,x:0,y:0,hz:hz*(1+.04*white()),span:span*(1+.17*white()),gain}
    });
    const breath=cue==='idle',dying=cue==='death',winding=cue==='wind';
    const short=cue==='pain'||cue==='strike',stagger=cue==='stagger';
    const start=[.058,.002,.086,.013][take]*(short?.19:1);
    const hinge=[.48,.27,.64,.39][take]+.028*white();
    const breakage=[.51,.15,.65,.85][take];
    const tremor=(big?17.1:thin?33:22)*(1+.15*white());
    const shakes=white()*Math.PI,tail=.74+.05*white();
    const openness=breath?.27:cue==='guard'?.37:1;
    let fold=0,falseFold=0,third=0,upper=0,slip=0,air=0,jitter=0;
    let low=0,old=0,band=0,prev=0,cycle=0,mouth=0,amp=0,speed=1,phonation=0;
    let flutter=0,rattle=0,bite=0,source=0;
    layer(start,len-start,(t,p)=>{
      if(!(cycle++%32)){
        jitter+=.19*(white()-jitter);
        const where=(p-hinge)*13,hiss=1-breakage*Math.exp(-where*where);
        const dip=dying?1-.7*cap((p-tail)*43)*cap((tail+.074-p)*43):hiss;
        const flutterRate=tremor*t*(dying?1-.43*p:1)+shakes;
        rattle=sin(tau*flutterRate+1.2*jitter);
        const crest=cap(t*(short?140:breath?6:stagger?34:15));
        const end=cap((1-p)*(dying?6:breath?3.1:7));
        const gate=winding?.19+.81*p:breath?.7+.28*sin(p*tau+shakes):dying?.96-.64*p:
          stagger?1-.54*p:short?1-.84*p:.89-.36*p+.13*sin(p*8.9+shakes);
        amp=crest*end*dip*gate;
        const bend=winding?.21+.78*p:breath?.48+.38*sin(t*7.6+shakes):short?1-.87*p:
          dying?1-.93*p:stagger?cap(1.18-1.23*p):(.35+.65*cap(p*4.2))*cap((1-p)*2);
        mouth=cap(openness*(.062+dip*bend+.037*rattle+.085*jitter));
        speed=pitch*(.63+.52*bend+.19*mouth+.083*sin(t*31+shakes)+.19*jitter+.047*rattle);
        phonation=voicing*(1-(dying?.79*p:breath?.38*sin(8*t):0));
        for(let j=0;j<modes.length;j++){
          const m=modes[j],hz=(m.hz+m.span*mouth+.03*m.hz*jitter)*formants;
          m.k=2*m.r*Math.cos(tau*hz/rate);
        }
      }
      const n=white();
      air+=.43*(n-air);low+=.052*(air-low);band+=.163*(air-band);
      flutter+=.021*(white()-flutter);
      const f=speed*(1+slip+flutter*.28)/rate;
      fold+=f;falseFold+=f*(.503+.024*rattle+.079*jitter);third+=f*.316;
      if(fold>=1){fold--;slip=.138*white()}
      if(falseFold>=1)falseFold--;
      if(third>=1)third--;
      const a=fold<.63?sin(fold*9.973):0;
      const b=falseFold<.57?sin(falseFold*11.023):0;
      // A period-doubled rumble under the cry. Irregular closure and
      // partial venting vary its weight even during sustained calls.
      const fry=.77+.22*rattle+.29*b+.16*jitter;
      const vent=(air-.52*band)*(.69+.51*mouth+1.43*(1-phonation))+.54*low;
      const glottis=(a*(1+.35*b)+b*.79+.46*flutter)*phonation;
      const pulse=glottis+vent;
      source=pulse/(.51+Math.abs(pulse));
      const drive=source-.986*old;old=source;
      let v=0;
      for(let j=0;j<modes.length;j++){
        const m=modes[j],next=m.k*m.x-m.rr*m.y+drive*(1-m.r);
        m.y=m.x;m.x=next;v+=next*m.gain
      }
      const cavity=profile.chest*(phonation*(.42*b+.29*sin(tau*third))+.93*low);
      const tissue=(.177*source+.47*band+.26*glottis+.075*n);
      // The Oracle has two narrow vibrating vents. Air pressure detunes
      // the second vent to produce a split screech over its low register.
      if(thin){upper+=f*(3.78+.39*mouth+.18*air);if(upper>1)upper--}
      const cry=thin?.47*phonation*mouth*(sin(tau*upper+1.52*band)+.43*sin(tau*fold*5)):0;
      bite+=.63*((v*4.4+cry+tissue)*fry-bite);
      prev+=.094*(bite-prev);
      return amp*(bite+.32*prev+cavity)
    });
    if(big){
      ring(.016,Math.min(.92,len),91+rand()*37,37,.34,5,5,.8);
      burst(.01,len*.73,34,326,1.45,4,.031,.34)
    }
    if(thin)burst(start,.78*len,1560,8310,.57,3,.022,.5);
    if(breath||winding||dying){
      const late=dying?.61:.42;
      burst(.01,len*.49,160,3700*formants,breath?1.06:.51,3,.069,.52);
      burst(len*late,len*(1-late),99,2460*formants,dying?1.12:.69,3,.067,.69);
    }
  }

  function bakeCall(kind,cue,take){
    const profile=beasts[kind],big=kind==='titan',thin=kind==='seer'||kind==='weaver';
    const [length,peak]=calls[cue];
    const len=length*(cue==='wind'?1:profile.pace*(1+.12*white()));
    const tune=profile.size*(.99+.06*white());
    synth(kind+'/'+cue+'/'+take,len,peak*(big?1.08:thin?.94:1),parts=>{
      const {ring,burst,latch,thud}=parts;
      if(cue!=='step')tract(parts,kind,cue,len,take);
      // Saliva beads and irregular wet membrane clicks. On a death the
      // spacing grows as the pressure falls. Damage cues have bone snaps.
      const hurt=cue==='stagger'||cue==='death'||cue==='pain';
      if(hurt||cue==='spawn'||cue==='idle'){
        for(let i=0,n=hurt?16:6;i<n;i++){
          const p=rand()**(hurt?1.66:.85),time=p*len*.93;
          const k=(hurt?1:.56)*(.65+rand()*.55)*(1-.64*p);
          burst(time,.038+rand()*.069,320,4810,k*.81,6,.0002,.72);
          ring(time,.025+rand()*.066,318+rand()*853,78+rand()*148,.36*k,7,5,1.12)
        }
      }
      if(hurt){
        thud(0,.97,tune*1.36);
        burst(.002,.175,153,8500,1.93,7,.00021,.91);
        for(let j=0;j<(cue==='pain'?2:6);j++){
          const t=.011+rand()**2*(cue==='pain'?.062:.27);
          ring(t,.067,1044+rand()*903,297,.37,8,6,3.13);
          burst(t,.09,590,9381,.92)
        }
        if(cue==='stagger'){
          latch(.012,.58,tune);latch(.045,.45,tune*1.31);
          ring(.025,.48,2667*tune,1428*tune,.26,7,6,1.14)
        }
        if(cue==='death')for(let i=0;i<8;i++){
          const t=len*(.46+.029*i+.004*i*i)+.035*rand();
          burst(t,.09,83,1260,1.34-i*.095,6,.001,.48);
          ring(t,.092,(258+rand()*162)*tune,53,.34-i*.028,6,6,2.4)
        }
      }
      if(cue==='step'){
        if(thin){
          // A vented jet and chitin ticking against the floating harness.
          burst(0,.34,134,2222,2.24,3,.05,.54);
          ring(.021,.26,184,71,.44,4,5,.86);
          burst(.025,.23,1450,6530,.52,4,.041,.76)
        }else{
          thud(0,big?1.36:.93,tune);
          ring(.001,len*.93,130+rand()*45,big?36:57,.93,13,6,.75);
          burst(.005,len*.83,45,1710,2.47,5,.001,.76);
          const toe=.044+.036*rand();
          thud(toe,.41,1.76*tune);
          for(let i=0;i<3;i++){
            const t=toe+i*(.01+rand()*.011);
            burst(t,.052,430,7640,.82);
            ring(t,.082,2210*tune,(819+rand()*437)*tune,.17,11,5,.86)
          }
        }
        latch(.06+.034*rand(),.38,tune*.88);
        burst(.11,.215,103,4270,.48,4,.005,.81)
      }
      if(cue==='guard'){
        thud(.015,.79,tune);latch(0,1.21,.76*tune);latch(.031,.7,1.18*tune);
        ring(.004,.39,1090*tune,462*tune,.42,12,6,2.26);
        ring(.008,.27,3440*tune,2240*tune,.22,9,6,1.73);
        burst(0,.19,830,11640,1.21,6,.0004,.7)
      }
    });
  }

  // Every attack has a recognizable gesture independent of the voice.
  // The ratchet, rising arc or intake peaks just before the strike.
  function bakeAccent(action,cue,take){
    const wind=cue==='wind',len=wind?warning[action]:action==='slam'?.94:.62;
    const tune=1+white()*.067;
    synth(action+':'+cue+':'+take,len,wind?.52:.61,({ring,burst,latch,thud,layer})=>{
      const slam=action==='slam',charge=action==='charge',leap=action==='leap';
      const hex=action==='hex',arc=action==='volley'||hex;
      if(action==='sunder'){
        if(wind){
          // Blood coming to a boil behind the eye. It climbs without rest and stops dead before the light.
          let phase=0,low=0,a=0,b=0;
          layer(0,len,(t,p)=>{
            phase+=tau*tune*(52+240*p**2.6)/rate;low+=tau*(31+17*p)/rate;a+=.35*(white()-a);b+=.05*(a-b);
            const flutter=.55+.45*sin(tau*(5*t+7*t*t)),swell=p**1.4*cap((1-p)*26);
            return swell*(.52*sin(phase+2.1*sin(phase*.5))+.55*sin(low+.8*sin(phase))+(a-b)*(.5+1.7*p)*flutter)
          });
          for(let j=0;j<30;j++)burst(len*(1-rand()**1.8*.97)*.96,.02+.03*rand(),500,6200,.25+.6*rand(),6,.0005,.4)
        }else{thud(0,1.3,.62);ring(0,.5,210,38,.8,9,5,2);burst(0,.34,140,5200,1.5,5,.001,.8)}
        return
      }
      if(wind){
        if(action==='guard'){
          // Sequential plate closures, then the strained tendon holding them.
          latch(0,.77,.61*tune);latch(.052,.62,.87*tune);
          burst(.063,.44,219,1360,1.68,3,.069,.59);
          ring(.084,.38,171*tune,326*tune,.24,2.73,3,1.14)
        }else if(arc){
          let phase=0;
          layer(0,len,(t,p)=>{
            phase+=tau*tune*((hex?86:205)+(hex?263:678)*p*p)/rate;
            const edge=.53+.47*sin(tau*t*(hex?11:19));
            return cap((1-p)*21)*p*(.35+.65*edge)*(.53*sin(phase+1.7*sin(phase*1.43))+.26*sin(phase*1.071)+.24*white())
          });
          for(let j=0;j<14;j++)burst(len*(1-rand()**1.5),.036,820,7850,.71);
        }else if(charge||slam){
          for(let j=0;j<4;j++){
            const t=len*([.04,.43,.69,.84][j]+rand()*.017);
            thud(t,.36+.17*j,(slam?.73:1.08)*tune);
            latch(t+.007,.37+.15*j,.83*tune);
            if(slam)ring(t,.37,240,44,.49,5,4,1.43)
          }
          burst(len*.31,len*.69,43,990,3.15,1.6,len*.47,.56)
        }else{
          burst(.013,len*.89,250,4130,1.68,1.7,len*.62,.4);
          latch(len*.46,.71,(leap?.69:1.44)*tune);
          ring(len*.53,len*.42,leap?355:820,leap?114:351,.23,4,3,2.24)
        }
      }else if(action==='guard'){
        burst(.001,.086,1520,12100,1.39,6,.00016,.83);
        ring(.003,.43,1820*tune,1140*tune,.57,8,6,1.45);
        ring(.004,.27,2820*tune,2010*tune,.4,9,6,.88);
        thud(.009,1.13,.92*tune)
      }else if(arc){
        ring(0,.36,hex?455:1370,hex?59:279,.46,7,5,2.4);
        burst(0,.41,320,7340,1.33,4,.003,.8);
        if(hex){thud(.001,1.12,.72);ring(.006,.57,166,48,.67,8,5,2)}
      }else{
        const landing=slam||leap;
        burst(0,.39,71,landing?1960:4720,2.8,5,landing?.002:.041,.87);
        ring(.004,len*.85,landing?146:319,landing?38:64,.87,11,6,1.69);
        if(landing){
          thud(.004,1.45,.72);latch(.01,.67,.57);
          for(let j=0;j<11;j++)burst(.008+.4*rand()**2,.07,250,6420,.67)
        }else if(charge){
          latch(.011,.65,.75);burst(.055,.42,312,3750,1.14,3,.056,.68)
        }
      }
    })
  }

  function industry(){
    synth('hammer',1.78,.49,({ring,burst,latch,thud})=>{
      burst(0,.58,140,2490,.94,3,.212,.35);latch(.338,.58,.54);
      thud(.353,1.3,.65);ring(.366,1.3,103,39,.84,13,4,.92);
      ring(.353,1.12,381,289,.26,5,5,.83);
      burst(.394,1.2,40,1600,1.71,6,.019,.6);
      latch(.828,.29,.49);latch(.879,.24,.81);
    });
    synth('valve',2.36,.36,({ring,burst,latch})=>{
      latch(.03,.86,.67);latch(.111,.31,.81);
      burst(.117,1.96,470,11300,.62,4,.044,.86);
      burst(.196,1.48,181,1470,1.7,3,.14,.52);
      ring(.211,1.69,1808,1172,.051,2,4,.95);latch(1.93,.24,1.11);
    });
    synth('chain',1.41,.29,({ring,burst,latch})=>{
      for(let n=0;n<9;n++){
        const t=.057*n+.006*n*n+rand()*.02,y=.9-n*.067;
        latch(t,y,.66+rand()*.32);
        ring(t,.39,1430,1274+rand()*47,y*.27,6,6,.41);
        burst(t,.12,510,5450,y*.5);
      }
    });
    // Independent lengths and phases keep the station from looping in sync.
    for(let k=0;k<3;k++){
      const duration=[3.7,4.61,2.73][k],len=Math.ceil(rate*duration),cross=Math.round(rate*.22);
      const buf=sampleBuffer(len);
      const s=buf.getChannelData(0);
      let x=0,y=0,z=0,a=0,b=0;
      for(let i=0;i<len+cross;i++){
        const t=i/rate,n=white();
        x+=.012*(n-x);y+=.117*(n-y);z+=.64*(n-z);
        a+=(tau/rate)*([38.4,64.7,103.2][k]+.79*sin(t*2.58)+.18*x);
        b+=(tau/rate)*(163+.84*sin(t*6));
        let v;
        if(k===0)v=.103*(.35*sin(a)+.146*sin(2*a)+.089*sin(b)+1.95*x+.23*y);
        if(k===1)v=.079*((.82+.28*sin(t*18.7))*((.7+.27*sin(t*3.8))*sin(a)+.24*sin(b*2)+.09*sin(5*a+.53*sin(a)))+x*2+.37*y);
        if(k===2)v=.18*(.8+.24*sin(t*4.7))*(x*3.4+y*.97+z*.21)+.093*(n>.997?n:0);
        if(i<len)s[i]=v*Math.min(1,i/cross);
        else s[i-len]+=v*(1-(i-len)/cross);
      }
      soundBeds.push(buf)
    }
  }

  function squall(){
    // Stereo rain on corrugated steel. A separate sparse runoff loop plays
    // under the gallery roof. Unequal durations avoid synchronized repeats.
    function rainfield(id,seconds,inside){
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
          const v=inside?.13*(low-bottom)+.016*(mid-low):
            gust*(.028*(top-mid)+.103*(mid-low)+.18*(low-bottom));
          if(j<length)s[j]=v*Math.min(1,j/fade);
          else s[j-length]+=v*(1-(j-length)/fade)
        }
      }
      // Each transient has an independent hit position, wet attack and
      // pitched cavity chirp. Wrap every tail to keep loop seams continuous.
      for(let k=0;k<Math.round(seconds*(inside?14:128));k++){
        const start=Math.floor(rand()*length),pan=rand(),a=Math.sqrt(1-pan),b=Math.sqrt(pan);
        const amp=(inside?.18:.136)*(.15+.85*rand()**2);
        const lengthS=(inside?.041:.009)+rand()*(inside?.068:.022);
        const decay=Math.exp(-6/(lengthS*rate));
        const w=tau*(inside?510+rand()*1260:1630+rand()*5350)/rate;
        let gain=amp,phase=0,impact=1;
        for(let j=0;j<Math.ceil(lengthS*rate);j++){
          phase+=w*(1-.28*impact);
          const t=gain*(white()*impact+(inside?.54:.29)*sin(phase)+.15*sin(phase*1.86));
          const i=(start+j)%length;l[i]+=a*t;r[i]+=b*t;
          impact*=.985;gain*=decay
        }
      }
      clips.set(id,buf)
    }
    rainfield('downpour',5.87,false);
    rainfield('runoff',7.67,true);
    synth('thunder',4.58,.81,({burst,ring})=>{
      burst(0,.12,940,6800,1.2,6,.002,.87);
      burst(.013,.83,75,1680,1.62,5,.024,.79);
      burst(.06,3.91,21,231,3.1,4,.11,.62);
      for(let i=0;i<8;i++){
        const t=.04+2.21*rand()**2,k=1.25/(1+t);
        burst(t,.81+rand()*1.36,28,320+440*rand(),k*1.65,5,.03+rand()*.12,.76);
        ring(t,.63+rand()*.94,77+38*rand(),28+19*rand(),k*.124,6,5,1.57);
      }
    })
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
  const tracks=[];
  function ambience(){
    background=ctx.createGain();background.gain.value=.83;background.connect(airBus);
    const add=(k,x,y,z,volume,speed)=>{
      const node=ctx.createBufferSource();node.loop=true;node.buffer=soundBeds[k];node.playbackRate.value=speed;
      if(x===null){
        const g=ctx.createGain();node.connect(g);g.gain.value=volume;g.connect(background);
      }else tracks.push(spatial(node,{x,y,z},volume,background,11));
      node.start(0,rand()*node.buffer.duration)
    };
    add(0,null,0,0,.52,1);
    add(2,0,7,-32,.8,.83);
    add(1,-26,6,9,.77,.92);add(1,26,5,-8,.69,1.12);
    add(0,2,3,32,.79,.97);
    add(2,-69,3,0,.68,.78);add(1,69,6,4,.8,.91);
    skyTone=ctx.createBiquadFilter();skyTone.type='lowpass';skyTone.Q.value=-2;
    skyTone.connect(background);
    const loop=(id,destination)=>{
      const src=ctx.createBufferSource(),g=ctx.createGain();g.gain.value=0;
      src.loop=true;src.buffer=clips.get(id);src.connect(g);g.connect(destination);
      src.start(0,rand()*src.buffer.duration);return g
    };
    downpour=loop('downpour',skyTone);runoff=loop('runoff',background);
    climate();
    lastAmbient=ctx.currentTime+1.82
  }
  function climate(){
    if(!downpour||Math.abs(covered-previousRoof)<.01&&precipitation===previousRain)return;
    previousRoof=covered;previousRain=precipitation;
    const t=ctx.currentTime,amount=Math.sqrt(precipitation);
    skyTone.frequency.setTargetAtTime(Math.min(ctx.sampleRate*.46,14100-12970*covered),t,.108);
    downpour.gain.setTargetAtTime(amount*(1.28-1.02*covered),t,.115);
    runoff.gain.setTargetAtTime(amount*(.39+1.36*covered),t,.13)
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
    airBus.gain.setTargetAtTime(airLevel,t,.027);
    if(previewLevel)previewLevel.gain.setTargetAtTime(previewType==='sfx'?fxLevel:airLevel,t,.018)
  }
  // Build the sound bank in parallel with the geometry and shader work.
  // Environments without Blob workers run the same jobs in short slices.
  const jobs=[weapons,bank,industry,squall];
  for(let i=0;i<takes;i++){
    for(const kind of Object.keys(beasts))for(const cue of Object.keys(calls))
      jobs.push(()=>bakeCall(kind,cue,i));
    if(i<accents)for(const action of Object.keys(warning))for(const cue of ['wind','strike'])
      jobs.push(()=>bakeAccent(action,cue,i))
  }
  if(baking){
    for(const job of jobs)job();
    const waves=[];
    for(const [id,buf] of clips)waves.push([id,buf.channels]);
    for(const buf of soundBeds)waves.push([null,buf.channels]);
    return {seed,waves}
  }
  function renderBank(factory){
    const data=factory([],true);
    self.postMessage(data,data.waves.flatMap(([,channels])=>channels.map(c=>c.buffer)))
  }
  let worker=null,url=null;
  function stopWorker(){
    if(worker){worker.onmessage=worker.onerror=worker.onmessageerror=null;worker.terminate();worker=null}
    if(url){URL.revokeObjectURL(url);url=null}
  }
  function warm(){
    if(!jobs.length||failed)return;
    const end=performance.now()+5;
    try{do{jobs.shift()()}while(jobs.length&&performance.now()<end)}
    catch(e){failed=true;console.warn('Synthesis unavailable',e)}
    if(jobs.length)setTimeout(warm,8)
  }
  function fallback(event){
    event?.preventDefault?.();stopWorker();
    if(window.requestIdleCallback)window.requestIdleCallback(warm,{timeout:200});
    else setTimeout(warm,0)
  }
  if(typeof window!=='undefined'){
    try{
      // Only the embedded synthesis functions are copied, with no URL
      // lookups, imported scripts, media files or user-supplied code.
      const code=['"use strict";(',renderBank.toString(),')(',makeSound.toString(),');'];
      url=URL.createObjectURL(new Blob(code,{type:'text/javascript'}));
      worker=new Worker(url);
      worker.onerror=worker.onmessageerror=fallback;
      worker.onmessage=({data})=>{
        if(!worker)return;
        stopWorker();
        try{
          for(const [id,channels] of data.waves){
            const buf=sampleBuffer(channels[0].length,channels.length);
            for(let i=0;i<channels.length;i++)buf.copyToChannel(channels[i],i);
            if(id===null)soundBeds.push(buf);else clips.set(id,buf)
          }
          seed=data.seed;jobs.length=0
        }catch{
          clips.clear();soundBeds.length=0;fallback()
        }
      }
    }catch{fallback()}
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
      if(!ctx){
        stopWorker();
        ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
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
        while(jobs.length)jobs.shift()();
        acoustics();ambience()
      }
      ctx.resume().catch(()=>{});gain()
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
    node.buffer=clips.get(shot?'switch':'downpour');g.gain.value=shot?fxLevel:airLevel;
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
  function spatial(input,point,vol,dest,ref=5,lift=0,wet=0){
    const direct=ctx.createGain(),stereo=ctx.createChannelMerger(2),sides=[];
    input.connect(direct);
    for(let ear=0;ear<2;ear++){
      const shade=ctx.createBiquadFilter(),delay=ctx.createDelay(.005),amp=ctx.createGain();
      shade.type='lowpass';shade.Q.value=-1.4;
      direct.connect(shade);shade.connect(delay);delay.connect(amp);amp.connect(stereo,0,ear);
      sides.push({shade,delay,amp});
    }
    stereo.connect(dest);
    const emitter={point,sides,vol,ref,lift,wet,stereo,direct,prev:-1,source:input,base:input.playbackRate.value};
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
    let blocked=0;
    const invX=1/(dx||1e-8),invZ=1/(dz||1e-8);
    if(Math.max(Math.abs(x),Math.abs(x+dx))>=30){
      const step=Math.abs(dx)<1e-8?1e-8:dx;
      for(let i=0;i<4;i++){
        const wall=i===0?-46:i===1?-35:i===2?30:41;
        const a=(wall-x)/step,b=(wall+5-x)/step;
        const t0=Math.max(0,Math.min(a,b)),t1=Math.min(1,Math.max(a,b));
        if(t0>=t1)continue;
        const z0=z+dz*t0,z1=z+dz*t1,lane=Math.round((z0+z1)/32);
        if(Math.abs(lane)>1||Math.max(Math.abs(z0-16*lane),Math.abs(z1-16*lane))>3.6||
           Math.max(y+dy*t0,y+dy*t1)>7.5)blocked+=.62
      }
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
    const blocked=absorption(h.x,h.y,h.z,dx,dy,dz);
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
  // A BufferSource is single-use. Reuse its buffer, and reject excess layers
 // before allocating a graph. Preserve eight slots for first-person feedback.
 const spatialCap=48,totalCap=56;
 const minimumGap={hit:.037,crit:.038,gib:.043,break:.05,blast:.05,thud:.062,bolt:.026,rupture:.07,geyser:.09};
 function voice(id,p,volume=1,pan=0,delay=0,variation=.057,options=null){
   if(active.size>=(p?spatialCap:totalCap))return null;
    const node=ctx.createBufferSource();node.buffer=clips.get(id);
    node.playbackRate.value=(options?.tune??1)*(1+white()*variation);
    const dry=ctx.createGain();dry.gain.value=volume;
    let spatialVoice=null,local;
    if(p&&Number.isFinite(p.x+p.y+p.z)){
      spatialVoice=spatial(node,p,1,dry,options?.ref??(id==='hammer'?11:5),options?.lift,options?volume:0);
      spatialVoice.moving=id==='bolt'||!!options;emitters.add(spatialVoice)
    }else if(pan){
      local=ctx.createStereoPanner();local.pan.value=pan;
      node.connect(local);local.connect(dry)
    }else node.connect(dry);
    if(id==='thunder')dry.connect(skyTone);
    else if(id==='hammer'||id==='valve'||id==='chain')dry.connect(background);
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
  // A shuffled bag for each class / gesture prevents a duplicate phrase
  // even at a bag boundary. Each monster keeps its own pitch and timers.
  const bags=new Map(),actors=new WeakMap();
  function choose(key,count){
    let bag=bags.get(key);
    if(!bag){bag={list:[],last:-1};bags.set(key,bag)}
    if(!bag.list.length){
      for(let i=0;i<count;i++){
        const j=rand()*(i+1)|0;
        bag.list[i]=bag.list[j];bag.list[j]=i
      }
      if(bag.list[count-1]===bag.last){
        const first=bag.list[0];
        bag.list[0]=bag.last;bag.list[count-1]=first
      }
    }
    bag.last=bag.list.pop();return key+bag.last
  }
  const throttle={spawn:1.3,idle:1.43,step:.105,wind:.24,strike:.14,pain:.183,stagger:.31,death:2,guard:.149};
  function creature(kind,cue,pos,action=''){
    if(!ctx||failed||muted||!level||!fxLevel||!pos||!Number.isFinite(pos.x+pos.y+pos.z))return;
    if(kind==='reaper'&&action.startsWith('cut'))action='volley';
    const profile=beasts[kind];
    if(!profile||!calls[cue])return;
    const now=ctx.currentTime;
    let actor=actors.get(pos);
    if(!actor){actor={tune:1+white()*.047,last:{},muteUntil:0,throat:[]};actors.set(pos,actor)}
    const minor=cue==='step'||cue==='idle'||cue==='pain'||cue==='guard';
    if(active.size>=(minor?32:spatialCap)||now-(actor.last[cue]??-10)<(kind==='reaper'&&action==='charge'&&cue==='step'?.072:throttle[cue]))return;
    if(now<actor.muteUntil&&(cue==='idle'||cue==='pain'))return;
    const deflect=cue==='guard'&&now-(actor.last.guard??-10)<1.17;
    actor.last[cue]=now;
    const wind=cue==='wind',attack=wind||cue==='strike';
    if(!minor){
      // A stagger, death or new attack interrupts the previous breath.
      // Never let a cancelled wind-up finish on the other side of a kill.
      for(const part of actor.throat)if(active.has(part.node)){
        part.dry.gain.setTargetAtTime(0,now,.009);
        part.node.stop(now+.039)
      }
      actor.throat.length=0;
      actor.muteUntil=now+(wind?(warning[action]||.69):cue==='death'?2:cue==='stagger'?.46:.22)
    }
    const foot=cue==='step'&&kind!=='seer';
    const lift=foot?.17:profile.lift*(cue==='death'?.56:cue==='pain'?.86:1);
    const point=foot?{x:pos.x,y:pos.y,z:pos.z}:pos;
    const ref=profile.ref*(cue==='idle'?.79:foot?.87:attack?1.18:1);
    const tune=actor.tune*(wind?cap(.74/(warning[action]||.74),.92,1.14):1);
    const key=choose(kind+'/'+cue+'/',takes);
    const main=voice(key,point,.88+.12*rand(),0,0,foot?.092:.048,{ref,lift,tune});
    if(cue==='idle')actor.throat=actor.throat.filter(part=>active.has(part.node));
    if(main&&(!minor||cue==='idle'))actor.throat.push(main);
    if(cue==='guard'){
      const extra=choose(deflect?'guard:strike:':'guard:wind:',accents);
      voice(extra,point,deflect?.91:.72,0,0,.023,{ref,lift:lift*.79})
    }else if(attack&&warning[action]){
      const extra=choose(action+':'+cue+':',accents);
      // The breech of the Warden's gun takes longer to charge than any gland.
      const layer=voice(extra,point,wind?.89:.85,0,0,.014,{ref,lift:lift*.79,...(kind==='titan'&&action==='volley'&&wind?{tune:.66}:{})});
     if(layer)actor.throat.push(layer)
    }
  }
  function play(id,position){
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
    if(id==='step'){
      stepSide*=-1;boot=(boot+1+(rand()>.65?1:0))%4;
      voice(boot?'step'+boot:'step',null,.91+rand()*.09,.15*stepSide,0,.085);
    }else if(id==='shotgun'){
      voice(id,null,1,0,0,.011);voice('breech',null,.89,.12,0,.015);
      voice('case',null,.82,-.67,.208,.065);voice('case',null,.76,.76,.227,.067);
    }else if(id==='plasma'){
      cycle=(cycle+1)%3;voice(cycle?'plasma'+cycle:id,null,.96,.067,0,.032)
    }else{
      voice(id,position,1,0,0,.061)
    }
    if(fxLevel>0&&(id==='shotgun'||id==='boom'||id==='blast'||id==='plasma')){
      background.gain.cancelScheduledValues(now);
      background.gain.setTargetAtTime(id==='plasma'?.56:.28,now,.013);
      background.gain.setTargetAtTime(.83,now+.104,.27)
    }
  }
  function listener(camera,dt=.016){
    if(!ctx||failed||muted||!camera)return;
    const p=camera.position,{x,y,z,w}=camera.quaternion;
    Object.assign(head,{x:p.x,y:p.y,z:p.z,fx:-2*(x*z+w*y),fy:-2*(y*z-w*x),fz:2*(x*x+y*y)-1,
      rx:1-2*(y*y+z*z),ry:2*(x*y+w*z),rz:2*(x*z-w*y)});
    const now=ctx.currentTime;
    const zone=cap((Math.abs(p.x)-25)/10);
    const zOff=Math.min(Math.abs(p.z),Math.abs(Math.abs(p.z)-16));
    const beneath=cap((Math.abs(p.x)-20.6)*1.64)*cap((4.45-zOff)*1.5)*cap((3.73-p.y)*1.6);
    covered=Math.max(beneath,cap((Math.abs(p.x)-26)*.29));
    climate();
    if(Math.abs(zone-oldZone)>.018||zone!==oldZone&&(zone===0||zone===1)){
      room.mix.gain.setTargetAtTime(.31*(1-zone),now,.18);
      vault.mix.gain.setTargetAtTime(.38*zone,now,.14);oldZone=zone
    }
    // Update spatial cells at a fixed control rate independent of GPU speed.
    space+=dt;bedClock+=dt;
    if(space>=1/75){
      for(const e of emitters)locate(e,space);
      space=0
    }
    // Distant machinery is static. Keep its control rate independent from
    // the moving projectiles, with less automation traffic while looking around.
    if(bedClock>=1/30){
      for(const e of tracks)locate(e,bedClock);
      bedClock=0
    }
    if(now>lastAmbient){
      const side=rand()<.5?-1:1;
      const event=rand();
      const source=Math.abs(p.x)<30?{x:side*(21+rand()*6),y:6+rand()*8,z:19*white()}:
        {x:Math.sign(p.x)*(52+rand()*21),y:6,z:side*15};
      play(event<.38?'hammer':event<.67?'valve':'chain',source);
      lastAmbient=now+2.64+rand()*4.77
    }
  }
  function pause(v){muted=!!v;if(!muted)endPreview();gain()}
  function volume(v){if(Number.isFinite(v)){level=cap(v);gain()}}
  return {start,volume,pause,listener,play,creature,mix,weather,preview,condition};
}
