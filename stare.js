// What leaves the Seer's eye: a ragged thread of boiling blood with light inside it, and the
// molten seam it cuts into whatever it touches. No bolt, no tube of light: the beam tears,
// spits and drips, and the metal behind it stays hot for a moment.
import * as T from 'three';
import {device} from 'device';
import {floor} from 'terrain';
const V=T.Vector3,{min,max,exp,sqrt}=Math;
const RAYS=4,CUTS=device.handheld?90:200;

export function makeStare(scene,m,clock,{roll:R,fling,puff,coals,burst,density}){
 // Each beam is a strip between two points plus a flare at either end. All four share one mesh.
 const N=26,verts=(N+1)*2+8,geo=new T.BufferGeometry(),index=[],along=new Float32Array(RAYS*verts*4);
 for(let r=0;r<RAYS;r++){
   const a=r*verts;
   for(let j=0;j<=N;j++)for(const k of [0,1])along.set([j/N,k?1:-1,0,r],(a+j*2+k)*4);
   for(let j=0;j<N;j++){const i=a+j*2;index.push(i,i+1,i+2,i+2,i+1,i+3)}
   for(let e=0;e<2;e++){
     const q=a+(N+1)*2+e*4;
     for(let k=0;k<4;k++)along.set([k&1?1:-1,k&2?1:-1,1+e,r],(q+k)*4);
     index.push(q,q+1,q+2,q+2,q+1,q+3)
   }
 }
 // Vertices only say where they sit on a beam. The end points live in uniforms.
 geo.setAttribute('position',new T.BufferAttribute(new Float32Array(RAYS*verts*3),3));
 geo.setAttribute('along',new T.BufferAttribute(along,4));geo.setIndex(index);
 const mass=new Float32Array(RAYS),from=Array.from({length:RAYS},()=>new T.Vector4(0,-50,0,0)),to=Array.from({length:RAYS},()=>new T.Vector4(0,-50,1,0));
 const beam=new T.Mesh(geo,new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,premultipliedAlpha:true,
   uniforms:{time:clock,field:{value:m.field},from:{value:from},to:{value:to},mass:{value:mass}},
   // `from.w` is the power of the beam, `to.w` tells a hit on something solid from one that fades out.
   // `mass` is the heavy gaze: a halo that gathers around the eye, then a beam three times as thick.
   vertexShader:`attribute vec4 along;uniform vec4 from[${RAYS}],to[${RAYS}];uniform float time,mass[${RAYS}];
    varying vec4 st;varying vec3 way;
    void main(){
      int r=int(along.w+.5);vec4 A=from[r],B=to[r];float p=A.w,big=mass[r],len=length(B.xyz-A.xyz);
      vec4 view;
      if(along.z<.5){
        float x=along.x*len;vec3 at=mix(A.xyz,B.xyz,along.x);
        // It whips a little between its two ends.
        float loose=sin(3.1416*along.x)*min(1.,len*.12)*p;
        at+=loose*.035*vec3(sin(x*1.9-time*47.),sin(x*2.3+time*39.),cos(x*1.7-time*43.));
        view=viewMatrix*vec4(at,1.);
        vec3 d=mat3(viewMatrix)*normalize(B.xyz-A.xyz);vec3 side=cross(d,normalize(view.xyz));
        side/=max(length(side),.04);
        // It leaves the socket in gulps: thick clots with thin, stretched places between them.
        float gulp=.62+.30*sin(x*1.35-time*44.+along.w)+.22*sin(x*3.1-time*71.)+.5*exp(-x*1.6);
        view.xyz+=side*along.y*max(.055+.25*min(1.,p)*mix(1.,gulp,smoothstep(.3,1.,p))*(1.+2.3*big*smoothstep(.3,1.,p)),-view.z*.004);
        st=vec4(along.y,x,0.,p);
      }else{
        bool hit=along.z>1.5;view=viewMatrix*vec4(hit?B.xyz:A.xyz,1.);
        float size=hit?.62*(1.+1.1*big)*B.w*smoothstep(.3,1.,p):.12+.20*min(1.,p)+big*mix(1.75+.16*sin(time*31.)*sin(time*19.),1.25,smoothstep(.3,1.,p));
        view.xy+=along.xy*size;view.z+=hit?.12:.10+.75*big;
        st=vec4(along.xy,along.z,p);
      }
      way=vec3(along.w*.37,smoothstep(.25,1.1,-view.z),big);
      gl_Position=projectionMatrix*view;
      if(p<.001)gl_Position=vec4(2.,2.,2.,1.);
    }`,
   fragmentShader:`uniform sampler2D field;uniform float time;varying vec4 st;varying vec3 way;
    void main(){
      float p=st.w,burn=smoothstep(.25,1.,p),cover=0.;vec3 c;
      if(st.z<.5){
        // Before it burns, lit droplets are pulled along the line into the eye.
        float x=st.y,rush=x*.11-time*3.7+way.x;
        vec3 slow=texture2D(field,vec2(rush*.6,st.x*.05+way.x)).rgb,fine=texture2D(field,vec2(rush*2.3,st.x*.16+slow.r*.3)).rgb;
        float y=st.x+((slow.g-.5)*1.5+(fine.r-.5)*.7)*(1.-.62*way.z)*burn*smoothstep(.1,2.4,x);
        float torn=smoothstep(.34,.60,fine.g+.40*slow.r-.62*abs(y)+.10);
        // Dark cords of blood wind around the light and tear away from it.
        float a=x*3.1-time*37.,cords=exp(-abs(y-.50*sin(a))*9.)+.8*exp(-abs(y+.46*sin(a*.83+2.))*11.);
        float blood=clamp((.55*exp(-y*y*3.6)+.75*cords)*torn*1.5,0.,1.)*(1.-smoothstep(.70,1.,abs(st.x)));
        float gap=smoothstep(.30,.58,slow.b+.30*fine.b),heart=exp(-y*y*mix(110.,17.,way.z))*(.25+1.1*gap)*(1.+.25*way.z),halo=exp(-y*y*7.);
        c=burn*(vec3(.050,.0022,.0014)*blood+vec3(.85,.022,.005)*halo*torn*(.25+.75*gap)+vec3(4.4,.74,.13)*heart*(1.-.75*blood*(1.-gap)));
        c+=(1.-burn)*vec3(1.35,.05,.010)*exp(-st.x*st.x*42.)*smoothstep(.47,.66,texture2D(field,vec2(x*.23+time*1.7,way.x+.31)).g+.30*(fine.b-.5))*(.25+4.2*p)*(1.-.85*way.z);
        cover=burn*blood*.86;
        c*=1.-smoothstep(.80,1.,abs(st.x));
      }else{
        float r=dot(st.xy,st.xy);if(r>1.)discard;
        vec3 n=texture2D(field,st.xy*.21+vec2(time*1.9,-time*1.3)+way.x).rgb;
        float s=exp(-r*(7.+5.*n.r))*(1.-r),rays=pow(max(0.,1.-abs(n.g-.5)*7.),2.)*exp(-r*3.5)*(1.-r);
        c=(vec3(2.3,.12,.02)*s+vec3(1.6,.10,.015)*rays*burn+vec3(6.,1.8,.5)*s*s*s*burn)*(.22+.78*burn);
        if(way.z>.001&&st.z<1.5){
          // The gathering light. Thin filaments of lit blood are drawn in from all around, and the
          // longer it lasts the further out they start. It has no outline and never closes a circle.
          float big=way.z,R=sqrt(r),turn=atan(st.y,st.x)*.159155,flow=time*1.15;
          vec3 pull=texture2D(field,vec2(turn*2.,R*.16+flow*.6)).rgb,wisp=texture2D(field,vec2(turn*6.+pull.r*.22,R*.30+flow)).rgb,hair=texture2D(field,vec2(turn*14.+wisp.r*.12,R*.55+flow*1.7)).rgb;
          float reach=(.22+.78*big)*(.35+.95*smoothstep(.28,.72,pull.g)),veil=1.-smoothstep(reach*.12,reach,R);
          float strand=pow(1.-abs(2.*wisp.g-1.),5.),lash=pow(1.-abs(2.*hair.r-1.),9.);
          vec3 halo=vec3(.62,.022,.004)*veil*veil*(.18+strand)*(.3+.9*big)+vec3(3.4,.50,.075)*veil*(lash*.75+strand*strand*.35)*big*(.35+.65*veil);
          halo+=(vec3(5.6,1.5,.36)*exp(-R*R*(150.-95.*big))+vec3(1.5,.11,.016)*exp(-R*R*(30.-17.*big)))*big;
          halo*=1.-smoothstep(.72,1.,R);
          c=c*(1.-big*.8*(1.-burn))+halo*mix(1.,.8,burn);cover=max(cover,veil*strand*.35*big);
        }
      }
      gl_FragColor=vec4(c,cover)*way.y;
    }`}));
 beam.name='Seer / beam';beam.frustumCulled=false;beam.renderOrder=8;beam.visible=false;scene.add(beam);

 // The seam. Every step of the beam adds a short quad that lies on the surface it struck.
 const seam=new T.BufferGeometry(),P=new Float32Array(CUTS*4*3),Q=new Float32Array(CUTS*4*4),tri=[];
 for(let i=0;i<CUTS;i++)tri.push(i*4,i*4+1,i*4+2,i*4+2,i*4+1,i*4+3);
 Q.fill(-99);
 seam.setAttribute('position',new T.BufferAttribute(P,3).setUsage(T.DynamicDrawUsage));
 seam.setAttribute('cut',new T.BufferAttribute(Q,4).setUsage(T.DynamicDrawUsage));seam.setIndex(tri);
 const scar=new T.Mesh(seam,new T.ShaderMaterial({
   transparent:true,depthWrite:false,premultipliedAlpha:true,side:T.DoubleSide,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
   uniforms:{time:clock,field:{value:m.field}},
   vertexShader:`attribute vec4 cut;varying vec4 st;void main(){st=cut;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   // cut: across, along in metres, birth, strength.
   fragmentShader:`uniform sampler2D field;uniform float time;varying vec4 st;
    void main(){
      float age=time-st.z;if(age<0.||age>7.)discard;
      vec3 a=texture2D(field,vec2(st.y*.19,st.x*.07)+.13).rgb,b=texture2D(field,vec2(st.y*.71,st.x*.23)+a.rg*.3).rgb;
      float y=abs(st.x+(a.r-.5)*.8+(b.g-.5)*.35);
      // Metal runs, films over and goes dark from the lips of the cut inwards.
      float cool=exp(-max(0.,age-.7)*.95),lip=.10+.30*cool*(.5+b.r),melt=1.-smoothstep(lip*.55,lip,y);
      float crust=smoothstep(.10,.75,b.b+.25*a.g-.62*cool+.12);
      float hot=melt*cool*(1.-.85*crust),soot=(1.-smoothstep(.35,.98,y+(b.r-.5)*.4))*(.45+.5*a.b);
      // The heavy cut swells before it bursts: the crust splits and light climbs out of it.
      float swell=step(1.5,st.w)*smoothstep(.12,.82,age)*(1.-smoothstep(.86,1.5,age));
      hot=max(hot,swell*melt*(.45+.55*smoothstep(.35,.62,b.g+.3*sin(time*37.+st.y*3.))));
      vec3 c=mix(vec3(1.5,.075,.008),vec3(6.5,1.7,.28),hot*hot*cool)*hot*(2.1+.35*sin(time*9.+st.y*7.));
      c+=vec3(1.5,.07,.010)*exp(-y*2.6)*swell*swell*(.6+.4*sin(time*41.+st.y*5.));
      c+=vec3(.55,.03,.004)*exp(-y*5.)*cool*cool;
      float dry=min(1.,st.w)*(1.-smoothstep(4.8,7.,age));
      gl_FragColor=vec4(c*dry,max(soot*.72,melt*.96)*dry);
    }`}));
 scar.name='Seer / seam';scar.frustumCulled=false;scar.renderOrder=1;scar.visible=false;scene.add(scar);

 const slots=Array.from({length:RAYS},(_,i)=>({i,owner:null,power:0,mass:0,idle:0,left:0,drip:0,at:new V(),normal:new V(),last:new V(),lip:[new V(),new V()],run:0,cutting:false}));
 const d=new V(),p=new V(),side=new V(),step=new V(),light={power:0,mass:0,point:new V()};let cut=0,fresh=-99;
 function cutAt(s,o,n){
   step.subVectors(o,s.last);const far=step.length();
   if(s.cutting&&far<.13&&n.dot(s.normal)>.99)return;
   const joined=s.cutting&&far<1.3&&n.dot(s.normal)>.99;
   side.crossVectors(step,n);if(side.lengthSq()<1e-6)side.crossVectors(n,p.set(.3,.8,.5));side.normalize();
   if(joined){
     const w=(.20+.08*R())*(1+.9*s.mass),i=cut;cut=(cut+1)%CUTS;
     const a=s.lip,b=[p.copy(o).addScaledVector(side,-w).addScaledVector(n,.024).clone(),p.copy(o).addScaledVector(side,w).addScaledVector(n,.024).clone()];
     [a[0],a[1],b[0],b[1]].forEach((v,k)=>{P.set([v.x,v.y,v.z],(i*4+k)*3);Q.set([k%2?1:-1,s.run+(k>1?far:0),clock.value,1+s.mass],(i*4+k)*4)});
     for(const [name,size] of [['position',12],['cut',16]]){const t=seam.attributes[name];t.addUpdateRange(i*size,size);t.needsUpdate=true}
     s.run+=far;s.lip=b;fresh=clock.value
   }else{
     s.lip=[-1,1].map(k=>new V().copy(o).addScaledVector(side,k*.2).addScaledVector(n,.024));s.run=R()*20
   }
   s.last.copy(o);s.normal.copy(n);s.cutting=true
 }
 function drop(s){s.owner=null;s.cutting=false;s.mass=mass[s.i]=from[s.i].w=0}
 // Called every combat tick while an eye is drawing (power below .3) or burning (1).
 function ray(owner,a,b,power,normal,dt,heavy=0){
   let s=slots.find(s=>s.owner===owner);
   if(!power){if(s)drop(s);return}
   if(!s&&!(s=slots.find(s=>!s.owner)))return;
   s.owner=owner;s.idle=0;s.power=power;s.mass=mass[s.i]=heavy;s.at.copy(b);
   from[s.i].set(a.x,a.y,a.z,power);to[s.i].set(b.x,b.y,b.z,normal?1:.25);
   if(power<.5){s.cutting=false;return}
   const thick=density();d.subVectors(b,a);const len=d.length();d.divideScalar(len||1);
   if(normal){
     cutAt(s,b,normal);
     s.left+=dt*70*thick;
     while(s.left>1){
       s.left--;p.copy(b).addScaledVector(normal,.06);
       step.copy(normal).multiplyScalar(.7).addScaledVector(d,-.35);
       if(R()<.5)burst(p,'fire',1,step);else if(R()<.4)coals(p,1,4.5);
       if(R()<.42){const c=puff(p);c.v.copy(normal).multiplyScalar(.8+R());c.v.y+=.7+.8*R();c.max=.7+.7*R();c.size=.45+.4*R();c.k=6;c.opacity=.55}
     }
   }else s.cutting=false;
   // Blood boils off the thread and falls.
   s.drip+=dt*(10+7*min(14,len))*thick;
   while(s.drip>1){
     s.drip--;const u=R()**.8;p.lerpVectors(a,b,u);
     fling(p,(R()-.5)*2.4+d.x*3,(R()-.3)*1.9,(R()-.5)*2.4+d.z*3,.010+.020*R()*R(),.45+.5*R(),floor(p.x,p.z,p.y)+.01);
     if(R()<.10){const c=puff(p);c.v.set(R()-.5,.5*R(),R()-.5);c.max=.3+.3*R();c.size=.25+.2*R();c.k=6;c.opacity=.35}
   }
 }
 // One light follows the strongest eye: on the face while it draws, on the wound while it burns.
 function settle(){
   let any=false;light.power=light.mass=0;
   for(const s of slots){
     if(s.owner&&s.idle++>8)drop(s);
     if(!s.owner)continue;any=true;
     if(s.power>light.power){
       light.power=s.power;light.mass=s.mass;
       if(s.power>=.5)light.point.copy(s.at).addScaledVector(s.cutting?s.normal:d.set(0,1,0),.45);else light.point.set(from[s.i].x,from[s.i].y,from[s.i].z)
     }
   }
   beam.visible=any;scar.visible=clock.value-fresh<7
 }
 function clear(){slots.forEach(drop);Q.fill(-99);seam.attributes.cut.clearUpdateRanges();seam.attributes.cut.needsUpdate=true;fresh=-99;beam.visible=scar.visible=false}
 return {ray,settle,clear,light}
}
