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
import {heartMesh,boneMaterial,makeRip,RIP} from 'heart';
import {PASS,SILL,AJAR,stride} from 'passage';
import {edgeAt} from 'breach';
import {organ,gland} from 'organs';
import {GAINS,BITS} from 'gains';
// How high the organs hang.
const HIGH=1.46;
const V=T.Vector3,{min,max,abs,sin,cos,hypot,PI}=Math,R=Math.random;
const STAGES=3,RIBS=8;
const COST={h:3,s:5,m:4,w:4,t:12},CAP=[9,11,13,16],NEED=[20,26,32],BODIES=16;
// A pack of one kind strikes in one way. Each kind has its number, and a Seer comes alone, with a pause after it.
const MOST=[{m:2,h:2},{m:2,h:2,w:1,s:1},{m:2,h:2,w:2,s:1},{m:3,h:2,w:2,s:1}],PAUSE=24;
const MIX=[['m','h','h','m'],['m','h','s','w','h'],['m','h','s','w','m'],['m','h','s','w']];

// Eight ribs, four on each side, that lock over the heart. Each one hangs from its own root.
function cageMesh(m){
 const cage=new T.Group(),mat=boneMaterial(m),noise=noise3(77),ribs=[];
 for(let i=0;i<RIBS;i++){
   const side=i%2?1:-1,v=((i>>1)-1.5)/1.5,pts=[];
   for(let k=0;k<=7;k++){const a=-.25+k/7*2.05;pts.push([-side*(1-cos(a))*1.18*(1-.16*v*v),-.16*k/7*(1+v)+.05*sin(k+i),sin(a)*1.12*(1-.12*v*v)])}
   const mesh=new T.Mesh(tube(pts,t=>.115*(1-t)**.55*(1+.7*Math.exp(-t*9))*(.86+.28*noise(t*9+i,i,1))*Math.sqrt(min(1,(t+.001)/.09))+.006,34,13),mat);{const at=mesh.geometry.attributes.uv;for(let j=0;j<at.count;j++)at.setY(j,at.getY(j)+10*i)}
   mesh.position.set(side*1.02*(1-.13*v*v),v*.86,-.42);mesh.userData={side,v,open:0};mesh.castShadow=true;mesh.receiveShadow=true;cage.add(mesh);ribs.push(mesh)
 }
 cage.visible=false;cage.name='Rift / ribs';return {cage,ribs}
}
export function makeRun(s,{scene,mat,enemies,level,spawn,burden,spill,slay,remove,drop,fx,snd,weight,lights,kit,clean,rip,pass,cam}){
 const heart=heartMesh(mat),{cage,ribs}=cageMesh(mat),organs={};scene.add(heart.mesh,cage);
 for(const {id} of GAINS){organs[id]=organ(id,mat);scene.add(organs[id].mesh)}
 const r={map:0,closed:0,total:0,phase:'idle',purse:[],clock:0,wait:0,used:new Set(),seen:new Set(),here:0,spot:null,gate:null,offer:null,choice:null,
   left:0,started:false,next:0,calls:0,age:0,hunt:0,out:0,last:false,beat:0,boss:null,bare:0,seer:-99,sent:'',path:60,calm:1,meet:0,ahead:false,look:null,next:null,through:0,log:[]};
 const eye=new V(),spot=new V(),away=new V();let plan=null,think=0,load=0,bodies=0,guards=0,held=0;
 // The young weigh little: four of the heaviest beside the Warden fill the cap and never pass it.
 const alive=()=>{load=bodies=guards=held=0;for(const e of enemies)if(!e.dead){load+=COST[e.code]*(e.brood?.25:1);bodies++;if(e.code==='s')r.seer=r.clock;if(e.guards){guards++;held+=COST[e.code]*min(1,e.hp/e.max)}}};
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
     const x=Math.floor(room.x+(R()-.5)*(2*room.hx-3))+.5,z=Math.floor(room.z+(R()-.5)*(2*room.hz-3))+.5;const y=plan.made?plan.h[cell(x,z)]:room.y;if(!free(x,z,y,wide))continue;
     const v=rate(x,y,z)+R()*2;if(v>top){top=v;best={x,y,z}}
   }
   return top>-900?best:null
 }
 const strength=()=>1+.06*r.total+.08*(r.map-1);
 // Whoever went on after the Warden meets a little of everything: more life, heavier blows, shorter pauses, and
 // now and then one more of them. No single part of it grows enough to be unfair.
 const deeper=()=>max(0,r.map-1),crowd=(k,c)=>MOST[k][c]&&MOST[k][c]+(r.bold===c?1:0);
 // Counted at once: a hunter and a guard can be due in the same moment.
 // Two in every stage carry something, never more, so nobody has to clear the rooms for it. One is met on
 // the way. The other comes when the heart already lies open, and one may as well leave it alone.
 const due=()=>r.purse.length===2||r.purse.length===1&&(r.phase==='heart'||r.age>55);
 const send=(code,at)=>{load+=COST[code];bodies++;r.sent=code;const e=spawn(code,at,strength());if(due()&&burden(e,r.purse[0]))r.log.push([Math.round(s.elapsed),'carrier',code,r.purse.shift()]);return e};
 // How far in front of the eyes a place is: 1 ahead, 0 beside, -1 behind. In a fight nothing opens at the back.
 const ahead=(x,z)=>{x-=s.p.x;z-=s.p.z;return -(x*sin(s.yaw)+z*cos(s.yaw))/(hypot(x,z)||1)};
 const pressed=(reach=18)=>enemies.reduce((n,e)=>n+(!e.dead&&!e.veiled&&hypot(e.pos.x-s.p.x,e.pos.z-s.p.z)<reach),0);
 // The guard comes out around the rift, where the player can see it happen.
 function guard(code){
   const o=r.spot,at=find([o.k],(x,y,z)=>{const a=hypot(x-o.x,z-o.z),b=hypot(x-s.p.x,z-s.p.z);return -abs(a-6.5)*.8-(b<8?60:abs(b-13)*.25)-(a<3?40:0)-(ahead(x,z)<.2?30:0)},code==='t'?2:1);
   if(!at)return null;const e=send(code,at);e.guards=true;return e
 }
 // Hunters come out where nobody looks, close enough to matter. In a place without corners they
 // come out far off, and the wound that brings them is seen and heard.
 function lurk(){
   const fight=pressed()>0,back=(x,z)=>fight&&ahead(x,z)<.2;
   const w=walkRooms(plan,r.here),near=[...w.d.keys()].filter(k=>w.d.get(k)<3),from={x:s.p.x,y:s.p.y,z:s.p.z};
   return find(near,(x,y,z)=>{const far=hypot(x-s.p.x,z-s.p.z);return far<12||back(x,z)||sight(from,{x,y,z},null,1.6,1.4)?-1000:-abs(far-22)*.3})||
     find(near,(x,y,z)=>{const far=hypot(x-s.p.x,z-s.p.z);return far<15||back(x,z)?-1000:-abs(far-20)*.3})
 }
 // Some of the guard of the rift is met on the way: it comes out in the room between, well ahead.
 function meet(){
   const code=bodies<BODIES&&kindFor(min(cap()-load,r.left-8));if(!code)return false;
   const from={x:s.p.x,y:s.p.y,z:s.p.z},at=find([r.here],(x,y,z)=>{const far=hypot(x-s.p.x,z-s.p.z);return far<11||ahead(x,z)<.3?-1000:-abs(far-17)*.4-(sight(from,{x,y,z},null,1.6,1.4)?0:3)});if(!at)return false;
   send(code,at).guards=true;r.left-=COST[code];r.log.push([Math.round(s.elapsed),'met',code]);return true
 }
 // The Warden calls his young: small ones, out of wounds around him, where the player can see them come.
 const young=()=>enemies.reduce((n,e)=>n+(!e.dead&&!!e.brood),0);
 function brood(e){
   const many=e.enraged?3:2;if(!r.spot)return;
   for(let i=0;i<many&&young()<4;i++){
     const at=find([r.spot.k],(x,y,z)=>{const a=hypot(x-e.pos.x,z-e.pos.z),b=hypot(x-s.p.x,z-s.p.z);return a<4.5||b<8||ahead(x,z)<.05?-1000:-abs(a-7.5)*.5-abs(b-13)*.2});if(!at)break;
     spawn(i%2?'h':'m',at,strength(),.62).brood=true
   }
   r.log.push([Math.round(s.elapsed),'brood',young()])
 }
 function kindFor(limit){
   const n={},k=min(3,r.closed);for(const e of enemies)if(!e.dead)n[e.code]=(n[e.code]||0)+1;
   const list=MIX[k].filter(c=>COST[c]<=limit&&(n[c]||0)<crowd(k,c)&&(c!=='s'||r.clock-r.seer>PAUSE)),other=list.filter(c=>c!==r.sent&&!n[c]),from=other.length?other:list;
   return from[R()*from.length|0]
 }
 function hunt(){
   const mine=load-(guards?enemies.reduce((n,e)=>n+(!e.dead&&e.guards?COST[e.code]:0),0):0),room=min(cap()-load,max(4,cap()*.45)-mine);
   let code=bodies<BODIES&&kindFor(room);if(!code)return false;if(code==='s'&&due())code='m';
   const at=lurk();if(!at)return false;send(code,at);r.log.push([Math.round(s.elapsed),'hunter',code]);return true
 }
 // Whoever is left far behind comes up again nearby, with the life it had.
 function gather(dt){
   const w=walkRooms(plan,r.here);
   for(let i=enemies.length-1;i>=0;i--){
     const e=enemies[i];if(e.dead||e.boss||e.brood||e.arrival>0)continue;
     const far=(w.d.get(roomAt(e.pos.x,e.pos.z))??9)>2&&!sight({x:s.p.x,y:s.p.y,z:s.p.z},e.pos,null,1.6,1.4);
     e.lost=far?(e.lost||0)+dt:0;if(e.lost<8)continue;
     const at=lurk();if(!at){e.lost=6;continue}const {code,guards,bit}=e,hp=e.hp;remove(i);const o=spawn(code,at,1);if(bit)burden(o,bit);o.hp=hp;o.max=e.max;o.guards=guards
   }
 }
 function openRift(){
   const k=plan.order[0];wound(k);
   r.phase='guard';r.bold=R()<min(.75,.4*deeper())?(R()<.5?'m':'h'):'';r.purse=kit.draw(R,2);r.left=NEED[r.closed];r.started=false;r.next=0;r.calls=0;r.age=0;r.hunt=14;r.out=0;r.bare=0;for(const o of ribs)o.userData.open=0;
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
   if(r.phase==='pick'&&r.look)take(r.look);else if(before(2.7)&&facing(r.spot.x,r.spot.y+1.5,r.spot.z)[0]>.6)cross()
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
 // Stands he before the way on, close enough to lay a hand on it?
 const before=far=>{
   const o=r.spot;if(r.phase!=='open'||!r.gate||r.through<1||!r.seen_||s.finish||abs(s.p.y-o.y)>1.2)return false;
   const x=s.p.x-o.x,z=s.p.z-o.z,a=x*sin(o.yaw)+z*cos(o.yaw),b=abs(x*cos(o.yaw)-z*sin(o.yaw));return a<far&&a>-.6&&b<.55+.35*far&&a
 };
 // What the hands need to know of the wound: where its edge is, and which way is in.
 function rim(g){
   const w=g.mouth.w,right=new V(cos(w),0,-sin(w));
   return {at:new V(g.mouth.x,0,g.mouth.z),yaw:w,foot:r.spot.y,way:g.way,right,edge:(side,high,out)=>{const v=(r.spot.y+high-g.mouth.y)/g.tear.y;return out.set(g.mouth.x,r.spot.y+high,g.mouth.z).addScaledVector(right,edgeAt(g,side,v))}}
 }
 // Through the wound on foot, with care. The next place is built in the picture where the opening fills the
 // visor, and its likeness stays before the eyes until that place has been drawn. The distance to the plane
 // of the wound runs on through both places: here it is measured from the wound, there from the arrival.
 function cross(){
   const g=r.gate,rim_=rim(g),yaw=Math.atan2(sin(g.mouth.w),cos(g.mouth.w)),wx=sin(yaw),wz=cos(yaw),x=s.p.x-g.at.x,z=s.p.z-g.at.z;r.phase='leave';s.inv=9;s.prompt=null;g.quiet=true;
   s.finish={cross:true,rim:rim_,t:0,after:-1,from:x*wx+z*wz,side:x*wz-z*wx,yaw0:s.yaw,turn:Math.atan2(sin(yaw-s.yaw),cos(yaw-s.yaw)),pitch0:s.pitch,gx:g.at.x,gz:g.at.z,wx,wz,hands:null,stow:0,strain:null,zoom:0}
 }
 function crossing(f,dt){
   f.t+=dt;s.inv=max(s.inv,.6);s.v.set(0,0,0);if(f.after>=0)f.after+=dt;
   const turn=min(1,f.t/.6),k=turn*turn*(3-2*turn),d=stride(f.t,f.from),side=f.side*(1-min(1,f.t/.65))**2;
   s.p.x=f.gx+f.wx*d+f.wz*side;s.p.z=f.gz+f.wz*d-f.wx*side;if(f.after<0)s.yaw=f.yaw0+f.turn*k;s.pitch=f.pitch0*(1-k);
   const o=pass.step(f.t,dt,f.after,r.view,cam,f.after<0?f.rim:null);f.hands=o.hands;f.stow=o.stow;f.strain=o.strain;f.zoom=2.2*o.strain.k;
   if(f.after<0){r.gate.wide=o.wide;r.gate.give=o.torn;r.agape=o.wide}
   if(o.tense>.05)weight.hum(.10*o.tense);
   for(const e of o.events){
     if(e==='grip'){snd.play('gib',null,{tune:1.1,gain:.16});s.soak=max(s.soak||0,.42)}
     else if(e==='part')snd.play('tear',null,{tune:.66,gain:.30});
     else if(e==='snap'){snd.play('gib',null,{tune:1.55,gain:.16});weight.jar(.05)}
     else if(e==='give'){snd.play('tear',null,{tune:.52,gain:.48});weight.jar(.08)}
     else if(e==='foot'){snd.play('stepDry',null,{tune:.86,gain:.9});weight.jar(.10)}
     else if(e==='cover'){
       r.walking=true;enter(r.next.n,r.next.fresh);r.walking=false;f.after=0;s.finish=f;s.inv=3;snd.play('gib',null,{tune:.62,gain:.28});
       f.wx=sin(plan.face);f.wz=cos(plan.face);f.gx=plan.start.x+f.wx*SILL;f.gz=plan.start.z+f.wz*SILL;s.p.x=f.gx+f.wx*d;s.p.z=f.gz+f.wz*d
     }
   }
   if(f.after>1.2&&!f.sealed){f.sealed=true;snd.play('seal',new V(f.gx,s.p.y+1.5,f.gz),{tune:.9,gain:.7})}
   if(f.after>PASS.end){pass.hide();s.finish=null;s.inv=max(s.inv,1)}
 }
 // The likeness of the next place, for where the eye is now.
 function face(){const f=s.finish;if(f?.cross)f.hands=pass.step(f.t,0,f.after,r.view,cam,f.after<0?f.rim:null).hands}
 // What lands on the glass of the helmet: near the rim, so the hands stay in sight.
 function smear(n,k){for(let i=0;i<n;i++){const a=R()*2*PI,d=.62+.42*R();s.visor.push({x:.5+.5*d*cos(a),y:.47+.5*d*sin(a),k:k*(.6+.7*R()),i:R()*997|0,a:R()*6.3,t:s.t})}while(s.visor.length>16)s.visor.shift()}
 function die(p,dir){
   s.kill=true;s.score+=600;s.spray++;s.soak=1;smear(5,.95);weight.jar(1.2);s.shake=.09;
   fx.burst(p.clone().addScaledVector(dir,-.8),'gib',34,dir);fx.gush(p,dir,1.2);fx.splat(new V(p.x,r.spot.y+.02,p.z),2.2,dir);for(let i=0;i<3;i++)fx.plume(p.clone().add(new V(R()-.5,R()-.4,R()-.5)).addScaledVector(dir,.3*i),'gore',.42);snd.play('gib',null,{tune:.72,gain:1.1});snd.play('sunder',null,{tune:.8,gain:.7});snd.play('boom',p);weight.blast(p,1,18);
   seal();r.closed++;r.total++;s.stage=min(4,r.closed);r.phase='prize';r.wait=1.35;r.last=false;look();r.log.push([Math.round(s.elapsed),'closed',r.closed]);
   for(const [t,a] of [['ammo',-3.2],['shield',3.2]])drop(t,r.spot.x+sin(r.spot.yaw)*2.4+cos(r.spot.yaw)*a,r.spot.z+cos(r.spot.yaw)*2.4-sin(r.spot.yaw)*a,r.spot.y+.3)
 }
 // The shutter in the west wall lifts when the Warden is down. Daylight comes in under it. The wound in the
 // north leads deeper, this leads out, and nothing says which one is right.
 function morning(dt){
   if(!r.last||!plan?.way||!level.exit||r.phase==='gone')return;
   const was=r.dawn;r.dawn+=dt;const k=min(1,max(0,(r.dawn-1.5)/3.6)),d=plan.way,p=away.set(-30,1.6,0);
   if(was<1.5&&r.dawn>=1.5){level.exit.open();snd.play('gateOpen',p.clone(),{tune:.7,gain:1.3});weight.thump(p.clone(),.5,60);r.log.push([Math.round(s.elapsed),'way out'])}
   if(was<3.3&&r.dawn>=3.3)snd.play('gateOpen',p.clone(),{tune:.62,gain:1});
   if(was<5.1&&r.dawn>=5.1){snd.play('gateStop',p.clone(),{tune:.8,gain:1.2});weight.thump(p.clone(),.7,60)}
   if(k>0)level.exit.set(k*k*(3-2*k));
   if(k>.5&&!s.finish&&s.p.x<-30.9&&abs(s.p.z)<d.z1+.2&&s.p.y<2)out()
 }
 function out(){r.log.push([Math.round(s.elapsed),'out',r.map]);seal();stop();r.phase='gone';s.score+=1000*r.map;level.finish()}
 // Step into a place: its doors, its supplies, and the wound that closes behind.
 function enter(n,fresh=false){
   if(fresh)r.map++;clean();plan=level.enter(n);r.closed=n;s.stage=n;r.seen=new Set([plan.home]);r.here=plan.home;r.phase='rest';r.wait=n<STAGES?3.2:1.2;r.gate=r.spot=r.boss=r.offer=r.look=r.next=null;r.last=r.ahead=r.orphans=false;r.dawn=0;r.meet=r.through=0;r.purse=[];r.path=60;r.moved=true;s.glance=s.prompt=s.finish=null;level.lead(null,-1);
   s.p.set(plan.start.x,plan.start.y,plan.start.z);s.v.set(0,0,0);s.boost.set(0,0,0);s.dash=0;s.grounded=true;
   s.yaw=plan.face;s.pitch=0;s.inv=1.3;
   const back=fx.arrive(spot.set(s.p.x+sin(s.yaw)*1.5,s.p.y,s.p.z+cos(s.yaw)*1.5),s.yaw+PI,'way',0);back.age=2.2;back.wide=.74;back.ripped=back.quiet=true;
   // Behind whoever walked through it stays open until he has both feet down.
   if(!r.walking){fx.shut(back);snd.play('seal',new V(back.at.x,s.p.y+2,back.at.z),{tune:.8})}
   for(const k of plan.live){
     const room=plan.rooms.get(k);const at=(k!==plan.home||n===STAGES)&&find([k],()=>0);if(at)drop('ammo',at.x,at.z,at.y+.3);
     const b=k!==plan.home&&find([k],()=>0);if(b)drop('shield',b.x,b.z,b.y+.3)
   }
 }
 function start(){Object.assign(r,{map:0,total:0,log:[]});kit.clear();level.deal();enter(0,true)}
 // Three organs slide out of the dead rift. One can be carried, and the others rot.
 function birth(){
   const list=kit.offer(R),o=r.spot;r.phase='pick';r.offer=list.map((c,i)=>{const a=(i-1)*.98;return {...c,x:o.x+sin(o.yaw)*(1.05+.3*abs(i-1))+cos(o.yaw)*a,z:o.z+cos(o.yaw)*(1.05+.3*abs(i-1))-sin(o.yaw)*a,y:o.y,born:r.clock+.12*i,seed:i*2.1}});
   if(!list.length)settle();else snd.play('gib',new V(o.x,o.y+1,o.z),{tune:1.2,gain:.6})
 }
 // With the organ in hand the wound opens once more. This time there is a place on the other side.
 function settle(){r.offer=r.look=null;s.glance=null;r.phase='open';r.wait=1.1}
 function look(){r.next=r.last?{n:0,fresh:true}:{n:r.closed,fresh:false};if(r.last)level.deal();r.view=level.glimpse.open(r.next.n);r.seen_=false}
 function lead(){
   const back=r.spot.k;wound(back,'way');[r.gate.wide,r.gate.give]=AJAR;r.agape=AJAR[0];const o=r.view,u=r.gate.u;u.place.value=o.place;u.lo.value.copy(o.lo);u.hi.value.copy(o.hi);u.there.value.set(sin(o.yaw),cos(o.yaw),r.spot.y+1.64-r.gate.mouth.y,o.rain);r.through=.001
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
   alive();const here=roomAt(s.p.x,s.p.z);if(plan.live.has(here)){if(!r.seen.has(here)&&r.phase==='guard'&&here!==r.spot.k){r.meet=2;r.next=.7}r.here=here;if(r.phase!=='rest')r.seen.add(here)}
   if(r.meet&&r.phase==='guard'&&!r.started&&(r.next-=dt)<=0){r.next=meet()&&--r.meet?2.6:1.2;if(r.here===plan.home||r.here===r.spot.k)r.meet=0}
   gather(dt);guide();
   if(r.phase==='rest'){if((r.wait-=dt)<=0){if(r.closed<STAGES)openRift();else{r.spot=plan.alcove(plan.lair);r.phase='lair';r.age=0;r.wait=1.6}}return}
   if(r.phase==='guard'||r.phase==='heart'){
     // Two at the throat are enough. The next hunter waits its turn, but not for ever.
     r.age+=dt;if((r.hunt-=dt)<=0&&(pressed(14)<2||r.hunt<-10))r.hunt=hunt()?18-1.5*r.closed:2.5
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
     }else if(!guards){r.phase='heart';r.bare=1;if(r.purse.length)r.hunt=min(r.hunt,1.5);snd.play('sunder',new V(o.x,o.y+2,o.z))}
   }else if(r.phase==='lair'){
     // The wall gives way once, with a crack heard across the yard. He comes out of it a moment later.
     if((r.wait-=dt)>0)return;
     if(!r.gate){wound(plan.lair);const p=new V(o.x,o.y+3,o.z);snd.play('sunder',p,{tune:.72,gain:1.2});weight.thump(p,.9,60);r.wait=1.7;return}
     if(!r.boss)r.boss=guard('t');if(!r.boss)return;r.boss.guards=false;r.phase='boss';r.log.push([Math.round(s.elapsed),'warden'])
   }else if(r.phase==='boss'){
     // His young do not outlive him.
     if(r.boss.dead&&!r.orphans){r.orphans=true;for(const id of kit.draw(R,2))spill(id,r.boss.center,new V(R()-.5,0,R()-.5).multiplyScalar(4));for(const e of [...enemies])if(e.brood&&!e.dead)slay(e)}
     if(r.boss.dead&&r.boss.deathTime>1.7){seal();r.phase='prize';r.wait=.9;r.last=true;look();snd.play('victory');r.log.push([Math.round(s.elapsed),'warden down'])}
   }else if(r.phase==='open'){
     // Whoever walks up to it puts a hand on it. Nobody is pulled in from the side.
     const near=before(1.75);if(near!==false&&(near<.9||-(s.v.x*sin(o.yaw)+s.v.z*cos(o.yaw))>.8))cross()
   }
 }
 function tick(dt){
   if(r.phase==='idle'||r.phase==='gone')return;
   r.clock+=dt;think+=dt;s.soak=max(0,(s.soak||0)-dt*(s.finish?0:.085));if(think>=.1){decide(think);think=0}
   morning(dt);if(r.phase==='prize'&&(r.wait-=dt)<=0)birth();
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
   const open=r.gate&&r.spot,rift=open&&(r.phase==='guard'||r.phase==='heart'),before=r.beat;if(r.view&&!r.seen_&&dt)r.seen_=level.glimpse.side();r.beat+=dt*(r.phase==='heart'?5.6:r.phase==='guard'?3.1+1.7*r.bare:2.4);
   const pulse=max(0,sin(r.beat))**5;r.flinch=max(0,(r.flinch||0)-dt*5);
   // Almost shut it lets out almost nothing, and it breathes.
   const gape=r.phase==='open'||r.phase==='leave'?.30+.9*min(.8,r.agape||0):1;if(r.phase==='open'&&r.gate)r.gate.wide=AJAR[0]*(1+.14*sin(r.clock*1.25));
   lights.rift.cold=r.phase==='open'||r.phase==='leave'?r.through:0;
   if(open)Object.assign(lights.rift,{x:r.spot.x+sin(r.spot.yaw)*1.9,y:r.spot.y+3,z:r.spot.z+cos(r.spot.yaw)*1.9});
   const want=open?gape*(r.phase==='open'?.8:r.phase==='heart'?1:.7)*(120+(r.phase==='open'?0:110*pulse)):0;lights.rift.power+=(want-lights.rift.power)*min(1,dt*5);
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
 function stop(){r.phase='idle';r.offer=r.look=null;s.glance=s.prompt=s.finish=s.gained=null;rip.hide();pass.hide();r.gate=r.view=null;s.mark=null;heart.mesh.visible=cage.visible=false;for(const g in organs)organs[g].mesh.visible=false;lights.rift.power=0;s.veil=0;level.lead(null,-1)}
 // Every organ, the heart and its cage, once before the first run.
 let sacs=null;
 function warm(on,at){let i=0;if(on){sacs=BITS.map((b,i)=>{const o=gland(b.id,mat).mesh;o.position.set(at.x-1+.3*i,at.y+.6,at.z);o.scale.setScalar(.1);scene.add(o);return o})}else{for(const o of sacs||[])o.removeFromParent();sacs=null}for(const g in organs){const o=organs[g].mesh;o.visible=on;o.position.set(at.x-1.4+.25*i++,at.y,at.z);o.scale.setScalar(.2)}heart.mesh.visible=cage.visible=on;heart.mesh.position.copy(at);cage.position.copy(at);cage.scale.setScalar(.5);if(on){rip.warm();pass.warm()}else{rip.hide();pass.hide()}}
 // The cage of ribs moves for as long as it stands, and throws a shadow.
 const stirs=(x,z,w)=>cage.visible&&hypot(cage.position.x-x,cage.position.z-z)<w;
 return {r,brood,young,stirs,get fury(){return 1+min(.45,.10*deeper())},get rest(){return max(.68,1-.09*deeper())},start,stop,tick,show,face,warm,probe,strike,take,use,enter,get plan(){return plan},cap,count:()=>{alive();return {load,bodies,guards}},killed(e){r.log.push([Math.round(s.elapsed),'kill',e.code])}}
}
