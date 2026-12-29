// The Seer hangs from slow, heavy wings. Every stroke lifts it and lets it sink again, the bare spine
// and the feet swing behind the body, and the one eye it has left never stops watching. While the eye
// burns, the whole body braces against the recoil.
import * as T from 'three';
const V=T.Vector3,Q=T.Quaternion,{sin,cos,max,min,exp,floor,atan2,hypot,PI}=Math;
const sat=x=>min(1,max(0,x)),ease=x=>(x=sat(x),x*x*(3-2*x)),lim=(x,a)=>max(-a,min(a,x));
const span=(x,a,b,c,d)=>ease((x-a)/(b-a))*ease((d-x)/(d-c));
const hash=n=>{const x=sin(n*127.1+11.7)*43758.5453;return x-floor(x)};
const wrap=x=>atan2(sin(x),cos(x));
// Centre and radius of the eye in the bind pose, in metres. ORB in bestiary.py holds the same numbers.
export const ORB=[0,2.700,.398,.088];
// When the eye burns, as fractions of each attack. The beam in battle.js reads the same table.
export const BURN={volley:[.55,.93],hex:[.55,.90],sunder:[.56,.77]};

export function makeHover(rig,root){
 const {hips,chest,skull,jaw,heart,viscera,spine,tail}=rig;
 const arms=[1,-1].map(s=>({s,arm:rig['arm'+s],elbow:rig['elbow'+s],hand:rig['hand'+s],claws:rig['claws'+s],wing:rig['wing'+s]}));
 const home=heart.position.z,socket=new V(ORB[0],ORB[1]-2.580,ORB[2]-.194);
 // Loose parts are damped springs: a value, its speed, stiffness and damping ratio.
 const S={};
 for(const [k,w,z] of [['lean',7,.62],['bank',7,.6],['lift',9,.55],['push',12,.5],['curl',5.2,.26],['sway',4.8,.24],['tailX',6.4,.2],['tailZ',6,.2],
   ['armX1',8,.32],['armX-1',7.2,.3],['armZ1',8.4,.4],['armZ-1',7.6,.4],['flopX',11,.42],['flopZ',10,.4]])S[k]={x:0,v:0,w,z};
 let phase=0,rate=.7,cast=0,lob=0,brood=0,burn=0,spent=0,stun=0,open=0,fold=0,glare=0,blind=0,aimed=0,nodX=0,nodY=0,last='',gone=0,first=true;
 const body=new Q(),part=new Q(),eye=new V(),dir=new V(),muzzle=new V(),look=new V(0,0,1),want=new V(),pulled=new V(),old=new V();
 // One wing stroke: a third of the time beating down, the rest gathering air again.
 const stroke=u=>u<.34?1-ease(u/.34):ease((u-.34)/.66);
 function pull(name,to,dt,reset){
   const s=S[name];if(reset){s.x=to;s.v=0;return to}
   s.v+=(s.w*s.w*(to-s.x)-2*s.z*s.w*s.v)*dt;s.x+=s.v*dt;return s.x
 }
 // m: what the shared rig already measured this tick. state: what the fight says.
 function hover(dt,m,state){
  const {t,pos,yaw,velocity,spin,twist,backlash,hitBias}=m,reset=m.reset||first,{attack:a=0,action='',hurt=0}=state;
  const to=(x,k,goal)=>x+(goal-x)*(1-exp(-k*(reset?max(dt,.2):dt)));
  const c=cos(yaw),n=sin(yaw),side=velocity.x*c-velocity.z*n,ahead=velocity.z*c+velocity.x*n,step=min(dt,1/60);
  const ray=action==='volley',rake=action==='hex',doom=action==='sunder',on=BURN[action];
  cast=to(cast,14,ray?span(a,0,.34,.50,.555):doom?.8*span(a,0,.16,.50,.565):0);lob=to(lob,11,rake?span(a,0,.36,.50,.56):doom?.72*span(a,0,.22,.50,.565):0);
  // The heavy gaze: it stops in the air, climbs and gathers for a second and a half.
  brood=to(brood,12,doom?span(a,.02,on[0]-.04,on[0]-.012,on[0]+.012):0);
  burn=to(burn,42,on?span(a,on[0]-.012,on[0]+.012,on[1]-.03,on[1]):0);
  // The eye is burnt out for a moment. The head hangs until the next breath.
  if(last&&!action||on&&a>on[1])spent=max(spent,burn>.4||last?1:spent);
  if(action&&a<.3)spent=0;
  last=on&&a>on[0]?action:'';spent*=exp(-1.9*dt);
  stun=to(stun,17,state.stagger>0||action==='stagger'?1:0);open=to(open,14,state.open?1:0);
  const draw=max(cast,lob),tense=max(draw,burn);

  // Wings. They open wide and stop while the eye draws, then fight the recoil with short beats.
  rate=to(rate,3.5,.60+.055*min(6,hypot(side,ahead))+.22*max(0,velocity.y)+1.5*burn+.9*stun+.35*spent);
  phase+=dt*rate*(1-.88*draw);
  const u=phase-floor(phase),up=stroke(u),down=u<.34?sin(PI*u/.34):0,free=1-tense;
  const breath=sin(t*2.35+.5*sin(t*.83));
  // Each stroke throws the body up. It sinks while the wings gather air.
  const lift=pull('lift',free*(.105*sin(2*PI*(u-.17))+.02*breath)+.11*draw+.20*brood-.05*burn-.13*spent-.24*stun,step,reset);
  const lean=pull('lean',lim(ahead*.052,.34)-.05*down*free,step,reset),bank=pull('bank',-lim(side*.060,.36)-lim(spin*.05,.18),step,reset);
  const push=pull('push',-.13*burn+.05*cast-.06*backlash,step,reset);
  const drift=.021*sin(t*1.13+1)+.013*sin(t*2.71);

  hips.position.set(.05*sin(t*1.21)+.03*sin(t*2.9)*free,1.313+lift,-.083+push);
  hips.rotation.set(lean-.16*draw+.13*burn+.10*stun+.05*breath*free,.05*sin(t*.93)+.10*lim(spin*.08,1),bank+drift+.16*stun*sin(9*t)+.10*twist);
  // The rib cage opens while the light gathers, then folds over it.
  chest.scale.set(1+.021*breath+.03*draw,1,1+.036*breath+.05*draw);
  chest.position.z=.022+.014*breath;
  const shiver=burn*(.5*sin(t*173)+.5*sin(t*241+1))*.011+draw*draw*sin(t*131)*.006+brood*brood*(.6*sin(t*97)+.4*sin(t*151+2))*.020;
  chest.rotation.set(.12+.045*breath-.13*up*free-.36*cast-.20*lob+.24*burn+.52*stun+.24*spent-.27*hurt-.168*backlash+.61*hitBias.z+shiver,
    .41*twist+.34*hitBias.y+.05*sin(t*.93+.6)*free+shiver,-.55*bank+.17*twist+.024*sin(t*1.7)+.05*stun*sin(11*t));

  // Whatever the body does, the skull keeps the eye on its target. While the beam is out it follows the beam.
  const E=state.aim;aimed=to(aimed,E?30:9,E?1:0);
  eye.copy(socket).multiply(root.scale);eye.y+=2.58*root.scale.y;
  if(E)want.copy(E);else want.set(pos.x+sin(state.targetYaw??yaw)*max(1.5,state.distance??6),state.targetY??pos.y+eye.y,pos.z+cos(state.targetYaw??yaw)*max(1.5,state.distance??6));
  const wx=want.x-pos.x,wz=want.z-pos.z,flat=max(.6,hypot(wx,wz)),turn=lim(wrap(atan2(wx,wz)-yaw),.95),tip=lim(atan2(pos.y+eye.y+lift-want.y,flat),.95);
  const hold=(1-.8*stun)*(1-.55*spent),thrown=.42*cast+.30*lob;
  nodX=to(nodX,E?26:11,(tip-hips.rotation.x-chest.rotation.x)*hold-thrown*(1-aimed));
  nodY=to(nodY,E?26:9,(turn-hips.rotation.y-chest.rotation.y)*hold);
  skull.position.z=.255+.021*breath-.04*draw+.05*burn-.045*backlash;
  skull.rotation.set(lim(nodX,.95)+.55*spent+.48*stun-.15*hurt-hitBias.x+shiver*.7,lim(nodY,.95)-.17*twist+.05*sin(t*1.9)*free,
    -.5*bank+.09*sin(t*.71+2)*free+.26*twist+.22*cast*sin(m.seed*5)+.2*stun*sin(13*t));
  jaw.rotation.set(.10+.05*breath+.34*draw+.50*burn+.23*stun+.28*hurt+.30*spent+.72*hitBias.x+.02*burn*sin(t*97),.03*sin(t*1.3),.024*sin(1.93*t));

  // The spine and the feet hang from the pelvis. They trail, overshoot and settle.
  const curl=pull('curl',lim(ahead*.085,.62)-.42*draw+.52*burn+.20*down*free+.45*stun-.1*velocity.y+.12*sin(t*1.31),step,reset);
  const sway=pull('sway',-lim(side*.10,.6)-lim(spin*.09,.3)+.09*sin(t*.97)+.5*twist,step,reset);
  spine.rotation.set(curl,.12*sin(t*.8)+.2*lim(spin*.1,1),sway);
  tail.rotation.set(pull('tailX',1.15*curl+.10*sin(t*1.31-.9),step,reset),.16*sin(t*.8-.7),pull('tailZ',1.2*sway+.07*sin(t*.97-.8),step,reset));

  for(const {s,arm,elbow,hand,claws,wing} of arms){
    const k=s>0?'1':'-1',lag=u-.05-(s>0?.02:0),ul=stroke(lag<0?lag+1:lag);
    // Down strokes sweep a flat wing forward. On the way up it folds back and slips through the air.
    wing.rotation.set(free*(.16-.34*ul)+.18*draw-.22*burn+.36*stun*sin(8*t+s),
      s*(free*(-.16+.44*ul*(1-ul)*2)-.40*draw+.46*burn+.30*spent)-.15*lim(side*.1,1),
      s*(free*(-.34+.72*ul)+.50*cast+.66*lob-.02*burn+.10*burn*sin(t*23+s)-.34*spent-.42*stun+.23*backlash)+.2*bank+.012*tense*sin(t*89+s*2));
    // At rest the scythes hang and swing. They open like a mantis before the light comes.
    const ax=pull('armX'+k,.055*ahead+.12*sin(t*.89+s)-.10*down*free,step,reset),az=pull('armZ'+k,-.045*side+.05*sin(t*1.07+2*s),step,reset);
    arm.rotation.set(-.24+ax+.52*cast-1.95*lob+1.02*burn*(rake?.55:1)+.35*spent-.9*stun*(s>0?1:.4)+max(0,s*hitBias.y),
      s*(-.10*cast-.25*lob+.22*burn),s*(.20+az*s+.96*cast+.34*lob+.52*burn-.10*spent+.62*stun+.14*backlash)+.4*bank);
    elbow.rotation.set(-.30-.10*sin(t*1.2+2.2*s)-.62*cast-.30*lob+.46*burn+.25*spent-.3*stun,s*(.10-.35*burn),s*(.07+.16*draw+.07*sin(t*1.1)));
    hand.rotation.set(.16*sin(1.7*t+s)-.42*draw+.30*burn+.4*spent-.47*stun,s*.08*cos(t*1.3+s),s*(.11-.15*draw));
    claws.rotation.set(.20+.12*sin(1.9*t+.94*s)+.46*draw-.42*burn+.3*spent+.27*backlash,-.061*s*draw,.057*s*cos(1.4*t))
  }

  const pulse=max(0,sin(8.3*t))**6+.31*max(0,sin(8.3*t-1.88))**8;
  heart.scale.set(1+.107*pulse+.3*open,1-.051*pulse+.3*open,1+.137*pulse+.3*open);heart.position.z=home+.017*pulse+.02*draw;
  viscera.rotation.set(.30*curl+.10*sin(t*1.9)+.19*backlash-.62*hitBias.z-.2*burn,.071*sin(1.17*t),.30*sway+.114*twist+.05*sin(1.9*t));

  // The light climbs from the heart to the eye.
  glare=to(glare,burn>.5?46:8,on?(a<on[0]?.10+(doom?1.75*ease(a/on[0])**1.7*(1+.16*sin(t*43)*sin(t*29)*brood):.90*ease((a-.06)/(on[0]-.06))**2):a<on[1]?(doom?2.9:2.1)+.25*sin(t*61)*sin(t*37):.35):.13+.03*pulse);
  if(state.stagger>0||action==='stagger')glare*=exp(-20*dt);
  blind=to(blind,30,burn);
  body.copy(hips.quaternion).multiply(chest.quaternion).multiply(skull.quaternion);
  eye.copy(socket).applyQuaternion(skull.quaternion).add(skull.position).applyQuaternion(chest.quaternion).add(chest.position)
    .applyQuaternion(hips.quaternion).add(hips.position).multiply(root.scale);
  // Aim the iris in the skull's own space. Between shots it darts about, never far from the target.
  dir.set(wx*c-wz*n,want.y-pos.y,wz*c+wx*n).sub(eye).normalize().applyQuaternion(part.copy(body).invert());
  const beat=floor(t*2.3+hash(floor(t*.7)+m.seed)*2),loose=(1-aimed)*(1-draw)*(.10+.5*stun);
  dir.x+=loose*(hash(beat+m.seed*9)-.5)*2;dir.y+=loose*(hash(beat+m.seed*9+57)-.5)*1.4;
  dir.z=max(dir.z,.1);const off=hypot(dir.x,dir.y),cap=dir.z*.62;if(off>cap){dir.x*=cap/off;dir.y*=cap/off}
  dir.normalize();look.lerp(dir,reset?1:1-exp(-dt*(E?60:34))).normalize();
  muzzle.copy(look).multiplyScalar(ORB[3]*1.04).applyQuaternion(body).multiply(root.scale).add(eye);
  first=false;
  return {pulse,draw,burn,open}
 }
 return {hover,look,muzzle,eye,get glare(){return glare},
   // A dead eye goes dark and the light in it is the last thing to leave.
   fade(dt){glare*=exp(-2.6*dt);return glare}}
}
