// Walking through the wound. A palm on the skin of the opening, a shoulder behind it, and the flesh
// closes over the visor for as long as the next place needs to be made. Then it lets go on the other
// side. Nothing cuts and nothing goes black: the arms, the meat and the light carry the eye across.
import * as T from 'three';
const {min,max,sin,exp,PI}=Math;
const ease=(a,b,t)=>{const x=min(1,max(0,(t-a)/(b-a)));return x*x*(3-2*x)},mix=(a,b,k)=>a+(b-a)*k;
// Seconds: the palm lands, the other hand finds the edge, the body goes, the visor is covered.
// `out` and `end` count from the first picture of the other side.
export const PASS={touch:.40,edge:.66,go:.70,cover:1.10,out:-.08,end:1.05};
export function makePassage(view,m){
 const u={field:{value:m.field},shut:{value:0},run:{value:0},ratio:{value:1.78},far:{value:0}};
 const skin=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({name:'Passage / skin',transparent:true,depthTest:false,depthWrite:false,uniforms:u,
  vertexShader:'varying vec2 q;void main(){q=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform sampler2D field;uniform float shut,run,ratio,far;varying vec2 q;
   void main(){
     vec2 p=q*vec2(ratio*.72,1.);p+=vec2(.05*sin(run*2.1),.04*sin(run*1.7+1.));float r=length(p),a=atan(p.y,p.x)*.15915;
     // The walls slide past: the farther out, the faster.
     float depth=log(max(r,.03))*.55-run*.42;
     vec3 slow=textureLod(field,vec2(a*2.+.2*sin(depth*2.),depth*.35),1.5).rgb,fine=textureLod(field,vec2(a*7.+slow.r*.3,depth*.9),.5).rgb,cord=textureLod(field,vec2(a*15.+slow.g*.6,depth*.22),.5).rgb;
     float hole=mix(2.6,-.55,shut),lip=r+.75*(slow.g-.5)+.22*(cord.r-.5)-hole,cover=smoothstep(.0,.16,lip);
     if(cover<.004)discard;
     float strand=pow(1.-abs(2.*cord.g-1.),2.),fold=.5+.5*sin(depth*12.+slow.r*21.+slow.b*9.+1.6*sin(a*6.2832+slow.g*6.)),body=(.22+.9*strand)*(.35+.9*fine.g)*(.30+.85*fold);
     float near=exp(-max(0.,lip)*2.6);
     vec3 c=mix(vec3(.0032,.0010,.0009),vec3(.105,.019,.013),body)*(.52+.95*near);
     c+=vec3(.42,.050,.018)*near*near*(.18+.55*fine.b)*(1.-.75*far)+vec3(.20,.21,.22)*near*near*far*.35;
     c+=vec3(.36,.27,.24)*pow(max(0.,.55*fold*strand+.62*fine.r),11.)*(.25+near);
     gl_FragColor=vec4(c,cover);
   }`}));
 skin.frustumCulled=false;skin.renderOrder=60;skin.visible=false;view.add(skin);
 const lamp=new T.PointLight(0xffb79a,0,2.4,1.6);lamp.position.set(.05,.20,-.55);view.add(lamp);
 let was=0;
 // `t` seconds since it began, `after` seconds on the other side or -1 while there is none.
 function step(t,dt,after,ratio){
   const events=[],at=x=>was<x&&t>=x&&after<0;if(t<=dt)was=0;u.ratio.value=ratio;
   for(const [n,x] of [['touch',PASS.touch],['edge',PASS.edge],['cover',PASS.cover]])if(at(x))events.push(n);was=t;
   const there=after>=0,go=ease(PASS.go,PASS.cover,t),out=there?ease(PASS.out,PASS.out+.55,after):0;
   u.shut.value=there?1-out:ease(PASS.go-.10,PASS.cover-.03,t);u.run.value+=dt*(there?1.1+1.6*(1-out):.35+3.1*go);u.far.value=there?1:0;skin.visible=u.shut.value>.002;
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
     const o=after,part=ease(.04,.40,o),down=ease(.42,.82,o),shake=.0025*(1-part)*(sin(o*61)+.6*sin(o*97));
     hands=[-1,1].map(s=>({x:s*(mix(.10,.31,part)+.10*down)+shake,y:mix(mix(.02,.07,part),-.66,down),z:mix(mix(-.52,-.50,part),-.36,down),rx:.30-.35*down,ry:-s*mix(.62,1.05,part),rz:s*(mix(.35,-.35,part)-.2*down),grip:mix(.02,.12,part)}));
     // He comes out bent, finds the floor with one foot, then the other.
     const foot=exp(-(((o-.34)/.11)**2)),next=exp(-(((o-.66)/.12)**2));stow=1-ease(.56,PASS.end,o);
     S.y=-.17*(1-ease(.05,.62,o))-.050*foot-.030*next;S.p=-.10*(1-ease(.10,.60,o))-.022*foot;S.r=.055*(1-ease(0,.5,o))-.028*foot+.020*next;S.x=.03*sin(min(1,o/.8)*PI);S.k=.45*(1-ease(0,.5,o))
   }
   return {hands,stow,strain:S,events,shut:u.shut.value}
 }
 function hide(){skin.visible=false;lamp.intensity=0;u.shut.value=0;was=0}
 function warm(){skin.visible=true;u.shut.value=.6;lamp.intensity=1}
 return {step,hide,warm,skin}
}
