// Opens the offline build in Chrome and lets the robot play it: a shader that fails to compile, a page error
// or a run that cannot be finished stops the publication. Pictures go to work/view/.
// Talks to the installed Chrome directly, nothing else to install. `--gpu` uses the graphics card of this
// computer, otherwise everything is drawn in software. `--map=7` plays that level again. CHROME names another
// executable.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const {makeRobot}=require('./robot.cjs');
const hook=`{
 ${makeRobot.toString()}
 opts.preset='low';{const q=document.getElementById('preset');q.value='low';for(const k of ['input','change'])q.dispatchEvent(new Event(k,{bubbles:true}))}
 // A refused call names every program that did not link: that is the usual reason.
 const sound=where=>{const gl=r.getContext(),last=gl.getError(),e=refused||last;if(e)throw Error('WebGL '+e+' '+where+' '+r.info.programs.filter(p=>!gl.getProgramParameter(p.program,gl.LINK_STATUS)).map(p=>p.name+': '+(gl.getProgramInfoLog(p.program)||'').slice(0,160)).slice(0,3).join(' | '))};
 // And the first shape that was refused, with the textures of its own target it was reading, if any.
 let refused='';{const gl=r.getContext(),put=r.renderBufferDirect;r.renderBufferDirect=function(cam,scene,geo,mat,o,part){
   put.call(this,cam,scene,geo,mat,o,part);if(refused)return;const e=gl.getError();if(!e)return;
   const to=r.getRenderTarget(),own=to?[to.texture,...(to.textures||[]),to.depthTexture].filter(Boolean):[],hit=[];
   const look=(list,from)=>{for(const k in list||{}){const v=list[k]?.isTexture?list[k]:list[k]?.value;for(const t of Array.isArray(v)?v:[v])if(t?.isTexture&&own.includes(t))hit.push(from+k)}};
   look(mat.uniforms,'');look(r.properties.get(mat).uniforms,'built ');look(mat,'material ');
   refused=e+' at "'+(o.name||o.parent?.name||o.type)+'" / '+(mat.name||mat.type)+' into '+(to?(to.texture.name||to.constructor.name)+' '+to.width+'x'+to.height:'the screen')+', reads '+(hit.join(', ')||'none of it')
 }}
 const robot=makeRobot({game,plan,B:__bundle,V}),draw=n=>{for(let i=0;i<n;i++)loop(prev+16.67);sound('in the picture')};
 window.view={
  title(){draw(1);return state},
  start(){opts.cap=0;start();draw(2);return state+', map '+plan.seed},
  // Everything is simulated, nothing is drawn, until the phase is reached.
  until(phase,seconds){for(let t=0;t<seconds;t+=.5){if(game.run.r.phase===phase)return phase+' '+game.run.r.map;robot.play(.5)}throw Error('No '+phase+' after '+seconds+' s, still '+game.run.r.phase+' '+robot.stuck.join())},
  picture(n=2){draw(n);return JSON.stringify({phase:game.run.r.phase,rooms:[...scenery.shown],at:s.p.toArray().map(v=>+v.toFixed(1)),signs:s.signs.length,calls:r.info.render.calls})},
  // What every way out shows of the place behind it, all six sides.
  ahead(){let n=0;for(let i=0;i<4;i++){glimpse.open(i);for(let side=0;side<6;side++){glimpse.side();n++;sound('in the look at stage '+i+', side '+side)}}
    // Put back the one the open way is showing.
    const on=game.run.r.next;if(on&&game.run.r.view){glimpse.open(on.n);while(!glimpse.side());sound('in the look put back')}draw(1);return n+' sides'},
  // The tearing and the walk through, a few pictures of each.
  step(seconds){for(let t=0;t<seconds-1/60;t+=1/60)game.advance(1/60);draw(1);return game.run.r.phase+(s.finish?' '+s.finish.t.toFixed(2):'')},
  look(){const o=game.run.r.spot;s.p.set(o.x+3*Math.sin(o.yaw),o.y,o.z+3*Math.cos(o.yaw));s.yaw=o.yaw;s.pitch=0;draw(2);return game.run.r.phase}
 };
}`;
async function main(){
  fs.mkdirSync('work/view',{recursive:true});
  const file=path.resolve('work/view/check.html'),src=fs.readFileSync('outputs/Cinderfall-Bastion.html','utf8').replace(/\r\n/g,'\n');
  const html=src.replace('function lock(){look.lock()}','function lock(){}').replaceAll('requestAnimationFrame(loop);','').replace('/* TEST_HOOK */',()=>hook);
  if(!html.includes(hook)||html.includes('function lock(){look.lock()}'))throw Error('Check the probe hook');
  fs.writeFileSync(file,html);
  const map=+(process.argv.find(a=>a.startsWith('--map='))||'').slice(6),gpu=process.argv.includes('--gpu'),win=process.platform==='win32',home=fs.mkdtempSync(path.join(os.tmpdir(),'cinder-view-'));
  const chrome=spawn(process.env.CHROME||(win?'C:/Program Files/Google/Chrome/Application/chrome.exe':'google-chrome'),['--headless=new','--remote-debugging-port=0','--user-data-dir='+home,'--no-first-run','--no-default-browser-check','--mute-audio','--window-size=480,270',...(gpu?['--use-angle='+(win?'d3d11':'default')]:['--enable-unsafe-swiftshader','--use-angle=swiftshader']),...(win?[]:['--no-sandbox']),'about:blank'],{stdio:['ignore','ignore','pipe']});
  const errors=[],told=new Set(),from=Date.now(),wait=new Map();let id=0,socket;
  const limit=setTimeout(()=>{console.error('Out of time');chrome.kill();process.exit(1)},1000*(+process.env.LIMIT||1200));
  try{
    const port=await new Promise((ok,no)=>{let text='';chrome.on('error',no);chrome.on('exit',c=>no(Error('Chrome left with '+c+' '+text.slice(-300))));chrome.stderr.on('data',d=>{const m=(text+=d).match(/127\.0\.0\.1:(\d+)/);if(m)ok(m[1])})});
    const tab=(await(await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t=>t.type==='page');
    socket=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((ok,no)=>{socket.onopen=ok;socket.onerror=no});
    const fail=text=>{errors.push(text);console.error(String(text).slice(0,350))};
    socket.onmessage=e=>{
      const m=JSON.parse(e.data),p=m.params;
      if(m.id){wait.get(m.id)(m);wait.delete(m.id)}
      else if(m.method==='Runtime.exceptionThrown')fail(p.exceptionDetails.exception?.description||p.exceptionDetails.text);
      // What the driver has to say about a call it refused.
      else if(m.method==='Log.entryAdded'&&/GL_|WebGL/.test(p.entry.text)&&!told.has(p.entry.text)){told.add(p.entry.text);console.log('     '+p.entry.text.slice(0,300))}
      else if(m.method==='Runtime.consoleAPICalled'&&p.type==='error')fail(p.args.map(a=>a.value??a.description).join(' '))
    };
    const send=(method,params={})=>new Promise(ok=>{wait.set(++id,ok);socket.send(JSON.stringify({id,method,params}))});
    const ask=async expression=>{const {result,error}=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(error||result.exceptionDetails)throw Error(error?.message||result.exceptionDetails.exception?.description);return result.result.value};
    await send('Runtime.enable');await send('Log.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:480,height:270,deviceScaleFactor:1,mobile:false});
    // Without WebGPU and under the name of a software renderer: the paths the game takes on the weakest machines.
    if(process.argv.includes('--plain'))await send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(Navigator.prototype,'gpu',{get:()=>undefined});const ask=WebGL2RenderingContext.prototype.getParameter;WebGL2RenderingContext.prototype.getParameter=function(k){return k===37446?'SwiftShader':ask.call(this,k)}"});
    await send('Page.navigate',{url:pathToFileURL(file).href+'?check'+(map?'#'+map:'')});
    while(!await ask("typeof view==='object'")){if(errors.length)throw Error('It never opened');await new Promise(ok=>setTimeout(ok,500))}
    const say=async(name,call)=>console.log(String(((Date.now()-from)/1000).toFixed(0)).padStart(4)+' s',name,await ask(call));
    const shot=async name=>{const m=await send('Page.captureScreenshot',{format:'jpeg',quality:86});fs.writeFileSync('work/view/'+name+'.jpg',Buffer.from(m.result.data,'base64'))};
    await say('title','view.title()');await shot('title');
    await say('start','view.start()');await say('ahead','view.ahead()');await say('guard',"view.until('guard',30)");await say('picture','view.picture()');await shot('guard');
    await say('heart',"view.until('heart',240)");await say('look','view.look()');await shot('heart');
    await say('tear',"view.until('tear',60)");for(const t of [.9,.9,.8])await say('tearing','view.step('+t+')');await shot('tear');
    await say('organs',"view.until('pick',30)");await say('wait','view.step(1.4)');await say('look','view.look()');await shot('organs');
    // Step back first: whoever stands at the wound when it opens walks right through.
    await say('open',"view.until('open',60)");await say('back','view.look()');await say('portal','view.step(3)');await say('ahead','view.ahead()');await say('look','view.look()');await shot('portal');
    await say('through',"view.until('leave',60)");for(const t of [.5,.5])await say('passage','view.step('+t+')');await say('next room',"view.until('rest',20)");await say('picture','view.picture()');await shot('next');
    if(errors.length)throw Error('Errors in the browser: '+errors.length);
    console.log('One rift from door to door in Chrome, no errors')
  }finally{
    await new Promise(ok=>setTimeout(ok,500));clearTimeout(limit);socket?.close();chrome.removeAllListeners('exit');const gone=new Promise(ok=>chrome.on('exit',ok));chrome.kill();await Promise.race([gone,new Promise(ok=>setTimeout(ok,3000))]);
    try{fs.rmSync(home,{recursive:true,force:true,maxRetries:4,retryDelay:300})}catch{}
  }
}
main().then(()=>process.exit(0),e=>{console.error(e.stack.slice(0,900));process.exit(1)});
