// What the Seer's heavy gaze does to the deck. The line it cut holds the heat for a moment, then
// bursts upward along its whole length: a torn curtain of boiling blood and light, never a ball of fire.
import * as T from 'three';
import {device} from 'device';
import {floor} from 'terrain';
const V=T.Vector3,{exp,max,min}=Math;
const COLUMNS=device.handheld?52:112;
// Metres the curtain climbs and seconds it stands. The damage in tactics.js reads the same numbers.
export const RIFT={rise:4.3,stand:.30,reach:1.15,swell:.85};

export function makeRift(scene,m,clock,{roll:R,fling,coals,plume,burst,density}){
 const geo=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(2,1,1,8);quad.translate(0,.5,0);
 geo.index=quad.index;geo.setAttribute('position',quad.attributes.position);
 const lane=k=>new T.InstancedBufferAttribute(new Float32Array(COLUMNS*k),k).setUsage(T.DynamicDrawUsage);
 const root=lane(4),wild=lane(3);root.array.fill(-99);geo.setAttribute('root',root);geo.setAttribute('wild',wild);geo.instanceCount=COLUMNS;
 const curtain=new T.Mesh(geo,new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,premultipliedAlpha:true,
   uniforms:{time:clock,field:{value:m.field}},
   // root: foot and birth. wild: half width, height, seed.
   vertexShader:`attribute vec4 root;attribute vec3 wild;uniform float time;varying vec4 st;varying vec2 way;
    void main(){
      float t=time-root.w,live=step(0.,t)*step(t,1.25),y=position.y;
      // It leaves the cut at full speed and hangs for a moment before gravity takes it back.
      float up=(1.-exp(-t*13.))*(1.-.42*smoothstep(.34,1.2,t));
      vec3 eye=cameraPosition-root.xyz;vec3 side=normalize(vec3(eye.z,0.,-eye.x)+vec3(1e-5,0.,0.));
      float h=y*wild.y*up,wide=wild.x*(.62+.55*y+.35*t);
      // Every spurt leans its own way, more towards the top.
      vec2 lean=vec2(sin(wild.z*37.),cos(wild.z*53.))*y*y*(.30+.35*t);
      vec3 at=root.xyz+side*position.x*wide+vec3(lean.x,h-.06,lean.y);
      vec4 view=viewMatrix*vec4(at,1.);
      st=vec4(position.x,y,h,t);way=vec2(wild.z,smoothstep(.35,1.5,-view.z));
      gl_Position=projectionMatrix*view;
      if(live<.5)gl_Position=vec4(2.,2.,2.,1.);
    }`,
   fragmentShader:`uniform sampler2D field;varying vec4 st;varying vec2 way;
    void main(){
      float x=st.x,y=st.y,h=st.z,t=st.w,seed=way.x;
      // Matter runs upward in long, thin strings around a shaft of light.
      vec3 slow=texture2D(field,vec2(x*.16+seed,h*.052-t*.55+seed*3.)).rgb;
      vec3 fine=texture2D(field,vec2(x*.62+seed*5.+slow.r*.16,h*.105-t*1.05)).rgb;
      vec3 hair=texture2D(field,vec2(x*1.55+seed*7.+fine.r*.10,h*.16-t*1.7)).rgb;
      float bend=x+(slow.g-.5)*1.15*smoothstep(0.,.5,y)+(fine.b-.5)*.35;
      float ridge=1.-abs(2.*fine.g-1.),thread=1.-abs(2.*hair.r-1.);
      float edge=1.-smoothstep(.42,1.,abs(x)+(slow.g-.5)*.8),top=1.-smoothstep(.50,1.,y+(fine.r-.5)*.9+(slow.b-.5)*.6);
      float worn=.26+.62*smoothstep(.16,1.15,t),sheet=smoothstep(worn,worn+.16,.42*ridge+.30*thread+.42*slow.r*edge+.22*(1.-y)*(1.-t))*edge*top;
      float hot=exp(-t*3.4),shaft=exp(-bend*bend*mix(16.,7.,exp(-t*9.)))*top*smoothstep(.22,.62,ridge+.25*(1.-y));
      if(sheet+shaft*hot<.004)discard;
      // Blood carries the shape. The light runs inside it and dies from the top down.
      vec3 c=vec3(.040,.0018,.0012)*sheet;
      c+=vec3(.90,.032,.006)*sheet*(.15+.85*thread*thread)*(hot*(1.15-.55*y)+.05);
      c+=vec3(7.2,1.45,.26)*shaft*hot*hot*(1.1-.8*y)*(.35+.65*thread);
      c+=vec3(5.0,1.05,.20)*exp(-h*1.9)*edge*exp(-t*6.)*(.3+.7*fine.b);
      float cover=min(1.,sheet*(.80+.20*thread)+shaft*hot*.5)*(1.-smoothstep(.70,1.2,t));
      gl_FragColor=vec4(c*(1.-smoothstep(.8,1.22,t)),cover)*way.y;
    }`}));
 curtain.name='Seer / curtain';curtain.frustumCulled=false;curtain.renderOrder=7;curtain.visible=false;scene.add(curtain);

 const light={power:0,point:new V()},p=new V(),up=new V(0,1,0);let next=0,fresh=-99,owed=0;
 // One spurt of the line. The caller walks along it, so the curtain runs from one end to the other.
 function rise(at,rank){
   const i=next;next=(next+1)%COLUMNS;
   root.setXYZW(i,at.x,at.y,at.z,clock.value);wild.setXYZ(i,.52+.36*R(),RIFT.rise*(.62+.72*R()*R()+.12*R()),R()*9);
   for(const a of [root,wild])a.addUpdateRange(i*a.itemSize,a.itemSize),a.needsUpdate=true;
   if(clock.value-fresh>.05||!light.power)light.point.copy(at);else light.point.lerp(at,.35);
   light.power=1;fresh=clock.value;curtain.visible=true;
   owed+=density();p.set(at.x,at.y+.12,at.z);
   if(owed<1)return;owed%=1;
   const base=floor(at.x,at.z,at.y)+.01;
   for(let k=0;k<7;k++)fling(p,(R()-.5)*3.2,5+7.5*R(),(R()-.5)*3.2,.012+.026*R()*R(),.7+.7*R(),base);
   if(rank%2)burst(p,'fire',4,up);else coals(p,2,7.5);
   if(rank%3===0)plume(p,'dust',1.05+.5*R())
 }
 function settle(){
   const age=clock.value-fresh;light.power=age<.6?exp(-age*6):0;
   if(age>1.3)curtain.visible=false
 }
 function clear(){root.array.fill(-99);root.clearUpdateRanges();root.needsUpdate=true;light.power=0;fresh=-99;curtain.visible=false}
 return {rise,settle,clear,light}
}
