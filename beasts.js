// The Dredger and Widow. Sections are laid out in bind space (metres).
// Render cost stays at two skinned draws per animal, including the organs.
import * as T from 'three';
import {flay,kindle} from 'hide';
import {device} from 'device';

const V=T.Vector3,Q=T.Quaternion,PI=Math.PI,TAU=PI*2;
const {sin,cos,abs,pow,max,min,hypot,exp,sqrt,floor}=Math;
const sat=x=>min(1,max(0,x)),ease=x=>(x=sat(x),x*x*(3-2*x));
const interval=(x,a,b,c,d)=>ease((x-a)/(b-a))*ease((d-x)/(d-c));
const tint={
  hide:0x85746a,shadow:0x3a2d2f,vein:0x4a141a,muscle:0x7c2c24,lip:0x5a2022,
  pit:0x14090d,gum:0x74302c,blubber:0x8a6a55,sinew:0xa58668,bone:0xa8977a,
  horn:0x57463c,tooth:0xb9a27a,black:0x2c2526,armor:0x4b4142,ash:0x7d6c5c,
  scute:0x40363a,rust:0x5a3018,clot:0x2a0a0a,iron:0x7b7d7e,brass:0x86683f,
  blood:0xff3a12,lava:0xff5a18,eye:0xff7a34,fire:0xff7a24
};
const pigment={},cache=new Map();
// Fixed lattice noise. Overlapping sections share one field, so wounds and
// stains run across them and the body reads as a single hide.
const grit=(()=>{let q=40503;return Float32Array.from({length:4096},()=>((q=Math.imul(q,1664525)+1013904223>>>0)/4294967296))})();
const lattice=(i,j,k)=>grit[(Math.imul(i,73)+Math.imul(j,1571)+Math.imul(k,3119)^(i*k&31))&4095];
function noiseRow(i,j,k,x){
  return lattice(i,j,k)*(1-x)+lattice(i+1,j,k)*x
}
function noise3(x,y,z){
  const i=floor(x),j=floor(y),k=floor(z);x-=i;y-=j;z-=k;x*=x*(3-2*x);y*=y*(3-2*y);z*=z*(3-2*z);
  const a=noiseRow(i,j,k,x)*(1-y)+noiseRow(i,j+1,k,x)*y;
  const b=noiseRow(i,j,k+1,x)*(1-y)+noiseRow(i,j+1,k+1,x)*y;
  return a*(1-z)+b*z
}
const turb=(x,y,z)=>noise3(x,y,z)*.62+noise3(2.13*x+7,2.13*y,2.13*z)*.38-.5;
for(const [key,value] of Object.entries(tint))pigment[key]=new T.Color(value);
const surface={
  hide:0,shadow:0,vein:0,muscle:0,lip:0,pit:0,gum:0,blubber:0,sinew:0,bone:1,horn:1,tooth:1,black:1,armor:1,ash:1,scute:1,iron:2,brass:2,
  blood:3,lava:3,eye:3,fire:3
};
let maps;
function striations(){
 if(maps)return maps;
 const w=512,n=w*w,a=new Uint8Array(n*4),p=new Uint8Array(n*4),relief=new Float32Array(n);
 let seed=782911;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const field=Float32Array.from({length:16384},rnd);
 const val=(x,y)=>field[(x&127)+(y&127)*128];
 function noise(x,y){
   const j=floor(x),k=floor(y),s=ease(x-j),t=ease(y-k);
   return (1-t)*((1-s)*val(j,k)+s*val(j+1,k))+t*((1-s)*val(j,k+1)+s*val(j+1,k+1));
 }
 const byte=x=>min(255,max(0,x));
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){
   const i=y*w+x,j=4*i,m=(x>>8)+2*(y>>8),d=noise(x/74,y/53)-.5,f=noise(x/9,y/6)-.5,grain=rnd()-.5;
   const wavy=noise(x/27+f*.18,y/45)-.5,rift=noise(x/12+d+f*.21,y/15+2*wavy);
   const crack=max(0,1-41*abs(rift-.38-d*.23)),tear=max(0,1-28*abs(rift-.78));
   const fibre=noise((x+7*wavy+2.5*f)/2.6,y/15)-.5;
   const band=sin(.63*y+4*wavy+f)*.5;
   let rough,base,warm,steel=0;
   if(m===0){
     const fluid=sat((d+.31*f+.23*wavy+.14)*4.2);
     const fat=pow(sat(.77+fibre+.13*grain-.61*fluid),6);
     base=168+109*d+41*grain+51*f+97*fibre-87*tear+56*fat-73*crack;
     warm=45*fluid+83*crack-33*fat;
     relief[i]=1.35*fibre+.4*wavy+.41*f+.23*grain-.54*tear+.54*crack+.42*fat;
     rough=119-58*fluid+24*grain-32*tear+46*f
   }else if(m===1){
     const pore=max(0,(.2-abs(f+grain+.32))*3);
     base=183+69*d+38*grain+29*band+59*f-63*pore-85*crack;
     warm=max(0,47*wavy+36*tear+61*pore);
     relief[i]=.32*band+.65*f+.24*grain-.99*crack-.47*pore;
     rough=106+34*grain+27*f+30*crack;steel=11
   }else if(m===2){
     const groove=+(noise(x*.03,y*.89)<.061);
     base=172+52*d+64*f+grain*44+69*groove-60*tear;
     warm=86*crack+84*tear;relief[i]=.51*f+.22*grain-.66*groove;
     rough=81+68*f+37*grain+warm*.49;steel=199-warm
   }else{
     base=180+122*d+63*f+35*grain-108*crack-72*tear;
     warm=69*crack-41*f;rough=64;
   }
   a[j]=byte(base+.27*warm);a[j+1]=byte(base-.53*warm);a[j+2]=byte(base-.74*warm);a[j+3]=255;
   p[j]=255;p[j+1]=byte(rough);p[j+2]=byte(steel);p[j+3]=255
 }
 const norm=new Uint8Array(a.length);
 for(let i=w+1;i<n-w-1;i++){
   const dx=relief[i-1]-relief[i+1],dy=relief[i-w]-relief[i+w],z=127/hypot(dx,dy,1);
   const p=4*i;norm[p]=128+dx*z;norm[p+1]=128+dy*z;norm[p+2]=128+z;norm[p+3]=255
 }
 function tex(bytes){
    const t=new T.DataTexture(bytes,w,w);
    t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=16;t.needsUpdate=true;
    return t
 }
 const mr=tex(p);
 return maps={map:tex(a),normalMap:tex(norm),normalScale:new T.Vector2(.86,.86),roughnessMap:mr,roughness:1,metalnessMap:mr,metalness:1};
}
function batch(){return {count:0,soft:[],balls:[],pos:[],uv:[],rgb:[],ids:[],mass:[],tris:[],seams:[],owner:[]}}
function finish(b,tone=1){
 const g=new T.BufferGeometry();
 for(const [name,data,n] of [['position',b.pos,3],['color',b.rgb,3],['uv',b.uv,2],['skinWeight',b.mass,4]])
   g.setAttribute(name,new T.Float32BufferAttribute(data,n));
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(b.ids,4));g.setIndex(b.tris);
 g.computeVertexNormals();
 const a=g.attributes.normal,x=new V(),y=new V();
 for(let i=0;i<b.seams.length;i+=2){
   const j=b.seams[i],k=b.seams[i+1];
   x.fromBufferAttribute(a,j).add(y.fromBufferAttribute(a,k)).normalize();
   a.setXYZ(j,x.x,x.y,x.z);a.setXYZ(k,x.x,x.y,x.z)
 }
 if(b.balls.length)settle(b,g,tone);
 g.computeBoundingSphere();return g
}
// Bind-space shading of the finished body. Muscle normals are averaged with
// nearby muscle so separate sections meet like tissue, then every point is
// darkened by the volumes that crowd its hemisphere.
function settle(b,g,tone){
 const p=b.pos,N=g.attributes.normal.array,C=g.attributes.color.array,n=p.length/3,cell=.042,grid=new Map();
 const key=(x,y,z)=>(x+512)*1048576+(y+512)*1024+z+512;
 for(let i=0;i<n;i++)if(b.soft[i]){
   const k=key(floor(p[3*i]/cell),floor(p[3*i+1]/cell),floor(p[3*i+2]/cell)),q=grid.get(k);
   if(q){q[0]+=N[3*i];q[1]+=N[3*i+1];q[2]+=N[3*i+2]}else grid.set(k,[N[3*i],N[3*i+1],N[3*i+2]])
 }
 // Each occupied cell supplies the same direction to every adjacent vertex.
 for(const q of grid.values()){
   const length=sqrt(q[0]*q[0]+q[1]*q[1]+q[2]*q[2])||1;
   q[0]/=length;q[1]/=length;q[2]/=length
 }
 for(let i=0;i<n;i++)if(b.soft[i]){
   const x=floor(p[3*i]/cell),y=floor(p[3*i+1]/cell),z=floor(p[3*i+2]/cell),a=N[3*i],c=N[3*i+1],e=N[3*i+2];
   let u=a*2.2,v=c*2.2,w=e*2.2;
   const base=key(x,y,z);
   for(let j=-1;j<2;j++)for(let k=-1;k<2;k++)for(let l=-1;l<2;l++){
     const q=grid.get(base+j*1048576+k*1024+l);if(!q)continue;
     const d=q[0]*a+q[1]*c+q[2]*e;
     if(d>.1){u+=q[0]*d*.4;v+=q[1]*d*.4;w+=q[2]*d*.4}
   }
   const r=sqrt(u*u+v*v+w*w)||1;N[3*i]=u/r;N[3*i+1]=v/r;N[3*i+2]=w/r
 }
 // Only nearby volumes can occlude a vertex. Reject distant samples
 // before taking a square root or reading their material data.
 const B=b.balls,bins=new Map(),size=.34,reach2=(size-.001)**2;
 for(let j=0;j<B.length;j+=6){
   const x=floor(B[j]/size),y=floor(B[j+1]/size),z=floor(B[j+2]/size);
   for(let a=x-1;a<=x+1;a++)for(let c=y-1;c<=y+1;c++)for(let e=z-1;e<=z+1;e++){
     const k=key(a,c,e);
     let list=bins.get(k);
     if(!list)bins.set(k,list=[]);
     list.push(j)
   }
 }
 for(let i=0;i<n;i++){
   const t=i*3,x=p[t],y=p[t+1],z=p[t+2],owner=b.owner[i];
   const near=bins.get(key(floor(x/size),floor(y/size),floor(z/size)));
   let shade=0;
   if(near)for(let k=0;k<near.length;k++){
     const j=near[k],u=B[j]-x,v=B[j+1]-y,w=B[j+2]-z,dd=u*u+v*v+w*w;
     if(dd>reach2||B[j+4]===owner)continue;
     const d=sqrt(dd)+.001,dot=u*N[t]+v*N[t+1]+w*N[t+2];
     if(dot<=-.22*d)continue;
     const r=B[j+3];
     shade+=(dot/d+.22)*min(1,r*r/(d*d))*B[j+5]
   }
   const k=.24+.84*exp(-1.15*shade);
   C[t]*=k*tone;C[t+1]*=k*(.93+.07*k)*tone;C[t+2]*=k*(.92+.08*k)*tone
 }
}
function pattern(weaver,level){
 const skin=batch(),hot=batch(),joints=[],legs=[],tail=[];
 const near=level===0,far=level===2,budget=[1.85,.78,.36][level];
 function bone(name,parent,x,y,z){
   const id=joints.length;joints.push({name,parent,bind:new V(x,y,z)});return id
 }
 const chest=bone('Sternum',-1,0,weaver?1.02:1.09,.23);
 const rump=bone('Sacrum',chest,0,weaver?1.22:1.03,-.46);
 const neck=bone('Nape',chest,0,weaver?1.21:1.14,.56);
 const skull=bone('Skull',neck,0,weaver?1:1.04,.78);
 const jaw=bone('Mandible',skull,0,weaver?.82:.92,.87);
 const core=bone('Bladder',skull,0,weaver?1.32:1.31,weaver?.93:.946);
 const fangs=[];
 // Sweep elliptical cross sections on a parallel-transported frame.
 // Width/height vary along each cross section. Bone blending follows
 // material coordinates so scars and tendons survive even extreme flexion.
 function tube(owner,mat,path,segments=9,steps=6,style=0,tone=1){
   const m=surface[mat],b=m===3?hot:skin,c=pigment[mat];
   // Organs are few and always in sight, so they take a round section of their own.
   const dense=m===3?1.7:budget,n=max(4,Math.round(segments*dense)),k=max(2,Math.round(steps*dense));
   const L=path.length-1,start=b.pos.length/3,serial=++skin.count,flesh=m===0,metal=m===2;
   // Reuse the medium organ mesh at every distance. Reserve its serial
   // before skipping it so surrounding noise stays identical.
   if(m===3&&level!==1)return;
   const luck=q=>noise3(path[0][0]*37+q*5.3,path[0][1]*41+path[L][2]*13,path[0][2]*39+q);
   const spike=m===1&&(path[L][3]<.006)&&L<6,cutoff=spike&&mat!=='armor'&&mat!=='scute'&&luck(2)>.56?.62+.26*luck(3):1;
   if(spike)path=path.map((q,i)=>{
     if(!i||i===L)return q;
     const d=q[3];
     const point=[q[0]+(luck(i+4)-.5)*d*.9,q[1]+(luck(i+9)-.5)*d*.9,
       q[2]+(luck(i+14)-.5)*d*.9,q[3]*(.72+.5*luck(i+20))];
     if(q.length>4)point.push(q[4]*(.72+.5*luck(i+26)));
     return point
   });
   const sample=(t,d)=>{
      const f=sat(t)*L,j=min(L-1,floor(f)),u=f-j;
      const get=i=>path[i][d]??path[i][3];
      const p=get(j),q=get(j+1),s=.5*(q-get(max(0,j-1))),r=.5*(get(min(j+2,L))-p);
      return p+u*(s+u*(3*(q-p)-2*s-r+u*(2*(p-q)+s+r)))
   };
   const tangent=new V(),U=new V(1,0,0),W=new V();
   for(let j=0;j<=k;j++){
     const t=j/k*cutoff,x=sample(t,0),y=sample(t,1),z=sample(t,2),stub=cutoff<1&&j===k?.12:1,a=max(.0006,sample(t,3)*stub),h=max(.0006,sample(t,4)*stub);
     if(m<3&&j%2===0&&min(a,h)>.02)skin.balls.push(x,y,z,min(a,h),serial,steps/k);
     for(let d=0;d<3;d++)tangent.setComponent(d,sample(t+.003,d)-sample(t-.003,d));
     tangent.normalize();
     if(!j&&abs(tangent.x)>.83)U.set(0,0,1);
     U.addScaledVector(tangent,-U.dot(tangent)).normalize();
     W.crossVectors(tangent,U);
     const ids=typeof owner==='number'?[owner,owner,0]:owner(t,x,y,z);
     const influence=sat(ids[2]);
     b.seams.push(start+j*(n+1),start+j*(n+1)+n);
     for(let i=0;i<=n;i++){
       const f=i/n,u=f*TAU,sy=sin(u),sx=cos(u);
       const relief=style===1?.064*cos(4*u+2*t)+.038*sin(u*7+t*3):
          style===2?.046*sin(4*u+t)+.039*cos(28*t+u*2):
          style===3?.041*sin(17*t+u*3)+.053*cos(u*3+t*2):.018*sin(u*3+7*t);
       const X=x+a*sx*U.x+h*sy*W.x,Y=y+a*sx*U.y+h*sy*W.y,Z=z+a*sx*U.z+h*sy*W.z;
       let edge=1+relief*(metal?.2:1),torn=0,mark=0;
       if(flesh){
         torn=ease(turb(X*4.3+3,Y*4.3,Z*4.3)*5.2+(mat==='hide'||mat==='shadow'?.24:.74));
         const fibre=noise3(sx*3.4+9,sy*3.4,t*2.6+serial)-.5;
         edge+=.16*turb(X*8,Y*8,Z*8)-.05*torn+.17*fibre*(.35+.65*torn);
         // The near body can afford separate strands and folded skin.
         if(near)edge+=.085*torn*(1-2*abs(noise3(sx*7+serial,sy*7,t*3.4)-.5)-.5)+.075*(1-torn)*(abs(turb(X*19,Y*19,Z*19))-.12)
       }else if(m===1){
         mark=turb(X*17,Y*17,Z*17);
         edge+=.44*min(0,mark+.05)+.20*turb(X*7,Y*7+4,Z*7)+.07*(noise3(sx*5,sy*5,t*3+serial)-.5);
         if(near)edge+=.30*min(0,turb(X*37,Y*37,Z*37)+.09)-.05*abs(noise3(sx*8+serial,sy*8,t*2)-.5)
       }else if(metal)mark=turb(X*11,Y*11,Z*11)
       const dx=(a*sx*U.x+h*sy*W.x)*edge,dy=(a*sx*U.y+h*sy*W.y)*edge,dz=(a*sx*U.z+h*sy*W.z)*edge;
       const shade=tone*(m===3?2.6:(.84+.24*dy/max(a,h)+.12*cos(4*u+t*6))*(.62+.38*ease(9*t))*(style===2?.63+t*.59:1));
       b.pos.push(x+dx,y+dy,z+dz);{
         let r=c.r,g=c.g,q=c.b;const lerp=(e,k)=>{r+=(e.r-r)*k;g+=(e.g-g)*k;q+=(e.b-q)*k};
         if(flesh&&mat!=='pit'){
           const pale=turb(X*6+11,Y*6,Z*6);
           lerp(pigment[pale>.04?'hide':'shadow'],(1-torn)*.8);lerp(pigment.muscle,torn*(mat==='hide'?.75:.25));
           lerp(pigment.pit,.75*ease(.5-abs(torn-.45)*3.4));
           lerp(pigment.sinew,.35*ease(turb(X*13,Y*13+5,Z*13)*6-.7));
         }else if(m===1){lerp(pigment.shadow,.62*ease(turb(X*9+2,Y*9,Z*9)*5+.2));lerp(pigment.pit,.8*ease(-mark*6-.7))}
         else if(metal){lerp(pigment.rust,.62*ease(mark*5.2+.24));lerp(pigment.pit,.6*ease(-mark*6-.6))}
         const drip=m<3?.62*ease(turb(X*21,Y*2.6,Z*21)*5-.35)*sat((Y-.35)*1.6):0;lerp(pigment.clot,drip);
         b.rgb.push(r*shade,g*shade,q*shade);b.soft.push(+(flesh&&mat!=='pit'));b.owner.push(serial)
       }
       b.uv.push(.5*(m&1)+.018+f*.464,.5*(m>>1)+.018+t*.464);
       b.ids.push(ids[0],ids[1],0,0);b.mass.push(1-influence,influence,0,0);
       if(i<n&&j<k){
          const q=start+j*(n+1)+i,r=q+n+1;
          b.tris.push(q,q+1,r,r,q+1,r+1)
       }
     }
   }
 }
 // Forge hardware with hard edges: each band owns its vertices.
 const point=(b,m,id,p,c,k,u,v)=>{
   const w=sat(id[2]),r=turb(p.x*11,p.y*11,p.z*11),rust=.62*ease(r*5.2+.2),grime=.55*ease(-r*6-.5),R=pigment.rust,P=pigment.pit;
   b.pos.push(p.x,p.y,p.z);const mix=q=>(c[q]+(R[q]-c[q])*rust)*(1-grime)+P[q]*grime;
   b.rgb.push(mix('r')*k,mix('g')*k,mix('b')*k);b.uv.push(.5*(m&1)+.018+u*.464,.5*(m>>1)+.018+v*.464);
   b.ids.push(id[0],id[1],0,0);b.mass.push(1-w,w,0,0);b.soft.push(0);b.owner.push(-1)
 };
 const who=(owner,p)=>typeof owner==='number'?[owner,owner,0]:owner(.5,p.x,p.y,p.z);
 function rod(owner,mat,A,B,rings,segments=12){
   const n=max(5,Math.round(segments*budget)),a=new V(...A),d=new V(...B).sub(a),T0=d.clone().normalize(),m=surface[mat],b=m===3?hot:skin,c=pigment[mat];
   const U=new V(1,0,0);if(abs(T0.x)>.8)U.set(0,0,1);U.addScaledVector(T0,-U.dot(T0)).normalize();const W=new V().crossVectors(T0,U),p=new V();
   const list=[[rings[0][0],.0006],...rings,[rings[rings.length-1][0],.0006]];
   for(let j=0;j+1<list.length;j++){
     const start=b.pos.length/3;
     for(let e=0;e<2;e++)for(let i=0;i<=n;i++){
       const [t,r]=list[j+e],u=i/n*TAU;p.copy(a).addScaledVector(d,t).addScaledVector(U,cos(u)*r).addScaledVector(W,sin(u)*r);
       // End caps take a flat projection, a fan would smear the finish into a star.
       const cap=j===0||j+2===list.length,lid=cap?.45*r/max(list[1][1],list[list.length-2][1]):0;
       point(b,m,who(owner,p),p,c,(m===3?2.6:cap?.86:.8+.3*lattice(i,j,7)),cap?.5+lid*cos(u):i/n,cap?.5+lid*sin(u):.1+.8*sat(t))
     }
     for(let i=0;i<n;i++){const q=start+i,r=q+n+1;b.tris.push(q,q+1,r,r,q+1,r+1)}
   }
   if(m!==3){
     const radius=max(...rings.map(r=>r[1]))*.9;
     for(let j=0;j<4;j++){
       p.copy(a).addScaledVector(d,(j+.5)/4);
       skin.balls.push(p.x,p.y,p.z,radius,-1,1)
     }
   }
 }
 const drum=(owner,mat,A,B,r,n=14)=>rod(owner,mat,A,B,[[0,r*.86],[.03,r*1.12],[.2,r*1.12],[.23,r],[.77,r],[.8,r*1.12],[.97,r*1.12],[1,r*.86]],n);
 function piston(owner,A,B,r){
   const at=t=>A.map((v,i)=>v+(B[i]-v)*t);
   drum(owner,'iron',at(0),at(.58),r,10);rod(owner,'brass',at(.57),at(.64),[[0,r*.9],[1,r*.9]],10);rod(owner,'iron',at(.62),at(1),[[0,r*.46],[1,r*.46]],8)
 }
 function hoop(owner,mat,O,axis,rx,ry,t,w,span=[0,360],segments=28){
   const A=new V(...axis).normalize(),U=new V(1,0,0);if(abs(A.x)>.8)U.set(0,0,-1);U.addScaledVector(A,-U.dot(A)).normalize();
   const W=new V().crossVectors(A,U),m=surface[mat],c=pigment[mat],arc=(span[1]-span[0])/360,n=max(5,Math.round(segments*budget*arc)),p=new V(),e=new V();
   const corner=[[-1,-1],[1,-1],[1,1],[-1,1]],shut=arc===1;
   for(let k=0;k<4;k++){
     const start=skin.pos.length/3;
     for(let i=0;i<=n;i++)for(let q=0;q<2;q++){
       const u=(span[0]+(span[1]-span[0])*i/n)*PI/180,[x,y]=corner[(k+q)%4],chip=x>0?.86+.24*lattice(i%n,3,9):1;
       e.set(0,0,0).addScaledVector(U,cos(u)*rx).addScaledVector(W,sin(u)*ry);p.set(...O).add(e).addScaledVector(e.normalize(),t*x).addScaledVector(A,w*y*chip);
       point(skin,m,who(owner,p),p,c,.82+.24*lattice(i%n,k,5),(i%8)/8,.2+.5*q)
     }
     for(let i=0;i<n;i++){const q=start+2*i;skin.tris.push(q,q+2,q+1,q+1,q+2,q+3)}
   }
   if(!shut)for(const i of [0,n]){
     const start=skin.pos.length/3,u=(span[0]+(span[1]-span[0])*i/n)*PI/180;
     for(const [x,y] of corner){
       e.set(0,0,0).addScaledVector(U,cos(u)*rx).addScaledVector(W,sin(u)*ry);
       p.set(...O).add(e).addScaledVector(e.normalize(),t*x).addScaledVector(A,w*y);
       point(skin,m,who(owner,p),p,c,.8,.3+.1*x,.4+.1*y)
     }
     skin.tris.push(...(i?[start,start+2,start+1,start,start+3,start+2]:[start,start+1,start+2,start,start+2,start+3]))
   }
 }
 const bolt=(owner,p,d,r=.016)=>rod(owner,'brass',p.map((v,i)=>v-d[i]*.02),p.map((v,i)=>v+d[i]*.022),[[0,r],[.8,r],[1,r*.6]],7);
 const bend=(a,b,start,end)=>u=>[a,b,ease((u-start)/(end-start))];
 function lobe(id,mat,x,y,z,r,h,d,n=10,k=7,s=0,tone=1){
   tube(id,mat,[[x,y,z-d,.001],[x,y,z-d*.65,r*.73,h*.75],[x,y,z,r,h],[x,y,z+d*.72,r*.67,h*.65],[x,y,z+d,.001]],n,k,s,tone)
 }
 const mantle=(t,x,y,z)=>z<.34?[rump,chest,ease((z+.66)/.78)]:[chest,neck,ease((z-.34)/.38)];

 if(weaver){
   // High abdomen with open spiracles beneath a split mineralised keel.
   tube(mantle,'hide',[[0,1.24,-1.43,.025],[0,1.48,-1.18,.39,.36],[0,1.45,-.83,.57,.54],
    [0,1.18,-.46,.54,.57],[0,1.07,.01,.67,.44],[0,1.09,.44,.55,.43],[0,.96,.72,.24]],24,23,1);
   for(let i=0;i<6;i++){
     const z=.28-i*.263,y=1.39+i*.106,v=.51-.009*i-(i===5?.115:0);
     for(const s of [-1,1]){
       tube(mantle,i%2?'armor':'scute',[[.045*s,y+.06,z+.11,.025],[.27*s,y+.03,z,v*.28,.179],
         [v*s,y-.091,z-.104,.182,.19],[(v+.09)*s,y-.34,z-.145,.116,.129],[(v-.033)*s,y-.506,z-.19,.012]],12,10,2);
       tube(mantle,'black',[[.28*s,y,z,.109],[.52*s,y+.087,z-.17,.098],[.69*s,y+.237,z-.436,.012],[.78*s,y+.231,z-.605,.001]],9,8,2);
       if(!far)lobe(mantle,'blood',s*(v+.136),y-.28,z+.027,.042,.063,.05,7,5);
     }
   }
   tube(rump,'armor',[[0,1.56,-1.07,.27],[0,1.71,-1.36,.18],[0,1.94,-1.57,.086],[0,2.13,-1.51,.003]],14,12,2)
 }else{
   tube(mantle,'hide',[[0,1.04,-1.08,.014],[0,1.02,-.84,.37,.386],[0,.99,-.56,.35,.34],
    [0,.97,-.37,.26,.284],[0,1.01,-.07,.395,.452],[0,1.087,.26,.49,.546],[0,1.16,.51,.43,.429],[0,1.1,.75,.28,.32],[0,1.08,.87,.13]],26,28,3);
   for(let i=0;i<9;i++){
     const z=.42-i*.159,y=1.51+.086*cos((z-.29)*4.7)-.19*ease((.01-z)/.47),r=1.08-.46*i/8;
     tube(mantle,i%3?'armor':'ash',[[0,y-.13,z+.09,.16*r,.14],[0,y+.049,z,.14*r,.116],[0,y+.11,z-.114,.076,.047],[0,y+.205*r,z-.31,.004]],11,8,2);
   }
   // Tapered, jointed flensing tail.
   let parent=rump;
   const chain=[[0,1.09,-.8],[0,1.04,-1.24],[0,.881,-1.68],[0,.959,-2.029],[0,1.207,-2.386]];
   for(let i=0;i<4;i++){
      const A=chain[i],B=chain[i+1],r=.126-i*.019;
      const id=bone('Whip '+i,parent,...A);
      tail.push(id);
      tube(bend(parent,id,0,.23),'shadow',[[...A,r*1.24], [0,(A[1]+B[1])*.5,(A[2]+B[2])*.5,r],[...B,r*.92]],10,8,2);
      for(const s of [-1,1])tube(id,'horn',[[s*r*.4,A[1],A[2],r*.62],[s*r*.65,A[1]+.092,A[2]-.115,r*.47],[s*.112,A[1]+.163,A[2]-.293,.003]],7,6,2);
      parent=id
   }
   tube(parent,'black',[[0,1.04,-2.19,.034],[0,1.19,-2.344,.098,.18],[0,1.39,-2.49,.057,.14],[0,1.62,-2.706,.002]],11,9,2);
   for(let s of [-1,1]){
     // Ribs taper into the soft abdominal wall. Little tissue remains on the flanks.
     for(let i=0;i<6;i++){
       const z=.34-i*.14,y=1.31-i*.042,x=.463-i*.027;
       tube(mantle,'muscle',[[s*x*.48,y+.13,z-.09,.08],
        [s*x*.94,y,z,.12,.111],[s*(x+.012),y-.25,z+.091,.098,.081],[s*x*.62,y-.452,z+.087,.054],
        [s*.094,y-.59,z+.027,.003]],10,10,3);
       tube(mantle,i<4?'ash':'sinew',[[s*x*.62,y+.142,z-.04,.064],[s*x*.99,y+.018,z+.064,.046],
         [s*(x+.019),y-.169,z+.123,.045],[s*(x-.039),y-.357,z+.119,.028],[s*x*.54,y-.477,z+.087,.002]],9,10,1)
     }
     tube(mantle,'scute',[[s*.24,1.2,-.53,.11],[s*.276,1.35,-.683,.137],[s*.37,1.53,-1.01,.081],[s*.446,1.565,-1.32,.001]],11,11,2);
     // A scarified organic cable emerges beneath the shoulder graft.
     tube(mantle,'iron',[[s*.314,1.44,.17,.063],[s*.461,1.22,.132,.041],[s*.561,1.03,-.056,.043],
      [s*.42,.903,-.462,.042],[s*.27,1.13,-.699,.035]],9,19,2);
   }
 }

 // The crest enfolds a thin-walled heart, with a visible fissure on the forehead.
 tube(bend(neck,skull,0,.46),'shadow',[[0,1.16,.48,.29,.32],[0,1.11,.68,.33,.336],[0,1.09,.91,.35,.361],
  [0,1.041,1.08,.276,.205],[0,.964,1.217,.18,.106],[0,.976,1.295,.031]],20,20,1);
 const cy=weaver?1.316:1.346;
 lobe(core,weaver?'lava':'blood',0,cy,.978,weaver?.102:.121,weaver?.248:.139,.15,18,14,3);
 for(let s of [-1,1]){
   // The arch transmits recoil toward the folded neck muscle. Crossed
   // vessels partially obscure the heat source from oblique angles.
   tube(skull,weaver?'armor':'ash',[[s*.023,1.118,1.201,.012],[s*.109,1.212,1.133,.038],[s*.16,1.36,1.044,.048],
      [s*.124,1.471,.939,.028],[s*.037,1.511,.839,.009]],11,13,1);
   if(!far)for(let j=0;j<3;j++){
     const u=.102-j*.045,y=cy-.064+.058*j;
     tube(core,j===2?'sinew':'lip',[[s*.162,y-.022,1.017,.029],[s*(u+.027),y,1.086,.017],[s*u,y+.037,1.113,.011],
       [s*(u-.052),y+.054,1.133,.006]],6,8,3)
   }
 }
 if(weaver){
   for(let i=0;i<4;i++)for(const s of [-1,1]){
      const y=.723+i*.168,z=1.038-.034*i;
      tube(skull,'black',[[s*.29,y,z-.127,.066],[s*.364,y+.13,z-.164,.074],[s*(.478+.037*i),y+.241,z-.224,.036],
        [s*(.617+.074*i),y+.443,z-.248,.001]],10,9,2)
   }
   // A feeding aperture lined with concentric rows of curved barbs.
   lobe(skull,'pit',0,.968,1.151,.225,.26,.112,19,14);
   for(let i=0;i<22;i++){
      const a=i*TAU/22,d=.16+.036*cos(5*a),sx=sin(a),y=cos(a);
      const owner=y<-.25?jaw:skull;
      tube(owner,i%2?'sinew':'tooth',[[sx*.208,.96+y*.257,1.116,.036],[sx*.216,.96+y*.217,1.225+.06*noise3(i*2.3,1,4),.014+.016*noise3(i*3.1,5,2)],
        [sx*d,.96+y*d,1.311,.019],[sx*(d-.047),.96+y*(d-.047),1.276,.001]],8,7,1)
   }
   for(let j=-2;j<=2;j++){
      const d=j*.057;
      tube(jaw,j%2?'lip':'muscle',[[d,.892,1.235,.031],[d*1.33,.744,1.329,.038],
        [d*1.54,.616+.042*sin(j),1.311,.021],[d,.401+.086*cos(j*4),1.224,.001]],8,9,3)
   }
 }
 for(let s of [-1,1]){
   const sid=bone(s===1?'Maxilla.R':'Maxilla.L',skull,s*.241,.971,1.023);fangs.push(sid);
   if(!weaver){
   // The eyelid and brow frame a narrow, recessed orbital cleft.
   tube(skull,'bone',[[s*.049,1.168,1.137,.017],[s*.174,1.202,1.11,.043,.064],[s*.273,1.27,.996,.081,.095],
    [s*.301,1.351,.859,.062,.094],[s*.332,1.483,.71,.003]],12,13,1);
   tube(skull,'pit',[[s*.082,1.079,1.145,.012],[s*.167,1.112,1.134,.061,.064],[s*.283,1.145,1.056,.067],[s*.355,1.184,.94,.012]],10,10,3);
   tube(skull,'pit',[[s*.11,1.082,1.158,.02],[s*.2,1.112,1.168,.05,.043],[s*.29,1.15,1.09,.04],[s*.33,1.17,1.03,.004]],10,8,3);
   tube(skull,'eye',[[s*.160,1.094,1.216,.002],[s*.205,1.109,1.212,.020,.015],[s*.254,1.134,1.170,.002]],9,7,0,1.75);
   tube(skull,'horn',[[s*.162,1.3,.897,.128,.105],[s*.228,1.421,.762,.116],[s*.323,1.509,.582,.087],
    [s*( .27),1.657,.36,.051],[s*(weaver?.47:.227),1.734,.175,.002]],14,16,2);
   tube(skull,'ash',[[s*.116,.96,1.202,.038],[s*.217,1.01,1.128,.053],[s*.327,1.058,1.008,.075],[s*.402,1.13,.817,.06],[s*.506,1.243,.643,.002]],10,10,1);
   }
   for(let j=0;j<3;j++){
      const x=s*(.303+j*.028);
      tube(skull,'muscle',[[s*.197,.855,1.129,.026],[x,.95,.987-j*.066,.038],
         [x,1.087,.837-j*.052,.046],[s*.208,1.245,.62,.018]],8,8,3);
      if(!far)tube(core,j===1?'muscle':'lip',[[.18*s,cy+.023,.927,.023],[s*(.136-j*.019),cy-.074,.993,.024],
         [s*(.096-j*.026),cy-.051,1.068,.014],[.015*s,cy+.027,1.076,.003]],7,8,3)
   }
   if(weaver){
     // Double-jointed scythes and recessed eyes on the palps.
     tube(sid,s<0?'iron':'armor',[[s*.254,1.01,.992,.103],[s*.35,.925,1.2,.106,.12],[s*.365,.731,1.26,.092],
      [s*.274,.563,1.306,.052],[s*.093,.495,1.369,.002]],13,14,2);
     tube(sid,s<0?'iron':'bone',[[s*.348,.838,1.224,.053],[s*.312,.749,1.31,.039],[s*.173,.721,1.41,.001]],9,8,1);
     for(let j=0;j<3;j++){
       const x=s*(.231+.016*j);
       lobe(skull,'pit',x,1.157+j*.071,1.131-j*.072,.073,.069,.065,9,7);
       lobe(skull,'lava',x,1.157+j*.071,1.194-j*.072,.021,.020,.017,8,6,0,1.75)
     }
   }else{
     tube(sid,'tooth',[[s*.158,.94,1.242,.041],[s*.193,.854,1.247,.05],[s*.199,.727,1.208,.033],[s*.164,.599,1.14,.002]],12,11,1);
     tube(skull,'black',[[s*.34,1.186,.793,.09],[s*.446,1.211,.577,.058],[s*.534,1.267,.166,.003]],10,11,2)
   }
 }

 if(!weaver){
 // Recessed, wet palate and irregular serrations. All teeth stay on their gum.
 lobe(bend(skull,jaw,0,.87),'pit',0,.861,1.021,.213,.194,.196,14,10);
 tube(skull,'ash',[[0,1.152,1.006,.122,.132],[0,1.07,1.175,.135,.116],
   [0,.987,1.319,.151,.093],[0,.931,1.375,.047,.051]],14,11,1);
 for(const s of [-1,1]){
   tube(skull,'pit',[[s*.03,1.128,1.262,.006],[s*.04,1.105,1.292,.024,.017],[s*.042,1.058,1.346,.027,.019],[s*.032,1.012,1.384,.018,.014],[s*.024,.985,1.396,.003]],9,8,3);
   tube(skull,'pit',[[s*.19,1.02,1.17,.012],[s*.262,.985,1.09,.05,.07],[s*.318,.99,.96,.05,.064],[s*.33,1.02,.86,.01]],9,8,3);
   if(!far)for(let j=0;j<3;j++)tube(bend(skull,jaw,.1,.9),'sinew',[
     [s*(.262+j*.012),1.0,1.1-j*.07,.017],[s*(.25+j*.018),.925,1.075-j*.07,.009],[s*(.232+j*.012),.84,1.05-j*.06,.016]],6,6,3)
 }
 tube(jaw,'hide',[[0,.924,.757,.172],[0,.832,.935,.23,.123],[0,.78,1.079,.209,.106],[0,.767,1.316,.134,.065],[0,.81,1.374,.013]],15,13,1);
 tube(jaw,'lip',[[0,.807,.954,.106,.073],[0,.846,1.107,.116,.04],[0,.82,1.265,.094,.018],[0,.82,1.34,.001]],12,10,3);
 for(let j=0;j<2;j++)for(let s of [-1,1]){
   const owner=j?jaw:skull,Y=j?.804:.941;
   tube(owner,'gum',[[s*.211,Y,.943,.064],[s*.182,Y,1.181,.033],[s*.126,Y,1.299,.034],[s*.005,Y,1.35,.023]],10,11,3);
   for(let i=0;i<9;i++){
     if(far&&i%3)continue;
     const x=s*(.218-.18*(i/8)**2),z=.985+.361*sin(i*.175),length=(j?.092:.118)*(.34+1.0*noise3(i*3.7+s*9,j*5.1,2))*(j?1:-1);
     tube(owner,'tooth',[[x,Y,z,.018],[x*.996,Y+.43*length,z+.009,.016],[x*.944,Y+length,z-.023,.001]],7,4,1);
   }
   if(j&&near)tube(bend(skull,jaw,0,1),'sinew',[[s*.22,.938,1.052,.009],[s*.24,.871,1.077,.004],[s*.21,.846,1.128,.008]],5,7);
 }

 }
 if(!weaver){
   // Muzzle brace, jaw strap and a rail clamped over the spine.
   hoop(skull,'iron',[0,.985,1.075],[0,-.1,1],.262,.232,.011,.026,[-12,192]);hoop(skull,'iron',[0,.965,1.255],[0,-.15,1],.186,.158,.010,.022,[-8,188]);
   for(const s of [-1,1]){
     tube(skull,'iron',[[s*.27,.985,1.02,.012,.03],[s*.266,.975,1.1,.012,.032],[s*.2,.96,1.25,.011,.027],[s*.15,.95,1.33,.008,.016]],8,6);
     bolt(skull,[s*.274,.98,1.075],[s,0,0]);bolt(skull,[s*.2,.96,1.255],[s,0,.2]);bolt(skull,[s*.1,1.13,1.235],[s*.4,.9,0],.012)
   }
   hoop(jaw,'iron',[0,.83,1.13],[0,.05,1],.212,.112,.011,.026,[176,364]);
   const saddle=[[.27,1.087,.52,.59],[-.03,1.02,.43,.485],[-.36,.975,.3,.325],[-.68,1.0,.385,.4]];
   for(const [z,y,rx,ry] of saddle)hoop(mantle,'iron',[0,y,z],[0,0,1],rx,ry,.013,.034,[34,146],30);
   for(const s of [-1,1])for(let i=0;i<3;i++){
     const [z,y,rx,ry]=saddle[i],[Z,Y,RX,RY]=saddle[i+1];
     rod(mantle,i%2?'brass':'iron',[s*rx*.42,y+ry*.93,z],[s*RX*.42,Y+RY*.93,Z],[[0,.024],[.1,.03],[.16,.018],[.84,.018],[.9,.03],[1,.024]],8);
     bolt(mantle,[s*rx*.72,y+ry*.715,z],[s*.7,.7,0],.02)
   }
   const tailPoints=[[0,1.09,-.8],[0,1.04,-1.24],[0,.881,-1.68],[0,.959,-2.029],[0,1.207,-2.386]];
   for(let i=0;i<tail.length;i++){
     const A=tailPoints[i],B=tailPoints[i+1],r=.142-i*.021;
     hoop(tail[i],'iron',[0,A[1]+.4*(B[1]-A[1]),A[2]+.4*(B[2]-A[2])],
       [0,B[1]-A[1],B[2]-A[2]],r,r,.012,.03,[0,360],18)
   }
 }else{
   // Two pressure flasks ride in saddles over the abdomen and feed the crest.
   for(const s of [-1,1]){
     drum(mantle,'iron',[s*.155,1.98,-.36],[s*.165,2.06,-.93],.088,14);rod(mantle,'brass',[s*.155,1.975,-.30],[s*.155,1.98,-.36],[[0,.03],[.5,.05],[1,.05]],9);
     tube(bend(chest,skull,.45,.95),s>0?'brass':'iron',[[s*.155,1.975,-.31,.018],[s*.2,1.95,-.08,.02],[s*.3,1.72,.24,.022],[s*.3,1.5,.62,.021],[s*.17,1.45,.83,.016]],7,14)
   }
   hoop(mantle,'iron',[0,1.45,-.52],[0,-.12,1],.60,.66,.014,.04,[52,128],26);hoop(mantle,'iron',[0,1.49,-.82],[0,-.12,1],.60,.655,.014,.04,[52,128],26);
   hoop(rump,'iron',[0,1.49,-1.17],[0,.12,1],.44,.42,.016,.04,[0,360],30);for(let i=0;i<6;i++){const u=i*TAU/6+.4;bolt(rump,[.46*cos(u),1.49+.44*sin(u),-1.17],[cos(u),sin(u),0],.022)}
   hoop(skull,'iron',[0,1.08,.86],[0,-.1,1],.385,.40,.014,.05,[96,206],24);
   for(const a of [112,150,190])bolt(skull,[.40*cos(a*PI/180),1.08+.415*sin(a*PI/180),.86],[cos(a*PI/180),sin(a*PI/180),0],.018)
 }
 // Attach digitigrade legs in diagonal support groups. The Widow has four
 // pairs of splayed, vaulted legs with everted knees and single chisel feet.
 const count=weaver?4:2;
 for(let i=0;i<count;i++)for(let s of [-1,1]){
   const front=i===0,fore=i<count/2,tip=weaver?.125:.104;
   const parent=fore?chest:rump,index=legs.length,group=(i+(s>0?1:0))%2;
   const H=weaver?[s*[.405,.471,.46,.42][i],1.064+.056*i,.458-i*.423]:
     [s*(fore?.366:.287),fore?1.188:1.049,fore?.467:-.732];
   const K=weaver?[s*[1.06,1.23,1.206,.962][i],[1.668,1.817,1.694,1.49][i],[.978,.328,-.547,-1.227][i]]:
    [s*(fore?.481:.404),fore?.664:.623,fore?.126:-.348];
   const A=weaver?[s*[1.249,1.502,1.434,1.16][i],tip,[1.117,.36,-.745,-1.548][i]]:
    [s*(fore?.531:.466),tip,fore?.683:-.908];
   const upper=bone('Coxa '+index,parent,...H),lower=bone('Tibia '+index,upper,...K),paw=bone('Talon '+index,lower,...A);
   const digit=bone('Claws '+index,paw,A[0],tip*.79,A[2]+(weaver?.036:.103));
   legs.push({upper,lower,paw,digit,s,i,group,fore,front,H,K,A});
   const sep=(p,q,t,r,dx=0,dy=0,dz=0,depth=r)=>[
     p[0]+(q[0]-p[0])*t+s*dx,p[1]+(q[1]-p[1])*t+dy,p[2]+(q[2]-p[2])*t+dz,r,depth
   ];
   const b0=bend(parent,upper,.02,.42),b1=bend(upper,lower,.02,.21),b2=bend(lower,paw,.05,.38);
   if(weaver){
     const graft=i===1&&s<0||i===2&&s>0;
     tube(b0,'lip',[sep(H,K,-.16,.083),sep(H,K,.07,.154),sep(H,K,.56,.094),sep(H,K,.91,.081),sep(H,K,1.085,.018)],14,12,1);
     tube(upper,'scute',[sep(H,K,.17,.042),sep(H,K,.35,.121,0,.036),sep(H,K,.71,.13,.013,.04),sep(H,K,.97,.137),sep(H,K,1.08,.04)],12,10,2);
     tube(upper,'ash',[sep(H,K,.49,.041,0,.12),sep(H,K,.9,.066,0,.074),sep(H,K,1.15,.045,0,.106),sep(H,K,1.28,.001,0,.18)],9,9,2);
     // The knee spurs break up the silhouette of the dorsal spines.
     if(!graft)for(let j=0;j<(far?1:3);j++){
       const f=.09+.136*j;
       tube(lower,j===0?'horn':'bone',[sep(K,A,f,.059,.045),sep(K,A,f-.028,.041,.155),sep(K,A,f-.113,.001,.234)],8,7,2);
     }
     if(graft){
       // Lost walking legs were replaced with telescoping pile drivers.
       const f=[K[0]-H[0],0,K[2]-H[2]],l=hypot(f[0],f[2]),side=[-f[2]/l*.13,0,f[0]/l*.13];
       const P=(t,k=0,o=0)=>[K[0]+(A[0]-K[0])*t+side[0]*k+f[0]/l*o,K[1]+(A[1]-K[1])*t,K[2]+(A[2]-K[2])*t+side[2]*k+f[2]/l*o];
       drum(lower,'iron',P(0,-1.1),P(0,1.1),.118,16);
       hoop(upper,'iron',sep(H,K,.74,0).slice(0,3),[K[0]-H[0],K[1]-H[1],K[2]-H[2]],.135,.135,.014,.04,[0,360],20);
       rod(lower,'iron',P(0),P(.98),[[0,.082],[.3,.078],[.31,.094],[.36,.094],[.37,.062],[.6,.06],[.61,.076],[.65,.076],[.66,.042],[1,.036]],12);
       for(const k of [-1,1])rod(lower,'brass',P(.04,k*.85),P(.62,k*.5),[[0,.026],[.5,.026],[.52,.015],[1,.015]],8);
       piston(b1,[K[0]-(K[0]-H[0])*.42,K[1]-(K[1]-H[1])*.42-.15,K[2]-(K[2]-H[2])*.42],P(.36,0,-.07),.038);
       tube(paw,'iron',[P(.9).concat(.05),P(.97).concat(.07),[A[0],.06,A[2],.05],[A[0],.004,A[2],.002]],10,6)
     }else tube(b1,'black',[sep(K,A,-.045,.026),sep(K,A,.033,.141),sep(K,A,.23,.128,.057),sep(K,A,.55,.083,.032),
       sep(K,A,.826,.055,-.02),sep(K,A,.991,.042),sep(K,A,1.027,.006)],13,16,1);
     if(!graft)tube(lower,'ash',[sep(K,A,.078,.047,.064,0,.049),sep(K,A,.213,.063,.073,0,.092),sep(K,A,.536,.031,.036,0,.068),sep(K,A,.724,.001,0,0,.057)],9,10,2);
     if(!graft)tube(lower,'vein',[sep(K,A,.041,.041,-.108),sep(K,A,.278,.033,-.11),sep(K,A,.678,.021,-.078),sep(K,A,.917,.008,-.048)],8,9,3);
     if(!graft)for(let j=0;j<(near?13:0);j++){
       // Coarse bristles break the clean outline of each shank.
       const f=.1+.062*j,u=j*2.4+i,x=cos(u),z=sin(u),r=.13-.085*f;
       tube(lower,'horn',[sep(K,A,f,.0075,r*x,0,r*z),sep(K,A,f+.03,.005,(r+.05)*x,-.01,(r+.05)*z),sep(K,A,f+.075,.0008,(r+.10)*x,-.03,(r+.10)*z)],4,2,2)
     }
     if(!graft)tube(b2,'armor',[[A[0],.273,A[2],.028],[A[0],.168,A[2],.05],[A[0]+s*.014,.084,A[2]+.03,.043],[A[0]+s*.05,.02,A[2]+.09,.001]],9,8,2);
     tube(digit,graft?'iron':'horn',[[A[0],.13,A[2]+.01,.036],[A[0]+s*.05,.085,A[2]+.055,.034],[A[0]+s*.085,.003,A[2]+.12,.001]],9,8,1);
     if(!far)tube(upper,'blood',[sep(H,K,.017,.021,.066,-.123),sep(H,K,.39,.019,0,-.099),sep(H,K,.75,.006,.03,-.074)],6,7)
   }else{
     const upperColor=fore?'muscle':'hide',r=fore?.217:.245,graft=front&&s>0;
     tube(b0,upperColor,[sep(H,K,-.414,.035,-.031),sep(H,K,-.174,r*.82),sep(H,K,.023,r,.035,0,0,.285),
      sep(H,K,.379,.179,.054,0,0,.221),sep(H,K,.681,.136),sep(H,K,.971,.118),sep(H,K,1.14,.031)],16,14,3);
     tube(upper,'armor',[sep(H,K,-.54,.001,.059,.019,-.211),sep(H,K,-.28,r*.67,.089,.055,0,.206),sep(H,K,.008,r*.81,.092,.036,0,.262),
       sep(H,K,.257,.15,.12,0,0,.166),sep(H,K,.45,.046,.126),sep(H,K,.53,.002,.087)],16,14,1);
     for(let j=0;j<3;j++){
       const d=-.263+j*.154;
       tube(upper,j?'horn':'ash',[sep(H,K,d,.097,.132),sep(H,K,d-.042,.078,.24,.063,-.045),sep(H,K,d-.119,.046,.296,.112,-.16),
         sep(H,K,d-.211,.001,.359,.146,-.329)],9,9,2);
       if(!far)tube(upper,j===1?'lip':'gum',[sep(H,K,.087,.019,.117,.046,.146-j*.116),
         sep(H,K,.392,.062,.198,.024,.162-j*.116),sep(H,K,.671,.044,.142,0,.087-j*.066),
         sep(H,K,.93,.015,.074,0,.041-j*.046)],8,9,3);
     }
     const sign=fore?1:-1;
     if(graft){
       // The right foreleg ends at the knee. A foundry strut carries the rest.
       hoop(upper,'iron',sep(H,K,.7,0).slice(0,3),[K[0]-H[0],K[1]-H[1],K[2]-H[2]],.158,.158,.012,.034);
       for(let j=0;j<6;j++){
         const u=j*TAU/6+.3;
         tube(upper,'iron',[sep(H,K,.5,.004,.158*cos(u),0,.158*sin(u)),
           sep(H,K,.6,.013,.166*cos(u),0,.166*sin(u)),sep(H,K,.74,.017,.17*cos(u),0,.17*sin(u)),
           sep(H,K,.93,.014,.13*cos(u),0,.13*sin(u))],6,4)
       }
       drum(lower,'iron',[K[0]-.15,K[1],K[2]],[K[0]+.15,K[1],K[2]],.108,16);rod(lower,'brass',[K[0]+.15,K[1],K[2]],[K[0]+.175,K[1],K[2]],[[0,.06],[1,.05]],10);
       for(const j of [-1,1])rod(lower,'iron',[K[0]+.075*j,K[1],K[2]],[A[0]+.06*j,A[1]+.03,A[2]-.02],[[0,.05],[.42,.044],[.44,.056],[.52,.056],[.54,.036],[1,.034]],10);
       piston(lower,[K[0],K[1]+.06,K[2]+.15],[A[0],A[1]+.13,A[2]+.03],.04);
       tube(lower,'iron',[sep(K,A,.1,.05,0,.1,0,.012),sep(K,A,.24,.094,0,.112,0,.02),sep(K,A,.52,.08,0,.092,0,.02),sep(K,A,.74,.044,0,.07,0,.012)],10,6);
       drum(paw,'iron',[A[0]-.1,A[1]+.05,A[2]-.02],[A[0]+.1,A[1]+.05,A[2]-.02],.062,12);
       if(!far)for(const j of [-1,1])tube(b1,'brass',[sep(H,K,.62,.012,.14*j,0,-.08),sep(K,A,-.02,.014,.16*j,0,-.08),sep(K,A,.4,.013,.11*j,0,-.1),sep(K,A,.86,.01,.06*j,0,-.05)],6,9);
     }else tube(b1,'hide',[sep(K,A,-.08,.038),sep(K,A,.04,.143),sep(K,A,.23,.14,.014),
       sep(K,A,.546,.111,-.014,0,-.076*sign),sep(K,A,.803,.077,0,0,-.028*sign),sep(K,A,1.06,.064)],16,14,3);
     if(!graft)tube(lower,'bone',[sep(K,A,.079,.075,.092),sep(K,A,.267,.096,.084,0,-.055*sign),sep(K,A,.548,.069,.056,0,-.084*sign),
      sep(K,A,.773,.044,.047,0,-.047*sign),sep(K,A,.926,.004,.051)],11,10,1);
     if(!graft)for(const j of [-1,1]){
       tube(lower,'muscle',[sep(K,A,.055,.025,-.064,0,.033*j),sep(K,A,.265,.076,-.061,0,.107*j),
       sep(K,A,.561,.042,-.05,0,.089*j),sep(K,A,.916,.018,-.007,0,.037*j)],9,10,3);
     }
     tube(b2,graft?'iron':'shadow',[sep(K,A,.871,.064),[A[0],.141,A[2]-.042,.111,.102],[A[0],.105,A[2]+.017,.148,.085],
       [A[0],.088,A[2]+.151,.162,.072],[A[0],.077,A[2]+.226,.017]],11,8,1);
     for(let j=-1;j<=1;j++){
       const x=A[0]+.109*j,z=A[2]+(1-abs(j))*.032;
       tube(digit,graft?'iron':'lip',[[A[0]+.061*j,.11,z+.054,.038],[x,.095,z+.166,.064],[x,.081,z+.212,.052],[x,.071,z+.253,.01]],9,7,3);
       tube(digit,graft?'iron':'horn',[[x,.111,z+.17,.029],[x,.121,z+.218,.047],[x+.026*j,.094,z+.284,.032],[x+.037*j,.012,z+.345,.001]],9,8,2)
     }
   }
 }
 // Lower tessellation reduces self-occlusion. Match area-weighted linear
 // luminance to the near body without changing emissive organs.
 const tone=far?(weaver?.95:.94):1;
 return {joints,legs,tail,fangs,chest,rump,neck,skull,jaw,core,skin:finish(skin,tone),hot:level===1?finish(hot):null}
}

function materialSet(weaver,strain,tears,beat){
 const tex=striations();
 const coat=new T.MeshStandardMaterial({vertexColors:true,...tex});
 const radiant=new T.MeshBasicMaterial({vertexColors:true,map:tex.map});
 if(weaver)coat.color.setRGB(.82,.91,1.06);
 else if(strain===1)coat.color.setRGB(.71,.59,.5);
 else if(strain===2)coat.color.setRGB(1.03,1.27,1.32);
 coat.customProgramCacheKey=()=>'beast-skin-2';
 radiant.customProgramCacheKey=()=>'beast-organ-1';
 radiant.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 restPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrestPoint=position;');
    shader.fragmentShader='varying vec3 restPoint;\n'+shader.fragmentShader;
    kindle(shader,'restPoint',5.2)
 };
 coat.onBeforeCompile=shader=>{
    shader.uniforms.scars={value:tears};shader.uniforms.beat=beat;
    shader.vertexShader='varying vec3 restPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrestPoint=position;');
    shader.fragmentShader='varying vec3 restPoint;uniform vec4 scars[3];uniform float beat;\n'+shader.fragmentShader
     .replace('#include <color_fragment>',`#include <color_fragment>
      float exposed=1.-step(.5,max(vMapUv.x,vMapUv.y));
      float lesion=0.;
      if(scars[0].w>0.)for(int n=0;n<3;n++){
        vec3 wound=(restPoint-scars[n].xyz)*vec3(1.04,1.23,.78);
        lesion=max(lesion,1.-length(wound)/max(.001,scars[n].w));
      }
      float split=lesion+.32*(sampledDiffuseColor.r-.67)+.051*sin(91.*restPoint.y);
      float cut=smoothstep(.042,.23,lesion)*smoothstep(.06,.36,split);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.265,.007,.005)*(.14+.73*sampledDiffuseColor.r),cut);
      diffuseColor.rgb*=1.-.52*smoothstep(.59,.77,split);
     `)
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.178,cut);')
     .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      vec3 vein=restPoint-vec3(0.,1.32,.95);
      float perfusion=exp(-dot(vein,vein)*9.);
      float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      totalEmissiveRadiance+=vec3(1.,.091,.021)*(.034*fresnel*exposed+.087*perfusion*beat);
     `);
    flay(shader,'restPoint')
 };
 return [coat,radiant]
}
const makeLeg=(p,joints)=>{
 const hip=new V(...p.H),knee=new V(...p.K),foot=new V(...p.A);
 const axis=foot.clone().sub(hip).normalize();
 const first=knee.clone().sub(hip),second=foot.clone().sub(knee),a=first.length(),b=second.length();
 const pole=first.clone().addScaledVector(axis,-first.dot(axis)).normalize();
 const upper=joints[p.upper],lower=joints[p.lower],paw=joints[p.paw],digit=joints[p.digit];
 const q1=new Q(),q2=new Q(),inv=new Q(),origin=new V(),pivot=new V(),end=new V(),tilt=new T.Euler(0,0,0,'YXZ');
 first.normalize();second.normalize();
 const toe=new V();
 // Reorient both links in model space, then remove their parents' rotations.
 // Use an exponential approach to full extension so knees never flip at reach.
 function solve(centre,basis,target,pitch,yaw,roll,curl){
   origin.copy(upper.position).applyQuaternion(basis).add(centre);
   axis.subVectors(target,origin);
   const len=axis.length();if(len<1e-6)axis.set(0,-1,0);else axis.multiplyScalar(1/len);
   const rest=a+b-.042;
   const d=max(abs(a-b)+.009,len>rest?rest+.041*(1-exp((rest-len)/.041)):len);
   const span=(a*a-b*b+d*d)/(2*d);
   pivot.copy(pole).addScaledVector(axis,-pole.dot(axis)).normalize()
    .multiplyScalar(sqrt(max(0,a*a-span*span))).addScaledVector(axis,span);
   end.copy(axis).multiplyScalar(d);
   q1.setFromUnitVectors(first,pivot.normalize());
   // Reconstruct the first link before subtracting the second.
   q2.setFromUnitVectors(second,axis.copy(end).addScaledVector(pivot,-a).normalize());
   upper.quaternion.copy(basis).invert().multiply(q1);
   lower.quaternion.copy(q1).invert().multiply(q2);
   paw.quaternion.setFromEuler(tilt.set(pitch,yaw,roll)).premultiply(inv.copy(q2).invert());
   digit.rotation.x=curl;
   toe.copy(origin).add(end);toe.y-=p.A[1]
 }
 return {...p,locked:false,anchor:new V(),toe,solve,target:foot.clone(),yaw:0,tilt:0,roll:0}
};
export function makeBeast(kind,strain=0){
 const weaver=kind==='weaver';
 if(!cache.has(kind))cache.set(kind,[0,1,2].map(i=>pattern(weaver,i)));
 const lod=cache.get(kind),base=lod[0],root=new T.Group(),joints=[];
 root.name=kind;
 for(const {name,bind,parent} of base.joints){
   const j=new T.Bone();j.name=name;j.position.copy(bind);
   if(parent>=0)j.position.sub(base.joints[parent].bind);
   (joints[parent]||root).add(j);joints.push(j)
 }
 root.updateMatrixWorld(true);
 const skeleton=new T.Skeleton(joints),scars=Array.from({length:3},()=>new T.Vector4(0,0,0,0)),beat={value:1};
 const [coat,radiant]=materialSet(weaver,strain,scars,beat);
 const hide=new T.SkinnedMesh(base.skin,coat),organ=new T.SkinnedMesh(lod[1].hot,radiant);
 hide.name=kind+' / carapace';organ.name=kind+' / lymph';
 for(const m of [hide,organ]){
   root.add(m);m.bind(skeleton,new T.Matrix4());m.receiveShadow=m.castShadow=m===hide;
   m.boundingSphere=new T.Sphere(new V(0,1,0),3.36)
 }
 const height=weaver?2.08:1.78,radius=weaver?.86:.70;
 const weak=new V(0,1.33,1.01),head=new V(0,1,.953);
 const chest=joints[base.chest],rump=joints[base.rump],neck=joints[base.neck],skull=joints[base.skull],jaw=joints[base.jaw],core=joints[base.core];
 const legs=base.legs.map(p=>makeLeg(p,joints)),feet=legs.map(l=>l.toe);
 const previous=new V(),delta=new V(),velocity=new V(),local=new V(),direction=new V(),axisY=new V(0,1,0);
 const coilChest=new V(),coilRump=new V(),pelvisCentre=new V(),pelvisQ=new Q(),aim=new V(),spring=new V(),pulse=new V();
 let priorYaw=0,tier=0,lastStep=-1,plantedIndex=0,step=0,period=weaver?1.12:1.25;
 let woundIdx=0,fall=null,forward=1,lateral=0,lean=0,moving=0,air=0,lastAir=0,landing=0,fold=0,stun=0;
 let first=true,aftermath=0,previousMove='',swing=0,wind=0,drive=0,guard=0;
 // The Hound gallops, coils, flies and bites. Each channel is smoothed so an interrupted attack never snaps.
 let gallop=0,coil=0,stretch=0,gather=0,brace=0,snap=0,maul=0,scrape=0,arcTilt=0;
 function marker(v,bone){
   for(let j=bone;j!==root;j=j.parent)v.multiply(j.scale).applyQuaternion(j.quaternion).add(j.position);
   return v.multiply(root.scale)
 }
 function wound(point,damage=10,critical=false){
   local.copy(point).sub(root.position).applyAxisAngle(axisY,-root.rotation.y);
   const k=min(1,damage*.039);
   pulse.x=min(17,pulse.x+k*(critical?13:6));
   pulse.y=T.MathUtils.clamp(pulse.y+k*local.x*16,-17,17);pulse.z=min(12,pulse.z+6*k);
   if(critical)local.set(.1*local.x,1.283,1.072);
   else if(local.z>.88)local.z=min(1.31,local.z);
   scars[woundIdx++%3].set(local.x,local.y,local.z,.13+.17*k)
 }
 function update(dt,state={}){
   dt=min(.05,max(.000001,dt));
   const {distance=0,time=0,speed=0,seed=0,attack:a=0,hurt=0,action='',dead=0}=state;
   const reach=device.lean?max(8.2,distance*1.35):distance;
   const next=reach>18?2:reach<7?0:reach>8.1&&reach<16?1:tier===0&&reach>8.1||tier===2&&reach<16?1:tier;
   if(tier!==next){tier=next;hide.geometry=lod[tier].skin}
   const yaw=root.rotation.y,s=sin(yaw),c=cos(yaw),pos=root.position;
   const t=time+seed+strain*.879;
   const reset=first||pos.distanceToSquared(previous)>6;
   const mix=k=>reset?1-exp(-k*max(dt,.15)):1-exp(-dt*k);
   const rate=1/max(.00001,dt);
   delta.subVectors(pos,previous);previous.copy(pos);
   if(reset){priorYaw=yaw;velocity.set(0,0,0);delta.set(0,0,0)}
   velocity.lerp(delta.multiplyScalar(rate),mix(19));
   const dYaw=yaw-priorYaw;
   lean+=(T.MathUtils.clamp(Math.atan2(sin(dYaw),cos(dYaw))*rate/5,-1,1)-lean)*mix(10);
   priorYaw=yaw;
   const planar=hypot(velocity.x,velocity.z);
   if(planar>.2){
     forward+=((velocity.z*c+velocity.x*s)/planar-forward)*mix(13);
     lateral+=((velocity.x*c-velocity.z*s)/planar-lateral)*mix(13)
   }
   if(state.foot!=null){
     if(lastStep<0||reset){step=0;period=max(.01,state.foot,state.stepLength||period)}
     else if(state.foot>lastStep+.002){step++;period=state.foot}
     lastStep=state.foot;
   }else{
     if(lastStep<0)lastStep=period;
     lastStep-=dt*speed*5.9;
     if(lastStep<=0){step++;lastStep+=period}
   }
   const progress=sat(1-lastStep/period),cycle=step+progress;
   plantedIndex=step%2;
   const plunge=action==='leap',lunge=action==='charge',sweep=action==='sweep',casting=action==='volley'||action==='hex';
   const airborne=plunge&&a>=.19&&a<.55||!!state.vy;
   if(!airborne&&lastAir)landing=1;
   lastAir=+airborne;landing*=exp(-dt*11);
   air+=(Number(airborne)-air)*mix(airborne?14:32);
   moving+=(sat(speed)*(1-air)-moving)*mix(speed>.5?17:12);
   const kick=sweep&&weaver?interval(a,.809,.945,.978,1.09):0;
   if(previousMove==='sweep'&&!action&&weaver)aftermath=.25;
   aftermath=max(0,aftermath-dt);previousMove=action;
   swing+=(max(kick,ease(aftermath*4))-swing)*mix(48);
   wind+=((plunge?interval(a,0,.139,.162,.26):interval(a,0,.276,.396,.524))-wind)*mix(56);
   drive+=(interval(a,.39,.528,lunge?.85:.594,lunge?.97:.834)-drive)*mix(53);
   stun+=((state.stagger>0||action==='stagger'?1:0)-stun)*mix(18);
   guard+=((state.guard||action==='guard'?1:0)-guard)*mix(17);
   const recoil=casting?interval(a,.531,.58,.594,.707)+.69*interval(a,.715,.762,.773,.859):0;
   if(!weaver){
     const flight=plunge?sat((a-.19)/.36):0,to=(v,x,k)=>v+(x-v)*mix(k),bite=sweep;
     gallop=to(gallop,ease((speed-.4)/.38)*moving,9);
     coil=to(coil,plunge?interval(a,0,.12,.172,.205):bite?.62*interval(a,.04,.34,.45,.54):lunge?.8*interval(a,.10,.40,.50,.56):0,46);
     // Full stretch on the way up, everything folded under the belly before the claws come down.
     stretch=to(stretch,plunge?interval(a,.185,.235,.34,.45):lunge?.7*interval(a,.50,.545,.56,.62):0,40);
     gather=to(gather,plunge?interval(a,.34,.46,.52,.60):0,34);
     brace=to(brace,plunge?interval(a,.49,.545,.60,.78):lunge?interval(a,.83,.885,.93,1.02):bite?.7*interval(a,.48,.56,.92,1.):0,36);
     snap=to(snap,bite?interval(a,.44,.535,.90,.985):plunge?.8*interval(a,.50,.56,.60,.72):0,62);
     maul=to(maul,bite?interval(a,.57,.63,.90,.975):0,30);
     scrape=to(scrape,lunge?interval(a,.03,.08,.36,.44):0,30);
     arcTilt=to(arcTilt,plunge&&airborne?.58*(2*flight-1)*ease(flight*7):0,26);
   }
   const trot=1-.82*gallop,breath=sin(3.97*t+.21*sin(1.63*t)),gait=PI*cycle,run=cos(gait-.33)*moving*trot;
   // Extended flight at .71 of a two-step cycle, gathered flight one step later.
   const span=cos(gait-.71*PI)*gallop,heave=cos(2*(gait-.73*PI))*gallop,pitchRun=-cos(gait-.35*PI)*gallop;
   // Teeth in, then the whole neck whips from side to side to tear.
   const shake=maul*sin(41*(a*(state.wind||.91)));
   const crouch=1-ease((state.age??1)/.44),bounce=(.062*sin(2*gait-.27)-.042)*moving*(weaver?.57:trot)+.074*heave-.03*gallop;
   const turn=(state.targetYaw??yaw)-yaw;
   direction.set(T.MathUtils.clamp(Math.atan2(pos.y+1.12-(state.targetY??1.12),max(1,distance)),-.37,.42),
      T.MathUtils.clamp(Math.atan2(sin(turn),cos(turn)),-.57,.57),0);
   aim.lerp(direction,mix(13));
   pulse.addScaledVector(spring,-490*dt).multiplyScalar(exp(-dt*19));spring.addScaledVector(pulse,dt);
   const q=weaver?.115:.176;
   const preload=plunge||lunge?wind:0,land=Math.max(landing,plunge?interval(a,.482,.55,.575,.719):0);
   chest.position.set(.054*run-.034*lean-.063*swing,
     base.joints[base.chest].bind.y+bounce+.021*breath-q*preload-.243*land-.163*stun-.26*crouch-.116*guard+.073*air,
     .23-.15*preload+.184*drive-.092*recoil-.112*spring.z);
   if(!weaver){
     // Haunches high before a pounce with a short settling wiggle, chest low. The rush digs in the same way.
     const wiggle=plunge?coil*sin(27*a*(state.wind||1.64)):0;
     chest.position.x+=.05*shake;
     chest.position.y+=-.27*coil+.10*stretch-.20*brace*(sweep?.2:1)+.10*snap;
     chest.position.z+=-.26*coil+.10*stretch+.16*snap-.10*brace+.05*span;
     coilRump.set(-.30*coil+.30*stretch-.42*gather+.30*span-.20*brace,.20*wiggle,.10*wiggle);
     coilChest.set(.17*coil+arcTilt+.12*pitchRun-.34*snap*(sweep?1:-.4)-.17*brace*(lunge?1:sweep?0:-.4),.13*shake,-.10*shake)
   }
   chest.rotation.set(.036*breath+.086*run+.211*preload+.232*land+.161*stun-.072*air-.21*recoil-.105*spring.x,
    -.095*run-.128*lean+.37*spring.y+(sweep?.51*wind-.63*drive:0)+.59*swing,
    .056*run-.089*lean-.047*lateral+.078*spring.y);
   if(!weaver){chest.rotation.x+=coilChest.x;chest.rotation.y+=coilChest.y-(sweep?.51*wind-.63*drive:0);chest.rotation.z+=coilChest.z}
   rump.rotation.set(-.121*run-.063*breath+.132*preload-.176*land,.138*run+.126*lean,-.101*run);
   if(!weaver){rump.rotation.x+=coilRump.x-coilChest.x*.55;rump.rotation.y+=coilRump.y;rump.rotation.z+=coilRump.z}
   neck.rotation.set(.08*run+.074*preload-.23*drive+.226*stun+.179*guard+.093*air-.196*swing,
      .11*run+.21*aim.y-.22*lean,-.041*run);
   if(!weaver){
     // The head stays on the target while the trunk pitches under it, then the neck throws the jaws forward.
     neck.rotation.x+=-.50*coil-.48*arcTilt-.09*pitchRun-.10*snap-.20*stretch-.16*scrape;
     neck.rotation.y+=.34*shake;neck.rotation.z+=.30*shake
   }
   skull.rotation.set(.067*breath+.71*aim.x-.327*spring.x+.148*drive-.087*run+.113*guard,
      .62*aim.y-.44*chest.rotation.y-.12*run-.44*spring.y,.112*lean+.157*spring.z+.029*sin(t*4));
   if(!weaver){skull.rotation.x+=.30*coil-.34*arcTilt-.05*pitchRun-.26*stretch+.16*snap;skull.rotation.y+=.42*shake;skull.rotation.z+=.52*shake}
   jaw.rotation.set(.071+.056*breath+.186*wind+.56*drive+.415*swing+.38*air+.151*hurt+.17*crouch,
      .019*sin(t*4.1),.027*breath);
   if(!weaver){
     // Gape first, then shut on the exact frame that deals the damage.
     const gape=sweep?interval(a,.10,.40,.50,.553)+.55*interval(a,.90,.94,.96,1.):plunge?interval(a,.17,.30,.50,.556):lunge?.55*interval(a,.30,.52,.80,.90):0;
     const closed=sweep&&a>.553&&a<.90?1:0;
     jaw.rotation.x=(jaw.rotation.x-(sweep?.56*drive+.186*wind:0))*(1-.9*closed)+.74*gape+.055*gallop*(1+cos(gait-PI))
   }
   for(let j=0;j<2;j++){
     const sign=j?1:-1;
     joints[base.fangs[j]].rotation.set(.067*breath-.21*recoil,
       sign*(weaver?.13+.22*wind-.31*drive+.074*breath:.02*breath),sign*(.053*breath+.22*wind-.083*drive))
   }
   for(let j=0;j<base.tail.length;j++){
     joints[base.tail[j]].rotation.set(.116*sin(4*t-j*.72)+.129*air-.13*preload+(weaver?0:-.16*coil-.11*span+.15*stretch-.14*brace),.176*sin(2.86*t-j*.68)+.199*lean+.13*run,.071*cos(3*t-j))
   }
   const pump=pow(max(0,sin(t*8.04)),7)+.45*pow(max(0,sin(t*8.04-2.01)),9);
   beat.value=(.74+.29*pump+.88*wind+.71*drive+hurt+.57*(state.open?1:0))*(1-.77*guard);
   core.scale.setScalar(1+.076*pump+.08*wind-.16*guard);
   organ.visible=true;

   // Retain the last horizontal impulse and solve a short, damped drop to
   // contact. The distal links brace briefly and then fold beneath the shell.
   const deathAge=state.deathTime??dead*3.18;
   if(dead){
     if(!fall){
       const f=state.impulse||velocity;
       fall={dx:T.MathUtils.clamp((f.x*c-f.z*s)*.48+velocity.x*.034,-.74,.74),
         dz:T.MathUtils.clamp((f.z*c+f.x*s)*.48+velocity.z*.036,-.81,.81),
         sign:Math.sign(f.x*c-f.z*s||sin(seed*18.3)||1),height:chest.position.y}
     }
     const dt=deathAge,impulse=1-exp(-7*dt),contact=.336;
     const ground=(state.groundY??pos.y)-pos.y;
     const flight=sat(dt/contact),sink=ease((dead-.877)/.123)*1.48;
     const rebound=max(0,dt-contact);
     const rag=max(0,sin(27*rebound))*exp(-9*rebound);
     fold=ease(dt/.57);
     const shake=exp(-4.8*dt)*sin(24*dt);
     chest.position.set(fall.dx*impulse,fall.height+((weaver?.47:.527)-fall.height+ground)*flight**2+.163*rag-sink,
       .23+fall.dz*impulse);
     chest.rotation.set(.42*shake-.07*fold,.31*fall.sign*impulse,(weaver?.51:1.37)*fold*fall.sign+.19*shake);
     rump.rotation.set(-.29*shake,-.14*fold,.19*shake);
     neck.rotation.set(.173*fold-.42*shake,.34*fall.sign*fold,-.27*shake);
     skull.rotation.set(.128*fold-.21*shake,-.36*fall.sign*fold,.26*fall.sign*fold);
     jaw.rotation.x=.138+.44*fold+.21*shake;
     core.scale.setScalar(1-.38*fold);
     beat.value=exp(-4.75*dt);organ.visible=dt<1.16;
   }
   pelvisCentre.copy(rump.position).applyQuaternion(chest.quaternion).add(chest.position);
   pelvisQ.copy(chest.quaternion).multiply(rump.quaternion);
   for(let n=0;n<legs.length;n++){
     const p=legs[n],{A,i,fore,front,group,target,s:side}=p;
     // Hound: the diagonal pairs of the trot slide into hind, hind, fore, fore as it picks up speed.
     const beatOf=(fore?.92:0)+(side>0?.26:0);
     const phase=(cycle+(weaver?group+(i>=2?.205:0):group*(1-gallop)+beatOf*gallop))%2;
     const support=weaver?1.16:1.017-.40*gallop,reach=weaver?.321:.394+.20*gallop;
     const u=sat((phase-support)/(2-support)),lift=sin(PI*u)*moving;
     const pose=phase<support?1-2*phase/support:2*ease(u)-1;
     const push=pose*reach*moving;
     let x=A[0]+push*lateral,z=A[2]+push*forward;
     let yawToe=side*(weaver?.224:.076),pitch=.234*lift;
     let y=A[1]+lift*(weaver?.281:.25+.13*gallop),curl=-.23*lift;
     if(!weaver&&air>.011){
       // Claws first: forelegs reach for the target, hind legs trail, then the haunches swing under.
       const hang=1-Math.max(stretch,gather);
       y+=air*(fore?.30*stretch+.12*gather+.27*hang:.16*stretch+.40*gather+.36*hang);
       z+=air*(fore?.62*stretch+.44*gather+.19*hang:-.60*stretch+.52*gather+.30*hang);
       x+=air*side*(.10+.07*gather);pitch+=air*(fore?-.35*stretch-.2*gather+.4*hang:1.05*stretch+.1*gather+.4*hang);curl+=air*(fore?-.42:.5)
     }else if(air>.011){
       y+=air*(fore?.273:.361);
       z+=air*(fore?.19:.395);
       x+=air*side*.114;pitch+=.524*air;curl+=.316*air
     }
     let reachPose=0;
     if(front){
       if(weaver){
         reachPose=Math.max(guard,.78*wind+.21*drive);
         x+=(side*(.35+lift*.09)-x)*reachPose;
         y+=1.003*guard+.531*wind+.245*drive;
         z+=.38*guard+.27*wind-.105*recoil;
         pitch-=.33*guard-.21*wind;curl+=.47*drive;
       }else if(scrape>.004&&side<0){
         // One claw rakes the deck twice before the rush.
         const beat=sin(PI*4*sat((a-.03)/.37)),up=max(0,beat);
         reachPose=scrape;
         y+=.24*up*scrape;z+=(.30*up-.34*max(0,-beat))*scrape;pitch+=.5*up*scrape;curl-=.3*up*scrape
       }
     }
     if(!weaver&&!airborne&&(brace>.004||coil>.004)){
       z+=(fore?.24*brace+.10*coil:.26*brace*(lunge?1:.5)+.05*coil);x+=side*(.09*brace+.07*coil);
       reachPose=Math.max(reachPose,brace)
     }
     if(dead){
       const tuck=fold*(weaver?1:.87);
       x+=fall.dx*(1-exp(-6*deathAge))-.192*tuck*side;
       y+=((state.groundY??pos.y)-pos.y)+
          (weaver?.336+cos(i*7.1)*.102:.423+.274*fall.sign*side)*tuck+
          .085*sin(31*deathAge+n)*exp(-4*deathAge)-ease((dead-.877)/.123)*1.48;
       z+=fall.dz*tuck+(fore?-.231:.197)*tuck;pitch+=.649*tuck;curl+=.99*tuck
     }
     // Keep supporting paws fixed in world space. Release anchors when
     // pivoting far enough or accelerating past the link's comfortable reach.
     const canLock=!dead&&!airborne&&air<.03&&reachPose<.025&&phase<support;
     if(reset)p.locked=false;
     if(canLock){
       if(p.locked){
          const dx=p.anchor.x-pos.x,dz=p.anchor.z-pos.z,px=dx*c-dz*s,pz=dx*s+dz*c;
          if(hypot(px-A[0],pz-A[2])<reach*(1.42-.3*gallop)){
            x=px;z=pz;yawToe+=Math.atan2(sin(p.yaw-yaw),cos(p.yaw-yaw))
          }else p.locked=false
       }
       if(!p.locked){
         p.anchor.set(pos.x+x*c+z*s,pos.y,pos.z+z*c-x*s);
         p.yaw=yaw;p.locked=true
       }
     }else p.locked=false;
     let tilt=0,roll=0;
     if(state.floor&&!airborne&&!dead){
        const f=state.floor,X=pos.x+x*c+z*s,Z=pos.z+z*c-x*s,H=f(X,Z,pos.y);
        if(abs(H-pos.y)<.49){
          const h=.175,dz=f(X+h*s,Z+h*c,pos.y)-H,dx=f(X+h*c,Z-h*s,pos.y)-H;
          y+=H-pos.y;
          if(abs(dz)<h*.54)tilt=-Math.atan(dz/h);
          if(abs(dx)<h*.54)roll=Math.atan(dx/h)
        }
     }
     const align=reset?1:mix(26);
     p.tilt+=(tilt-p.tilt)*align;p.roll+=(roll-p.roll)*align;
     if(!reset&&!p.locked){
       const damp=mix(37+u*21);
       x=target.x+(x-target.x)*damp;y=target.y+(y-target.y)*damp;z=target.z+(z-target.z)*damp
     }
     target.set(x,y,z);
     p.solve(fore?chest.position:pelvisCentre,fore?chest.quaternion:pelvisQ,target,pitch+p.tilt,yawToe,p.roll,curl);
     p.toe.multiply(root.scale)
   }
   marker(weak.set(0,.032,.074),core);marker(head.set(0,-.013,.258),skull);
   coat.emissive.setRGB(hurt*.124,hurt*.012,hurt*.008);
   const k=beat.value;
   radiant.color.setRGB(k,k*(weaver?.82:1.12),k*(weaver?.89:.74));
   first=false;
 }
 return {root,height,radius,weak,head,headRadius:weaver?.28:.30,coreRadius:weaver?.27:.23,
   feet,get plantedIndex(){return plantedIndex},update,wound,
   dispose(){coat.dispose();radiant.dispose();skeleton.dispose()}}
}
