// The heart of a rift, and what two hands do to it. The tearing happens in the space of the gun, close
// to the eyes, so the gloves, the halves and the threads between them share one light and one camera.
import * as T from 'three';
import {plain} from 'props';
import {tissue,form,film} from 'hide';
import {relief} from 'surfaces';
const V=T.Vector3,{min,max,abs,sin,cos,hypot,exp,PI}=Math,R=Math.random;
// Where it gives way. The same line in both languages.
const SEAM=`float seam(vec2 p){return .085*sin(p.x*5.3+1.1)+.055*sin(p.y*6.1+p.x*3.)+.032*sin(p.x*17.+p.y*13.);}
`,seam=(y,z)=>.085*sin(y*5.3+1.1)+.055*sin(z*6.1+y*3)+.032*sin(y*17+z*13);
// The slope of `relief` from three taps: with screen derivatives of the height itself every block of four
// pixels gets one slope, and wet skin turns into little tiles. The taps stay a few texels apart, or a close
// look finds the steps between two bytes and the skin turns porous.
export const SLOPE=`vec3 slope(vec3 at,vec3 n,vec3 q){vec3 sx=dFdx(at),sy=dFdy(at),a=cross(sy,n),b=cross(n,sx);float d=dot(sx,a),h=relief(q);vec3 x=dFdx(q),y=dFdy(q);float k=max(1.,.007/max(length(x),1e-6)),l=max(1.,.007/max(length(y),1e-6));return normalize(abs(d)*n-sign(d)*((relief(q+x*k)-h)/k*a+(relief(q+y*l)-h)/l*b));}
`;
// A knot of muscle that hangs in the mouth of the wound. The organs it leaves are cut from the same cloth.
export function heartMesh(m,{squash=1.16,knots=1,tone=[1,1,1],cut=0,glow=.75}={}){
 const geo=new T.IcosahedronGeometry(1,knots===1?26:12),p=geo.attributes.position,n=geo.attributes.normal,v=new V(),a=new V(),b=new V(),c=new V(),rows=[];
 const ridge=v=>abs(sin(v.x*5.1*knots+2.2*sin(v.y*3.7))*cos(v.z*4.3*knots+1.7*sin(v.x*2.9))),lump=v=>.5+.5*sin(v.y*6+v.x*4)*sin(v.z*5-v.y*2);
 const skin=(d,out)=>{d.normalize();const r=.80+.21*lump(d)-.17*(1-ridge(d))**5+.018*sin(d.x*23+3*sin(d.y*17))*sin(d.z*19+d.y*11);return out.set(d.x*r,d.y*r*squash,d.z*r)};
 for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).normalize();rows.push(ridge(v)**.6,lump(v),0);
   // The slope comes from two neighbours on the surface, so no facet shows.
   const side=abs(v.y)<.9?new V(0,1,0):new V(1,0,0),x=side.cross(v).normalize(),y=new V().crossVectors(v,x);
   skin(v.clone(),c);skin(v.clone().addScaledVector(x,.012),a).sub(c);skin(v.clone().addScaledVector(y,.012),b).sub(c);a.cross(b).normalize();
   p.setXYZ(i,c.x,c.y,c.z);n.setXYZ(i,a.x,a.y,a.z)
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(rows,3));
 const beat={value:0},mat=new T.MeshStandardMaterial({color:new T.Color(...tone),vertexColors:true,roughness:.34,metalness:0});
 mat.onBeforeCompile=shader=>{
   shader.uniforms.beat=beat;shader.uniforms.grime={value:m.field};shader.uniforms.tissueSet=tissue();
   shader.vertexShader='varying vec3 raw,rawN;uniform float beat;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n raw=position;rawN=normal;transformed*=1.+.07*beat*sin(position.y*3.+position.x*2.);');
   shader.fragmentShader='varying vec3 raw,rawN;uniform float beat;uniform sampler2D grime;\n'+relief+form+film+`
     // The vessels that feed it: they stand on the muscle and fork over it.
     float vessel(vec3 q){float a=1.-abs(2.*texture2D(grime,q.xy*.42+q.z*.31).r-1.),b=1.-abs(2.*texture2D(grime,q.zy*.71+q.x*.4+.3).g-1.);return max(smoothstep(.86,.985,a),.6*smoothstep(.90,.99,b));}
     vec3 dents(vec3 n,vec3 P,vec3 at,vec2 rise,float side){vec3 x=dFdx(at),y=dFdy(at);float h=vessel(at),k=max(1.,.012/max(length(x),1e-6)),l=max(1.,.012/max(length(y),1e-6));
       return reliefAlong(n,P,rise+${cut?'.006':'.011'}*vec2((vessel(at+x*k)-h)/k,(vessel(at+y*l)-h)/l),side);}\n`+(cut?SEAM:'')+shader.fragmentShader
     .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+(cut?'if('+cut.toFixed(1)+'*(raw.x-seam(raw.yz))<0.)discard;':''))
     .replace('#include <color_fragment>',`vec3 f=texture2D(grime,raw.zy*2.1+raw.x*.4).rgb,own=diffuseColor.rgb;
      // Bundles of muscle that wind around it, and a film of fat where they do not work.
      vec3 X,Y,Z,wound=raw*.92+.05*sin(raw.yzx*4.1+raw.zxy*2.3);vec4 H=tissueForm(wound,normalize(rawN),X,Y,Z);
      float cleft=1.-smoothstep(.10,.52,vColor.r+.18*(f.g-.5)),fat=smoothstep(.50,.66,H.a*.6+vColor.g*.4)*(1.-cleft),vein=vessel(raw);
      vec3 climb=mix(vec3(.0018,.0095,0.),vec3(.0036,.0034,0.),fat)*(1.-.5*cleft)${cut?'*.7':''},px=dFdx(wound),py=dFdy(wound),run_=vec3(dot(X,climb),dot(Y,climb),dot(Z,climb));
      diffuseColor.rgb=${cut?'2.1*':''}mix(mix(vec3(.022,.0025,.0022),vec3(.135,.019,.014),smoothstep(.08,.80,H.g)),mix(vec3(.060,.019,.014),vec3(.165,.080,.058),smoothstep(.1,.8,H.r)),fat*.8)*own;
      vec3 wide=texture2D(grime,raw.xy*.63+raw.z*.47).rgb;diffuseColor.rgb=foul(diffuseColor.rgb*1.25,wide,f);float moist=.8*filmOf(wide,f,.25*cleft);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.040,.0040,.0085)*own,vein*.8);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.010,.001,.001),cleft*.85);`)
     .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=dents(normal,-vViewPosition,raw,vec2(dot(run_,px),dot(run_,py)),faceDirection);')
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(clamp(mix(.72,.60,fat)+.22*(f.b-.42)-.10*vein,.45,.85),.26,moist);')
     .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n material.specularColor*=mix(.45,1.,moist);')
     .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+='+(cut?.085:glow).toFixed(3)+'*vec3(1.5,.11,.024)*own*cleft*(.35+1.9*beat)*(.4+f.b);')
 };
 mat.customProgramCacheKey=()=>'heart-v8'+cut+glow;
 const mesh=new T.Mesh(geo,mat);mesh.name='Rift / heart';mesh.castShadow=mesh.receiveShadow=false;mesh.visible=false;mesh.frustumCulled=false;
 return {mesh,beat,skin}
}

// Bare bone that was inside something until a moment ago: grooves along it, brown stains, cracks, and meat that
// did not come off. `uv` holds metres around and along it.
export function boneMaterial(m){
 const mat=new T.MeshStandardMaterial({roughness:.86,metalness:0});mat.name='Rib';
 mat.onBeforeCompile=shader=>{
   shader.uniforms.grime={value:m.field};
   shader.vertexShader='varying vec3 raw;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n raw=vec3(uv,0.);');
   shader.fragmentShader='varying vec3 raw;uniform sampler2D grime;\n'+film+`
     vec3 longAt(vec3 q){return texture2D(grime,q.xy*vec2(1.9,.34)).rgb;}vec3 fineAt(vec3 q){return texture2D(grime,q.yx*vec2(2.3,3.3)+.3).rgb;}
     float clingOf(vec3 a,vec3 b,float y){return smoothstep(.50,.62,a.b*.45+b.g*.55+.26*exp(-fract(y*.1)*16.)-.03);}
     float relief(vec3 q){vec3 a=longAt(q),b=fineAt(q);return (.0055*a.g+.0025*b.r-.004*(1.-smoothstep(.0,.05,abs(a.r-.5)))+.0065*clingOf(a,b,q.y)*(.5+b.b))*smoothstep(.02,.40,fract(q.y*.1)*10.);}\n`+SLOPE+shader.fragmentShader
     .replace('#include <color_fragment>',`vec3 a=longAt(raw),b=fineAt(raw);float crack=1.-smoothstep(.0,.05,abs(a.r-.5)),cling=clingOf(a,b,raw.y);
      diffuseColor.rgb=mix(vec3(.128,.098,.064),vec3(.030,.019,.012),smoothstep(.34,.66,a.g*.6+b.r*.4))*(1.-.72*crack)*(.55+.8*b.b);
      diffuseColor.rgb=mix(diffuseColor.rgb,foul(vec3(.072,.018,.013),a,b),.95*cling);float moist=cling*filmOf(a,b,.1);`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(.92,.74,cling),.34,moist);')
     .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n material.specularColor*=mix(.40,1.,moist);')
     .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=slope(-vViewPosition,normal,raw);')
 };
 mat.customProgramCacheKey=()=>'rib-v2';return mat
}

const ease=(a,b,t)=>{const x=min(1,max(0,(t-a)/(b-a)));return x*x*(3-2*x)},mix=(a,b,k)=>a+(b-a)*k;
// Seconds of the tearing: first fist, second fist, four heaves, the moment it comes apart, the moment
// the hands let go of the halves, the end. Between two heaves it slips back a little.
export const RIP={first:.42,second:.80,pull:1.08,heaves:[1.08,1.46,1.86,2.14],apart:2.42,drop:2.74,end:3.25};
const HOLD=[.045,.115,.20],LEAD=[1,-1,.35,0];
// A value that is pulled to its goal and swings past it. This is what makes the arms look like arms.
const spring=(w,z)=>{const o={x:0,v:0,to(goal,dt){for(let n=Math.ceil(dt*180),h=dt/n;n>0;n--){o.v+=h*(w*w*(goal-o.x)-2*z*w*o.v);o.x+=h*o.v}return o.x},set(x){o.x=x;o.v=0}};return o};
export function makeRip(view,m){
 const lamp=new T.PointLight(0xffb08c,0,3,1.6);lamp.position.set(.10,.34,-.30);view.add(lamp);
 const root=new T.Group();root.name='Rip';root.visible=false;view.add(root);
 const meat=new T.MeshStandardMaterial({vertexColors:true,roughness:.66,metalness:0,side:T.DoubleSide}),wet=plain(m,0x4a0a07,.44,{bump:.0006,name:'Strand'});meat.name='Rip / inside';
 // Torn muscle: bundles that run out from the middle, frayed and wet.
 meat.onBeforeCompile=shader=>{shader.uniforms.grime={value:m.field};
  shader.vertexShader='varying vec3 raw;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n raw=position;');
  shader.fragmentShader='varying vec3 raw;uniform sampler2D grime;\n'+`float relief(vec3 p){float q=atan(p.z,p.y),far=length(p.yz);float wide=texture2D(grime,vec2(q*.95+.12*sin(far*9.),far*.24)).g,fine=texture2D(grime,vec2(q*3.8+texture2D(grime,vec2(q*.95+.12*sin(far*9.),far*.24)).r*.3,far*.55)).r;vec3 clot=texture2D(grime,p.yz*.9).rgb;
     return (.011*pow(1.-abs(2.*wide-1.),1.6)+.0038*(1.-abs(2.*fine-1.)))*(1.-.6*smoothstep(.44,.60,clot.r*.6+clot.b*.4));}\n`+SLOPE+shader.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
     float q=atan(raw.z,raw.y),far=length(raw.yz);vec3 wide=texture2D(grime,vec2(q*.95+.12*sin(far*9.),far*.24)).rgb,fine=texture2D(grime,vec2(q*3.8+wide.r*.3,far*.55)).rgb,clot=texture2D(grime,raw.yz*.9).rgb;
     float strand=pow(1.-abs(2.*wide.g-1.),1.6),thread=1.-abs(2.*fine.r-1.),blood=smoothstep(.44,.60,clot.r*.6+clot.b*.4);
     diffuseColor.rgb*=.30+1.05*strand*(.45+.8*thread);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.0016,.0012),.8*blood);`)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(.62+.3*fine.b,.40,blood);')
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=slope(-vViewPosition,normal,raw);')};
 meat.customProgramCacheKey=()=>'torn-v3';
 const halves=[-1,1].map(s=>{
   const g=new T.Group(),skin=heartMesh(m,{cut:s}),p=[],c=[],index=[],a=new V(),d=new V(),rings=16,n=56;skin.mesh.visible=true;g.add(skin.mesh);
   // The torn face: fibres that run outwards and two chambers that the blood left.
   for(let i=0;i<=rings;i++)for(let j=0;j<=n;j++){
     const t=i/rings,q=j/n*2*PI;skin.skin(d.set(0,cos(q),sin(q)),a);const y=a.y*t*.985,z=a.z*t*.985;
     const hole=max(exp(-((y-.30)**2+(z-.14)**2)*15),.9*exp(-((y+.26)**2+(z+.16)**2)*20)),fibre=.5+.5*sin(q*23+3*sin(t*9+q*3)),rag=.5+.5*sin(q*61+t*17);
     p.push(seam(y,z)+s*(.012+.40*hole+.035*fibre*t*(1-t)*4-.05*rag*t**6),y,z);
     const vein=.5+.5*sin(q*137+t*31+4*sin(t*23)),k=(.16+.52*fibre*t+.22*rag+.28*vein*t)*(1-min(1,1.25*hole))**1.5*(1-.45*t**9),fat=max(0,t-.80)*4*vein;c.push(.34*k+.10*fat+.006,.030*k+.075*fat,.022*k+.045*fat)
   }
   for(let i=0;i<rings;i++)for(let j=0;j<n;j++){const o=i*(n+1)+j;index.push(o,o+1,o+n+1,o+1,o+n+2,o+n+1)}
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('color',new T.Float32BufferAttribute(c,3));geo.setIndex(index);geo.computeVertexNormals();
   const face=new T.Mesh(geo,meat);face.frustumCulled=false;g.add(face);root.add(g);return {g,s,beat:skin.beat,v:new V(),w:new V(),was:new V()}
 });
 const thread=new T.CylinderGeometry(1,1,1,7,8,true);{const q=thread.attributes.position;for(let i=0;i<q.count;i++){const y=q.getY(i),k=.42+2.5*y*y+.12*sin(y*31);q.setX(i,q.getX(i)*k);q.setZ(i,q.getZ(i)*k)}thread.computeVertexNormals()}
 const cords=Array.from({length:30},(_,i)=>{
   const a=i*2.4,r=.18+.62*((i*.618)%1),y=r*cos(a)*1.1,z=r*sin(a)*.92,mesh=new T.Mesh(thread,wet);mesh.frustumCulled=false;mesh.visible=false;root.add(mesh);
   return {mesh,y,z,y2:y+.16*sin(i*5.1),z2:z+.16*cos(i*3.7),r:.014+.034*((i*.37)%1),snap:.20+.86*((i*.754)%1),gone:false}
 });
 const DROPS=440,drops=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),wet,DROPS),live=[];drops.frustumCulled=false;drops.count=0;drops.visible=false;view.add(drops);
 // Jets. Each is a rope of points that left one after another, drawn as a ribbon that faces the eye. It
 // keeps its volume while it is young, then thins, tears and falls apart.
 const JETS=34,LINKS=40,AGE=.80,jets=Array.from({length:JETS},(_,k)=>({k,nodes:[],left:0,all:1,at:new V(),dir:new V(),speed:0,w:.01,host:null,count:0})),at_=new Float32Array(JETS*LINKS*6),q_=new Float32Array(JETS*LINKS*6),s_=new Float32Array(JETS*LINKS*6),index=[];
 for(let j=0;j<JETS;j++)for(let i=0;i<LINKS-1;i++){const o=(j*LINKS+i)*2;index.push(o,o+1,o+2,o+1,o+3,o+2)}
 const flow=new T.BufferGeometry();flow.setAttribute('position',new T.BufferAttribute(at_,3).setUsage(T.DynamicDrawUsage));flow.setAttribute('q',new T.BufferAttribute(q_,3).setUsage(T.DynamicDrawUsage));flow.setAttribute('side',new T.BufferAttribute(s_,3).setUsage(T.DynamicDrawUsage));flow.setIndex(index);
 const glow={value:0},stream=new T.Mesh(flow,new T.ShaderMaterial({name:'Rip / jet',side:T.DoubleSide,uniforms:{field:{value:m.field},glow},
  vertexShader:'attribute vec3 q,side;varying vec3 k,across,eye;void main(){k=q;vec4 at=modelViewMatrix*vec4(position,1.);across=side;eye=-at.xyz;gl_Position=projectionMatrix*at;}',
  fragmentShader:`uniform sampler2D field;uniform float glow;varying vec3 k,across,eye;
   void main(){
     vec3 a=texture2D(field,vec2(.37,k.y*.043)).rgb,b=texture2D(field,vec2(k.x*.06+.11,k.y*.117)).rgb;
     // It leaves as a rope, narrows between beads, and the beads part.
     vec3 d=texture2D(field,vec2(k.x*.021+k.y*.31,k.y*.029+.6)).rgb;float old=smoothstep(.03,.42,k.z),neck=smoothstep(.43,.60,a.g*.35+d.r*.65),wide=mix(.66+1.2*(b.g-.5)+.7*(d.b-.5),neck*1.1-.35*k.z,old);
     float x=k.x/max(.02,wide);if(abs(x)>1.||wide<.10)discard;
     float h=sqrt(1.-x*x);vec3 e=normalize(eye),s=normalize(across),n=normalize(s*(x+1.5*(b.b-.5))+e*(h+.10)+cross(s,e)*2.4*(d.g-.5));
     float up=max(0.,dot(n,normalize(vec3(.22,.85,.48)))),red=.5+.5*dot(n,normalize(vec3(-.2,.1,-1.)));
     vec3 c=vec3(.020,.0006,.0005)+vec3(.150,.0034,.0020)*up*(.25+.75*h)+vec3(.09,.003,.0015)*red*(1.-h);
     c+=vec3(.80,.50,.42)*pow(max(0.,dot(n,normalize(vec3(.15,.55,.82)))),52.)*smoothstep(.40,.66,d.r)+vec3(.10,.035,.028)*pow(max(0.,dot(n,normalize(vec3(-.55,.62,.56)))),18.);
     gl_FragColor=vec4(c*(.3+glow),1.);
   }`}));stream.name='Rip / jets';stream.frustumCulled=false;stream.visible=false;view.add(stream);
 const mat=new T.Matrix4(),quat=new T.Quaternion(),scale=new V(),A=new V(),B=new V(),D=new V(),E=new V(),UP=new V(0,1,0),centre=new V();
 function jet(at,dir,speed,w,seconds,host=null){
   const j=jets.find(j=>!j.nodes.length&&j.left<=0)||jets.reduce((a,b)=>a.left<b.left?a:b);
   j.nodes.length=0;j.at.copy(at);j.dir.copy(dir).normalize();j.speed=speed;j.w=w;j.left=j.all=seconds;j.host=host;j.count=R()*90;return j
 }
 // From a point on the torn edge of one half: `a` runs around it, 0 at the top.
 function rim(h,a,out){skin_(a,out);out.x=seam(out.y,out.z);return out}
 const skin_=(a,out)=>out.set(0,cos(a)*.90,sin(a)*.72);
 function bleed(h,a,dir,speed,w,seconds){return jet(rim(h,a,E),dir,speed,w,seconds,halves[h])}
 function pour(dt){
   let any=false;
   for(const j of jets){
     for(const o of j.nodes){o.t+=dt;o.v.y-=5.2*dt;o.p.addScaledVector(o.v,dt)}
     while(j.nodes.length&&(j.nodes[0].t>AGE||j.nodes.length>=LINKS))j.nodes.shift();
     if(j.left>0){
       j.left-=dt;const k=max(0,j.left/j.all),beat=.72+.28*sin(j.count*.55);A.copy(j.at);if(j.host)j.host.g.localToWorld(A);
       j.count++;const v=j.speed*(.35+.65*Math.sqrt(k))*beat;
       j.nodes.push({p:A.clone(),v:new V(j.dir.x*v+.055*sin(j.count*.31)+.03*sin(j.count*.83),j.dir.y*v+.05*sin(j.count*.27+2),j.dir.z*v+.045*sin(j.count*.37+4)),t:0,w:j.w*(.45+.55*k)*(.75+.35*sin(j.count*.71)**2+.2*R()),n:j.count})
     }
     if(j.left>0&&dt)for(let i=R()<.55?2:1;i>0&&live.length<DROPS;i--){const o=j.nodes[j.nodes.length-1];live.push({p:o.p.clone(),v:o.v.clone().multiplyScalar(.75+.5*R()).add(D.set(R()-.5,R()-.5,R()-.5).multiplyScalar(.16+.22*j.speed)),r:j.w*(.16+.62*R()**2.2),t:.25*R()})}
     const base=j.k*LINKS*2,n=j.nodes.length;any||=n>1;
     for(let i=0;i<LINKS;i++){
       const o=j.nodes[min(i,n-1)],b=(base+i*2)*3;if(!o||n<2){at_.fill(0,b,b+6);continue}
       const p=j.nodes[max(0,min(i,n-1)-1)].p,q=j.nodes[min(n-1,i+1)].p;D.subVectors(q,p).cross(o.p);const l=D.length();
       const w=i>=n?0:o.w*2.1*(.50+.80*min(1,o.t*5))*(1-.35*o.t/AGE)*min(1,max(0,(-o.p.z-.16)*4.5));D.multiplyScalar(l>1e-7?w/l:0);
       at_[b]=o.p.x-D.x;at_[b+1]=o.p.y-D.y;at_[b+2]=o.p.z-D.z;at_[b+3]=o.p.x+D.x;at_[b+4]=o.p.y+D.y;at_[b+5]=o.p.z+D.z;if(l>1e-7&&w>0){D.normalize();for(const c of [0,3]){s_[b+c]=D.x;s_[b+c+1]=D.y;s_[b+c+2]=D.z}}
       q_[b]=-1;q_[b+3]=1;q_[b+1]=q_[b+4]=o.n;q_[b+2]=q_[b+5]=o.t/AGE
     }
   }
   stream.visible=any;if(any)for(const k in flow.attributes)flow.attributes[k].needsUpdate=true
 }
 function spray(at,n,speed,dir,wide=1){
   for(let i=0;i<n&&live.length<DROPS;i++)live.push({p:at.clone().add(D.set(R()-.5,R()-.5,R()-.5).multiplyScalar(.12)),v:new V(dir.x*speed*(.4+R())+(R()-.5)*speed*wide,dir.y*speed*(.4+R())+(R()-.3)*speed*wide*.8,dir.z*speed*(.4+R())+(R()-.4)*speed*wide*.6),r:.0014+.0060*R()**3.6,t:0})
 }
 function rain(dt){
   for(let i=live.length-1;i>=0;i--){const o=live[i];o.t+=dt;o.v.y-=4.9*dt;o.p.addScaledVector(o.v,dt);if(o.t>1.1||o.p.y<-.9||o.p.z>-.03)live.splice(i,1)}
   live.forEach((o,i)=>{const l=o.v.length();quat.setFromUnitVectors(UP,D.copy(o.v).divideScalar(l||1));drops.setMatrixAt(i,mat.compose(o.p,quat,scale.set(o.r,o.r*(1+min(3,l*1.1)),o.r)))});
   drops.count=live.length;drops.visible=live.length>0;drops.instanceMatrix.needsUpdate=true
 }
 const gapS=spring(27,.46),tilt=spring(15,.42),body={x:spring(12,.45),y:spring(11,.55),z:spring(13,.42),p:spring(12,.45),r:spring(11,.40)},strain={x:0,y:0,z:0,p:0,r:0,k:0};
 const arms=[-1,1].map(()=>Object.fromEntries(['x','y','z','rx','ry','rz','grip'].map(k=>[k,spring(k==='grip'?26:44,.72)])));
 let was=0,beatAt=0;
 function begin(){for(const o of [gapS,tilt,...Object.values(body)])o.set(0);for(const j of jets){j.nodes.length=0;j.left=0}live.length=0;beatAt=0}
 // One frame at `t`. `from` is where the heart was seen when the hands went for it. Answers with the two
 // hands, how far the gun is out of sight, what the effort does to the head, and what happened since.
 function step(t,dt,from){
   const events=[],at=x=>was<x&&t>=x,start=t<=dt;if(start){was=0;begin()}
   const {first,second,heaves,apart,drop}=RIP;
   // How hard he pulls, and to which side he throws himself.
   let goal=0,lead=0,push=0;
   for(let i=0;i<4;i++)if(t>=heaves[i]){
     const u=t-heaves[i],last=i===3;lead=LEAD[i]*(1-ease(.20,.42,u));push=last?1:.55+.15*i;
     goal=last?mix(HOLD[2]*.9,.40,ease(0,apart-heaves[3],u)**1.5):HOLD[i]*(1-.30*ease(.14,.36,u));push*=1-(last?0:.45*ease(.16,.36,u))
   }
   if(t>=apart)goal=.55;const sep=max(0,gapS.to(goal,dt)),free=t>=drop,effort=t<heaves[0]?.35*ease(second,heaves[0],t):t<apart?push:max(0,1-(t-apart)*2.2);
   tilt.to(lead,dt);
   // The head: it draws back before a blow, goes in with it, sinks and twists while he pulls.
   for(const [x,s] of [[first,1],[second,-1]])if(at(x-.03)){body.z.v+=2.3;body.p.v-=.95;body.r.v+=.85*s;body.x.v-=.7*s}
   heaves.forEach((x,i)=>{if(at(x)){body.z.v-=.9+.3*i;body.r.v+=[-1.15,1.25,-.9,.5][i];body.p.v-=.35;body.x.v+=[.45,-.5,.3,0][i]}});
   if(at(apart)){body.z.v-=3.4;body.p.v+=1.9;body.r.v+=1.3}
   const cock=(ease(first-.34,first-.10,t)-ease(first-.08,first,t))+(ease(second-.26,second-.09,t)-ease(second-.07,second,t));
   strain.z=body.z.to(-.075*cock-.10*effort*(t<apart?1:0),dt);strain.y=body.y.to(-.085*effort,dt);strain.x=body.x.to(-.045*tilt.x,dt);
   strain.p=body.p.to(-.035*effort+.02*cock,dt);strain.r=body.r.to(-.055*tilt.x,dt);strain.k=t<first?.2*cock:t<second?.35:t<apart?.45+.55*effort:max(0,1-(t-apart)*1.6);
   centre.set(0,0,-.84);if(from)centre.lerp(from,1-ease(.02,.38,t));
   // It hangs in the wound, not on the helmet: when the head moves, it does not follow all the way.
   centre.x-=.55*strain.x-.05*strain.r;centre.y-=.55*strain.y+.45*strain.p;centre.z-=-.5*strain.z;
   root.visible=t<drop+.75;root.position.copy(centre);
   const stab=x=>t<x?0:exp(-(t-x)*8)*sin((t-x)*31),shiver=(t<apart?effort:0)*(sin(t*67)+.6*sin(t*109)+.5*sin(t*41))*.0042;
   const jolt=stab(first)+stab(second);root.rotation.set(.09*jolt-.13*effort*(t<apart?1:0),.17*stab(first)-.17*stab(second)+shiver*2+.16*tilt.x,.05*jolt+shiver*3-strain.r*.6-.13*tilt.x);
   root.position.x+=.02*stab(first)-.02*stab(second)+shiver+.035*tilt.x;root.position.z-=.04*jolt;root.position.y-=.02*effort;
   const beat=t<first?.5:min(1.6,.6+1.0*abs(sin(t*(9+3*effort))))*(1-ease(heaves[3],apart,t));
   const S=mix(from?.52:.46,.375,ease(.05,.40,t))*(1-.07*(t<apart?effort:0));lamp.intensity=1.15*ease(.05,.3,t)*(1-ease(drop+.05,RIP.end,t))*(.85+.25*beat)*(1-.55*ease(heaves[3],apart,t));root.scale.setScalar(S);glow.value=lamp.intensity*.62;
   for(const h of halves){
     h.beat.value=beat;
     if(!free){
       h.was.copy(h.g.position);h.g.position.set(h.s*sep/S,-.25*sep-.35*max(0,sep-.4),.35*sep);h.g.rotation.set(.3*sep,h.s*2.1*sep,h.s*-.8*sep);
       if(dt)h.v.subVectors(h.g.position,h.was).divideScalar(dt).multiplyScalar(.5);h.w.set(1.5*R(),-h.s*1.2,-h.s*(1.5+2*R()))
     }else{h.v.y-=15*dt;h.g.position.addScaledVector(h.v,dt);h.g.rotation.x+=h.w.x*dt;h.g.rotation.y+=h.w.y*dt;h.g.rotation.z+=h.w.z*dt}
   }
   root.updateMatrixWorld(true);
   for(const c of cords){
     if(start)c.gone=false;c.mesh.visible=false;if(c.gone||sep<=.002)continue;
     halves[0].g.localToWorld(A.set(seam(c.y,c.z),c.y,c.z));halves[1].g.localToWorld(B.set(seam(c.y2,c.z2),c.y2,c.z2));root.worldToLocal(A);root.worldToLocal(B);
     const l=A.distanceTo(B);if(l>c.snap*1.75||t>=apart){c.gone=true;root.localToWorld(D.copy(A).lerp(B,.5));spray(D.clone(),6,.55,UP);continue}
     c.mesh.visible=true;c.mesh.position.copy(A).lerp(B,.5);c.mesh.quaternion.setFromUnitVectors(UP,D.subVectors(B,A).divideScalar(l||1));const w=c.r*(1/(1+2.2*l));c.mesh.scale.set(w,l,w)
   }
   // What comes out of it. A fist opens it, a heave makes it spout, and between two heaves it pumps.
   for(const [x,s,n] of [[first,1,34],[second,-1,40]])if(at(x)){
     events.push('stab');A.copy(centre).add(D.set(s*.10,.02,.24));spray(A.clone(),n,1.25,B.set(s*.35,.45,.5));
     jet(A,B.set(s*.9,.9,.55),1.65,.0060,.30);jet(A,B.set(-s*.25,1.0,.65),1.35,.0045,.26);jet(A,B.set(s*.55,.25,.8),1.05,.0065,.34);jet(A,B.set(s*.3,1.1,.3),1.5,.0035,.22);
     jet(A.add(D.set(s*.02,-.05,.02)),B.set(s*.10,-.5,.35),.26,.0095,heaves[0]-x+.5);jet(A.add(D.set(-s*.018,.01,0)),B.set(-s*.05,-.5,.3),.22,.0065,heaves[0]-x+.4)
   }
   heaves.forEach((x,i)=>{if(at(x)){
     events.push('rip'+i);A.copy(centre).add(D.set(0,.14,.16));spray(A,26+10*i,.95+.1*i,B.set(0,.75,.4),1.5);
     for(let k=0;k<5+i;k++){const h=k%2,a=(k-2.2)*.52+.3*(R()-.5);bleed(h,a,B.set((h?1:-1)*(.25+.75*R())+.3*LEAD[i],.75+.5*R(),.25+.55*R()),1.15+.35*i+.6*R(),.0030+.0045*R(),.26+.10*i)}
     for(let k=0;k<4;k++)bleed(k%2,1.9+.45*k+.4*R(),B.set((k%2?1:-1)*(.05+.2*R()),-.4,.35),.18+.12*R(),.0050+.0045*R()+.001*i,.62)
   }});
   if(t>first&&t<apart&&(beatAt-=dt)<=0){beatAt=.17-.05*effort;const h=R()<.5?0:1;bleed(h,(R()-.5)*2.2,B.set((h?1:-1)*(.2+.5*R()),.6+.4*R(),.5),.75+.5*effort,.0042,.13)}
   if(at(apart)){
     events.push('apart');spray(centre.clone(),120,1.9,B.set(0,.35,.35),2.1);
     for(let k=0;k<20;k++){const h=k%2;bleed(h,k*.33-3.1,B.set((h?-1:1)*(.3+.9*R()),.35+.95*R(),.35+.7*R()),1.1+1.5*R(),.0040+.0070*R(),.22+.3*R())}
   }
   if(t>apart&&t<drop&&R()<dt*46){const h=R()<.5?0:1;bleed(h,2.3+.9*(R()-.5),B.set((h?-1:1)*.25,-.5,.2),.3,.0075,.30)}
   if(t>heaves[0]&&t<drop&&R()<dt*70)spray(centre.clone().add(D.set((R()-.5)*sep*1.6,-.18,.12)),2,.35,B.set(0,-.3,.2));
   rain(dt);pour(dt);if(at(RIP.end))events.push('end');was=t;
   // The hands. Low and back, drawn, driven in, then apart, opened and away. They follow a little late
   // and overshoot, each in its own time.
   const u=t+.030,hands=[-1,1].map((s,i)=>{
     const hit=s>0?first:second,up=ease(hit-.34,hit-.09,u),inn=u<hit-.07?0:min(1,(u-hit+.07)/.07)**2,away=ease(drop,drop+.46,t),own=1+.55*s*tilt.x,pull=max(0,sep*(t<apart?own:1)),dig=t<apart?effort:0;
     let x=mix(mix(.40,.33,up),.095,inn)+pull,y=mix(mix(-.52,-.09,up),s>0?-.05:.015,inn)-.14*pull-.12*max(0,pull-.35),z=mix(mix(.46,.54,up),.16,inn)+.24*pull-.02*dig;
     z-=.035*stab(hit);x+=shiver*s*1.6;y+=shiver*.9+.018*tilt.x*s;
     x+=.30*away;y-=.80*away;z+=.22*away;const open=ease(drop-.05,drop+.10,t);
     const goal={x:s*x,y,z,rx:-.25+.55*(1-inn)*up-.5*away-.10*dig,ry:-s*(1.04-.25*inn)+s*(.9*pull),rz:s*(.55*inn-1.5*pull-.3)-.10*tilt.x,grip:.12+.42*inn+.18*dig-.5*open},o=arms[i],out={};
     for(const k in goal){if(start)o[k].set(goal[k]);out[k]=o[k].to(goal[k],dt)}
     out.x+=centre.x;out.y+=centre.y;out.z+=centre.z;return out
   });
   return {hands,strain,stow:ease(0,.26,t)*(1-ease(drop+.16,RIP.end,t)),events}
 }
 function hide(){root.visible=false;lamp.intensity=0;begin();drops.count=0;drops.visible=stream.visible=false;was=0}
 // One picture with everything in it, behind the loading screen, so the first heart costs what the others do.
 function warm(){const at=new V(0,0,-.8);root.visible=true;root.position.copy(at);root.scale.setScalar(.3);lamp.intensity=1;cords[0].mesh.visible=true;cords[0].mesh.scale.set(.02,.3,.02);jet(at,UP,.6,.01,.3);for(let i=0;i<8;i++)pour(1/60);spray(at,12,.5,UP);rain(1/60)}
 return {step,hide,warm,root,drops}
}
