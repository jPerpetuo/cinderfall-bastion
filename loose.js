// Things nobody bolted down. Chairs tip over when somebody walks into them, crates slide, drums roll,
// and a shot sends all of them flying. Each is one rigid body made of its outermost points. They are let
// go once behind the loading screen, so everything lies the way it fell. At rest they cost nothing.
// What stands on a table goes where the table goes, until it is jolted off. And what was too heavy to move
// stands fixed until a blast takes it: then its pieces, kept aside until that moment, fly off in its place.
import * as T from 'three';
import {floor,clearance} from 'terrain';
const V=T.Vector3,Q=T.Quaternion,{abs,min,max,hypot,sqrt}=Math,G=15.5,STEP=1/90;

// The outline of a shape: its farthest vertex in twenty-six directions.
function outline(geometry){
 const p=geometry.attributes.position,box=new T.Box3().setFromBufferAttribute(p),mid=box.getCenter(new V()),half=box.getSize(new V()).multiplyScalar(.5),pts=[],seen=new Set(),v=new V();
 for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(let c=-1;c<2;c++){
   if(!a&&!b&&!c)continue;let best=-1,top=-1e9;
   for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).sub(mid);const d=a*v.x/half.x+b*v.y/half.y+c*v.z/half.z;if(d>top+1e-5){top=d;best=i}}
   if(!seen.has(best)){seen.add(best);pts.push(new V().fromBufferAttribute(p,best).sub(mid))}
 }
 return {mid,half,pts}
}
// How heavy, how grippy, how much it bounces, and what it sounds like.
const KIND={mess:[38,.5,.08,'clatter'],bedframe:[24,.5,.08,'clatter'],mattress:[8,.85,.02,'soft'],bodybag:[62,.95,.01,'soft'],desk:[40,.55,.05,'clatter'],shelf:[30,.5,.07,'clatter'],panel:[13,.5,.14,'clatter'],chair:[6,.42,.24,'clatter'],stool:[8,.45,.2,'clatter'],crate:[17,.62,.08,'crate'],crateopen:[14,.62,.08,'crate'],cratelid:[4,.6,.1,'crate'],barrel:[34,.34,.12,'drum'],keg:[30,.34,.12,'drum'],propane:[11,.36,.16,'drum'],
 generator:[170,.8,.03,'crate'],compressor:[120,.8,.03,'crate'],welder:[60,.55,.05,'drum'],cooker:[52,.65,.04,'crate'],storcart:[55,.42,.05,'clatter'],toolcart:[34,.38,.06,'clatter'],aircon:[30,.62,.05,'crate'],toolchest:[26,.5,.08,'clatter'],woodcrate:[22,.62,.08,'crate'],woodlid:[5,.6,.1,'crate'],
 wheelchair:[17,.36,.1,'clatter'],vice:[16,.6,.05,'clatter'],tv:[14,.55,.06,'crate'],radio:[9,.5,.1,'crate'],trashcan:[12,.4,.18,'drum'],trashlid:[2,.4,.22,'clatter'],trashbag:[6,.85,.02,'soft'],jerrycan:[7,.46,.12,'drum'],can:[.6,.42,.22,'clatter'],tyre:[11,.7,.3,'soft'],rim:[9,.45,.2,'clatter'],
 extinguisher:[9,.4,.15,'drum'],suitcase:[9,.55,.1,'crate'],ladder:[12,.5,.12,'clatter'],sledge:[7,.5,.1,'clatter'],wrench:[2.5,.5,.18,'clatter'],machete:[1,.5,.2,'clatter'],medbox:[4,.55,.15,'crate'],medopen:[4,.55,.15,'crate'],medlid:[1.5,.5,.2,'clatter'],mask:[1.2,.6,.1,'soft'],truck:[16,.5,.1,'clatter'],valve:[3,.5,.2,'clatter'],pipeshort:[3,.42,.2,'clatter'],switch:[1,.5,.2,'clatter'],socket:[1,.5,.2,'clatter'],ventgrid:[5,.5,.15,'clatter'],pot:[2.4,.4,.3,'clatter'],tray:[.8,.42,.25,'clatter']};

export function makeLoose(){
 const bodies=[],frail=[],hear=[],NIL=new T.Matrix4().makeScale(0,0,0),shade=new T.Color(),shapes=new Map(),a=new V(),b=new V(),c=new V(),r=new V(),n=new V(),t=new V(),x=new V(),out={x:0,z:0},qi=new Q(),dq=new Q(),mat=new T.Matrix4(),size=new V();
 let sound=()=>{},room=()=>true;
 // Kept in the list until the room is finished, then given a place in an instanced mesh.
 function add(k,name,geometry,at,turn,scale,tone,host=null,spare=false){
   if(!shapes.has(name))shapes.set(name,outline(geometry));
   const s=shapes.get(name),[mass,grip,bounce,voice]=KIND[name]||[5,.5,.15,'clatter'],o={k,name,mass:mass*scale**3,grip,bounce,voice,scale,tone,half:s.half.clone().multiplyScalar(scale),mid:s.mid.clone().multiplyScalar(scale),pts:s.pts.map(p=>p.clone().multiplyScalar(scale)),
     q:new Q().setFromEuler(turn),p:new V(),v:new V(),w:new V(),asleep:false,rest:0,held:0,mesh:null,index:0,home:null,cry:-9,clock:0,host,seat:null,spare,gone:spare,hot:0,struck:null};
   o.reach=o.half.length();o.flat=max(.06,min(o.half.x,o.half.z));
   const h=o.half,m=o.mass/3;o.inv=new V(1/(m*(h.y*h.y+h.z*h.z)),1/(m*(h.x*h.x+h.z*h.z)),1/(m*(h.x*h.x+h.y*h.y)));
   o.p.copy(at).add(a.copy(o.mid).applyQuaternion(o.q));
   // A long body meets a wall with both of its ends, not with its middle.
   const axis=o.half.x>=o.half.z?'x':'z',l=o.half[axis]-o.flat;o.ends=l>o.flat*.5?[-1,0,1].map(s=>new V().setComponent(axis==='x'?0:2,s*l)):[new V()];
   if(host){qi.copy(host.q).invert();o.seat={p:o.p.clone().sub(host.p).applyQuaternion(qi),q:qi.clone().multiply(o.q),up:new V(0,1,0).applyQuaternion(qi)}}
   bodies.push(o);return o
 }
 const spin=(o,v)=>v.applyQuaternion(qi.copy(o.q).invert()).multiply(o.inv).applyQuaternion(o.q);
 // An impulse `j` along `dir` at `r` from the middle.
 function push(o,j,dir,r){o.v.addScaledVector(dir,j/o.mass);o.w.add(spin(o,b.copy(r).cross(dir).multiplyScalar(j)))}
 const ease=(o,dir,r)=>1/(1/o.mass+b.copy(r).cross(dir).dot(spin(o,c.copy(b))));
 function wake(o){if(o.host)part(o);o.asleep=false;o.rest=0}
 // What stands on something, where that is now. `part` lets go of it.
 function ride(o){const {host:u,seat:s}=o;o.p.copy(s.p).applyQuaternion(u.q).add(u.p);o.q.copy(u.q).multiply(s.q)}
 function part(o){const u=o.host;ride(o);o.host=null;r.subVectors(o.p,u.p);o.v.copy(u.w).cross(r).add(u.v).multiplyScalar(.85);o.w.copy(u.w);o.asleep=false;o.rest=0;o.hot=u.hot}
 function step(o,dt,quiet){
   o.clock+=dt;o.v.y-=G*dt;o.p.addScaledVector(o.v,dt);
   dq.set(o.w.x*dt*.5,o.w.y*dt*.5,o.w.z*dt*.5,0).multiply(o.q);o.q.set(o.q.x+dq.x,o.q.y+dq.y,o.q.z+dq.z,o.q.w+dq.w).normalize();
   let low=1e9;for(const p of o.pts){x.copy(p).applyQuaternion(o.q);if(x.y<low)low=x.y}
   // Walls and machines: the body counts as a drum as wide as its slim side.
   for(const e of o.ends){
     r.copy(e).applyQuaternion(o.q);clearance(o.p.x+r.x,o.p.y+low+.02,o.p.z+r.z,o.flat,max(.12,-2*low),.24,null,out);if(abs(out.x)+abs(out.z)<=1e-4)continue;
     const l=hypot(out.x,out.z);n.set(out.x/l,0,out.z/l);o.p.x+=out.x;o.p.z+=out.z;
     if(o.ends.length<2){const s=o.v.dot(n);if(s<0){o.v.addScaledVector(n,-s*(1+o.bounce));if(!quiet&&s<-1.6)talk(o,-s)}continue}
     r.y=0;t.copy(o.w).cross(r).add(o.v);const s=t.dot(n);if(s<0){push(o,-s*(1+o.bounce)*ease(o,n,r),n,r);if(!quiet&&s<-1.6)talk(o,-s)}
   }
   let hard=0,deep=0;
   for(let turn=0;turn<3;turn++)for(const p of o.pts){
     r.copy(p).applyQuaternion(o.q);x.copy(o.p).add(r);const h=floor(x.x,x.z,o.p.y),d=h-x.y;if(d<=0||d>.36)continue;
     if(!turn)deep=max(deep,d);
     n.set(0,1,0);t.copy(o.w).cross(r).add(o.v);const s=t.y,bias=min(1.4,max(0,d-.004)*.16/dt),want=(s<-.7&&!turn?-s*o.bounce:0)+bias-s;if(want<=0)continue;
     const j=want*ease(o,n,r);push(o,j,n,r);if(!turn)hard=max(hard,-s);
     // Friction takes from the sliding, never more than the weight allows.
     t.copy(o.w).cross(r).add(o.v);t.y=0;const l=t.length();if(l<1e-4)continue;t.multiplyScalar(-1/l);const f=min(l*ease(o,t,r),o.grip*j);push(o,f,a.copy(t),r)
   }
   if(!quiet&&hard>1.5)talk(o,hard);
   o.v.multiplyScalar(1-.18*dt);o.w.multiplyScalar(1-(o.name==='barrel'||o.name==='keg'?.5:1.6)*dt);const spinning=o.w.length();if(spinning>16)o.w.multiplyScalar(16/spinning);
   const busy=o.v.lengthSq()+o.w.lengthSq()*o.reach*o.reach*.5;
   o.rest=deep>0&&busy<.05?o.rest+dt:max(0,o.rest-dt*2);if(o.rest>.28){o.asleep=true;o.v.set(0,0,0);o.w.set(0,0,0)}
   if(o.p.y<-3){o.p.y=floor(o.p.x,o.p.z,3)+o.half.y;o.v.set(0,0,0)}
 }
 function talk(o,hard){if(o.clock-o.cry<.16)return;o.cry=o.clock;sound(o.voice,o.p,min(1,.12+hard*.11),o.mass)}
 function draw(o){
   mat.compose(a.copy(o.mid).negate().applyQuaternion(o.q).add(o.p),o.q,size.setScalar(o.scale));o.mesh.setMatrixAt(o.index,mat);o.mesh.instanceMatrix.needsUpdate=true
 }
 // Somebody at `p`, `wide` round and `tall` high, moving with `v`, runs into whatever is in the way.
 function shove(p,v,wide,tall,strength,dt){
   let drag=0;
   for(const o of bodies){
     if(o.gone||o.host)continue;const dx=o.p.x-p.x,dz=o.p.z-p.z,far=o.reach+wide;if(dx*dx+dz*dz>far*far||!room(o.k)||o.p.y-o.reach>p.y+tall||o.p.y+o.reach<p.y)continue;
     // The nearest point of its box to the axis of the walker.
     qi.copy(o.q).invert();a.set(-dx,min(max(o.p.y,p.y+.15),p.y+tall-.1)-o.p.y,-dz).applyQuaternion(qi);const h=o.half;
     x.set(min(h.x,max(-h.x,a.x)),min(h.y,max(-h.y,a.y)),min(h.z,max(-h.z,a.z))).applyQuaternion(o.q);
     const ex=dx+x.x,ez=dz+x.z,gap=hypot(ex,ez);if(gap>=wide)continue;
     if(o.p.y+x.y>p.y+tall||o.p.y+x.y<p.y-.05)continue;
     const l=hypot(dx,dz)||1;if(gap>.05)n.set(ex/gap,0,ez/gap);else n.set(dx/l,0,dz/l);
     const deep=wide-gap,go=v.x*n.x+v.z*n.z;wake(o);
     // It is hit around the knee: a low box slides and a tall chair goes over.
     r.set(x.x,max(-o.half.length(),min(o.p.y+max(o.half.y,.2),p.y+.62)-o.p.y),x.z);t.copy(o.w).cross(r).add(o.v);
     const need=max(0,go)*1.04+min(2.2,deep*9)-t.dot(n);if(need>0)push(o,min(need*ease(o,n,r),strength*dt+strength*.05*max(0,go)),a.copy(n),r);
     o.p.addScaledVector(n,min(deep,.03));o.held=need>1&&o.v.dot(n)<.25?o.held+dt:0;
     if(go>0)drag=max(drag,min(.55,o.mass/90)*(o.held>.1?1:.5));if(go>0)last.copy(n)
   }
   return drag
 }
 const last=new V();
 function tick(dt){
   for(const o of bodies){
     if(o.gone||!room(o.k))continue;
     if(o.host){const u=o.host;if(u.asleep)continue;if(a.copy(o.seat.up).applyQuaternion(u.q).y<.94||u.v.lengthSq()>4)part(o);else ride(o);draw(o);continue}
     if(o.asleep)continue;o.hot=max(0,o.hot-dt);const m=max(1,Math.ceil(dt/STEP));for(let i=0;i<m&&!o.asleep;i++)step(o,dt/m,false);
     // Two that meet push each other away and both wake up.
     for(const u of bodies){if(u===o||u.k!==o.k||u.gone||u.host)continue;const dx=u.p.x-o.p.x,dy=u.p.y-o.p.y,dz=u.p.z-o.p.z,d=sqrt(dx*dx+dy*dy+dz*dz),wide=(o.flat+u.flat)*.95;if(d>wide||d<1e-3)continue;n.set(dx/d,dy/d*.3,dz/d);const s=o.v.dot(n)-u.v.dot(n),k=u.mass/(o.mass+u.mass);if(s>.12){wake(u);u.v.addScaledVector(n,s*(1-k)*1.2);o.v.addScaledVector(n,-s*k*1.2)}o.p.addScaledVector(n,-(wide-d)*.25*k)}
     draw(o)
   }
 }
 const ray=new T.Ray(),box=new T.Box3(),hit=new V();
 function probe(from,limit){
   let best=null,top=limit;
   for(const o of bodies){
     if(o.gone||!room(o.k))continue;a.copy(o.p).sub(from.origin);const along=a.dot(from.direction);if(along<-o.reach||along-o.reach>top||a.lengthSq()-along*along>o.reach*o.reach)continue;
     qi.copy(o.q).invert();ray.origin.copy(from.origin).sub(o.p).applyQuaternion(qi);ray.direction.copy(from.direction).applyQuaternion(qi);box.min.copy(o.half).negate();box.max.copy(o.half);
     if(ray.intersectBox(box,hit)){const d=hit.distanceTo(ray.origin);if(d<top&&d>.02){top=d;best={o,d}}}
   }
   return best
 }
 function strike(o,point,dir,j){wake(o);r.copy(point).sub(o.p);a.copy(dir);a.y+=.22;push(o,min(j,o.mass*4.2),n.copy(a).normalize(),r);talk(o,2+j*.3)}
 function blast(p,force,wide){
   for(const f of frail){if(f.gone||!room(f.s.k))continue;const {s}=f,d=hypot(max(s.x0-p.x,0,p.x-s.x1),max(s.base-p.y,0,p.y-s.hi),max(s.z0-p.z,0,p.z-s.z1)),n=force*(1-d/(wide*.62));if(n>0&&(f.hp-=n)<=0)crumble(f,p)}
   for(const o of bodies){
     if(o.gone||!room(o.k))continue;const d=o.p.distanceTo(p);if(d>wide)continue;wake(o);n.copy(o.p).sub(p);n.y+=.6;n.normalize();r.set((Math.random()-.5)*.3,-.1,(Math.random()-.5)*.3);
     const j=force*(1-d/wide)*sqrt(o.mass/8);push(o,j,a.copy(n),r);if(o.mass>9&&j/o.mass>2.5){o.hot=1.3;o.struck=null}
   }
 }
 // Something that stands fixed: where it stands, what it takes to break it, and the pieces it breaks into.
 function brace(s,hp,parts){const f={s,hp,full:hp,parts,gone:false,name:s.type};frail.push(f);return f}
 function crumble(f,p){
   const {s}=f;f.gone=true;for(const fn of hear)fn(f,p);for(const o of f.parts)launch(o);
   for(const o of bodies)if(!o.gone&&!o.host&&o.k===s.k&&o.p.x>s.x0-.3&&o.p.x<s.x1+.3&&o.p.z>s.z0-.3&&o.p.z<s.z1+.3)wake(o)
 }
 // The pieces nobody sees yet come last in their mesh, and only the ones before them are drawn.
 const tint=o=>{o.mesh.setColorAt(o.index,shade.setRGB(...o.tone));o.mesh.instanceColor.needsUpdate=true};
 function house(mesh,list){list.sort((a,b)=>a.spare-b.spare);list.forEach((o,i)=>{o.mesh=mesh;o.index=i;tint(o)});mesh.userData.crew=list;mesh.userData.crowd=mesh.count=list.filter(o=>!o.spare).length}
 function launch(o){const {mesh}=o,{crew}=mesh.userData,n=mesh.count++,u=crew[n];crew[n]=o;crew[o.index]=u;u.index=o.index;o.index=n;tint(o);tint(u);o.gone=false;o.p.copy(o.home[0]);o.q.copy(o.home[1]);o.v.set(0,0,0);o.w.set(0,0,0);wake(o);draw(o)}
 // What a blast threw and still flies fast, for whoever stands in its way.
 function flying(fn){for(const o of bodies)if(o.hot>0&&!o.gone&&!o.asleep&&!o.host&&room(o.k)){const v=o.v.length();if(v>4.5)fn(o,v)}}
 // Let everything fall before anybody looks, and remember where it came to lie.
 function settle(){
   for(const o of bodies){if(o.spare){o.home=[o.p.clone(),o.q.clone(),null];continue}if(o.host){ride(o);o.asleep=true;o.home=[o.p.clone(),o.q.clone(),o.host];continue}for(let i=0;i<420&&!o.asleep;i++)step(o,STEP,true);o.asleep=true;o.v.set(0,0,0);o.w.set(0,0,0);
     // Nothing starts buried: whatever ended below the floor is set down on it.
     let low=1e9;for(const p of o.pts){x.copy(p).applyQuaternion(o.q);low=min(low,x.y)}const under=floor(o.p.x,o.p.z,o.p.y+.6)-(o.p.y+low);if(under>.05&&under<1)o.p.y+=under;
     o.home=[o.p.clone(),o.q.clone(),null]}
 }
 function reset(){
   for(const f of frail)if(f.gone||f.hp<f.full){f.hp=f.full;if(f.gone){f.gone=false;for(const fn of hear)fn(f,null)}}
   for(const o of bodies){o.p.copy(o.home[0]);o.q.copy(o.home[1]);o.host=o.home[2];o.v.set(0,0,0);o.w.set(0,0,0);o.asleep=true;o.rest=o.held=o.hot=0;o.gone=o.spare;o.mesh.count=o.mesh.userData.crowd;draw(o)}
 }
 return {bodies,frail,add,brace,house,settle,reset,tick,shove,probe,strike,blast,flying,draw,last,onfall(f){hear.push(f)},listen(f){sound=f},gate(f){room=f}}
}
