// Walking through the wound. Nobody knows what the floor is like over there, so he goes with care: the gun is
// put away, the hands go first, one leg over, a look at where it lands, then the other. What stands on the
// other side was already seen through it, from the very spot where one steps out. That picture stays before
// the eyes for as long as the real place needs to be drawn, then it is gone. One clock runs through both
// places, so nothing stops, cuts, ripples or goes black in the middle of a step.
import * as T from 'three';
const {min,max,sin,exp,PI}=Math;
const ease=(a,b,t)=>{const x=min(1,max(0,(t-a)/(b-a)));return x*x*(3-2*x)};
// Seconds: the next place is there, and what is left of the walk after that.
export const PASS={cover:1.74,end:1.46};
// Metres behind the spot where he ends up. The plane of the wound lies there, and its picture is taken there.
export const SILL=1.05;
// Values between marks, at rest on every mark.
const along=(keys,t)=>{let i=1;while(i<keys.length-1&&t>keys[i][0])i++;const [a,...p]=keys[i-1],[b,...q]=keys[i],k=ease(a,b,t);return p.map((v,j)=>v+(q[j]-v)*k)};
// How far the eye still is from the plane of the wound, from where he stood. Two steps and a last one. It waits
// well before the plane: closer, it would look past the picture at the wall behind.
export const stride=(t,from)=>along([[0,from],[.72,max(.62,min(from,1.10))],[1.45,.62],[2.36,-.36],[3.10,-SILL]],t)[0];
const FEET=[1.42,2.34];
// The head: aside, up, look up, lean. It dips to see the floor and rolls onto the leg that stands.
const HEAD=[[0,0,0,0,0],[.50,-.01,-.03,-.09,-.006],[1.02,-.045,.012,-.20,-.034],[1.45,.012,-.105,-.13,.012],[1.92,.050,-.075,-.19,.036],[2.38,-.010,-.110,-.07,-.012],[3.10,0,0,0,0]];
// Each hand, palm to the floor: out to its side, up, ahead, roll, how far the fingers turn out, how far they
// point up, and how closed it is. The one across from the moving leg goes ahead and feels the way, the other
// stays low and wide for the balance.
const DOWN=[.42,-.66,-.42,-.15,1.15,1.05,-.05];
const LEFT=[[0,...DOWN],[.30,...DOWN],[1.00,.36,-.27,-.50,0,1.02,1.10,-.25],[1.48,.33,-.23,-.54,-.05,1.10,1.18,-.30],[2.04,.17,-.105,-.72,.04,1.48,1.36,-.46],[2.42,.24,-.19,-.62,0,1.30,1.25,-.28],[2.90,...DOWN]];
const RIGHT=[[0,...DOWN],[.18,...DOWN],[.94,.16,-.085,-.73,.04,1.48,1.38,-.48],[1.42,.22,-.16,-.64,0,1.34,1.26,-.34],[1.98,.35,-.26,-.50,-.05,1.02,1.10,-.22],[2.36,.37,-.31,-.48,-.05,1.04,1.08,-.18],[2.78,...DOWN]];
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
export function makePassage(view,m){
 const u={place:{value:null},turn:{value:new T.Matrix3()},at:{value:new T.Vector3()},lo:{value:new T.Vector3()},hi:{value:new T.Vector3()},lens:{value:new T.Vector2(1,1)},time:{value:0},rain:{value:0},show:{value:0}};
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
 const lamp=new T.PointLight(0xffcdb4,0,2.6,1.5);lamp.position.set(.03,.46,-.50);view.add(lamp);
 let was=0;
 // `t` seconds since it began, through both places. `after` seconds on the other side or -1 while there is none.
 function step(t,dt,after,seen,cam){
   const events=[],at=x=>was<x&&t>=x;if(t<=dt)was=0;
   if(at(FEET[0])||at(FEET[1]))events.push('foot');if(at(PASS.cover)&&after<0)events.push('cover');was=t;
   u.time.value+=dt;u.show.value=after>=0&&seen?1-ease(.18,.80,after):0;skin.visible=u.show.value>.002;
   if(skin.visible){
     u.place.value=seen.place;u.lo.value.copy(seen.lo);u.hi.value.copy(seen.hi);u.rain.value=seen.rain;u.turn.value.setFromMatrix4(cam.matrixWorld);u.at.value.copy(cam.position).sub(seen.at);
     const k=Math.tan(cam.fov*PI/360);u.lens.value.set(k*cam.aspect,k)
   }
   // The glow of the wound lies on the hands until he is well out of it, so they never jump from one light to the other.
   lamp.intensity=2.1*ease(.0,.5,t)*(1-ease(PASS.cover+.35,PASS.cover+PASS.end,t));
   const [x,y,p,r]=along(HEAD,t),live=ease(.2,.7,t)*(1-ease(2.5,3.0,t)),jolt=FEET.reduce((n,f)=>n+(t>f?exp(-(t-f)*11)*(1-exp(-(t-f)*60)):0),0);
   const hand=(keys,s)=>{
     const [x,y,z,rx,ry,rz,grip]=along(keys,t),n=live*.007,q=s*1.7;
     return {far:true,x:s*(x+n*sin(t*2.3+q)),y:y+n*sin(t*3.1+q*2)-.026*jolt,z:z+n*sin(t*1.9+q*3),rx:rx+.035*live*sin(t*2.7+q),ry:s*(ry+.03*live*sin(t*1.7+q)),rz:s*(rz+.04*live*sin(t*2.2+q)-.10*jolt),grip:grip+.06*live*sin(t*3.7+q)}
   };
   return {hands:t<.18||t>2.90?null:[hand(RIGHT,1),hand(LEFT,-1)],stow:ease(0,.42,t)*(1-ease(2.62,3.16,t)),strain:{x,y:y-.030*jolt,z:0,p:p-.012*jolt,r,k:ease(.1,.9,t)*(1-ease(2.2,3.1,t))},events,shut:u.show.value}
 }
 function hide(){skin.visible=false;lamp.intensity=0;u.show.value=0;was=0}
 function warm(){skin.visible=true;u.show.value=.6;lamp.intensity=1}
 return {step,hide,warm,skin}
}
