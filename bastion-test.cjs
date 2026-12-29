// Test the shipped game in an offline browser. Stop the presentation clock so
// collision, natural attack selection and the visible windups can be replayed.
const fs=require('fs'),{chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('url');
(async()=>{
 const b=await chromium.launch({channel:process.env.QA_BROWSER||'chrome',headless:true,args:process.env.CI?['--enable-unsafe-swiftshader']:[]});
 const errors=[];
 try{
 const p=await b.newPage({viewport:{width:1440,height:810},deviceScaleFactor:process.env.QA_SMALL?1/3:1});await p.context().setOffline(true);
 p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
 p.on('console',m=>{if(m.type()==='error'||/uncaptured|device lost/i.test(m.text()))errors.push(m.text().slice(0,650))});
 fs.mkdirSync('work',{recursive:true});
 const file='work/field-test.html';
 const code=fs.readFileSync('outputs/Cinderfall-Bastion.html','utf8')
  .replace('function lock(){look.lock()}','function lock(){}')
  .replace('function loop(now){','function loop(now){if(window.stopClock)return;')
  .replace('/* TEST_HOOK */',`window.field={game,cam,s,opts,sc,snd,terrain:__bundle.terrain,
   render(){
     opts.cap=0;prev=performance.now()-6;window.stopClock=false;loop(prev+6);window.stopClock=true;
     return [r.info.render.calls,r.info.render.triangles]
   },sim(t){for(let i=0;i<Math.round(t*120)&&s.alive;i++)game.advance(1/120)},
   position(x,y,z,yaw,pitch){
    game.clearInputs();s.p.set(x,y,z);s.v.set(0,0,0);s.yaw=yaw;s.pitch=pitch;s.inv=100;
   }}`);
 fs.writeFileSync(file,code);
 await p.goto(pathToFileURL(file).href);await p.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:75000});
 await p.click('#start');await p.evaluate(()=>{window.stopClock=true;field.game.reset()});
 const snap=async name=>{await p.screenshot({path:'work/field-'+name+'.jpg',quality:96})};
 const routes=await p.evaluate(()=>{
   const {terrain:{floor,move,solid}}=field;
   const results=[];
   for(const s of [-1,1])for(const z of [-16,0,16]){
     let p={x:15*s,y:0,z};for(let i=0;i<400;i++){move(p,.1*s,0,.396,null);p.y=floor(p.x,p.z,p.y)}results.push(+p.x.toFixed(1));
     for(let i=0;i<400;i++){move(p,-.1*s,0,.396,null);p.y=floor(p.x,p.z,p.y)}results.push(+p.x.toFixed(1));
     if(!solid(30*s,1,z,0)||!solid(45.9*s,1,z,62*s))throw Error('lock');
   }
   for(const s of [-1,1]){
     let p={x:s*38,y:0,z:-16};for(let i=0;i<320;i++)move(p,0,.1,.396,null);
     if(Math.abs(p.z-16)>.01)throw Error('lateral aisle blocked');
     for(const t of [-1,1]){
       let a={x:s*26,y:0,z:t*31},v={x:s*49,y:0,z:t*16};
       for(let i=0;i<190;i++){
         move(a,0,-.1*t,.396,0);a.y=floor(a.x,a.z,a.y);
         move(v,s*.1,0,.396,s*62);v.y=floor(v.x,v.z,v.y)
       }
       if(Math.abs(a.y-4.2)>.01||Math.abs(v.y-3.45)>.01)throw Error('ramp '+JSON.stringify([a,v]));
     }
   }
   return results
 });
 console.log('Traversals',routes);assert.deepEqual(routes,[-55,-15,-55,-15,-55,-15,55,15,55,15,55,15]);
 for(const [name,x,y,z,yaw,pitch,lock] of [
  ['gallery',-25,4.2,12,-.59,.024,0],['court',0,0,22,0,.076,0],
  ['flank',-17,0,14,-2.4,.19,0],['side',0,0,0,-Math.PI/2,.11,0],
  ['lock',27,0,0,-Math.PI/2,.062,null],['junction',38,0,15,0,.05,null],
  ['east',50,0,.42,-1.57,.19,62],['west',-50,0,0,1.57,.19,-62],
  ['far',66,3.45,16,.6,-.16,62],['cross',20,0,0,-1.57,.09,null]
 ]){
   const stats=await p.evaluate(async([x,y,z,yaw,pitch,lock])=>{
     let {game:g,s,position,render}=field;g.reset();s.lock=lock;s.travel=lock===null;s.stage=2;s.t=4.98;
     position(x,y,z,yaw,pitch);
     let stat;
     for(let i=0;i<7;i++){await new Promise(requestAnimationFrame);stat=render()}
     return stat
   },[x,y,z,yaw,pitch,lock]);
   console.log(name,...stats);await snap(name)
 }
 for(const [name,stage,turns,range] of [
    ['charge',0,0,10],['leap',0,1,8],['sweep',0,0,2.75],['guard',0,3,2.96],
    ['volley',1,0,12],['hex',1,1,11],['slam',4,0,4.82],['rush',4,1,15]
 ]){
    const start=await p.evaluate(([stage,turns,range])=>{
     const {game:g,s,position,sim,render}=field;s.stage=stage;g.reset(true,1);
     const x=stage===1?-62:0;position(x,0,4,0,stage===1?.24:stage===4?.25:.073);
     sim(.73);const e=g.enemies[0];e.pos.set(x,e.flying?2.3:0,4-range);e.rig.root.rotation.y=0;e.nav=0;e.turns=turns;e.ranged=turns===1?2:0;e.delay=.018;
     sim(.057);const tag=e.action;sim(e.wind*.37);render();return [tag,e.wind,e.attack,e.guard,e.open,s.danger]
    },[stage,turns,range]);
    assert.equal(start[0],name==='rush'?'charge':name,name+' select');await snap(name);
    const result=await p.evaluate(()=>{
       const {game:g,s,sim}=field;let e=g.enemies[0];s.inv=0;
       const before=e.pos.clone(),health=s.hp+s.armor;
       sim(.56*e.wind);
       const result=[e.pos.distanceTo(before),health-s.hp-s.armor,g.bolts.length,e.attack];
       sim(.21*e.wind);result.push(e.open,health-s.hp-s.armor);
       return result
    });
    console.log(name,start,result);
    if(['sweep','leap','slam','charge','rush','hex'].includes(name))assert(result[5]>0,name+' did not connect');
    if(name==='volley')assert(result[2]>0);
    if(name==='guard')assert(start[3]);
    if(name==='hex'||name==='leap')assert(start[5]>.15,'missing danger cue');
    assert(result[4],name+' missing recovery')
 }
 const test=await p.evaluate(()=>{
   const {game:g,s,sim,position}=field;g.reset();position(10,0,14,0,0);sim(.73);
   const e=g.enemies[0];e.pos.set(10,0,6);e.nav=0;e.delay=0;sim(.23);
   const occluded=!e.clear&&e.action==='';sim(3.1);
   const flanked=e.clear||Math.abs(e.pos.x-10)>2;
   g.reset();sim(.73);let f=g.enemies[0];g.press('Digit2');g.trigger(true);
   for(let i=0;i<210&&!f.stagger;i++){
     const d=f.weak.clone().sub(field.cam.position);
     s.yaw=Math.atan2(-d.x,-d.z);s.pitch=Math.asin(d.y/d.length())-s.kick;sim(1/120)
   }
   g.trigger(false);return {occluded,flanked,staggered:f.stagger>0&&f.open&&f.hp>0}
 });
 console.log('Cover and stagger',test);assert.deepEqual(test,{occluded:true,flanked:true,staggered:true});assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
