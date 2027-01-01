// The rooms a level is put together from. Six trades, six rooms of each, the last of every trade a large one on
// two floors. A room is written around its own middle, and maze.js turns it, mirrors it and hangs it on the next
// one, so nothing in here knows where it will stand. There are no doors either: wherever a wall has level, empty
// floor in front of it, one can open.
//
// decks  x0, x1, z0, z1 and the height of a raised floor. Overlapping ones: the highest counts.
// ramps  x0, x1, z0, z1, the side they climb to (E +x, W -x, S +z, N -z), and the two heights. Rise .4 a metre.
// things what stands there. They are put on whatever floor lies below them. Those in FREE are not fixed to it.
// bulk   x0, x1, z0, z1 of solid masonry up to the ceiling. It takes a corner or a bay out of the rectangle.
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

// Furniture one can push about. The rest stands where it stands until something blows up beside it.
export const FREE=new Set(['table','flipped','bunk','desk']);

export const SUITES=[
 // ---- Store ------------------------------------------------------------------------------------------
 {id:'aisles',k:STORE,hx:16,hz:12,head:8.2,
  things:[rack(-9,-5.6),rack(-3.6,-5.6),rack(8,-5.6),rack(-6,.2),rack(5,.2),rack(-9.4,6),pile(3.6,6)],
  lamps:[[-7,-2.6,640,'e6dcc0',0],[7,3,560,'cfd9cc',1],[-2,8.6,420,'e2d6b6',0]]},
 {id:'dock',k:STORE,hx:17,hz:13,head:8.6,skin:{low:'rebar'},bulk:[[8,17,5,13]],decks:[[-17,17,-13,-6,1.2]],ramps:[[-13,-8,-6,-3,'N',0,1.2],[5,10,-6,-3,'N',0,1.2]],
  things:[pile(-3,-9.4),pile(15.2,-11.2,1),rack(-9.6,3.4),rack(0,3.6),drums(-13.4,8.6),pile(2.4,9)],
  lamps:[[-4,-8.6,600,'e6dcc0',0],[-8,6.6,520,'cfd9cc',0],[11,0,520,'e2d6b6',1],[3,6.4,420,'e6dcc0',0]]},
 {id:'mezzanine',k:STORE,hx:13,hz:12,head:9,decks:[[-13,-5,-12,12,3.2]],ramps:[[-5,3,7,12,'W',0,3.2]],
  things:[pile(-9.4,-7.4),barrier(-6.2,3.8,1),rack(1.6,-5.4,1),pile(6.8,-1),drums(3.4,2.8)],
  lamps:[[-9,2,430,'e2d6b6',0],[3,-7,640,'e6dcc0',0],[7,5,420,'cfd9cc',1]]},
 {id:'stacks',k:STORE,hx:15,hz:15,head:7.4,skin:{low:'ruin'},
  things:[stack(-7,-7.6),stack(5,-8,1),stack(-8.6,1.4,1),stack(.6,-1),stack(8.8,2),stack(-2,8,1)],
  lamps:[[-1,-5,600,'e6dcc0',1],[4.6,3.8,560,'e2d6b6',0],[-7.6,8.6,420,'cfd9cc',0]]},
 {id:'loading pit',k:STORE,hx:16,hz:13,head:9.6,skin:{low:'moss'},decks:[[-16,-9,-13,13,2.4],[9,16,-13,13,2.4],[-9,9,-13,-7,2.4]],ramps:[[-9,-3,-7,-2,'W',0,2.4],[3,9,2,7,'E',0,2.4]],
  things:[pile(4.6,-3.4),drums(-5,4.4),barrier(-9.6,4,1),barrier(9.6,-3,1),pile(0,-10)],
  lamps:[[0,2,820,'e6dcc0',0],[-12.5,-5,420,'e2d6b6',0],[12.5,6,460,'cfd9cc',1]]},
 {id:'depot',k:STORE,hx:21,hz:16,head:10.4,skin:{low:'wall'},bulk:[[13,21,8,16]],decks:[[-21,-10,-16,16,4],[-10,21,-16,-9,4]],ramps:[[-10,0,10,16,'W',0,4],[14,20,-9,1,'N',0,4]],
  things:[rack(-15.6,-5,1),pile(-15.6,5),pile(2,-12.6),barrier(-10.6,-3,1),barrier(7.4,-9.6),rack(-3.6,-2.8),rack(5.4,-2.8),stack(4.6,5.4),pile(-4.4,4.4,1)],
  lamps:[[-15.6,0,520,'e2d6b6',0],[6,-12.5,480,'e6dcc0',0],[-3,1,760,'e6dcc0',0],[9,1.6,640,'cfd9cc',1],[5,11,460,'e2d6b6',0]]},
 // ---- Quarters ---------------------------------------------------------------------------------------
 {id:'dormitory',k:QUARTERS,hx:15,hz:10,head:5.8,
  things:[bunk(-9.4,-4.4),bunk(-5.8,-4.4),bunk(-2.2,-4.4),bunk(5,-4.4),bunk(-9.4,3.8),bunk(-5.8,3.8),bunk(3.4,3.8),flipped(8,2.4,1),locker(10.4,-2,1)],
  lamps:[[-6.8,-.4,520,'bcd6c4',1],[4.8,-.4,560,'c4d8c4',0]]},
 {id:'ward',k:QUARTERS,hx:14,hz:11,head:6.2,skin:{high:'cream'},decks:[[4,14,-11,11,1.2]],ramps:[[1,4,-3,2,'E',0,1.2]],
  things:[bunk(-8.6,-5.4,1),bunk(-8.6,-1,1),bunk(-8.6,3.6,1),locker(-2.6,-6,1),desk(-2.6,6),seat(8.6,-3.4),bunk(8,5.6)],
  lamps:[[-5.4,-3,560,'c4d8c4',0],[-4.6,6,420,'b8d2c6',0],[9,0,520,'e8dcb4',1]]},
 {id:'cells',k:QUARTERS,hx:18,hz:10,head:5.6,skin:{low:'metro',high:'oxide'},
  things:[part(-9,-6.5,1,3.5),part(0,6.5,1,3.5),part(9,-6.5,1,3.5),bunk(-13,3.6,1),desk(-4.6,-6,1),flipped(4.6,3.4),seat(13.6,-4),bunk(-4,6.4,1)],
  lamps:[[-13,-3.4,460,'c4d8c4',0],[-4.4,1,520,'bcd6c4',1],[4.6,-2,460,'c4d8c4',0],[13.4,3,420,'e8dcb4',0]]},
 {id:'wash house',k:QUARTERS,hx:14,hz:13,head:5.8,skin:{low:'metro',high:'ward',ground:'tile'},bulk:[[-14,-7,-13,-7],[7,14,7,13]],
  things:[part(-3,-4,1,3),part(3,4,1,3),locker(-8.4,1.4),bench(8,-2.4,1),bunk(-7.4,7.6),flipped(.6,-8)],
  lamps:[[1.6,-8,520,'bcd6c4',0],[-6.4,4.6,560,'c4d8c4',1],[7,1.6,460,'e8dcb4',0]]},
 {id:'stairwell',k:QUARTERS,hx:11,hz:13,head:9.8,skin:{high:'oxide'},decks:[[-11,11,-13,-6,4]],ramps:[[6,11,-6,4,'N',0,4]],
  things:[locker(-5,-8.6),barrier(.8,-6.6),bunk(-4.4,5),desk(-1.6,-1.4)],
  lamps:[[-1,-9.6,460,'c4d8c4',0],[-3,2,640,'bcd6c4',1],[6,8.6,420,'e8dcb4',0]]},
 {id:'infirmary',k:QUARTERS,hx:20,hz:16,head:8.4,skin:{high:'ward'},bulk:[[6,20,4,16]],decks:[[-20,6,4,16,3.2]],ramps:[[-4,1,-4,4,'S',0,3.2]],
  things:[bunk(-14,-9.6),bunk(-10,-9.6),bunk(-6,-9.6),bunk(-14,-4),locker(-9,-3.4,1),part(4.4,-12,1,4),seat(11,-9),bunk(14.6,-4,1),desk(8.8,-2.4),bunk(-13.6,10),bunk(-9.6,10),locker(-15.4,7.6,1),flipped(.6,10.4,1)],
  lamps:[[-11,-7,560,'c4d8c4',0],[-1.6,-9.6,480,'bcd6c4',0],[11.6,-6,600,'e8dcb4',1],[-11,10,560,'b8d2c6',0],[1.4,8,420,'c4d8c4',0]]},
 // ---- Machine hall -----------------------------------------------------------------------------------
 {id:'converters',k:HALL,hx:16,hz:15,head:10.4,things:[gear(-7,-6.6),gear(7,6.4,1),belt(-7,6.4),bench(7,-7)],
  lamps:[[0,-3,840,'e8d3a8',0],[-8,1,540,'e2c795',0],[8,0,600,'dcd6bc',1]]},
 {id:'gantry',k:HALL,hx:15,hz:14,head:10.8,skin:{low:'plate'},decks:[[-15,-8,-14,14,4],[-8,15,-14,-7,4]],ramps:[[-8,2,9,14,'W',0,4],[10,15,-7,3,'N',0,4]],
  things:[gear(-1,-1.6),belt(4,5),drums(-5,4),barrier(-8.6,0,1)],
  lamps:[[1,2,860,'e8d3a8',0],[-11.5,-9,420,'e2c795',0],[9,8.6,520,'dcd6bc',1]]},
 {id:'trench',k:HALL,hx:16,hz:13,head:10,skin:{low:'flake',ground:'lattice'},
  decks:[[-16,-12,-13,-4,2.4],[-7,16,-13,-4,2.4],[-12,-7,-13,-10,2.4],[-16,7,4,13,2.4],[12,16,4,13,2.4],[7,12,10,13,2.4]],ramps:[[-12,-7,-10,-4,'N',0,2.4],[7,12,4,10,'S',0,2.4]],
  things:[gear(1,-7),pile(8.6,-6.4),gear(-4,7.4),pile(3,6.4)],
  lamps:[[-5,0,680,'e8d3a8',0],[6,-9,460,'e2c795',0],[8,1.6,600,'dcd6bc',1],[-11,8.6,420,'e8d3a8',0]]},
 {id:'turbines',k:HALL,hx:20,hz:11,head:9.4,things:[belt(-12.4,0),belt(-4.2,0),belt(4,0),gear(12.4,0)],
  lamps:[[-8.3,-6,560,'e8d3a8',0],[0,6,600,'dcd6bc',1],[8.2,-5.4,520,'e2c795',0],[16,5,420,'e8d3a8',0]]},
 {id:'terraces',k:HALL,hx:18,hz:14,head:12,skin:{low:'plate',ground:'slab'},decks:[[-18,-11,-14,14,4.8],[-11,2,-14,14,2.4]],ramps:[[-11,-5,-14,-9,'W',2.4,4.8],[2,8,9,14,'W',0,2.4]],
  things:[barrier(-11.6,1,1),gear(-4.4,2),pile(-.6,-6),belt(10.4,-5),drums(8,3)],
  lamps:[[-14.5,0,480,'e2c795',0],[-4,-4,660,'e8d3a8',0],[10,2,700,'dcd6bc',1],[-3,9,420,'e8d3a8',0]]},
 {id:'casting floor',k:HALL,hx:22,hz:17,head:12.6,skin:{low:'flake'},bulk:[[-22,-13,8,17]],decks:[[-22,22,-17,-9,4.8],[14,22,-9,17,4.8]],ramps:[[-21,-15,-9,3,'N',0,4.8],[2,14,11,17,'E',0,4.8]],
  things:[gear(-6.4,-2.4),gear(5.6,-1.6,1),belt(-5,7.4),bench(6.6,5.6),pile(-8,-13.4),pile(6,-13),barrier(14.6,-1,1),drums(18.4,6)],
  lamps:[[0,1.6,980,'e8d3a8',0],[-13,-3,620,'e2c795',0],[-4,-13,520,'dcd6bc',0],[18,0,520,'e8d3a8',1],[3,9,620,'e2c795',0]]},
 // ---- Nest -------------------------------------------------------------------------------------------
 {id:'brood',k:NEST,hx:14,hz:13,head:7.4,things:[mound(-5.6,-4.6),mound(5.8,4.6),gear(5.6,-5.4,1),mound(-4.6,5.6)],
  lamps:[[0,0,500,'d6cdb8',1],[-7,0,84,'ff3a1c',2],[7.4,-.4,60,'ff4a24',2]]},
 {id:'gullet',k:NEST,hx:14,hz:13,head:8.4,skin:{low:'rebar'},decks:[[-14,14,-13,-6,2.4],[-14,-8,-6,13,2.4]],ramps:[[2,7,-6,0,'N',0,2.4]],
  things:[mound(-2.4,2.4),mound(5.4,6.4),mound(-1.8,-11.3),mound(10.4,-1.4)],
  lamps:[[-3,-8.6,420,'cdd0c4',0],[3,3.6,500,'d6cdb8',1],[0,6.6,84,'ff3a1c',2],[-11,5,44,'ff4420',2]]},
 {id:'shelf',k:NEST,hx:12,hz:14,head:7.8,skin:{low:'ruin'},decks:[[-12,12,3,14,1.6]],ramps:[[-7,-2,-1,3,'S',0,1.6]],
  things:[mound(5,-6),mound(-5.4,-7),mound(5,7.6)],
  lamps:[[-1,-7,460,'d6cdb8',0],[-1,8.6,420,'cdd0c4',1],[6,-2,84,'ff3a1c',2]]},
 {id:'intestine',k:NEST,hx:19,hz:12,head:6.8,skin:{low:'moss'},bulk:[[-9,-3,-12,-1],[4,10,1,12]],things:[mound(-14.6,-6.4),mound(-6,8.6),mound(.6,-7.6),mound(14.4,5.4),mound(7.4,-8.6)],
  lamps:[[-13.4,3,440,'d6cdb8',1],[.6,4,420,'cdd0c4',0],[13.6,-3.4,440,'cdd0c4',0],[-6,4,60,'ff4a24',2],[6.6,-4,84,'ff3a1c',2]]},
 {id:'larder',k:NEST,hx:13,hz:13,head:10,decks:[[-13,-6,-13,13,4]],ramps:[[-6,4,8,13,'W',0,4]],
  things:[mound(1.4,-5.4),mound(7,1.6),gear(-1.4,2.2,1),mound(7.4,-8)],
  lamps:[[-9.5,0,420,'cdd0c4',0],[3,-1,540,'d6cdb8',1],[2.6,5.4,84,'ff3a1c',2],[5,-4,50,'ff4420',2]]},
 {id:'womb',k:NEST,hx:20,hz:16,head:10.6,skin:{low:'ruin'},bulk:[[11,20,7,16]],decks:[[-20,-10,-16,16,3.2],[-10,20,-16,-8,3.2]],ramps:[[-10,-2,9,15,'W',0,3.2],[13,19,-8,0,'N',0,3.2]],
  things:[mound(-15,-3),mound(2,-12.4),mound(-3.6,-2),mound(5.4,3.4),mound(2,11.4),mound(-15.4,9.6)],
  lamps:[[1,1,700,'d6cdb8',1],[-15,3.4,460,'cdd0c4',0],[9,-12,460,'cdd0c4',0],[7,8.6,84,'ff3a1c',2],[-5,4,84,'ff3a1c',2]]},
 // ---- Cistern ----------------------------------------------------------------------------------------
 {id:'basin',k:CISTERN,hx:14,hz:13,head:9.2,decks:[[-14,-8,-13,13,.56],[8,14,-13,13,.56],[-8,8,-13,-7,.56],[-8,8,7,13,.56],[-8,-7,-7,7,.28],[7,8,-7,7,.28],[-7,7,-7,-6,.28],[-7,7,6,7,.28]],water:[[-7,7,-6,6,.16]],
  things:[pier(-3.6,-3),pier(3.6,-3),pier(-3.6,3),pier(3.6,3)],lamps:[[0,0,1100,'c8dcd4',0],[10,-9,480,'c6dacc',0],[-10,10,420,'d8d2b4',1]]},
 {id:'causeway',k:CISTERN,hx:15,hz:12,head:8.6,skin:{low:'moss'},decks:[[-15,15,-3,3,1.2],[-3,3,-12,-3,1.2],[-3,3,3,12,1.2]],ramps:[[3,6,4,9,'W',0,1.2],[-6,-3,-9,-4,'E',0,1.2],[3,6,-9,-4,'W',0,1.2],[-6,-3,4,9,'E',0,1.2]],water:[[-15,15,-12,12,.14]],
  things:[pier(-9.4,-7),pier(9.4,7),pier(-9.4,7),pier(9.4,-7)],lamps:[[0,0,960,'c8dcd4',0],[-10,4.6,480,'c6dacc',1],[10,-4.6,540,'c6dacc',0]]},
 {id:'sluice',k:CISTERN,hx:10,hz:17,head:11,decks:[[-10,10,-17,-9,4.8],[-10,10,-9,4,2.4]],ramps:[[-10,-5,-9,-3,'N',2.4,4.8],[5,10,4,10,'N',0,2.4]],water:[[-10,10,4,17,.14]],
  things:[pier(2.8,-2.4),pier(-3,9.6),barrier(-.6,3.2)],lamps:[[0,-13,520,'c6dacc',0],[2,-5,660,'c8dcd4',0],[-2,13,660,'c8dcd4',1]]},
 {id:'well',k:CISTERN,hx:13,hz:13,head:13,skin:{low:'vault'},decks:[[-13,13,-13,-6,6.4],[8,13,-6,13,3.2]],ramps:[[8,13,-6,2,'N',3.2,6.4],[0,8,8,13,'E',0,3.2]],water:[[-8,3,-3,5,.14]],
  things:[pier(-4,-1),pile(4.6,-3.4),barrier(-1,-6.8)],lamps:[[-2,-9.6,480,'c6dacc',0],[-3,2,1060,'c8dcd4',0],[10.4,7,420,'d8d2b4',1]]},
 {id:'vaults',k:CISTERN,hx:19,hz:12,head:7.8,things:[pier(-10,-4.6),pier(0,-4.6),pier(10,-4.6),pier(-10,4.6),pier(0,4.6),pier(10,4.6)],water:[[-19,19,-12,12,.14]],
  lamps:[[-10,0,700,'c8dcd4',0],[5,0,700,'c8dcd4',1],[0,9.4,420,'d8d2b4',0],[14.6,-6,420,'c6dacc',0]]},
 {id:'reservoir',k:CISTERN,hx:21,hz:16,head:12,skin:{low:'vault'},bulk:[[12,21,7,16]],decks:[[-21,21,-16,-9,2.4],[-21,-13,-9,16,2.4]],ramps:[[-13,-7,10,15,'W',0,2.4],[13,19,-9,-3,'N',0,2.4]],water:[[-13,21,-9,16,.14]],
  things:[pier(-6,-3.4),pier(4.6,-3.4),pier(-6,4.8),pier(4.6,4.8),barrier(-13.6,-2,1),drums(-3,-13)],lamps:[[-.6,.6,1200,'c8dcd4',0],[-17,4,480,'c6dacc',0],[8,-12.4,520,'c6dacc',0],[15,1.4,520,'d8d2b4',1],[6,11,460,'c8dcd4',0]]},
 // ---- Mess -------------------------------------------------------------------------------------------
 {id:'canteen',k:MESS,hx:16,hz:12,head:5.6,things:[table(-8.6,-5.4),table(0,-5.4),table(8.6,-5.4),table(-8.6,1),table(8.6,1),flipped(.4,1.4,1),table(-4,6.8),table(5,6.8)],
  lamps:[[-6,-2.2,480,'dfe6df',0],[6,-2.2,440,'dfe6df',1],[0,7.6,380,'e6cfa2',0]]},
 {id:'galley',k:MESS,hx:16,hz:12,head:5.4,skin:{low:'metro'},things:[part(-11.6,-1,0,4.4),counter(-.6,-1,0,1.5),range(-5,-7.2),range(3,-7.2),fridge(12,-7.4),table(-6,5.4),table(3.4,5.4),flipped(10.6,3.6,1)],
  lamps:[[-4,-4.2,480,'dfe6df',0],[6,-4.2,400,'dfe6df',0],[-2,3.6,440,'e6cfa2',1],[10.6,7.4,300,'dfe6df',0]]},
 {id:'two floors',k:MESS,hx:15,hz:12,head:8.4,decks:[[4,15,-12,12,3.2]],ramps:[[-4,4,-2.5,2.5,'E',0,3.2]],things:[table(-8.6,-6.6),table(-8.6,-1),table(9.4,-6),table(9.4,6),counter(-7.4,6.4),barrier(4.6,-6.4,1)],
  lamps:[[-8,-3.6,480,'dfe6df',0],[9.6,-3,440,'e6cfa2',0],[-4,7,420,'dfe6df',1],[9.6,8,360,'dfe6df',0]]},
 {id:'cold store',k:MESS,hx:12,hz:13,head:5.2,skin:{low:'metro',high:'metro'},things:[fridge(-5,-6.8),fridge(5,-6.8),fridge(-5,0),fridge(5,0),counter(5,6.4,0,.8),pile(-4.4,7)],
  lamps:[[0,-4,460,'dfe6df',1],[0,3,500,'dfe6df',0],[6,9.4,320,'c6dacc',0]]},
 {id:'cellar',k:MESS,hx:15,hz:12,head:7.4,skin:{low:'brick',high:'cream'},decks:[[-15,-6,-12,12,2.4]],ramps:[[-6,0,6,11,'W',0,2.4]],things:[table(-10.4,-4.4,1),table(-10.4,3.4,1,.8),range(3.6,-6),counter(9,3.6,1),pile(-1.8,-2.6),barrier(3.6,6)],
  lamps:[[-10.5,0,440,'e6cfa2',0],[2.6,-2.6,540,'dfe6df',0],[8.6,7.6,400,'dfe6df',1]]},
 {id:'refectory',k:MESS,hx:21,hz:15,head:9.4,skin:{high:'cream'},bulk:[[-21,-10,3,15],[10,21,3,15]],decks:[[-10,10,3,15,2.4]],ramps:[[-2.5,2.5,-3,3,'S',0,2.4]],
  things:[table(-14,-9.4),table(-7,-9.4),table(7,-9.4),table(14,-9.4),table(-14,-3),table(14,-3),flipped(-6.4,-2.6,1),counter(0,-11,0,1),table(-5.4,8),table(5.4,8),pile(7.4,12.4)],
  lamps:[[-12,-6,560,'dfe6df',0],[0,-7,560,'e6cfa2',0],[12,-6,560,'dfe6df',1],[-4,9,460,'dfe6df',0],[6,8,420,'e6cfa2',0]]}
];
