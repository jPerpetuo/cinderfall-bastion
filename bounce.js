// Light that comes back from the walls. Every closed room is cut into cells of one metre. Each cell looks
// around, sees which surfaces its lamps reach, and keeps the light they send back and where most of it
// comes from. Materials read it instead of one constant glow, so a corner without a lamp is dark, and
// a wet floor mirrors no more light than there is around it. The yard keeps the sky it always had.
import * as T from 'three';
import {roomAt,YARD,W,H,TALL,SPAN} from 'atlas';
const X=W,Z=H,Y=TALL,DY=1.05,{abs,min,max,sin,cos,sqrt,floor,PI}=Math;
const grid=()=>{const t=new T.Data3DTexture(new Uint16Array(X*Y*Z*4),X,Y,Z);t.format=T.RGBAFormat;t.type=T.HalfFloatType;t.minFilter=t.magFilter=T.LinearFilter;t.wrapS=t.wrapT=t.wrapR=T.ClampToEdgeWrapping;t.unpackAlignment=1;t.needsUpdate=true;t.clone=()=>t;return t};
const light=grid(),lean=grid(),tint=new T.Vector3(2.8,2.8,2.85);tint.clone=()=>tint;
// One change in two shared pieces of three.js reaches every lit material of the game, creatures included.
for(const id of ['standard','physical'])Object.assign(T.ShaderLib[id].uniforms,{roomLight:{value:light},roomLean:{value:lean},roomTint:{value:tint}});
// Light without a direction always comes from the roughest picture. Asked for by name, the general search through all
// of them drops out of every lit shader, and with it an eighth of what the driver has to build.
T.ShaderChunk.envmap_physical_pars_fragment=T.ShaderChunk.envmap_physical_pars_fragment.replace('textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 )','vec4( bilinearCubeUV( envMap, envMapRotation * worldNormal, cubeUV_m0 ), 1.0 )');
const pars=T.ShaderChunk.lights_pars_begin,maps=T.ShaderChunk.lights_fragment_maps;
if(!pars.includes('roomLight')){
 T.ShaderChunk.lights_pars_begin=pars+`
#ifdef STANDARD
 uniform highp sampler3D roomLight,roomLean;uniform vec3 roomTint;
 // Inside the rooms: rgb is the light that comes back, a is how bright the place is next to its room.
 vec4 comeBack(vec3 at,vec3 n,out float inside){
   inside=max(smoothstep(${SPAN[0]-.4},${SPAN[0]+1.4},abs(at.x)),smoothstep(${SPAN[1].toFixed(1)},${(SPAN[1]+2).toFixed(1)},abs(at.z)))*step(1e-6,dot(cameraPosition,cameraPosition));
   if(inside<=0.)return vec4(0.,0.,0.,1.);
   vec3 q=(at+n*.55+vec3(${X/2}.,0.,${Z/2}.))/vec3(${X}.,${(Y*DY).toFixed(3)},${Z}.);
   vec4 e=texture(roomLight,q);vec3 way=texture(roomLean,q).xyz;
   e.rgb=(e.rgb*max(.25,1.+1.15*dot(way,n))+vec3(.0130,.0172,.0222))*roomTint;return e;
 }
#endif`;
 T.ShaderChunk.lights_fragment_maps=maps+`
#if defined( STANDARD ) && defined( RE_IndirectDiffuse )
 {
   float inside;vec3 at=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz,up=(vec4(geometryNormal,0.)*viewMatrix).xyz;
   vec4 back=comeBack(at,up,inside);
   iblIrradiance=mix(iblIrradiance,back.rgb,inside);
   #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
     radiance*=mix(1.,back.a,inside);
   #endif
 }
#endif`
}

// The sum itself. It knows nothing but what it is given, so it can run beside the loading as well as in it.
function solve({X,Y,Z,DY,open,lamps,rooms,owner}){
 const {abs,min,max,sin,cos,sqrt,floor}=Math,n=X*Y*Z,RAYS=40,ways=Array.from({length:RAYS},(_,i)=>{const y=1-2*(i+.5)/RAYS,r=sqrt(1-y*y),a=i*2.399963;return [cos(a)*r,y,sin(a)*r]});
 const at=(i,j,k)=>i+X*(j+Y*k),cells=[];for(let c=0;c<n;c++)if(open[c])cells.push(c);
 const px=c=>c%X-X/2+.5,py=c=>((c/X|0)%Y+.5)*DY,pz=c=>(c/(X*Y)|0)-Z/2+.5;
 const find=(x,y,z)=>{const i=floor(x+X/2),j=floor(y/DY),k=floor(z+Z/2);return i<0||j<0||k<0||i>=X||j>=Y||k>=Z?-1:at(i,j,k)};
 // What reaches the middle of each cell straight from the lamps, and from which side.
 const F=new Float32Array(n*3),V=new Float32Array(n*3);
 for(const l of lamps){
   const [r0,g0,b0]=l.col,i0=max(0,floor(l.x-l.reach+X/2)),i1=min(X-1,floor(l.x+l.reach+X/2)),j0=max(0,floor((l.y-l.reach)/DY)),j1=min(Y-1,floor((l.y+l.reach)/DY)),k0=max(0,floor(l.z-l.reach+Z/2)),k1=min(Z-1,floor(l.z+l.reach+Z/2));
   for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
     const c=at(i,j,k);if(!open[c])continue;const x=i-X/2+.5,y=(j+.5)*DY,z=k-Z/2+.5;
     const dx=l.x-x,dy=l.y-y,dz=l.z-z,d2=dx*dx+dy*dy+dz*dz;if(d2>l.reach*l.reach)continue;
     const d=sqrt(d2)||.01,u=d/l.reach;let I=1.12*l.w/(d2+2.2)*(1-u**4)**2;
     if(l.cone){const q=dy/d;if(q<l.c0)continue;const t=min(1,(q-l.c0)/(l.c1-l.c0));I*=t*t*(3-2*t)}
     if(I<.004)continue;
     let clear=true;for(let s=.8;s<d-.9;s+=.8){const o=find(x+dx/d*s,y+dy/d*s,z+dz/d*s);if(o<0||!open[o]){clear=false;break}}
     if(!clear)continue;
     const v=I*(r0*.3+g0*.55+b0*.15);F[c*3]+=I*r0;F[c*3+1]+=I*g0;F[c*3+2]+=I*b0;V[c*3]+=v*dx/d;V[c*3+1]+=v*dy/d;V[c*3+2]+=v*dz/d
   }
 }
 // Where each look ends: the last open cell and the side of the surface. Walked once, used for every bounce.
 const hit=new Int32Array(cells.length*RAYS).fill(-1),side=new Int8Array(cells.length*RAYS);
 cells.forEach((c,m)=>{
   const x=px(c),y=py(c),z=pz(c);
   ways.forEach(([a,b,g],q)=>{
     let last=c;
     for(let s=.7;s<26;s+=.7){
       const o=find(x+a*s,y+b*s,z+g*s);
       if(o<0||!open[o]){
         const i=o<0?0:abs(o%X-last%X)*abs(a),j=o<0?1:abs((o/X|0)%Y-(last/X|0)%Y)*abs(b),k=o<0?0:abs((o/(X*Y)|0)-(last/(X*Y)|0))*abs(g),axis=i>=j&&i>=k?0:j>=k?1:2;
         hit[m*RAYS+q]=last;side[m*RAYS+q]=axis*2+([a,b,g][axis]>0?1:0);return
       }
       last=o
     }
   })
 });
 let E=new Float32Array(n*3);const D=new Float32Array(n*3),ALBEDO=.40;
 for(let turn=0;turn<3;turn++){
   const next=new Float32Array(n*3);
   cells.forEach((c,m)=>{
     let r=0,g=0,b=0,dx=0,dy=0,dz=0,sum=1e-6;
     for(let q=0;q<RAYS;q++){
       const h=hit[m*RAYS+q];if(h<0)continue;const s=side[m*RAYS+q],axis=s>>1,sign=s&1?-1:1,v=F[h*3]*.3+F[h*3+1]*.55+F[h*3+2]*.15,facing=v>1e-6?max(.04,sign*V[h*3+axis]/v):0;
       const lr=F[h*3]*facing+E[h*3],lg=F[h*3+1]*facing+E[h*3+1],lb=F[h*3+2]*facing+E[h*3+2],l=lr*.3+lg*.55+lb*.15,w=ways[q];
       r+=lr;g+=lg;b+=lb;dx+=l*w[0];dy+=l*w[1];dz+=l*w[2];sum+=l
     }
     const k=ALBEDO/RAYS;next[c*3]=r*k;next[c*3+1]=g*k;next[c*3+2]=b*k;D[c*3]=dx/sum;D[c*3+1]=dy/sum;D[c*3+2]=dz/sum
   });
   E=next
 }
 // Neighbours share their light, and the first cells inside a wall take it over, so nothing shows a grid.
 const soften=a=>{
   const out=Float32Array.from(a),step=[1,-1,X,-X,X*Y,-X*Y];
   for(const c of cells){let w=2;for(let t=0;t<3;t++)out[c*3+t]=a[c*3+t]*2;for(const s of step){const o=c+s;if(!open[o])continue;w++;for(let t=0;t<3;t++)out[c*3+t]+=a[o*3+t]}for(let t=0;t<3;t++)out[c*3+t]/=w}
   return out
 };
 E=soften(E);const lean_=soften(D),level=new Float32Array(n),sum=new Float64Array(rooms*2),of=c=>owner[c%X+X*(c/(X*Y)|0)];
 for(const c of cells){const l=E[c*3]*.3+E[c*3+1]*.55+E[c*3+2]*.15+.10*(F[c*3]*.3+F[c*3+1]*.55+F[c*3+2]*.15),k=of(c);level[c]=l;sum[k*2]+=l;sum[k*2+1]++}
 for(const c of cells){const k=of(c);level[c]=min(1.5,level[c]/(sum[k*2]/sum[k*2+1]))}
 // Half floats, cut off like those of three.js.
 const f=new Float32Array(1),bits=new Uint32Array(f.buffer),half=v=>{f[0]=max(-65504,min(65504,v));const q=bits[0],e=q>>>23&255,s=q>>>16&32768,m=q&8388607;return e<103?s:e<113?s|(m|8388608)>>126-e:s|e-112<<10|m>>13};
 const a=new Uint16Array(n*4),b=new Uint16Array(n*4),done=open.slice();let border=cells;
 const put=c=>{a[c*4]=half(E[c*3]);a[c*4+1]=half(E[c*3+1]);a[c*4+2]=half(E[c*3+2]);a[c*4+3]=half(level[c]);b[c*4]=half(lean_[c*3]);b[c*4+1]=half(lean_[c*3+1]);b[c*4+2]=half(lean_[c*3+2])};
 for(const c of cells)put(c);
 for(let turn=0;turn<2;turn++){
   const fresh=new Map();
   for(const c of border)for(const s of [1,-1,X,-X,X*Y,-X*Y]){
     const o=c+s;if(o<0||o>=n||done[o])continue;const q=fresh.get(o)||fresh.set(o,[0,0,0,0,0,0,0,0]).get(o);
     for(let t=0;t<3;t++){q[t]+=E[c*3+t];q[t+3]+=lean_[c*3+t]}q[6]+=level[c];q[7]++
   }
   border=[...fresh.keys()];
   for(const [o,q] of fresh){const w=1/q[7];for(let t=0;t<3;t++){E[o*3+t]=q[t]*w;lean_[o*3+t]=q[t+3]*w}level[o]=q[6]*w;done[o]=1;put(o)}
 }
 return {a,b,E,level,sum,cells:cells.length}
}
// Which cells are air, and what the lamps give: taken down while every door of the map stands open.
export function bake(plan,lamps,solid,aside=true){
 const t0=performance.now(),open=new Uint8Array(X*Y*Z),owner=new Uint16Array(X*Z),keys=[...plan.rooms.keys()],place=new Map(keys.map((k,i)=>[k,i])),near=(d,x,z)=>x>min(d.x0,d.x1)&&x<max(d.x0,d.x1)&&z>min(d.z0,d.z1)&&z<max(d.z0,d.z1);
 for(let k=0;k<Z;k++)for(let i=0;i<X;i++){
   const x=i-X/2+.5,z=k-Z/2+.5,own=roomAt(x,z);if(abs(x)<33&&own===YARD)continue;const r=plan.rooms.get(own),inner=abs(x-r.x)<r.hx&&abs(z-r.z)<r.hz,d=inner?null:plan.doors.find(d=>near(d,x,z));
   if(!inner&&!d)continue;owner[i+X*k]=place.get(own);const low=d?d.lo??d.lb:-1,top=d?d.top:r.y+r.head;
   for(let j=0;j<Y;j++){const y=(j+.5)*DY;if(y<low||y>top||solid(x,y,z))continue;open[i+X*(j+Y*k)]=1}
 }
 const STEADY=[1,.86,.85,.35],job={X,Y,Z,DY,open,owner,rooms:keys.length,lamps:lamps.filter(l=>l.k!==YARD).map(l=>{const own=l.own,grey=own.r*.3+own.g*.55+own.b*.15;return {x:l.p.x,y:l.p.y,z:l.p.z,reach:l.reach,cone:l.cone||0,c0:cos(l.cone),c1:cos(l.cone*.38),w:l.power*STEADY[l.fault],col:[own.r+(grey-own.r)*.62,own.g+(grey-own.g)*.62,own.b+(grey-own.b)*.62]}})};
 const take=({a,b,E,level,sum,cells})=>{
   light.image.data.set(a);lean.image.data.set(b);light.needsUpdate=lean.needsUpdate=true;
   const find=(x,y,z)=>{const i=floor(x+X/2),j=floor(y/DY),k=floor(z+Z/2);return i<0||j<0||k<0||i>=X||j>=Y||k>=Z?-1:i+X*(j+Y*k)};
   return {cells,ms:performance.now()-t0,mean:new Map(keys.map((k,i)=>[k,sum[i*2]/(sum[i*2+1]||1)])),at:(x,y,z)=>{const c=find(x,y,z);return c<0?null:[E[c*3],E[c*3+1],E[c*3+2],level[c]]},tint}
 };
 if(!aside||typeof Worker==='undefined')return Promise.resolve(take(solve(job)));
 // On a thread of its own, while the page goes on building. Where a page may not have one, here.
 return new Promise((done,fail)=>{
   let hand;const close=()=>hand?.terminate();
   // As an address of its own: a blob has to be registered with the browser first, which keeps the page waiting.
   try{hand=new Worker('data:text/javascript;charset=utf-8,'+encodeURIComponent(['"use strict";const solve=',solve.toString(),';onmessage=e=>{const o=solve(e.data);postMessage(o,[o.a.buffer,o.b.buffer,o.E.buffer,o.level.buffer])}'].join('')));hand.onmessage=e=>{close();done(e.data)};hand.onerror=e=>{close();fail(e)};hand.postMessage(job)}catch(e){fail(e)}
 }).catch(()=>solve(job)).then(take)
}
export {tint};
