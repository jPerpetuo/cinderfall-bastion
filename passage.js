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
export const PASS={cover:3.88,end:1.50};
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
export const stride=(t,from)=>flow([[0,from],[.95,.74],[2.20,.67],[2.78,.60],[3.21,.62],[3.88,.33],[4.61,-.42],[5.36,-SILL]],t)[0];
const FEET=[3.60,4.50];
// What the hands do to it: how wide it stands and how much of the sinew is gone.
const WIDE=[[0,...AJAR],[.90,...AJAR],[1.00,.098,.08],[1.16,.080,.08],[1.55,.092,.10],[2.00,.110,.12],[2.24,.125,.14],[2.48,.27,.36],[2.68,.355,.53],[2.86,.318,.55],[3.02,.33,.60],[3.36,.56,.92],[3.62,.68,1],[3.88,.74,1]];
const TENSE=[[2.14,0],[2.36,.80],[2.66,.92],[2.86,.65],[3.18,1],[3.56,.55],[3.82,0]];
// The head: aside, up, look up, lean. It goes to the gap to look through before he dares to push.
const HEAD=[[0,0,0,0,0],[.60,0,-.02,-.05,0],[1.00,-.012,-.030,-.075,-.012],[1.18,.006,-.022,-.055,.006],[1.60,.022,-.045,-.095,.018],[2.14,-.005,-.055,-.105,-.004],[2.44,.004,-.066,-.115,.010],[2.80,.070,-.060,-.045,-.050],[3.21,0,-.060,-.080,.012],[3.66,-.032,-.095,-.165,-.030],[4.11,.036,-.078,-.170,.032],[4.61,-.018,-.100,-.090,-.018],[5.36,0,0,0,0]];
// He takes hold of it as one takes hold of a jammed door: elbows out, thumbs down, the fingers lying flat and
// pointing at those of the other hand, hooked behind the meat.
// Each hand in three curves. AIR: where the wrist is while it touches nothing, in metres to its own side, up and
// back, how the hand is turned at all times (up, in, and thumb down) and how high the elbow is held. EDGE: how far
// the edge of the wound leads it, and where on it the fingertips are: height over the floor, how deep behind it,
// how far outwards. FORM: how bent each finger is from the first to the last, the hook of their ends, how far
// they are spread, and the thumb, folded and standing off.
const REST=[.37,-.78,-.24,-.50,.10,.10,-1.2],LOOSE=[.24,.29,.35,.42,.10,.10,.40,.40];
export const HANDS=[{
 air:[[0,...REST],[.16,...REST],[.52,.30,-.34,-.34,.16,.58,.46,-.75],[.88,.24,-.20,-.50,.30,.80,.78,-.50],[1.04,.26,-.24,-.42,.02,.62,.60,-.85],[1.25,.23,-.18,-.50,.30,.86,.90,-.45],[1.45,.22,-.15,-.50,.52,.78,.82,-.16],[1.74,.20,-.24,-.50,-.06,1.00,1.16,-.52],[2.00,.16,-.20,-.52,.10,.80,1.36,-.30],[2.24,.18,-.20,-.52,.10,1.36,1.46,-.20],[2.68,.30,-.20,-.50,.12,1.44,1.48,-.06],[3.06,.32,-.20,-.48,.12,1.40,1.46,-.10],[3.40,.44,-.22,-.42,.22,1.16,1.42,0],[3.66,.50,-.24,-.36,.38,.62,1.28,-.06],[3.84,.52,-.28,-.34,.46,.36,1.08,-.14],[4.12,.44,-.33,-.36,.38,.10,.55,-.50],[4.52,.24,-.235,-.52,.20,.06,.10,-.80],[4.78,.27,-.30,-.48,.10,.08,.06,-.90],[5.22,...REST]],
 edge:[[0,0,1.60,-.12,.10],[.40,0,1.60,-.12,.10],[.88,1,1.58,-.012,.036],[1.04,.95,1.56,-.105,.070],[1.25,1,1.57,-.010,.032],[1.45,1,1.63,-.008,.026],[1.74,1,1.42,-.006,.012],[2.00,1,1.49,.046,-.070],[2.24,1,1.50,.026,-.004],[3.06,1,1.51,.026,-.002],[3.40,1,1.52,.034,-.012],[3.66,1,1.53,.090,-.040],[3.84,1,1.53,.100,-.045],[4.14,0,1.50,.10,0]],
 form:[[0,...LOOSE],[.52,.14,.22,.31,.39,.10,.20,.25,.55],[.88,.10,.15,.22,.30,.08,.34,.14,.72],[1.04,.30,.37,.44,.50,.26,.12,.34,.50],[1.25,.08,.13,.19,.27,.10,.42,.14,.74],[1.45,.05,.09,.15,.22,.08,.46,.10,.80],[1.74,.15,.18,.23,.30,.16,.18,.22,.58],[2.00,.06,.08,.11,.15,.10,.05,.30,.45],[2.24,.30,.31,.33,.35,.56,.08,.02,.55],[2.68,.35,.36,.38,.40,.66,.06,.00,.60],[3.06,.32,.33,.35,.38,.60,.08,.00,.60],[3.40,.26,.27,.29,.32,.46,.12,.04,.65],[3.66,.05,.06,.08,.11,.14,.44,.05,.85],[3.84,.02,.03,.05,.07,.08,.55,.05,.90],[4.52,.10,.15,.22,.29,.10,.32,.25,.60],[5.10,...LOOSE]]
},{
 air:[[0,...REST],[.50,...REST],[.92,.27,-.40,-.34,.16,.58,.46,-.80],[1.24,.23,-.33,-.44,.24,.72,.66,-.58],[1.48,.23,-.30,-.50,.10,.82,.82,-.62],[1.78,.21,-.25,-.50,.36,.90,1.04,-.30],[2.06,.17,-.30,-.52,.08,.80,1.36,-.36],[2.30,.19,-.30,-.52,.06,1.36,1.46,-.26],[2.72,.30,-.30,-.50,.08,1.44,1.48,-.12],[3.10,.32,-.30,-.48,.08,1.40,1.46,-.16],[3.44,.44,-.31,-.42,.18,1.16,1.42,-.06],[3.68,.50,-.33,-.36,.34,.62,1.28,-.10],[3.86,.52,-.36,-.34,.42,.36,1.08,-.18],[4.16,.50,-.44,-.32,.32,.10,.50,-.60],[4.56,.40,-.46,-.38,.14,.08,.15,-.90],[5.06,...REST]],
 edge:[[0,0,1.36,-.12,.10],[.96,0,1.36,-.12,.10],[1.48,1,1.32,-.012,.034],[1.78,1,1.45,-.010,.020],[2.06,1,1.37,.046,-.070],[2.30,1,1.38,.026,-.004],[3.10,1,1.39,.026,-.002],[3.44,1,1.40,.034,-.012],[3.68,1,1.41,.090,-.040],[3.86,1,1.41,.100,-.045],[4.16,0,1.38,.10,0]],
 form:[[0,...LOOSE],[.50,...LOOSE],[.92,.18,.25,.33,.40,.10,.16,.28,.50],[1.24,.10,.16,.24,.31,.08,.28,.18,.65],[1.48,.10,.15,.22,.30,.08,.34,.14,.72],[1.78,.12,.15,.20,.27,.12,.22,.20,.62],[2.06,.06,.08,.11,.15,.10,.05,.30,.45],[2.30,.31,.32,.34,.36,.57,.08,.02,.55],[2.72,.36,.37,.39,.41,.67,.06,.00,.60],[3.10,.33,.34,.36,.39,.61,.08,.00,.60],[3.44,.26,.27,.30,.33,.46,.12,.04,.65],[3.68,.05,.06,.09,.12,.14,.44,.05,.85],[3.86,.03,.04,.06,.08,.08,.55,.05,.90],[4.60,...LOOSE]]
}];
// While the tips run along the edge the fingers feel one after the other.
const FEEL=[[1.20,1.96],[1.46,2.02]];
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
   for(const [x,e] of [[.88,'touch'],[1.25,'feel'],[1.48,'touch'],[2.14,'grip'],[2.30,'part'],[2.50,'snap'],[2.66,'snap'],[3.12,'give'],[3.28,'snap'],[FEET[0],'foot'],[FEET[1],'foot']])if(at(x))events.push(e);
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
   lamp.intensity=(3.0+2.0*ease(.15,.70,wide))*ease(.15,.8,t)*(1-ease(PASS.cover+.35,PASS.cover+PASS.end,t));
   const jolt=FEET.reduce((n,f)=>n+(t>f?exp(-(t-f)*9)*(1-exp(-(t-f)*50)):0),0);
   const a=cam.projectionMatrix.elements,b=gunCam.projectionMatrix.elements;lens.set(a[0]/b[0],a[5]/b[5],1);
   const hands=HANDS.map(({air,edge,form},i)=>{
     const s=i?-1:1,o=i*1.9,live=ease(.3,.8,t)*(1-ease(4.5,5.0,t));
     // The wrist leads, the turn of the hand follows, and each finger comes a little after the one before it.
     const place=flow(air,t),turn=flow(air,t-.05),hold=flow(edge,t),base=flow(form,t),f=[0,1,2,3].map(j=>flow(form,t-.04*(3-j))[j]);
     const [f0,f1]=FEEL[i],feel=ease(f0,f0+.15,t)*(1-ease(f1-.15,f1,t));
     for(let j=0;j<4;j++)f[j]=max(-.06,f[j]+.15*feel*sin((t-f0)*12-j*1.2)+live*.016*sin(t*(2.1+.37*j)+j*2.3+o)+.012*tense*sin(t*47+j*2+o));
     const q={x:0,y:0,z:0,rx:turn[3]+live*.030*sin(t*1.9+o)+.06*feel*sin((t-f0)*5.5),ry:s*(turn[4]+live*.018*sin(t*1.5+o*2)),rz:s*(turn[5]+live*.022*sin(t*1.7+o*3)),curl:f,hook:base[4]+.03*tense*sin(t*41+o),fan:base[5]+.06*feel*sin((t-f0)*8),thumb:[base[6]+.05*live*sin(t*1.3+o),base[7]],lift:flow(air,t-.09)[6]+.03*live*sin(t*1.2+o)};
     A.set(s*place[0],place[1],place[2]);
     for(const c of cuts[i])c.constant=1e3;
     if(hold[0]>0&&gate){
       // Where the edge is at that height, and from there to the wrist.
       gate.edge(s,hold[1],B);C.copy(B).addScaledVector(gate.way,-hold[2]).addScaledVector(gate.right,s*hold[3]);seenAt(C,cam,C);
       C.sub(reach(f.concat(q.hook),s).applyEuler(euler.set(q.rx,q.ry,q.rz)));A.lerp(C,hold[0]);
       if(hold[2]>0&&hold[0]>.5){
         const [deep,out]=cuts[i];B.addScaledVector(gate.right,s*.012).addScaledVector(gate.way,-.020);
         seenAt(B,cam,C);seenAt(D.copy(B).addScaledVector(gate.right,.3),cam,D);seenAt(far.copy(B).setY(B.y+.3),cam,far);deep.setFromCoplanarPoints(C,D,far);if(deep.constant<0)deep.negate();
         seenAt(D.copy(B).addScaledVector(gate.way,.3),cam,D);out.setFromCoplanarPoints(C,D,far);seenAt(D.copy(B).addScaledVector(gate.right,-s*.3),cam,D);if(out.distanceToPoint(D)<0)out.negate()
       }
     }
     const n=live*.005,k=.0018*tense;
     q.x=A.x+n*sin(t*2.3+o)+k*sin(t*61+o);q.y=A.y+n*sin(t*2.9+o*2)+k*sin(t*53+o)-.018*jolt;q.z=A.z+n*sin(t*1.9+o*3);return q
   });
   return {hands:t<.16||t>5.22?null:[hands[1],hands[0]],wide:wide*(1+.012*tense*sin(t*23)),torn,tense,stow:ease(0,.42,t)*(1-ease(4.82,5.34,t)),strain:{x,y:y-.030*jolt,z:0,p:p-.012*jolt,r,k:max(.8*tense,ease(3.36,3.76,t)*(1-ease(4.36,5.26,t)))},events,shut:u.show.value}
 }
 function hide(){skin.visible=false;lamp.intensity=0;u.show.value=0;was=0;for(const c of cuts)for(const p of c)p.constant=1e3}
 function warm(){skin.visible=true;u.show.value=.6;lamp.intensity=1}
 return {step,hide,warm,skin,cuts}
}
