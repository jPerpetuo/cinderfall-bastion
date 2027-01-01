// Dresses the rooms of a drawn level. rooms.js lends the tools and dressing.js what hangs on walls. Nothing
// here has a fixed place: everything is set by the record of the room that maze.js put down, so the same
// kitchen comes out turned, mirrored, and with other people's things on its floor.
import {MARK} from 'props';
const {PI,min,max,abs,sin,cos,atan,hypot,round,floor,sign,exp}=Math,TAU=2*PI;
const SKINS={
 store:{low:'wall',split:3.1,every:5.4,post:'pier'},quarters:{low:'tileWall',high:'ward',split:2.05,ground:'flag',every:50,post:'none',band:'trim'},
 hall:{low:'sheet',split:2.2,ground:'panel',top:'sheet',every:4.3,post:'dark'},nest:{low:'pier',split:3,ground:'slab',top:'slab',every:4.6},
 cistern:{low:'brick',split:4.7,every:5.6,post:'brick',band:null,top:'vault'},mess:{low:'oxide',high:'cream',split:1.35,ground:'tile',top:'slab',every:50,post:'none',band:'trim'}
};
// The side of a raised floor, its surface, and the coat of the passages that leave the room.
const RAISED={store:['pier','slab','pier'],quarters:['metro','tile','ward'],hall:['plate','panel','panel'],nest:['pier','slab','pier'],cistern:['brick','slab','vault'],mess:['oxide','tile','metro']};
const LITTER={
 store:['crate','woodcrate','jerrycan','tyre','toolchest','can','ladder','crateopen','propane','compressor','suitcase','rim','valve','medbox','keg'],
 quarters:['chair','suitcase','trashbag','trashcan','wheelchair','toolcart','can','stool','radio','medbox','tray','trashlid','medopen'],
 hall:['jerrycan','toolcart','barrel','welder','tyre','wrench','sledge','keg','compressor','stool','pipeshort','storcart','valve','generator'],
 nest:['jerrycan','machete','suitcase','chair','barrel','crate','extinguisher','medopen','mask','wheelchair'],
 cistern:['barrel','crate','tyre','wrench','keg','truck','jerrycan','pipeshort','woodcrate','suitcase','valve','trashbag'],
 mess:['chair','chair','tray','pot','can','trashbag','chair','storcart','tray','pot','trashcan','cooker','suitcase']
};
// What it takes to break the things that stand fixed. A barrel that goes off two steps away is worth about 80.
const BEARS={rack:50,pile:45,drums:40,locker:55,bench:70,counter:80};
// What may hang between two columns, and the height it needs.
const HANGS={store:['cabinets','tools','plates','breach','cooler','grime','craters','cell','extractor'],quarters:['breach','screen','cooler','clock','cell','hands','grime','socket','spray'],hall:['cabinets','plates','tools','extractor','valves','grime','craters','cooler','breach'],
 nest:['rage','wall','breach','hands','plates','claws'],cistern:['cell','breach','valves','grime','cabinets','brick','cooler','hands'],mess:['clock','screen','cooler','extractor','bottle','grime','spray','cell','breach']};

export function furnish(kit){
 const {plan,R,swing,room,walls,raise,ground,pave,roof,form,box,prop,free,mark,blob,cyl,geo,tube,sheet,field,lamp,lay,add,meat,strap,pipe,sag,torn,rubble,cases,trail,hung,mounted,beam,engine,partition,crates,drums,shelves,brittle,bag,lump,V,
  hang,spot,cell,extractor,plates,breach,tools,screen,cooler,bottle,cabinets,eye,fire,barrier,flue}=kit;
 const pick=a=>a[R()*a.length|0],ends=new Map();for(const o of plan.islands)for(const e of [o.start,o.heart])ends.set(e.k,[...(ends.get(e.k)||[]),e]);

 // ---- Things with a body ----------------------------------------------------------------------------
 // `at` puts a box on a thing: u along its long side, v above its foot, out across it.
 const along=s=>{const long=s.w>=s.d,L=2*max(s.w,s.d),D=2*min(s.w,s.d),ry=long?0:PI/2,p=(u,o)=>[s.x+(long?u:o),s.z+(long?o:u)];
   return {long,L,D,ry,p,at:(id,u,v,o,w,h,d,q)=>{const [x,z]=p(u,o);box(id,x,s.base+v,z,long?w:d,h,long?d:w,q)},put:(name,u,v,o,turn=0,size=1,q)=>{const [x,z]=p(u,o);prop(name,x,s.base+v,z,ry+turn,size,q)},drop:(name,u,v,o,turn=0,size=1,q)=>{const [x,z]=p(u,o);free(name,x,s.base+v,z,ry+turn,size,q)}}};
 const tone=(x,h,z)=>{const v=field.fbm(x*1.3,h*1.3,z*1.3),w=field(x*3.1,h*3.1,z*3.1);return [.14+.30*v+.05*w,.012+.02*w,.010+.012*v]};
 // Meat over whatever the crew left standing: a heap that widens towards the floor, with cords across it.
 function heap(x,y,z,w,d,top){
   const p=[],c=[],iron=[],uv=[],idx=[],na=72,nr=26,T=kit.T,turns=max(1,round(1.6*(w+d)));
   for(let i=0;i<=nr;i++)for(let k=0;k<=na;k++){const t=i/nr,a=k/na*TAU,q=1/((abs(cos(a))**3.2+abs(sin(a))**3.2)**(1/3.2)),f=field.cord(cos(a)*1.6+x,t*2.2,sin(a)*1.6+z),e=field.fbm(cos(a)*2.4+x,t*4,sin(a)*2.4),g=field.cord(cos(a)*3.1+x,t*3.4+z,sin(a)*3.1),r=t**.75*q*(.96+.26*(f-.5)+.2*(g-.5)+.5*t**7),h=top*max(0,1-t**4.2)**.62*(.66+.42*e+.3*(g-.4))+.2*f*g*(1-t)-.06*(t>.98),a_=x+cos(a)*w*r,b_=z+sin(a)*d*r;
     p.push(a_,y+h,b_);const [m,n,o]=tone(a_,y+h,b_);const dry=.5+.5*field(a_*5.1,(y+h)*5.1,b_*5.1);c.push(m*.82*dry,n*1.5*dry+.006,o*1.4*dry+.005);iron.push(0);uv.push(k/na*turns/.62,t*(max(w,d)+top));if(i&&k<na){const b=i*(na+1)+k,u=b-na-1;idx.push(u,u+1,b,u+1,b+1,b)}}
   const g=new T.BufferGeometry();for(const [n,a,s] of [['position',p,3],['color',c,3],['iron',iron,1],['uv',uv,2]])g.setAttribute(n,new T.Float32BufferAttribute(a,s));g.setIndex(idx);g.computeVertexNormals();
   const q=g.attributes.normal;for(let i=0;i<=nr;i++){const a=i*(na+1),b=a+na,u=q.getX(a)+q.getX(b),v=q.getY(a)+q.getY(b),w=q.getZ(a)+q.getZ(b),l=hypot(u,v,w)||1;q.setXYZ(a,u/l,v/l,w/l);q.setXYZ(b,u/l,v/l,w/l)}
   geo('flesh',g)
 }
 const root=(pts,w0,w1=.02)=>{const salt=R()*9;geo('flesh',tube(pts,t=>max(.012,(w0+(w1-w0)*t**.8)*(.82+.42*field(t*13+salt,salt,2))),44,12,(t,a)=>{const v=field(t*17+salt,cos(a*TAU)*2,sin(a*TAU)*2+salt);return [.12+.24*v,.012+.02*v,.012]}))};
 const MAKE={
  rack:(s,r)=>shelves(s,{g:R()<.3?.25:0,bare:.25+.3*R()}),pile:(s,r)=>crates(s,{open:.1+.25*R(),g:R()<.25?.3:0}),drums:s=>drums(s,{g:R()<.3?.2:0}),barrier:s=>barrier(s),fire:s=>fire(s),
  bunk(s){const {ry}=along(s),t=R(),a=ry+swing(.10),bed=free('bedframe',s.x,s.base,s.z,a+PI/2,1,{k:.8,g:t<.3?.4:.05});if(t<.86)free('mattress',s.x,s.base+.49,s.z,a+swing(.05),1,{k:.7+.3*R(),g:t<.3?.8:.1*R(),host:bed});if(t<.3)mark(MARK.pool,s.x,s.base,s.z+(s.w>s.d?.8:0),'up',1.9,1.8,R()*6);else if(t<.5)free('suitcase',s.x+swing(.3),s.base+.60,s.z+swing(.3),R()*6,1,{rx:PI/2,host:bed})},
  locker(s){const {at,L,D,long,p}=along(s),n=max(3,round(L/.46)),w=L/n,f=R()<.5?1:-1;blob(s.x,s.base,s.z,2*s.w+.8,2*s.d+.8);at('dark',0,.05,0,L,.1,D);at('plate',0,1.97,0,L+.04,.06,D+.03,{k:.7});at('plate',0,1,-f*D*.45,L,1.9,.04,{k:.6});for(let i=0;i<=n;i++)at('plate',-L/2+i*w,1,0,.035,1.9,D,{k:.7});
    for(let i=0;i<n;i++){const u=-L/2+(i+.5)*w,q=R();at('black',u,1,f*D*.2,w-.04,1.86,.02);if(q<.68){at('plate',u,1.0,f*D*.5,w-.03,1.84,.03,{k:.75+.4*R(),g:R()<.2?.5:.05});for(const v of [1.58,1.64,1.70])at('black',u,v,f*(D*.5+.016),w*.5,.018,.01)}else if(q<.85){const [x,z]=p(u+swing(.3),f*(D/2+.6+.4*R()));box('plate',x,s.base+.02,z,long?w:1.84,.03,long?1.84:w,{ry:swing(.6),k:.8,g:.3})}}},
  seat(s){const a=R()*TAU;prop('barberchair',s.x,s.base,s.z,a,1.08,{k:.75,g:.42});blob(s.x,s.base,s.z,2.2);mark(MARK.pool,s.x+.1,s.base,s.z+.4,'up',2.8,2.6,a);mark(MARK.drag,s.x+sin(a)*1.9,s.base,s.z+cos(a)*1.9,'up',1.1,2.6,a);cases(s.x,s.z,s.base,14,1.6)},
  desk(s){const {ry}=along(s),a=ry+(R()<.5?0:PI)+swing(.08),host=free('desk',s.x,s.base,s.z,a,1,{g:.2}),on=(name,u,o,t,size)=>free(name,s.x+cos(a)*u+sin(a)*o,s.base+.80,s.z-sin(a)*u+cos(a)*o,a+t,size,{g:.2,host});on('radio',-.45,.1,.3,1.2);on('tv',.4,-.05,-.25,1.05);if(R()<.6)on('can',.05,.28,1,1.1)},
  bench(s){const {at,put,L,D}=along(s);at('plate',0,.62,0,L,.07,D*.86);for(const a of [-1,-.33,.33,1])for(const t of [-1,1])at('dark',a*(L/2-.08),.3,t*D*.4,.08,.62,.08);blob(s.x,s.base,s.z,2*s.w+1.6,2*s.d+1.6);put('generator',-L*.3,.66,0,.1,1.15);put(pick(['generator','vice','toolchest']),L*.06,.66,-.1,-.2,1.05);for(const q of [.28,.4])put('propane',L*q,.66,swing(.3),R()*6,1);put('crate',-L*.3,0,0,.05,1.2)},
  gear:s=>{engine('Arc converter',s.x,s.base,s.z,s.w>=s.d?(R()<.5?0:PI):(R()<.5?1:-1)*PI/2);blob(s.x,s.base,s.z,s.w*2.9,s.d*2.9)},belt:s=>{engine('Belt drive',s.x,s.base,s.z,s.d>=s.w?(R()<.5?0:PI):(R()<.5?1:-1)*PI/2);blob(s.x,s.base,s.z,s.w*2.9,s.d*2.9)},
  mound(s){heap(s.x,s.base,s.z,s.w*1.04,s.d*1.04,s.top+.1);for(let i=0;i<5;i++){const a=i/5*TAU+R(),l=1.6+1.8*R(),q=s.w*.9;root([[s.x+cos(a)*q*.7,s.base+.5*R()+.15,s.z+sin(a)*q*.7],[s.x+cos(a)*(q+l*.4),s.base+.07,s.z+sin(a)*(q+l*.4)],[s.x+cos(a+swing(.5))*(q+l),s.base+.03,s.z+sin(a+swing(.5))*(q+l)]],.11+.08*R())}
    prop(pick(['barrel','crate','generator','keg']),s.x+swing(.9),s.base+.25,s.z+swing(.9),R()*6,1.05,{rx:.9,g:.8});mark(MARK.spill,s.x+swing(1.4),s.base,s.z+s.d+.5,'up',2,2,R()*6)},
  pier(s,r){const h=r.y+r.head-s.base;box('brick',s.x,s.base+h/2,s.z,1.5,h,1.5);box('pier',s.x,s.base+.1,s.z,1.86,.9,1.86,{k:.7});box('pier',s.x,s.base+h-.5,s.z,1.9,.5,1.9,{k:.8});box('dark',s.x,s.base+2.3,s.z,1.6,.12,1.6,{k:.7});for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])mark(MARK.grime,s.x+a*.75,s.base+1.2,s.z+b*.75,Math.atan2(a,b),1.5,3,0,1)},
  part(s,r,o){partition(s,o.low,o.high||o.low,o.split);const n=s.w>s.d,a=R()<.5?1:-1,y=n?(a>0?0:PI):(a>0?PI/2:-PI/2),u=swing(max(s.w,s.d)*.8);mark(pick([MARK.spray,MARK.craters,MARK.hands,MARK.grime]),s.x+(n?u:a*(s.w+.02)),s.base+1.5,s.z+(n?a*(s.d+.02):u),y,1.7,1.8,0,1)},
  table(s){const {p,L,ry}=along(s),n=max(1,floor(L/2.2));for(let i=0;i<n;i++){const [x,z]=p((i-(n-1)/2)*(L/n+.06),0),a=ry+swing(.07),g=R()<.25?.5:.06,host=free('mess',x,s.base,z,a,1,{g}),to=(u,o)=>[x+cos(a)*u+sin(a)*o,z-sin(a)*u+cos(a)*o];
      for(const u of [-.72,-.12,.55])if(R()<.55){const [b,c]=to(u+swing(.1),swing(.15));free(R()<.75?'tray':'pot',b,s.base+.765,c,swing(.5),R()<.5?1:.7,{host})}for(const u of [-.52,.52])for(const e of [-1,1])if(R()<.34){const [b,c]=to(u+swing(.15),e*(.72+.3*R()));free('chair',b,s.base+.02,c,a+(e>0?PI:0)+swing(.5),1,{g:R()<.25?.5:.05})}}},
  flipped(s){const {p,ry}=along(s),e=R()<.5?1:-1;free('mess',s.x,s.base+.42,s.z,ry+swing(.1),1,{rx:e*PI/2,g:.5});const [a,b]=p(0,e);cases(a,b,s.base,50,.9);const [c,d]=p(.4,e*1.3);rubble(c,d,s.base,8,.8)},
  range(s){const {at,drop,L,D,long}=along(s),n=max(2,round(L/.9)),w=L/n,r=plan.rooms.get(s.k),h=r.y+r.head-s.base;blob(s.x,s.base,s.z,2*s.w+1,2*s.d+1);for(let i=0;i<n;i++){const u=-L/2+(i+.5)*w;at('dark',u,.47,0,w-.03,.86,D-.06);at('steel',u,.92,0,w-.01,.05,D,{k:.8});for(const e of [-1,1]){at('plate',u,.42,e*D*.47,w-.22,.54,.05,{k:.8,g:R()<.3?.5:.1});at('trim',u,.74,e*D*.5,w-.4,.035,.05)}for(const a of [-.22,.22])for(const b of [-.22,.22]){at('black',u+a*w,.955,b*D,.30,.02,.03);at('black',u+a*w,.955,b*D,.03,.02,.30)}if(R()<.5)drop('pot',u,1,swing(.1),R()*6,1)}
    const y=min(2.5,h-1.2);at('plate',0,y,0,L+.3,.10,D+.5,{k:.7});at('plate',0,y+.24,0,L,.4,D+.2,{k:.75});at('plate',0,y+.6,0,L*.8,.4,D-.2,{k:.75});for(const q of [-.3,.3])at('dark',q*L,(y+.7+h)/2,0,.5,max(.1,h-y-.7),.45);for(const e of [-1,1])for(const q of [-1,1])at('black',q*(L/2+.05),(y+h)/2,e*(D/2+.1),.03,h-y,.03)},
  fridge(s){const {at,p,L,D,long}=along(s),n=max(2,round(L/1.1)),w=L/n,e=R()<.5?1:-1,torn_=R()*n|0;blob(s.x,s.base,s.z,2*s.w+.9,2*s.d+.9);at('plate',0,1.02,0,L,2.02,D-.1,{k:.9});for(let i=0;i<n;i++){const u=-L/2+(i+.5)*w;at('black',u,1.05,e*(D/2-.045),w-.1,1.82,.03);if(i===torn_){const [x,z]=p(u,e*D*.3);meat('arm',x,s.base+.5,z,R()*6,1);const [a,b]=p(u,e*(D/2+.7));mark(MARK.pool,a,s.base,b,'up',2.4,2.1);at('plate',u+w*.45,1.05,e*(D/2+.35),.08,1.78,.8,{k:.9,g:.7})}else{at('plate',u,1.05,e*(D/2-.01),w-.07,1.8,.08,{k:1,g:.3});at('trim',u+w*.34,1.1,e*(D/2+.05),.05,.5,.05,{k:.6})}}},
  counter(s){const {at,drop,L,D}=along(s);blob(s.x,s.base,s.z,2*s.w+.8,2*s.d+.8);at('oxide',0,.48,0,L,.96,D-.16);at('steel',0,1,0,L+.08,.06,D+.06,{k:.9});for(const e of [-1,1])at('metro',0,.48,e*(D/2-.07),L-.04,.9,.03);for(let i=0;i<4;i++)if(R()<.7)drop(pick(['tray','pot','can','tray']),swing(L*.42),1.05,swing(.08),R()*6,.9)}
 };

 // ---- Floors above the floor --------------------------------------------------------------------------
 const incline=(q,y,id='deck',under='pier')=>{
   const {across,from,to,base,slope,lo,hi}=q,cx=(q.x0+q.x1)/2,cz=(q.z0+q.z1)/2,run=to-from,w=across?q.z1-q.z0:q.x1-q.x0,long=hypot(run,hi-lo),a=atan(slope),c=(from+to)/2,mid=(lo+hi)/2;
   const put=(id,off,up,wide,high,o)=>across?box(id,c-sin(a)*up,mid+up,cz+off,long,high,wide,{rz:a,...o}):box(id,cx+off,mid+up,c,wide,high,long,{rx:-a,...o});
   put(id,0,-.06,w-.02,.12);for(const t of [-1,1]){put('dark',t*(w/2-.05),.03,.13,.20);put('rust',t*(w/2-.01),-.14,.05,.28,{k:.7})}
   for(let i=0;i<8;i++){const u=(i+.5)/8,p=from+run*u,top=lo+(hi-lo)*(u-.07);if(top-y<.12)continue;if(across)box(under,p,(top+y)/2,cz,abs(run)/8,top-y,w-.06,{k:.75});else box(under,cx,(top+y)/2,p,w-.06,top-y,abs(run)/8,{k:.75})}
   for(let i=1;i<abs(run);i+=1.2)put('dark',0,.012,w-.3,.012,{k:.5})
 };
 function floors(r,theme){
   const [side,ground]=RAISED[theme];
   for(const d of r.decks){
     const h=d.y-r.y,cx=(d.x0+d.x1)/2,cz=(d.z0+d.z1)/2,w=d.x1-d.x0,l=d.z1-d.z0;box(side,cx,r.y+(h-.1)/2,cz,w,h-.1,l,{k:.85});pave(r,ground,d.x0,d.x1,d.z0,d.z1,d.y);form('crown',side==='plate'?'dark':'pier',cx,d.y,d.z1,0,w,min(.55,h*.5),.45,{k:.6});form('crown',side==='plate'?'dark':'pier',cx,d.y,d.z0,PI,w,min(.55,h*.5),.45,{k:.6});form('crown',side==='plate'?'dark':'pier',d.x1,d.y,cz,PI/2,l,min(.55,h*.5),.45,{k:.6});form('crown',side==='plate'?'dark':'pier',d.x0,d.y,cz,-PI/2,l,min(.55,h*.5),.45,{k:.6});
     // Steel along every edge one can fall from, and posts under it where the drop is a storey.
     for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
       const e=dx?(dx>0?d.x1:d.x0):dz>0?d.z1:d.z0,[a,b]=dx?[d.z0,d.z1]:[d.x0,d.x1];let from=null;
       const low=u=>{const x=dx?e+dx*.5:u,z=dx?u:e+dz*.5;return abs(x-r.x)<r.hx&&abs(z-r.z)<r.hz?d.y-r.level(x,z):0};
       for(let u=a;u<=b;u++){const open=u<b&&low(u+.5)>.5;if(open&&from===null)from=u;if(!open&&from!==null){
           const c=(from+u)/2,n=u-from,at=(id,p,v,wide,high,deep,out=0,o)=>dx?box(id,e+dx*out,v,p,deep,high,wide,o):box(id,p,v,e+dz*out,wide,high,deep,o);
           at('dark',c,d.y-.14,n,.26,.12,.03);at('rust',c,d.y+.012,n,.03,.16,-.06,{k:.8});
           if(h>2)for(let i=0;i<=round(n/2.6);i++){const p=from+.12+(n-.24)*i/max(1,round(n/2.6));at('dark',p,r.y+h/2-.1,.22,h-.2,.16,.08);at('dark',p,r.y+.06,.36,.12,.3,.1)}
           if(h>2)for(const v of [.34,.68])at('rust',c,r.y+h*v,n,.09,.06,.06,{k:.6});from=null}}
     }
   }
   for(const q of r.ramps)incline(q,q.lo-(q.lo>r.y+.1?.5:0)<r.y?r.y:min(...[q.lo]),'panel',side)
 }
 // A passage takes the coat of the room it leaves for the first half, and the other one's for the rest.
 function passage(d,n){
   const a=plan.rooms.get(d.a),b=plan.rooms.get(d.b),{across,x0,x1,z0,z1,top,lo}=d,cx=(x0+x1)/2,cz=(z0+z1)/2,near=across?a.x<b.x:a.z<b.z,hi=max(d.la,d.lb);
   for(const half of [0,1]){
     const r=(half===0)===near?a:b,coat=RAISED[r.theme][2],p0=across?(half?cx:x0):half?cz:z0,p1=across?(half?x1:cx):half?z1:cz,c=(p0+p1)/2,l=p1-p0,mid=(lo+top)/2,h=top-lo;room(r.k);
     // The coat stands a little proud of where the walls of the rooms end. On one plane both would show at once.
    for(const e of [-1,1]){if(across)box(coat,c,mid,cz+e*2.71,l,h+.3,.5,{k:.8});else box(coat,cx+e*2.71,mid,c,.5,h+.3,l,{k:.8});
       // Ribs hold the walls apart, and a cable runs from one to the next.
       for(let i=0;i<round(l/2);i++){const u=p0+(i+.5)*l/round(l/2);if(across)box('dark',u,mid,cz+e*2.42,.24,h,.16,{k:.8});else box('dark',cx+e*2.42,mid,u,.16,h,.24,{k:.8})}}
     for(let i=0;i<round(l/2);i++){const u=p0+(i+.5)*l/round(l/2);if(across)box('dark',u,top-.12,cz,.24,.24,5);else box('dark',cx,top-.12,u,5,.24,.24)}
     if(across)box('slab',c,top+.17,cz,l,.4,5.6,{k:.5});else box('slab',cx,top+.17,c,5.6,.4,l,{k:.5});
     // What closes the gap between the lintel of the lower room and the ceiling of the passage.
     const end=half?p1-.45:p0+.45,lint=d.tops[r===a?0:1];if(top-lint>.1){if(across)box(coat,end,(top+lint)/2,cz,.3,top-lint,5,{k:.7});else box(coat,cx,(top+lint)/2,end,5,top-lint,.3,{k:.7})}
     const level=r===a?d.la:d.lb,e=half?1:-1,flat=d.ramp?1:l,q=half?p1-flat/2:p0+flat/2;if(across)box('deck',q,level-.192,cz,flat,.4,5);else box('deck',cx,level-.192,q,5,.4,flat)
   }
   const low=d.la<d.lb?a:b;room(low.k);if(d.ramp)incline({...d.ramp,x0,x1,z0,z1},lo-.3,'panel','dark');
   const s={dx:across?0:1,dz:across?1:0,yaw:across?(n&1?PI:0):(n&1?-PI/2:PI/2),at:(u,out)=>across?[cx+u,n&1?z1-out:z0+out]:[n&1?x1-out:x0+out,cz+u]};
   mounted(s,0,(d.la+d.lb)/2+2.7-low.y,{power:d.ramp?170:110,tone:pick(['ffb070','ffc998','e8c89a']),reach:14,fault:n%4===1?1:0,off:.02});
   mark(pick([MARK.drag,MARK.crawl]),across?x0-.2:cx,a===(near?a:b)?d.la:d.lb,across?cz:z0-.2,'up',1.1,2.6,across?PI/2:0,.9);
   if(!d.ramp)rubble(cx+swing(1),cz+swing(1),lo,10,.8)
 }

 // ---- Room by room --------------------------------------------------------------------------------------
 for(const r of plan.rooms.values()){
   if(!r.head)continue;const {theme}=r,o={...SKINS[theme],...r.skin},things=plan.solids.filter(s=>s.k===r.k),held=ends.get(r.k)||[];room(r.k);
   const faces=raise(r,o),low=theme==='mess'||theme==='quarters';ground(r,o);roof(r,o,things);floors(r,theme);for(const s of things){const hp=s.top>2.3&&s.type==='pile'?85:BEARS[s.type];if(hp)brittle(s,hp,()=>MAKE[s.type](s,r,o));else MAKE[s.type](s,r,o)}for(const s of r.free)MAKE[s.type](s,r,o);
   const level=(x,z)=>r.level(x,z),top=r.y+r.head,about=[...things,...r.free];
   // Free, level floor: nothing stands within `m` of it and nobody steps out of a wound there.
   const clear=(x,z,m=1)=>abs(x-r.x)<r.hx-m&&abs(z-r.z)<r.hz-m&&level(x,z)<90&&!about.some(s=>abs(x-s.x)<s.w+m*.7&&abs(z-s.z)<s.d+m*.7)&&!held.some(e=>hypot(e.x-x,e.z-z)<3)&&[[m,0],[-m,0],[0,m],[0,-m]].every(([a,b])=>abs(level(x+a*.8,z+b*.8)-level(x,z))<.02);
   const somewhere=(m=1,n=60)=>{for(let i=0;i<n;i++){const x=r.x+swing(r.hx-m),z=r.z+swing(r.hz-m);if(clear(x,z,m))return [x,level(x,z),z]}return null};
   // The same, but out of the way: of a few such places the one closest to a wall or to something that stands.
   const aside=(m=1)=>{let best=null,least=1e9;for(let i=0;i<9;i++){const p=somewhere(m,12);if(!p)continue;let d=min(r.hx-abs(p[0]-r.x),r.hz-abs(p[2]-r.z));for(const b of r.bulk)d=min(d,hypot(max(b.x0-p[0],0,p[0]-b.x1),max(b.z0-p[2],0,p[2]-b.z1)));for(const s of things)d=min(d,.3+hypot(max(0,abs(p[0]-s.x)-s.w),max(0,abs(p[2]-s.z)-s.d)));for(const q of r.doors)if(hypot(q.x-p[0],q.z-p[2])<(q.across?q.x1-q.x0:q.z1-q.z0)/2+4.5)d+=6;if(d<least){least=d;best=p}}return best};
   // Under the roof: a main along the wall, a cable that let go.
   const long=r.hx>=r.hz,span=long?r.hz:r.hx,len=long?r.hx:r.hz;
   {const e=R()<.5?1:-1,f=R()<.5?1:-1,y=top-(low?.86:1.35),g=low?.08:.17,at=(u,o,h)=>long?[r.x+u,h,r.z+e*(r.hz-o)]:[r.x+e*(r.hx-o),h,r.z+u];pipe([at(-len+.6,.56,y),at(len-.6,.56,y)],g);pipe([at(-len+.6,.48,y-.42),at(len*.3*f,.48,y-.42)],g*.55);
    if(theme==='hall'||theme==='store')flue(...(long?[r.x-len+1,top-1.1,r.z-e*(r.hz-1.1)]:[r.x-e*(r.hx-1.1),top-1.1,r.z-len+1]),long?'x':'z',floor((2*len-2)/2.1),1.5,2+(R()*4|0));
    for(let i=0;i<(low?1:2);i++){const a=at(swing(len*.7),1+span*2*R()*.8,top-.5),b=at(swing(len*.7),1+span*2*R()*.8,top-.5);if(level(a[0],a[2])<90||level(b[0],b[2])<90)sag(a,b,.5+.7*R(),.024);const c=at(swing(len*.6),2+span*R(),top-.4);if(level(c[0],c[2])>90)continue;sag(c,[c[0]+swing(.8),max(level(c[0],c[2])+2.9,top-2.8),c[2]+swing(.8)],-.2,.024);torn(c[0]+swing(.1),max(level(c[0],c[2])+2.9,top-2.8),c[2],6)}}
   // Walls. A slot is the middle between two columns, with level floor and nothing tall in front.
   const sides=new Map(),side=(i,lv)=>{const key=i+'|'+lv;if(!sides.has(key)){const q={...r,y:r.y+lv,head:r.head-lv},f=[];walls(q,s=>f.push(s));sides.set(key,{...f[i],r:q,u:p=>p})}return sides.get(key)};
   const list=[...HANGS[theme]];for(let i=list.length-1;i>0;i--){const j=R()*(i+1)|0;[list[i],list[j]]=[list[j],list[i]]}let turn=0;
   faces.now.forEach((s,i)=>s.runs.forEach((run,j)=>{const posts=s.posts[j],slots=[];for(let q=1;q<posts.length;q++){const g=posts[q]-posts[q-1],m=max(1,round(g/5));if(g>2.2)for(let w=0;w<m;w++)slots.push([posts[q-1]+g*(w+.5)/m,g/m])}
     for(const [u,wide] of slots){
       const [x,z]=s.at(u,.6),lv=+(level(x,z)-r.y).toFixed(2),[a,b]=s.at(u-.9,.6),[c,d]=s.at(u+.9,.6);if(abs(level(a,b)-level(x,z))>.02||abs(level(c,d)-level(x,z))>.02||held.some(e=>hypot(e.x-x,e.z-z)<5.4))continue;
       const room_=r.head-lv,busy=about.some(t=>abs(x-t.x)<t.w+1&&abs(z-t.z)<t.d+1),w=side(i,lv),id=list[turn++%list.length],yaw=s.yaw,put=(m,v,a,b=a)=>spot(w,m,u,v,a,b,swing(.3));if(R()<.14)continue;
       if(busy||wide<2.3){if(room_>4.2&&R()<.5)cooler(w,u,3.4);else put(MARK.grime,room_*.5,min(3.4,wide),min(4.6,room_*.8));continue}
       if(id==='cabinets')cabinets(w,[['cabinet2',u-.3],['cabinet',u+.6]],room_-.5);else if(id==='tools')tools(w,u,1.75);else if(id==='plates')plates(w,u,1.0,2,2,1.2,1.2,pick(['flake','lattice','plate']));else if(id==='breach')breach(w,u,2.1,1.5,1.7);
       else if(id==='cooler')cooler(w,u,min(3.5,room_-1.2));else if(id==='cell')cell(w,u,{blood:R()<.4?1:0});else if(id==='extractor'&&room_>4.6)extractor(w,u,min(5.6,room_-1.7),low?1.9:2.5);else if(id==='screen')screen(w,u,2.7,swing(.4));else if(id==='clock'){hang(w,'clock',u,2.9,.04,1.5,{rz:swing(.15),g:.3});put(MARK.spray,1.6,2.1)}
       else if(id==='bottle'){bottle(w,u);put(MARK.grime,2.4,2.6,3.6)}else if(id==='socket'){hang(w,'powerbox',u,1.1,.16,1.35);hang(w,'socket',u+.8,.4,.03,1.2);put(MARK.brick,2.8,2)}
       else if(id==='valves'){const [p,q]=w.at(u-.5,.24),[e,f]=w.at(u+.5,.24);pipe([[p,w.r.y+.2,q],[p,w.r.y+min(4.4,room_-.6),q]],.14);pipe([[e,w.r.y+.2,f],[e,w.r.y+min(3.4,room_-.6),f]],.10);hang(w,'valve',u-.5,1.5,.42,1.7);hang(w,'valve',u+.5,1.1,.38,1.4);put(MARK.grime,1.6,2.6,3)}
       else put(MARK[id]??MARK.grime,id==='grime'?min(3,room_*.5):1.7,2.3,id==='grime'?4:2.4);
       if(R()<.16&&room_>4.4)eye(w,u+1.2,4.1,swing(.6))
     }}));
   // Light: what maze.js was told, hung as high as the room allows. Red ones are the meat itself.
   r.lamps.forEach(([x,z,y,power,tone,fault],i)=>{if(/^ff[34]/.test(tone)){lamp({x,y:y+1.1,z,power:power*.16,reach:8,tone,fault:2});return}const h=min(top-y-.75,low?3.3:theme==='hall'?6:4.9);hung(x,y+h,z,{power:power*1.35,tone,fault,ry:(i&1)*PI/2+swing(.15),tilt:swing(.12),reach:low?17:22,cone:low?1.18:1.12})});
   // A small warm one on every wall that has room for it, so no end of a room is only black.
   // They sit on the pillars, one for every dozen metres, and light the wall from half a metre away.
   faces.now.forEach(s=>s.runs.forEach((run,j)=>{const wide=run[1]-run[0];if(wide<4)return;const posts=s.posts[j],n=max(1,round(wide/12)),out=theme==='cistern'?.24:low?.13:theme==='hall'?.30:.29;
     for(let i=0;i<n;i++){const want=run[0]+wide*(i+.3+.4*R())/n,inner=posts.filter((u,q)=>q&&q<posts.length-1),u=inner.length?inner.reduce((a,b)=>abs(b-want)<abs(a-want)?b:a):want,[x,z]=s.at(u,.6),[a,b]=s.at(u,1);
       if(!held.some(e=>hypot(e.x-a,e.z-b)<5)&&top-level(x,z)>3.4)mounted(s,u,level(x,z)-r.y+2.8,{power:104,tone:pick(['ffc998','ffbf80','f2e2bc']),reach:15,off:inner.length?out:.04,lead:.42,fault:R()<.15?1:0})}}));
   // What is left of the people, and of what they carried.
   for(let i=0;i<(theme==='nest'?6:3);i++){const p=somewhere(1.1);if(p)mark(pick([MARK.pool,MARK.spill,MARK.spill]),...p,'up',1.6+1.3*R(),1.6+1.1*R(),R()*6)}
   {const d=pick(r.doors),p=somewhere(1.2);if(d&&p){const x=max(r.x-r.hx+1,min(r.x+r.hx-1,d.x)),z=max(r.z-r.hz+1,min(r.z+r.hz-1,d.z)),pts=[];for(let i=0;i<=5;i++){const t=i/5,a=x+(p[0]-x)*t+swing(.3),b=z+(p[2]-z)*t+swing(.3);if(abs(level(a,b)-p[1])<.02&&clear(a,b,.3))pts.push([a,b])}if(pts.length>1&&abs(p[1]-r.y)<.02)trail(pts,1.05,R()<.5?MARK.drag:MARK.crawl,.95)}}
   for(let i=0;i<2;i++){const p=somewhere(1.2);if(p)cases(p[0],p[2],p[1],30+40*R(),1.2);const q=somewhere(1);if(q)rubble(q[0],q[2],q[1],14,1.1)}
   const bags=theme==='quarters'||theme==='cistern'?3:theme==='mess'?1:0;for(let i=0;i<bags;i++){const p=somewhere(1.3);if(!p)continue;const a=(R()<.5?0:PI/2)+swing(.3),open=R()<.35,g=bag(open,field);g.rotateY(a);g.translate(p[0],p[1]+.01,p[2]);geo('vinyl',g);blob(p[0],p[1],p[2],1.3,2.6,a);lump(p[0],p[2],abs(sin(a))>.7?1:.36,abs(sin(a))>.7?.36:1,.24+p[1]-r.y);if(open)mark(MARK.pool,...p,'up',2,2.1,R()*6)}
   if(theme==='nest'||theme==='mess'&&/cold/.test(r.id)||theme==='larder')for(let i=0;i<4;i++){const p=somewhere(1.4);if(p&&top-p[1]>4.3){const s=1+.35*R();meat('hook',p[0],top-.14,p[2],R()*TAU,s,s*1.35);strap(p[0],top-.5,p[2])}}
   if(theme==='nest'){
     for(let i=0;i<4;i++){const p=somewhere(1.2);if(p)meat('bones',p[0],p[1]+.05,p[2],R()*TAU,.95+.3*R());const q=somewhere(1);if(q&&i<2)meat('arm',q[0],q[1]+.05,q[2],R()*TAU,1.1)}
     // It climbs the walls in sheets and hangs from the beams in cords.
     const bulge=(x,h,z)=>{const c=field.cord(x*.42+3,h*.42,z*.42),f=field.fbm(x*1.15,h*1.15,z*1.15+9);return .62*c*c+.40*f};
     for(const s of faces.now)for(const [a,b] of s.runs){if(b-a<2)continue;const up=new V(0,1,0),n=new V(-s.dx,0,-s.dz),dir=new V().crossVectors(up,n),flip=(s.dz?dir.x:dir.z)<0,u0=flip?b:a,[x0,z0]=s.at(u0,0),l=b-a,e0=R()*l,e1=R()*l;
       geo('flesh',sheet(new V(x0,r.y-.05,z0),dir,up,l,r.head,.24,(p,q)=>{const x=x0+dir.x*p,z=z0+dir.z*p,k=exp(-(((p-e0)/2.6)**2))*exp(-q*.22)+.8*exp(-(((p-e1)/2)**2))*exp(-(r.head-q)*.3);return bulge(x,r.y+q,z)*(.5+.9*k)-.66+.85*k+.35*exp(-q*.9)-.6*max(0,1-min(p,l-p)/.9)},(p,q)=>tone(x0+dir.x*p,r.y+q,z0+dir.z*p)))}
     for(let i=0;i<6;i++){const p=somewhere(1);if(p)root([[p[0],top-.1,p[2]],[p[0]+swing(.2),top-1.3,p[2]+swing(.2)],[p[0]+swing(.35),max(p[1]+2.4,top-2.4-2*R()),p[2]+swing(.35)]],.10,.012)}
   }
   // Loose things lie along the walls and round whatever stands there, most of them where people fought.
   const kinds=LITTER[theme],m=min(12,round(r.hx*r.hz/24));for(let i=0;i<m;i++){const p=aside(.8);if(!p)continue;const name=kinds[(i+r.k*3)%kinds.length],down=R()<.35;free(name,p[0],p[1]+(down?.35:.03),p[2],R()*TAU,1.06,down?{[R()<.5?'rx':'rz']:(R()<.5?1:-1)*1.45,g:R()<.3?.4:.05}:{g:R()<.2?.4:.05})}
 }
 plan.doors.forEach(passage)
}
