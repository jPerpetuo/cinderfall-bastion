// Walking through the wound. The body goes from one side to the other without breaking its step: the gun
// comes down a little, the shoulder leads, and the torn edge leaves its blood on the visor. What stands on
// the other side was already seen through it, from the very spot where one steps out. That picture stays
// before the eyes for as long as the real place needs to be drawn, then it is gone. Nothing closes, nothing
// ripples, nothing cuts and nothing goes black.
import * as T from 'three';
const {min,max,exp,PI}=Math;
const ease=(a,b,t)=>{const x=min(1,max(0,(t-a)/(b-a)));return x*x*(3-2*x)};
// Seconds: the torn edge brushes the visor, the body is through. `end` counts from the first picture of the
// other side.
export const PASS={edge:.34,cover:.50,end:.52};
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
 const lamp=new T.PointLight(0xffb79a,0,2.4,1.6);lamp.position.set(.05,.20,-.55);view.add(lamp);
 let was=0;
 // `t` seconds since it began, `after` seconds on the other side or -1 while there is none.
 function step(t,dt,after,seen,cam){
   const events=[],at=x=>was<x&&t>=x&&after<0;if(t<=dt)was=0;
   for(const n of ['edge','cover'])if(at(PASS[n]))events.push(n);was=t;
   const there=after>=0;u.time.value+=dt;
   u.show.value=there&&seen?1-ease(.02,.42,after):0;skin.visible=u.show.value>.002;
   if(skin.visible){
     u.place.value=seen.place;u.lo.value.copy(seen.lo);u.hi.value.copy(seen.hi);u.rain.value=seen.rain;u.turn.value.setFromMatrix4(cam.matrixWorld);u.at.value.copy(cam.position).sub(seen.at);
     const k=Math.tan(cam.fov*PI/360);u.lens.value.set(k*cam.aspect,k)
   }
   // The glow of the wound lies on the gun until he is well out of it, so the gun never jumps from one light to the other.
   lamp.intensity=there?.85*(1-ease(.10,PASS.end,after)):.85*ease(.0,.34,t);
   // Under the lip and out again: `k` is how deep in the wound he is.
   const k=there?1-ease(0,PASS.end,after):ease(0,PASS.cover,t),step=there?exp(-(((after-.30)/.10)**2)):exp(-(((t-.20)/.10)**2));
   return {hands:null,stow:.34*k,strain:{x:.020*k,y:-.075*k-.022*step,z:0,p:-.018*k-.008*step,r:-.030*k+.010*step*(there?1:-1),k:.5*k},events,shut:u.show.value}
 }
 function hide(){skin.visible=false;lamp.intensity=0;u.show.value=0;was=0}
 function warm(){skin.visible=true;u.show.value=.6;lamp.intensity=1}
 return {step,hide,warm,skin}
}
