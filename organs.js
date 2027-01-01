// The twelve things a dead rift gives birth to. Every one is still meat, but each has a body of its
// own: horns, lungs, a jaw, marrow bones, a snail of cartilage. The shape says what it does, and the
// colour that burns in its folds is the colour of its sign on the visor.
import * as T from 'three';
import {tube,noise3,weld} from 'props';
import {HUE} from 'gains';
import {SLOPE} from 'heart';
const V=T.Vector3,{min,max,abs,sin,cos,exp,hypot,PI}=Math;
const RELIEF=`float relief(vec3 q){vec3 g=texture2D(grime,q.xy*.55+q.z*.31).rgb,f=texture2D(grime,q.zy*1.7+q.x*.4).rgb;return .0062*f.g+.0075*pow(1.-abs(2.*g.r-1.),4.)-.004*smoothstep(.485,.60,g.b*.58+f.b*.42);}
`;
const BONE=[.40,.33,.23],MEAT=[.125,.020,.016],mixed=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
// Every part carries its own colour and `burn`, how much of the fire inside shows through.
function dress(geo,burn){
 const p=geo.attributes.position,e=new Float32Array(p.count);for(let i=0;i<p.count;i++)e[i]=burn(p.getX(i),p.getY(i),p.getZ(i),i);
 geo.deleteAttribute('uv');geo.deleteAttribute('iron');geo.setAttribute('burn',new T.BufferAttribute(e,1));return geo
}
// A closed body around `at`. `form` gives the radius for a direction, `tone` the colour, `burn` the fire.
function lump({at=[0,0,0],size=[1,1,1],turn=null,detail=9,form=()=>1,tone=()=>MEAT,burn=()=>0}){
 const g=new T.IcosahedronGeometry(1,detail),p=g.attributes.position,n=g.attributes.normal,c=new Float32Array(p.count*3),e=new Float32Array(p.count),index=Array.from({length:p.count},(_,i)=>i),q=turn&&new T.Quaternion().setFromEuler(new T.Euler(...turn));
 const skin=d=>{d.normalize();const r=form(d);return new V(d.x*r*size[0],d.y*r*size[1],d.z*r*size[2])},v=new V();
 for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).normalize();const side=abs(v.y)<.9?new V(0,1,0):new V(1,0,0),x=side.cross(v).normalize(),y=new V().crossVectors(v,x),o=skin(v.clone()),a=skin(v.clone().addScaledVector(x,.015)).sub(o),b=skin(v.clone().addScaledVector(y,.015)).sub(o),m=a.cross(b).normalize();
   c.set(tone(v,o),i*3);e[i]=burn(v,o);if(q){o.applyQuaternion(q);m.applyQuaternion(q)}
   p.setXYZ(i,o.x+at[0],o.y+at[1],o.z+at[2]);n.setXYZ(i,m.x,m.y,m.z)
 }
 g.deleteAttribute('uv');g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('burn',new T.BufferAttribute(e,1));g.setIndex(index);return g
}
const cord=(pts,w,steps,sides,tone=()=>MEAT,burn=()=>0)=>dress(tube(pts,w,steps,sides,tone),burn);
const tooth=(at,to,w,tone=BONE)=>cord([at,at.map((v,i)=>v+(to[i]-v)*.5+(i===1?.02:0)),to],t=>w*(1-t)**.75*(1+.25*exp(-t*9))+.002,7,7,t=>mixed([.16,.035,.022],tone,min(1,t*2.6)));

const FORMS={
 // A skull knot with two rams' horns: what he runs into flies.
 ram(n){
   const out=[lump({at:[0,-.16,0],size:[.50,.62,.50],form:d=>1+.22*(n.cord(d.x*2+4,d.y*2,d.z*2)-.6)-.16*max(0,d.y),tone:d=>mixed([.17,.040,.020],[.055,.014,.010],n.fbm(d.x*3,d.y*3,d.z*3)),burn:d=>max(0,.62-n.cord(d.x*2+4,d.y*2,d.z*2))*3})];
   for(const s of [-1,1]){
     const pts=Array.from({length:15},(_,i)=>{const t=i/14,a=-.5+t*5.3,r=.50*(1-.60*t);return [s*(.26+.62*t**.8+.10*sin(t*3)),.14+sin(a+1.7)*r*1.04-.06*t,.02+cos(a+1.7)*-r]});
     out.push(cord(pts,t=>(.215*(1-t)**.72+.012)*(1+.085*sin(t*78)),74,10,t=>mixed(mixed([.30,.20,.11],[.075,.048,.032],.5+.5*sin(t*78+1.4)),[.13,.030,.02],exp(-t*14))))
   }
   out.push(tooth([-.17,-.55,.30],[-.12,-.92,.40],.075),tooth([.17,-.55,.30],[.12,-.92,.40],.075));return out
 },
 // A pair of lungs on their pipe. They fill and empty.
 air(n){
   const out=[cord([[0,1.02,0],[.01,.80,.02],[0,.52,0]],t=>.115*(1+.13*sin(t*44)),40,12,t=>mixed([.26,.24,.23],[.34,.17,.16],.5+.5*sin(t*44)))];
   for(const s of [-1,1]){
     out.push(cord([[0,.56,0],[s*.13,.44,.02],[s*.30,.24,.02]],t=>.078*(1-.3*t)*(1+.12*sin(t*24)),18,9,()=>[.30,.16,.15]));
     out.push(lump({at:[s*.46,-.14,0],size:[.40,.80,.46],turn:[0,0,-s*.13],detail:11,form:d=>{const inner=max(0,-d.x*s),lobe=abs(d.y*.8+.35*d.z-.12);return (1-.40*inner)*(1-.34*max(0,d.y)**2)*(1-.17*exp(-lobe*lobe*160))*(1+.10*(n.fbm(d.x*5+s*9,d.y*5,d.z*5)-.5))},
       tone:d=>mixed([.30,.155,.165],[.115,.085,.125],n.fbm(d.x*3.2+s*5,d.y*3.2,d.z*3.2)*1.3-.15),burn:d=>{const lobe=d.y*.8+.35*d.z-.12;return exp(-lobe*lobe*420)*1.1+max(0,.52-n.cord(d.x*4+s*7,d.y*4,d.z*4))*1.4}}))
   }
   return out
 },
 // A dead weight on a stake of iron.
 fall(n){
   const box=(v,k)=>1/((abs(v.x)**k+abs(v.y)**k+abs(v.z)**k)**(1/k)),out=[lump({at:[0,.34,0],size:[.80,.44,.66],detail:11,form:d=>min(1.22,box(d,5))*(1+.14*(n.fbm(d.x*4,d.y*4,d.z*4)-.5)),tone:d=>mixed([.115,.105,.105],[.13,.045,.022],n.fbm(d.x*3+8,d.y*3,d.z*3)*1.5-.35),burn:d=>max(0,.50-n.cord(d.x*2.3,d.y*2.3+3,d.z*2.3))*4})];
   out.push(cord([[0,.10,0],[.01,-.45,0],[0,-1.16,0]],t=>.36*(1-t)**.85*(1+.07*sin(t*31))+.006,26,8,t=>mixed([.10,.030,.020],[.20,.20,.215],min(1,t*2.2)),(x,y)=>.55*exp(-((y+.02)**2)*22)));
   for(let i=0;i<6;i++){const a=i/6*2*PI+.3;out.push(tooth([cos(a)*.55,.12,sin(a)*.46],[cos(a)*.62,-.40-.10*(i%2),sin(a)*.52],.10,[.19,.19,.205]))}return out
 },
 // A ring of muscle full of teeth. It only works on what is close.
 close(n){
   const ring=Array.from({length:19},(_,i)=>{const a=i/18*2*PI;return [cos(a)*.62,sin(a)*.62,.03*sin(a*3)]}),out=[cord(ring,t=>.31+.035*sin(t*2*PI*9)+.03*sin(t*2*PI*4+1),84,14,(t,k)=>mixed([.20,.026,.022],[.075,.011,.010],.5+.5*sin(t*2*PI*9+2)),(x,y,z)=>1.5*max(0,.44-hypot(x,y))*3)];
   out.push(lump({at:[0,0,-.20],size:[.52,.52,.20],detail:6,tone:()=>[.012,.002,.002],burn:d=>.55*max(0,d.z)}));
   for(let i=0;i<13;i++){const a=i/13*2*PI,r=.41,q=i%2?.13:.22;out.push(tooth([cos(a)*r,sin(a)*r,.17],[cos(a)*q,sin(a)*q,.34],.075))}
   for(let i=0;i<9;i++){const a=i/9*2*PI+.2;out.push(tooth([cos(a)*.38,sin(a)*.38,-.02],[cos(a)*.17,sin(a)*.17,.10],.055))}return out
 },
 // Three broken bones, tied together, with the marrow standing out of them.
 shell(n){
   const out=[];for(let i=0;i<3;i++){
     const s=i-1,x=t=>s*(.30+.16*t),z=i===1?.20:-.06,lean=.12*s,y0=-.80,y1=.52+.14*(i===1);
     const pts=[0,.33,.66,1].map(t=>[x(t)*(1+.55*t)+lean*t*.4,y0+(y1-y0)*t+(i===1?.16:i?-.16:0)*t,z*(1-.3*t)]);
     out.push(cord(pts,t=>.170*(1-.30*sin(t*PI))+.110*exp(-t*11)*(1+.35*sin(i*2+t*60)),30,12,(t,k)=>mixed(BONE,[.20,.060,.036],max(exp(-t*8)*.8,max(0,n.fbm(t*9,k*5,i*4)-.52)*2.4))));
     const e=pts[3];out.push(lump({at:[e[0],e[1]-.03,e[2]],size:[.128,.12,.128],detail:5,form:d=>1+.7*(n.fbm(d.x*5+i,d.y*5,d.z*5)-.5),tone:()=>[.30,.030,.012],burn:d=>.35+.7*max(0,d.y)}));
     for(let k=0;k<9;k++){const a=k/9*2*PI+i;out.push(tooth([e[0]+cos(a)*.140,e[1]-.10,e[2]+sin(a)*.140],[e[0]+cos(a)*(.150+.04*(k%2)),e[1]+.06+.34*((k*.618+i*.37)%1)**2,e[2]+sin(a)*(.150+.04*(k%2))],.062))}
   }
   const wrap=Array.from({length:23},(_,i)=>{const a=i/22*2*PI*2.4;return [cos(a)*.50,-.22+.20*i/22,.05+sin(a)*.34]});out.push(cord(wrap,t=>.062*(1+.25*sin(t*50)),90,7,()=>[.19,.026,.020]));return out
 },
 // A spine that turns where nothing should turn.
 bounce(n){
   const path=[[-.78,.70,0],[-.10,-.62,.10],[.24,.42,-.05],[.80,-.66,0]],out=[],at=u=>{const k=min(2,Math.floor(u)),f=u-k;return path[k].map((v,i)=>v+(path[k+1][i]-v)*f)};
   out.push(cord(path.flatMap((p,i)=>i<3?[p,at(i+.5)]:[p]),t=>.085,60,8,()=>[.20,.035,.022],()=>.25));
   for(let i=0;i<=15;i++){
     const u=i/15*3*.999,p=at(u),q=at(min(2.999,u+.05)),a=Math.atan2(q[1]-p[1],q[0]-p[0]),corner=min(abs(u-1),abs(u-2)),k=1-.30*abs(i/15-.5);
     out.push(lump({at:p,size:[.105*k,.20*k,.20*k],turn:[0,0,a],detail:4,form:d=>1+.22*abs(d.y)**4,tone:()=>mixed([.40,.28,.10],[.17,.065,.028],n(i,2,3)*.6),burn:()=>.9*max(0,1-corner*3.2)}));
     for(const s of [-1,1])out.push(tooth([p[0]-sin(a)*.13*s,p[1]+cos(a)*.13*s,p[2]],[p[0]-sin(a)*.40*s*k-cos(a)*.07,p[1]+cos(a)*.40*s*k-sin(a)*.07,p[2]-.03],.052,[.42,.30,.11]))
   }
   return out
 },
 // A knot of nerve. The light runs out along the threads.
 arc(n){
   const out=[lump({size:[.44,.40,.42],detail:12,form:d=>1+.22*(abs(sin(d.x*9+4*n(d.x*2,d.y*2,d.z*2)*3)*cos(d.y*8+d.z*5))-.5),tone:d=>mixed([.20,.135,.20],[.07,.04,.10],.5+.5*sin(d.x*9)),burn:d=>max(0,.30-abs(sin(d.x*9+4*n(d.x*2,d.y*2,d.z*2)*3)*cos(d.y*8+d.z*5)))*3.4})];
   for(let i=0;i<13;i++){
     const y=1-2*(i+.5)/13,r=(1-y*y)**.5,a=i*2.4,d=[cos(a)*r,y,sin(a)*r*.8],long=.92+.22*((i*.618)%1),bend=k=>d.map((v,j)=>v*(.32+(long-.32)*k)+.13*sin(k*5+i*2+j*2.1)*k),tip=bend(1);
     out.push(cord([bend(0),bend(.33),bend(.66),tip],t=>.062*(1-t)**.8+.013,16,6,t=>mixed([.17,.09,.17],[.09,.09,.22],t),(x,y,z)=>max(0,hypot(x,y,z)-.45)*1.1));
     const twig=[bend(.6),bend(.75).map((v,j)=>v+.12*cos(i+j*2)),bend(.85).map((v,j)=>v+.24*cos(i+j*2))];out.push(cord(twig,t=>.022*(1-t)+.006,6,5,()=>[.12,.09,.2],()=>.7));
     out.push(lump({at:tip,size:[.062,.062,.062],detail:2,tone:()=>[.2,.2,.4],burn:()=>2.2}))
   }
   return out
 },
 // An eye that someone put out with an iron. It still marks what it looks at.
 mark(n){
   const iris=d=>Math.acos(max(-1,min(1,d.z/hypot(d.x,d.y,d.z)))),out=[lump({size:[.66,.66,.66],detail:16,form:d=>{const a=iris(d);return 1+.045*exp(-(((a-.46)/.10)**2))-.13*exp(-((a/.24)**2))},
     tone:d=>{const a=iris(d),q=Math.atan2(d.y,d.x),vein=max(0,n.cord(d.x*3,d.y*3,d.z*3)-.72)*3.2;return a<.17?[.004,.003,.003]:a<.46?mixed([.21,.060,.012],[.05,.012,.006],.5+.5*sin(q*31)):mixed([.36,.32,.275],[.20,.012,.010],min(1,vein+max(0,a-1)*.55))},burn:d=>{const a=iris(d);return a<.17?0:1.25*exp(-(((a-.33)/.10)**2))*(.6+.4*sin(Math.atan2(d.y,d.x)*31))}})];
   for(const s of [-1,1])out.push(lump({size:[.76,.76,.76],detail:11,turn:[s*.10,0,.12*s],form:d=>{const edge=d.z*1.10-abs(d.y)*.95-(s*d.y<0?9:0)+.10*(n.fbm(d.x*6,d.y*6,s*3)-.5);return edge>.02||s*d.y<-.12?.62:1+.10*(n.fbm(d.x*4,d.y*4,d.z*4)-.5)},tone:d=>mixed([.17,.040,.030],[.06,.014,.011],n.fbm(d.x*5,d.y*5,d.z*5+3))}));
   out.push(cord([[0,-.05,-.55],[.10,-.30,-.86],[-.10,-.72,-.80],[.06,-1.04,-.66]],t=>.13*(1-.72*t)*(1+.12*sin(t*40)),30,9,()=>[.22,.050,.036]));return out
 },
 // Plates that grew over a wound, one on top of the other.
 plate(n){
   const out=[lump({size:[.58,.86,.40],tone:()=>[.10,.020,.014],burn:d=>.55*max(0,d.z)})];
   for(let j=0;j<5;j++)for(const s of j===4?[0]:[-1,1]){
     const y=.68-.34*j,w=.52-.045*abs(j-1.5),z=.22+.17*cos((j-1.4)*.62);
     out.push(lump({at:[s*.265,y-.03*abs(s),z-.05*abs(s)],size:[w*.74,.31,.14],turn:[.50-.17*j*.3,s*.46,-s*.16],detail:8,form:d=>1+.09*(n.fbm(d.x*5+j*3+s,d.y*5,d.z*4)-.5)-.10*max(0,d.y),
       tone:(d,o)=>mixed(mixed([.060,.075,.038],[.022,.026,.018],n.fbm(d.x*4+j,d.y*9,s*2)*1.4-.2),[.34,.30,.19],max(0,min(1,(-d.y-.62)*3.4))),burn:()=>0}))
   }
   for(const s of [-1,1])for(let j=0;j<3;j++)out.push(tooth([s*.50,.42-.38*j,.10],[s*(.88-.08*j),.30-.42*j,.02],.085,[.30,.27,.17]));return out
 },
 // The snail of the inner ear, torn out with its nerve. Balance, and a sense for the last moment.
 reflex(n){
   const pts=Array.from({length:44},(_,i)=>{const t=i/43,a=t*2*PI*2.55-.9,r=.74*(1-t)**1.05+.05;return [cos(a)*r,sin(a)*r,-.16+.50*t]});
   const out=[cord(pts,t=>(.265*(1-t)**.86+.030)*(1+.05*sin(t*150)),190,13,(t,k)=>mixed(mixed([.36,.34,.29],[.13,.15,.14],.5+.5*sin(t*150)),[.17,.035,.028],max(0,exp(-t*16))),(x,y,z,i)=>{const k=(i%14)/13;return 1.1*exp(-(((k-.52)/.055)**2))})];
   for(let i=0;i<4;i++){const a=.5*i-.55;out.push(cord([[.52+.05*i,-.44,-.16],[.66+.09*i,-.72-.03*i,-.10],[.50+.17*i,-1.02+.05*i,.02]],t=>.052*(1-t)+.012,12,6,()=>[.21,.10,.075]))}
   for(let i=0;i<3;i++){const c=Array.from({length:11},(_,k)=>{const a=-.4+k/10*3.9;return [-.50+(i===1?.12:0)+cos(a)*.27*(i===2?.35:1),.50+sin(a)*.27,-.12+(i===0?0:i===1?.22*cos(a):.27*cos(a))]});out.push(cord(c,.058,26,7,()=>[.33,.31,.26]))}return out
 },
 // A swollen sac of blood gone black. It leaks.
 blood(n){
   const vein=d=>n.cord(d.x*2.1+3,d.y*1.7,d.z*2.1),out=[lump({at:[0,-.10,0],size:[.72,.86,.66],detail:14,form:d=>(1-.46*max(0,d.y)**1.3)*(1+.10*max(0,vein(d)-.74)*4+.07*(n.fbm(d.x*3,d.y*3,d.z*3)-.5)),tone:d=>mixed([.018,.006,.008],[.16,.008,.010],max(0,vein(d)-.78)*4.5),burn:d=>max(0,vein(d)-.80)*7})];
   out.push(cord([[0,.44,0],[.05,.72,.03],[-.10,.96,0]],t=>.19*(1-.45*t)*(1+.10*sin(t*26)),18,10,()=>[.085,.012,.012]));for(const [x,z,l] of [[.12,.18,.42],[-.20,.10,.30],[.02,-.2,.36],[.30,-.02,.22]])out.push(cord([[x,-.80,z],[x*1.02,-.92,z],[x,-.92-l,z]],t=>.044*(1-t)**.6+.022*exp(-(((t-.93)/.06)**2))+.004,14,7,()=>[.060,.004,.005],()=>.10));return out
 },
 // A leech as thick as an arm. It lives on what it takes.
 hunger(n){
   const pts=[[.52,-.86,-.25],[-.20,-.92,-.10],[-.72,-.46,0],[-.34,.02,.02],[.34,.12,-.10],[.62,.52,-.06],[.18,.86,.10],[-.22,.62,.42]],w=t=>(.13+.17*sin(min(1,t*1.12)*PI*.72))*(1+.085*sin(t*118));
   const out=[cord(pts,w,130,13,(t,k)=>mixed(mixed([.155,.085,.150],[.050,.026,.055],.5+.5*sin(t*118+2)),[.24,.15,.16],.55*max(0,sin(k*2*PI))**2),(x,y,z)=>.6*max(0,.42-hypot(x+.22,y-.62,z-.42))*3)],head=new V(-.25,.59,.47),d=new V(-.36,-.24,.85).normalize(),a=new V(0,1,0).cross(d).normalize(),b=new V().crossVectors(d,a);
   const ring=Array.from({length:13},(_,i)=>{const q=i/12*2*PI,p=head.clone().addScaledVector(a,cos(q)*.215).addScaledVector(b,sin(q)*.215);return [p.x,p.y,p.z]});out.push(cord(ring,t=>.095+.012*sin(t*2*PI*9),46,9,()=>[.25,.060,.095]));
   out.push(lump({at:head.clone().addScaledVector(d,-.05).toArray(),size:[.19,.19,.19],detail:4,tone:()=>[.03,.004,.01],burn:()=>.75}));for(let i=0;i<10;i++){const q=i/10*2*PI,p=head.clone().addScaledVector(a,cos(q)*.165).addScaledVector(b,sin(q)*.165).addScaledVector(d,.05),e=head.clone().addScaledVector(a,cos(q)*.05).addScaledVector(b,sin(q)*.05).addScaledVector(d,.13);out.push(tooth(p.toArray(),e.toArray(),.042))}return out
 }
};
// What a carrier wears, and what is left of it: glands that grew where they do not belong, full of light.
let sac=null;
function glands(n){
 const out=[],vein=d=>n.cord(d.x*2.4+2,d.y*2.2,d.z*2.4);
 for(const [x,y,z,r] of [[0,.10,.05,.58],[-.56,-.18,.10,.40],[.50,-.26,-.06,.44],[.16,.62,-.12,.30]])
   out.push(lump({at:[x,y,z],size:[r,r*1.12,r],detail:8,form:d=>1+.5*max(0,vein(d)-.84)+.08*(n.fbm(d.x*3+x*9,d.y*3,d.z*3)-.5),tone:d=>mixed([.12,.034,.030],[.20,.040,.034],max(0,vein(d)-.8)*5),burn:d=>min(1,max(0,.94-vein(d))/.15)*(.62+.8*n.fbm(d.x*2+y*7,d.y*2,d.z*2+4))}));
 for(let i=0;i<7;i++){const a=i*.9+.3,x=cos(a),z=sin(a);out.push(cord([[x*.30,.42-.1*(i%3),z*.30],[x*.74,.05,z*.66],[x*.62,-.62,z*.56],[x*(.86+.2*(i%2)),-1.02,z*.8]],t=>.085*(1-t)**.6+.018,16,7,()=>[.15,.028,.022]))}
 return out
}
// It shines through the dark around it, so one carrier among others is known from across a room.
const shared=new Map();let bloom=null;
function soft(){
 const n=64,d=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const q=max(0,1-Math.hypot(x-31.5,y-31.5)/31.5),v=255*q**2.6,i=(y*n+x)*4;d[i]=d[i+1]=d[i+2]=v;d[i+3]=255}
 const t=new T.DataTexture(d,n,n);t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;return t
}
export function gland(id,m){
 let made=shared.get(id);
 if(!made){
   made=organ(id,m,sac||(sac=glands(noise3(57))),1.7);bloom||=soft();
   made.halo=new T.SpriteMaterial({name:'Gland light',map:bloom,color:new T.Color(HUE[id]).multiplyScalar(.34),blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false});shared.set(id,made)
 }
 const mesh=made.mesh.clone(),halo=new T.Sprite(made.halo);halo.scale.setScalar(4.6);mesh.add(halo);mesh.visible=true;mesh.name='Carrier / '+id;
 return {mesh,halo,beat:made.beat}
}
export function organ(id,m,given=null,glow=1){
 const parts=given?given.map(g=>g.clone()):FORMS[id](noise3(91)),low=new V();let deep=0;for(const g of parts){g.computeBoundingBox();if(g.boundingBox.min.y<deep){deep=g.boundingBox.min.y;g.boundingBox.getCenter(low)}}
 for(let i=0;i<5;i++){const a=i*2.4,x=low.x*.5+.26*cos(a)*(1+.4*(i%2)),z=low.z*.5+.20*sin(a)-.05,l=.30+.34*((i*.618)%1);parts.push(cord([[x*.8,deep*.55,z*.8],[x,deep*.86,z],[x+.05*sin(i*3),deep-l*.55,z],[x+.09*sin(i*3+1),deep-l,z+.03]],t=>.040*(1-t)**.7+.016*exp(-(((t-.92)/.07)**2))+.004,18,6,()=>[.17,.020,.016]))}
 const geo=weld(parts),beat={value:0},rate={value:0},mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:0,side:T.DoubleSide}),fire={value:new T.Color(HUE[id]).multiplyScalar(glow)};mat.name='Organ';
 geo.computeBoundingSphere();const k=1.18/geo.boundingSphere.radius;geo.scale(k,k,k);
 mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{beat,rate,fire,grime:{value:m.field}});
   shader.vertexShader='attribute float burn;varying vec3 raw;varying float hot;uniform float beat,rate;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n raw=position;hot=burn;transformed*=1.+rate*(.055*beat*sin(position.y*3.+position.x*2.+1.)+.03*beat);');
   shader.fragmentShader='varying vec3 raw;varying float hot;uniform float beat;uniform vec3 fire;uniform sampler2D grime;\n'+RELIEF+SLOPE+shader.fragmentShader
     .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 g=texture2D(grime,raw.xy*.55+raw.z*.31).rgb,f=texture2D(grime,raw.zy*1.7+raw.x*.4).rgb;
      float clot=smoothstep(.485,.60,g.b*.58+f.b*.42),film=smoothstep(.40,.72,g.r),grey=dot(diffuseColor.rgb,vec3(.4,.4,.2));
      diffuseColor.rgb=mix(vec3(grey),diffuseColor.rgb,.78)*(.20+.78*g.g)*(.55+.8*f.r);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.26,.21),film*.62);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.0014,.0011),.90*clot);`)
     .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=clamp(mix(roughnessFactor+.24+.5*(f.b-.40),.50,clot*.85),.42,.92);')
     .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=slope(-vViewPosition,normal,raw);')
     .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      float ember=smoothstep(.18,.95,hot)*hot*(1.-.75*clot)*smoothstep(.25,.62,f.b+.2*hot);
      totalEmissiveRadiance+=fire*(ember*(.30+.75*beat)+rim*(.022+.035*beat));`)
 };
 mat.customProgramCacheKey=()=>'organ-v5';
 const mesh=new T.Mesh(geo,mat);mesh.name='Rift / organ '+id;mesh.castShadow=mesh.receiveShadow=false;mesh.visible=false;mesh.frustumCulled=false;rate.value=id==='air'?2.2:1;return {mesh,beat}
}
