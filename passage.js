// Walking through the wound. A palm on the skin of the opening, the other hand at its edge, and the body
// follows. What stands on the other side was already seen through it, from the very spot where one steps
// out. That picture stays before the eyes for as long as the real place needs to be drawn, and then it is
// gone. Nothing closes, nothing cuts and nothing goes black.
import * as T from 'three';
const {min,max,sin,exp,PI}=Math;
const ease=(a,b,t)=>{const x=min(1,max(0,(t-a)/(b-a)));return x*x*(3-2*x)},mix=(a,b,k)=>a+(b-a)*k;
// Seconds: the palm lands, the other hand finds the edge, the body goes, the visor is covered.
// `end` counts from the first picture of the other side.
export const PASS={touch:.40,edge:.66,go:.70,cover:1.10,end:.95};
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
 const skin=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({name:'Passage / other side',transparent:true,depthTest:false,depthWrite:false,uniforms:u,
  vertexShader:'varying vec2 q;void main(){q=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:RAIN+`uniform samplerCube place;uniform mat3 turn;uniform vec3 at,lo,hi;uniform vec2 lens;uniform float time,rain,show;varying vec2 q;
   void main(){
     vec3 to=normalize(turn*vec3(q*lens,-1.)),rate=1./(abs(to)+1e-4)*sign(to+1e-6),reach=max((lo-at)*rate,(hi-at)*rate);
     vec3 c=textureCube(place,at+to*min(reach.x,min(reach.y,reach.z))).rgb*.80;
     if(rain>0.)c+=vec3(.050,.058,.066)*rain*streaks(to,time);
     gl_FragColor=vec4(c,show);
   }`}));
 skin.frustumCulled=false;skin.renderOrder=-60;skin.visible=false;view.add(skin);
 const lamp=new T.PointLight(0xffb79a,0,2.4,1.6);lamp.position.set(.05,.20,-.55);view.add(lamp);
 let was=0;
 // `t` seconds since it began, `after` seconds on the other side or -1 while there is none.
 function step(t,dt,after,seen,cam){
   const events=[],at=x=>was<x&&t>=x&&after<0;if(t<=dt)was=0;
   for(const [n,x] of [['touch',PASS.touch],['edge',PASS.edge],['cover',PASS.cover]])if(at(x))events.push(n);was=t;
   const there=after>=0,go=ease(PASS.go,PASS.cover,t);u.time.value+=dt;
   u.show.value=there&&seen?1-ease(.03,.40,after):0;skin.visible=u.show.value>.002;
   if(skin.visible){
     u.place.value=seen.place;u.lo.value.copy(seen.lo);u.hi.value.copy(seen.hi);u.rain.value=seen.rain;u.turn.value.setFromMatrix4(cam.matrixWorld);u.at.value.copy(cam.position).sub(seen.at);
     const k=Math.tan(cam.fov*PI/360);u.lens.value.set(k*cam.aspect,k)
   }
   const tap=t<PASS.touch?0:exp(-(t-PASS.touch)*7)*sin((t-PASS.touch)*24),grab=t<PASS.edge?0:exp(-(t-PASS.edge)*7)*sin((t-PASS.edge)*26);
   lamp.intensity=there?.55*(1-ease(.35,.9,after)):.75*ease(.1,.4,t);
   let hands,stow;const S={x:0,y:0,z:0,p:0,r:0,k:0};
   if(!there){
     const rise=ease(.02,.36,t),press=ease(PASS.touch,PASS.go+.05,t),other=ease(.24,PASS.edge,t),quake=.0022*(press+go)*(sin(t*63)+.6*sin(t*101));
     hands=[
       {x:mix(mix(-.44,-.40,other),-.60,go),y:mix(mix(-.60,.10,other),.02,go)+.012*grab,z:mix(mix(-.34,-.66,other),-.34,go),rx:.10*other-.2,ry:mix(1.05,.55,other),rz:mix(.2,-.55,other)-.35*go,grip:.05+.50*ease(PASS.edge-.06,PASS.edge+.08,t)},
       {x:mix(mix(.42,.13,rise),.20,go)+quake,y:mix(mix(-.58,-.02,rise),.05,go)+quake-.012*tap,z:mix(mix(-.32,-.66,rise)-.10*press,-.50,go)-.02*tap,rx:mix(-.2,.42,rise)-.15*go,ry:mix(-1.05,-.66,rise),rz:mix(-.2,-.10,rise)+.25*go,grip:mix(.22,-.12,rise)+.10*tap+.12*press}
     ];
     stow=ease(0,.24,t);
     S.z=-.05*ease(.1,.34,t)*(1-press)+.05*press;S.x=.045*rise*(1-go)-.03*go;S.r=-.050*rise*(1-other)+.060*other*(1-go)-.05*go;S.y=-.05*press-.09*go;S.p=.02*rise-.05*go+.02*tap;S.k=.25*press+.5*go
   }else{
     // The hands come through where they went in, and sink out of sight.
     const o=after,down=ease(.0,.50,o);
     hands=[
       {x:mix(-.60,-.52,down),y:mix(.02,-.74,down),z:-.34,rx:-.10-.3*down,ry:mix(.55,1.0,down),rz:mix(-.9,-.1,down),grip:mix(.55,.2,down)},
       {x:mix(.20,.42,down),y:mix(.05,-.72,down),z:mix(-.52,-.34,down),rx:.27-.45*down,ry:mix(-.66,-1.0,down),rz:mix(.15,-.15,down),grip:mix(.0,.2,down)}
     ];
     // He comes out bent, finds the floor with one foot, then the other.
     const foot=exp(-(((o-.34)/.11)**2)),next=exp(-(((o-.66)/.12)**2));stow=1-ease(.42,PASS.end,o);
     S.y=mix(-.14,0,ease(.0,.55,o))-.050*foot-.030*next;S.p=mix(-.03,0,ease(0,.4,o))-.022*foot;S.r=.010*(1-ease(0,.5,o))-.028*foot+.020*next;S.x=mix(-.03,0,ease(0,.4,o));S.k=.75*(1-ease(0,.5,o))
   }
   return {hands,stow,strain:S,events,shut:u.show.value}
 }
 function hide(){skin.visible=false;lamp.intensity=0;u.show.value=0;was=0}
 function warm(){skin.visible=true;u.show.value=.6;lamp.intensity=1}
 return {step,hide,warm,skin}
}
