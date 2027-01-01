// Foundry surfaces. Two periodic sets made from the fractal field the game already bakes:
// plate() for castings and structure, deck() for the walkable floor.
// Heights are millimetres, so the normals keep the real slope and need no per material fudge.
// Each set returns RGBA bytes: colour, normal and response (G roughness, B metal). The colour alpha of
// the deck says where water stays: below 128 it collects, above it drains. It averages safely in mips.
// Raised paint, scale and rust from a height in metres. Screen derivatives keep it free of textures.
export const relief=`
// \`rise\` is how much the height changes from one pixel to the next, across and up.
vec3 reliefAlong(vec3 N,vec3 P,vec2 rise,float side){
 vec3 sx=dFdx(P),sy=dFdy(P),r1=cross(sy,N),r2=cross(N,sx);
 float det=dot(sx,r1)*side;
 vec3 g=sign(det)*(rise.x*r1+rise.y*r2);
 return normalize(abs(det)*N-g+N*1e-9);
}
vec3 reliefNormal(vec3 N,vec3 P,float h,float side){return reliefAlong(N,P,vec2(dFdx(h),dFdy(h)),side);}
`;

// What a wall shows from half a metre away: grit, pin holes and hairlines, 0.55 m per repeat. One sheet for every
// photograph, so none of them turns soft when somebody stands in front of it. Red and green hold the slope,
// blue how deep and dark a spot is.
export function micro(n=512){
 const r=random(7331),m=n-1,H=new Float32Array(n*n),lattice=(c,amp,sharp=1)=>{
   const g=Float32Array.from({length:c*c},()=>r()),q=c/n;
   for(let y=0,i=0;y<n;y++){const v=y*q,j=v|0,f=smooth(0,1,v-j),a=j*c,b=((j+1)%c)*c;for(let x=0;x<n;x++,i++){const u=x*q,k=u|0,e=smooth(0,1,u-k),o=(k+1)%c;H[i]+=amp*(((g[a+k]*(1-e)+g[a+o]*e)*(1-f)+(g[b+k]*(1-e)+g[b+o]*e)*f)-.5)*sharp}}
 };
 lattice(16,.34);lattice(40,.30);lattice(96,.22);lattice(210,.17);for(let i=0;i<n*n;i++)H[i]+=(r()-.5)*.07;
 // Pin holes: most of them tiny, a few as wide as a nail.
 for(let p=0;p<620;p++){const x=r()*n,y=r()*n,R=1.1+3.6*r()**5,d=.35+.9*r();for(let b=-R-1|0;b<=R+1;b++)for(let a=-R-1|0;a<=R+1;a++){const l=Math.hypot(a,b)/R;if(l<1)H[((x+a)&m)+((y+b)&m)*n]-=d*(1-l*l)}}
 const cut=scores(n,26,.5,r);for(let i=0;i<n*n;i++)H[i]-=.28*cut[i];
 const N=normals(H,n,550/n);for(let i=0;i<n*n;i++)N[i*4+2]=byte(150+H[i]*150);
 return {n,N}
}

const smooth=(a,b,x)=>{x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x)};
const byte=v=>v<0?0:v>255?255:v;
const random=s=>()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);

// Long shallow scores in loose parallel groups, the way dragged steel leaves them.
function scores(n,groups,reach,r,seed){
 const out=new Float32Array(n*n),m=n-1;
 for(let g=0;g<groups;g++){
   const x0=r()*n,y0=r()*n,a0=r()*Math.PI,lines=1+r()*r()*9|0,spread=n*.004+r()*n*.016;
   for(let i=0;i<lines;i++){
     let x=x0+(r()-.5)*spread*lines,y=y0+(r()-.5)*spread*lines,a=a0+(r()-.5)*.12;
     const L=n*(.012+reach*r()**3),k=.35+.65*r(),bend=(r()-.5)*.6/L;
     for(let j=0;j<L;j++,a+=bend){
       x+=Math.cos(a);y+=Math.sin(a);
       const t=j/L,v=k*Math.min(1,8*t,3*(1-t)),at=(x&m)+(y&m)*n;
       if(v>out[at])out[at]=v
     }
   }
 }
 return out
}
function normals(H,n,mm){
 const N=new Uint8Array(n*n*4),m=n-1,s=.5/mm;
 for(let y=0,i=0;y<n;y++){
   const up=((y+1)&m)*n,down=((y-1)&m)*n,row=y*n;
   for(let x=0;x<n;x++,i++){
     const dx=(H[row+((x-1)&m)]-H[row+((x+1)&m)])*s,dy=(H[down+x]-H[up+x])*s,d=127/Math.sqrt(dx*dx+dy*dy+1),k=4*i;
     N[k]=128+dx*d;N[k+1]=128+dy*d;N[k+2]=128+d;N[k+3]=255
   }
 }
 return N
}

// Rolled plate, 1.92 m per repeat on the castings: blue mill scale that breaks away from
// ground steel along crisp borders, shallow dents, clustered pits and grouped scores.
export function plate(field,n=1024){
 const mm=1920/n,r=random(4177),m=1023,q=1024/n,C=new Uint8Array(n*n*4),R=new Uint8Array(n*n*4),H=new Float32Array(n*n);
 const cut=scores(n,150,.34,r);
 for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i++){
   const X=x*q|0,Y=y*q|0,at=(kx,ky,a,b)=>field[((X*kx+a)&m)+((Y*ky+b)&m)*1024];
   const broad=at(1,1,0,0),mid=at(3,3,211,87),fine=at(7,7,431,619),roll=at(9,1,37,401),grain=r()-.5;
   const layer=broad*.36+at(2,2,640,260)*.30+mid*.24+fine*.10;
   const scale=smooth(.512,.536,layer),rim=smooth(.484,.513,layer)*(1-scale);
   const pit=smooth(.405,.345,at(5,5,900,13))*smooth(.50,.60,at(2,2,77,540)),oxide=Math.max(pit,rim*smooth(.47,.60,fine)*.8,smooth(.60,.67,at(2,2,300,811)*.6+fine*.4)*.75);
   const line=cut[i]*(1-.55*pit),dent=at(1,1,512,300);
   H[i]=scale*.30+(dent-.5)*9+(mid-.5)*1.1+(roll-.5)*.42*(1-scale)+grain*.07+(fine-.5)*.5*oxide-pit*1.15-line*.20;
   // Ground steel is light and brushed. Scale is dark, a little blue and closed.
   let v=194+(roll-.5)*135+(mid-.5)*75+grain*20,g=v,b=v+1;
   const s=138+(mid-.5)*95+(fine-.5)*70+grain*13;
   v+=(s-5-v)*scale;g+=(s-g)*scale;b+=(s+9-b)*scale;
   v+=rim*26;g+=rim*22;b+=rim*17;
   const o=oxide*.82,t=.72+(fine-.4)*1.5;
   v+=(150*t-v)*o;g+=(88*t-g)*o;b+=(56*t-b)*o;
   const l=line*62*(1-.5*o);v+=l;g+=l;b+=l*.97;
   const k=4*i;C[k]=byte(v);C[k+1]=byte(g);C[k+2]=byte(b);C[k+3]=byte(128+H[i]*9);
   let rough=.70+(roll-.5)*.55+(mid-.5)*.35;rough+=(.47+(fine-.5)*.7+(mid-.5)*.45-rough)*scale;rough+=(.95-rough)*o;rough-=line*.20;
   R[k]=R[k+1]=byte(255*rough+grain*14);R[k+2]=byte(255*(1-.14*scale)*(1-.74*o));R[k+3]=255
 }
 return {n,C,N:normals(H,n,mm),R}
}

// One 4 m floor module. The game turns every copy by a random quarter turn, so the split is lopsided.
const PANELS=[
 // x0, y0, x1, y1 in millimetres, kind
 [0,0,2380,2060,'tread'],[0,2060,1480,4000,'tread'],[1480,2060,2380,4000,'plain'],
 [2380,0,4000,620,'plain'],[2380,620,4000,1500,'drain'],[2380,1500,4000,2980,'hatch'],[2380,2980,4000,4000,'tread']];
export function deck(field,n=1024){
 const mm=4000/n,r=random(9241),m=1023,q=1024/n,N=n*n;
 const C=new Uint8Array(N*4),R=new Uint8Array(N*4),H=new Float32Array(N),top=new Float32Array(N),dirt=new Float32Array(N),mark=new Float32Array(N),hole=new Float32Array(N);
 const cut=scores(n,95,.22,r);
 for(const [x0,y0,x1,y1,kind] of PANELS){
   const a=Math.round(x0/mm),b=Math.round(x1/mm),c=Math.round(y0/mm),d=Math.round(y1/mm);
   for(let y=c;y<d;y++)for(let x=a;x<b;x++){
     const i=x+y*n,u=(x+.5)*mm-x0,v=(y+.5)*mm-y0,w=x1-x0,h=y1-y0,e=Math.min(u,v,w-u,h-v);
     // Rolled border: a dark joint, a rounded lip and a flat margin that carries the fasteners.
     let z=-9*(1-smooth(3,13,e)),t=smooth(10,17,e)*(1-smooth(24,40,e))*.85,g=1-smooth(4,26,e);
     if(kind==='tread'&&e>88){
       const s=125,cu=Math.floor((w-176)/s),cv=Math.floor((h-176)/s),p=(u-w/2)/s+cu/2,o=(v-h/2)/s+cv/2,i0=Math.floor(p),j0=Math.floor(o),k=((i0+j0)&1)?1:-1,l=p-i0-.5,f=o-j0-.5;
       const along=Math.abs(l+k*f)*.7071*s,side=Math.abs(l-k*f)*.7071*s,far=Math.max(along-38,0),D=Math.sqrt(far*far+side*side)-11.5;
       const bar=i0<0||j0<0||i0>=cu||j0>=cv?0:1-smooth(-7,2.5,D);z+=3.4*bar;if(bar)t=Math.max(t,1-smooth(-6,-1,D));if(i0>=0&&j0>=0&&i0<cu&&j0<cv)g=Math.max(g,.55*(1-smooth(2,17,D))*(1-bar))
     }else if(kind==='drain'&&e>96){
       // Long slots between cast ribs.
       const s=(w-192)/3,p=(u-96)%s,L=Math.max(Math.abs(p-s/2)-(s/2-52),0),pitch=(h-192)/8,o=((v-96)%pitch)-pitch/2,D=Math.sqrt(L*L+o*o)-21;
       const inside=1-smooth(-7,2,D);z-=15*inside;hole[i]=inside;t=Math.max(t,(1-smooth(2,9,D))*(1-inside)*.9);g=Math.max(g,.5*(1-smooth(4,26,D))*(1-inside))
     }else if(kind==='hatch'){
       // Lift-out cover in a rebate, with two sunken grips and a worn warning border.
       const k=e-150,j=Math.abs(k);z-=6*(1-smooth(4,12,j));g=Math.max(g,1-smooth(5,24,j));t=Math.max(t,smooth(7,12,k)*(1-smooth(16,30,k))*.8);
       if(e>34&&e<132)mark[i]=((u+v)%170)<85?1:.35;
       for(const s of [-1,1]){
         const gx=Math.max(Math.abs(u-w/2-s*390)-70,0),gy=v-h/2,D=Math.sqrt(gx*gx+gy*gy)-46,bar=Math.abs(gy)-9,cup=1-smooth(-10,3,D);
         z-=13*cup*(1-(1-smooth(-3,4,bar))*.85);hole[i]=Math.max(hole[i],cup*smooth(-2,6,bar)*.75);t=Math.max(t,cup*(1-smooth(-5,1,bar)))
       }
     }else if(kind==='plain'&&w>h&&v>h/2-40&&v<h/2+40&&u>150&&u<w-150&&(u-150)%330<235)mark[i]=.62;
     H[i]=z;top[i]=t;dirt[i]=g
   }
   // Countersunk heads along the margin.
   const gap=430,nx=Math.max(1,Math.round((x1-x0-120)/gap)),ny=Math.max(1,Math.round((y1-y0-120)/gap)),list=[];
   for(let i=0;i<=nx;i++)for(const v of [60,y1-y0-60])list.push([60+(x1-x0-120)*i/nx,v]);
   for(let j=1;j<ny;j++)for(const u of [60,x1-x0-60])list.push([u,60+(y1-y0-120)*j/ny]);
   for(const [u,v] of list){
     const cx=(x0+u)/mm,cy=(y0+v)/mm,k=Math.ceil(36/mm),turn=r()*3;
     for(let y=-k;y<=k;y++)for(let x=-k;x<=k;x++){
       const i=((cx+x)&(n-1))+((cy+y)&(n-1))*n,X=((cx|0)+x+.5-cx)*mm,Y=((cy|0)+y+.5-cy)*mm,D=Math.hypot(X,Y);if(D>34)continue;
       const a=((Math.atan2(Y,X)+turn+7)%1.0472)-.5236,socket=1-smooth(6,9.5,D*Math.cos(a)),ring=(1-smooth(2,5,Math.abs(D-22)));
       H[i]+=1.5*(1-smooth(17,21,D))-3.2*ring-4.5*socket;top[i]=Math.max(top[i]*(1-ring),(1-smooth(15,20,D))*(1-socket));dirt[i]=Math.max(dirt[i],ring,socket,.55*(1-smooth(22,34,D)));mark[i]*=smooth(20,24,D)
     }
   }
 }
 for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i++){
   const X=x*q|0,Y=y*q|0,at=(kx,ky,a,b)=>field[((X*kx+a)&m)+((Y*ky+b)&m)*1024];
   const broad=at(1,1,140,90),mid=at(4,4,17,333),fine=at(9,9,71,205),grain=r()-.5,t=top[i],g=dirt[i],line=cut[i];
   // Boots polish what stands proud. Slag dust and oil stay in the low parts.
   const lane=smooth(.40,.60,broad*.7+mid*.3),wear=t*(.30+.70*lane)*smooth(.34,.47,mid+.05*lane)+(1-t)*.24*smooth(.56,.63,broad*.45+mid*.35+fine*.2);
   const crust=Math.min(1,g*(.62+.9*smooth(.44,.60,mid))+(1-t)*.75*smooth(.545,.60,at(2,2,600,35)*.62+fine*.38)*(1-.7*lane));
   const rust=(1-wear)*smooth(.555,.62,at(3,3,820,410)*.55+fine*.25+g*.16);
   const paint=mark[i]*smooth(.475,.50,mid*.55+fine*.25+broad*.2+.03*(1-lane)-line*.2)*(1-g*.6);
   H[i]+=(broad-.5)*7+(fine-.5)*(.35+1.3*crust)+grain*.10+crust*.55*(1-g)+paint*.28-line*.32*(1-crust);
   let v=128+(mid-.5)*105+(fine-.5)*50+grain*17,c=v+2,b=v+5;
   const s=226+(fine-.5)*90+grain*18;v+=(s-v)*wear;c+=(s-1-c)*wear;b+=(s-3-b)*wear;
   if(paint>0){const e=.80+(mid-.5)*.9;v+=(255*e-v)*paint*.92;c+=(171*e-c)*paint*.92;b+=(62*e-b)*paint*.92}
   const k1=rust*.80,h1=.75+(fine-.4)*1.5;v+=(158*h1-v)*k1;c+=(92*h1-c)*k1;b+=(56*h1-b)*k1;
   const k2=crust*.80,h2=62+(fine-.5)*80;v+=(h2+6-v)*k2;c+=(h2-c)*k2;b+=(h2-5-b)*k2;
   const l=line*70*(1-crust)*(1-.4*rust);v+=l;c+=l;b+=l;
   const shut=1-.90*hole[i];v*=shut;c*=shut;b*=shut;
   const k=4*i;C[k]=byte(v);C[k+1]=byte(c);C[k+2]=byte(b);C[k+3]=byte(128+Math.max(-52,Math.min(40,H[i]*6))*(1-hole[i])+46*hole[i]);
   let rough=.64+(mid-.5)*.5+(fine-.5)*.3;rough+=(.34+(fine-.5)*.5-rough)*wear;rough+=(.60-rough)*paint*.8;rough+=(.93-rough)*Math.max(k1,k2);rough-=line*.16*(1-crust);
   R[k]=R[k+1]=byte(255*rough+grain*14);R[k+2]=byte(255*(.86+.14*wear)*(1-.88*paint)*(1-.76*k1)*(1-.86*k2));R[k+3]=255
 }
 return {n,C,N:normals(H,n,mm),R}
}
