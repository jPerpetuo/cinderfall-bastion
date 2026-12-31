// The match of the sample. Three stages, each in rooms of its own with every other door shut: find the
// rift, break its guard, tear the heart out by hand, take one organ and walk through what is left of
// the wound into the next place. The Warden waits in the last one, behind the furnace.
// Nothing here is ever explained on the screen. Ribs open as the guard falls, lamps turn red on the
// way, the heart is louder from close by, and the way on shows where it leads.
import * as T from 'three';
import {floor} from 'terrain';
import {sight,walk} from 'tactics';
import {cell,wx,wz,roomAt,walkRooms} from 'atlas';
import {tube,plain,noise3,weld} from 'props';
import {fleshMaterial} from 'storm';
import {heartMesh,makeRip,RIP} from 'heart';
import {PASS} from 'passage';
import {organ} from 'organs';
import {GAINS} from 'gains';
// How high the organs hang.
const HIGH=1.46;
const V=T.Vector3,{min,max,abs,sin,cos,hypot,PI}=Math,R=Math.random;
const STAGES=3,TENDONS=4,RIBS=8;
const COST={h:3,s:3,m:4,w:4,t:12},CAP=[9,12,15,18],NEED=[21,28,35],BODIES=16;
const MIX=[['m','h','h','m'],['m','h','s','w','h'],['m','h','s','w','m'],['m','h','s','w']];

// Eight ribs, four on each side, that lock over the heart. Each one hangs from its own root.
function cageMesh(m){
 const cage=new T.Group(),mat=plain(m,0x8d8068,.46,{bump:.003,scale:1.5,name:'Rib'}),noise=noise3(77),ribs=[];
 for(let i=0;i<RIBS;i++){
   const side=i%2?1:-1,v=((i>>1)-1.5)/1.5,pts=[];
   for(let k=0;k<=7;k++){const a=-.25+k/7*2.05;pts.push([-side*(1-cos(a))*1.18*(1-.16*v*v),-.16*k/7*(1+v)+.05*sin(k+i),sin(a)*1.12*(1-.12*v*v)])}
   const mesh=new T.Mesh(tube(pts,t=>.115*(1-t)**.55*(1+.7*Math.exp(-t*9))*(.86+.28*noise(t*9+i,i,1))*Math.sqrt(min(1,(t+.001)/.09))+.006,26,9),mat);
   mesh.position.set(side*1.02*(1-.13*v*v),v*.86,-.42);mesh.userData={side,v,open:0};mesh.castShadow=true;mesh.receiveShadow=true;cage.add(mesh);ribs.push(mesh)
 }
 cage.visible=false;cage.name='Rift / ribs';return {cage,ribs}
}
// Four tendons hold the mouth of the furnace shut. The stumps stay when they snap.
function tendonMesh(m){
 const out=[],noise=noise3(31),mat=fleshMaterial(m);
 for(let i=0;i<TENDONS;i++){
   const s=i%2?1:-1,far=i>1?1:0,top=[s*(5.2+5.6*far),10.6-1.5*far,-31.0],foot=[-s*(2.1+3.4*far),.05,-28.6+.9*far],at=t=>[top[0]+(foot[0]-top[0])*t,top[1]+(foot[1]-top[1])*t-1.5*sin(t*PI)+.22*sin(t*13+i),top[2]+(foot[2]-top[2])*t+1.1*sin(t*PI)];
   const tone=(t,a)=>{const v=noise(t*15,a*5,i);return [.55+.55*v,.03+.05*v,.03]};
   const cord=(a,b,w)=>{const list=[];for(let k=0;k<3;k++){const off=k*2.1;list.push(tube(Array.from({length:7},(_,j)=>{const t=a+(b-a)*j/6,p=at(t),w=.10+.26*Math.pow(abs(2*t-1),3),q=w*sin(t*7+off);return [p[0]+q,p[1]+w*cos(t*7+off),p[2]+.5*w*sin(t*8+off)]}),w(k),40,8,tone))}return weld(list)};
   const whole=new T.Mesh(cord(0,1,k=>t=>(.10+.05*k)*(1+1.6*(2*t-1)**6)*(.60+.85*noise(t*16,k,i))),mat);
   const torn=new T.Mesh(weld([cord(0,.19,k=>t=>max(.012,(.15+.04*k)*(1-t*t))),cord(1,.87,k=>t=>max(.012,(.17+.04*k)*(1-t*t)))]),mat);
   for(const o of [whole,torn]){o.castShadow=o.receiveShadow=true;o.frustumCulled=false}torn.visible=false;out.push({whole,torn,mid:new V(...at(.5))})
 }
 return out
}

export function makeRun(s,{scene,mat,enemies,level,spawn,remove,drop,fx,snd,weight,lights,kit,clean,rip,pass,cam}){
 const heart=heartMesh(mat),{cage,ribs}=cageMesh(mat),tendons=tendonMesh(mat),organs={};scene.add(heart.mesh,cage);
 for(const t of tendons)level.yard.add(t.whole,t.torn);
 for(const {id} of GAINS){organs[id]=organ(id,mat);scene.add(organs[id].mesh)}
 const r={map:0,closed:0,total:0,phase:'idle',clock:0,wait:0,used:new Set(),seen:new Set(),here:0,spot:null,gate:null,offer:null,choice:null,
   left:0,started:false,next:0,calls:0,age:0,hunt:0,out:0,last:false,beat:0,boss:null,bare:0,path:60,calm:1,snap:0,look:null,next:null,through:0,log:[]};
 const eye=new V(),spot=new V(),away=new V();let plan=null,think=0,load=0,bodies=0,guards=0,held=0;
 const alive=()=>{load=bodies=guards=held=0;for(const e of enemies)if(!e.dead){load+=COST[e.code];bodies++;if(e.guards){guards++;held+=COST[e.code]*min(1,e.hp/e.max)}}};
 const cap=()=>CAP[min(3,r.closed)]+2*(r.map-1)+(r.phase==='guard'||r.phase==='heart'?min(3,Math.floor(r.age/45)):0);

 // A tile where a body fits: flat, clear, away from everyone else.
 function free(x,z,y,wide=1){
   for(let j=-wide;j<=wide;j++)for(let i=-wide;i<=wide;i++){const n=cell(x+i,z+j);if(!plan.open[n]||abs(plan.h[n]-y)>.01)return false}
   return !enemies.some(e=>!e.dead&&hypot(e.home.x-x,e.home.z-z)<3.4)
 }
 function find(rooms,rate,wide=1){
   let best=null,top=-1e9;
   for(let n=0;n<130;n++){
     const room=plan.rooms.get(rooms[R()*rooms.length|0]);if(!room)continue;
     const x=Math.floor(room.x+(R()-.5)*(2*room.hx-3))+.5,z=Math.floor(room.z+(R()-.5)*(2*room.hz-3))+.5;if(!free(x,z,room.y,wide))continue;
     const v=rate(x,room.y,z)+R()*2;if(v>top){top=v;best={x,y:room.y,z}}
   }
   return top>-900?best:null
 }
 const strength=()=>1+.06*r.total;
 // The guard comes out around the rift, where the player can see it happen.
 function guard(code){
   const o=r.spot,at=find([o.k],(x,y,z)=>{const a=hypot(x-o.x,z-o.z),b=hypot(x-s.p.x,z-s.p.z);return -abs(a-6.5)*.8-(b<6.5?60:abs(b-11)*.25)-(a<3?40:0)},code==='t'?2:1);
   if(!at)return null;const e=spawn(code,at,strength());e.guards=true;return e
 }
 // Hunters come out where nobody looks, close enough to matter. In a place without corners they
 // come out far off, and the wound that brings them is seen and heard.
 function lurk(){
   const w=walkRooms(plan,r.here),near=[...w.d.keys()].filter(k=>w.d.get(k)<3),from={x:s.p.x,y:s.p.y,z:s.p.z};
   return find(near,(x,y,z)=>{const far=hypot(x-s.p.x,z-s.p.z);return far<11||sight(from,{x,y,z},null,1.6,1.4)?-1000:-abs(far-20)*.3})||
     find(near,(x,y,z)=>{const far=hypot(x-s.p.x,z-s.p.z);return far<13?-1000:-abs(far-17)*.3})
 }
 function kindFor(limit){
   const seers=enemies.filter(e=>!e.dead&&e.code==='s').length,list=MIX[min(3,r.closed)].filter(c=>COST[c]<=limit&&(c!=='s'||seers<2));
   return list[R()*list.length|0]
 }
 function hunt(){
   const mine=load-(guards?enemies.reduce((n,e)=>n+(!e.dead&&e.guards?COST[e.code]:0),0):0),room=min(cap()-load,max(4,cap()*.45)-mine);
   const code=bodies<BODIES&&kindFor(room);if(!code)return false;
   const at=lurk();if(!at)return false;spawn(code,at,strength());r.log.push([Math.round(s.elapsed),'hunter',code]);return true
 }
 // Whoever is left far behind comes up again nearby, with the life it had.
 function gather(dt){
   const w=walkRooms(plan,r.here);
   for(let i=enemies.length-1;i>=0;i--){
     const e=enemies[i];if(e.dead||e.boss||e.arrival>0)continue;
     const far=(w.d.get(roomAt(e.pos.x,e.pos.z))??9)>2&&!sight({x:s.p.x,y:s.p.y,z:s.p.z},e.pos,null,1.6,1.4);
     e.lost=far?(e.lost||0)+dt:0;if(e.lost<8)continue;
     const at=lurk();if(!at)continue;const {code,guards}=e,hp=e.hp;remove(i);const o=spawn(code,at,1);o.hp=hp;o.max=e.max;o.guards=guards
   }
 }
 function openRift(){
   const k=plan.order[0];wound(k);
   r.phase='guard';r.left=NEED[r.closed];r.started=false;r.next=0;r.calls=0;r.age=0;r.hunt=14;r.out=0;r.bare=0;for(const o of ribs)o.userData.open=0;
   r.log.push([Math.round(s.elapsed),'rift',r.closed+1,walkRooms(plan,r.here).d.get(k)])
 }
 // One held gate serves the rift, the lair of the Warden and the way on.
 function wound(k,kind='titan'){
   r.spot=plan.alcove(k);const {x,y,z,yaw}=r.spot;r.gate=fx.arrive(spot.set(x,y,z),yaw,kind,0,true);r.power=0;
   snd.play('tear',new V(x,y+2,z),{tune:.72,gain:1.2})
 }
 function seal(){if(r.gate){fx.shut(r.gate);snd.play('seal',new V(r.spot.x,r.spot.y+2,r.spot.z),{tune:.8});r.gate=null}}
 const middle=()=>eye.set(r.spot.x+sin(r.spot.yaw)*(.25+.90*r.out),r.spot.y+2.35,r.spot.z+cos(r.spot.yaw)*(.25+.90*r.out));
 const ball=new T.Sphere(),ix=new V();
 function probe(ray,limit){
   if(r.phase!=='heart'||r.out<.5)return null;
   ball.set(middle(),.95);if(!ray.intersectSphere(ball,ix))return null;
   const d=ix.distanceTo(ray.origin);return d<limit?{d}:null
 }
 // Shots only make it bleed. It takes hands.
 function strike(dmg,point,dir){
   if(r.phase!=='heart')return;
   r.flinch=1;fx.bleed(point,dir,dmg*1.6,true);s.hit=.16
 }
 const facing=(x,y,z)=>{x-=s.p.x;y-=s.p.y+1.64;z-=s.p.z;const d=hypot(x,y,z)||1;return [(-x*sin(s.yaw)*cos(s.pitch)+y*sin(s.pitch)-z*cos(s.yaw)*cos(s.pitch))/d,d]};
 const within=()=>{const p=middle(),[dot]=facing(p.x,p.y,p.z);return r.phase==='heart'&&r.out>.8&&hypot(p.x-s.p.x,p.z-s.p.z)<3.5&&abs(r.spot.y-s.p.y)<1.2&&dot>.45};
 // The hand: it tears the heart, and it picks one of the organs.
 function use(){
   if(!s.alive||s.finish)return;
   if(within()){
     const o=r.spot,yaw=Math.atan2(sin(o.yaw),cos(o.yaw)),turn=Math.atan2(sin(yaw-s.yaw),cos(yaw-s.yaw));r.phase='tear';s.prompt=null;
     s.finish={t:0,x0:s.p.x,z0:s.p.z,x1:o.x+sin(o.yaw)*2.45,z1:o.z+cos(o.yaw)*2.45,yaw0:s.yaw,turn,pitch0:s.pitch,seen:middle().clone(),hands:null,stow:0};snd.play('switch');return
   }
   if(r.phase==='pick'&&r.look)take(r.look)
 }
 // The hands work in their own clock. What they do is heard and felt in the room.
 function tearing(dt){
   const f=s.finish;if(f.cross)return;f.t+=dt;s.inv=max(s.inv,.5);
   // When it bursts, the blow drives the player a step back.
   const k=min(1,f.t/.34),e=k*k*(3-2*k),q=max(0,min(1,(f.t-RIP.apart)/.55)),b=.95*q*(2-q);s.p.x=f.x0+(f.x1-f.x0)*e+b*sin(r.spot.yaw);s.p.z=f.z0+(f.z1-f.z0)*e+b*cos(r.spot.yaw);s.v.set(0,min(0,s.v.y),0);
   s.yaw=f.yaw0+f.turn*e;const deep=max(0,min(1,(f.t-RIP.pull)/(RIP.apart-RIP.pull)));s.pitch=f.pitch0+(.17-f.pitch0)*e-.26*q*q*(3-2*q)-.05*deep*(f.t<RIP.drop?1:max(0,1-(f.t-RIP.drop)*3));if(f.strain)weight.hum((.22+.36*f.strain.k)*(f.t<RIP.end-.2?1:0))
 }
 function hands(dt){
   const f=s.finish;if(!f)return;if(f.cross)return crossing(f,dt);
   const o=rip.step(f.t,dt,rip.seen(f.seen)),p=middle();f.hands=o.hands;f.stow=o.stow;f.strain=o.strain;f.zoom=5*o.strain.k;const n=away.set(sin(r.spot.yaw),0,cos(r.spot.yaw));
   for(const e of o.events){
     if(e==='stab'){snd.play('stab');weight.jar(.8);s.shake=.05;s.spray++;s.soak=max(s.soak||0,.55);fx.gush(p,n,.3);const foot=new V(p.x,r.spot.y+.02,p.z).addScaledVector(n,.75);if(!f.pool){f.pool=true;fx.pool(foot,1.55,RIP.end+2,n)}fx.splat(foot,1.1,n);r.flinch=1;smear(2,.5)}
     else if(e.startsWith('rip')){const i=+e[3];snd.play('rip',null,{tune:1.12-.10*i,gain:.75+.18*i});weight.jar(.45+.14*i);s.shake=.03+.014*i;s.soak=max(s.soak||0,.65+.1*i);if(i)smear(1+(i>1),.45+.12*i)}
     else if(e==='apart')die(p.clone(),n.clone());
     else if(e==='end'){s.finish=null;s.inv=max(s.inv,.7);rip.hide()}
   }
 }
 // Through the wound on foot. The palm goes first, then the shoulder. The next place is built in the
 // picture where the flesh covers the visor, and it stays covered until that place has been drawn.
 function cross(){
   const g=r.gate,yaw=Math.atan2(sin(g.mouth.w),cos(g.mouth.w));r.phase='leave';s.inv=9;s.prompt=null;
   s.finish={cross:true,t:0,after:-1,drawn:0,x0:s.p.x,z0:s.p.z,yaw0:s.yaw,turn:Math.atan2(sin(yaw-s.yaw),cos(yaw-s.yaw)),pitch0:s.pitch,gx:g.at.x,gz:g.at.z,wx:sin(yaw),wz:cos(yaw),hands:null,stow:0,strain:null,zoom:0}
 }
 function crossing(f,dt){
   f.t+=dt;s.inv=max(s.inv,.6);s.v.set(0,0,0);const smooth=(a,b,t)=>{const x=max(0,min(1,(t-a)/(b-a)));return x*x*(3-2*x)};
   if(f.after>=0&&++f.drawn>2)f.after+=dt;
   if(f.after<0){
     // Up to the skin, a breath, and in.
     const a=smooth(0,PASS.touch,f.t),b=smooth(PASS.go-.06,PASS.cover+.04,f.t),far=mix_(mix_(0,1,a),1,0),d=mix_(1.02,.10,b*b);
     s.p.x=mix_(f.x0,f.gx+f.wx*1.02,far)+f.wx*(d-1.02);s.p.z=mix_(f.z0,f.gz+f.wz*1.02,far)+f.wz*(d-1.02);
     s.yaw=f.yaw0+f.turn*a;s.pitch=mix_(f.pitch0,.03,a)
   }else{
     const k=1-(1-min(1,f.after/.95))**2.2;s.p.x=plan.start.x+f.bx*1.05*(1-k);s.p.z=plan.start.z+f.bz*1.05*(1-k);s.pitch=0
   }
   const o=pass.step(f.t,dt,f.after,cam.aspect);f.hands=o.hands;f.stow=o.stow;f.strain=o.strain;f.zoom=f.after<0?-9*o.strain.k:-5*o.strain.k;
   if(o.strain.k>.05)weight.hum(.16+.30*o.strain.k);
   for(const e of o.events){
     if(e==='touch'){
       const g=r.gate,h=new V(.16,-.03,-1).applyQuaternion(cam.quaternion).multiplyScalar(1.0).add(cam.position);g.root.worldToLocal(h);g.u.touch.value.set(h.x,h.y,0,1);
       snd.play('stab',null,{tune:.62,gain:.55});weight.jar(.25)
     }else if(e==='edge'){snd.play('rip',null,{tune:.78,gain:.6});weight.jar(.35);const v=r.gate.u.touch.value;v.z=0;v.w=.8}
     else if(e==='cover'){snd.play('gib',null,{tune:.6,gain:.8});s.soak=max(s.soak||0,.6);enter(r.next.n,r.next.fresh);f.after=0;f.drawn=0;f.bx=sin(plan.face);f.bz=cos(plan.face);s.finish=f;s.p.x+=f.bx*1.05;s.p.z+=f.bz*1.05;s.inv=3}
   }
   if(f.after>PASS.end){pass.hide();s.finish=null;s.inv=max(s.inv,1);s.p.x=plan.start.x;s.p.z=plan.start.z}
 }
 const mix_=(a,b,k)=>a+(b-a)*k;
 // What lands on the glass of the helmet: near the rim, so the hands stay in sight.
 function smear(n,k){for(let i=0;i<n;i++){const a=R()*2*PI,d=.62+.42*R();s.visor.push({x:.5+.5*d*cos(a),y:.47+.5*d*sin(a),k:k*(.6+.7*R()),i:R()*997|0,a:R()*6.3,t:s.t})}while(s.visor.length>16)s.visor.shift()}
 function die(p,dir){
   s.kill=true;s.score+=600;s.spray++;s.soak=1;smear(5,.95);weight.jar(1.2);s.shake=.09;
   fx.burst(p.clone().addScaledVector(dir,-.8),'gib',34,dir);fx.gush(p,dir,1.2);fx.splat(new V(p.x,r.spot.y+.02,p.z),2.2,dir);for(let i=0;i<3;i++)fx.plume(p.clone().add(new V(R()-.5,R()-.4,R()-.5)).addScaledVector(dir,.3*i),'gore',.42);snd.play('gib',null,{tune:.72,gain:1.1});snd.play('sunder',null,{tune:.8,gain:.7});snd.play('boom',p);weight.blast(p,1,18);
   seal();r.closed++;r.total++;s.stage=min(4,r.closed);r.phase='prize';r.wait=1.35;r.last=false;r.log.push([Math.round(s.elapsed),'closed',r.closed]);
   for(const [t,a] of [['ammo',-3.2],['shield',3.2],['ammo',3.9]])drop(t,r.spot.x+sin(r.spot.yaw)*2.4+cos(r.spot.yaw)*a,r.spot.z+cos(r.spot.yaw)*2.4-sin(r.spot.yaw)*a,r.spot.y+.3)
 }
 // Step into a place: its doors, its supplies, and the wound that closes behind.
 function enter(n,fresh=false){
   if(fresh)r.map++;clean();plan=level.enter(n);r.closed=n;s.stage=n;r.seen=new Set([plan.home]);r.here=plan.home;r.phase='rest';r.wait=n<STAGES?3.2:1.2;r.gate=r.spot=r.boss=r.offer=r.look=r.next=null;r.last=false;r.snap=r.through=0;r.path=60;s.glance=s.prompt=s.finish=null;level.lead(null,-1);
   for(const t of tendons){t.whole.visible=true;t.torn.visible=false}
   s.p.set(plan.start.x,plan.start.y,plan.start.z);s.v.set(0,0,0);s.boost.set(0,0,0);s.dash=0;s.grounded=true;
   s.yaw=plan.face;s.pitch=0;s.inv=1.3;
   const back=fx.arrive(spot.set(s.p.x+sin(s.yaw)*1.5,s.p.y,s.p.z+cos(s.yaw)*1.5),s.yaw+PI,'titan',0);back.age=2.2;fx.shut(back);snd.play('seal',new V(back.at.x,s.p.y+2,back.at.z),{tune:.8});
   for(const k of plan.live){
     const room=plan.rooms.get(k);for(let i=0;i<(room.head?2:4);i++){const at=find([k],()=>0);if(at)drop('ammo',at.x,at.z,at.y+.3)}
     const b=find([k],()=>0);if(b)drop('shield',b.x,b.z,b.y+.3)
   }
 }
 function start(){Object.assign(r,{map:0,total:0,log:[]});kit.clear();level.deal();enter(0,true)}
 // Three organs slide out of the dead rift. One can be carried, and the others rot.
 function birth(){
   const list=kit.offer(R),o=r.spot;r.phase='pick';r.offer=list.map((c,i)=>{const a=(i-1)*.98;return {...c,x:o.x+sin(o.yaw)*(1.05+.3*abs(i-1))+cos(o.yaw)*a,z:o.z+cos(o.yaw)*(1.05+.3*abs(i-1))-sin(o.yaw)*a,y:o.y,born:r.clock+.12*i,seed:i*2.1}});
   if(!list.length)settle();else snd.play('gib',new V(o.x,o.y+1,o.z),{tune:1.2,gain:.6})
 }
 // With the organ in hand the wound opens once more. This time there is a place on the other side.
 function settle(){r.offer=r.look=null;s.glance=null;r.phase='open';r.wait=1.1;r.next=r.last?{n:0,fresh:true}:{n:r.closed,fresh:false};if(r.last)level.deal()}
 function lead(){
   const back=r.spot.k;wound(back);const o=level.glimpse.open(r.next.n),u=r.gate.u;u.place.value=o.place;u.lo.value.copy(o.lo);u.hi.value.copy(o.hi);u.there.value.set(sin(o.yaw),cos(o.yaw),r.spot.y+1.64-r.gate.mouth.y,0);r.through=.001;r.seen_=false
 }
 function take(c){
   kit.take(c.id);r.log.push([Math.round(s.elapsed),'gain',c.id]);snd.play('gib',null,{tune:1.35,gain:.5});snd.play('pickup');s.pickupFlash=.2;s.gained={id:c.id,level:c.level,title:c.name,text:c.text,t:3.4};
   for(const o of r.offer)if(o!==c){const p=new V(o.x,o.y+1.1,o.z);fx.burst(p,'gib',10,new V(0,1,0));fx.splat(new V(o.x,o.y+.02,o.z),.8,new V(0,-1,0))}
   settle()
 }
 // The way to the rift, for the lamps that fail along it. The robot of the tests reads the same points.
 function guide(){
   const goal=r.phase==='guard'||r.phase==='heart'||r.phase==='open'||r.phase==='lair'?r.spot:null;
   if(!goal){s.mark=null;level.lead(null,-1);return}
   const m=s.mark||(s.mark={x:0,y:0,z:0}),end={x:goal.x+sin(goal.yaw)*2.5,y:goal.y,z:goal.z+cos(goal.yaw)*2.5},path=walk(s.p,end),points=[],doors=[];let room=-1;r.path=path.length||hypot(end.x-s.p.x,end.z-s.p.z);
   path.forEach((i,n)=>{const x=wx(i),z=wz(i),k=roomAt(x,z);if(n%3===0)points.push([x,z]);if(k!==room){if(room>=0){const d=plan.doors.find(d=>d.a===room&&d.b===k||d.a===k&&d.b===room);if(d)doors.push(d)}room=k}});
   level.lead(points,r.phase==='guard'||r.phase==='heart'?goal.k:-1);m.rooms=doors.length;
   for(const d of doors)if(hypot(d.x-s.p.x,d.z-s.p.z)>3.2){m.x=d.x;m.z=d.z;m.y=d.lb+2.2;m.door=true;return}
   m.x=goal.x;m.y=goal.y+2.6;m.z=goal.z;m.door=false
 }
 function decide(dt){
   alive();const here=roomAt(s.p.x,s.p.z);if(plan.live.has(here)){r.here=here;r.seen.add(here)}
   gather(dt);guide();
   if(r.phase==='rest'){if((r.wait-=dt)<=0){if(r.closed<STAGES)openRift();else{r.spot=plan.alcove(plan.lair);r.phase='lair';r.hunt=16;r.age=0;r.wait=.9}}return}
   if(r.phase==='guard'||r.phase==='heart'||r.phase==='boss'){
     r.age+=dt;if((r.hunt-=dt)<=0)r.hunt=hunt()?(r.phase==='boss'?16:18-1.5*r.closed):2.5
   }
   const o=r.spot,near=o&&(r.here===o.k&&(o.k!==plan.lair||hypot(s.p.x-o.x,s.p.z-o.z)<34)||hypot(s.p.x-o.x,s.p.z-o.z)<17&&sight({x:s.p.x,y:s.p.y,z:s.p.z},o,null,1.6,2.2));
   if(r.phase==='guard'){
     // One rib lets go for every eighth of the guard that is gone.
     r.bare=max(r.bare,min(1,1-(r.left+held)/NEED[r.closed]));
     if(!r.started){if(!near)return;r.started=true;r.next=.3;snd.creature('titan','wind',new V(o.x,o.y+2,o.z));weight.thump(new V(o.x,o.y,o.z),.6,22)}
     if(r.left>0){
       if((r.next-=dt)>0)return;
       const code=bodies<BODIES&&kindFor(cap()-load);if(!code||!guard(code))return;
       r.left-=COST[code];if(r.left<3)r.left=0;r.next=++r.calls<2?.9:3.5
     }else if(!guards){r.phase='heart';r.bare=1;snd.play('sunder',new V(o.x,o.y+2,o.z))}
   }else if(r.phase==='lair'){
     // The four tendons over the furnace go one after another. Then there is nothing left to hold him.
     if((r.wait-=dt)>0)return;
     if(r.snap<TENDONS){const t=tendons[r.snap++];t.whole.visible=false;t.torn.visible=true;snd.play('sunder',t.mid,{tune:.62+.05*r.snap,gain:1.2});fx.gush(t.mid,new V(0,-1,.3),1.6);weight.thump(t.mid,.8,60);r.wait=r.snap<TENDONS?1.15-.15*r.snap:.7;if(r.snap===TENDONS)wound(plan.lair);return}
     if(!r.boss)r.boss=guard('t');if(!r.boss)return;r.boss.hp=r.boss.max=r.boss.hp*1.6;r.boss.guards=false;r.phase='boss';r.hunt=16;r.log.push([Math.round(s.elapsed),'warden'])
   }else if(r.phase==='boss'){
     if(r.boss.dead&&r.boss.deathTime>1.7){seal();r.phase='prize';r.wait=.6;r.last=true;snd.play('victory');r.log.push([Math.round(s.elapsed),'warden down'])}
   }else if(r.phase==='open'){
     if(r.gate&&r.gate.age>1.5&&r.seen_&&!s.finish&&hypot(s.p.x-o.x,s.p.z-o.z)<1.9&&abs(s.p.y-o.y)<1.2)cross()
   }
 }
 function tick(dt){
   if(r.phase==='idle')return;
   r.clock+=dt;think+=dt;s.soak=max(0,(s.soak||0)-dt*(s.finish?0:.085));if(think>=.1){decide(think);think=0}
   if(r.phase==='prize'&&(r.wait-=dt)<=0)birth();
   if(s.finish)tearing(dt);
   if(s.gained&&(s.gained.t-=dt)<=0)s.gained=null;
   if(r.phase==='pick'){
     // Whatever is in reach comes before what lies behind it, or a look along the row takes nothing.
     s.glance=null;r.look=null;let best=0;
     for(const c of r.offer){
       const [dot,d]=facing(c.x,c.y+HIGH,c.z),near=d<3.1,rank=dot+(near?1:0);if(r.clock-c.born<.6||d>7||dot<.90||rank<best)continue;
       best=rank;r.look=near?c:null;s.glance={id:c.id,level:c.level,title:c.name,text:c.text,k:min(1,(7-d)/2),key:near}
     }
   }
   if(r.phase==='open'){if(!r.gate){if((r.wait-=dt)<=0)lead()}else{r.through=min(1,r.through+dt*(r.gate.age>.8?1.1:0));r.gate.u.glass.value=r.through}}
 }
 // Runs once per picture: heart, ribs, organs, and the red light that leaks out of the room.
 function show(dt){
   hands(dt);
   const open=r.gate&&r.spot,rift=open&&(r.phase==='guard'||r.phase==='heart'),before=r.beat;if(r.phase==='open'&&r.gate&&!r.seen_&&dt)r.seen_=level.glimpse.side();r.beat+=dt*(r.phase==='heart'?5.6:r.phase==='guard'?3.1+1.7*r.bare:2.4);
   const pulse=max(0,sin(r.beat))**5;r.flinch=max(0,(r.flinch||0)-dt*5);
   lights.rift.cold=r.phase==='open'||r.phase==='leave'?r.through:0;
   if(open)Object.assign(lights.rift,{x:r.spot.x+sin(r.spot.yaw)*1.9,y:r.spot.y+3,z:r.spot.z+cos(r.spot.yaw)*1.9});
   const want=open?(r.phase==='open'?.8:r.phase==='heart'?1:.7)*(120+(r.phase==='open'?0:110*pulse)):0;lights.rift.power+=(want-lights.rift.power)*min(1,dt*5);
   // The beat needs no line of sight. It follows the way one would have to walk, swells with every step
   // towards it and leans to its side. While something is attacking it stands back.
   let fight=0;for(const e of enemies)if(!e.dead&&!e.veiled){const d=hypot(e.pos.x-s.p.x,e.pos.z-s.p.z);if(d<20)fight=1}
   r.calm+=((fight?.30:1)-r.calm)*min(1,dt*(fight?3.5:.5));
   if(rift&&!s.finish&&Math.floor((before-PI/2)/(2*PI))!==Math.floor((r.beat-PI/2)/(2*PI))){
     const x=r.spot.x-s.p.x,z=r.spot.z-s.p.z,d=hypot(x,z)||1,near=max(0,1-r.path/50);
     r.heard=r.calm*(.20+1.05*near**1.8);snd.play('heart',null,{gain:r.heard,pan:.6*(x*cos(s.yaw)-z*sin(s.yaw))/d*min(1,d/5),tune:.88+.14*near})
   }
   {const ok=rift&&within(),p=ok&&middle();s.prompt=ok?{p:p.clone(),k:1}:null}
   cage.visible=!!((rift||r.phase==='tear')&&r.gate&&r.gate.age>.5);heart.mesh.visible=cage.visible&&!s.finish;
   if(cage.visible){
     r.out+=((r.phase==='heart'||r.phase==='tear'?1:.42)-r.out)*min(1,dt*3.2);
     heart.mesh.position.copy(middle());heart.mesh.rotation.set(.12*sin(r.clock*.7),r.spot.yaw,.09*sin(r.clock*.9));
     heart.mesh.scale.setScalar(.80*(1+.09*pulse+.12*r.flinch)*(.72+.28*r.out)*min(1,(r.gate.age-.5)*1.4));heart.beat.value=min(1.6,pulse*(r.phase==='heart'?1:.55)+r.flinch*.8);
     cage.position.copy(heart.mesh.position);cage.rotation.set(0,r.spot.yaw,0);cage.scale.setScalar(min(1,(r.gate.age-.5)*1.4));
     ribs.forEach((o,i)=>{const u=o.userData,was=u.open,t=max(0,min(1,r.bare*RIBS-i));u.open+=(t-u.open)*min(1,dt*7);if(was<.5&&u.open>=.5&&dt)snd.play('gib',o.getWorldPosition(away),{tune:1.5,gain:.5});o.rotation.set(u.v*.5*u.open,u.side*(1.75*u.open+.03*pulse),-u.side*.3*u.open*u.v)})
   }
   const used=new Set();
   for(const c of r.offer||[]){
     const g=organs[c.id],t=min(1,max(0,(r.clock-c.born)*1.8)),o=g.mesh,b=max(0,sin(r.clock*4.1+c.seed))**4;used.add(c.id);
     o.visible=t>0;o.position.set(c.x-sin(r.spot.yaw)*1.2*(1-t),c.y+HIGH+.3*sin(t*PI)+.05*sin(r.clock*1.7+c.seed),c.z-cos(r.spot.yaw)*1.2*(1-t));o.rotation.set(.10*sin(r.clock+c.seed),r.spot.yaw+.52*sin(r.clock*.62+c.seed),.05*sin(r.clock*1.3+c.seed));o.scale.setScalar(.34*(1+.05*b));g.beat.value=.35+.8*b
   }
   for(const g in organs)if(!used.has(g))organs[g].mesh.visible=false
 }
 function stop(){r.phase='idle';r.offer=r.look=null;s.glance=s.prompt=s.finish=s.gained=null;rip.hide();pass.hide();r.gate=null;s.mark=null;heart.mesh.visible=cage.visible=false;for(const g in organs)organs[g].mesh.visible=false;lights.rift.power=0;s.veil=0;level.lead(null,-1)}
 // Every organ, the heart and its cage, once before the first run.
 function warm(on,at){let i=0;for(const g in organs){const o=organs[g].mesh;o.visible=on;o.position.set(at.x-1.4+.25*i++,at.y,at.z);o.scale.setScalar(.2)}heart.mesh.visible=cage.visible=on;heart.mesh.position.copy(at);cage.position.copy(at);cage.scale.setScalar(.5);if(on){rip.warm();pass.warm()}else{rip.hide();pass.hide()}}
 return {r,start,stop,tick,show,warm,probe,strike,take,use,enter,get plan(){return plan},cap,count:()=>{alive();return {load,bodies,guards}},killed(e){r.log.push([Math.round(s.elapsed),'kill',e.code])}}
}
