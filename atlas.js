// Sample level. One open yard, taken from the first fixed map, with closed rooms on both sides: store,
// quarters and cistern to the west, machine hall, nest and mess to the east. A run is cut into stages.
// Each stage is three of these rooms in a line with every other door shut, and a rift leads to the next.
// One tile is one metre. World x runs from -80 to 80 and z from -48 to 48.
const W=160,H=96,UP=2.1,WALL=99,STEP=.43;
export {W,H,UP,WALL,STEP};
export const rng=s=>()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0,((s^s>>>14)>>>0)/4294967296));
const {abs,min,max,floor,hypot,sin,cos,PI}=Math,at=(x,z)=>x+W*z;
export const cell=(x,z)=>at(max(0,min(W-1,floor(x+W/2))),max(0,min(H-1,floor(z+H/2))));
export const wx=i=>i%W-W/2+.5;
export const wz=i=>(i/W|0)-H/2+.5;
const YARD=0,STORE=1,QUARTERS=2,HALL=3,NEST=4,CISTERN=5,MESS=6;
export {YARD,STORE,QUARTERS,HALL,NEST,CISTERN,MESS};
// Inside a wall this gives the room on the nearer side, so a doorway changes hands in its middle.
// Which level is drawn. There is only one of these.
export const SEED=()=>1;
// How high the light grid of the rooms reaches, and where the yard ends along x and z.
export const TALL=12;
export const SPAN=[33,1e3];
// How far outside the yard a place lies, as the sky and the rain see it, and how far the nearest doorway is,
// where the reflections of one room give way to the next.
export const outward=x=>Math.abs(x);
export const seam=(x,z)=>Math.min(Math.abs(Math.abs(x)-33),x<-33?Math.min(Math.abs(z+12),Math.abs(z-12.5)):x>33?Math.min(Math.abs(z-13),Math.abs(z+15)):99);
export const roomAt=(x,z)=>abs(x)<33?YARD:x<0?(z<-12?QUARTERS:z>12.5?CISTERN:STORE):z>13?NEST:z<-15?MESS:HALL;

// The rooms were drawn small and then opened. Everything below is written where it was first drawn; a cut
// is a line through a room where metres of bare floor go in, and whatever lies beyond it moves outward.
// Each entry is the distance from the middle of the map and the metres added there.
const CUTS={
 [STORE]:{x:()=>[[38,4],[50,4]],z:[]},
 [QUARTERS]:{x:()=>[[44.5,4],[50,4]],z:[[24.2,5]]},
 // Beside the basin, not in it: its vault would grow through the ceiling.
 [CISTERN]:{x:z=>z<19.4?[[43.6,4],[50.4,4]]:[[41.4,4],[56.6,4]],z:[[32,5]]},
 [HALL]:{x:()=>[[41.4,4],[48.6,4]],z:[]},
 [NEST]:{x:()=>[[44.8,4],[50.7,4]],z:[[23.2,5]]},
 // The wall of the kitchen is one piece, so there all of it goes into the gap beside the wall.
 [MESS]:{x:z=>z<-28.3?[[40.6,8]]:[[41,4],[48.4,4]],z:[[21.7,5]]}
};
const past=(v,list)=>{let n=0;for(const [c,d] of list)if(abs(v)>c)n+=d;return Math.sign(v)*n};
const slide=(k,x,z)=>CUTS[k]?[past(x,CUTS[k].x(z)),past(z,CUTS[k].z)]:[0,0];
const DRAWN=[
 {k:YARD,theme:'yard',x:0,z:0,hx:30,hz:32.4,y:0,head:0,face:0},
 {k:STORE,theme:'store',x:-48,z:0,hx:12,hz:11,y:0,head:8.2},
 {k:QUARTERS,theme:'quarters',x:-47,z:-23,hx:11,hz:10,y:UP,head:5.7},
 {k:HALL,theme:'hall',x:49,z:-1,hx:13,hz:13,y:0,head:10.4},
 {k:NEST,theme:'nest',x:48,z:25,hx:12,hz:11,y:UP,head:7.4},
 {k:CISTERN,theme:'cistern',x:-48,z:25,hx:12,hz:11,y:UP,head:9.2,pit:{x0:-56,x1:-42,z0:20,z1:31,step:.28}},
 {k:MESS,theme:'mess',x:49,z:-26,hx:12,hz:10,y:0,head:4.5}
];
// A span between two numbers after the cuts.
const spread=(k,a,b,at,way)=>{const f=v=>v+(way?slide(k,at,v)[1]:slide(k,v,at)[0]);return [f(a),f(b)]};
const ROOMS=DRAWN.map(r=>{
 const [x0,x1]=spread(r.k,r.x-r.hx,r.x+r.hx,r.z,0),[z0,z1]=spread(r.k,r.z-r.hz,r.z+r.hz,r.x,1),o={...r,x:(x0+x1)/2,z:(z0+z1)/2,hx:(x1-x0)/2,hz:(z1-z0)/2};
 if(r.pit){const [a,b]=spread(r.k,r.pit.x0,r.pit.x1,r.z,0),[c,d]=spread(r.k,r.pit.z0,r.pit.z1,r.x,1);o.pit={...r.pit,x0:a,x1:b,z0:c,z1:d}}
 return o
});
// For whatever is built around the yard: does this patch of ground lie under a closed room? The rooms were
// widened after the skyline was drawn, and the feet of its towers stood in the middle of them.
export const indoors=(x0,x1,z0,z1)=>ROOMS.some(r=>r.head&&x1>r.x-r.hx-1&&x0<r.x+r.hx+1&&z1>r.z-r.hz-1&&z0<r.z+r.hz+1);
// x0..z1 is the opening cut through the wall. `top` is the lintel. A ramp fills the last six metres of the
// lower room and ends at the sill.
const GAPS=[
 {a:STORE,b:YARD,x0:-36,x1:-30,z0:-3.1,z1:3.1,la:0,lb:0,top:6.5},
 {a:HALL,b:YARD,x0:30,x1:36,z0:-3.1,z1:3.1,la:0,lb:0,top:6.5},
 {a:STORE,b:QUARTERS,x0:-57,x1:-51,z0:-13,z1:-11,la:0,lb:UP,top:6.6,ramp:{across:false,from:-5,to:-11}},
 {a:HALL,b:NEST,x0:51,x1:57,z0:12,z1:14,la:0,lb:UP,top:6.8,ramp:{across:false,from:6,to:12}},
 {a:QUARTERS,b:YARD,x0:-36,x1:-30,z0:-19,z1:-13,la:UP,lb:2*UP,top:7.7,ramp:{across:true,from:-42,to:-36}},
 {a:NEST,b:YARD,x0:30,x1:36,z0:14.2,z1:19,la:UP,lb:2*UP,top:7.9,ramp:{across:true,from:42,to:36}},
 {a:CISTERN,b:YARD,x0:-36,x1:-30,z0:14.2,z1:19,la:UP,lb:2*UP,top:7.9,ramp:{across:true,from:-42,to:-36}},
 {a:STORE,b:CISTERN,x0:-49.4,x1:-44.6,z0:11,z1:14,la:0,lb:UP,top:6.6,ramp:{across:false,from:5,to:11}},
 {a:HALL,b:MESS,x0:55.4,x1:60.2,z0:-16,z1:-14,la:0,lb:0,top:3.8}
];
const DOORS=GAPS.map(d=>{const [u]=slide(d.a,(d.x0+d.x1)/2,(d.z0+d.z1)/2);return {...d,x0:d.x0+u,x1:d.x1+u}});
// Where a rift may open: `yaw` looks into the room, with a wall behind.
const carry=o=>Object.fromEntries(Object.entries(o).map(([k,[x,z,yaw]])=>{const [u,v]=slide(k,x,z);return [k,[x+u,z+v,yaw]]}));
const HURTS={[STORE]:[-59,-5.4,PI/2],[QUARTERS]:[-57,-25,PI/2],[HALL]:[61.2,-3,-PI/2],[NEST]:[46,35.2,PI],[YARD]:[0,-29.6,0],[CISTERN]:[-59.2,25.5,PI/2],[MESS]:[37.9,-22.4,PI/2]},WOUNDS=carry(HURTS);
// Where a player who came through a rift stands up, and where he looks.
const ARRIVE=carry({[STORE]:[-49.5,-.4,-PI/2],[QUARTERS]:[-39.2,-26.6,PI/2],[HALL]:[40.4,-.4,-PI/2],[NEST]:[54.6,18.4,2.7],[CISTERN]:[-39.4,32.6,.98],[MESS]:[58.4,-32.4,1.1],[YARD]:[0,21.5,0]});
// A stage is three rooms in a line: where one arrives, what lies between, and where the heart is. So it is
// never in the first room nor in the next one, and never at the far end of the map either.
const LINES=[
 [QUARTERS,STORE,CISTERN],[CISTERN,STORE,QUARTERS],[NEST,HALL,MESS],[MESS,HALL,NEST],
 [STORE,YARD,HALL],[STORE,YARD,QUARTERS],[STORE,YARD,NEST],[STORE,YARD,CISTERN],[QUARTERS,YARD,STORE],[QUARTERS,YARD,HALL],
 [HALL,YARD,STORE],[HALL,YARD,QUARTERS],[HALL,YARD,NEST],[HALL,YARD,CISTERN],[NEST,YARD,STORE],[NEST,YARD,HALL],[NEST,YARD,CISTERN],
 [CISTERN,YARD,STORE],[CISTERN,YARD,HALL],[CISTERN,YARD,NEST]
];
// Three of them make a run. Nobody arrives where he has just been or finds two hearts in one room, two
// neighbours share one room at most, and the yard is crossed at least once but never twice in a row.
const DEALS=LINES.flatMap(a=>LINES.flatMap(b=>LINES.map(c=>[a,b,c]))).filter(([a,b,c])=>{
 const next=(x,y)=>x.filter(k=>y.includes(k)).length<2&&!x.includes(y[0])&&!x.includes(y[2]);
 return next(a,b)&&next(b,c)&&new Set([a[0],b[0],c[0]]).size===3&&new Set([a[2],b[2],c[2]]).size===3&&[a,b,c].some(s=>s[1]===YARD)&&!(b[1]===YARD&&(a[1]===YARD||c[1]===YARD))
});
export {LINES,DEALS};
// Cover and machines that stand on the floor: centre, half sizes, height above the floor of the room.
const THINGS=[
 // Yard: the converters and the belt drives of the fixed map.
 ...[-1,1].flatMap(s=>[-1,1].flatMap(t=>[[YARD,s*10,t*10,2.15,1.77,2.45,'gear'],[YARD,s*18,t*22,1.78,2.29,3.35,'gear']])),
 // Concrete blocks somebody dragged across the open ground, and drums with a fire in them.
 [YARD,-3.8,13.4,1.6,.34,.86,'barrier'],[YARD,4.2,-13.2,1.6,.34,.86,'barrier'],[YARD,-13.6,18.4,.34,1.6,.86,'barrier'],[YARD,13.8,-18.0,.34,1.6,.86,'barrier'],
 [YARD,7.45,11.2,.32,.32,.9,'fire'],[YARD,-7.45,-11.2,.32,.32,.9,'fire'],[YARD,-15.8,24.0,.32,.32,.9,'fire'],[YARD,-5.5,19.5,.32,.32,.9,'fire'],[YARD,7.5,22.5,.32,.32,.9,'fire'],
 // Store: rows of racks, one of them down, and the barricade that faces the door.
 [STORE,-54,8.2,3.0,.42,2.2,'rack'],[STORE,-39.2,8.9,2.0,.42,2.2,'rack'],[STORE,-53.73,3.2,1.11,.58,.72,'fallen'],
 [STORE,-44.4,-8.7,2.2,.42,2.2,'rack'],[STORE,-46.5,-3.9,1.2,.95,1.3,'pile'],[STORE,-39.6,-5.3,1.05,1.5,1.25,'pile'],
 [STORE,-41.4,4.0,.75,1.9,1.2,'wall'],[STORE,-41.7,-2.6,.75,.85,1.15,'wall'],[STORE,-58.6,2.6,.95,1.2,1.35,'pile'],
 // Quarters: lockers and benches.
 [QUARTERS,-47.9,-29.9,.55,3.0,2.1,'rack'],[QUARTERS,-48.65,-29.8,.15,3.1,5.7,'part'],[QUARTERS,-43.2,-27.0,.5,1.9,.95,'pile'],[QUARTERS,-52.2,-20.2,1.5,.62,1.05,'pile'],[QUARTERS,-45.9,-21.6,.55,1.7,1.1,'pile'],[QUARTERS,-54.6,-30.4,.45,.6,1.25,'seat'],
 // Machine hall: two converters, the drive, the generator bench, and the great recuperator in the corner.
 [HALL,46,-7,2.15,1.77,2.45,'gear'],[HALL,56,1.6,1.78,2.29,3.35,'gear'],[HALL,44.3,5.2,1.77,2.15,2.45,'gear'],[HALL,51.6,-11.4,2.6,1.4,1.25,'pile'],[HALL,38.2,-11.2,1.1,1.6,1.4,'pile'],[HALL,36.85,5.0,.62,1.0,.8,'desk'],[HALL,47.6,-13.1,.55,.5,.95,'drill'],
 // Nest: what is left of the pumps under the flesh.
 [NEST,42.6,28.6,1.5,1.5,1.35,'pile'],[NEST,54.6,27.2,1.77,2.15,2.45,'gear'],[NEST,49,20.4,1.25,1.0,1.2,'pile'],
 // Cistern: four piers in the water, the pump on the landing and what was stacked against the wall.
 ...[-52.5,-45.5].flatMap(x=>[22.75,28.25].map(z=>[CISTERN,x,z,.75,.75,9.2,'pier'])),[CISTERN,-39.6,24.6,1.2,1.9,1.5,'pump'],[CISTERN,-55.6,16.4,1.7,.75,1.2,'pile'],[CISTERN,-47.4,34.4,2.3,.6,1.15,'pile'],
 // Mess: the wall of the kitchen with its hatch, the ranges behind it, and tables bolted to the floor.
 [MESS,37.8,-29,.8,.15,4.5,'part'],[MESS,44,-29,1.6,.15,4.5,'part'],[MESS,50,-29,4.4,.32,1.05,'hatch'],[MESS,55.7,-29,1.3,.15,4.5,'part'],
 [MESS,48.2,-35.4,4.4,.5,.95,'range'],[MESS,60.3,-26.6,.6,1.7,2.05,'fridge'],
 [MESS,45.4,-19.6,2.3,.42,.78,'table'],[MESS,51.4,-19.6,2.3,.42,.78,'table'],[MESS,45.4,-24.8,2.3,.42,.78,'table'],[MESS,53.4,-24.4,.34,1.5,1.1,'flipped']
];
// Low cover on the floor that the cuts laid open, written where it stands now.
const COVER=[
 [STORE,-55.0,-1.4,1.6,.34],[STORE,-40.2,-2.6,.34,1.6],[QUARTERS,-57.0,-28.2,1.6,.34],[QUARTERS,-44.4,-25.6,.34,1.6],
 [HALL,57.0,-2.4,.34,1.6],[HALL,53.0,4.6,1.6,.34],[NEST,55.4,25.4,1.6,.34],[NEST,46.6,33.4,.34,1.6],
 [CISTERN,-43.6,33.2,1.6,.34],[CISTERN,-61.6,33.8,.34,1.6],[MESS,45.4,-25.2,1.6,.34],[MESS,63.6,-24.2,.34,1.6]
].map(a=>[...a,.86,'barrier']);
const SOLIDS=[...THINGS.map(([k,x,z,...a])=>{const [u,v]=slide(k,x,z);return [k,x+u,z+v,...a]}),...COVER];
// Pipes, valves and cabinets that stand out of a wall further than a shoulder can pass. They close no route,
// they only keep the body off the metal: x0, x1, z0, z1 and the height above the floor of the room.
const RELIEF=[[STORE,-50.1,-48.4,-11,-10.55,1.15],[HALL,36,36.46,-11.8,-9.1,1.15],[CISTERN,-39.7,-38.0,35.55,36,1.15],[STORE,-60,-59.12,4.55,5.45,2.2],[HALL,60.86,62,-14,-7.3,2.0],[HALL,43.0,44.1,-14,-12.95,2.2],[HALL,36,36.8,6.8,9.6,2.2]].map(([k,x0,x1,z0,z1,top])=>{const [u,v]=slide(k,(x0+x1)/2,(z0+z1)/2);return [k,x0+u,x1+u,z0+v,z1+v,top]});
const TANKS=[[YARD,-5.58,5.85],[YARD,5.59,-6],[YARD,-12.64,-12.31],[YARD,12.8,11.15],[STORE,-58.6,10],[STORE,-37.2,-9.6],[HALL,37.2,-7.6],[HALL,37.4,10.6],[NEST,58.8,16],[NEST,37.4,34.8],[CISTERN,-37.4,28.6],[MESS,59.9,-35.1]].map(([k,x,z])=>{const [u,v]=slide(k,x,z);return [k,x+u,z+v]});
// For whoever dresses the rooms: how far something moves from where it was drawn. What stands in or right
// beside a solid goes with it. `drawn` gives back a room, its doors and its solids as they were written.
// `y` is the height above the floor of the room and `u`, `v` half the size, so a beam over a machine stays a beam.
export {slide};
export const inside=(k,x,z,y=0,u=0,v=0)=>THINGS.find(([o,a,b,w,d,top])=>o===k&&abs(x-a)<w+.6&&abs(z-b)<d+.6&&y<top+1.1&&u<w+.9&&v<d+.9);
export function shift(k,x,z,y=0,u=0,v=0){const s=inside(k,x,z,y,u,v);return s?slide(k,s[1],s[2]):slide(k,x,z)}
export const drawn=(k,plan)=>{const r=DRAWN[k],doors=GAPS.map((d,i)=>{const o=plan.doors[i],u=d.x0-o.x0;return {...o,...d,x:o.x+u,z:o.z,ramp:o.ramp&&d.ramp?{...o.ramp,...(o.ramp.across?{from:o.ramp.from+u,to:o.ramp.to+u}:{})}:o.ramp}}).filter(d=>d.a===k||d.b===k);return {...r,doors}};
export const drawnSolids=(k,plan)=>THINGS.map((a,i)=>{const s=plan.solids[i];return {...s,x:a[1],z:a[2],x0:a[1]-a[3],x1:a[1]+a[3],z0:a[2]-a[4],z1:a[2]+a[4]}}).filter(s=>s.k===k);
export const drawnWound=(k,plan)=>{const [x,z,yaw]=HURTS[k];return {k,x,z,y:plan.rooms.get(k).y,yaw}};

// What is heard where it stands: the drums with a fire in them. Nothing else in here still works.
export const HUMS=SOLIDS.filter(a=>a[6]==='fire').map(([,x,z])=>['fire',x,1,z,.3,.9+.013*(Math.abs(x*z)%17)]);
export function draw(seed){
 const h=new Float32Array(W*H).fill(WALL),rooms=new Map(),doors=DOORS.map(d=>({...d})),solids=[];
 const paint=(x0,x1,z0,z1,y)=>{for(let z=Math.round(z0+H/2);z<Math.round(z1+H/2);z++)for(let x=Math.round(x0+W/2);x<Math.round(x1+W/2);x++)h[at(x,z)]=typeof y==='function'?y(x-W/2+.5,z-H/2+.5):y};
 for(const r of ROOMS){rooms.set(r.k,{...r,doors:doors.filter(d=>d.a===r.k||d.b===r.k)});if(r.head)paint(r.x-r.hx,r.x+r.hx,r.z-r.hz,r.z+r.hz,r.y);if(r.pit){const {x0,x1,z0,z1,step}=r.pit;paint(x0,x1,z0,z1,r.y-step);paint(x0+1,x1-1,z0+1,z1-1,r.y-2*step)}}
 // The yard: a lane on the ground from side to side, galleries above, and a ramp at the end of each.
 paint(-28,28,-31,32,0);
 for(const s of [-1,1]){
   const strip=(z0,z1,y)=>paint(min(s*21,s*30),max(s*21,s*30),z0,z1,y),edge=(z0,z1)=>paint(min(s*28,s*30),max(s*28,s*30),z0,z1,WALL);
   strip(-3,3,0);
   for(const t of [-1,1]){strip(min(t*4,t*20),max(t*4,t*20),2*UP);strip(min(t*20,t*30),max(t*20,t*30),(x,z)=>(30-abs(z))*.42);
     edge(min(t*4,t*12.6),max(t*4,t*12.6));edge(min(t*19.4,t*33),max(t*19.4,t*33));paint(min(s*21,s*30),max(s*21,s*30),min(t*3,t*4),max(t*3,t*4),WALL)}
 }
 for(const d of doors){
   d.x=(d.x0+d.x1)/2;d.z=(d.z0+d.z1)/2;d.y=d.lb;d.across=d.x1-d.x0>5&&abs(d.x)<34;d.w=(d.across?d.z1-d.z0:d.x1-d.x0)/2;d.lo=d.a;d.hi=d.b;
   paint(d.x0,d.x1,d.z0+.1,d.z1-.1,d.lb);
   if(d.ramp){const {across,from,to}=d.ramp,k=(d.lb-d.la)/(to-from),y=(x,z)=>d.la+((across?x:z)+.5*Math.sign(to-from)-from)*k;d.ramp={across,from,to,base:d.la,slope:k,lo:d.la,hi:d.lb};
     if(across)paint(min(from,to),max(from,to),d.z0+.1,d.z1-.1,y);else paint(d.x0,d.x1,min(from,to),max(from,to),y)}
 }
 for(const [k,x,z,w,d,top,type] of SOLIDS){
   const y=rooms.get(k).y;solids.push({k,x0:x-w,x1:x+w,z0:z-d,z1:z+d,lo:y-1,hi:y+top,base:y,type,x,z,w,d,top});
   for(let j=floor(z-d+H/2+.12);j<=floor(z+d+H/2-.12);j++)for(let i=floor(x-w+W/2+.12);i<=floor(x+w+W/2-.12);i++)h[at(i,j)]=y+top
 }
 const plan={seed,rooms,doors,links:[],h,solids,home:STORE,lair:YARD,order:[],face:0,live:new Set(),open:null,stages:[],stage:0,lumps:[],relief:RELIEF.map(([k,x0,x1,z0,z1,top])=>({k,x0,x1,z0,z1,lo:rooms.get(k).y-1,hi:rooms.get(k).y+top}))};
 const bare=Float32Array.from(h),mouths=doors.map(d=>{const out=[];for(let z=Math.round(d.z0+H/2);z<Math.round(d.z1+H/2);z++)for(let x=Math.round(d.x0+W/2);x<Math.round(d.x1+W/2);x++)out.push(at(x,z));return out});
 // Proof and routes at once: walk it with the body of the largest enemy that leaves the yard, both ways, on foot.
 function walkable(from){
   const o=new Uint8Array(W*H);
   for(let z=1;z<H-1;z++)for(let x=1;x<W-1;x++){const y=h[at(x,z)];if(y===WALL)continue;let ok=1;for(let j=-1;j<2&&ok;j++)for(let i=-1;i<2;i++)if(h[at(x+i,z+j)]>y+STEP*1.5){ok=0;break}o[at(x,z)]=ok}
   for(const s of solids)for(let j=floor(s.z0+H/2+.12);j<=floor(s.z1+H/2-.12);j++)for(let i=floor(s.x0+W/2+.12);i<=floor(s.x1+W/2-.12);i++)o[at(i,j)]=0;
   const seen=new Int32Array(W*H).fill(-1),q=[cell(from.x,from.z)];seen[q[0]]=0;
   for(let n=0;n<q.length;n++){const i=q[n];for(const s of [1,-1,W,-W]){const j=i+s;if(o[j]&&seen[j]<0&&abs(h[i]-h[j])<=STEP){seen[j]=seen[i]+1;q.push(j)}}}
   return seen
 }
 // Metres on foot from the open sky, for the rain. A shut door lets a little through, as if it were further.
 function weather(){
   const flood=map=>{
     const seen=new Int16Array(W*H).fill(-1),q=[];
     for(let i=0;i<W*H;i++)if(map[i]!==WALL&&abs(wx(i))<29){seen[i]=0;q.push(i)}
     for(let n=0;n<q.length;n++){const i=q[n];for(const s of [1,-1,W,-W]){const j=i+s;if(j>=0&&j<W*H&&map[j]!==WALL&&seen[j]<0){seen[j]=seen[i]+1;q.push(j)}}}
     return seen
   },open=flood(h),shut=flood(bare);
   return Int16Array.from(open,(v,i)=>v>=0?v:shut[i]>=0?shut[i]+8:60)
 }
 // Cut the run: which rooms come first, and which way each stage is walked.
 plan.deal=(R=Math.random)=>{
   plan.stages=[...DEALS[R()*DEALS.length|0].map(a=>[...a]),[YARD]];return plan
 };
 // Only the doors along the way stay open. A short cut past the middle room would end the search early.
 plan.closed=(d,n)=>{const a=plan.stages[n].indexOf(d.a),b=plan.stages[n].indexOf(d.b);return a<0||b<0||abs(a-b)!==1};
 // Open the doors inside one stage, shut all the others and point the match at its two ends.
 plan.turn=n=>{
   const set=plan.stages[n],live=plan.live=new Set(set);plan.stage=n;h.set(bare);
   doors.forEach((d,i)=>{d.shut=plan.closed(d,n);if(d.shut)for(const c of mouths[i])h[c]=WALL});
   plan.links=doors.filter(d=>!d.shut).map(d=>[d.a,d.b]);plan.home=set[0];plan.order=[set[set.length-1]];
   const [x,z,yaw]=ARRIVE[plan.home];plan.start={x,z,y:rooms.get(plan.home).y};plan.face=yaw;
   plan.sky=weather();
   plan.reach=walkable(plan.start);plan.open=Uint8Array.from(plan.reach,v=>v>=0?1:0);
   plan.ok=set.every(k=>{const [a,b,t]=WOUNDS[k];return plan.reach[cell(a+3.2*sin(t),b+3.2*cos(t))]>=0});return plan
 };
 const R=rng(seed*31+4);for(let i=0;i<8;i++)R();
 plan.arrive=k=>{const [x,z,yaw]=ARRIVE[k];return {k,x,z,y:rooms.get(k).y,yaw}};
 plan.alcove=k=>{const [x,z,yaw]=WOUNDS[k];return {k,x,z,y:rooms.get(k).y,yaw}};
 plan.tanks=TANKS.map(([k,x,z])=>({k,x,z,y:rooms.get(k).y}));plan.lamps=[];plan.R=R;return plan.deal(R).turn(0)
}
// Rooms by number of doors from one of them, and the way back.
export function walkRooms(plan,from){
 const d=new Map([[from,0]]),back=new Map(),q=[from];
 for(const a of q)for(const l of plan.links)if(l.includes(a)){const b=l[0]===a?l[1]:l[0];if(!d.has(b)){d.set(b,d.get(a)+1);back.set(b,a);q.push(b)}}
 return {d,path(to){const p=[to];while(back.has(p[0]))p.unshift(back.get(p[0]));return p}}
}
export const doorOf=(plan,a,b)=>plan.doors.find(d=>d.a===a&&d.b===b||d.a===b&&d.b===a);
