// Furnace district. Each wall is authored facing local +Z. The static geometry
// is batched by finish; the crane joints remain separately articulated.
import * as T from 'three';
import {agedMetal} from 'terrain';
import {indoors} from 'atlas';

const PI=Math.PI, TAU=PI*2, {sin,cos,hypot}=Math;
const vec=(x,y,z)=>new T.Vector3(x,y,z);
const matrix=(x=0,y=0,z=0,a=0,b=0,c=0)=>new T.Matrix4().makeRotationFromEuler(new T.Euler(a,b,c,'YXZ')).setPosition(x,y,z);

// A paged writer avoids rebuilding and merging thousands of temporary meshes.
class Batch {
  constructor(){this.n=0;this.pages=[]}
  push(x,y,z,nx,ny,nz,u,v,r,g,b){
    let i=this.n++%4096;
    if(i===0)this.pages.push(this.page=new Float32Array(4096*11));
    const a=this.page; i*=11;
    a[i]=x;a[i+1]=y;a[i+2]=z;a[i+3]=nx;a[i+4]=ny;a[i+5]=nz;
    a[i+6]=u;a[i+7]=v;a[i+8]=r;a[i+9]=g;a[i+10]=b;
  }
  build(){
    const a=new Float32Array(this.n*11);
    this.pages.forEach((p,i)=>a.set(p.subarray(0,Math.min(4096*11,a.length-i*4096*11)),i*4096*11));
    const data=new T.InterleavedBuffer(a,11), geo=new T.BufferGeometry();
    for(const [key,size,offset] of [['position',3,0],['normal',3,3],['uv',2,6],['color',3,8]])
      geo.setAttribute(key,new T.InterleavedBufferAttribute(data,size,offset));
    geo.computeBoundingSphere();
    return geo;
  }
}
function texture(w,h,draw){
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const t=new T.CanvasTexture(c); t.colorSpace=T.SRGBColorSpace;
  t.wrapS=t.wrapT=T.RepeatWrapping;
  return t;
}
function thermal(ctx,w,h,rng,radial){
  const pixels=ctx.createImageData(w,h),data=pixels.data;
  const grid=new Float32Array(256*256);
  for(let i=0;i<grid.length;i++)grid[i]=rng();
  function noise(x,y,n=256){
    let a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
    u=u*u*(3-2*u);v=v*v*(3-2*v);
    const a0=a&255,a1=(a+1)&255,b0=(b&(n-1))*256,b1=((b+1)&(n-1))*256;
    return (grid[a0+b0]*(1-u)+grid[a1+b0]*u)*(1-v)+(grid[a0+b1]*(1-u)+grid[a1+b1]*u)*v;
  }
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++){
    let u=x/w,v=y/h,k;
    if(radial){
      const dx=u*2-1,dy=v*2-1,r=hypot(dx,dy);
      let angle=r*2.6+noise(u*4,v*4)*.7, a=(dx*cos(angle)+dy*sin(angle))*8,b=(dy*cos(angle)-dx*sin(angle))*8;
      const f=noise(a,b)*.52+noise(a*2,b*2)*.26+noise(5*a,5*b)*.135+noise(11*a,11*b)*.07+noise(23*a,23*b)*.04;
      k=.16+f*.48+Math.pow(Math.abs(f-.5)*2,2)*.48+Math.pow(r,4)*.22+Math.max(0,1-r*1.6)*.50;
      k+=Math.pow(1-Math.abs(sin(f*5+r*5)),3)*.20;
    }else{
      const a=10*u+noise(u*4,v*4,4)*1.5;
      k=.22+noise(a,v*2,2)*.33+noise(a*3,v*8,8)*.26+noise(a*6,v*16,16)*.17+noise(a*12,v*32,32)*.1;
      k+=.12*sin(u*80+sin(v*TAU*3)*.7);
    }
    k+=rng()*.045;
    data[i++]=Math.min(255,k*430);data[i++]=(k-.31)*325;data[i++]=(k-.65)*420;data[i++]=255;
  }
  ctx.putImageData(pixels,0,0);
}
export function makeFoundry(scene,mat){
  let rand=1759;
  function rng(){rand=(Math.imul(rand,1664525)+1013904223)>>>0;return rand/4294967296}
  const mats={};
  for(const id of ['black','steel','dark','rust','trim','paint','concrete']){
    const m=mats[id]=agedMetal(mat[id],mat.field);m.vertexColors=true;
  }
  const lava=texture(256,512,(ctx,w,h)=>thermal(ctx,w,h,rng,false));
  const fire=texture(640,640,(ctx,w,h)=>thermal(ctx,w,h,rng,true));
  const glow=texture(128,128,(ctx)=>{
    const g=ctx.createRadialGradient(64,64,0,64,64,64);
    for(let [r,a] of [[0,1],[.1,.7],[.3,.25],[.6,.054],[1,0]])g.addColorStop(r,'rgba(255,255,255,'+a+')');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  });
  // Scorch patterns have their own sequence so changing their resolution
  // never re-rolls the arrangement of furnaces or skyline silhouettes.
  let scarSeed=67183;
  const noise=()=>((scarSeed=Math.imul(22695477,scarSeed)+1)>>>0)/4294967296;
  const blast=texture(512,512,(ctx,w,h)=>{
    const img=ctx.createImageData(w,h),d=img.data;
    for(let i=0;i<w*h;i++){
      const u=(i%w-256)/256,v=((i/w|0)-256)/256,a=Math.atan2(v,u);
      const n=noise(),r=hypot(u,v)+.06*sin(a*9)+.055*cos(a*17)+.035*cos(a*25)+.04*sin(18*v+5*u)+.25*n;
      let depth=Math.min(1,Math.max(0,1.79-2*r));
      let ember=r>.28&&r<.42&&n<.14&&noise()<.27;
      d[4*i]=ember?255:26;d[4*i+1]=ember?114:17;d[4*i+2]=ember?61:13;d[4*i+3]=255*depth;
    }
    ctx.putImageData(img,0,0);
    ctx.fillStyle='#100e0d';
    for(let j=0;j<3500;j++){
      let a=noise()*TAU,r=49+noise()**1.68*209;
      ctx.globalAlpha=noise()*.71+.25;ctx.fillRect(256+r*cos(a),256+r*sin(a),1+noise()*6,1+noise()*4);
    }
  });
  const stencil=texture(1024,1024,(ctx,w,h)=>{
    const words=[['06','FURNACE'],['17','INTAKE'],['42','EXHAUST'],['09','SMELTER']];
    words.forEach(([n,s],j)=>{
      ctx.save();ctx.translate(0,256*j);
      ctx.fillStyle='#b6461e';ctx.fillRect(0,0,1024,256);
      ctx.fillStyle='#171b1d';ctx.fillRect(8,8,1008,240);
      ctx.fillStyle='#ea6925';ctx.fillRect(20,20,300,216);
      ctx.fillStyle='#181617';ctx.font='900 227px Arial';ctx.fillText(n,40,208);
      ctx.fillStyle='#d3cec0';ctx.font='900 122px Arial';ctx.fillText(s,351,133,640);
      ctx.fillStyle='#bb4a25';
      for(let i=0;i<21;i++){let x=384+i*29;ctx.beginPath();ctx.moveTo(x,162);ctx.lineTo(x+17,162);ctx.lineTo(x-15,220);ctx.lineTo(x-32,220);ctx.fill()}
      ctx.restore();
    });
    ctx.fillStyle='#121419';
    for(let i=0;i<20000;i++){ctx.globalAlpha=rng()*.82;ctx.fillRect(rng()*w,rng()*h,1+rng()*6,1+rng()*4)}
  });
  function basic(id,opts={}){return mats[id]=new T.MeshBasicMaterial({vertexColors:true,...opts})}
  basic('lamp');basic('spill',{map:glow,depthWrite:false,transparent:true,blending:T.AdditiveBlending,fog:false});
  // Displace the falling sheet sideways using two scales of turbulent flow.
  // The original thermal pattern follows the current through the UV transform.
  if(mat.field?.isTexture){
    mats.flow=new T.ShaderMaterial({
      vertexColors:true,
      uniforms:{clock:{value:0},field:{value:mat.field},thermalMap:{value:lava}},
      vertexShader:`
        varying vec2 st;
        varying vec3 heat;
        void main(){st=uv;heat=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
      fragmentShader:`
        varying vec2 st;
        varying vec3 heat;
        uniform float clock;
        uniform sampler2D field,thermalMap;
        void main(){
          vec2 q=st+vec2(0.,clock*.57);
          float n=texture2D(field,q*vec2(.36,1.1)+vec2(.08,clock*.097)).r;
          float m=texture2D(field,q*vec2(.91,2.2)).g;
          q.x+=n*.083+m*.026;
          vec3 c=texture2D(thermalMap,q).rgb;
          float k=smoothstep(.31,.68,.63*n+.37*m);
          c*=heat*mix(.16,.98,k);
          c.gb+=vec2(.34,.068)*smoothstep(.41,.63,n*m*1.6);
          c*=.42+.58*smoothstep(.01,.14,min(st.x,1.-st.x));
          gl_FragColor=vec4(c,1.);
        }
      `
    });
  }else basic('flow',{map:lava});
  basic('sign',{map:stencil});
  basic('scar',{map:blast,transparent:true,depthWrite:false});
  mats.glass=new T.MeshStandardMaterial({vertexColors:true,metalness:.69,roughness:.085,side:T.DoubleSide});
  const red=[2.6,.03,.008],steel=[.58,.69,.78];
  let xf=new T.Matrix4(), groups=new Map();
  function group(id){
    if(!groups.has(id))groups.set(id,new Batch());
    return groups.get(id);
  }
  function flush(parent,shadow=false,cast=false){
    for(const [name,b] of groups){
      const m=new T.Mesh(b.build(),mats[name]);
      m.receiveShadow=shadow&&m.material.isMeshStandardMaterial===true;
      m.castShadow=cast&&m.material.isMeshStandardMaterial===true;
      m.name='Foundry / '+name;m.matrixAutoUpdate=false;
      if(m.material.isMeshStandardMaterial&&!m.material.transparent&&m.material.side===T.FrontSide)m.userData.mass='plain';
      parent.add(m);
    }
    groups.clear();
  }
  function at(transform,draw){const p=xf;xf=p.clone().multiply(transform);draw();xf=p}
  const vv=vec(0,0,0),nn=vec(0,0,0),aa=vec(0,0,0),bb=vec(0,0,0);
  function face(id,p,q,r,s,tint=1,uv,normals){
    aa.set(q[0]-p[0],q[1]-p[1],q[2]-p[2]);
    bb.set(r[0]-p[0],r[1]-p[1],r[2]-p[2]);
    nn.crossVectors(aa,bb).normalize();
    let u=0,v=1;
    if(Math.abs(nn.y)>.72)v=2;
    else if(Math.abs(nn.x)>.72)u=2;
    nn.transformDirection(xf);
    const a=group(id),col=typeof tint==='number'?[tint,tint,tint]:tint;
    function emit(k,i){
      vv.set(k[0],k[1],k[2]).applyMatrix4(xf);
      if(normals)nn.set(...normals[i]).transformDirection(xf);
      a.push(vv.x,vv.y,vv.z,nn.x,nn.y,nn.z,uv?uv[2*i]:k[u]*.34,uv?uv[2*i+1]:k[v]*.34,col[0],col[1],col[2]);
    }
    emit(p,0);emit(q,1);emit(r,2);
    if(s){emit(p,0);emit(r,2);emit(s,3)}
  }
  const unitUV=[0,0,1,0,1,1,0,1];
  function card(m,x,y,z,w,h,col=1,uv=unitUV){
    face(m,[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],col,uv);
  }
  function solid(m,front,back,col=1,edge=m){
    const n=front.length;
    for(let i=1;i<n-1;i++){
      face(m,front[0],front[i],front[i+1],null,col);
      face(m,back[0],back[i+1],back[i],null,col);
    }
    for(let i=0;i<n;i++){
      let j=(i+1)%n;face(edge,front[i],back[i],back[j],front[j],col);
    }
  }
  function plate(m,points,z,d,col=1,edge=m){
    solid(m,points.map(([x,y])=>[x,y,z+d/2]),points.map(([x,y])=>[x,y,z-d/2]),col,edge);
  }
  function box(m,x,y,z,w,h,d,col=1,cut=0){
    cut=Math.min(cut,w*.49,h*.49);
    const outline=(e,Z)=>{
      const l=x-w/2+e,r=x+w/2-e,b=y-h/2+e,t=y+h/2-e,k=cut-e*.59;
      return (k>.002?[[l+k,b],[r-k,b],[r,b+k],[r,t-k],[r-k,t],[l+k,t],[l,t-k],[l,b+k]]:[[l,b],[r,b],[r,t],[l,t]]).map(p=>[...p,Z]);
    };
    // Chamfer towards the viewer, wide enough to catch the furnace at a distance.
    const e=Math.min(.035,.13*Math.min(w,h),.4*d);
    if(e<.006){solid(m,outline(0,z+d/2),outline(0,z-d/2),col);return}
    const lip=outline(0,z+d/2-e),top=outline(e,z+d/2),n=lip.length;
    if(top.length!==n){solid(m,outline(0,z+d/2),outline(0,z-d/2),col);return}
    solid(m,lip,outline(0,z-d/2),col);
    for(let i=1;i<n-1;i++)face(m,top[0],top[i],top[i+1],null,col);
    for(let i=0;i<n;i++){const j=(i+1)%n;face(m,top[i],lip[i],lip[j],top[j],col)}
  }
  function tube(m,p,q,r,s=r,n=10,col=1,caps=true){
    const dir=vec(q[0]-p[0],q[1]-p[1],q[2]-p[2]).normalize();
    const u=vec(0,0,0).crossVectors(dir,Math.abs(dir.z)<.85?vec(0,0,1):vec(0,1,0)).normalize(),v=vec(0,0,0).crossVectors(dir,u);
    if(n>6)n=Math.min(30,Math.round(n*1.7));
    const spoke=i=>{const x=cos(i*TAU/n),y=sin(i*TAU/n);return [x*u.x+y*v.x,x*u.y+y*v.y,x*u.z+y*v.z]};
    const ring=(P,R,i)=>{
      const x=R*cos(i*TAU/n),y=R*sin(i*TAU/n);
      return [P[0]+x*u.x+y*v.x,P[1]+x*u.y+y*v.y,P[2]+x*u.z+y*v.z];
    };
    let a=ring(p,r,0),b=ring(q,s,0);
    for(let i=1;i<=n;i++){
      let c=ring(p,r,i),d=ring(q,s,i);
      face(m,a,c,d,b,col,undefined,n>4?[spoke(i-1),spoke(i),spoke(i),spoke(i-1)]:undefined);
      if(caps){face(m,p,c,a,null,col);face(m,q,b,d,null,col)}
      a=c;b=d;
    }
  }
  function pipe(m,x,y,z,h,r,col=1,n=10){tube(m,[x,y-h/2,z],[x,y+h/2,z],r,r,n,col)}
  function cable(p,q,dip,r=.065,m='black',n=16){
    let prev=p;
    for(let i=1;i<=n;i++){
      const k=i/n,pt=[p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k-4*dip*k*(1-k),p[2]+(q[2]-p[2])*k];
      tube(m,prev,pt,r,r,5,1,false);prev=pt;
    }
  }
  function beam(m,p,q,z,w,d,col=1){
    at(matrix((p[0]+q[0])/2,(p[1]+q[1])/2,z,0,0,Math.atan2(q[1]-p[1],q[0]-p[0])),()=>{
      box(m,0,0,0,hypot(q[0]-p[0],q[1]-p[1]),w,d,col);
    });
  }
  function light(x,y,z,w,h,col,c){
    card('lamp',x,y,z,w,h,col);
    if(c)card('spill',x,y,z+.045,Math.max(w*2.7,c),Math.max(h*2.7,c),col.map(n=>n*.18));
  }
  // Reactor iris. Every ring is an actual annular extrusion with separate
  // radial walls so the deep relief reads at oblique angles from the galleries.
  function arc(m,r,w,z,d,a=0,b=TAU,n=112,col=1){
    function corner(rad,k,Z){return [rad*cos(k),rad*sin(k),Z]}
    const p=(k)=>[corner(r+w,k,z),corner(r,k,z),corner(r,k,z-d),corner(r+w,k,z-d)];
    let f=p(a);
    if(b-a<TAU)face(m,...f,col);
    for(let i=1;i<=n;i++){
      const g=p(a+(b-a)*i/n);
      for(let j=0;j<4;j++)face(m,f[j],g[j],g[(j+1)%4],f[(j+1)%4],col);
      f=g;
    }
    if(b-a<TAU)face(m,...f.slice().reverse(),col);
  }
  const gatePos=vec(0,8.3,-34);
// The two vortices turn at different rates. Advection follows a warped radius
  // so the suspended steel emblem stays fixed against a restless furnace.
  const breach=new T.ShaderMaterial({
    uniforms:{gas:{value:mat.field},fire:{value:fire},clock:{value:0},seal:{value:0}},
    vertexShader:`varying vec2 q;
      void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`varying vec2 q;
      uniform sampler2D gas,fire;uniform float clock,seal;
      mat2 twist(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
      void main(){
        float radius=length(q);
        vec2 adv=twist(radius*.99+clock*.127)*q;
        vec2 w=texture2D(gas,adv*.64+clock*.016).gb-.48;
        vec2 warp=twist(radius*.97+clock*.047)*adv;
        float a=texture2D(gas,warp*.74+w*.16).g;
        vec2 r=twist(radius*2.1-clock*.17)*q;
        float p=texture2D(gas,r*1.22+w*.14+clock*.034).r;
        float flux=a*.64+p*.47;
        vec2 source=vec2(.5)+twist(clock*.076+flux*.19)*q*.463+w*.091;
        vec3 c=texture2D(fire,source).rgb;
        float depth=smoothstep(.125,.594,flux);
        float veins=pow(clamp(1.-abs(2.*flux-1.),0.,1.),14.);
        float heat=pow(smoothstep(.38,.81,flux),1.56);
        float edge=pow(radius,6.);
        vec3 flame=c*vec3(2.62,1.12,.68)*(.19+depth*.88);
        flame+=vec3(1.4,.33,.038)*veins*heat;
        flame+=vec3(1.68,.732,.112)*(heat*.61+.19*edge);
        flame=mix(flame,vec3(.026,.24,.72)*(.19+heat)+c.bgr*vec3(.19,.85,1.3),seal);
        // Slag skins over at the rim and lets the core burn through.
        flame*=mix(.92,.34,smoothstep(.30,.95,radius));
        gl_FragColor=vec4(flame,1.);
      }
    `
  });
  const core=new T.Mesh(new T.CircleGeometry(8.11,120),breach);

  core.position.copy(gatePos);core.position.z+=.24;scene.add(core);
  const rotor=new T.Group();rotor.position.copy(gatePos);scene.add(rotor);
  for(let j=0;j<48;j++){
    let a=(j+.5)*TAU/48;
    arc('rust',7.34,.49,.67,.28,a-.061,a+.061,4,.6+rng()*.4);
    at(matrix(0,0,0,0,0,a),()=>{
      const n=j%6===0;
      box('black',7.42,0,.66,n?1.08:.42,n?.51:.28,.25,.85,.08);
      box('trim',n?6.92:7.33,0,.77,n?.45:.12,.075,.12,.5);
    });
  }
  flush(rotor);
  function horn(x,y,z,height,width,direction,tilt=1){
    let p=[x,y,z];
    for(let j=0;j<8;j++){
      const k=(j+1)/8,l=j/8,q=[x+direction*tilt*height*(.19*sin(k*PI)-.12*k),y+k*height,z+height*(.14*k*k-.055*k)];
      tube(j<3?'rust':'black',p,q,width*(1-l),width*(1-k),7,[.76,.4,.32],false);
      if(j<5)tube(j===2?'paint':'dark',p,p.map((v,i)=>v*.79+q[i]*.21),width*(1-l)*1.13,width*(1-l)*1.06,7,.6);
      p=q;
    }
  }
function chain(a,b,t){
    const L=hypot(b[0]-a[0],b[1]-a[1]),n=Math.round(L/(t*3.4));
    const ang=Math.atan2(a[0]-b[0],b[1]-a[1]);
    for(let i=0;i<n;i++){
      const k=(i+.5)/n;
      at(matrix(a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k,0,0,ang),()=>{
        at(matrix(0,0,0,0,i%2===0?.36:-1.21),()=>{
          const d=t*1.22,r=t*.53;
          for(let s of [-1,1]){
            tube('dark',[s*d,-t,0],[s*d,t,0],r,r,5,[.86,.69,.52],false);
            let prev=[s*d,s*t,0];
            for(let j=1;j<=5;j++){
              let next=[s*d*cos(PI*j/5),s*(t+d*sin(PI*j/5)),0];
              const off=next.map((x,k)=>(x-prev[k])*.15);
              tube('dark',prev.map((x,k)=>x-off[k]),next.map((x,k)=>x+off[k]),r,r,5,[.83,.61,.48],false);
              prev=next
            }
            if(i%4===1)tube('rust',[s*d,-t*.23,0],[s*d,t*.38,0],r*1.21,r*1.21,6,.69,false)
          }
        });
      });
    }
  }

  at(matrix(0,8.3,-34),()=>{
    // Hexagonal furnace housing, nested ceramic insulation, bearing teeth.
    box('concrete',0,1,-3.3,26.3,24.9,5,.56,5.4);
    arc('black',7.53,4,-.05,2.3);
    arc('lamp',7.66,.74,.90,.54,0,TAU,112,[.62,.085,.008]);
    arc('trim',7.79,.21,1.16,.44);
    arc('steel',8,.39,1.35,.95);
    arc('rust',8.36,.12,1.4,.27,0,TAU,112,.5);
    arc('dark',8.49,1.47,1.06,1.35);
    arc('rust',9.95,.73,1.12,1.5);
    arc('dark',10.63,.24,1.18,.9,0,TAU,112,.5);
    arc('dark',10.84,.5,1.32,1.54);
    for(let i=0;i<36;i++){
      const a=TAU*i/36;
      if([4,12,16,27,32].includes(i)){
        for(let j=0;j<4;j++)arc('trim',8.7+j*.31,.14,1.31,.34,a-.095,a+.095,5,.62);
        continue;
      }
      arc('steel',8.63,1.49,1.63,.74,a-.081,a+.081,4,.62+rng()*.38);
      arc('dark',8.83,.98,1.68,.11,a-.066,a+.066,4);
      at(matrix(0,0,0,0,0,a),()=>{
        for(let j=-1;j<=1;j++)box('trim',9.14,j*.38,1.79,.56,.12,.21,.9);
        for(let y of [-.48,.48])tube('trim',[9.65,y,1.62],[9.65,y,1.87],.095,.095,6);
        if(!(i%3)){
          box('dark',10.95,0,1.21,2.16,2.12,2,1,.32);
          box(i%6?'steel':'paint',10.65,0,2.06,2.44,1.41,.85,.76,.28);
          box('black',10.82,0,2.47,1.62,.91,.12,1,.15);
          for(let j=-1;j<=1;j++)box('steel',10.8,j*.195,2.54,1.16,.07,.08,.5);
        }else{
          for(let j=-1;j<=1;j++)box('steel',11.04,j*.46,1.33,.97,.24,.69,.72);
        }
      });
    }
// Fixings at the mouth of the furnace are recessed against the ceramic ring.
    for(let k=0;k<24;k++){
      let a=(k+.5)*TAU/24;
      at(matrix(0,0,0,0,0,a),()=>{
        box('black',8.171,0,1.394,.36,.471,.171,.86,.041);
        box('steel',8.18,0,1.51,.23,.262,.094,.61,.022);
        tube('trim',[8.18,0,1.56],[8.18,0,1.62],.076,.071,6,.92);
        for(let j of [-1,1])box('rust',8.17,.42*j,1.36,.31,.128,.12,.68)
      })
    }
    for(let s of [-1,1])for(let [x,y] of [[3.93,3.65],[1.45,-2.78],[2.409,.59],[7.12,-4.76],[7.31,7.03]]){
      const z=x>7?1.91:1.83;
      at(matrix(x*s,y,z),()=>{
        tube('dark',[0,0,-.32],[0,0,.11],.412,.381,10,.56);
        tube('rust',[0,0,.115],[0,0,.233],.303,.261,10,.73);
        tube('black',[0,0,.23],[0,0,.323],.211,.209,8,.55);
        tube('trim',[0,0,.327],[0,0,.35],.075,.075,6,.67);
        for(let i=0;i<4;i++){
          const X=.229*sin(i*PI/2),Y=.229*cos(i*PI/2);
          box('trim',X,Y,.216,.046,.046,.105,.54)
        }
      })
    }

    // A forged, forked seal suspended across the plasma. Split the emblem
    // into individual beveled-looking staves, leaving open negative spaces.
    plate('black',[[0,-5.7],[.36,-2.9],[0,2.1],[-.36,-2.9]],1.3,.81,.43,'rust');
    plate('black',[[0,1.23],[.46,2.71],[0,5.95],[-.46,2.71]],1.3,.81,.43,'rust');
    for(const s of [-1,1]){
      const path=[[0,-3.33],[s*2.39,.6],[s*2.39,2.38],[s*3.97,3.93],[s*3.97,1.16],[s*1.24,-3.21]];
      for(let j=1;j<path.length;j++){
        beam('black',path[j-1],path[j],1.46,j===4?.48:.56,.69,.48);
        beam('rust',path[j-1],path[j],1.83,.112,.08,.59);
      }
      beam('black',[0,3.18],[2.42*s,.54],1.41,.53,.67,.45);
      beam('black',[0,1.58],[1.12*s,.13],1.54,.32,.61,.4);
      beam('black',[0,-1.41],[1.12*s,.13],1.54,.32,.61,.4);
      chain([s*3.81,3.66,1.51],[s*7.44,7.06,1.48],.113);
      chain([s*1.55,-2.66,1.54],[s*7.27,-4.76,1.67],.108);
      chain([s*8.82,6.31,2.04],[s*17.11,19.1,1.64],.22);
      chain([s*10.68,1.3,2.19],[s*21.6,13.66,.16],.245);
      horn(s*10.73,-7.92,1.84,12.25,1.45,s,.63);
      horn(s*8.21,-7.92,2.03,7.1,.86,s,.88);
      horn(s*6.62,-8.78,2.07,5.36,.68,s,.71);
      for(let i=0;i<9;i++){
        const r=11.6,a=.36+i*.129;
        horn(s*r*cos(a),r*sin(a),-.69,1.65+rng()*3,.55,s);
      }
      for(let j=0;j<4;j++){
        let end=12.11+rng()*8.12;
        cable([s*5.4,10.4,-.84],[s*20.12,end,-.73],3.7+rng()*1.3,.11+rng()*.06);
      }
    }
    card('spill',0,0,2.17,26,26,[.075,.014,.001]);
    // Ribbed coping and pressure relief stacks break the upper silhouette.
    for(let s of [-1,1]){
      for(let j=0;j<4;j++){
        let x=s*(6.42+1.13*j),y=12.84-.22*j;
        pipe('dark',x,y,-2.15,3.8-j*.54,.37,.65);
        pipe('rust',x,y+1.35-.22*j,-2.15,.38,.48,.82);
        pipe('steel',x,y+.83-.22*j,-2.15,.13,.43);
      }
      box('dark',s*4.11,13.52,-2.14,3.85,.81,2.17,.83,.23);
      for(let j=-3;j<=3;j++)box('steel',s*4.11+.42*j,13.64,-1.16,.23,1.49,.57,.81,.09);
      for(let j=0;j<3;j++)box('dark',s*(3+j*1.13),14.97,-2,.08,2.17,.09);
      box('trim',s*4.11,15.97,-2,2.35,.06,.08);
      box('dark',s*4.11,15.36,-2,2.35,.07,.08);
      for(let i=0;i<3;i++){
        const y=i*.74;
        cable([s*5.17,15.95-y,-2],[s*16.94,17.9-y,-1.66],2.16+i*.35,.042+i*.021);
      }
    }
  });
  function pour(x,y,z,w,h){
    box('black',x,y,z-.56,w+.57,h,.91);
    for(let k of [-1,1])box('rust',x+k*(w/2+.18),y,z+.06,.37,h,.71);
    let lastZ=z;
    for(let j=0;j<8;j++){
      const a=x+w*(j/8-.5),b=a+w/8,Z=z+rng()*.08;
      face('flow',[a,y-h/2,lastZ],[b,y-h/2,Z],[b,y+h/2,Z],[a,y+h/2,lastZ],
        [2.8,1.52,.61],[j/8,0,(j+1)/8,0,(j+1)/8,1.57,j/8,1.57]);
      lastZ=Z;
    }
    card('spill',x,y,z+.25,w*4.2,h*1.5,[.5,.062,.004]);
    box('dark',x,y+h/2,z-.26,w+1.73,1.81,1.95,.77,.28);
    box('paint',x,y+h/2+.18,z+.74,w+.69,.46,.32,.71);
    for(let j=-3;j<=3;j++)box('steel',x+j*(w/7),y+h/2-.47,z+.47,.17,1.35,.69,.61);
    for(let j=0;j<3;j++)box('dark',x,y-h/2+1+j*.43,z+.24,w+1.36,.23,.42);
  }
  at(matrix(0,0,-34),()=>{
    for(let s of [-1,1]){
      box('dark',16.9*s,10,-3.67,10,23,4.6,.62,1.7);
      pour(s*13.85,7.11,-.14,2.35,14.7);
      for(let i=0;i<4;i++){
        let x=s*(15.94+i*1.17),h=22+rng()*10;
        pipe(i===3?'rust':'steel',x,h/2,-1,h,.46,.81);
        for(let j=0;j<6;j++)pipe('dark',x,1.54+j*4.27,-1,.4,.63);
        if(i===3)light(x,h-.12,-.39,.17,.16,red,1.2);
      }
    }
  });
  flush(scene,true);
// Torn cable looms and inspection hatches around the service bays. Everything
  // hangs outside the head-height clearance envelope of the raised walkways.
  const emitters=[];
  function rippedBay(x,y,z,rotation,magnitude){
    at(matrix(x,y,z,0,rotation),()=>{
      const w=magnitude;
      box('black',0,0,-.38,w,.97,.64,.85,.14);
      box('rust',0,.42,-.016,w+.12,.19,.22,.81,.037);
      box('steel',0,-.47,-.051,w+.126,.081,.33,.75);
      for(let k=0;k<5;k++){
        const X=w*(k-2)/5;
        box('dark',X,0,.055,w*.16,.655,.21);
        for(let j of [-1,1])pipe('trim',X,j*.209,.16,.21,.068,.71,6)
      }
      // Two detached flaps still held by their outboard hinges.
      for(let k of [-1,1]){
        const a=(.23+noise()*.71)*k;
        at(matrix(.47*k*w,-.02,.155,a*.51,a,0),()=>{
          box('dark',-k*w*.132,0,.057,.279*w,.81,.115,.84,.1);
          box('paint',-k*w*.126,.054,.122,.178*w,.32,.072,.68,.061);
          for(let j of [-1,1])box('trim',-k*w*.057,j*.295,.101,.12,.063,.098,.82);
          box('black',-k*w*.127,.063,.175,.113*w,.14,.062,.71)
        });
        tube('steel',[k*w*.47,-.47,.24],[k*w*.47,.462,.24],.073,.073,7);
        beam('rust',[k*w*.4,-.289],[k*w*.65,-.996],.24,.135,.094,.65)
      }
      const tip=[-.13*w,-1.594,.641];
      for(let k=0;k<7;k++){
        let p=[(k-3)*.108,-.21,.171],r=.029+noise()*.026;
        let q=k<3?[.31*w,.073,.261]:[tip[0]+noise()*.128,tip[1]+noise()*.147,tip[2]];
        cable(p,q,k<3?.53+noise()*.56:.41+noise()*.245,r,k%2?'black':'rust',7);
        if(k>=3)tube('trim',q,tip,.019,.017,5,.69,false)
      }
      card('scar',0,-.58,.248,w*1.28,1.83,.94);
      tube('lamp',tip,[tip[0],tip[1]-.067,tip[2]+.069],.046,.039,5,[2.74,.82,.18]);
      emitters.push([vec(...tip).applyMatrix4(xf),0]);
    })
  }
  rippedBay(-29.83,8.38,-8.16,PI*.5,2.94);
  rippedBay(29.82,7.49,9.71,-PI*.5,2.22);
  rippedBay(18.11,8.31,-33.72,0,3.15);
  rippedBay(-10.38,6.82,33.82,PI,3.41);
  for(let s of [-1,1]){
    const x=s*15.69;
    for(let j=0;j<3;j++){
      const z=-17.17+j*12.21+s*.91;
      const p=[x+s*.41,15.25+j*1.38,z],q=[s*28.5,14.73,z+4.11];
      cable(p,q,3.21+1.26*j,.09,'black',13);
      cable([x+s*.35,p[1]-.2,z+.39],q,3.86+1.28*j,.036,'rust',13);
      tube('steel',p,[29.94*s,15.5+j*1.38,z],.131,.131,8,.52)
    }
    for(let j=0;j<4;j++){
      const tip=vec(13.85*s+.41*sin(j*3.1),.23,-33.11+j*.364);
      emitters.push([tip,1]);
    }
  }
  flush(scene,true);
  // One point pass for both the frayed leads and the molten discharge. Each
  // particle tracks a ballistic flight from a fixed world-space source.
  const sparks=new T.BufferGeometry(),origin=[],coeff=[],burst=[];
  for(let j=0;j<emitters.length;j++){
    let [p,molten]=emitters[j];
    for(let i=0;i<9;i++){
      let a=TAU*noise(),k=1+3*noise();
      origin.push(p.x,p.y,p.z);
      coeff.push(cos(a)*k,1.71+noise()*(molten?5.53:3.24),sin(a)*k);
      burst.push(molten?1:0,j*1.71+noise()*(molten?.68:.113),noise(),i%9===0?1:0)
    }
  }
  sparks.setAttribute('position',new T.Float32BufferAttribute(origin,3));
  sparks.setAttribute('flight',new T.Float32BufferAttribute(coeff,3));
  sparks.setAttribute('burst',new T.Float32BufferAttribute(burst,4));
  const spray=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{clock:{value:0},height:{value:720}},
    vertexShader:`
      attribute vec3 flight;attribute vec4 burst;
      uniform float clock,height;varying vec3 hot;varying vec2 axis;
      void main(){
        bool molten=burst.x>.5;
        float life=molten?.855:(.67+.367*burst.z);
        float age=mod(clock+burst.y,molten?.98:4.23);
        vec3 p=position+age*flight;
        p.y-=age*age*10.65;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        axis=normalize((mat3(modelViewMatrix)*(flight-vec3(0.,21.3*age,0.))).xy+vec2(.0001));
        float fade=(1.-smoothstep(.52,1.,age/life))*smoothstep(.036,.47,p.y);
        float size=.136+.101*burst.z;
        gl_PointSize=clamp(height*size/max(.1,-mv.z),1.5,20.);
        hot=(molten?vec3(7.,1.17,.093):mix(vec3(.72,4.6,8.7),vec3(7.8,2.01,.31),smoothstep(.049,.2,age)))*fade;
        if(age>life||p.y<0.)gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:`
      varying vec3 hot;varying vec2 axis;
      void main(){
         vec2 uv=gl_PointCoord-vec2(.5);
         uv.y*=-1.;
         vec2 p=vec2(dot(uv,axis),dot(uv,vec2(-axis.y,axis.x)));
         gl_FragColor=vec4(hot,exp(-dot(p*p,vec2(14.,206.)))+.068*exp(-dot(uv,uv)*20.));
      }`
  });
  const ventSparks=new T.Points(sparks,spray);ventSparks.frustumCulled=false;scene.add(ventSparks);

  // Distant, uneven skyline. Use several depths so the towers separate in fog.
  for(let l=0;l<4;l++)at(matrix(0,0,0,0,l*PI/2),()=>{
    for(let j=-5;j<=5;j++){
      const x=j*8.45+rng()*5,z=(l%2&&Math.abs(x)<29?-88:-46)-rng()*29,h=22+rng()*28;
      if(l===0&&Math.abs(x)<10)continue;
      const w=4.2+rng()*5.4;
      // Over a closed room only the part above its roof is built. The walls of the yard hide where it ends.
      vv.set(x,0,z).applyMatrix4(xf);const [u,v]=l%2?[4,w/2+1]:[w/2+1,4],low=indoors(vv.x-u,vv.x+u,vv.z-v,vv.z+v)?15.6:0;
      box('dark',x,(h+low)/2,z,w,h-low,6,.31,1.21);
      for(let j=0;j<4;j++){
        const y=Math.max(h-2.61-4.75*j,low&&low+.4);
        box('steel',x,y,z,w+1.23,.68,7.14,.37);
        if(rng()>.56&&j===2)for(let i=-3;i<=-2;i++)card('lamp',x+w*i/9,y-.67,z+3.03,.54,.31,[.30,.075,.022]);
      }
      pipe('black',x,h+1.54,z,5,w*.38);
      for(let i=-1;i<=1;i++){
        let k=3+rng()*7;
        pipe('dark',x+i*w*.24,h+k/2+2,z,k,.54,.48,7);
        if(i===1&&(j&3)===0)light(x+i*w*.24,h+k+2,z+.69,.42,.3,red,2.6);
      }
    }
  });
  function gantry(z,y,width){
    at(matrix(0,y,z),()=>{
      box('dark',0,0,0,width,.62,3.47);
      for(let s of [-1,1]){
        box('steel',0,0,s*1.69,width,.86,.22,.78);
        box('dark',0,-2.52,s*1.39,width,.4,.48);
        box('trim',0,1.52,s*1.55,width,.12,.12,.72);
        box('trim',0,.99,s*1.55,width,.07,.09,.72);
        tube('rust',[-width/2,-1.13,s*.61],[width/2,-1.13,s*.61],.58,.58,11);
        for(let j=-8;j<=8;j++){
          const x=j*width/17;
          box('steel',x,.87,s*1.55,.104,1.32,.12);
          beam('steel',[x-1.43,j%2?-.28:-2.54],[x+1.43,j%2?-2.54:-.28],s*1.4,.36,.31,.93);
          if(!(j%3)){
            tube('steel',[x-.165,-1.13,s*.61],[x+.165,-1.13,s*.61],.74,.74,10);
            box('paint',x,.07,s*1.82,1.56,.73,.17,.72);
            box('black',x,-2.72,s*1.44,1.74,.085,.19);
          }
        }
      }
      for(let j=0;j<4;j++){
        const X=-23+j*11.5;
        cable([X,-2.51,1.28],[X+11.5,-2.52,1.28],.69+rng()*1.88,.095);
      }
    });
  }
  gantry(20.72,15.8,60);
  gantry(-6.21,23.8,60);
  for(let s of [-1,1]){
    for(let j=0;j<5;j++){
      cable([s*(20.32+j*.72),21.3,-22.3],[s*(11.7+j*.68),21.68,-6.03],4.62+rng()*3.58,.069+rng()*.1,'black',22);
      cable([s*(11.7+j*.68),21.68,-6.03],[s*(18.46+j*.68),14.17,20.57],5.7+rng()*2.39,.06+rng()*.11,'dark',22);
    }
    cable([s*22,20,-17],[s*9.46,16.18,-30.28],3.61,.114);
    cable([s*22,20,-17],[s*9.54,16.15,-30.36],4.3,.089);
    box('dark',s*29.28,15.5,s<0?-9:-13,2.16,6.87,5.47,.91,.66);
  }
  flush(scene,false,true);
  // Smoke billows above the breaching furnace. Two independently advected
  // noise frequencies erode the edges as the exhaust expands and cools.
  let smoke;
  if(mat.field?.isTexture){
    smoke=mats.smoke=new T.ShaderMaterial({
      transparent:true,depthWrite:false,vertexColors:true,
      uniforms:{clock:{value:0},field:{value:mat.field}},
      vertexShader:`
        varying vec2 st;
        varying vec3 coeff;
        void main(){
          st=uv;coeff=color;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 st;
        varying vec3 coeff;
        uniform float clock;
        uniform sampler2D field;
        void main(){
          float h=st.y;
          vec2 p=vec2(st.x,h*1.65)-vec2(.014,.053)*clock*coeff.y+coeff.x;
          float w=texture2D(field,p*.39).r;
          float u=texture2D(field,p*.89+vec2(.03*clock,w*.08)).g;
          float x=st.x-.29-h*.36-(w-.5)*.33;
          float dist=abs(x)/(.085+.46*h);
          float d=1.-smoothstep(.02,1.,dist+(1.-w-u)*.87);
          d*=smoothstep(.01,.16,h)*(1.-smoothstep(.42,.96,h));
          d*=smoothstep(.26,.61,w*.82+u*.35);
          vec3 c=vec3(.019,.022,.036)+w*w*vec3(.082,.081,.091);
          c+=vec3(.79,.09,.01)*pow(max(0.,1.-h),6.)*u;
          gl_FragColor=vec4(c,d*coeff.z);
        }`
    });
    for(let k=0;k<4;k++){
      at(matrix(0,0,0,0,k*PI/2),()=>{
        for(let s of [-1,1]){
          let width=23+noise()*8;
          card('smoke',s*(k===0?8:17)+width*.19,34+noise()*6,-38,width,43,[noise()*4,.72+noise()*.29,.72]);
        }
      });
    }
    flush(scene);
  }
  // Twin servo manipulators. The shoulder, forearm and gripper pivot around
  // the actual centers of their bearing assemblies.
  const arms=[],pair=()=>[new T.Vector4(),new T.Vector4()];
  const lens=scene.userData.lens=pair(),beamDir=scene.userData.beam=pair();
  const sweep=(t,a,b)=>T.MathUtils.smootherstep(t,a,b);
  // Rates in m and rad, held at each inspection stop. The forearm and
  // actuators use the same two pivot locations, including the return stroke.
  const survey=[
    [0,9.18,-3.1,-.19,-1.08,.36],[1.3,9.18,-3.1,-.19,-1.13,.36],
    [3.8,11.52,-4.94,.18,-1.39,.87],[5.24,11.52,-4.94,.18,-1.12,.79],
    [7.15,10.19,-3.25,.29,-.94,.34],[9.56,8.16,-5.88,.075,-1.27,.64],
    [11.21,8.16,-5.88,.075,-1.14,.74],[14.3,9.18,-3.1,-.19,-1.08,.36]
  ];
  const up=vec(0,1,0),delta=vec(0,0,0);
  function joint(x,r){
    tube('dark',[x,0,-1.19*r],[x,0,1.19*r],r,r,16);
    for(let s of [-1,1]){
      tube('paint',[x,0,s*1.16*r],[x,0,s*1.34*r],r*.88,r*.81,16,.88);
      tube('steel',[x,0,s*1.34*r],[x,0,s*1.42*r],r*.62,r*.62,16);
      tube('dark',[x,0,s*1.42*r],[x,0,s*1.5*r],r*.49,r*.44,12);
      for(let j=0;j<8;j++){
        const a=j*PI/4;
        box('steel',x+r*.69*cos(a),r*.69*sin(a),s*1.36*r,.098,.098,.15);
      }
      box('trim',x,0,s*1.52*r,.63*r,.122*r,.13,.6);
    }
  }
  for(let s of [-1,1]){
    const upper=new T.Group(),lower=new T.Group(),claw=new T.Group();
    upper.position.set(28.58*s,15.5,s<0?-9:-13);
    lower.position.x=7.61;claw.position.x=5.47;
    scene.add(upper);upper.add(lower);lower.add(claw);
    joint(0,1.49);
    plate('paint',[[.16,-1.02],[5.91,-1.02],[7.73,-.51],[7.73,.66],[6.21,1.01],[.16,1.32]],0,1.83,.76);
    for(let k of [-1,1]){
      box('dark',3.85,0,k*.94,5.38,1.51,.29,1,.26);
      for(let i=-1;i<=1;i++)box('steel',3.75,i*.38,k*1.13,4.13,.15,.17);
      tube('dark',[.74,-1.07,k*.58],[4.45,-1.47,k*.58],.31,.31,10);
      tube('steel',[4.41,-1.47,k*.58],[7.43,-.28,k*.58],.18,.18,10);
      cable([0,.89,k*.42],[7.61,.97,k*.42],-1.56,.17,'dark');
    }
    flush(upper);
    joint(0,1.05);
    box('dark',2.73,0,0,5.66,1.48,1.26,1,.38);
    for(let k of [-1,1]){
      box('paint',2.52,.17,k*.69,3.88,1.52,.23,.82,.34);
      for(let i=0;i<4;i++)beam('dark',[1.26+i*.42,-.38],[1.72+i*.42,.76],k*.82,.24,.08);
      tube('steel',[.92,-.73,k*.37],[5.18,-.73,k*.37],.185,.185,9);
      box('black',3.66,.32,k*.83,.82,.18,.09);
      cable([0,.87,k*.46],[5.47,.45,k*.46],-1.11,.1,'dark');
    }
    flush(lower);
    joint(0,.72);
    box('paint',.84,0,0,.97,1.39,1.23,1,.19);
    // A recessed optical barrel behind the moving shutters.
    tube('dark',[1.19,0,0],[2.1,0,0],.54,.35,15);
    for(let j=0;j<5;j++)tube('steel',[1.29+j*.155,0,0],[1.35+j*.155,0,0],.565-j*.031,.55-j*.031,14);
    tube('paint',[2.04,0,0],[2.42,0,0],.39,.45,16);
    tube('dark',[2.4,0,0],[2.52,0,0],.455,.432,20);
    tube('lamp',[2.51,0,0],[2.56,0,0],.363,.323,20,[5,5.6,5.8]);
    for(const k of [-1,1]){
      tube('steel',[1.06,.57*k,-.6],[1.06,.57*k,.6],.32,.32,12);
      box('steel',1.06,.57*k,.62,.18,.18,.043,.7);
    }
    flush(claw);
    const jaws=[];
    for(const k of [-1,1]){
      const jaw=new T.Group();jaw.position.set(1.06,k*.57,0);claw.add(jaw);jaws.push(jaw);
      jaw.name='Iris finger '+k;
      beam('steel',[0,0],[.85,k*.6],0,.44,.83);
      beam('dark',[.8,k*.6],[1.81,k*.24],0,.42,.68);
      tube('steel',[1.65,k*.36,0],[2.42,-k*.33,0],.29,.063,9);
      for(let i=0;i<3;i++)box('steel',1+i*.243,(.59-.084*i)*k,.34,.127,.31,.098);
      flush(jaw);
    }
    // Exposed hydraulic pair, on either face of the elbow. A single chrome
    // rod slides inside a fixed-length outer sleeve, with a captured end.
    const barrel=new T.Group(),piston=new T.Group();
    upper.add(barrel,piston);barrel.name='Lift cylinder';piston.name='Lift ram';
    for(const k of [-1,1]){
      const z=1.39*k;
      tube('dark',[0,0,z],[0,2.04,z],.228,.228,14);
      for(const j of [.16,1.71,1.98])tube('paint',[0,j,z],[0,j+.134,z],.276,.266,14);

    }
    // Pivot pins live on the links. Keep the sleeve free to turn around them.
    flush(barrel);
    for(const k of [-1,1])tube('steel',[4.76,.36,1.09*k],[4.76,.36,1.46*k],.32,.32,14);
    flush(upper);
    for(const k of [-1,1])tube('steel',[1.97,.32,.78*k],[1.97,.32,1.46*k],.26,.26,14);
    flush(lower);
    for(const k of [-1,1]){
      const z=1.39*k;
      tube('steel',[0,0,z],[0,1,z],.131,.131,14);
    }
    flush(piston);
    barrel.position.set(4.76,.36,0);
    upper.name='Inspection crane '+s;lower.name='Elbow';claw.name='Optical head';
    arms.push({s,upper,lower,claw,jaws,barrel,piston});
  }
  return function updateFoundry(time,seal=0){
    sparks.setDrawRange(0,Math.floor(sparks.attributes.position.count*(scene.userData.fxDensity??1)));spray.uniforms.clock.value=time;spray.uniforms.height.value=innerHeight;
    if(smoke)smoke.uniforms.clock.value=time;
    rotor.rotation.z=time*.074+seal*PI*2;
    breach.uniforms.clock.value=time;breach.uniforms.seal.value=seal;
    if(mats.flow.uniforms)mats.flow.uniforms.clock.value=time;
    else lava.offset.y=time*.52%1;
    for(let i=0;i<arms.length;i++){
      const {s,upper,lower,claw,jaws,barrel,piston}=arms[i];
      const t=(time*(i?.894:1.037)+i*7.14)%14.3;
      let j=1;while(survey[j][0]<t)j++;
      const a=survey[j-1],b=survey[j];
      const q=sweep(t,a[0],b[0]),lag=sweep(t,a[0]+.11,b[0]);
      const x=a[1]+q*(b[1]-a[1]),y=a[2]+q*(b[2]-a[2]);
      const yaw=(s===1?PI:0)+a[3]+q*(b[3]-a[3]);
      const tilt=a[4]+lag*(b[4]-a[4])+.052*sin(time*1.41+s);
      const iris=a[5]+lag*(b[5]-a[5]);
      const elbow=-Math.acos(T.MathUtils.clamp((x*x+y*y-7.61**2-5.47**2)/(2*7.61*5.47),-1,1));
      const shoulder=Math.atan2(y,x)-Math.atan2(5.47*sin(elbow),7.61+5.47*cos(elbow));
      upper.rotation.set(0,yaw,shoulder,'YXZ');lower.rotation.z=elbow;
      claw.rotation.z=tilt-shoulder-elbow;
      jaws[1].rotation.z=.39*iris;jaws[0].rotation.z=-.39*iris;
      delta.set(7.61+1.97*cos(elbow)-.32*sin(elbow),1.97*sin(elbow)+.32*cos(elbow),0).sub(barrel.position);
      const stroke=delta.length();
      barrel.quaternion.setFromUnitVectors(up,delta.normalize());
      piston.position.copy(barrel.position).addScaledVector(delta,1.89);
      piston.quaternion.copy(barrel.quaternion);piston.scale.y=stroke-1.89;
      const dir=beamDir[i],d=x+2.56*cos(tilt);
      dir.set(cos(yaw)*cos(tilt),sin(tilt),-sin(yaw)*cos(tilt),.122+.118*iris);
      lens[i].set(upper.position.x+cos(yaw)*d,15.5+y+2.56*sin(tilt),upper.position.z-sin(yaw)*d,
        upper.parent.visible?(1-seal)*(.53+.48*iris):0);
    }
  };
}
