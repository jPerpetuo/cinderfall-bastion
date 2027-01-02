// Where the creatures breed. A weaver spins: cables from the beams, sheets in the corners, and round everybody
// she caught a cocoon that still has shoulders and feet. In the middle of each heap lie the eggs the food is for.
// Nothing grows here by itself. Every piece was carried in, wrapped and hung up by something.
import * as T from 'three';
import {tube,pack} from 'props';
import {relief} from 'surfaces';
const {PI,min,max,abs,sin,cos,hypot,round,floor,exp,sqrt}=Math,TAU=2*PI,V=T.Vector3,smooth=(a,b,v)=>{v=max(0,min(1,(v-a)/(b-a)));return v*v*(3-2*v)};

// Red: threads that run one way, for whatever is wound. Green: threads that cross, for what hangs in between.
function threads(R){
 const n=1024,c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,n,n);x.globalCompositeOperation='lighter';x.lineCap='round';
 const line=(a,b,p,q,bow,w,ink)=>{x.strokeStyle=ink;x.lineWidth=w;const l=hypot(p-a,q-b)||1,u=(a+p)/2-(q-b)/l*bow,v=(b+q)/2+(p-a)/l*bow;for(const i of [-n,0,n])for(const j of [-n,0,n]){if(max(a,p,u)+i<0||min(a,p,u)+i>n||max(b,q,v)+j<0||min(b,q,v)+j>n)continue;x.beginPath();x.moveTo(a+i,b+j);x.quadraticCurveTo(u+i,v+j,p+i,q+j);x.stroke()}};
 for(let i=0;i<520;i++){const a=R()*n,b=R()*n,l=300+800*R(),t=(R()-.5)*.34;line(a,b,a+sin(t)*l,b+cos(t)*l,(R()-.5)*70,.8+3.4*R()**3,'rgba(255,0,0,'+(.10+.36*R())+')')}
 for(let i=0;i<430;i++){const a=R()*n,b=R()*n,l=90+620*R()**1.6,t=R()*TAU;line(a,b,a+sin(t)*l,b+cos(t)*l,(R()-.5)*l*.22,.7+2.6*R()**4,'rgba(0,255,0,'+(.16+.55*R())+')')}
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;t.colorSpace=T.NoColorSpace;return t
}

// The colour of a corner: shade, blood, and for sheets how dense they are.
export function silks(m,R){
 const weft={value:threads(R)},field={value:m.field},out={};
 const wound=new T.MeshStandardMaterial({color:0x938b7a,roughness:.82,metalness:0,vertexColors:true,side:T.DoubleSide});wound.name='Silk';
 wound.onBeforeCompile=s=>{
   Object.assign(s.uniforms,{weft,grimeField:field});
   s.vertexShader='varying vec2 vTurn;varying vec3 vAt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTurn=uv;\n#ifdef USE_INSTANCING\nvAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nvAt=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif');
   s.fragmentShader='varying vec2 vTurn;varying vec3 vAt;uniform sampler2D weft,grimeField;\n'+relief+s.fragmentShader
    .replace('#include <color_fragment>',`
     // Two layers wound across each other, and single threads on top of both.
     float a=texture2D(weft,vec2(vTurn.x*.86+vTurn.y*.52,vTurn.y*.86-vTurn.x*.52)*.95).r,b=texture2D(weft,vec2(vTurn.x*.90-vTurn.y*.44,vTurn.y*.90+vTurn.x*.44)*1.27+.37).r,c=texture2D(weft,vTurn*.61+.13).g;
     float web=max(a,b*.92)*.72+c*.5;vec3 broad=texture2D(grimeField,vAt.xz*.31+vAt.y*.23).rgb,fine=texture2D(grimeField,vAt.zy*1.3+vAt.x*.7).rgb;
     float dust=smoothstep(.42,.66,broad.r*.6+fine.g*.4),soak=smoothstep(.22,.86,vColor.g*(.45+.8*broad.b+.5*fine.r)+.25*(web-.5)*vColor.g);
     diffuseColor.rgb*=vColor.r*(.30+1.05*web)*mix(vec3(1.),vec3(.40,.33,.26),dust*.85);
     diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.050,.015,.009),vec3(.019,.0026,.0018),soak)*(.75+.5*web),min(1.,soak*1.35));`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness-.16*web,.58,soak*.7);')
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=reliefNormal(normal,-vViewPosition,web*.0085*(1.-.75*soak)*(1.-smoothstep(6.,18.,length(vViewPosition))),faceDirection);');
 };wound.customProgramCacheKey=()=>'silk-v3';out.silk=wound;
 const sheet=new T.MeshStandardMaterial({color:0x8c8576,roughness:.9,metalness:0,vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});sheet.name='Gauze';
 sheet.onBeforeCompile=s=>{
   Object.assign(s.uniforms,{weft,grimeField:field});
   s.vertexShader='varying vec2 vTurn;varying vec3 vAt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTurn=uv;vAt=(modelMatrix*vec4(transformed,1.)).xyz;');
   s.fragmentShader='varying vec2 vTurn;varying vec3 vAt;uniform sampler2D weft,grimeField;\n'+s.fragmentShader
    .replace('#include <color_fragment>',`
     float a=texture2D(weft,vTurn*.72).g,b=texture2D(weft,vec2(vTurn.y,-vTurn.x)*1.45+.31).g,c=texture2D(weft,vTurn*.33+.6).g;
     vec3 broad=texture2D(grimeField,vTurn*.23+vAt.y*.05).rgb;float web=max(a,max(b*.85,c)),thick=vColor.b*(.55+.9*broad.g);
     // Thin places are only threads. Where it is dense the gaps between them close.
     diffuseColor.a*=clamp(smoothstep(.62-.60*thick,1.02-.55*thick,web+.34*thick)*min(1.,thick*2.4),0.,.97);if(diffuseColor.a<.01)discard;
     diffuseColor.rgb*=vColor.r*(.42+.85*web)*mix(vec3(1.),vec3(.50,.42,.33),smoothstep(.45,.62,broad.r)*.7);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.008,.005),smoothstep(.35,.75,vColor.g*(.5+broad.b)));`)
    // Light comes through it: both sides are lit as if they looked halfway at the eye.
    .replace('#include <normal_fragment_maps>','normal=normalize(mix(normal,normalize(vViewPosition),.45));')
 };sheet.customProgramCacheKey=()=>'gauze-v1';out.gauze=sheet;
 const egg=new T.MeshStandardMaterial({color:0x86765a,roughness:.34,metalness:0,side:T.DoubleSide});egg.name='Egg';
 egg.onBeforeCompile=s=>{
   s.uniforms.grimeField=field;
   s.vertexShader='varying vec3 vIn;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvIn=position;\n#ifdef USE_INSTANCING\nvIn+=fract(instanceMatrix[3].xyz*.37)*3.;\n#endif');
   s.fragmentShader='varying vec3 vIn;uniform sampler2D grimeField;\n'+relief+s.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
     // Skin stretched over something dark. Towards the rim one only looks through the skin.
     vec3 a=texture2D(grimeField,vIn.xy*.35+vIn.z*.21).rgb,b=texture2D(grimeField,vIn.zy*1.1+vIn.x*.6).rgb;float rim=1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),vein=1.-smoothstep(.0,.030,abs(a.g*.7+b.r*.3-.5));
     diffuseColor.rgb*=mix(.16+.34*a.r,1.05,smoothstep(.25,.85,rim+.25*(a.b-.5)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.070,.014,.009),vein*.62*(1.-.5*rim));
     diffuseColor.rgb*=.75+.5*b.g;`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(roughness+.35*(b.b-.5),.2,1.);')
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=reliefNormal(normal,-vViewPosition,(vein*.0022+b.g*.0016)*(1.-smoothstep(5.,14.,length(vViewPosition))),faceDirection);')
 };egg.customProgramCacheKey=()=>'egg-v1';out.egg=egg;
 return out
}

// One closed skin: rings along y, `skin(s,a)` gives x, y, z. Its seam is sewn so it cannot be seen.
function body(rings,sides,skin,tone,cut=null){
 const p=[],c=[],u=[],idx=[];let long=0,last=null;
 for(let i=0;i<=rings;i++){const mid=skin(i/rings,0);if(last!==null)long+=abs(mid[1]-last);last=mid[1];for(let k=0;k<=sides;k++){const a=k/sides*TAU,q=skin(i/rings,k===sides?0:a);p.push(...q);c.push(...tone(i/rings,a));u.push(k/sides*1.15,long);if(i&&k<sides){const A=(i-1)*(sides+1)+k,B=A+sides+1;if(!cut||!cut((i-.5)/rings,(k+.5)/sides*TAU))idx.push(A,B,A+1,B,B+1,A+1)}}}
 const g=pack(p,null,u,idx,c,new Array(c.length/3).fill(0)),n=g.attributes.normal;
 for(let i=0;i<=rings;i++){const a=i*(sides+1),b=a+sides,x=n.getX(a)+n.getX(b),y=n.getY(a)+n.getY(b),z=n.getZ(a)+n.getZ(b),l=hypot(x,y,z)||1;n.setXYZ(a,x/l,y/l,z/l);n.setXYZ(b,x/l,y/l,z/l)}
 return g
}
// Somebody, wrapped. The head is at the top, the front looks along +z. 2.05 m from end to end, its middle at 0.
function cocoon(f,salt,{open=false,red=0}={}){
 const hump=(s,a,w)=>exp(-(((s-a)/w)**2)),lean=(f(salt,1,1)-.5)*.5,turn=(f(salt,7,2)-.5)*.5;
 const wide=s=>(s<.5?sqrt(max(0,1-(1-s*2)**6)):sqrt(max(0,1-(2*s-1)**9)))*(.120+.035*hump(s,.10,.07)+.165*hump(s,.27,.095)+.110*hump(s,.50,.15)+.035*hump(s,.72,.12)+.030*hump(s,.93,.05)),deep=s=>(s<.5?sqrt(max(0,1-(1-s*2)**6)):sqrt(max(0,1-(2*s-1)**9)))*(.115+.045*hump(s,.10,.07)+.075*hump(s,.30,.12)+.070*hump(s,.52,.14)+.050*hump(s,.73,.09)+.085*hump(s,.94,.05));
 const skin=(k=1,inner=0)=>(s,a)=>{
   const c=cos(a),z=sin(a),up=1.025-2.05*s,w1=abs(((s*17+a/TAU*2+salt*.3)%1+1)%1*2-1),w2=abs(((s*13-a/TAU*3+salt*.7)%1+1)%1*2-1),e=min(1,min(s,1-s)*14);
   const wrap=inner?0:e*(.020*smooth(.25,.9,w1)+.016*smooth(.35,.95,w2)+.034*(f.fbm(c*1.7+salt*3,up*3.2,z*1.7)-.5)),arm=.030*exp(-(((abs(c)-.86)/.16)**2))*hump(s,.40,.14);
   const slit=open&&s>.14&&s<.60?exp(-((((a-PI/2+PI)%TAU-PI)/.60)**2))*sin(PI*(s-.14)/.46):0;
   const x=c*(wide(s)+wrap+arm)*k*(1+.16*slit),y=up+.02*slit,Z=z*(deep(s)+wrap)*k*(1+.10*slit)+(s-.5)*(s-.5)*.30*lean;
   return [x+.10*turn*sin(s*PI),y,Z]};
 const tone=(s,a)=>{const n=f.fbm(cos(a)*1.4+salt,s*5,sin(a)*1.4);const from=.26+.10*(f(cos(a)*2+salt,3,sin(a)*2)-.5),run=.10+.42*f(cos(a)*4.5+salt,8,sin(a)*4.5)**1.5,wound=exp(-(((a-PI/2+.5*(salt%1)-.2)/.95)**2));return [.50+.62*n-.22*smooth(.70,1,s),red*wound*smooth(from-.10,from+.03,s)*(1-smooth(from+run*.4,from+run,s)),1]};
 const slit=open?(s,a)=>{const d=abs((a-PI/2+PI)%TAU-PI),n=f(s*23,a*3,salt);return s>.15&&s<.59&&d<(.16+.50*sin(PI*(s-.15)/.44))*(.72+.5*n)}:null,shell=body(60,34,skin(),tone,slit);
 if(!open)return shell;
 // Nobody in it any more. What is seen through the gap is its dark, wet back.
 const inside=body(30,20,skin(.90,1),(s,a)=>[.10+.10*f(s*9,a,salt),.95,1]),A=shell.index.array,B=inside.index.array,n=shell.attributes.position.count,g=new T.BufferGeometry();
 for(const id of ['position','normal','uv','color','iron']){const a=shell.attributes[id],b=inside.attributes[id],all=new Float32Array(a.array.length+b.array.length);all.set(a.array);all.set(b.array,a.array.length);g.setAttribute(id,new T.BufferAttribute(all,a.itemSize))}
 const N=g.attributes.normal;for(let i=n;i<N.count;i++)N.setXYZ(i,-N.getX(i),-N.getY(i),-N.getZ(i));
 const all=new Uint32Array(A.length+B.length);all.set(A);for(let i=0;i<B.length;i++)all[A.length+i]=B[i]+n;g.setIndex(new T.BufferAttribute(all,1));return g
}
// Half a metre across and standing on y = 0. An empty one is torn open at the top and its rim curls out.
function egg(f,salt,empty){
 const skin=(s,a)=>{const t=(empty?.34+.66*s:s)*PI,c=cos(a),z=sin(a),r=sin(t)*.25*(1+.10*(f.fbm(c*2+salt,t*1.4,z*2)-.5)*2),y=.29+.31*cos(t)*(1+.12*max(0,cos(t))),tear=empty?exp(-s*9):0,o=f(c*3+salt,1,z*3)-.3;return [c*(r+tear*.05*o),max(0,y+tear*.13*(o-.2)),z*(r+tear*.05*o)]};
 const p=[],u=[],idx=[],n=18,k=24;for(let i=0;i<=n;i++)for(let j=0;j<=k;j++){p.push(...skin(i/n,j===k?0:j/k*TAU));u.push(j/k,i/n);if(i&&j<k){const A=(i-1)*(k+1)+j,B=A+k+1;idx.push(A,A+1,B,B,A+1,B+1)}}
 const g=pack(p,null,u,idx),N=g.attributes.normal;for(let i=0;i<=n;i++){const a=i*(k+1),b=a+k,x=N.getX(a)+N.getX(b),y=N.getY(a)+N.getY(b),z=N.getZ(a)+N.getZ(b),l=hypot(x,y,z)||1;N.setXYZ(a,x/l,y/l,z/l);N.setXYZ(b,x/l,y/l,z/l)}
 return g
}
export const brood=f=>({cocoon0:cocoon(f,1.3,{red:.55}),cocoon1:cocoon(f,5.9),cocoon2:cocoon(f,9.4,{red:1}),husk0:cocoon(f,13.1,{open:true,red:.8}),egg0:egg(f,2.1),egg1:egg(f,7.7),egg2:egg(f,4.3,true)});

export function weaver(kit){
 const {R,swing,field,geo,add,lay,form,mark,MARK,meat,free,rubble}=kit,pick=a=>a[R()*a.length|0];
 // A cable between two points, thick where it holds and thin between.
 const cable=(a,b,r0,r1=r0,sag=0,steps=14,sides=6)=>{const l=hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),p=[];if(l<.05)return;for(let i=0;i<=5;i++){const t=i/5;p.push([a[0]+(b[0]-a[0])*t+swing(.02)*l*.3*sin(PI*t),a[1]+(b[1]-a[1])*t-sag*4*t*(1-t),a[2]+(b[2]-a[2])*t+swing(.02)*l*.3*sin(PI*t)])}const salt=R()*99;
   geo('silk',tube(p,t=>(r0+(r1-r0)*t)*(.55+.75*(2*t-1)**4+.30*field(t*l*5+salt,salt,1)),steps,sides,(t,k)=>[.50+.55*field(t*l*3+salt,k*3,2),0,1]))};
 // Cloth between four points. Its edges are drawn in and carried by cables, as of anything under tension.
 function veil(q,{sag=.12,draw=.30,dense=.5,rim=.008,g=0,shade=1}={}){
   const n=14,p=[],c=[],iron=[],u=[],idx=[],w=(hypot(q[1][0]-q[0][0],q[1][1]-q[0][1],q[1][2]-q[0][2])+hypot(q[2][0]-q[3][0],q[2][1]-q[3][1],q[2][2]-q[3][2]))/2,h=(hypot(q[3][0]-q[0][0],q[3][1]-q[0][1],q[3][2]-q[0][2])+hypot(q[2][0]-q[1][0],q[2][1]-q[1][1],q[2][2]-q[1][2]))/2,salt=R()*50;
   const at=(i,j)=>{const a=i/n*2-1,b=j/n*2-1,s=.5+a/2*(1-draw*(1-b*b)),t=.5+b/2*(1-draw*(1-a*a)),k=(1-a*a)*(1-b*b),o=[0,1,2].map(d=>(q[0][d]*(1-s)+q[1][d]*s)*(1-t)+(q[3][d]*(1-s)+q[2][d]*s)*t);o[1]-=sag*k;const e=.16*k*(field(s*4+salt,t*4,1)-.5);o[0]+=e;o[2]+=e;return [o,s,t]};
   for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const [o,s,t]=at(i,j),e=min(i,n-i,j,n-j)/n*2;p.push(...o);u.push(s*w+salt,t*h+salt);c.push(shade*(.7+.4*field(s*3,t*3,salt)),g*field(s*4,t*4,salt+3),dense*(1.25-.7*e+.5*(field(s*5+salt,t*5,4)-.5)));iron.push(0);if(i&&j){const b=j*(n+1)+i,a=b-n-1;idx.push(a-1,a,b-1,a,b,b-1)}}
   geo('gauze',pack(p,null,u,idx,c,iron));
   if(rim)for(const side of [k=>[k,0],k=>[n,k],k=>[n-k,n],k=>[0,n-k]]){const pts=[0,.25,.5,.75,1].map(t=>at(...side(round(t*n)))[0]),s=R()*9;geo('silk',tube(pts,t=>rim*(.7+1.3*(2*t-1)**4+.5*field(t*9+s,s,2)),12,5,t=>[.55+.4*field(t*6,s,1),0,1]))}
   // Single threads over it, a little in front.
   for(let i=0;i<4;i++){const a=at(R()*n,R()<.5?0:n)[0],b=at(R()<.5?0:n,R()*n)[0];cable(a,b,.0042,.0042,.03,6,4)}
 }
 // Silk laid on a flat face: dense in the middle, drawn out along a dozen rays. `right` and `up` lie in the face.
 function web(o,right,up,out,w,h,{dense=1,thick=.05,rays=11,g=0}={}){
   const n=12,k=66,p=[],c=[],iron=[],u=[],idx=[],salt=R()*60,reach=[];for(let j=0;j<k;j++){const a=j/k*TAU,ray=abs(cos(a*rays/2+1.6*field(cos(a)*1.5+salt,sin(a)*1.5,3)));reach.push((.62+.46*ray**7+.26*field(cos(a)*2.2+salt,sin(a)*2.2,8)))}
   for(let i=0;i<=n;i++)for(let j=0;j<=k;j++){const a=j/k*TAU,r=i/n*reach[j%k],x=cos(a)*r*w/2,y=sin(a)*r*h/2,t=i/n,d=.012+thick*(1-t*t)**1.5*(.6+.8*field(x*2.4+salt,y*2.4,5));
     p.push(o.x+right.x*x+up.x*y+out.x*d,o.y+right.y*x+up.y*y+out.y*d,o.z+right.z*x+up.z*y+out.z*d);u.push(x+salt,y);c.push(.75+.35*field(x*2,y*2,salt),g*(1-t)*field(x*3,y*3,salt+1)*1.6,dense*(1.15-1.0*t**1.6));iron.push(0);if(i&&j){const b=i*(k+1)+j,q=b-k-1;idx.push(q-1,b-1,q,q,b-1,b)}}
   geo('gauze',pack(p,null,u,idx,c,iron));
   for(let i=0;i<rays;i++){const j=R()*k|0,a=j/k*TAU,r=reach[j]*1.05,x=cos(a)*r*w/2,y=sin(a)*r*h/2,P=(s,d)=>[o.x+right.x*x*s+up.x*y*s+out.x*d,o.y+right.y*x*s+up.y*y*s+out.y*d,o.z+right.z*x*s+up.z*y*s+out.z*d];geo('silk',tube([P(.2,thick),P(.6,thick*.55+.01),P(1.12,.004)],t=>.009-.005*t,6,4,()=>[.8,0,1]))}
 }
 const UP=new V(0,1,0),FX=new V(1,0,0),FZ=new V(0,0,1);
 const carpet=(x,y,z,w,o)=>web(new V(x,y+.004,z),FX,new V(0,0,-1),UP,w,w*(.8+.3*R()),{dense:.75,thick:.03,...o});
 // A cocoon on a cable from the ceiling.
 function hang(x,z,top,low,{kind=pick(['cocoon0','cocoon1','cocoon2']),s=.95+.16*R()}={}){
   const head=R()<.72,y=low+1.02*s,a=R()*TAU,t=y+1.0*s;form(kind,'silk',x,y,z,a,s,s,s,{rx:swing(.07),rz:(head?0:PI)+swing(.07),k:.85+.3*R()});
   cable([x+swing(.06),top,z+swing(.06)],[x,t-.05,z],.030,.075,0,18,9);for(let i=0;i<5;i++){const b=i/5*TAU+R(),r=.25+.55*R();cable([x+cos(b)*r,top,z+sin(b)*r],[x+cos(b)*.07,t-.02-.22*R(),z+sin(b)*.07],.009,.014,.0,8,5)}
   veil([[x-.35,top,z-.1],[x+.35,top,z+.1],[x+.10,t,z],[x-.10,t,z]],{sag:0,draw:.5,dense:.55,rim:0})
 }
 // One that was stuck to a wall. `at` and `yaw` are those of the wall.
 function stuck(s,y,u,v,{kind}={}){
   const [x,z]=s.at(u,.13),[a,b]=s.at(u,.0),[c,d]=s.at(u+1,0),right=new V(c-a,0,d-b),out=new V(sin(s.yaw),0,cos(s.yaw)),k=.95+.12*R(),lean=swing(.30)+(R()<.25?PI:0);
   web(new V(a,y+v,b),right,UP,out,2.3+1.1*R(),3.0+1.2*R(),{dense:1.05,thick:.10,rays:13,g:.5});form(kind||pick(['cocoon0','cocoon1','cocoon2','husk0']),'silk',x,y+v,z,s.yaw,k,k,k*.9,{rz:lean,k:.8+.3*R()});
   // Bands that hold it, over the shoulders and the knees.
   for(const h of [.42,.1,-.38,-.62]){const e=.55+.35*R(),q=swing(.16),P=(f,o,up)=>{const [x,z]=s.at(u+f,o);return [x,y+v+h+up,z]};geo('silk',tube([P(-e,.01,q+.10),P(-.20,.24,q*.3),P(.0,.315,0),P(.20,.24,-q*.3),P(e,.01,-q+.08)],t=>.012+.030*sin(PI*t),16,6,(t,a)=>[.72+.3*field(t*9,a*3,h),.25*sin(PI*t),1]))}
 }
 // The heap in the middle of a clutch: eggs on top, those they will feed on all round it.
 function heap(x,y,z,w,d,top,roof){
   const salt=R()*40,p=[],c=[],u=[],iron=[],idx=[],na=60,nr=20,high=top*.80;
   for(let i=0;i<=nr;i++)for(let k=0;k<=na;k++){const t=i/nr,a=(k%na)/na*TAU,q=1/((abs(cos(a))**2.8+abs(sin(a))**2.8)**(1/2.8)),n=field.fbm(cos(a)*1.3+salt,t*2.5,sin(a)*1.3),rib=abs(cos(a*6.5+3*field(cos(a)+salt,1,sin(a)))),r=t**.8*q*(.90+.20*(n-.5)+.14*t**5*rib),h=high*(1-t**2.6)**.9*(.80+.45*(n-.35))-.16*high*exp(-((t/.30)**2));p.push(x+cos(a)*w*r,y+max(.004,h),z+sin(a)*d*r);c.push(.50+.45*n+.1*rib,.9*smooth(.55,.72,field.fbm(cos(a)*2+salt,t*3,sin(a)*2+5)),1);iron.push(0);u.push(a/TAU*(w+d)*1.6,t*(w+d)*.6);if(i&&k<na){const b=i*(na+1)+k,e=b-na-1;idx.push(e,e+1,b,e+1,b+1,b)}}
   geo('silk',pack(p,null,u,idx,c,iron));carpet(x,y,z,max(w,d)*3.1,{rays:15,g:.5});
   const n=6+(R()*2|0),first=R()*TAU;for(let i=0;i<n;i++){const a=first+(i+swing(.25))/n*TAU,e=.68+.10*R(),kind=i===1?'husk0':pick(['cocoon0','cocoon1','cocoon2']),s=.86+.16*R(),up=R()<.62;
     // Laid against the slope with the feet outward, or along it.
     if(up)form(kind,'silk',x+cos(a)*w*e,y+high*.40,z+sin(a)*d*e,PI/2-a+swing(.3),s,s,s,{rx:-.98+swing(.14),rz:swing(.1),k:.8+.35*R()});else form(kind,'silk',x+cos(a)*w*(e+.10),y+.20,z+sin(a)*d*(e+.10),-a+swing(.35),s,s,s,{rx:PI/2,rz:PI/2*(R()<.5?1:-1),k:.75+.3*R()})}
   clutch(x,y+high*.66,z,10+(R()*5|0),min(w,d)*.46,1.0);
   // Cables from the heap to the beams over it. They carry a sheet or two.
   if(roof-y<14){const at=i=>{const a=first+i*1.57+swing(.3),q=1.0+1.1*R();return [[x+cos(a)*w*.72,y+high*.35,z+sin(a)*d*.72],[x+cos(a)*q*w*.8,roof,z+sin(a)*q*d*.8]]},l=[0,1,2,3].map(at);for(const [a,b] of l)cable(a,b,.026,.034,0,26,8);for(let i=0;i<4;i++){const [a,b]=l[i],[e,f]=l[(i+1)%4],m=(p,q,t)=>[0,1,2].map(k=>p[k]+(q[k]-p[k])*t);if(R()<.62)veil([m(a,b,.02),m(e,f,.02),m(e,f,.35+.2*R()),m(a,b,.35+.2*R())],{sag:.05,draw:.34,dense:.52,g:.3});if(R()<.5)veil([m(a,b,.66),m(e,f,.62),f,b],{sag:.22,draw:.30,dense:.42})}}
 }
 function clutch(x,y,z,n,r,big=1){
   for(let i=0;i<n;i++){const t=sqrt((i+.5)/n),a=i*2.4+swing(.3),s=big*(.92-.42*t+.22*R()),q=R()<.13;form(q?'egg2':'egg'+(R()*2|0),'egg',x+cos(a)*r*t,y-.06-.10*t*big,z+sin(a)*r*t,R()*TAU,s,s*(.9+.3*R()),s,{rx:swing(.35),rz:swing(.35),k:.75+.5*R()})}
   for(let i=0;i<n;i++){const a=R()*TAU,b=a+1+R()*2,h=.25*big;cable([x+cos(a)*r,y-.04,z+sin(a)*r],[x+cos(b)*r,y-.04,z+sin(b)*r],.006,.006,-h*(.6+.6*R()),8,4)}
 }
 // The corner between two walls and the ceiling. `s`: which way the corner opens.
 function corner(x,z,sx,sz,top,size,dense=.5){
   const a=size*(.8+.5*R()),b=size*(.8+.5*R()),h=size*(.7+.6*R());
   veil([[x+sx*a,top-h*.12,z+sz*.03],[x+sx*.03,top-h*.15,z+sz*b],[x+sx*.03,top-h*(1.1+.4*R()),z+sz*b*.55],[x+sx*a*.55,top-h*(1.1+.4*R()),z+sz*.03]],{sag:.14*size,draw:.34,dense,rim:.006*min(2,size)});
   if(size>1.3)veil([[x+sx*a*1.5,top-.03,z+sz*.03],[x+sx*.03,top-.03,z+sz*b*1.5],[x+sx*.03,top-h*.7,z+sz*b*.9],[x+sx*a*.9,top-h*.7,z+sz*.03]],{sag:.25*size,draw:.36,dense:dense*.7,rim:.007})
 }
 return {cable,veil,web,carpet,hang,stuck,heap,clutch,corner}
}
