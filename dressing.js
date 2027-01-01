// What people left in the rooms, and what is bolted to the walls between two columns. rooms.js hands over
// its tools. No bay repeats inside a room, so every wall can be told from the next one.
import {YARD,STORE,QUARTERS,HALL,NEST,CISTERN,MESS} from 'atlas';
import {MARK} from 'props';
const {PI,min,max,abs,sin,cos,round,hypot}=Math,TAU=2*PI;

export function dress(kit){
 const {plan,R,swing,room,walls,box,prop,laid,free,mark,blob,cyl,geo,tube,lamp,lit,lay,add,meat,strap,pipe,sag,torn,rubble,cases,trail,solids,fires,rigid,row,real,hung}=kit;
 // The four walls of a room, addressed by the place in the world where something goes.
 const sides=k=>{const r=room(k),f=[];walls(r,s=>f.push(s));const of=i=>({...f[i],r,u:p=>p-(f[i].dx?r.z:r.x)});return {r,east:of(0),west:of(1),south:of(2),north:of(3)}};
 const lean=(s,a)=>s.dx?{rx:-a}:{rz:a};
 // A prop on a wall: `p` along it, `v` above the floor, `out` from its face.
 const hang=(s,name,p,v,out,size=1,o={})=>{const [x,z]=s.at(s.u(p),out);prop(name,x,s.r.y+v,z,s.yaw+(o.turn||0),size,o);return [x,s.r.y+v,z]};
 const hole=(s,p,v,w,h,out=.03)=>{const [x,z]=s.at(s.u(p),out);add('pit','p',lay(x,s.r.y+v,z,0,s.yaw,0,w,h,1),[1,1,1])};
 const spot=(s,id,p,v,w,h=w,spin=0,power=1,tone=1,out=.02)=>{const [x,z]=s.at(s.u(p),out);mark(id,x,s.r.y+v,z,s.yaw,w,h,spin,power,tone)};

 // Whatever is made of many pieces moves as one when the room it was drawn in has grown.
 const one=f=>(s,p,...a)=>{const [x,z]=s.at(s.u(p),0);return rigid(x,z,()=>f(s,p,...a))};
 // A barred door with nothing but dark behind it.
 const cell=one(cell_),extractor=one(extractor_),plates=one(plates_),breach=one(breach_),tools=one(tools_),screen=one((s,p,v,turn=0)=>{const u=s.u(p);s.on('dark',u,v+.02,.30,.36,.05,.03);s.on('dark',u,v+.02,.06,.06,.42,.24);s.on('dark',u,v-.05,.46,.03,.40,.44);hang(s,'tv',p,v-.03,.44,1.12,{turn,rx:.10})}),cooler=one(cooler_),bottle=one(bottle_);
 function cell_(s,p,{blood=1}={}){
   const u=s.u(p);hole(s,p,1.5,1.62,3.0);for(const q of [-1,1]){s.on('dark',u+q*.86,1.55,.20,3.1,.30,.15);s.on('rust',u+q*.74,1.52,.05,3.0,.36,.18,{k:.7});for(const v of [.4,1.5,2.6])s.on('trim',u+q*.86,v,.08,.08,.05,.32,{k:.6})}
   s.on('dark',u,3.12,1.94,.24,.36,.18);s.on('steel',u,.04,1.7,.08,.40,.2,{k:.6});hang(s,'irongate',p,.02,.17,1.0,{k:.75});
   if(blood){const [x,z]=s.at(u-.25,.42);meat('arm',x,s.r.y+.02,z,s.yaw+.5,1);spot(s,MARK.hands,p+1.35,1.25,.8,1.1);const [a,b]=s.at(u,.9);mark(MARK.spill,a,s.r.y,b,'up',1.8,1.7)}
 }
 // An extractor as tall as a child, in a frame of angle iron. Soot runs down from it.
 function extractor_(s,p,v,size=2.3){
   const u=s.u(p),d=size*.30;s.on('black',u,v,2*d,2*d,.04,.02);for(const q of [-1,1]){s.on('dark',u+q*d,v,.12,2*d+.12,.22,.11);s.on('dark',u,v+q*d,2*d+.12,.12,.22,.11)}
   hang(s,'ductfan',p,v-.27*size,.14,size,{k:.8});spot(s,MARK.grime,p,v-d-1.0,2*d+.7,2.6,0,1)
 }
 // Riveted plates over a wall that needed them. One is missing, one hangs by its last bolt.
 function plates_(s,p,v,cols,rows,w,h,id){
   const gone=R()*cols*rows|0,loose=(gone+1+(R()*(cols*rows-1)|0))%(cols*rows);
   for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
     const n=i+j*cols,u=s.u(p)+(i-(cols-1)/2)*w,y=v+(j+.5)*h;if(n===gone){s.on('black',u,y,w-.10,h-.10,.012,.012);continue}
     const a=n===loose?.20+.12*R():swing(.012),out=n===loose?.15:.045+.05*R();s.on(id,u+(n===loose?.10:0),y-(n===loose?.16:0),w-.03,h-.03,.035,out,{...lean(s,a),k:.8+.35*R(),g:R()<.2?.35:.05});
     if(n!==loose)for(const e of [-1,1])for(const f of [-1,1])s.on('trim',u+e*(w/2-.10),y+f*(h/2-.10),.055,.055,.03,out+.025,{k:.55})
   }
 }
 // Where a shell came through: broken courses round a dark hollow, bent bars across it, bricks at the foot.
 function breach_(s,p,v,w,h){
   const u=s.u(p);for(let i=0;i<5;i++){const q=(i-2)/2.4,l=h*Math.sqrt(1-q*q);s.on('black',u+q*w*.5,v,w*.25,l*1.02,.012,.012)}
   for(const [k,n,o] of [[.98,26,.05],[1.17,30,.03]])for(let i=0;i<n;i++){const a=i/n*TAU+swing(.06),q=k*(.94+.16*R());s.on(R()<.8?'brick':'pier',u+cos(a)*w/2*q,v+sin(a)*h/2*q,.23*(.6+.5*R()),.075,.10+.06*R(),o+.05*R(),{...lean(s,swing(.22)),k:.6+.55*R(),g:0})}
   for(let i=0;i<5;i++){const q=(i-2)*w*.17,[x,z]=s.at(u+q,.07+.05*R());cyl('rust',x,s.r.y+v,z,.013,h*(.9-.09*abs(i-2)),s.dx?swing(.10):swing(.16),0,s.dx?swing(.16):swing(.10),.8)}
   for(const q of [-.24,.12])s.on('rust',u,v+q*h,w*.86,.024,.024,.10,{...lean(s,swing(.05)),k:.7});
   const [a,b]=s.at(u,.75);rubble(a,b,s.r.y,26,1.0);for(let i=0;i<16;i++){const [x,z]=s.at(u+swing(w*.75),.25+1.1*R());box('brick',x,s.r.y+.035,z,.22,.07,.11,{ry:R()*3,rz:swing(.12),k:.6+.5*R(),g:0})}
 }
 // Switch cabinets with their conduit going up the wall.
 function cabinets(s,list,top){
   for(const [name,p] of list){const [q0,q1]=s.at(s.u(p),0);rigid(q0,q1,()=>{const wide=name==='cabinet2'?.92:.52;hang(s,name,p,0,.23,1,{turn:swing(.03)});const [x,z]=s.at(s.u(p)-wide*.25,.10);pipe([[x,s.r.y+1.0,z],[x,s.r.y+top,z]],.034);const [a,b]=s.at(s.u(p)+wide*.2,.09);pipe([[a,s.r.y+1.0,b],[a,s.r.y+top*.82,b]],.024)})}
 }
 // Tools on a board. The gaps are the ones somebody took.
 function tools_(s,p,v){
   const u=s.u(p);s.on('oxide',u,v,2.0,1.15,.05,.03,{k:.7});for(const q of [-1,1])s.on('dark',u+q*1.0,v,.06,1.2,.08,.04);s.on('steel',u,v-.72,2.1,.06,.42,.21,{k:.8});for(const q of [-.8,.8])s.on('dark',u+q,v-.92,.05,.36,.30,.15);
   hang(s,'wrench',p-.70,v-.10,.09,1.15,{rz:.05});hang(s,'machete',p-.30,v-.30,.08,1,{rz:-.06,g:.7});hang(s,'sledge',p+.72,v-.50,.10,.92,{rz:.04,g:.4});hang(s,'vice',p+.25,v-.69,.24,.9,{turn:.4});hang(s,'can',p-.55,v-.69,.18,1.1);hang(s,'can',p-.38,v-.69,.26,1.1,{turn:2});
   for(const q of [-.05,.18,.40])s.on('trim',u+q,v+.36,.02,.02,.08,.07,{k:.5})
 }
 const eye=(s,p,v,turn=.5)=>{hang(s,'camera',p,v,.28,1.05,{turn,rx:.22});s.on('dark',s.u(p),v+.06,.14,.20,.05,.025)};
 function cooler_(s,p,v){hang(s,'aircon',p,v,.26,1.15);s.on('dark',s.u(p),v+.28,1.0,.05,.40,.20);spot(s,MARK.grime,p,v-.9,1.5,2.6,0,1)};
 function bottle_(s,p,v=.95){hang(s,'extinguisher',p,v,.15,1.1);s.on('dark',s.u(p),v+.18,.24,.05,.14,.07);s.on('rust',s.u(p),v+.30,.05,.40,.03,.015)};
 // A round duct along a line, one length after the other.
 const flue=(x,y,z,dir,n,size=1.5,skip=-1)=>{const l=1.40*size;row(n,l,i=>[x+(dir==='x'?(i+.5)*l:0),y,z+(dir==='z'?(i+.5)*l:0)],(a,b,c,i)=>{if(i!==skip)prop('roundduct',a,b,c,dir==='x'?PI/2:0,size)})};
 const belt=(x,y,z,dir,size)=>rigid(x,z,()=>{const w=.42*size;for(const q of [-.21,.21])strap(x+(dir==='z'?q*size:0),y+.2*size,z+(dir==='x'?q*size:0),.03);box('dark',x,y-.01,z,dir==='z'?w:.05,.03,dir==='x'?w:.05)});
 // A work lamp on a chain, for places where a tube would look too tidy.
 const pendant=(x,y,z,o={})=>rigid(x,z,()=>{
   const {swing:tip=0,...rest}=o,i=lamp({x,y:y-.05,z,cone:1.15,power:520,reach:18,tone:'e6cfa2',...rest});lit(i,'prop','hanglamp',lay(x,y,z,0,0,tip,1.25,1.25,1.25));strap(x-tip*1.7,y+1.64,z,.022);return i
 });
 // A drum with a fire in it. Somebody kept it burning until the end.
 function fire(s,power=230){
   prop('fireburn',s.x,s.base,s.z,R()*6,1.02,{k:.8,g:0});blob(s.x,s.base,s.z,1.5);const i=lamp({x:s.x,y:s.base+1.25,z:s.z,power,reach:13,tone:'ff7a2c',fault:2,fire:1});fires.push([s.x,s.base+.62,s.z,i,plan.rooms.get(s.k).k]);
   mark(MARK.scorch,s.x,s.base,s.z,'up',2.4,2.4,R()*6,.9)
 }
 const barrier=(s,n=1)=>{const long=s.w>=s.d,L=2*max(s.w,s.d),each=L/n;for(let i=0;i<n;i++){const q=(i-(n-1)/2)*each;prop('barrier',s.x+(long?q:0),s.base,s.z+(long?0:q),(long?0:PI/2)+swing(.05)+(i&1?PI:0),min(1.12,each/1.5),{k:.8+.2*R()})}blob(s.x,s.base,s.z,2*s.w+1,2*s.d+1)};
 const scatter=list=>{for(const [n,x,y,z,a=0,q=1,o={}] of list)free(n,x,y,z,a,q,o)};
 const last=(k,type)=>solids(k).filter(s=>s.type===type);

 // A level that was put together brings its own rooms: furnish.js dresses them with the tools handed back below.
 if(!plan.made){
 // ---- Store: the barricade was built with whatever was at hand --------------------------------------
 {const w=sides(STORE);
  pendant(-57.0,3.1,8.6,{power:300,reach:12,cone:1.1,swing:-.08});breach(w.north,-38.4,2.1,1.7,1.9);cabinets(w.north,[['cabinet2',-49.6],['cabinet',-48.7]],7.2);
  cell(w.south,-58.3);extractor(w.south,-51.4,6.0,2.6);
  cooler(w.east,8.6,3.6);tools(w.east,-8.6,1.75);eye(w.east,4.3,5.6,-.5);
  scatter([['compressor',-57.6,.05,-10.0,.5,1.05],['toolchest',-38.0,.05,-8.0,-1.9,1.1],['jerrycan',-56.6,.05,-8.8,.6,1.1],['jerrycan',-56.0,.3,-9.6,2.2,1.1,{rz:1.5}],['woodcrate',-47.6,.05,1.6,.35,1.1],['woodlid',-46.4,.3,2.3,1.3,1.1,{rx:.4}],['woodcrate',-45.3,.05,5.4,1.7,1.1,{g:.4}],
   ['radio',-45.0,.05,-1.6,-1.3,1.25],['ladder',-52.6,.4,-1.6,.8,1.35,{rx:1.45}],['suitcase',-46.9,.05,-6.6,1.1,1.05,{rx:1.5}],['tyre',-56.9,.2,-2.6,0,1.15,{rx:1.5}],['tyre',-55.8,.3,-3.6,1,1.15,{rx:1.3}],['rim',-56.2,.2,-1.7,1,1.15,{rx:1.5}],['extinguisher',-42.6,.2,5.9,1,1.1,{rz:1.5}],['can',-44.2,.1,.5,0,1.1,{rz:1.5}],['can',-44.0,.05,-.6,0,1.1],['can',-44.7,.05,1.3,2,1.1,{rx:1.5}],['machete',-43.8,.2,-1.0,1,1,{rx:1.5,g:.9}]]);
  flue(-52.5,7.1,-10.2,'z',9,1.5,5);for(let i=0;i<9;i++)if(i%2===0)belt(-52.5,7.1,-9.2+i*2.1,'z',1.5)}

 // ---- Quarters: somebody was questioned here ---------------------------------------------------------
 {const w=sides(QUARTERS),y=w.r.y,[seat]=last(QUARTERS,'seat');
  prop('barberchair',seat.x,y,seat.z,.55,1.08,{k:.75,g:.42});blob(seat.x,y,seat.z,2.2);mark(MARK.pool,seat.x+.1,y,seat.z+.5,'up',2.9,2.7,1);mark(MARK.drag,seat.x+1.7,y,seat.z+1.7,'up',1.1,2.6,-.8);
  box('gridiron',seat.x+.15,y+.012,seat.z+1.25,.6,.03,.6,{k:.7});for(const q of [-.36,.36])cyl('dark',seat.x+q*.9,y+.72,seat.z+.15,.045,.09,PI/2,.55);
  pendant(seat.x+.1,y+2.75,seat.z+.3,{power:330,tone:'e8dcb4',reach:12,cone:1.0,swing:.10});
  cell(w.north,-56.6,{blood:0});breach(w.north,-37.6,2.0,1.4,1.7);cooler(w.north,-51.0,3.4);screen(w.south,-47.4,2.6,.3);hang(w.south,'clock',-44.6,3.0,.04,1.5,{rz:.08,g:.3});eye(w.south,-49.8,4.2,.5);
  extractor(w.east,-21.0,4.5,1.9);bottle(w.south,-49.0);tools(w.east,-30.8,1.6);
  scatter([['toolcart',-52.7,y+.05,-31.4,-.5,1.05,{g:.4}],['wheelchair',-51.0,y+.05,-25.2,2.5,1.05,{g:.3}],['suitcase',-41.8,y+.05,-24.4,.6,1.05],['suitcase',-40.9,y+.3,-18.2,1.6,1.05,{rx:1.5}],['suitcase',-46.4,y+.2,-17.4,2.7,1.05,{rx:1.5}],['trashcan',-57.0,y+.05,-31.6,1,1.05],['trashlid',-55.9,y+.2,-32.0,1,1.05,{rz:1.3}],['trashbag',-56.4,y+.05,-30.6,2,1.2],['trashbag',-37.2,y+.05,-31.8,1,1.25],['trashbag',-38.2,y+.05,-32.2,3,1.1],
   ['wrench',-53.2,y+.3,-29.4,1,1.1,{rx:1.5,g:.9}],['machete',-54.0,y+.3,-28.6,2.2,1,{rx:1.5,g:.9}],['radio',-39.6,y+.05,-20.0,-2.2,1.2],['tv',-49.4,y+.3,-15.0,1.2,1.12,{rx:-1.2}],['can',-45.0,y+.1,-20.4,1,1.1,{rz:1.5}],['can',-44.6,y+.05,-23.2,0,1.1]])}

 // ---- Machine hall ------------------------------------------------------------------------------------
 {const w=sides(HALL),[seat,drill]=[...last(HALL,'desk'),...last(HALL,'drill')];
  cabinets(w.west,[['cabinet2',-9.6],['cabinet2',-10.6],['cabinet',-11.5]],7.6);cooler(w.west,-6.4,5.6);cooler(w.west,-8.0,5.6);extractor(w.west,8.2,6.6,3.0);plates(w.west,5.2,2.4,2,2,1.3,1.4,'flake');
  pendant(38.6,3.6,9.4,{power:340,reach:13,cone:1.1,fault:1});pendant(47.4,3.5,-11.7,{power:320,reach:11,cone:1.05,swing:.06});extractor(w.south,40.2,6.4,3.2);cell(w.south,38.2);plates(w.south,43.6,2.5,3,2,1.35,1.5,'lattice');breach(w.south,48.4,2.2,2.0,1.9);
  tools(w.north,47.6,1.8);cooler(w.north,49.8,3.2);bottle(w.north,46.0);screen(w.north,53.4,3.4,-.3);eye(w.west,3.9,6.2,.6);
  prop('desk',seat.x,0,seat.z,PI/2+.04,1,{g:.2});blob(seat.x,0,seat.z,2.2,3);prop('radio',seat.x+.1,.80,seat.z-.45,PI/2-.3,1.25,{g:.3});prop('tv',seat.x-.1,.80,seat.z+.4,PI/2+.25,1.05);
  prop('drillpress',drill.x-.14,.92,drill.z,.12,1.25,{k:.9});box('rust',drill.x,.86,drill.z,1.1,.10,.95,{k:.8});for(const a of [-.45,.45])for(const b of [-.36,.36])box('dark',drill.x+a,.42,drill.z+b,.08,.84,.08);box('plate',drill.x,.30,drill.z,1.0,.04,.8,{k:.7});prop('vice',drill.x+.34,.91,drill.z+.20,-.3,1);prop('can',drill.x+.2,.33,drill.z-.2,1,1.2);prop('can',drill.x+.1,.33,drill.z+.12,2,1.2);blob(drill.x,0,drill.z,2,2.2);
  scatter([['welder',40.4,.05,-9.4,.7,1.05],['compressor',47.6,.05,6.2,2.2,1.1],['toolcart',49.2,.05,-8.2,.3,1.05],['toolchest',44.0,.05,-9.8,.4,1.1],['storcart',58.6,.05,-10.6,-.4,1],['jerrycan',42.4,.05,-10.6,1,1.1],['jerrycan',43.0,.05,-11.0,2,1.1],['tyre',38.4,.3,2.6,0,1.15,{rx:1.4}],['rim',39.4,.2,3.4,1,1.15,{rx:1.5}],['ladder',57.6,.05,5.0,.5,1.5],['sledge',50.0,.3,-5.4,1.2,1,{rx:1.4,g:.5}],['wrench',48.4,.2,-7.0,1,1.1,{rx:1.5}],
   ['woodcrate',59.6,.05,-6.4,1.5,1.15],['woodcrate',59.7,.05,-7.2,1.7,1.15],['woodlid',58.4,.2,-5.8,.6,1.15,{rx:.3}],['trashcan',37.0,.05,10.8,1,1.05],['extinguisher',47.0,.2,-11.6,1,1.1,{rz:1.5}],['can',50.6,.1,-9.0,0,1.1,{rz:1.5}],['can',52.6,.05,-8.6,0,1.1]]);
  // A travelling crane on two rails, stopped with its load in the air.
  const x=52.6,s=.80,y=7.70,cz=.6;prop('crane',x,y,cz,PI/2,s,{k:.95,g:0});prop('winch',x+.02,5.60,-2.9,PI/2,.62,{k:.95,g:0})}

 // ---- Nest: they came with fuel and never lit it ------------------------------------------------------
 {const w=sides(NEST),y=w.r.y;
  scatter([['jerrycan',53.6,y+.1,17.0,.4,1.1],['jerrycan',54.4,y+.3,17.6,2,1.1,{rz:1.5}],['jerrycan',52.0,y+.1,18.8,1.2,1.1],['welder',56.6,y+.1,16.2,-.6,1.05,{g:.4}],['sledge',51.6,y+.3,19.8,1,1,{rx:1.4,g:.7}],['extinguisher',55.8,y+.2,19.6,2,1.1,{rz:1.5}],['toolchest',58.2,y+.1,20.6,-1.7,1.1,{g:.4}],['machete',48.8,y+.3,23.4,1,1,{rx:1.5,g:1}],['suitcase',39.2,y+.2,17.4,1,1.05,{rx:1.5,g:.5}],['wheelchair',40.6,y+.2,20.8,2.2,1.05,{g:.6}],['woodcrate',58.0,y+.1,23.0,1.5,1.15,{g:.4}],['tyre',38.0,y+.3,22.4,1,1.15,{rx:1.4}]])}

 // ---- Cistern ------------------------------------------------------------------------------------------
 {const w=sides(CISTERN),y=w.r.y;
  pendant(-51.0,y+3.4,34.2,{power:330,reach:13,cone:1.1,swing:.07});cell(w.south,-51.0);cabinets(w.south,[['cabinet2',-39.2],['cabinet',-38.3]],3.9);extractor(w.south,-45.0,2.7,2.4);breach(w.north,-58.0,2.0,1.5,1.7);tools(w.north,-38.1,1.7);cooler(w.east,27.6,4.2);screen(w.east,31.8,2.9);bottle(w.east,33.2);eye(w.north,-43.6,4.6,.5);
  scatter([['welder',-38.6,y+.05,27.4,-1.2,1.05],['toolchest',-40.9,y+.05,27.2,.7,1.1],['wrench',-41.3,y+.2,26.2,1,1.1,{rx:1.5}],['wrench',-41.1,y+.2,25.4,2,1.1,{rx:1.5}],['ladder',-43.2,y+.4,18.2,1.4,1.4,{rx:1.45}],['jerrycan',-37.6,y+.05,29.4,1,1.1],['tyre',-51.6,y-.2,26.4,0,1.15,{rx:1.4}],['tyre',-49.6,y-.2,30.0,1,1.15,{rx:1.6}],['trashcan',-36.9,y+.05,34.8,1,1.05],['trashbag',-37.8,y+.05,34.9,2,1.2],['trashbag',-38.6,y+.05,35.2,2.6,1.1],
   ['suitcase',-55.4,y-.1,28.6,1,1.05,{rx:1.4}],['wheelchair',-57.8,y+.05,19.2,.8,1.05,{g:.5}],['storcart',-58.6,y+.05,33.8,1.55,1],['can',-40.2,y+.05,28.2,1,1.1],['can',-41.5,y+.1,28.6,1,1.1,{rz:1.5}],['rim',-43.0,y+.2,32.0,1,1.15,{rx:1.4}],['sledge',-46.4,y+.2,16.6,1,1,{rx:1.4}],['woodcrate',-43.6,y+.05,34.9,.05,1.15],['woodlid',-42.4,y+.2,34.2,.6,1.15,{rx:.3}]]);
  flue(-55.0,y+7.6,15.2,'x',7,1.7,4);for(const i of [0,2,3,5,6])belt(-53.8+i*2.38,y+7.6,15.2,'x',1.7)}

 // ---- Mess ---------------------------------------------------------------------------------------------
 {const w=sides(MESS);
  pendant(39.6,2.55,-33.6,{power:180,reach:10,cone:1.15,swing:.12});screen(w.south,44.6,3.0,-.2);hang(w.south,'clock',49.6,2.9,.04,1.6,{rz:-.12,g:.35});bottle(w.south,52.6);eye(w.south,38.0,3.5,.7);extractor(w.east,-22.6,3.2,2.2);cooler(w.east,-31.6,2.9);extractor(w.north,55.4,3.4,1.7);
  scatter([['cooker',42.5,.05,-35.3,.05,1.08],['cooker',41.6,.05,-34.6,.5,1.08],['trashcan',38.0,.05,-17.2,1,1.05],['trashlid',39.0,.2,-17.6,1,1.05,{rz:1.4}],['trashbag',38.9,.05,-16.9,2,1.2],['trashbag',39.8,.05,-17.1,.4,1.1],['trashbag',37.9,.05,-18.4,2.6,1.2],['trashcan',52.9,.3,-34.9,1,1.05,{rx:1.5}],['trashbag',52.1,.05,-33.6,1,1.2],['storcart',56.6,.05,-31.2,.3,1,{g:.2}],['toolcart',58.8,.05,-22.0,-1.5,1.05],
   ['can',45.0,.86,-19.5,0,1.1],['can',50.6,.86,-19.7,1,1.1],['can',52.6,.9,-19.6,1,1.1,{rz:1.5}],['can',44.4,.86,-24.7,1,1.1],['can',46.4,.05,-22.4,1,1.1,{rz:1.5}],['can',54.6,.05,-21.6,1,1.1],['can',47.6,.05,-28.0,1,1.1,{rz:1.5}],['suitcase',58.9,.05,-17.4,.2,1.05],['suitcase',57.0,.2,-18.0,1.2,1.05,{rx:1.5}],['wheelchair',49.0,.05,-26.9,-.8,1.05,{g:.4}],['machete',46.8,.3,-31.9,1,1,{rx:1.5,g:1}],['jerrycan',59.6,.05,-33.4,1,1.1],['tv',53.6,.3,-26.9,2,1.12,{rx:-1.3}],['woodcrate',41.2,.05,-31.4,.1,1.1],['extinguisher',55.6,.2,-19.6,1,1.1,{rz:1.5}]]);
  flue(48.2,3.45,-35.3,'x',4,1.5)}

 // ---- Yard: the last ones waited here with their luggage --------------------------------------------------
 // The floor that was added: concrete to hide behind, and a lamp so it is not only dark.
 const more={[STORE]:[[-40.6,5.4,-3.4,{power:430,tone:'d8d4bc',tilt:.08}]],[QUARTERS]:[[-51.6,4.0,-27.4,{power:520,tone:'c0d6c8',ry:PI/2,tilt:-.06}]],[HALL]:[[51.0,6.1,8.2,{power:470,tone:'dfd2ae',drop:2.8,ry:.08}],[41.0,5.9,-3.4,{power:380,tone:'d8d2ba',drop:2.8,ry:PI/2}]],
   [NEST]:[[50.4,4.8,26.4,{power:430,tone:'cdd0c4',drop:2.2,tilt:.14,ry:.7}],[63.4,4.8,36.2,{power:360,tone:'d2ccba',drop:2.2,ry:PI/2,fault:1}]],[CISTERN]:[[-60.6,4.7,35.0,{power:560,tone:'c8dace',drop:3.8,ry:PI/2,tilt:.06}],[-45.4,4.7,17.0,{power:480,tone:'d2dccc',drop:3.8}]],[MESS]:[[41.4,2.95,-25.6,{power:300,tone:'ecd9ac',drop:1.6,reach:15,ry:PI/2,cone:1.15}],[63.6,2.95,-28.4,{power:260,tone:'dbe2d4',drop:1.6,reach:14,cone:1.15}]]};
 for(const k of [STORE,QUARTERS,HALL,NEST,CISTERN,MESS]){const y=room(k).y;real(()=>{for(const s of solids(k).filter(s=>s.type==='barrier'))barrier(s);for(const [a,h,b,o] of more[k])hung(a,y+h,b,o)})}
 }
 {room(YARD);for(const s of last(YARD,'barrier'))barrier(s);for(const s of last(YARD,'fire'))fire(s);
  scatter([['suitcase',-3.4,.05,17.8,.3,1.05],['suitcase',-2.5,.05,18.5,1.1,1.05],['suitcase',-4.3,.2,18.9,2,1.05,{rx:1.5}],['suitcase',4.6,.2,24.6,1,1.05,{rx:1.5}],['suitcase',5.8,.05,23.6,2.3,1.05],['wheelchair',-6.4,.05,21.6,2.0,1.05,{g:.3}],['woodcrate',5.4,.05,19.8,.4,1.15],['woodcrate',6.7,.05,20.6,1.9,1.15],['woodlid',4.3,.2,20.7,.9,1.15,{rx:.3}],['radio',-1.6,.05,25.8,2.6,1.25],
   ['tyre',-12.8,.3,27.0,0,1.15,{rx:1.5}],['tyre',-11.7,.3,28.0,1,1.15,{rx:1.4}],['tyre',-13.4,.3,28.4,2,1.15,{rx:1.6}],['rim',-12.0,.2,26.0,1,1.15,{rx:1.5}],['welder',-13.2,.05,-9.0,1.7,1.05],['toolchest',-13.4,.05,-10.4,1.4,1.1],['wrench',-14.2,.2,-9.8,1,1.1,{rx:1.5}],['compressor',13.4,.05,-10.6,-1.6,1.1],['jerrycan',14.4,.05,-9.4,1,1.1],['jerrycan',13.6,.3,-8.6,2,1.1,{rz:1.5}],
   ['toolcart',19.6,.05,9.2,-1.5,1.05],['trashcan',20.2,.05,11.4,1,1.05],['trashbag',19.8,.05,12.4,1,1.25],['trashbag',20.2,.05,13.3,2,1.1],['trashcan',-20.2,.3,-12.2,1,1.05,{rx:1.5}],['trashbag',-20.0,.05,-13.4,2,1.25],['storcart',-19.6,.05,9.6,1.6,1],['aircon',19.8,.3,-13.2,1.8,1.15,{rx:-1.4}],['ladder',-19.4,.4,14.6,1.5,1.5,{rx:1.45}],['sledge',2.6,.3,-17.6,1,1,{rx:1.4,g:.4}],['machete',-1.4,.3,-20.4,2,1,{rx:1.5,g:1}],['extinguisher',7.2,.2,-23.4,1,1.1,{rz:1.5}],['jerrycan',-6.0,.05,-24.6,1,1.1],['woodcrate',-8.4,.05,-22.6,.8,1.15,{g:.3}],['can',-7.8,.05,12.4,0,1.1],['can',7.0,.05,12.6,0,1.1],['can',-6.9,.1,-12.8,1,1.1,{rz:1.5}],['chair',6.6,.05,13.0,2.6,1],['stool',8.0,.05,13.4,1,1],['chair',-6.6,.05,-13.2,.4,1]])}
 return {hang,spot,cell,extractor,plates,breach,tools,screen,cooler,bottle,cabinets,eye,flue,fire,barrier}
}
