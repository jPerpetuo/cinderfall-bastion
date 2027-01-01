// The rooms a level is put together from. Six trades, five rooms of each. A room is written around its own
// middle, and maze.js turns it, mirrors it and hangs it on the next one, so nothing in here knows where it
// will stand. There are no doors either: wherever a wall has level, empty floor in front of it, one can open.
//
// decks  x0, x1, z0, z1 and the height of a raised floor. Overlapping ones: the highest counts.
// ramps  x0, x1, z0, z1, the side they climb to (E +x, W -x, S +z, N -z), and the two heights. Rise .4 a metre.
// things what stands there and stops a body. They are put on whatever floor lies below them.
// lamps  x, z, power, tone, fault. Hung from the ceiling.
// water  x0, x1, z0, z1 and the height of its surface.
const STORE=1,QUARTERS=2,HALL=3,NEST=4,CISTERN=5,MESS=6;
export {STORE,QUARTERS,HALL,NEST,CISTERN,MESS};
export const THEMES=['yard','store','quarters','hall','nest','cistern','mess'];
// Half the width, half the depth and the height of each thing. 99 reaches the ceiling.
const kind=(type,w,d,top)=>(x,z,turn=0,f=1)=>turn?[type,x,z,d,w*f,top]:[type,x,z,w*f,d,top];
const rack=kind('rack',2.35,.42,2.2),pile=kind('pile',1.2,.95,1.3),stack=kind('pile',1.65,1.4,2.5),drums=kind('drums',1,.95,1.2),barrier=kind('barrier',1.6,.34,.86),
 bunk=kind('bunk',1,.5,.7),locker=kind('locker',1.6,.34,2),seat=kind('seat',.45,.6,1.25),desk=kind('desk',1,.62,.8),bench=kind('bench',2.2,.7,.95),
 gear=kind('gear',2.15,1.77,2.45),belt=kind('belt',1.78,2.29,3.35),mound=kind('mound',1.5,1.5,1.35),pier=kind('pier',.75,.75,99),part=kind('part',1,.15,99),
 table=kind('table',2.3,.42,.78),flipped=kind('flipped',1.5,.34,1.1),range=kind('range',2.2,.52,.95),fridge=kind('fridge',1.7,.6,2.05),counter=kind('counter',2.4,.36,1.02),fire=kind('fire',.32,.32,.9);

export const SUITES=[
 // ---- Store ------------------------------------------------------------------------------------------
 {id:'aisles',k:STORE,hx:13,hz:10,head:8.2,
  things:[rack(-6.6,-4.4),rack(0,-4.4),rack(6.6,-4.4),rack(-7.4,.2),pile(-2.4,.2),rack(3.6,.2),rack(-4,4.6),rack(2,4.6),barrier(8.6,3.6,1)],
  lamps:[[-7,-2.2,640,'e6dcc0',0],[5.4,2.4,520,'cfd9cc',1],[-1,7.4,360,'e2d6b6',0]]},
 {id:'dock',k:STORE,hx:14,hz:11,head:8.2,skin:{low:'rebar'},decks:[[-14,14,-11,-5,1.2]],ramps:[[-11,-6,-5,-2,'N',0,1.2],[6,11,-5,-2,'N',0,1.2]],
  things:[pile(-1.6,-7),pile(1.6,-6.8,1),rack(-7.4,3.4),rack(-.6,4.2),pile(6.6,3.4),pile(8.8,.8,1),barrier(-1.6,-.6),drums(-9.4,.4)],
  lamps:[[0,-8,560,'e6dcc0',0],[-7,2,430,'cfd9cc',0],[8,5,520,'e2d6b6',1]]},
 {id:'mezzanine',k:STORE,hx:13,hz:12,head:9,decks:[[-13,-5,-12,12,3.2]],ramps:[[-5,3,7,12,'W',0,3.2]],
  things:[pile(-7,-7.4),rack(-7.2,0,1,.9),barrier(-6.2,4.6,1),rack(1.6,-5.4,1),pile(5.6,-3),pile(6.8,-.4,1),drums(3.4,2.6),barrier(-1.4,-.8)],
  lamps:[[-9,2,430,'e2d6b6',0],[3,-7,640,'e6dcc0',0],[7,5,420,'cfd9cc',1]]},
 {id:'stacks',k:STORE,hx:11,hz:13,head:7.4,skin:{low:'ruin'},
  things:[stack(-4,-7.4),stack(3.6,-7.8,1),stack(-5.6,-1.6,1),stack(1,-2.4),stack(5.8,1),stack(-2.4,3.8,1),stack(3.4,7.4),barrier(-6.2,7.2)],
  lamps:[[-1,-5,560,'e6dcc0',1],[2.6,2.8,520,'e2d6b6',0],[-6,8,360,'cfd9cc',0]]},
 {id:'loading pit',k:STORE,hx:14,hz:12,head:9.6,skin:{low:'moss'},decks:[[-14,-8,-12,12,2.4],[8,14,-12,12,2.4],[-8,8,-12,-6,2.4]],ramps:[[-8,-2,-6,-1,'W',0,2.4],[2,8,2,7,'E',0,2.4]],
  things:[pile(4,-3.4),drums(-4.4,3.4),barrier(0,1.4,1),barrier(-8.6,4,1),barrier(8.6,-3,1),pile(0,-7.6)],
  lamps:[[0,2,760,'e6dcc0',0],[-11,-5,380,'e2d6b6',0],[11,6,420,'cfd9cc',1]]},
 // ---- Quarters ---------------------------------------------------------------------------------------
 {id:'dormitory',k:QUARTERS,hx:13,hz:9,head:5.8,
  things:[bunk(-7.6,-3.6),bunk(-4.2,-3.6),bunk(-.8,-3.6),bunk(2.6,-3.6),bunk(6,-3.6),bunk(-7.6,2.8),bunk(-4.2,2.8),bunk(2.6,2.8),bunk(6,2.8),flipped(-.6,3,1),locker(9,-.4,1)],
  lamps:[[-5.8,-.4,520,'bcd6c4',1],[4.4,-.4,560,'c4d8c4',0]]},
 {id:'ward',k:QUARTERS,hx:12,hz:10,head:6.2,skin:{high:'cream'},decks:[[3,12,-10,10,1.2]],ramps:[[0,3,-3,2,'E',0,1.2]],
  things:[bunk(-7,-5,1),bunk(-7,-1.4,1),bunk(-7,2.2,1),locker(-2.6,-5.4,1),desk(-2.6,5.2),seat(7,-2.6),bunk(6.4,4.8),bunk(6.4,1.6),locker(4.6,-5.6,1)],
  lamps:[[-5,-3,560,'c4d8c4',0],[-4,5.4,360,'b8d2c6',0],[7.4,-1.4,480,'e8dcb4',1]]},
 {id:'cells',k:QUARTERS,hx:16,hz:8,head:5.6,skin:{low:'metro',high:'oxide'},
  things:[part(-8,-5,1,3),part(0,5,1,3),part(8,-5,1,3),bunk(-11.6,3,1),desk(-6.4,-5,1),flipped(4,2.6),seat(12,-3.4),bunk(-2,5.4,1)],
  lamps:[[-11.6,-2.8,420,'c4d8c4',0],[-3.8,1.6,480,'bcd6c4',1],[4.4,-1.6,420,'c4d8c4',0],[12,2.4,380,'e8dcb4',0]]},
 {id:'wash house',k:QUARTERS,hx:11,hz:11,head:5.8,skin:{low:'metro',high:'ward',ground:'tile'},
  things:[part(-7.2,0,0,3.8),part(7.2,0,0,3.8),locker(-5.2,-5.2),bench(4.6,-5.6),bunk(-5.4,5.4),flipped(3.4,4.8),seat(-1,-1.6)],
  lamps:[[-4,-6,520,'bcd6c4',0],[5,5,560,'c4d8c4',1],[0,0,300,'e8dcb4',0]]},
 {id:'stairwell',k:QUARTERS,hx:10,hz:12,head:9.8,skin:{high:'oxide'},decks:[[-10,10,-12,-5,4]],ramps:[[5,10,-5,5,'N',0,4]],
  things:[locker(-3.6,-7.4),barrier(1.4,-6,1),bunk(-3.6,3.4),bunk(-5.6,-.6,1),desk(-.4,-.8),barrier(.6,6.4)],
  lamps:[[-1,-8.6,420,'c4d8c4',0],[-3,2,620,'bcd6c4',1],[5,7.6,380,'e8dcb4',0]]},
 // ---- Machine hall -----------------------------------------------------------------------------------
 {id:'converters',k:HALL,hx:13,hz:13,head:10.4,things:[gear(-5.4,-5.4),gear(5.6,5,1),belt(-5,5.2),bench(5.6,-5.8),barrier(.4,-.6,1)],
  lamps:[[0,-3,756,'e8d3a8',0],[-6,1.4,483,'e2c795',0],[7,0,546,'dcd6bc',1]]},
 {id:'gantry',k:HALL,hx:14,hz:13,head:10.8,skin:{low:'plate'},decks:[[-14,-8,-13,13,4],[-8,14,-13,-7,4]],ramps:[[-8,2,8,13,'W',0,4],[9,14,-7,3,'N',0,4]],
  things:[gear(-1.4,-1.8),belt(4.8,4.4),drums(-5.6,3.4),barrier(-8.6,1,1),barrier(1,-7.6),barrier(-2,5.8)],
  lamps:[[1,1,820,'e8d3a8',0],[-11,-9,380,'e2c795',0],[9,8.6,480,'dcd6bc',1]]},
 {id:'trench',k:HALL,hx:15,hz:12,head:10,skin:{low:'flake',ground:'lattice'},
  decks:[[-15,-12,-12,-4,2.4],[-7,15,-12,-4,2.4],[-12,-7,-12,-10,2.4],[-15,7,4,12,2.4],[12,15,4,12,2.4],[7,12,10,12,2.4]],ramps:[[-12,-7,-10,-4,'N',0,2.4],[7,12,4,10,'S',0,2.4]],
  things:[gear(.6,-6.4),pile(6.6,-5.6),gear(-3.4,6.6),pile(3.2,5.6),barrier(-3,2.3),barrier(4,-2.3)],
  lamps:[[-5,0,620,'e8d3a8',0],[6,-8,420,'e2c795',0],[7,1.6,560,'dcd6bc',1],[-10,8,380,'e8d3a8',0]]},
 {id:'turbines',k:HALL,hx:17,hz:9,head:9.4,things:[belt(-10.4,0),belt(-3.6,0),belt(3.2,0),gear(10.2,0),barrier(-7,5.2,0,.9),barrier(6.8,-5)],
  lamps:[[-7,-5,520,'e8d3a8',0],[0,5,560,'dcd6bc',1],[7,-4.4,483,'e2c795',0],[13.6,4.6,360,'e8d3a8',0]]},
 {id:'terraces',k:HALL,hx:15,hz:12,head:12,skin:{low:'plate',ground:'slab'},decks:[[-15,-9,-12,12,4.8],[-9,3,-12,12,2.4]],ramps:[[-9,-3,-12,-7,'W',2.4,4.8],[3,9,7,12,'W',0,2.4]],
  things:[barrier(-9.6,1,1),gear(-3,1.6),pile(.6,-4.6),barrier(2.2,3.4,1),belt(8.4,-4.4),drums(6.6,2.6)],
  lamps:[[-12,0,420,'e2c795',0],[-3,-4,620,'e8d3a8',0],[8.6,2,640,'dcd6bc',1]]},
 // ---- Nest -------------------------------------------------------------------------------------------
 {id:'brood',k:NEST,hx:12,hz:11,head:7.4,things:[mound(-4.6,-3.8),mound(4.8,3.8),gear(4.4,-4.4,1),mound(-4,4.6)],
  lamps:[[0,0,430,'d6cdb8',1],[-6,0,84,'ff3a1c',2],[6,-.4,60,'ff4a24',2]]},
 {id:'gullet',k:NEST,hx:13,hz:12,head:8.4,skin:{low:'rebar'},decks:[[-13,13,-12,-6,2.4],[-13,-8,-6,12,2.4]],ramps:[[2,7,-6,0,'N',0,2.4]],
  things:[mound(-2.6,2),mound(4.8,5.6),mound(-1.8,-10.3),barrier(-8.6,2,1),mound(9.4,-1.4)],
  lamps:[[-3,-8,360,'cdd0c4',0],[3,3,430,'d6cdb8',1],[0,5.6,84,'ff3a1c',2],[-10,5,44,'ff4420',2]]},
 {id:'shelf',k:NEST,hx:11,hz:13,head:7.8,skin:{low:'ruin'},decks:[[-11,11,3,13,1.6]],ramps:[[-7,-2,-1,3,'S',0,1.6]],
  things:[mound(4.4,-5.4),mound(-5,-6.4),mound(4.6,6.8),mound(1.6,-.6)],
  lamps:[[-1,-7,400,'d6cdb8',0],[0,8,360,'cdd0c4',1],[6,-2,84,'ff3a1c',2]]},
 {id:'intestine',k:NEST,hx:16,hz:8,head:6.8,skin:{low:'moss'},things:[mound(-8.4,-2.6),mound(-1.6,2.4),mound(5.6,-2.4),mound(10.6,2.8)],
  lamps:[[-5,0,380,'d6cdb8',1],[8,0,360,'cdd0c4',0],[-12,2,60,'ff4a24',2],[2,-3,84,'ff3a1c',2]]},
 {id:'larder',k:NEST,hx:12,hz:12,head:10,decks:[[-12,-6,-12,12,4]],ramps:[[-6,4,7,12,'W',0,4]],
  things:[mound(1.4,-4.4),mound(6,1.4),gear(-1.6,1.8,1),barrier(-6.6,-3,1),mound(6.4,-7)],
  lamps:[[-9,0,340,'cdd0c4',0],[3,-1,460,'d6cdb8',1],[2.6,4.6,84,'ff3a1c',2],[5,-4,50,'ff4420',2]]},
 // ---- Cistern ----------------------------------------------------------------------------------------
 {id:'basin',k:CISTERN,hx:13,hz:12,head:9.2,decks:[[-13,-8,-12,12,.56],[8,13,-12,12,.56],[-8,8,-12,-7,.56],[-8,8,7,12,.56],[-8,-7,-7,7,.28],[7,8,-7,7,.28],[-7,7,-7,-6,.28],[-7,7,6,7,.28]],water:[[-7,7,-6,6,.16]],
  things:[pier(-3.6,-3),pier(3.6,-3),pier(-3.6,3),pier(3.6,3)],lamps:[[0,0,1100,'c8dcd4',0],[10,-8,420,'c6dacc',0],[-10,9,360,'d8d2b4',1]]},
 {id:'causeway',k:CISTERN,hx:14,hz:11,head:8.6,skin:{low:'moss'},decks:[[-14,14,-3,3,1.2],[-3,3,-11,-3,1.2],[-3,3,3,11,1.2]],ramps:[[3,6,4,9,'W',0,1.2],[-6,-3,-9,-4,'E',0,1.2],[3,6,-9,-4,'W',0,1.2],[-6,-3,4,9,'E',0,1.2]],water:[[-14,14,-11,11,.14]],
  things:[pier(-8.6,-6.4),pier(8.6,6.4),pier(-8.6,6.4),pier(8.6,-6.4)],lamps:[[0,0,900,'c8dcd4',0],[-10,6,420,'c6dacc',1],[10,-6,480,'c6dacc',0]]},
 {id:'sluice',k:CISTERN,hx:9,hz:17,head:11,decks:[[-9,9,-17,-9,4.8],[-9,9,-9,4,2.4]],ramps:[[-9,-4,-9,-3,'N',2.4,4.8],[4,9,4,10,'N',0,2.4]],water:[[-9,9,4,17,.14]],
  things:[pier(2.4,-2.4),pier(-2.6,9),barrier(2,-10,0,.8),barrier(-2.4,2.6)],lamps:[[0,-13,460,'c6dacc',0],[2,-4.6,620,'c8dcd4',0],[-2,12,620,'c8dcd4',1]]},
 {id:'well',k:CISTERN,hx:12,hz:12,head:13,skin:{low:'vault'},decks:[[-12,12,-12,-6,6.4],[7,12,-6,12,3.2]],ramps:[[7,12,-6,2,'N',3.2,6.4],[-1,7,7,12,'E',0,3.2]],water:[[-8,3,-3,5,.14]],
  things:[pier(-4,-1),barrier(0,-6.8),pile(3.6,-3.4),barrier(-5.6,7.2,1)],lamps:[[-2,-9,420,'c6dacc',0],[-3,2,1000,'c8dcd4',0],[9.4,6,360,'d8d2b4',1]]},
 {id:'vaults',k:CISTERN,hx:16,hz:10,head:7.4,things:[pier(-9.6,-4),pier(-3.2,-4),pier(3.2,-4),pier(9.6,-4),pier(-9.6,4),pier(-3.2,4),pier(3.2,4),pier(9.6,4)],water:[[-16,16,-10,10,.14]],
  lamps:[[-6.4,0,620,'c8dcd4',0],[6.4,0,620,'c8dcd4',1],[0,7.4,360,'d8d2b4',0]]},
 // ---- Mess -------------------------------------------------------------------------------------------
 {id:'canteen',k:MESS,hx:13,hz:10,head:5,things:[table(-6.6,-4.2),table(0,-4.2),table(6.6,-4.2),table(-6.6,.4),table(6.6,.4),flipped(.4,1,1),table(-3,5),table(4,5)],
  lamps:[[-5,-1.8,420,'dfe6df',0],[5,-1.8,380,'dfe6df',1],[0,6.8,300,'e6cfa2',0]]},
 {id:'galley',k:MESS,hx:13,hz:10,head:5,skin:{low:'metro'},things:[part(-9.6,-1,0,3.4),counter(-1,-1,0,1.9),part(10.4,-1,0,2.6),range(-4.6,-5.2),range(1.6,-5.2),fridge(10.6,-5.2),table(-5,4.2),table(2.6,4.2),flipped(8.6,3.4,1)],
  lamps:[[-3,-3.2,420,'dfe6df',0],[5,-3.2,300,'dfe6df',0],[-2,3,360,'e6cfa2',1]]},
 {id:'two floors',k:MESS,hx:12,hz:11,head:6.2,decks:[[2,12,-11,11,1.2]],ramps:[[-1,2,-2,3,'E',0,1.2]],things:[table(-6.4,-5),table(-6.4,-.6),table(6.6,-4.6),table(6.6,-.4),table(6.6,4.4),counter(-5.4,5),barrier(-1.4,-5.4,1)],
  lamps:[[-6,-2.6,420,'dfe6df',0],[6.6,-2.4,360,'e6cfa2',0],[3,6,340,'dfe6df',1]]},
 {id:'cold store',k:MESS,hx:10,hz:12,head:5,skin:{low:'metro',high:'metro'},things:[fridge(-3.6,-6.4),fridge(3.6,-6.4),fridge(-3.6,-1.4),fridge(3.6,-1.4),fridge(-3.6,3.8),counter(3.4,3.8,0,.8),pile(-.2,7)],
  lamps:[[0,-4,380,'dfe6df',1],[0,1.2,420,'dfe6df',0],[5,7.4,260,'c6dacc',0]]},
 {id:'cellar',k:MESS,hx:13,hz:10,head:7.4,skin:{low:'brick',high:'cream'},decks:[[-13,-5,-10,10,2.4]],ramps:[[-5,1,5,10,'W',0,2.4]],things:[table(-8.4,-3.4,1),table(-8.4,2.4,1,.8),range(3,-4.6),range(3,-.6),counter(7.8,3.6,1),pile(-1.6,-3),barrier(3.4,5.4)],
  lamps:[[-9,0,380,'e6cfa2',0],[2.6,-2.6,460,'dfe6df',0],[7.6,6.4,320,'dfe6df',1]]}
];
