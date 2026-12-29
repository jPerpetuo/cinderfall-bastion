// The Widow is carried by her claws. Each one stays where it stands in the world until the body has
// moved too far from it, then steps ahead while the four opposite legs hold the weight. Height, slope
// and sway of the body are read from the claws on the floor, so no foot slides and every leg works.
import * as T from 'three';
const V=T.Vector3,Q=T.Quaternion,{sin,cos,max,min,abs,hypot,exp,sqrt,floor,PI}=Math;
const sat=x=>min(1,max(0,x)),ease=x=>(x=sat(x),x*x*(3-2*x));
const interval=(x,a,b,c,d)=>ease((x-a)/(b-a))*ease((d-x)/(d-c));
const hash=n=>{const x=sin(n*127.1+11.7)*43758.5453;return x-floor(x)};
// Leg poses from the forelegs to the hind legs: [side, height, forward] in metres from the root.
const TRAIL=[[.70,.52,.42],[.98,.28,-.42],[.94,.06,-1.26],[.60,-.06,-2.02]];
const GRASP=[[.92,1.72,1.86],[1.92,1.40,1.06],[1.96,.92,-.62],[1.22,.60,-1.74]];
const REAR=[[.66,1.66,1.42],[1.50,.62,.98]],TOWER=[[.74,2.34,1.08],[1.58,1.80,.86]],SHIELD=[[.34,1.98,1.46],[1.22,1.72,1.18]];
// Closed over the belly, measured from the sternum.
const CURL=[[.13,-.74,.42],[.22,-.80,.10],[.21,-.78,-.26],[.12,-.72,-.62]];

const floorY=(state,pos)=>(state.groundY??pos.y)-pos.y;

export function makeCrawl(legs,joints,base){
 const chest=joints[base.chest],rump=joints[base.rump],neck=joints[base.neck],skull=joints[base.skull],jaw=joints[base.jaw],core=joints[base.core];
 const rest=base.joints[base.chest].bind;
 const claws=legs.map((p,n)=>({p,n,i:p.i,side:p.s,group:p.group,world:new V(),from:new V(),local:new V(...p.A),u:1,wait:0,span:.1,held:false,up:0}));
 const goal=new V(),knee=new V(),pelvis=new V(),pelvisQ=new Q(),origin=new V(),out=new V();
 const err=[0,0],busy=[0,0],late=[0,0];
 let coil=0,rear=0,tower=0,snap=0,guard=0,stun=0,open=0,air=false,landed=0,wide=1,trail=0,sway=0;
 let ride=0,rideV=0,pitch=0,pitchV=0,roll=0,rollV=0,lag=0,last=0,fall=null,swell=0;
 const pull=(x,v,to,w,z,dt)=>v+(w*w*(to-x)-2*z*w*v)*dt;
 function crawl(dt,m,state){
  const {pos,yaw,s,c,t,velocity,spin,reset,aim,spring,seed}=m,{attack:a=0,action='',vy=0}=state;
  const to=(v,x,k)=>v+(x-v)*(1-exp(-k*(reset?max(dt,.15):dt)));
  const leap=action==='leap',spit=action==='volley',lob=action==='hex',dead=state.dead||0;
  const flying=!dead&&(leap&&a>=.19&&a<.55||!!vy);
  const ground=(x,z)=>{const h=state.floor?state.floor(x,z,pos.y):pos.y;return abs(h-pos.y)<.8?h:pos.y};
  const pace=min(8,hypot(velocity.x,velocity.z)),effort=max(pace,abs(spin)*1.25);

  coil=to(coil,leap?interval(a,0,.12,.178,.205):state.brace?.8:0,leap?38:30);
  rear=to(rear,spit?max(interval(a,.05,.40,.525,.565),.62*interval(a,.60,.68,.705,.74)):0,30);
  tower=to(tower,lob?interval(a,.04,.36,.525,.60):0,22);
  snap=to(snap,spit?max(interval(a,.53,.565,.585,.66),.72*interval(a,.708,.74,.76,.86)):lob?.75*interval(a,.53,.57,.60,.72):0,54);
  guard=to(guard,m.guard?1:0,15);stun=to(stun,m.stun?1:0,18);
  // The sac under the brow fills with venom and empties into the shot.
  swell=to(swell,spit?max(interval(a,.10,.46,.54,.57),.7*interval(a,.60,.69,.718,.745)):lob?1.25*interval(a,.08,.48,.54,.58):0,34);
  open=to(open,max(spit?max(interval(a,.36,.50,.60,.70),interval(a,.69,.72,.76,.86)):lob?interval(a,.40,.52,.62,.76):0,flying?.75:0,.5*stun,.45*guard),36);

  // A stand is wide after a landing and before a jump, and comes back one step at a time.
  if(!flying&&air&&!dead){
    landed=1;rideV-=5.4;pitchV+=2.2;
    for(const f of claws){
      f.from.set(pos.x+f.local.x*c+f.local.z*s,pos.y+f.local.y-f.p.A[1],pos.z+f.local.z*c-f.local.x*s);
      f.u=0;f.wait=.008*f.i;f.span=.05
    }
  }
  if(flying&&!air)for(const f of claws){f.held=f.up<.2;f.u=1;f.wait=0}
  air=flying;landed*=exp(-2.6*dt);
  wide=to(wide,1.12+.20*landed+.07*coil+.10*tower+.05*rear+.26*stun-.05*sat(pace/5),14);

  // Where a claw wants to stand, `ahead` seconds from now.
  function stand(f,ahead,v){
    const A=f.p.A;let x=A[0]*wide,z=A[2]*wide-.05*coil;
    if(effort<.35&&!coil){
      // At rest she keeps feeling the floor, one leg at a time.
      const k=floor(t*.62+f.n*.381+seed);
      x+=f.side*.16*(hash(k*7.3+f.n)-.5);z+=.24*(hash(k*3.1+f.n*5)-.5)
    }
    const X=x*c+z*s,Z=z*c-x*s;
    v.set(pos.x+X+(velocity.x+Z*spin)*ahead,0,pos.z+Z+(velocity.z-X*spin)*ahead);
    v.y=ground(v.x,v.z);return v
  }
  if(reset)for(const f of claws){stand(f,0,f.world);f.u=1;f.wait=0;f.up=0}
  const calm=effort<.35,span=calm?.17:max(.084,.19-.019*effort),lead=min(.5*(span+.03),.40/max(.5,effort));
  if(!flying&&!dead){
    err[0]=err[1]=busy[0]=busy[1]=0;late[0]=late[1]=1;let worst=null,far=0;
    for(const f of claws){
      const g=f.group;
      if(f.u<1||f.wait>0){busy[g]++;late[g]=min(late[g],f.wait>0?0:f.u);continue}
      if(f.up>.02)continue;
      stand(f,0,goal);const d=hypot(goal.x-f.world.x,goal.z-f.world.z)+2*abs(goal.y-f.world.y);
      err[g]=max(err[g],d);if(d>far){far=d;worst=f}
    }
    const limit=calm?.10:max(.12,min(.44,.5*effort*(span+.03)));
    const lift=f=>{f.from.copy(f.world);f.u=0;f.wait=calm?0:(3-f.i)*.13*span;f.span=span};
    if(calm){if(worst&&far>limit&&busy[0]+busy[1]<(far>.3?3:1))lift(worst)}
    else{
      const g=err[1]>err[0]?1:0,other=1-g;
      // Four legs always carry her. In a sprint the next four leave just before the others land.
      if(!busy[g]&&err[g]>limit&&(!busy[other]||late[other]>.8||err[g]>1.1))
        for(const f of claws)if(f.group===g&&f.up<.02)lift(f)
    }
  }
  let planted=-1,sum=0,fore=0,aft=0,right=0,left=0,n=0,nf=0,na=0,nr=0,nl=0;
  for(const f of claws){
    if(flying||dead)break;
    if(f.wait>0)f.wait-=dt;
    else if(f.u<1){
      f.u=min(1,f.u+dt/f.span);
      stand(f,(1-f.u)*f.span+(calm?0:lead),goal);
      const k=ease(f.u);f.world.lerpVectors(f.from,goal,k);
      f.world.y+=sin(PI*f.u**.82)*(.17+.026*min(6,effort)+.5*max(0,goal.y-f.from.y));
      if(f.u>=1){f.world.copy(goal);planted=f.n}
    }
    if(f.u>=1&&f.up<.02){
      const h=f.world.y-pos.y;sum+=h;n++;
      if(f.i<2){fore+=h;nf++}else{aft+=h;na++}
      if(f.side>0){right+=h;nr++}else{left+=h;nl++}
    }
  }
  const level=n?sum/n:0,slope=nf&&na?(fore/nf-aft/na)/1.7:0,bank=nr&&nl?(right/nr-left/nl)/2.5:0;
  sway=to(sway,flying?0:busy[0]>busy[1]?1:busy[1]>busy[0]?-1:0,15);
  lag=to(lag,T.MathUtils.clamp(spin*.16,-.5,.5),5);
  const breath=sin(2.7*t+.3*sin(1.1*t)),q=leap?sat((a-.19)/.36):sat(.5-vy/34),shiver=coil*sin(t*71)*.012;
  trail=to(trail,flying?1:0,26);
  const spawn=1-ease((state.age??1)/.44),dive=ease((q-.62)/.34);
  const poseY=-.15-.03*sat(pace/3)+.016*breath-.40*coil-.13*guard-.26*spawn-.40*stun+.05*rear+.12*tower+.10*trail+shiver;
  const poseX=-.40*rear-.72*tower+.34*snap-.13*coil+.20*stun-.24*guard+trail*(-.70*(1-ease(q*2.1))-.66*ease((q-.42)/.3)*(1-.8*ease((q-.86)/.14)));
  rideV=pull(ride,rideV,(flying?0:level)+poseY,flying?24:19,.52,dt);ride+=rideV*dt;
  pitchV=pull(pitch,pitchV,(flying?0:-Math.atan(slope)*.85)+poseX,21,.68,dt);pitch+=pitchV*dt;
  rollV=pull(roll,rollV,(flying?0:Math.atan(bank)*.85)-.05*m.lean-.035*m.lateral*sat(pace/3)+.17*stun*sin(t*8.6),17,.7,dt);roll+=rollV*dt;
  if(reset){ride=level+poseY;pitch=poseX;roll=rideV=pitchV=rollV=0}
  chest.position.set(rest.x+.030*sway-.05*lag,rest.y+ride,rest.z-.24*coil-.17*rear-.12*tower+.30*snap-.112*spring.z-.10*guard-.05*stun);
  chest.rotation.set(pitch-.105*spring.x,.034*sway+.30*lag+.37*spring.y,roll+.022*sway+.078*spring.y);
  // The abdomen is heavy. It trails turns, drops under her in flight and pumps while she spits.
  rump.rotation.set(.20*rear+.30*tower-.16*snap-.10*coil-.46*trail*dive+.20*trail*(1-dive)+.020*breath+.05*landed*sin(t*23),-.42*lag-.05*sway,-.04*sway-.10*m.lean);
  const level_=pitch-.10*stun;
  neck.rotation.set(-.42*level_+.16*stun-.10*tower-.20*snap+.05*guard,.22*aim.y-.16*lag,0);
  skull.rotation.set(-.36*level_+.71*aim.x-.327*spring.x-.24*tower+.30*snap+.12*guard+.045*breath,
    .66*aim.y-.30*chest.rotation.y-.44*spring.y+.05*sin(t*1.7+seed)*(1-sat(pace)),-.5*roll+.157*spring.z+.03*sin(t*3.1));
  jaw.rotation.set(.05+.045*breath+.86*open+.20*snap+.151*m.hurt+.17*spawn,.03*sin(t*9)*open,.02*breath);
  for(let j=0;j<2;j++){
    const sign=j?1:-1;
    joints[base.fangs[j]].rotation.set(.06*breath-.30*snap-.2*open,sign*(.12+.42*open+.06*sin(t*13+j*2)*guard),sign*(.05*breath+.24*open))
  }
  core.scale.setScalar(1+.05*sin(t*5)+.42*swell-.14*guard);

  if(dead){
    // The hit throws her over. She lands on her back, thrashes, and the legs close over the belly.
    const age=m.deathAge,deck=floorY(state,pos),sink=ease((dead-.877)/.123)*1.48;
    if(!fall){
      const f=state.impulse||velocity;
      fall={y:chest.position.y,x:chest.rotation.x,
        dx:T.MathUtils.clamp((f.x*c-f.z*s)*.55+velocity.x*.034,-.8,.8),dz:T.MathUtils.clamp((f.z*c+f.x*s)*.55+velocity.z*.036,-.9,.9),
        sign:Math.sign(-(f.x*c-f.z*s)||sin(seed*18.3)||1)}
    }
    const drop=sat(age/.40),slide=1-exp(-5*age),bounce=max(0,sin(15*(age-.40)))*exp(-7*max(0,age-.40))*(age>.40?1:0);
    chest.position.set(fall.dx*slide,fall.y+.30*sin(PI*min(1,drop*1.2))*(1-drop)+(.72+deck-fall.y)*drop**2+.10*bounce-sink,rest.z+fall.dz*slide);
    chest.rotation.set(fall.x*(1-drop)-.30*sin(PI*drop)+.10*bounce,.35*fall.sign*slide,fall.sign*(2.52*ease(age/.60)+.14*bounce));
    rump.rotation.set(-.34*ease((age-.5)/.9)+.10*bounce,0,.10*fall.sign*drop);
    neck.rotation.set(.30*ease(age/.7),.2*fall.sign*drop,0);skull.rotation.set(.35*ease((age-.3)/.8),-.2*fall.sign*drop,.2*bounce);
    jaw.rotation.x=.30+.5*ease(age/.3)-.42*ease((age-1.1)/.8);core.scale.setScalar(1-.45*ease(age/.8))
  }
  pelvis.copy(rump.position).applyQuaternion(chest.quaternion).add(chest.position);
  pelvisQ.copy(chest.quaternion).multiply(rump.quaternion);

  for(const f of claws){
    const {p,i,side}=f,A=p.A,ahead=i<2,centre=ahead?chest.position:pelvis,basis=ahead?chest.quaternion:pelvisQ;
    let follow=0,curl=0,bend=0;
    if(dead){
      const age=m.deathAge,shut=ease((age-.28-.07*((f.n*5)%8))/.75),fit=.30*exp(-2.4*age)+.10*exp(-9*abs(age-1.35-.11*((f.n*3)%8)));
      goal.set(A[0]*.96+(side*CURL[i][0]-A[0]*.96)*shut,A[1]-rest.y+.2+(CURL[i][1]-A[1]+rest.y-.2)*shut,A[2]-rest.z+(CURL[i][2]-A[2]+rest.z)*shut);
      goal.x+=fit*sin(age*27+f.n*2.1);goal.y+=fit*sin(age*31+f.n*1.3);goal.z+=fit*sin(age*23+f.n*2.9);
      goal.applyQuaternion(chest.quaternion).add(chest.position);goal.y=max(goal.y,floorY(state,pos)+.04-(dead>.877?2:0));
      f.local.lerp(goal,1-exp(-dt*24));follow=sat(age*5);curl=.7*shut
    }else if(flying){
      if(f.held){
        // The legs push for as long as they can still touch the ground they left.
        const x=f.world.x-pos.x,z=f.world.z-pos.z;goal.set(x*c-z*s,f.world.y-pos.y+A[1],x*s+z*c);
        origin.copy(joints[p.upper].position).applyQuaternion(basis).add(centre);
        if(origin.distanceTo(goal)<2.12+.06*i&&q<.34)f.local.copy(goal);else f.held=false
      }
      if(!f.held){
        const k=ease((q-.30-.03*i)/.30),h=leap?sat((q-.82)/.18):vy<0?1-sat((pos.y-(state.floor?state.floor(pos.x,pos.z,pos.y):0))/1.5):0,b=ease(h);
        for(let d=0;d<3;d++){
          const u=d?1:side,v=(TRAIL[i][d]+(GRASP[i][d]-TRAIL[i][d])*k)*u,z=d===1?A[1]:A[d]*1.2;
          goal.setComponent(d,v+(z-v)*b)
        }
        goal.y+=.05*sin(t*19+f.n*1.7);f.local.lerp(goal,1-exp(-dt*21));follow=1-b
      }
      f.up=0
    }else{
      const x=f.world.x-pos.x,z=f.world.z-pos.z;
      goal.set(x*c-z*s,f.world.y-pos.y+A[1],x*s+z*c);
      // Raised legs: forelegs for the threat and the spit, two pairs when she towers over a lob.
      const r=ahead?(i?0:rear+.35*snap):0,w=ahead?tower:0,g=ahead?guard:0,up=min(1,max(r,w,g)+(ahead&&!i&&coil>.01?.42*coil:0));
      f.up=up;
      if(up>.001){
        const all=max(1e-4,r+w+g+(i?0:.42*coil));out.set(0,0,0);
        const mix=(P,k)=>{out.x+=side*P[0]*k/all;out.y+=P[1]*k/all;out.z+=P[2]*k/all};
        if(r)mix(REAR[i],r);if(w)mix(TOWER[i],w);if(g)mix(SHIELD[i],g);if(!i&&coil>.01)mix(GRASP[0],.42*coil);
        out.x+=side*.10*snap;out.y+=-.62*snap*(i?0:1)+.045*sin(t*8.3+f.n*2+seed)+.02*sin(t*37+f.n)*(rear+tower);out.z+=.30*snap;
        goal.lerp(out,ease(up));bend=ease(up);follow=bend;curl=.3*bend;
        // It comes down where it belongs, not where it left.
        if(up>.3){stand(f,0,f.world);f.u=1;f.wait=0}
      }
      if(stun>.01&&!f.up){goal.y+=.05*stun*max(0,sin(t*29+f.n*2.3))}
      f.local.copy(goal)
    }
    // Knees belong to the body and swing outward when a leg goes up, so they never flip overhead.
    knee.copy(p.pole).applyQuaternion(dead?chest.quaternion:basis);knee.x+=side*1.25*bend;
    const swing=f.u<1&&!flying&&!dead?sin(PI*f.u):0;
    p.solve(centre,basis,f.local,.30*swing,side*.224,0,curl-.20*swing,knee,follow)
  }
  return {planted,wind:max(rear,tower,coil),drive:snap,swell}
 }
 return crawl
}
