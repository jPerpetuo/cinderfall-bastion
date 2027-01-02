// What covers the walls of the closed rooms, as a thing with a thickness: plaster over brick, concrete cast in
// panels over its iron, glazed tiles over grout. A picture of a broken wall shows the same hole every two
// metres. Here the damage follows noise in the world, so every wall lost something else, the broken edge has
// depth, and what lies behind it is built: bricks one by one, bars of rust, and the pieces on the floor below.
import * as T from 'three';
const {PI,min,max,abs,sin,cos,hypot,round,floor,ceil}=Math,V=T.Vector3,STEP=8,SIZE=.64;

// ---- Small shapes -----------------------------------------------------------------------------------------
// Flat faces, each with its own corners, so a chipped edge stays sharp.
function faceted(faces){
 const p=[],n=[],uv=[],idx=[],a=new V(),b=new V(),c=new V();
 for(const f of faces){
   const at=p.length/3;a.set(...f[0]);b.set(...f[1]).sub(a);c.set(...f[2]).sub(a);b.cross(c);if(b.lengthSq()<1e-14&&f[3]){b.set(...f[2]).sub(a);c.set(...f[3]).sub(a);b.cross(c)}b.normalize();
   for(const q of f){p.push(...q);n.push(b.x,b.y,b.z);uv.push(q[0]+q[2],q[1])}
   for(let i=1;i<f.length-1;i++)idx.push(at,at+i,at+i+1)
 }
 const g=new T.BufferGeometry();for(const [name,list,size] of [['position',p,3],['normal',n,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(list,size));g.setIndex(idx);return g
}
// A block that looks along +z and has no back: its front in `nx` by `ny` fields, a broken edge all round it.
// `deep`: whether its sides go all the way down, or stop where the joint hides them.
function slabOf(w,h,d,edge,nx,ny,rough,dice,deep=true){
 const f=[],at=(i,j,e)=>{const x=(i/nx-.5)*(w-2*edge*e),y=(j/ny-.5)*(h-2*edge*e);return [x,y]},k=(i,j)=>dice(i*3.1+.5,j*2.7+w*9,h*31),
  top=[],rim=[];for(let j=0;j<=ny;j++){top.push([]);rim.push([]);for(let i=0;i<=nx;i++){const q=k(i,j)-.5,corner=(i%nx===0)&&(j%ny===0)?max(0,k(i+9,j+4)-.45)*2.4:0,[x,y]=at(i,j,1+corner),[a,b]=at(i,j,.1+.3*corner);top[j].push([x,y,d/2+q*rough]);rim[j].push([a,b,d/2-edge*(1+.6*q+corner)])}}
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)f.push([top[j][i],top[j][i+1],top[j+1][i+1],top[j+1][i]]);
 const ring=[];for(let i=0;i<nx;i++)ring.push([0,i,0,i+1]);for(let j=0;j<ny;j++)ring.push([j,nx,j+1,nx]);for(let i=nx;i>0;i--)ring.push([ny,i,ny,i-1]);for(let j=ny;j>0;j--)ring.push([j,0,j-1,0]);
 for(const [a,b,c,e] of ring){const p=rim[a][b],q=rim[c][e];if(deep)f.push([[p[0],p[1],-d/2],[q[0],q[1],-d/2],top[c][e],top[a][b]]);else f.push([p,q,top[c][e],top[a][b]])}
 return faceted(f)
}
// Nothing but hard corners: what falls off a wall.
function lumpOf(dice,salt){const g=new T.IcosahedronGeometry(.5,0),p=g.attributes.position,f=[];for(let i=0;i<p.count;i+=3)f.push([0,1,2].map(k=>{const x=p.getX(i+k),y=p.getY(i+k),z=p.getZ(i+k),r=.62+.9*dice(x*3+salt,y*3,z*3);return [x*r*1.15,y*r*.72,z*r]}));return faceted(f)}
// A profile pulled along a wall or stood up beside it, with its outer corners knocked off. `line` holds points
// (across, out); the piece is one metre long and whole at both ends, so any two of them fit together.
function worn(line,standing,dice,salt,amount=1){
 const pts=[];for(let i=1;i<line.length;i++){const [a,b]=line[i-1],[c,d]=line[i],n=max(1,round(hypot(c-a,d-b)/.065));for(let k=0;k<n;k++)pts.push([a+(c-a)*k/n,b+(d-b)*k/n,0])}pts.push([...line[line.length-1],0]);
 // How sharp a corner is: where the profile turns away from the wall, by more than a little.
 const turn=line.map((p,i)=>{if(!i||i===line.length-1)return 0;const [a,b]=line[i-1],[c,d]=line[i+1],u=[p[0]-a,p[1]-b],v=[c-p[0],d-p[1]],z=(u[0]*v[1]-u[1]*v[0])/(hypot(...u)*hypot(...v)||1);return standing?-z:z});
 for(const p of pts)line.forEach((q,i)=>{const s=abs(turn[i])>.3?1:0,d=hypot(p[0]-q[0],p[1]-q[1]);if(s&&turn[i]>0===turn[max(1,turn.findIndex(t=>abs(t)>.3))]>0)p[2]=max(p[2],1-min(1,d/.10))});
 const mid=(line[0][0]+line[line.length-1][0])/2,rows=14,grid=[];
 for(let j=0;j<=rows;j++){const t=j/rows,hold=min(1,min(t,1-t)*9);grid.push(pts.map(([a,o,c],i)=>{
   const big=max(0,dice(t*2.6+salt,i*.11,salt)-.52)*2.1,small=max(0,dice(t*9+salt,i*.45,salt+4)-.60)*1.1,bite=hold*amount*(c*(.055*big+.040*small)+.0035*(dice(t*11,i*.9,salt+8)-.5)),l=max(.02,hypot(a-mid,o)),q=max(0,1-bite/max(.06,l));
   const A=mid+(a-mid)*q,O=max(0,o*q-(standing?0:bite*.25));return standing?[A,t,O]:[t-.5,A,O]}))}
 const f=[];for(let j=0;j<rows;j++)for(let i=1;i<pts.length;i++){const a=grid[j][i-1],b=grid[j][i],c=grid[j+1][i],d=grid[j+1][i-1];if(standing)f.push([a,b,c],[a,c,d]);else f.push([a,c,b],[a,d,c])}
 return f
}
export function relics(dice){
 const out={};
 for(let i=0;i<3;i++){out['brick'+i]=slabOf(.223,.063,.07,.0065,3,1,.005,(x,y,z)=>dice(x+i*17,y,z));out['chunk'+i]=lumpOf(dice,i*7.3)}
 out.tile0=slabOf(1,1,.16,.035,1,1,0,()=>.45,false);
 // One with a corner gone.
 {const e=.035,d=.08,o=[[-.5,-.5],[.5,-.5],[.5,.12],[.16,.5],[-.5,.5]],q=o.map(([x,y])=>[x*(1-2*e),y*(1-2*e)]),f=[q.map(([x,y])=>[x,y,d])];o.forEach((p,i)=>{const n=(i+1)%5;f.push([[...p,d-e],[...o[n],d-e],[...q[n],d],[...q[i],d]],[[...p,-d],[...o[n],-d],[...o[n],d-e],[...p,d-e]])});out.tile1=faceted(f)}
 // The cone a tie rod left in cast concrete.
 {const f=[],n=7;for(let i=0;i<n;i++){const a=i/n*2*PI,b=(i+1)/n*2*PI,p=(t,r,z)=>[cos(t)*r,sin(t)*r,z];f.push([[0,0,.0012],p(a,.026,.0012),p(b,.026,.0012)])}out.tie=faceted(f)}
 // A bar of the mesh in the concrete. It is thinner than a finger and its ends are never seen.
 out.bar=new T.CylinderGeometry(1,1,1,5,1,true);
 return out
}
export {worn,faceted};

// ---- Coats ------------------------------------------------------------------------------------------------
// deep: how thick. panel: cast in pieces of this size. tile: width and height of one. under: what is behind.
// gone: the share of it that is lost. low: how much worse it is near the floor.
export const COAT={
 wall:{deep:.06,panel:[1.28,2.44],under:'bars',gone:.06,low:.03},moss:{deep:.06,panel:[1.28,2.44],under:'bars',gone:.08,low:.05},rebar:{deep:.065,panel:[1.28,2.44],under:'bars',gone:.17,low:.03},pier:{deep:.06,panel:[1.28,2.44],under:'bars',gone:.07,low:.04},
 peel:{deep:.036,under:'brick',gone:.14,low:.05},ward:{deep:.034,under:'brick',gone:.09,low:.04},cream:{deep:.034,under:'brick',gone:.09,low:.03},oxide:{deep:.034,under:'brick',gone:.09,low:.06},ruin:{deep:.040,under:'brick',gone:.30,low:.06},
 tileWall:{tile:[.15,.15],gone:.08,low:.04},metro:{tile:[.20,.10],shift:.5,gone:.07,low:.04},
 brick:{deep:.026,over:'peel',gone:.74,low:-.05},vault:{deep:.026,over:'peel',gone:.88,low:-.05}
};
// The value of the noise above which so much of a wall lies.
const SHARE=[[0,.84],[.005,.80],[.015,.762],[.03,.731],[.05,.705],[.07,.686],[.10,.662],[.15,.632],[.20,.608],[.30,.569],[.40,.534],[.50,.502],[.60,.470],[.70,.435],[.80,.396],[.90,.342],[1,.20]];
const cutAt=f=>{f=max(0,min(1,f));let i=1;while(SHARE[i][0]<f)i++;const [a,b]=SHARE[i-1],[c,d]=SHARE[i];return b+(d-b)*(f-a)/(c-a)};
// Slabs of a floor, one unit wide, long and high with their top at y = .5. Corners broke off, edges chipped, and
// some cracked right through, their parts no longer quite level.
export function slabs(dice){
 const out={};
 const part=(f,line,salt,tilt)=>{
   const n=line.length,[tx,tz,ty]=tilt,T_=[],M=[],ins=line.map(([x,z],i)=>{const a=dice(x*5+salt,z*5,salt),b=dice(x*17,salt,z*17);return .004+.052*max(0,a-.62)/.38+.010*b*b});
   for(let i=0;i<n;i++){const [a,b]=line[(i+n-1)%n],[c,d]=line[(i+1)%n],l=hypot(c-a,d-b)||1,nx=-(d-b)/l,nz=(c-a)/l,[x,z]=line[i],e=ins[i],at=(k,y)=>{const X=x+nx*k,Z=z+nz*k;return [X,y+ty+tx*X+tz*Z,Z]};T_.push(at(e+.004,.5));M.push(at(e*.42,.5-min(.72,.06+e*13)));}
   const flat=T_.map(p=>new T.Vector2(p[0],p[2])),up=new V(-tx,1,-tz).normalize(),A=new V(),C=new V(),tri=(a,b,c,m)=>{A.subVectors(C.set(...b),new V(...a));const q=new V(...c).sub(new V(...a)),N=m||A.cross(q).normalize();f.p.push(...a,...b,...c);for(let t=0;t<3;t++)f.n.push(N.x,N.y,N.z)};
   for(const [a,b,c] of T.ShapeUtils.triangulateShape(flat,[])){const s=(flat[b].x-flat[a].x)*(flat[c].y-flat[a].y)-(flat[b].y-flat[a].y)*(flat[c].x-flat[a].x);if(s<0)tri(T_[a],T_[b],T_[c],up);else tri(T_[a],T_[c],T_[b],up)}
   for(let i=0;i<n;i++){const j=(i+1)%n;tri(T_[i],M[j],M[i]);tri(T_[i],T_[j],M[j])}
 };
 // Points along a stretch, its end left out. Inward lies to the left of the way round.
 const way=(a,b,step=.08)=>{const o=[],n=max(1,round(hypot(b[0]-a[0],b[1]-a[1])/step));for(let t=0;t<n;t++)o.push([a[0]+(b[0]-a[0])*t/n,a[1]+(b[1]-a[1])*t/n]);return o},walk=pts=>pts.flatMap((a,i)=>way(a,pts[(i+1)%pts.length]));
 const crack=(a,b,salt)=>{const n=11,o=[];for(let i=1;i<n;i++){const t=i/n,w=.26*(dice(t*4.3+salt,2,salt)-.5)+.09*(dice(t*13,salt,5)-.5);o.push([a[0]+(b[0]-a[0])*t-(b[1]-a[1])*w,a[1]+(b[1]-a[1])*t+(b[0]-a[0])*w])}return o};
 const make=(id,parts)=>{const f={p:[],n:[]};for(const [line,salt,tilt=[0,0,0]] of parts)part(f,line,salt,tilt);const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(f.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(f.n,3));g.setAttribute('uv',new T.BufferAttribute(new Float32Array(f.p.length/3*2),2));g.setIndex([...Array(f.p.length/3).keys()]);out[id]=g};
 const Q=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
 make('slab0',[[walk(Q),1.7]]);make('slab1',[[walk(Q),8.3]]);make('slab2',[[walk([[-.5,-.5],[.5,-.5],[.5,.33],[.43,.37],[.36,.44],[.34,.5],[-.5,.5]]),4.1]]);
 const split=(id,a,b,salt,t0,t1)=>{const c=crack(a,b,salt),[p,q,r,s]=Q;make(id,[[[...way(p,q),...way(q,b),b,...[...c].reverse(),...way(a,p)],salt+1,t0],[[a,...c,...way(b,r),...way(r,s),...way(s,a)],salt+5,t1]])};
 split('slab3',[-.5,.12],[.5,-.20],3.3,[.05,-.10,-.08],[-.04,.06,-.055]);split('slab4',[-.5,-.24],[.5,.30],7.9,[-.09,.05,-.075],[.03,-.07,-.055]);
 return out
}
export function coats(kit){
 const {R,swing,field,form,add,lay,geo,base,own}=kit,COUNT={bricks:0,tiles:0,chunks:0,bars:0};
 // How far gone a point is: above zero the coat has fallen off. Broad damage first, then two sizes of crumbs.
 const broad=(x,y,z)=>field.fbm(x*.37+11,y*.46,z*.37+5),crumbs=(x,y,z)=>.17*(field(x*2.3,y*2.6,z*2.3)-.5)+.07*(field(x*8.1,y*8.1,z*8.1)-.5);
 const store=new Map(),pile=(id)=>{const key=own()+'|'+id;let b=store.get(key);if(!b)store.set(key,b={id,room:own(),p:[],n:[],c:[],i:[]});return b};
 const side=s=>round(s.yaw/(PI/2))&3;
 function wall(s){const [x,z]=s.at(0,0),[a,b]=s.at(1,0),[c,d]=s.at(0,1);return {x,z,side:side(s),ax:a-x,az:b-z,nx:c-x,nz:d-z,flip:-(b-z)*(c-x)+(a-x)*(d-z)<0}}

 // One piece of coat, from u0 to u1 along the wall and v0 to v1 above the floor of the room.
 function piece(s,r,w,u0,u1,v0,v1,{id,deep,under,cut,low,k,g=0,off=0,edges=false}){
   if(u1-u0<.06||v1-v0<.06)return;
   const nb=max(1,round((u1-u0)/SIZE)),mb=max(1,round((v1-v0)/SIZE)),N=nb*STEP,M=mb*STEP,du=(u1-u0)/N,dv=(v1-v0)/M,val=new Float32Array((N+1)*(M+1)).fill(NaN),ids=new Int32Array((N+1)*(M+1)).fill(-1),front=pile(id+'~'+w.side),rim=pile('crumb~'+w.side),B=base(),H=r.head;
   // Only close to an edge do the small sizes of damage matter. Far from one they cannot change anything.
   const loss=(u,v)=>{
     const x=w.x+w.ax*u,z=w.z+w.az*u,y=r.y+v,X=x*.37+11,Y=y*.46,Z=z*.37+5;
     let m=.55*field(X,Y,Z)+low*max(0,1-v/1.5)+.05*max(0,1-(H-v)/1.2)-cut;if(m<-.64||m>.18)return m<0?m+.225:m+.1;
     m+=.29*field(X*2.1+3,Y*2.1,Z*2.1);if(m<-.34||m>.18)return m<0?m+.08:m+.05;
     m+=.16*field(X*4.3,Y*4.3+7,Z*4.3);return m<-.18||m>.20?m:m+crumbs(x,y,z)},at=(i,j)=>{const q=i+j*(N+1);let m=val[q];if(m!==m)m=val[q]=loss(u0+i*du,v0+j*dv);return m};
   // Blocks that hold some of a broken edge are cut finely. The others are one flat face.
   const live=new Uint8Array(nb*mb),todo=[];for(let b=0;b<mb;b++)for(let a=0;a<nb;a++){let m=-9;for(const j of [0,4,8])for(const i of [0,4,8])m=max(m,at(a*STEP+i,b*STEP+j));if(m>-.045){live[a+b*nb]=1;todo.push([a,b])}}
   while(todo.length){const [a,b]=todo.pop();for(const [p,q] of [[1,0],[-1,0],[0,1],[0,-1]]){const c=a+p,d=b+q;if(c<0||d<0||c>=nb||d>=mb||live[c+d*nb])continue;let hit=false;for(let t=0;t<=STEP&&!hit;t++)hit=(p?at((a+(p>0))*STEP,b*STEP+t):at(a*STEP+t,(b+(q>0))*STEP))>0;if(hit){live[c+d*nb]=1;todo.push([c,d])}}}
   const quiet=(a,b)=>a>=0&&b>=0&&a<nb&&b<mb&&!live[a+b*nb];
   const put=(o,u,v,out,nx,ny,nz,shade)=>{o.p.push(w.x+w.ax*u+w.nx*out,r.y+v,w.z+w.az*u+w.nz*out);o.n.push(nx,ny,nz);o.c.push(shade,B,g);return o.p.length/3-1};
   const tri=(o,a,b,c)=>{if(w.flip)o.i.push(a,c,b);else o.i.push(a,b,c)};
   const flat=(a,b,c,d)=>{const e=.0015,x0=a>u0+1e-6?a-e:a,x1=b<u1-1e-6?b+e:b,y0=c>v0+1e-6?c-e:c,y1=d<v1-1e-6?d+e:d,q=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([u,v])=>put(front,u,v,off,w.nx,0,w.nz,k));tri(front,q[0],q[1],q[2]);tri(front,q[0],q[2],q[3])};
   {const done=live.slice();for(let b=0;b<mb;b++)for(let a=0;a<nb;a++){if(done[a+b*nb])continue;let c=a+1,d=b+1;while(c<nb&&!done[c+b*nb])c++;for(;d<mb;d++){let ok=true;for(let i=a;i<c&&ok;i++)ok=!done[i+d*nb];if(!ok)break}for(let j=b;j<d;j++)for(let i=a;i<c;i++)done[i+j*nb]=1;flat(u0+a*STEP*du,u0+c*STEP*du,v0+b*STEP*dv,v0+d*STEP*dv)}}
   // Close to a broken edge the coat has come loose and stands off a little.
   const lift=m=>{const t=max(0,min(1,(m+.055)/.055));return deep*.24*t*t},slope=m=>m>-.055&&m<=0?deep*.48*(m+.055)/(.055*.055):0;
   const node=(i,j)=>{const q=i+j*(N+1);if(ids[q]>=0)return ids[q];const m=min(0,at(i,j)),a=i/STEP,b=j/STEP,A=floor(a),C=floor(b),still=i%STEP===0&&(quiet(A-1,min(C,mb-1))||quiet(A,min(C,mb-1)))||j%STEP===0&&(quiet(min(A,nb-1),C-1)||quiet(min(A,nb-1),C));
     let x=w.nx,y=0,z=w.nz;const d=still?0:slope(m);if(d){const gu=(at(min(N,i+1),j)-at(max(0,i-1),j))/(2*du)*d,gv=(at(i,min(M,j+1))-at(i,max(0,j-1)))/(2*dv)*d;x-=gu*w.ax;z-=gu*w.az;y-=gv;const l=hypot(x,y,z);x/=l;y/=l;z/=l}
     return ids[q]=put(front,u0+i*du,v0+j*dv,off+(still?0:lift(m)),x,y,z,k)};
   const cuts=new Map(),cross=(i,j,p,q)=>{
     const a=i+j*(N+1),b=p+q*(N+1),key=a<b?a*4194304+b:b*4194304+a,was=cuts.get(key);if(was)return was;
     const m=at(i,j),n=at(p,q),t=m/(m-n),u=u0+(i+(p-i)*t)*du,v=v0+(j+(q-j)*t)*dv,e=.03,gu=loss(u+e,v)-loss(u-e,v),gv=loss(u,v+e)-loss(u,v-e),l=hypot(gu,gv)||1,x=field(u*41,v*41,w.x)-.5,y=field(u*37+9,v*43,w.z)-.5;
     const o={id:put(front,u,v,off+lift(0),w.nx,0,w.nz,k),u,v,gu:gu/l,gv:gv/l,x,y};cuts.set(key,o);return o};
   // The broken edge itself: front, middle and back, leaning into the hole, never quite straight.
   const P=new V(),Q=new V(),S=new V(),spot=(o,t)=>{const push=deep*(t===0?0:t===1?.30+.5*o.x:.85+.7*o.y),out=off+(t===0?lift(0):t===1?-deep*(.38+.35*o.y):-deep-.008),u=o.u+o.gu*push,v=o.v+o.gv*push;return [w.x+w.ax*u+w.nx*out,r.y+v,w.z+w.az*u+w.nz*out]};
   const face=(a,b,c,shade)=>{P.set(...a);Q.set(...b).sub(P);S.set(...c).sub(P);if(w.flip)Q.cross(S).negate();else Q.cross(S);if(Q.lengthSq()<1e-12)return;Q.normalize();const i=rim.p.length/3;rim.p.push(...a,...b,...c);for(let t=0;t<3;t++){rim.n.push(Q.x,Q.y,Q.z);rim.c.push(shade,B,g)}tri(rim,i,i+1,i+2)};
   const edge=(p,q)=>{for(let t=0;t<2;t++){const a=spot(p,t),b=spot(q,t),c=spot(q,t+1),d=spot(p,t+1),j=t?.62:1;face(a,c,b,j*(.9+.5*p.x));face(a,d,c,j*(.9+.5*q.y))}};
   const clip=(a,b,c)=>{
     // Corners below zero keep the coat. The cut runs from p to q with the hole on its right.
     const t=[a,b,c],m=t.map(([i,j])=>at(i,j)),keep=m.map(v=>v<=0),n=keep[0]+keep[1]+keep[2];if(!n)return;if(n===3){tri(front,node(...a),node(...b),node(...c));return}
     const o=n===1?keep.indexOf(true):keep.indexOf(false),x=t[o],y=t[(o+1)%3],z=t[(o+2)%3],p=cross(...x,...y),q=cross(...x,...z);
     if(n===1){tri(front,node(...x),p.id,q.id);edge(p,q)}else{const e=node(...y),f=node(...z);tri(front,p.id,e,f);tri(front,p.id,f,q.id);edge(q,p)}
   };
   let hole=0;
   for(let b=0;b<mb;b++)for(let a=0;a<nb;a++){if(!live[a+b*nb])continue;let open=0;
     const whole=new Uint8Array(STEP*STEP),I=a*STEP,J=b*STEP;for(let j=0;j<STEP;j++)for(let i=0;i<STEP;i++)whole[i+j*STEP]=at(I+i,J+j)<=-.055&&at(I+i+1,J+j)<=-.055&&at(I+i+1,J+j+1)<=-.055&&at(I+i,J+j+1)<=-.055?1:0;
     for(let j=0;j<STEP;j++)for(let i=0;i<STEP;i++){if(whole[i+j*STEP]!==1)continue;let c=i+1,d=j+1;while(c<STEP&&whole[c+j*STEP]===1)c++;for(;d<STEP;d++){let ok=true;for(let t=i;t<c&&ok;t++)ok=whole[t+d*STEP]===1;if(!ok)break}for(let q=j;q<d;q++)for(let t=i;t<c;t++)whole[t+q*STEP]=2;flat(u0+(I+i)*du,u0+(I+c)*du,v0+(J+j)*dv,v0+(J+d)*dv)}
     for(let j=b*STEP;j<b*STEP+STEP;j++)for(let i=a*STEP;i<a*STEP+STEP;i++){if(whole[i-I+(j-J)*STEP])continue;const A=at(i,j)>0,C=at(i+1,j)>0,D=at(i+1,j+1)>0,E=at(i,j+1)>0,n=A+C+D+E;open+=n/4;
       if(!n){const p=node(i,j),q=node(i+1,j),x=node(i+1,j+1),y=node(i,j+1);if((i+j)&1){tri(front,p,q,x);tri(front,p,x,y)}else{tri(front,p,q,y);tri(front,q,x,y)}}
       else if(n<4){if((i+j)&1){clip([i,j],[i+1,j],[i+1,j+1]);clip([i,j],[i+1,j+1],[i,j+1])}else{clip([i,j],[i+1,j],[i,j+1]);clip([i+1,j],[i+1,j+1],[i,j+1])}}}
     if(open){hole+=open*du*dv;behind(s,r,w,at,a*STEP,b*STEP,u0,v0,du,dv,N,M,{under,deep,off,share:open/64})}
   }
   // The sides of a cast panel, seen in the joint to the next one.
   if(edges)for(const [n,f] of [[N,(i,e)=>[i,e?M:0]],[M,(j,e)=>[e?N:0,j]]])for(const e of [0,1])for(let t=0;t<n;t+=STEP/2){const a=f(t,e),b=f(t+STEP/2,e);if(at(...a)>0||at(...b)>0)continue;
     const p=(c,o)=>{const u=u0+c[0]*du,v=v0+c[1]*dv;return [w.x+w.ax*u+w.nx*o,r.y+v,w.z+w.az*u+w.nz*o]},A=p(a,off),C=p(b,off),D=p(b,off-.03),E=p(a,off-.03);if((n===N)===!!e){face(A,C,D,.5);face(A,D,E,.5)}else{face(A,D,C,.5);face(A,E,D,.5)}}
   return hole
 }

 // What the hole shows, one block of it at a time.
 const BL=.235,BH=.075;
 function behind(s,r,w,at,I,J,u0,v0,du,dv,N,M,{under,deep,off,share}){
   const a=u0+I*du,b=a+STEP*du,c=v0+J*dv,d=c+STEP*dv,[x,z]=s.at((a+b)/2,.45),y=r.level(x,z);if(y<90&&y-r.y>d)return;
   const near=(u,v)=>at(max(0,min(N,round((u-u0)/du))),max(0,min(M,round((v-v0)/dv))));
   if(under==='brick'){
     for(let q=ceil(c/BH-.5);(q+.5)*BH<d;q++){const v=(q+.5)*BH,shift=(q&1)*.5;for(let t=ceil(a/BL-.5-shift);(t+.5+shift)*BL<b;t++){
       const u=(t+.5+shift)*BL;if(near(u,v)<-.03&&near(u-.09,v)<=0&&near(u+.09,v)<=0)continue;const x=R();if(x<.035)continue;
       const out=off-deep-.030+swing(.007)+(x>.94?.016+.014*R():0),[p,z]=s.at(u,out);COUNT.bricks++;form('brick'+(R()*3|0),(R()<.72?'clay@':'clay2@')+w.side,p,r.y+v,z,s.yaw,1,1,1,{rz:swing(.014)+(R()<.5?PI:0),k:.62+.62*R()*R()+.1*R()})}}
   }else if(under==='bars'){
     const bar=(u,v,l,up,o)=>{const [x,z]=s.at(u,o);COUNT.bars++;form('bar','rust@'+w.side,x,r.y+v,z,s.yaw,.0075,l,.0075,{rz:up?0:PI/2,k:.72})};
     const GU=.19,GV=.24;
     for(let q=ceil(a/GU);q*GU<b;q++){const u=q*GU;let from=-1;for(let j=0;j<=STEP;j++){const on=j<STEP&&(near(u,c+j*dv)>-.015||near(u,c+(j+1)*dv)>-.015);if(on&&from<0)from=j;if(!on&&from>=0){bar(u,c+(from+j)/2*dv,(j-from)*dv+.01,true,off-deep*.66);from=-1}}}
     for(let q=ceil(c/GV);q*GV<d;q++){const v=q*GV;let from=-1;for(let i=0;i<=STEP;i++){const on=i<STEP&&(near(a+i*du,v)>-.015||near(a+(i+1)*du,v)>-.015);if(on&&from<0)from=i;if(!on&&from>=0){bar(a+(from+i)/2*du,v,(i-from)*du+.01,false,off-deep*.66+.014);from=-1}}}
   }
   // It lies where it fell.
   if(y>90)return;const fall=c+r.y-y;if(fall<-.3||fall>4.5)return;
   for(let i=0,n=round(share*(5+5*R()));i<n&&(COUNT.chunks-(COUNT.at||0))<420;i++){const o=.05+.95*R()**2.2,[p,q]=s.at(a+(b-a)*R()+swing(.25),o),h=r.level(p,q);if(h>90||abs(h-y)>.05)continue;const e=.022+.11*R()**3;COUNT.chunks++;form('chunk'+(R()*3|0),under==='brick'&&R()<.35?'clay':'crumb',p,h+e*.16,q,R()*6.28,e*(1+R()),e,e*(.8+.6*R()),{rx:swing(.5),rz:swing(.5),k:.6+.5*R()})}
 }

 // Tiles, one by one. Close to a gap they have come loose.
 function tiles(s,r,w,u0,u1,v0,v1,{id,tile:[tw,th],shift=0,cut,low,k,off=0}){
   const nu=max(1,round((u1-u0)/tw)),nv=max(1,round((v1-v0)/th)),a=(u1-u0)/nu,b=(v1-v0)/nv,e=.0035;
   for(let j=0;j<nv;j++)for(let i=0;i<nu+(shift&&j&1?1:0);i++){
     let u=u0+(i+.5-(j&1?shift:0))*a,wide=a;if(shift&&j&1){if(i===0){u=u0+a*.25;wide=a/2}else if(i===nu){u=u1-a*.25;wide=a/2}}
     const v=v0+(j+.5)*b,x=w.x+w.ax*u,z=w.z+w.az*u,y=r.y+v,m=broad(x,y,z)+crumbs(x,y,z)+low*max(0,1-v/1.5)-cut;if(m>0)continue;
     const loose=max(0,1+m/.05),t=R(),[p,q]=s.at(u,off-.008+swing(.0012)+.004*loose*R());COUNT.tiles++;
     form(t<.02+.3*loose?'tile1':'tile0',id+'@'+w.side,p,y,q,s.yaw+swing(.006+.03*loose),wide-e,b-e,.10,{rx:swing(.007+.03*loose),rz:swing(.003+.05*loose*loose)+(R()<.5?PI:0),k:k*(.86+.2*R())*(t>.985?.7:1)})
   }
 }

 // Covers a stretch of wall. Gives back how far the masonry behind it has to step back, and of what it is.
 function cover(s,r,id,u0,u1,v0,v1,{k=1,g=0,more=0,off=0}={}){
   const c=COAT[id];if(!c)return null;const w=wall(s),cut=cutAt(c.gone+more)+swing(.022);COUNT.at=COUNT.chunks;
   if(c.tile){tiles(s,r,w,u0,u1,v0,v1,{...c,id:'glaze',cut,k,off});return}
   const skin=c.over||id,o={id:skin,deep:c.deep,under:c.under,low:c.low,g};
   if(!c.panel){piece(s,r,w,u0,u1,v0,v1,{...o,cut,k,off});return}
   const nu=max(1,round((u1-u0)/c.panel[0])),nv=max(1,round((v1-v0)/c.panel[1])),a=(u1-u0)/nu,b=(v1-v0)/nv,e=.005;
   for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
     const p=u0+i*a,q=v0+j*b,z=off+swing(.0035),shade=k*(.84+.26*R());piece(s,r,w,p+(i?e:0),p+a-(i<nu-1?e:0),q+(j?e:0),q+b-(j<nv-1?e:0),{...o,cut:cut+swing(.05),k:shade,off:z,edges:true});
     for(const t of [.22,.78])for(const y of [.18,.5,.82]){const u=p+t*a,v=q+y*b,[x,Z]=s.at(u,z+.0006),h=r.y+v;if(broad(x,h,Z)+crumbs(x,h,Z)+c.low*max(0,1-v/1.5)-cut<-.07)form('tie','crumb@'+w.side,x,h,Z,s.yaw,1,1,1,{k:.42})}
   }
 }
 // How far the wall behind a coat steps back, and what it is made of.
 const back=id=>{const c=COAT[id];return !c?[0,id,1]:c.tile?[.007,'crumb',.5]:c.over?[c.deep,id,1]:c.under==='brick'?[c.deep+.034,'crumb',.42]:[c.deep+.004,'crumb',.50]};
 // Everything that was cut becomes one shape for each room and each coat.
 function done(into){
   for(const b of store.values()){if(!b.i.length)continue;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(b.p),3));g.setAttribute('normal',new T.BufferAttribute(new Float32Array(b.n),3));g.setAttribute('color',new T.BufferAttribute(new Float32Array(b.c),3));g.setIndex(new T.BufferAttribute(new Uint32Array(b.i),1));into(b.room,b.id,g)}
   store.clear();return COUNT
 }
 return {cover,back,done,COUNT}
}
