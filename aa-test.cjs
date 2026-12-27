// node aa-test.cjs [default|noaa|cpu ...]  (AA_WIDTH=1920 for 1080p)
// Compare the actual browser composite, including any WebGPU presentation canvas.
// Luma and edge strength use the 0..255 display scale, not linear scene values.
// Frame changes include ash, lighting, animated surfaces and the game's grain.
const {chromium}=require('playwright'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const width=Number(process.env.AA_WIDTH||1280),height=Math.round(width*9/16);
const modes=process.argv.slice(2);
if(!modes.length)modes.push('default','noaa','cpu');
const hook=`window.aaProbe={game,cam,step(dt=1/90){
  if(state!=='play')throw Error('Unexpected game state '+state);
  opts.cap=0;window.aaStopped=false;
  const now=performance.now();prev=now-1000*dt;loop(now);window.aaStopped=true;
}};`;
async function check(b,file,mode){
  if(!['default','noaa','cpu'].includes(mode))throw Error('Unknown AA mode '+mode);
  const p=await b.newPage({viewport:{width,height}}),errors=[],base='work/aa-'+mode+'-';
  await p.context().setOffline(true);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{
    if(m.type()==='error'||m.type()==='warning'&&/validation|uncaptured|webgpu|shader|device lost/i.test(m.text()))errors.push(m.text().slice(0,750))
  });
  await p.addInitScript(()=>{let x=18421;Math.random=()=>((x=Math.imul(x,1664525)+1013904223>>>0)/4294967296)});
  try{
    await p.goto(pathToFileURL(file).href+(mode==='default'?'':'?'+mode));
    await p.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:60000});
    await p.click('#start');
    await p.evaluate(()=>{
      window.aaStopped=true;
      const {game:g,step}=aaProbe;g.reset();g.s.p.set(11.42,0,7.35);
      g.s.yaw=-.48;g.s.pitch=.26;
      window.walk=async(n,dy=0)=>{for(let i=0;i<n;i++){
        await new Promise(requestAnimationFrame);g.s.yaw+=dy;step()
      }};
      return walk(17)
    });
    const capture=async name=>{
      const png=await p.screenshot({type:'png',path:base+name+'.png'});
      // Decode the screenshot in a detached 2-D canvas. No GPU readback or DOM layer selection.
      return p.evaluate(async src=>{
        const img=new Image();img.src='data:image/png;base64,'+src;await img.decode();
        const {width:w,height:h}=img,ctx=new OffscreenCanvas(w,h).getContext('2d');
        ctx.drawImage(img,0,0);
        const data=ctx.getImageData(0,0,w,h).data,Y=new Float32Array(w*h);
        let mean=0,diff=0,edge=0,n=0;
        for(let i=0;i<Y.length;i++){
          Y[i]=data[i*4]*.2126+data[i*4+1]*.7152+data[i*4+2]*.0722;mean+=Y[i]
        }
        // Static architecture sample excludes the weapon, crosshair, notices and gauges.
        for(let y=Math.ceil(h*.25);y<h*.58;y++)for(let x=Math.ceil(w*.09);x<w*.43;x++){
          const i=y*w+x;edge+=(Y[i]-Y[i+1])**2+(Y[i]-Y[i+w])**2;
          if(window.previousY)diff+=Math.abs(Y[i]-previousY[i]);n++
        }
        window.previousY=Y;
        return {mean:mean/Y.length,edge:Math.sqrt(edge/(2*n)),delta:diff/n}
      },png.toString('base64'))
    };
    const frames={};
    for(const [id,n,pan] of [['still',0,0],['still2',1,0],['still3',1,0],['slow',1,.0008],['slow2',1,.0008]]){
      if(n)await p.evaluate(a=>walk(...a),[n,pan]);frames[id]=await capture(id)
    }
    await p.evaluate(()=>{aaProbe.game.s.pitch=-.56;aaProbe.game.s.yaw=0;return walk(12)});
    frames.grate=await capture('grate');
    await p.evaluate(()=>{aaProbe.game.s.yaw=.41;aaProbe.game.s.pitch=.1;return walk(12)});
    frames.aim=await capture('aim');
    await p.evaluate(()=>{let {game:g,step}=aaProbe;g.trigger(true);step();g.trigger(false)});
    frames.flash=await capture('flash');
    await p.evaluate(()=>walk(20));frames.recoil=await capture('recoil');
    await p.evaluate(()=>walk(62));frames.recovered=await capture('recovered');
    const pan=await p.evaluate(async()=>{
      const {game:g,step}=aaProbe;g.reset();g.s.p.set(11.42,0,7.35);
      let last=performance.now(),start=last,samples=[];
      while(last-start<3600){
        const t=await new Promise(requestAnimationFrame),sec=(t-start)/1000;
        g.s.yaw=-.32+.68*Math.sin(2.25*sec);g.s.pitch=-.08+.46*Math.cos(3.6*sec);
        step((t-last)/1000);if(sec>.36)samples.push(t-last);last=t
      }
      samples.sort((x,y)=>x-y);
      return {fps:samples.length*1000/samples.reduce((a,b)=>a+b),p95ms:samples[Math.floor(samples.length*.95)]}
    });
    await capture('turn');
    const result={mode,width,height,backend:await p.evaluate(()=>({...document.body.dataset})),pan,frames,errors};
    const json=JSON.stringify(result,(k,v)=>typeof v==='number'?+v.toFixed(3):v,2);
    fs.writeFileSync(base+'metrics.json',json);console.log(json);
    if(errors.length||frames.still.edge<1||frames.flash.mean<frames.aim.mean+1)process.exitCode=1
  }finally{if(errors.length)console.error(errors);await p.close()}
}
(async()=>{
  fs.mkdirSync('work',{recursive:true});
  const src=fs.readFileSync('outputs/Cinderfall-Bastion.html','utf8'),file='work/aa-instrumented.html';
  if(!src.includes('function loop(now){')||!src.includes('/* TEST_HOOK */'))throw Error('Check game test hook');
  fs.writeFileSync(file,src.replace('function loop(now){','function loop(now){if(window.aaStopped)return;').replace('/* TEST_HOOK */',hook));
  const b=await chromium.launch({channel:process.env.QA_BROWSER||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try{for(const mode of modes)await check(b,file,mode)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
