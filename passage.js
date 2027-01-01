// The way through the last wound. It hangs there almost shut, and only a sliver of the next place shows. He puts
// the gun away, lifts a hand and feels for the edge, starts back, finds it again and runs his fingers down it.
// The other hand comes. Both slip in, take hold behind the meat and part it a little, he looks through, and
// then they push it open and he steps over, one leg and then the other. Nothing is struck and nothing bursts.
// The picture of the next place stays before the eyes for as long as the real one needs to be drawn. One clock
// runs through both places, so nothing stops, cuts, ripples or goes black in the middle of a step.
import * as T from 'three';
const {min,max,sin,cos,exp,PI}=Math,V=T.Vector3;
const ease=(a,b,t)=>{const x=min(1,max(0,(t-a)/(b-a)));return x*x*(3-2*x)};
// Seconds: the next place is there, and what is left of the walk after that.
export const PASS={cover:3.72,end:1.50};
// Metres behind the spot where he ends up. The plane of the wound lies there, and its picture is taken there.
export const SILL=1.05;
// How far the wound stands open before anyone touches it, and how much of the sinew across it is torn.
export const AJAR=[.075,.08];
// A curve through marks [t, values...] that does not stop at each of them, and never swings past one.
const flow=(keys,t)=>{
 const n=keys.length-1;if(t<=keys[0][0])return keys[0].slice(1);if(t>=keys[n][0])return keys[n].slice(1);
 let i=0;while(t>=keys[i+1][0])i++;const A=keys[i],B=keys[i+1],O=keys[i-1],C=keys[i+2],h=B[0]-A[0],x=(t-A[0])/h,out=[];
 for(let k=1;k<A.length;k++){
   const d=(B[k]-A[k])/h,tilt=(P,Q,R)=>{if(!P||!R)return 0;const a=(Q[k]-P[k])/(Q[0]-P[0]),b=(R[k]-Q[k])/(R[0]-Q[0]);return a*b<=0?0:2*a*b/(a+b)};
   const m=tilt(O,A,B)*h,q=tilt(A,B,C)*h,y=x*x,z=y*x;out.push(A[k]*(2*z-3*y+1)+m*(z-2*y+x)+B[k]*(3*y-2*z)+q*(z-y))
 }
 return out
};
// How far the eye is from the plane of the wound. He stops at arm's length, leans in, and goes.
export const stride=(t,from)=>flow([[0,from],[.95,.80],[2.10,.77],[2.62,.69],[3.05,.70],[3.72,.33],[4.45,-.42],[5.20,-SILL]],t)[0];
const FEET=[3.44,4.34];
// What the hands do to it: how wide it stands and how much of the sinew is gone.
const WIDE=[[0,...AJAR],[.90,...AJAR],[1.00,.098,.08],[1.16,.080,.08],[1.55,.092,.10],[1.95,.115,.13],[2.24,.25,.34],[2.48,.35,.52],[2.68,.315,.54],[2.86,.33,.60],[3.20,.56,.92],[3.46,.68,1],[3.72,.74,1]];
const TENSE=[[1.95,0],[2.18,.75],[2.48,.90],[2.70,.65],[3.02,1],[3.40,.55],[3.66,0]];
// The head: aside, up, look up, lean. It goes to the gap to look through before he dares to push.
const HEAD=[[0,0,0,0,0],[.60,0,-.02,-.05,0],[1.00,-.012,-.030,-.075,-.012],[1.18,.006,-.022,-.055,.006],[1.60,.022,-.045,-.095,.018],[2.10,-.005,-.050,-.085,-.004],[2.64,.070,-.060,-.045,-.050],[3.05,0,-.060,-.080,.012],[3.50,-.032,-.095,-.165,-.030],[3.95,.036,-.078,-.170,.032],[4.45,-.018,-.100,-.090,-.018],[5.20,0,0,0,0]];
// Each hand in three curves. AIR: where the wrist is while it touches nothing, in metres to its own side, up and
// back, and how the hand is turned at all times: up, in, and palm outwards. EDGE: how far the edge of the wound
// leads it, and where on it the fingertips are: height over the floor, how deep behind it, how far outwards.
// FORM: how bent each finger is from the first to the last, the hook of their ends, how far they are spread,
// and the thumb, folded and standing off.
const REST=[.37,-.78,-.24,-.50,.10,.10],LOOSE=[.24,.29,.35,.42,.10,.10,.40,.40];
export const HANDS=[{
 air:[[0,...REST],[.20,...REST],[.58,.29,-.36,-.38,.42,.20,-.12],[.90,.22,-.22,-.48,.74,.24,.02],[1.05,.22,-.23,-.45,.66,.22,.00],[1.24,.20,-.20,-.50,.72,.22,.06],[1.58,.18,-.22,-.50,.60,.15,.30],[1.93,.15,-.24,-.52,.50,.06,.72],[2.48,.25,-.24,-.50,.58,-.06,.86],[3.05,.32,-.24,-.48,.66,-.20,.84],[3.62,.50,-.28,-.34,.74,-.34,.70],[3.96,.46,-.34,-.34,.45,-.20,.40],[4.36,.24,-.235,-.52,.20,.04,.06],[4.62,.27,-.30,-.48,.10,.06,.02],[5.05,...REST]],
 edge:[[0,0,1.58,-.12,.10],[.42,0,1.58,-.12,.10],[.90,1,1.57,-.012,.040],[1.05,.96,1.57,-.055,.046],[1.24,1,1.56,-.010,.036],[1.40,1,1.60,-.008,.030],[1.68,1,1.40,-.006,.018],[1.93,1,1.46,.080,.004],[2.20,1,1.49,.056,.034],[2.90,1,1.50,.056,.034],[3.40,1,1.52,.105,-.012],[3.66,1,1.52,.105,-.012],[3.98,0,1.50,.10,0]],
 form:[[0,...LOOSE],[.58,.08,.16,.27,.36,.06,.25,.25,.60],[.90,.01,.06,.16,.24,.02,.40,.10,.85],[1.05,.18,.24,.30,.36,.16,.20,.22,.70],[1.24,.02,.05,.11,.18,.05,.50,.10,.85],[1.58,.05,.06,.10,.14,.10,.26,.15,.70],[1.93,.01,.02,.03,.05,.02,.04,.35,.35],[2.22,.20,.22,.24,.26,.52,.08,.30,.40],[2.90,.24,.25,.27,.30,.56,.08,.30,.45],[3.32,.06,.07,.08,.10,.18,.48,.06,.90],[3.66,.02,.03,.04,.06,.08,.62,.04,.95],[4.40,.07,.12,.20,.28,.10,.36,.20,.70],[4.95,...LOOSE]]
},{
 air:[[0,...REST],[.86,...REST],[1.26,.30,-.42,-.36,.36,.22,-.08],[1.56,.21,-.32,-.46,.64,.22,.08],[1.72,.20,-.32,-.46,.58,.18,.22],[2.02,.17,-.33,-.50,.44,.06,.76],[2.54,.25,-.33,-.48,.52,-.04,.90],[3.10,.32,-.33,-.46,.60,-.18,.86],[3.62,.50,-.36,-.32,.70,-.32,.72],[4.00,.50,-.40,-.32,.35,-.20,.35],[4.40,.40,-.38,-.40,.15,0,.10],[4.90,...REST]],
 edge:[[0,0,1.34,-.12,.10],[1.10,0,1.34,-.12,.10],[1.54,1,1.30,-.012,.036],[1.74,1,1.38,-.010,.028],[2.02,1,1.32,.080,.004],[2.28,1,1.35,.056,.034],[2.94,1,1.36,.056,.034],[3.44,1,1.38,.105,-.012],[3.66,1,1.38,.105,-.012],[4.00,0,1.36,.10,0]],
 form:[[0,...LOOSE],[.86,...LOOSE],[1.26,.12,.20,.30,.38,.08,.22,.25,.60],[1.54,.02,.06,.13,.20,.03,.42,.10,.85],[1.72,.06,.07,.10,.14,.10,.25,.18,.65],[2.02,.01,.02,.03,.05,.02,.04,.35,.35],[2.32,.22,.23,.25,.27,.54,.08,.30,.40],[2.96,.25,.26,.28,.31,.58,.08,.30,.45],[3.38,.06,.07,.09,.11,.18,.46,.06,.90],[3.66,.03,.03,.05,.07,.08,.60,.04,.95],[4.55,...LOOSE]]
}];
// While the tips run along the edge the fingers feel one after the other.
const FEEL=[[1.20,1.92],[1.52,1.98]];
// Rain in a picture that was taken once: three curtains of streaks around the eye. `d` is a direction.
export const RAIN=`
   float streaks(vec3 d,float time){
     float flat_=max(.08,length(d.xz)),sum=0.;
     for(int i=0;i<3;i++){
       float k=float(i),far=3.+k*k*2.4+k*1.6,h=d.y/flat_*far,u=atan(d.x,d.z)*(11.+9.*k)+h*.05+k*.37,id=floor(u);
       float r=fract(sin(id*12.9898+k*7.31)*43758.5453),f=(h+time*9.5)/3.4+r*9.,n=floor(f);f=fract(f);
       float seen=step(.42,fract(sin(n*78.233+id*3.17+k)*24634.63)),thin=1.-smoothstep(.0,.055+.02*k,abs(fract(u)-.5));
       sum+=seen*thin*smoothstep(0.,.02,f)*(1.-smoothstep(.03,.24,f))/(1.+.55*k);
     }
     return sum*smoothstep(-.75,-.35,d.y);
   }`;
export function makePassage(view,m,gunCam){
 const u={place:{value:null},turn:{value:new T.Matrix3()},at:{value:new V()},lo:{value:new V()},hi:{value:new V()},lens:{value:new T.Vector2(1,1)},time:{value:0},rain:{value:0},show:{value:0}};
 const skin=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({name:'Passage / other side',transparent:true,depthWrite:false,uniforms:u,
  vertexShader:'varying vec2 q;void main(){q=position.xy;gl_Position=vec4(position.xy,.999999,1.);}',
  fragmentShader:RAIN+`uniform samplerCube place;uniform mat3 turn;uniform vec3 at,lo,hi;uniform vec2 lens;uniform float time,rain,show;varying vec2 q;
   void main(){
     vec3 to=normalize(turn*vec3(q*lens,-1.)),rate=1./(abs(to)+1e-4)*sign(to+1e-6),reach=max((lo-at)*rate,(hi-at)*rate);
     vec3 c=textureCube(place,at+to*min(reach.x,min(reach.y,reach.z))).rgb*.80;
     if(rain>0.)c+=vec3(.050,.058,.066)*rain*streaks(to,time);
     gl_FragColor=vec4(c,show);
   }`}));
 // It hangs behind everything he holds, so the gun stays in sight in front of it.
 skin.frustumCulled=false;skin.renderOrder=-60;skin.visible=false;view.add(skin);
 const lamp=new T.PointLight(0xffcdb4,0,2.6,1.5);lamp.position.set(.02,.26,-.20);view.add(lamp);
 // A point of the world where the camera of the hands sees it, at its true distance.
 const lens=new V(1,1,1),seenAt=(p,cam,out)=>{out.copy(p).applyMatrix4(cam.matrixWorldInverse);return out.multiply(lens)};
 const A=new V(),B=new V(),C=new V(),D=new V(),tip=new V(),euler=new T.Euler(0,0,0,'YXZ'),spin=new T.Matrix4(),far=new V();
 // What lies behind the meat is not seen: two planes for each hand, and only what is beyond both is cut away.
 const cuts=[0,1].map(()=>[new T.Plane(new V(0,0,1),1e3),new T.Plane(new V(1,0,0),1e3)]);
 let was=0;
 // From the wrist to the tips of the first two fingers, for a hand bent like this.
 function reach(form,s){
   const c=(form[0]+form[1])/2,h=form[4];let a=-1.25*c+.10*h,y=.38,z=-9.6;
   for(const [l,b] of [[4.1,-.06-1.45*c-1.15*h],[2.7,-.04-.85*c-.80*h],[2.2,0]]){y+=l*sin(a);z-=l*cos(a);a+=b}
   return tip.set(-2.2*s,y,z).multiplyScalar(.01)
 }
 // `t` seconds since it began, through both places. `after` seconds on the other side or -1 while there is none.
 // `gate` tells where its edge is, for as long as he stands before it.
 function step(t,dt,after,seen,cam,gate=null){
   const events=[],at=x=>was<x&&t>=x;if(t<=dt)was=0;
   for(const [x,e] of [[.90,'touch'],[1.24,'feel'],[1.54,'touch'],[1.95,'grip'],[2.10,'part'],[2.30,'snap'],[2.46,'snap'],[2.96,'give'],[3.12,'snap'],[FEET[0],'foot'],[FEET[1],'foot']])if(at(x))events.push(e);
   if(t>=PASS.cover&&after<0)events.push('cover');was=t;
   // Near the plane the edges slide out of sight and the picture takes over what is left of the view.
   u.time.value+=dt;u.show.value=!seen?0:after>=0?1-ease(.18,.80,after):gate?ease(PASS.cover-.34,PASS.cover-.02,t):0;skin.visible=u.show.value>.002;
   if(skin.visible){
     u.place.value=seen.place;u.lo.value.copy(seen.lo);u.hi.value.copy(seen.hi);u.rain.value=seen.rain;u.turn.value.setFromMatrix4(cam.matrixWorld);
     if(after>=0)u.at.value.copy(cam.position).sub(seen.at);
     else{spin.makeRotationY(seen.yaw-gate.yaw);u.at.value.copy(cam.position).sub(gate.at).applyMatrix4(spin);u.at.value.y=cam.position.y-gate.foot-1.64;u.turn.value.setFromMatrix4(spin.multiply(cam.matrixWorld))}
     const k=Math.tan(cam.fov*PI/360);u.lens.value.set(k*cam.aspect,k)
   }
   const [wide,torn]=flow(WIDE,t),tense=flow(TENSE,t)[0],[x,y,p,r]=flow(HEAD,t);
   // The little light there is comes from the gap, and grows with it.
   lamp.intensity=(2.5+1.3*ease(.15,.70,wide))*ease(.15,.8,t)*(1-ease(PASS.cover+.35,PASS.cover+PASS.end,t));
   const jolt=FEET.reduce((n,f)=>n+(t>f?exp(-(t-f)*9)*(1-exp(-(t-f)*50)):0),0);
   const a=cam.projectionMatrix.elements,b=gunCam.projectionMatrix.elements;lens.set(a[0]/b[0],a[5]/b[5],1);
   const hands=HANDS.map(({air,edge,form},i)=>{
     const s=i?-1:1,o=i*1.9,live=ease(.3,.8,t)*(1-ease(4.4,4.9,t));
     // The wrist leads, the turn of the hand follows, and each finger comes a little after the one before it.
     const place=flow(air,t),turn=flow(air,t-.035),hold=flow(edge,t),base=flow(form,t),f=[0,1,2,3].map(j=>flow(form,t-.028*j)[j]);
     const [f0,f1]=FEEL[i],feel=ease(f0,f0+.15,t)*(1-ease(f1-.15,f1,t));
     for(let j=0;j<4;j++)f[j]=max(-.06,f[j]+.15*feel*sin((t-f0)*12-j*1.2)+live*.016*sin(t*(2.1+.37*j)+j*2.3+o)+.012*tense*sin(t*47+j*2+o));
     const q={x:0,y:0,z:0,rx:turn[3]+live*.022*sin(t*1.9+o)+.05*feel*sin((t-f0)*5.5),ry:s*(turn[4]+live*.018*sin(t*1.5+o*2)),rz:s*(turn[5]+live*.022*sin(t*1.7+o*3)),curl:f,hook:base[4]+.03*tense*sin(t*41+o),fan:base[5]+.06*feel*sin((t-f0)*8),thumb:[base[6]+.05*live*sin(t*1.3+o),base[7]]};
     A.set(s*place[0],place[1],place[2]);
     for(const c of cuts[i])c.constant=1e3;
     if(hold[0]>0&&gate){
       // Where the edge is at that height, and from there to the wrist.
       gate.edge(s,hold[1],B);C.copy(B).addScaledVector(gate.way,-hold[2]).addScaledVector(gate.right,s*hold[3]);seenAt(C,cam,C);
       C.sub(reach(f.concat(q.hook),s).applyEuler(euler.set(q.rx,q.ry,q.rz)));A.lerp(C,hold[0]);
       if(hold[2]>0&&hold[0]>.5){
         const [deep,out]=cuts[i];B.addScaledVector(gate.right,s*.012).addScaledVector(gate.way,.004);
         seenAt(B,cam,C);seenAt(D.copy(B).addScaledVector(gate.right,.3),cam,D);seenAt(far.copy(B).setY(B.y+.3),cam,far);deep.setFromCoplanarPoints(C,D,far);if(deep.constant<0)deep.negate();
         seenAt(D.copy(B).addScaledVector(gate.way,.3),cam,D);out.setFromCoplanarPoints(C,D,far);seenAt(D.copy(B).addScaledVector(gate.right,-s*.3),cam,D);if(out.distanceToPoint(D)<0)out.negate()
       }
     }
     const n=live*.0035,k=.0018*tense;
     q.x=A.x+n*sin(t*2.3+o)+k*sin(t*61+o);q.y=A.y+n*sin(t*2.9+o*2)+k*sin(t*53+o)-.018*jolt;q.z=A.z+n*sin(t*1.9+o*3);return q
   });
   return {hands:t<.16||t>5.06?null:[hands[1],hands[0]],wide:wide*(1+.012*tense*sin(t*23)),torn,tense,stow:ease(0,.42,t)*(1-ease(4.66,5.18,t)),strain:{x,y:y-.030*jolt,z:0,p:p-.012*jolt,r,k:max(.8*tense,ease(3.2,3.6,t)*(1-ease(4.2,5.1,t)))},events,shut:u.show.value}
 }
 function hide(){skin.visible=false;lamp.intensity=0;u.show.value=0;was=0;for(const c of cuts)for(const p of c)p.constant=1e3}
 function warm(){skin.visible=true;u.show.value=.6;lamp.intensity=1}
 return {step,hide,warm,skin,cuts}
}
