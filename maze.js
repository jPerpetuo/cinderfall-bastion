// Drawn levels: the other modules know this file under the name atlas, and it answers to the
// same names. The yard stays where it always was and waits for the Warden. Around it lie six islands, three
// for one round and three for whoever goes on after it, and nothing but a wound leads from one to the next. An island is a handful of rooms from
// suites.js, turned, mirrored and hung on each other door to door, each as high or as deep as the passage
// that leads there. No two floors lie above each other, so one height for every tile is still enough.
// One tile is one metre. World x runs from -128 to 128 and z from -256 to 256.
import {SUITES,THEMES,FREE,STORE,QUARTERS,HALL,NEST,CISTERN,MESS} from 'suites';
const W=256,H=512,UP=2.1,WALL=99,STEP=.43,YARD=0;
export {W,H,UP,WALL,STEP,YARD,STORE,QUARTERS,HALL,NEST,CISTERN,MESS};
export const rng=s=>()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0,((s^s>>>14)>>>0)/4294967296));
const {abs,min,max,floor,hypot,sin,cos,atan2,round,sign,PI}=Math,at=(x,z)=>x+W*z;
export const cell=(x,z)=>at(max(0,min(W-1,floor(x+W/2))),max(0,min(H-1,floor(z+H/2))));
export const wx=i=>i%W-W/2+.5;
export const wz=i=>(i/W|0)-H/2+.5;
// Whose ground it is. A passage changes hands in its middle, and a wall belongs to the room before it.
const owner=new Uint8Array(W*H);
export const roomAt=(x,z)=>owner[cell(x,z)];
// The number behind the # in the address, or a new one every time the game is opened.
export const SEED=()=>{const n=globalThis.location&&/^#(\d+)$/.exec(location.hash);return n?+n[1]:1+Math.random()*9999|0};
// The sky hangs over the yard alone, and the islands begin well behind its walls.
export const TALL=20;
export const SPAN=[33,37];
export const outward=(x,z)=>abs(z)>37.5?max(90,abs(x)):abs(x);
// Reflections change hands in the middle of a passage.
let halls=[];
export const seam=(x,z)=>{let best=99;for(const d of halls)if(x>d.x0-1&&x<d.x1+1&&z>d.z0-1&&z<d.z1+1)best=min(best,abs(d.across?x-d.x:z-d.z));return best};
// Nothing in here was ever widened, so nothing has to move.
const slide=()=>[0,0],shift=slide,inside=()=>undefined,indoors=()=>false;
export {slide,shift,inside,indoors};
export const drawn=(k,plan)=>plan.rooms.get(k);
export const drawnSolids=(k,plan)=>plan.solids.filter(s=>s.k===k);

// ---- One room, turned ------------------------------------------------------------------------------------
const SIDES=[[1,0],[0,1],[-1,0],[0,-1]],WAY={E:[1,0],S:[0,1],W:[-1,0],N:[0,-1]},DOOR=5,HIGH=3.8,RISE=.4;
function pose(S,q,mirror){
 const turn=(x,z)=>{if(mirror)x=-x;for(let i=0;i<q;i++)[x,z]=[-z,x];return [x+0,z+0]},rect=(a,b,c,d)=>{const [p,r]=turn(a,c),[s,t]=turn(b,d);return {x0:min(p,s),x1:max(p,s),z0:min(r,t),z1:max(r,t)}},odd=q&1;
 const p={S,q,mirror,hx:odd?S.hz:S.hx,hz:odd?S.hx:S.hz,bulk:(S.bulk||[]).map(a=>rect(...a)),decks:(S.decks||[]).map(([a,b,c,d,y])=>({...rect(a,b,c,d),y})),water:(S.water||[]).map(([a,b,c,d,y])=>({...rect(a,b,c,d),y}))};
 p.ramps=(S.ramps||[]).map(([a,b,c,d,to,y0,y1])=>{const r=rect(a,b,c,d),[dx,dz]=turn(...WAY[to]),across=!!dx,up=dx+dz>0;return {...r,across,from:across?(up?r.x0:r.x1):up?r.z0:r.z1,to:across?(up?r.x1:r.x0):up?r.z1:r.z0,y0,y1}});
 p.things=S.things.map(([type,x,z,w,d,top])=>{const [a,b]=turn(x,z);return {type,x:a,z:b,w:odd?d:w,d:odd?w:d,top,y:0}});
 p.lamps=S.lamps.map(([x,z,...o])=>[...turn(x,z),...o]);
 p.level=(x,z)=>{if(p.bulk.some(b=>x>b.x0&&x<b.x1&&z>b.z0&&z<b.z1))return WALL;let y=0;for(const d of p.decks)if(x>d.x0&&x<d.x1&&z>d.z0&&z<d.z1)y=max(y,d.y);for(const r of p.ramps)if(x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1)y=max(y,r.y0+(r.y1-r.y0)*max(0,min(1,((r.across?x:z)-r.from)/(r.to-r.from))));return y};
 for(const t of p.things)t.y=p.level(t.x,t.z);
 return p
}
// The place nearest to the middle that no masonry fills.
function middle(p){for(let r=0;r<20;r++)for(let i=0;i<8;i++){const x=r*sin(i*PI/4),z=r*cos(i*PI/4);if([-1.5,0,1.5].every(a=>[-1.5,0,1.5].every(b=>p.level(x+a,z+b)!==WALL)))return [x,z]}return [0,0]}
// The tiles of one room a large creature can stand on, cut into parts that hang together. One part is right.
// What nobody fixed to the floor does not count: it gives way.
export function parts(S){
 const p=pose(S,0,false),w=2*p.hx,d=2*p.hz,h=(i,j)=>i<0||j<0||i>=w||j>=d?WALL:p.level(i-p.hx+.5,j-p.hz+.5),fixed=p.things.filter(t=>!FREE.has(t.type)),full=(i,j)=>fixed.some(t=>i+1>t.x-t.w+p.hx+.12&&i<t.x+t.w+p.hx-.12&&j+1>t.z-t.d+p.hz+.12&&j<t.z+t.d+p.hz-.12);
 const top=(i,j)=>{for(const t of fixed)if(i+1>t.x-t.w+p.hx+.12&&i<t.x+t.w+p.hx-.12&&j+1>t.z-t.d+p.hz+.12&&j<t.z+t.d+p.hz-.12)return t.y+t.top;return h(i,j)},open=new Uint8Array(w*d),part=new Int8Array(w*d);let n=0;
 for(let j=0;j<d;j++)for(let i=0;i<w;i++){const y=h(i,j);let ok=y!==WALL&&!full(i,j);for(let b=-1;b<2&&ok;b++)for(let a=-1;a<2;a++){if(top(i+a,j+b)>y+STEP*1.5)ok=false}open[i+w*j]=ok?1:0}
 const size=[];for(let s=0;s<w*d;s++){if(!open[s]||part[s])continue;part[s]=++n;const q=[s];for(const c of q){const i=c%w,j=c/w|0;for(const [a,b] of SIDES){const x=i+a,z=j+b;if(x<0||z<0||x>=w||z>=d)continue;const o=x+w*z;if(open[o]&&!part[o]&&abs(h(i,j)-h(x,z))<=STEP){part[o]=n;q.push(o)}}}size.push(q.length)}
 return {w,d,part,size,gaps:gaps(p).map(g=>({...g,part:(([dx,dz])=>{const c=dx?[dx*(p.hx-1.5),g.c]:[g.c,dz*(p.hz-1.5)];return part[floor(c[0]+p.hx)+w*floor(c[1]+p.hz)]})(SIDES[g.s])})),ends:gaps(p,7,6,2,4.4).length,h}
}
// Every stretch of wall with level, empty floor in front: the side, the middle of it along the wall, its height.
function gaps(p,wide=DOOR,deep=4,edge=1,tall=HIGH){
 const out=[];
 SIDES.forEach(([dx,dz],s)=>{
   const half=dx?p.hz:p.hx,far=dx?p.hx:p.hz,spot=(u,v)=>dx?[dx*(far-v),u]:[u,dz*(far-v)];
   for(let c=-half+edge+wide/2;c<=half-edge-wide/2+.01;c++){
     const y=p.level(...spot(c,.5));let ok=y+tall<=p.S.head-.25;
     for(let v=.5;v<deep&&ok;v++)for(let u=-wide/2+.5;u<wide/2&&ok;u++)ok=abs(p.level(...spot(c+u,v))-y)<.01;
     if(!ok)continue;
     const [a,b]=spot(c-wide/2,0),[e,f]=spot(c+wide/2,deep),x0=min(a,e),x1=max(a,e),z0=min(b,f),z1=max(b,f);
     if(!p.things.some(t=>t.x+t.w>x0&&t.x-t.w<x1&&t.z+t.d>z0&&t.z-t.d<z1))out.push({s,c,y})
   }
 });
 return out
}

// How much floor of a room a large creature can use. A tight one never follows another, every island has one of
// the six wide ones somewhere, and the heart hangs where there is space to fight for it.
const TIGHT=480,VAST=780,HEART=450,sizes=new Map(),room_=S=>{if(!sizes.has(S)){const p=parts(S);sizes.set(S,{free:max(...p.size),ends:p.ends})}return sizes.get(S)};
export const tight=S=>room_(S).free<TIGHT;
export const vast=S=>room_(S).free>=VAST;
export const worthy=S=>room_(S).free>=HEART&&room_(S).ends>0;

// ---- One island ------------------------------------------------------------------------------------------
// How the ground goes on behind each door. A stage has a temper: down and down again, up, or both in turn.
const TEMPERS={fall:[-4,-2.4,-4,0,-2.4,2.4],climb:[2.4,4,0,2.4,4,-2.4],wave:[-4,2.4,-2.4,4,-4,2.4],pit:[-4,-4,0,4,2.4,-2.4]};
const cross=(a,b,m)=>a.x1+m>b.x0&&a.x0-m<b.x1&&a.z1+m>b.z0&&a.z0-m<b.z1;
const place=(p,x,z,y)=>Object.assign(p,{x,z,y,x0:x-p.hx,x1:x+p.hx,z0:z-p.hz,z1:z+p.hz});
function grow(R,{wide,deep},count,temper,taken){
 const pick=a=>a[R()*a.length|0],rooms=[],halls=[],steps=TEMPERS[temper],fits=list=>{let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const o of list){x0=min(x0,o.x0);x1=max(x1,o.x1);z0=min(z0,o.z0);z1=max(z1,o.z1)}return x1-x0<=wide&&z1-z0<=deep};
 const grand=1+(R()*(count-1)|0),choose=last=>{
   const i=rooms.length,list=SUITES.filter(S=>!taken.has(S.id)&&!rooms.some(r=>r.S===S)&&(!last||S.k!==last.S.k&&!(tight(S)&&tight(last.S)))&&rooms.filter(r=>r.S.k===S.k).length<2&&(i<count-1||worthy(S))&&vast(S)===(i===grand));
   return pick(list)
 };
 // The passage between two walls that face each other. `a` and `b` are rooms in their places.
 const hall=(a,b,ga,gb)=>{
   const [dx,dz]=SIDES[ga.s],la=a.y+ga.y,lb=b.y+gb.y,c=(dx?a.z:a.x)+ga.c,p=dx?a.x+dx*a.hx:a.z+dz*a.hz,q=dx?b.x-dx*b.hx:b.z-dz*b.hz,lo=min(p,q),hi=max(p,q);
   return {a,b,ga,gb,across:!!dx,x0:dx?lo:c-DOOR/2,x1:dx?hi:c+DOOR/2,z0:dx?c-DOOR/2:lo,z1:dx?c+DOOR/2:hi,la,lb}
 };
 const clear=(o,skip=[])=>!rooms.some(r=>!skip.includes(r)&&cross(r,o,2))&&!halls.some(h=>cross(h,o,2));
 const head=choose();if(!head)return null;rooms.push(place(pose(head,R()*4|0,R()<.5),0,0,0));
 for(let i=1;i<count;i++){
   const last=rooms[i-1],came=halls[i-2]?.gb,exits=gaps(last).filter(g=>!came||g.s!==came.s);let found=false;
   for(let n=0;n<70&&!found&&exits.length;n++){
     // Where a room has two heights, one leaves it on the other one more often than not.
     let ga=pick(exits);if(came)for(let j=0;j<2&&abs(ga.y-came.y)<.5;j++)ga=pick(exits);
     const S=choose(last);if(!S)return null;
     const b=pose(S,R()*4|0,R()<.5),gb=pick(gaps(b).filter(g=>g.s===(ga.s+2)%4)||[]);if(!gb)continue;
     const want=n<45?steps[(i-1)%steps.length]:pick([0,-2.4,2.4]),long=want?round(abs(want)/RISE)+2:3+(R()*4|0),[dx,dz]=SIDES[ga.s];
     place(b,dx?last.x+dx*(last.hx+long+b.hx):last.x+ga.c-gb.c,dx?last.z+ga.c-gb.c:last.z+dz*(last.hz+long+b.hz),last.y+ga.y+want-gb.y);
     const h=hall(last,b,ga,gb);if(!clear(b)||!clear(h,[last,b])||!fits([...rooms,b]))continue;
     rooms.push(b);halls.push(h);found=true
   }
   if(!found)return null
 }
 // A second way round, wherever two rooms further apart happen to face each other. It never brings the heart
 // next door to where one arrives.
 let loops=0;const far=more=>{const d=rooms.map((_,i)=>i?99:0);for(let n=0;n<count;n++)for(const {a,b} of [...halls,more]){const i=rooms.indexOf(a),j=rooms.indexOf(b);d[i]=min(d[i],d[j]+1);d[j]=min(d[j],d[i]+1)}return d[count-1]>=(count>4?3:2)};
 for(let i=0;i<count&&loops<2;i++)for(let j=i+2;j<count&&loops<2;j++){
   const a=rooms[i],b=rooms[j],list=[];if(tight(a.S)&&tight(b.S)||!far({a,b}))continue;
   for(const ga of gaps(a))for(const gb of gaps(b)){
     if(gb.s!==(ga.s+2)%4)continue;const [dx,dz]=SIDES[ga.s];if(abs((dx?a.z:a.x)+ga.c-(dx?b.z:b.x)-gb.c)>.01)continue;
     const long=dx?(b.x-dx*b.hx-a.x-dx*a.hx)*dx:(b.z-dz*b.hz-a.z-dz*a.hz)*dz,rise=abs(a.y+ga.y-b.y-gb.y);if(long<3||long>24||rise>RISE*(long-2))continue;
     if(halls.some(h=>[[h.a,h.ga],[h.b,h.gb]].some(([r,g])=>r===a&&g.s===ga.s&&abs(g.c-ga.c)<DOOR+1.5||r===b&&g.s===gb.s&&abs(g.c-gb.c)<DOOR+1.5)))continue;
     const h=hall(a,b,ga,gb);if(clear(h,[a,b]))list.push(h)
   }
   if(list.length){halls.push(pick(list));loops++}
 }
 const low=min(...rooms.map(r=>r.y));for(const r of rooms)r.y=+(r.y-low).toFixed(2);for(const h of halls){h.la=+(h.la-low).toFixed(2);h.lb=+(h.lb-low).toFixed(2)}
 if(max(...rooms.map(r=>r.y+r.S.head))>TALL*1.05-.9)return null;
 // Where one steps in, and where the heart hangs: a bare wall, as far from the door as the room allows.
 const ends=(p,wide_,deep_,edge)=>{
   const doors=halls.flatMap(h=>h.a===p?[h.ga]:h.b===p?[h.gb]:[]),spot=g=>{const [dx,dz]=SIDES[g.s];return dx?[dx*p.hx,g.c]:[g.c,dz*p.hz]};
   return gaps(p,wide_,deep_,edge,4.4).filter(g=>!doors.some(d=>d.s===g.s&&abs(d.c-g.c)<(DOOR+wide_)/2+1)).map(g=>{const [x,z]=spot(g);return {...g,x,z,far:min(...doors.map(d=>{const [a,b]=spot(d);return hypot(x-a,z-b)}))+R()*3}}).sort((a,b)=>b.far-a.far)[0]
 };
 const start=ends(rooms[0],5,5,1),heart=ends(rooms[count-1],7,6,2);if(!start||!heart)return null;
 return {rooms,halls,start,heart,loops,temper}
}

// ---- The yard --------------------------------------------------------------------------------------------
// Nothing leads out of it any more. Its doorways are still there, and every one of them is shut.
const SEALS=[[-1,-3.1,3.1,0,6.5],[1,-3.1,3.1,0,6.5],[-1,-19,-13,2*UP,7.7],[1,14.2,19,2*UP,7.9],[-1,14.2,19,2*UP,7.9]].map(([s,z0,z1,y,top])=>({a:YARD,b:-1,x0:min(s*30,s*36),x1:max(s*30,s*36),z0,z1,x:s*33,z:(z0+z1)/2,la:y,lb:y,top,across:true,shut:true}));
// The largest of them, in the west wall, lifts once the last of its guards is dead. Whoever walks out there has
// finished the run. A step behind the shutter the world ends.
const LEAVE={...SEALS[0],x0:-33.6,x1:-30.1,shut:true};
const GROUND=[
 ...[-1,1].flatMap(s=>[-1,1].flatMap(t=>[[s*10,t*10,2.15,1.77,2.45,'gear'],[s*18,t*22,1.78,2.29,3.35,'gear']])),
 [-3.8,13.4,1.6,.34,.86,'barrier'],[4.2,-13.2,1.6,.34,.86,'barrier'],[-13.6,18.4,.34,1.6,.86,'barrier'],[13.8,-18.0,.34,1.6,.86,'barrier'],
 [7.45,11.2,.32,.32,.9,'fire'],[-7.45,-11.2,.32,.32,.9,'fire'],[-15.8,24.0,.32,.32,.9,'fire'],[-5.5,19.5,.32,.32,.9,'fire'],[7.5,22.5,.32,.32,.9,'fire']
];
export const HUMS=GROUND.filter(a=>a[5]==='fire').map(([x,z])=>['fire',x,1,z,.3,.9+.013*(abs(x*z)%17)]);
// Two long strips beside the yard and one behind it. The second round lies further out, at both ends.
const ROUND=3,SLOTS=[{x:83,z:-42,wide:82,deep:166},{x:-83,z:-42,wide:82,deep:166},{x:0,z:84,wide:246,deep:80},
 {x:62,z:-190,wide:120,deep:124},{x:-62,z:-190,wide:120,deep:124},{x:0,z:190,wide:246,deep:124}];

export function draw(seed){
 const R=rng(seed*7919+13);for(let i=0;i<8;i++)R();
 const h=new Float32Array(W*H).fill(WALL),rooms=new Map(),doors=[],solids=[],boxes=[],islands=[];owner.fill(0);
 // What was drawn already, and what of it this round has used. No room comes twice while there are others.
 const taken=new Set();let round_=new Set();
 const each=(x0,x1,z0,z1,fn)=>{for(let z=round(z0+H/2);z<round(z1+H/2);z++)for(let x=round(x0+W/2);x<round(x1+W/2);x++)if(x>=0&&z>=0&&x<W&&z<H)fn(at(x,z),x-W/2+.5,z-H/2+.5)};
 const paint=(x0,x1,z0,z1,y)=>each(x0,x1,z0,z1,(i,x,z)=>{h[i]=typeof y==='function'?y(x,z):y}),own=(x0,x1,z0,z1,k)=>each(x0,x1,z0,z1,i=>{owner[i]=k});
 const box=(x0,x1,z0,z1,lo,hi,type,ramp=null)=>boxes.push([x0,x1,z0,z1,lo,hi,type,ramp]);
 const stand=(k,t,y,head)=>{const top=t.top===99?head-.02:t.top;solids.push({k,x0:t.x-t.w,x1:t.x+t.w,z0:t.z-t.d,z1:t.z+t.d,lo:y-1,hi:y+top,base:y,type:t.type,x:t.x,z:t.z,w:t.w,d:t.d,top})};
 rooms.set(YARD,{k:YARD,theme:'yard',x:0,z:0,hx:30,hz:32.4,y:0,head:0,face:0,doors:SEALS});
 paint(-28,28,-31,32,0);
 for(const s of [-1,1]){
   const strip=(z0,z1,y)=>paint(min(s*21,s*30),max(s*21,s*30),z0,z1,y),edge=(z0,z1)=>paint(min(s*28,s*30),max(s*28,s*30),z0,z1,WALL);
   strip(-3,3,0);
   for(const t of [-1,1]){strip(min(t*4,t*20),max(t*4,t*20),2*UP);strip(min(t*20,t*30),max(t*20,t*30),(x,z)=>(30-abs(z))*.42);
     edge(min(t*4,t*12.6),max(t*4,t*12.6));edge(min(t*19.4,t*33),max(t*19.4,t*33));paint(min(s*21,s*30),max(s*21,s*30),min(t*3,t*4),max(t*3,t*4),WALL)}
 }
 for(const d of SEALS){box(d===SEALS[0]?-33.6:sign(d.x)*30.1,sign(d.x)*36,d.z0-.2,d.z1+.2,-4,40,'wall')}
 for(const [x,z,w,d,top,type] of GROUND)stand(YARD,{x,z,w,d,top,type},0,0);

 // ---- The islands -----------------------------------------------------------------------------------------
 const tempers=Object.keys(TEMPERS);for(let i=tempers.length-1;i>0;i--){const j=R()*(i+1)|0;[tempers[i],tempers[j]]=[tempers[j],tempers[i]]}
 SLOTS.forEach((slot,n)=>{
   if(n%ROUND===0)round_=new Set();
   let o=null;for(let i=0;i<1500&&!o;i++)o=grow(R,slot,i<600?4+(R()*3|0):4,tempers[i%90<60?n%4:(n+i)%4],i<900?taken:round_);
   if(!o)throw Error('No island for seed '+seed);
   const x0=min(...o.rooms.map(r=>r.x0)),x1=max(...o.rooms.map(r=>r.x1)),z0=min(...o.rooms.map(r=>r.z0)),z1=max(...o.rooms.map(r=>r.z1)),u=round(slot.x-(x0+x1)/2),v=round(slot.z-(z0+z1)/2),ids=[];
   for(const p of o.rooms){
     p.x+=u;p.z+=v;p.x0+=u;p.x1+=u;p.z0+=v;p.z1+=v;const k=p.k_=rooms.size,{x,z,hx,hz,y}=p,{head}=p.S,c=middle(p);ids.push(k);taken.add(p.S.id);round_.add(p.S.id);
     const move=o=>({...o,x0:o.x0+x,x1:o.x1+x,z0:o.z0+z,z1:o.z1+z,y:y+(o.y||0)}),r={k,level:(a,b)=>{const v=p.level(a-x,b-z);return v===WALL?WALL:y+v},eye:[x+c[0],y+p.level(...c)+min(3.4,head-p.level(...c)-.7),z+c[1]],bulk:p.bulk.map(b=>({x0:b.x0+x,x1:b.x1+x,z0:b.z0+z,z1:b.z1+z})),kind:p.S.k,theme:THEMES[p.S.k],id:p.S.id,skin:p.S.skin,x,z,hx,hz,y,head,doors:[],decks:p.decks.map(move),water:p.water.map(move),lamps:p.lamps.map(([a,b,...q])=>[a+x,b+z,p.level(a,b)+y,...q])};
     r.ramps=p.ramps.map(o=>({...move(o),from:o.from+(o.across?x:z),to:o.to+(o.across?x:z),base:y+o.y0,lo:y+o.y0,hi:y+o.y1,slope:(o.y1-o.y0)/(o.to-o.from)}));rooms.set(k,r);
     own(x-hx-2,x+hx+2,z-hz-2,z+hz+2,k);paint(x-hx,x+hx,z-hz,z+hz,r.level);
     box(x-hx,x+hx,z-hz,z+hz,-4,y,'deck');box(x-hx-1,x+hx+1,z-hz-1,z+hz+1,y+head,y+head+3,'roof');
     for(const d of r.decks)box(d.x0,d.x1,d.z0,d.z1,-4,d.y,'deck');for(const b of r.bulk)box(b.x0,b.x1,b.z0,b.z1,-4,y+head+1,'wall');
     // The ramp runs on level for a step past its top, so nothing wide catches where two bodies meet.
     for(const q of r.ramps){const s=sign(q.to-q.from);if(q.across)box(s>0?q.x0:q.x0-1,s>0?q.x1+1:q.x1,q.z0,q.z1,-4,q.hi,'ramp',q);else box(q.x0,q.x1,s>0?q.z0:q.z0-1,s>0?q.z1+1:q.z1,-4,q.hi,'ramp',q)}
     r.free=[];for(const t of p.things)if(FREE.has(t.type))r.free.push({k,type:t.type,x:t.x+x,z:t.z+z,w:t.w,d:t.d,base:y+t.y,hi:y+t.y+t.top,top:t.top});else stand(k,{...t,x:t.x+x,z:t.z+z},y+t.y,head-t.y)
   }
   for(const q of o.halls){
     const a=rooms.get(q.a.k_),b=rooms.get(q.b.k_),x0=q.x0+u,x1=q.x1+u,z0=q.z0+v,z1=q.z1+v,{la,lb,across}=q,lo=min(la,lb),hi=max(la,lb),roof=hi+HIGH;
     const d={a:a.k,b:b.k,x0,x1,z0,z1,x:(x0+x1)/2,z:(z0+z1)/2,la,lb,lo,y:lb,mid:(la+lb)/2,across,w:DOOR/2,top:roof,tops:[la+HIGH,lb+HIGH],ramp:null,shut:false};
     if(hi-lo>.01){const first=across?q.a.x<q.b.x:q.a.z<q.b.z,p=across?x0:z0,s=across?x1:z1,up=first===lb>la,from=up?p+1:s-1,to=up?s-1:p+1;d.ramp={across,from,to,base:lo,slope:(hi-lo)/(to-from),lo,hi}}
     doors.push(d);a.doors.push(d);b.doors.push(d);
     const floorAt=(x,z)=>d.ramp?max(lo,min(hi,lo+((across?x:z)-d.ramp.from)*d.ramp.slope)):lo;paint(x0,x1,z0,z1,floorAt);
     // Both halves change hands in the middle.
     const near=across?q.a.x<q.b.x:q.a.z<q.b.z,mx=(x0+x1)/2,mz=(z0+z1)/2;
     if(across){own(x0,mx,z0-2,z1+2,near?a.k:b.k);own(mx,x1,z0-2,z1+2,near?b.k:a.k)}else{own(x0-2,x1+2,z0,mz,near?a.k:b.k);own(x0-2,x1+2,mz,z1,near?b.k:a.k)}
     box(x0,x1,z0,z1,-4,hi,d.ramp?'ramp':'deck',d.ramp);box(across?x0:x0-1,across?x1:x1+1,across?z0-1:z0,across?z1+1:z1,roof,roof+2,'roof');
     if(across){box(x0,x1,z0-1,z0,-4,roof+1,'wall');box(x0,x1,z1,z1+1,-4,roof+1,'wall')}else{box(x0-1,x0,z0,z1,-4,roof+1,'wall');box(x1,x1+1,z0,z1,-4,roof+1,'wall')}
   }
   // Four walls with the doorways left out, and the lintel over each.
   for(const p of o.rooms){
     const r=rooms.get(p.k_),{x,z,hx,hz,y,head}=r,roof=y+head+1;
     for(const [dx,dz] of SIDES){
       const e=dx?x+dx*hx:z+dz*hz,f=e+dx+dz,half=(dx?hz:hx)+1,mid=dx?z:x,wall=(a,b,lo=-4,hi=roof)=>{if(b-a>.02){if(dx)box(min(e,f),max(e,f),a,b,lo,hi,'wall');else box(a,b,min(e,f),max(e,f),lo,hi,'wall')}};let from=mid-half;
       for(const d of r.doors.filter(d=>d.across===!!dx&&(dx?d.x-x:d.z-z)*(dx+dz)>0).sort((a,b)=>dx?a.z-b.z:a.x-b.x)){const [a,b]=dx?[d.z0,d.z1]:[d.x0,d.x1];wall(from,a);wall(a,b,d.tops[d.a===r.k?0:1],max(roof,d.top+1));from=b}
       wall(from,mid+half)
     }
   }
   const first=o.rooms[0],end=o.rooms[o.rooms.length-1],spot=(p,g,off)=>{const [dx,dz]=SIDES[g.s];return {k:p.k_,x:p.x+(dx?dx*(p.hx-off):g.c),z:p.z+(dz?dz*(p.hz-off):g.c),y:p.y+g.y,n:[-dx,-dz]}};
   const s=spot(first,o.start,2.6),w=spot(end,o.heart,1);
   islands.push({ids,temper:o.temper,loops:o.loops,start:{k:s.k,x:s.x,z:s.z,y:s.y,yaw:atan2(-s.n[0],-s.n[1])},heart:{k:w.k,x:w.x,z:w.z,y:w.y,yaw:atan2(w.n[0],w.n[1])}})
 });
 const under=(s,fn)=>each(floor(s.x0+.12),floor(s.x1-.12)+1,floor(s.z0+.12),floor(s.z1-.12)+1,fn);for(const s of solids)under(s,i=>{h[i]=s.hi});

 // ---- The plan --------------------------------------------------------------------------------------------
 const ENDS=new Map([[YARD,{start:{k:YARD,x:0,z:21.5,y:0,yaw:0},heart:{k:YARD,x:0,z:-29.6,y:0,yaw:0}}]]);for(const o of islands){ENDS.set(o.ids[0],o);ENDS.set(o.ids[o.ids.length-1],{...o,start:ENDS.get(o.ids[o.ids.length-1])?.start})}
 halls=doors;
 const plan={made:true,seed,rooms,doors,seals:SEALS,way:LEAVE,boxes,islands,links:[],h,solids,home:islands[0].ids[0],lair:YARD,order:[],face:0,live:new Set(),open:null,stages:[],stage:0,lumps:[],relief:[],lamps:[],R};
 function walkable(from){
   const o=new Uint8Array(W*H);let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const k of plan.live){const r=rooms.get(k);x0=min(x0,r.x-r.hx);x1=max(x1,r.x+r.hx);z0=min(z0,r.z-r.hz);z1=max(z1,r.z+r.hz)}
   for(let z=max(1,floor(z0+H/2));z<min(H-1,z1+H/2);z++)for(let x=max(1,floor(x0+W/2));x<min(W-1,x1+W/2);x++){const y=h[at(x,z)];if(y===WALL)continue;let ok=1;for(let j=-1;j<2&&ok;j++)for(let i=-1;i<2;i++)if(h[at(x+i,z+j)]>y+STEP*1.5){ok=0;break}o[at(x,z)]=ok}
   for(const s of solids)if(!s.gone)under(s,i=>{o[i]=0});
   const seen=new Int32Array(W*H).fill(-1),q=[cell(from.x,from.z)];if(!o[q[0]])return seen;seen[q[0]]=0;
   for(let n=0;n<q.length;n++){const i=q[n];for(const s of [1,-1,W,-W]){const j=i+s;if(o[j]&&seen[j]<0&&abs(h[i]-h[j])<=STEP){seen[j]=seen[i]+1;q.push(j)}}}
   return seen
 }
 // Only the yard lies under the open sky.
 plan.sky=new Int16Array(W*H).fill(60);each(-36,36,-38,38,i=>{plan.sky[i]=0});
 // Three islands make a round. The next round takes the other three. Once all six have been seen, every round
 // is a mixture that did not exist before: two of the older ones with one of the last, then the rest.
 const mix=(list,R)=>{for(let i=list.length-1;i>0;i--){const j=R()*(i+1)|0;[list[i],list[j]]=[list[j],list[i]]}return list};let bag=[...islands],last=[];
 const lay=set=>{last=set;plan.stages=[...set.map(o=>[...o.ids]),[YARD]];plan.tanks=[...yardTanks,...[0,1,2,3,4,5,6,7].map(n=>set[n%ROUND].tanks[n/ROUND|0])];return plan};
 plan.deal=(R=Math.random)=>{
   if(bag.length<ROUND){const old=mix(islands.filter(o=>!last.includes(o)),R),late=mix([...last],R);bag=[old[0],old[1],late[0],old[2],late[1],late[2]]}
   return lay(mix(bag.splice(0,ROUND),R))
 };
 // Every door of an island stands open. What lies on another one is out of reach anyway.
 plan.closed=(d,n)=>!plan.stages[n].includes(d.a);
 plan.arrive=k=>ENDS.get(k).start;plan.alcove=k=>ENDS.get(k).heart;
 plan.turn=n=>{
   for(const s of solids)if(s.gone){s.gone=false;under(s,i=>{h[i]=s.hi})}
   const set=plan.stages[n];plan.live=new Set(set);plan.stage=n;for(const d of doors)d.shut=plan.closed(d,n);LEAVE.shut=true;
   plan.links=doors.filter(d=>!d.shut).map(d=>[d.a,d.b]);plan.home=set[0];plan.order=[set[set.length-1]];
   const s=plan.arrive(plan.home),e=plan.alcove(plan.order[0]);plan.start={x:s.x,z:s.z,y:s.y};plan.face=s.yaw;
   plan.reach=walkable(plan.start);plan.open=Uint8Array.from(plan.reach,v=>v>=0?1:0);
   plan.far=plan.reach[cell(e.x+3.2*sin(e.yaw),e.z+3.2*cos(e.yaw))];plan.ok=plan.far>=0&&set.every(k=>{const r=rooms.get(k);let n=0;each(r.x-r.hx,r.x+r.hx,r.z-r.hz,r.z+r.hz,i=>{n+=plan.open[i]});return n>90});return plan
 };
 // Something broke: the floor under it is free again, and so is the way across.
 plan.fell=s=>{
   const r=rooms.get(s.k);s.gone=true;under(s,(i,x,z)=>{h[i]=r.level(x,z)});for(const o of solids)if(o.k===s.k&&!o.gone)under(o,i=>{h[i]=o.hi});
   plan.reach=walkable(plan.start);plan.open=Uint8Array.from(plan.reach,v=>v>=0?1:0)
 };
 // A barrel stands where a body could, out of the way of doors and of whoever arrives.
 const yardTanks=[[-5.58,5.85],[5.59,-6],[-12.64,-12.31],[12.8,11.15]].map(([x,z])=>({k:YARD,x,z,y:0}));
 for(const o of islands)o.tanks=[0,1,2].map(n=>{
   const k=o.ids[1+n%(o.ids.length-1)],r=rooms.get(k);let best=null;
   for(let i=0;i<400&&!best;i++){
     const x=round(r.x+(R()-.5)*(2*r.hx-4)),z=round(r.z+(R()-.5)*(2*r.hz-4)),y=h[cell(x+.5,z+.5)];if(y===WALL)continue;let ok=!r.doors.some(d=>hypot(d.x-x,d.z-z)<(d.across?d.x1-d.x0:d.z1-d.z0)/2+6)&&hypot(o.heart.x-x,o.heart.z-z)>7;
     for(let a=-2;a<2&&ok;a++)for(let b=-2;b<2;b++)if(abs(h[cell(x+a+.5,z+b+.5)]-y)>.01||abs(y-r.level(x+a+.5,z+b+.5))>.01){ok=false;break}if(ok)best={k,x,z,y}
   }
   return best||{k,x:r.eye[0],z:r.eye[2],y:r.level(r.eye[0],r.eye[2])}
 });
 return lay(islands.slice(0,ROUND)).turn(0)
}
export function walkRooms(plan,from){
 const d=new Map([[from,0]]),back=new Map(),q=[from];
 for(const a of q)for(const l of plan.links)if(l.includes(a)){const b=l[0]===a?l[1]:l[0];if(!d.has(b)){d.set(b,d.get(a)+1);back.set(b,a);q.push(b)}}
 return {d,path(to){const p=[to];while(back.has(p[0]))p.unshift(back.get(p[0]));return p}}
}
export const doorOf=(plan,a,b)=>plan.doors.find(d=>d.a===a&&d.b===b||d.a===b&&d.b===a);
