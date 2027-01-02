// The closed rooms of the sample. Each has a trade, and each shows what happened to whoever worked there.
import * as T from 'three';
import {agedMetal,chamferBox,share} from 'terrain';
import {castings} from 'architecture';
import {fleshMaterial,carrion} from 'storm';
import {blight} from 'blight';
import {YARD,STORE,QUARTERS,HALL,NEST,CISTERN,MESS,rng,roomAt,slide,shift,inside,drawn,drawnSolids} from 'atlas';
import {makeLoose} from 'loose';
import {device,packer} from 'device';
import {litter} from 'collision';
import {MARK,surface,piece,markMaterial,shadeMaterial,plain,noise3,tube,sheet,bag,weld} from 'props';
const V=T.Vector3,{PI,min,max,abs,asin,atan2,atan,tan,hypot,cos,sin,floor,round,exp}=Math,TAU=2*PI;
const NAMES=['yard','store','quarters','hall','nest','cistern','mess'],SIDES=[[1,0],[-1,0],[0,1],[0,-1]];

import {gore as gore_,drown} from 'blood';
import {dress} from 'dressing';
import {furnish} from 'furnish';
import {builder,forms} from 'masonry';
import {silks,brood,weaver} from 'nest';
export function makeRooms(scene,m,pics,plan,early=()=>{}){
 const R=rng(4517),pick=a=>a[R()*a.length|0],swing=k=>(R()-.5)*2*k,field=noise3(9127);
 // ---- What things are made of -----------------------------------------------------------------
 const mats={};
 // Indoors the same steel has lost its blue, and its rust is old and brown.
 const DULL={dark:0x4d4f50,black:0x26272a,steel:0x8d9091,rust:0x7a5648};
 for(const id of ['black','dark','steel','trim','paint','rust','deck']){mats[id]=agedMetal(m[id],m.field,id==='deck',true);if(DULL[id])mats[id].color.set(DULL[id])}
 // What the walls of a drawn level wear comes in two cuts: for boxes, and for the coats of coats.js.
 const coated={},photo=(id,name,o)=>{mats[id]=surface(m,pics,name,{box:true,...o});if(plan.made)coated[id+'~']=()=>surface(m,pics,name,{box:true,...o,under:null,painted:true})};
 // Pictures with courses or tiles: how many to a picture, and where the first joint lies.
 const COURSES=[0,20,0,-.0023],SQUARES=[10,10,-.0046,.0234],METRO=[33,10,.0157,-.0083],FLAGS=[4,4,.008,.0076];
 // Every room has its own skin. None of the pictures has a hole, a crack or a stain one would know again: what
 // is broken is built in coats.js, and what is stained follows the noise of the world.
 photo('wall','damaged_concrete_floor',{lay:'free',even:.9,span:2.1,tint:0xd4d0c6,grime:1.0,fade:.72,lift:1.25,gain:2.1,gloss:1.05});
 photo('moss','worn_mossy_plasterwall',{lay:'free',even:.55,span:2.2,tint:0xa8ac98,grime:1.15,fade:.35,lift:1.2,gain:1.0});
 photo('rebar','damaged_concrete_floor',{lay:'free',even:.9,span:1.9,tint:0xc6c4be,grime:.95,fade:.85,lift:1.3,gain:1.9});
 photo('pier','damaged_concrete_floor',{lay:'free',even:.85,span:1.8,tint:0xc4bdb0,grime:1.0,fade:.7,lift:1.3,gain:1.75});
 photo('crumb','damaged_concrete_floor',{lay:'free',even:.95,span:1.1,tint:0xd8cfc0,grime:.55,fade:.6,lift:1.5,gain:2.3,gloss:1.15});
 photo('peel','worn_mossy_plasterwall',{lay:'free',even:.6,span:2.0,tint:0xd8caa8,grime:.8,fade:.3,lift:1.2,gain:1.15});
 photo('ruin','worn_mossy_plasterwall',{lay:'free',even:.7,span:2.1,tint:0xcfc4b0,grime:1.0,fade:.45,lift:1.2,gain:1.1});
 photo('slab','damaged_concrete_floor',{lay:'free',even:.6,span:2.4,tint:0xc2c9cb,grime:.8,wet:.30,fade:.66,lift:1.15,gloss:1.18,gain:1.1});
 photo('tile','dirty_tiles',{lay:SQUARES,span:2.7,tint:0xe4d8d0,grime:.7,wet:.24,fade:.80,lift:1.15,under:{name:'damaged_concrete_floor',span:2.4,gone:.24,low:0}});
 photo('tileWall','dirty_tiles',{lay:SQUARES,even:.5,span:1.5,tint:0xf2fff2,grime:.72,fade:.96,lift:1.6,gain:2.5});
 for(const [id,tint,fade,gain] of [['ward',0xb2c6b0,0,1.2],['cream',0xe4d8b6,0,1.25],['oxide',0x7c9683,0,.95]])photo(id,'peeling_painted_wall',{lay:'free',even:.85,span:1.9,tint,grime:.88,fade,lift:1.15,gain});
 photo('glaze','peeling_painted_wall',{lay:'free',even:.95,span:1.3,tint:0xe8e6d8,grime:.95,fade:.2,lift:.55,gain:1.35,gloss:.62,fine:.4});
 photo('metro','long_white_tiles',{lay:METRO,even:.6,span:2.4,tint:0xf0efe6,grime:.8,fade:.3,lift:1.0,gain:1.3,fine:.35});
 photo('brick','red_brick',{lay:COURSES,even:.35,span:1.5,tint:0xc8b4aa,grime:1.0,fade:.34,lift:1.1,gain:1.2});
 photo('vault','red_brick',{lay:COURSES,even:.35,span:1.5,tint:0xaa9a92,grime:1.1,fade:.5,lift:1.1,gain:1.0});
 // Bricks that were built one by one. Only their grain is a picture.
 photo('clay','damaged_concrete_floor',{lay:'free',even:1,span:.9,tint:0xa37766,grime:.95,fade:0,lift:1.5,gain:1.30,gloss:1.2});
 photo('clay2','damaged_concrete_floor',{lay:'free',even:1,span:.8,tint:0x8a746a,grime:.95,fade:.1,lift:1.5,gain:1.15,gloss:1.2});
 photo('ceil','worn_mossy_plasterwall',{lay:'free',even:.6,span:2.0,tint:0xc4beb0,grime:.6,fade:.5,lift:1.1,gain:.95});
 photo('plate','green_metal_rust',{lay:'free',even:.2,span:1.9,tint:0xe0e6dc,grime:1.15,fade:.45,lift:1.3});
 photo('sheet','worn_corrugated_iron',{even:.45,span:1.8,tint:0xd2d6d2,grime:.9,fade:.35,lift:.9,gain:1.2});
 photo('gridiron','metal_grate_rusty',{span:1.25,tint:0xc8c0b8,grime:.8,wet:.28,fade:.82,lift:1.2});
 photo('flake','rusty_metal_04',{lay:'free',even:.3,span:1.8,tint:0xa8a29a,grime:.8,fade:.62,lift:1.0,gain:1.0});
 photo('panel','metal_plate_02',{even:.5,span:2.2,tint:0xc8c2ba,grime:.9,wet:.20,fade:.5,lift:1.2,metal:.6,gain:1.45});
 photo('lattice','rusty_metal_grid',{even:.3,span:2.1,tint:0xc2c8c0,grime:.8,fade:.45,lift:1.3,gain:1.4});
 photo('flag','worn_tile_floor',{lay:FLAGS,even:.3,span:2.8,tint:0xd6d0c4,grime:.7,wet:.26,fade:.6,lift:1.2});
 photo('shutter','rusted_shutter',{span:1.7,tint:0xc8c0b8,grime:.8,fade:.45,lift:1.2,gain:1.5});
 const stuff={
   electric_stove:{tint:0x8c8a82,fade:.4,grime:1.15},wall_clock:{tint:0x9c988c,fade:.4,grime:1.1},security_camera_01:{tint:0x88867e,grime:1.1},metal_tool_chest:{tint:0x8f8580,fade:.45,grime:1},concrete_road_barrier:{tint:0xa8a298,fade:.5,grime:1.1},old_tyre:{tint:0x9a9a9a},
   Barrel_01:{tint:0x8d8580,fade:.5},barrel_03:{tint:0x7d8286,fade:.72},old_military_crate:{tint:0x9c988c,fade:.35},medical_box:{tint:0x9a9a94,fade:.45},
   modular_industrial_pipes_01:{tint:0x8d8a84,fade:.5,span:1},propane_tank:{tint:0x9a8f8a,fade:.5}
 };
 const cube=chamferBox(),plane=new T.PlaneGeometry(1,1),rod=new T.CylinderGeometry(1,1,1,10),bulb=new T.SphereGeometry(1,10,7),pieces=new Map(),skins=new Map();
 const get=name=>{if(!pieces.has(name))pieces.set(name,piece(name));return pieces.get(name)};
 const skinOf=name=>{const {mat}=get(name),lamp=/^(tube|hanglamp|walllamp)/.test(name),key=mat+lamp;if(!skins.has(key))skins.set(key,surface(m,pics,mat,{grime:.8,fade:.4,tint:0xa09c96,...stuff[mat],glow:lamp}));return skins.get(key)};
 const pipeSkin=surface(m,pics,'green_metal_rust',{tint:0x8b8781,grime:1.1,fade:.8,lift:1}),rubber=plain(m,0x0b0b0c,.52,{bump:.0012,name:'Rubber'}),vinyl=plain(m,0x141715,.34,{bump:.0016,name:'Vinyl'});
 const cloth=plain(m,0x3a332a,.94,{bump:.0035,scale:2.2,name:'Cloth'}),copper=plain(m,0x7a3f22,.42,{metal:.8,name:'Copper'}),pit=new T.MeshBasicMaterial({color:0x010101});
 const flesh=fleshMaterial(m,true),hung_=fleshMaterial(m),marks=markMaterial(pics),shade=shadeMaterial(),cast=castings(m),glass=new T.MeshBasicMaterial({color:0xffffff});
 drown(marks);
 // The same brick, wrapped round a vault instead of laid flat on it.
 const vaulted=surface(m,pics,'red_brick',{tint:0xb0a098,grime:1.0,fade:.45,lift:1.0,gain:1.1});
 const loose={pipe:pipeSkin,rubber,vinyl,cloth,copper,flesh,vaulted},shapes=plan.made?{...forms(field),...brood(field)}:{};
 if(plan.made){const s=silks(m,R);mats.silk=loose.silk=s.silk;mats.egg=s.egg;loose.gauze=s.gauze}
 // One small triangle in each kind of skin, so the driver can begin with them while the rooms are still being built.
 if(plan.made){
   const root=new T.Group(),speck=new T.BufferGeometry(),one=()=>new T.BufferAttribute(new Float32Array(9).fill(1),3);for(const id of ['position','normal','color'])speck.setAttribute(id,one());speck.setAttribute('uv',new T.BufferAttribute(new Float32Array(6),2));
   const many=mat=>{const o=new T.InstancedMesh(speck,mat,1);o.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3).fill(1),3);return o};
   loose['wall~']=coated['wall~']();root.add(...Object.values(mats).map(many),many(skinOf('barrel')),many(skinOf('tube')),...Object.values(loose).map(mat=>new T.Mesh(speck,mat)));early(root)
 }

 // ---- Pieces made here: a chair of bent tube, a mess table, a mattress, a pot, a tray --------------
 const iron=plain(m,0x767b74,.46,{metal:.55,bump:.0012,name:'Enamel',paint:true}),own_={};
 {let parts=[];const rail=(pts,r,c=[.32,.33,.33])=>parts.push(tube(pts,r,10,7,()=>c)),slab=(w,h,d,x,y,z,rx,c,bend=0)=>{const g=new T.BoxGeometry(w,h,d,8,1,4).toNonIndexed(),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+bend*(p.getX(i)/w*2)**2);g.computeVertexNormals();g.rotateX(rx);g.translate(x,y,z);const n=p.count;g.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:n*3},(_,i)=>c[i%3]),3));g.setAttribute('iron',new T.Float32BufferAttribute(new Float32Array(n),1));g.setIndex([...Array(n).keys()]);parts.push(g)};
  for(const q of [-1,1]){rail([[q*.21,.012,.23],[q*.20,.24,.215],[q*.19,.45,.20]],.0125);rail([[q*.21,.012,-.25],[q*.20,.24,-.22],[q*.19,.45,-.20],[q*.188,.68,-.235],[q*.185,.88,-.275]],.0125);rail([[q*.19,.445,.20],[q*.19,.445,0],[q*.19,.445,-.20]],.011);rail([[q*.203,.18,.22],[q*.203,.18,0],[q*.203,.18,-.227]],.008)}
  rail([[-.2,.30,.21],[0,.30,.21],[.2,.30,.21]],.008);rail([[-.19,.44,.20],[0,.44,.205],[.19,.44,.20]],.011);rail([[-.19,.44,-.20],[0,.44,-.20],[.19,.44,-.20]],.011);
  slab(.41,.022,.41,0,.462,0,.03,[.30,.12,.075],.012);slab(.375,.022,.20,0,.775,-.248,PI/2+.16,[.30,.12,.075],-.022);
  own_.chair=[weld(parts),iron];
  // Two of these make the long table they once were. Folded sheet on two trestles, its rim rolled under.
  parts=[];const top=[.50,.51,.49],dull=[.24,.25,.24];slab(2.16,.030,.76,0,.745,0,0,top,-.006);for(const q of [-1,1]){rail([[-1.07,.742,q*.38],[0,.740,q*.382],[1.07,.742,q*.38]],.019,top);rail([[q*1.08,.742,-.37],[q*1.082,.742,0],[q*1.08,.742,.37]],.019,top);slab(1.96,.075,.016,0,.695,q*.335,0,dull);
   for(const t of [-1,1]){rail([[q*.80,.72,t*.27],[q*.81,.40,t*.305],[q*.82,.035,t*.34]],.021,dull);slab(.10,.014,.10,q*.82,.008,t*.34,0,dull)}rail([[q*.80,.17,-.31],[q*.80,.17,0],[q*.80,.17,.31]],.015,dull);rail([[q*.80,.70,-.30],[q*.80,.70,0],[q*.80,.70,.30]],.017,dull);rail([[q*.80,.17,0],[q*.60,.45,0],[q*.34,.69,0]],.010,dull)}
  rail([[-.80,.17,0],[0,.165,0],[.80,.17,0]],.013,dull);own_.mess=[weld(parts),iron];
  parts=[];slab(.60,.018,.92,0,0,0,0,[.40,.41,.40],.05);for(const q of [-1,1])rail([[q*.30,.055,-.45],[q*.302,.045,0],[q*.30,.055,.45]],.016,dull);rail([[-.28,.05,.1],[0,.022,.1],[.28,.05,.1]],.012,dull);own_.panel=[weld(parts),iron];
  const linen=plain(m,0x857c6c,.95,{bump:.0035,scale:2.2,name:'Linen',paint:true}),pad=new T.BoxGeometry(1.84,.15,.80,30,3,14),at=pad.attributes.position,tone=[],rough_=noise3(77);for(let i=0;i<at.count;i++){const x=at.getX(i),y=at.getY(i),z=at.getZ(i),e=min(1,(.92-abs(x))*9)*min(1,(.40-abs(z))*9),f=rough_.fbm(x*2.2,y*3,z*2.2+4),g=rough_.fbm(x*1.3+9,1,z*1.3);at.setY(i,y*(.62+.38*Math.sqrt(max(0,e)))+(y>0?.045*(f-.5)-.022*max(0,1-abs(x+.25)*1.6):.02*(f-.5)));const s=max(0,min(1,(g-.5)*6));tone.push(.62-.42*s+.1*f,.60-.47*s+.1*f,.56-.45*s+.08*f)}pad.computeVertexNormals();pad.setAttribute('color',new T.Float32BufferAttribute(tone,3));own_.mattress=[pad,linen];
  const pot=new T.LatheGeometry([[.001,.004],[.15,.004],[.165,.03],[.168,.20],[.178,.205],[.178,.212],[.160,.212],[.158,.04],[.14,.018],[.001,.018]].map(a=>new T.Vector2(...a)),18);pot.setAttribute('color',new T.Float32BufferAttribute(Array(pot.attributes.position.count*3).fill(.62),3));own_.pot=[pot,iron];
  const dish=new T.LatheGeometry([[.001,.002],[.19,.002],[.215,.018],[.222,.018],[.196,-.004],[.001,-.004]].map(a=>new T.Vector2(...a)),4);dish.rotateY(PI/4);dish.scale(1.15,1,.82);dish.translate(0,.014,0);const flat=dish.toNonIndexed();flat.computeVertexNormals();flat.setIndex([...Array(flat.attributes.position.count).keys()]);flat.setAttribute('color',new T.Float32BufferAttribute(Array(flat.attributes.position.count*3).fill(.5),3));own_.tray=[flat,iron]}
 const shapeOf=name=>own_[name]?own_[name][0]:get(name).geometry;
 // ---- Lists per room, turned into meshes at the end ---------------------------------------------
 const lots=new Map(),geos=new Map(),lamps=plan.lamps,fixtures=[],loose_=makeLoose();let own=STORE,base=0,tag='',whole_=null,fallen=0;
 // The rooms are written the size they were first drawn. `warping` is on while one of them is being filled:
 // everything that leaves a hand then moves out past the cuts of the atlas, a long thing that crosses a cut
 // grows by as much, and whatever stands at a machine goes with the machine. `rigid` keeps a group together.
 const was=new Map([...plan.rooms.keys()].map(k=>[k,drawn(k,plan)]));let warping=false,hold=null;
 const here=()=>warping?was.get(own):plan.rooms.get(own),away=(x,z,y=0,u=0,v=0)=>!warping?[0,0]:hold||shift(own,x,z,y-was.get(own).y,u,v);
 const real=fn=>{const w=warping,h=hold;warping=false;hold=null;const out=fn();warping=w;hold=h;return out};
 const rigid=(x,z,fn)=>{if(!warping||hold)return fn();hold=shift(own,x,z);const out=fn();hold=null;return out};
 const moved=([x,y,z])=>{const [u,v]=away(x,z,y);return [x+u,y,z+v]};
 function carry(kind,matrix){
   if(!warping)return matrix;
   const e=matrix.elements,x=e[12],z=e[14],y=e[13]-was.get(own).y,u=(abs(e[0])+abs(e[4])+abs(e[8]))/2,v=(abs(e[2])+abs(e[6])+abs(e[10]))/2;
   if(!hold&&(kind==='box'&&max(u,v)>1.2||kind==='edge')&&!inside(own,x,z,y,u,v)){
     const a=slide(own,x-u,z)[0],b=slide(own,x+u,z)[0],c=slide(own,x,z-v)[1],d=slide(own,x,z+v)[1],f=u>.6?1+(b-a)/(2*u):1,g=v>.6?1+(d-c)/(2*v):1,[p,q]=slide(own,x,z);
     for(const i of [0,4,8]){e[i]*=f;e[i+2]*=g}e[12]+=f!==1?(a+b)/2:p;e[14]+=g!==1?(c+d)/2:q;return matrix
   }
   const [p,q]=hold||shift(own,x,z,y,kind==='box'?u:0,kind==='box'?v:0);e[12]+=p;e[14]+=q;return matrix
 }
 const euler=new T.Euler(0,0,0,'YXZ'),scale=new V(),lay=(x,y,z,rx,ry,rz,w,h,d)=>new T.Matrix4().makeRotationFromEuler(euler.set(rx,ry,rz)).scale(scale.set(w,h,d)).setPosition(x,y,z);
 const add=(kind,id,matrix,color)=>{carry(kind,matrix);const key=own+'|'+kind+'|'+id+'|'+tag,e=[matrix,color];if(!lots.has(key))lots.set(key,[]);lots.get(key).push(e);if(whole_){e.kind=kind;e.id=id;whole_.push(e)}};
 const room=k=>{own=k;base=plan.rooms.get(k).y/8;warping=k!==YARD&&!plan.made;return was.get(k)};
 const called=k=>plan.made?plan.rooms.get(+k).theme+' '+k:NAMES[k];
 let gore=0;
 const box=(id,x,y,z,w,h,d,{ry=0,rx=0,rz=0,k=1,g=gore}={})=>add('box',id,lay(x,y,z,rx,ry,rz,w,h,d),pics_[id]?[k,base,g]:[k,k,k]);
 const pics_=Object.fromEntries(['wall','peel','pier','slab','tile','tileWall','ward','plate','sheet','gridiron','brick','vault','metro','cream','ceil','oxide','rebar','ruin','flake','panel','lattice','flag','moss','shutter','crumb','glaze','clay','clay2'].map(k=>[k,1]));
 const prop=(name,x,y,z,ry=0,s=1,{rx=0,rz=0,k=.82+.3*R(),g=gore*.8}={})=>add('prop',name,lay(x,y,z,rx,ry,rz,s,s,s),[k,base,g]);
 // The same piece lying on its side: `y` is what it lies on, and its lowest corner is brought down to it.
 const low=new V(),laid=(name,x,y,z,ry,s,o={})=>{const g=get(name).geometry.attributes.position,m=lay(0,0,0,o.rx||0,ry,o.rz||0,s,s,s);let h=1e9;for(let i=0;i<g.count;i+=2){low.fromBufferAttribute(g,i).applyMatrix4(m);if(low.y<h)h=low.y}prop(name,x,y-h-.004,z,ry,s,o)};
 // Something nobody fixed to the floor. It is let go at the given height and lies where it falls.
 const free=(name,x,y,z,ry=0,s=1,{rx=0,rz=0,k=.82+.3*R(),g=gore*.8,host=null}={})=>loose_.add(own,name,shapeOf(name),new V(...moved([x,y+.02,z])),new T.Euler(rx,ry,rz,'YXZ'),s,own_[name]?[k,k*(1-.45*g),k*(1-.5*g)]:[k,base,g],host);
 const cyl=(id,x,y,z,r,long,rx=0,ry=0,rz=0,k=1)=>add('rod',id,lay(x,y,z,rx,ry,rz,r,long,r),[k,k,k]);
 // `face` is 'up', 'down', or the heading of a wall.
 const mark=(id,x,y,z,face,w,h=w,spin=0,power=1,tone=1)=>{
   if(warping){const [a,,b]=moved([x,y,z]);return real(()=>mark(id,a,y,b,face,w,h,spin,power,tone))}
   // Pools belong to the liquid on the floors. The rest is dry and stays a picture.
   const on=plan.rooms.get(own);if(face==='up'&&(id===MARK.pool||id===MARK.spill)&&(abs(y-on.y)<.13||on.level&&abs(y-on.level(x,z))<.13)){gore_.past(own,x,z,w*.30,h*.30,spin,.55+.45*power);return}
   if(id>=MARK.shots&&id<=MARK.rage)tone*=.6;else if(id===MARK.drag||id===MARK.crawl||id===MARK.hands||id===MARK.steps)tone*=.46;else if(id===MARK.wall||id===MARK.spray||id===MARK.brick)tone*=.62;
   const flat=face==='up'||face==='down',a=flat?0:face,q=new T.Matrix4().makeRotationFromEuler(flat?euler.set(face==='up'?-PI/2:PI/2,spin,0,'YXZ'):euler.set(0,a,spin,'YXZ')),e=.008+.004*R();
   euler.order='YXZ';q.scale(scale.set(w,h,1)).setPosition(x+(flat?0:sin(a)*e),y+(face==='up'?e:face==='down'?-e:0),z+(flat?0:cos(a)*e));add('mark','m',q,[id/16+.001,power,tone])
 };
 const blob=(x,y,z,w,d=w,ry=0)=>add('blob','b',new T.Matrix4().makeRotationFromEuler(euler.set(-PI/2,ry,0)).scale(scale.set(w,d,1)).setPosition(x,y+.006,z),[1,1,1]);
 const geo=(id,g)=>{if(warping){g.computeBoundingBox();const {min:a,max:b}=g.boundingBox,[u,v]=away((a.x+b.x)/2,(a.z+b.z)/2,a.y);g.translate(u,0,v)}const key=own+'|'+id;if(!geos.has(key))geos.set(key,[]);geos.get(key).push(g)};
 const lamp=o=>{const i=lamps.length,[x,,z]=moved([o.x,o.y,o.z]);lamps.push({fault:0,cone:0,reach:15,k:own,...o,x,z});return i};
 const lit=(i,kind,id,matrix)=>{fixtures.push([i,own,kind,id,carry('prop',matrix)])};
 let failing=0;for(const l of cast.lamps){const [x,y,z,tone,power,reach,was,cone]=l,fault=was===2?2:was===1&&!failing++?1:0;own=YARD;lamp({x,y,z,tone,power,reach,fault,cone,cast:1+cast.all.indexOf(l)})}

 // ---- Shell --------------------------------------------------------------------------------------
 // Runs along the inside of a wall. `fn` gets the start and end of each stretch between two doors and a
 // helper that puts a box on it: u along the wall, v above the floor, how far it stands out.
 // A room may hold blocks of solid masonry, `bulk`, that take a corner or a bay out of it. Their faces come after
 // the four walls. The third and fourth number of a stretch say how it ends: 0 at a door, 1 where the wall turns
 // in, -1 where it turns away.
 const hollow=(r,x,z)=>abs(x-r.x)<r.hx&&abs(z-r.z)<r.hz&&!(r.bulk||[]).some(b=>x>b.x0&&x<b.x1&&z>b.z0&&z<b.z1);
 function walls(r,fn){
   const bulk=r.bulk||[],less=(runs,a,b)=>runs.flatMap(([p,q])=>b<=p||a>=q?[[p,q]]:[[p,a],[b,q]]).filter(([p,q])=>q-p>.05);
   for(const [dx,dz] of SIDES){
     const cuts=r.doors.filter(d=>d.across===!!dx&&(dx?d.x-r.x:d.z-r.z)*(dx+dz)>0).sort((a,b)=>dx?a.z-b.z:a.x-b.x),half=dx?r.hz:r.hx,mid=dx?r.z:r.x,yaw=atan2(-dx,-dz);
     const at=(u,out)=>[r.x+dx*(r.hx-out)+(dz?u:0),r.z+dz*(r.hz-out)+(dx?u:0)];
     const on=(id,u,v,wide,high,deep,out=deep/2,o={})=>{const [x,z]=at(u,out);box(id,x,r.y+v,z,dx?deep:wide,high,dx?wide:deep,o)};
     let from=-half;const runs=[];
     for(const d of cuts){const a=(dx?d.z0:d.x0)-mid,b=(dx?d.z1:d.x1)-mid;runs.push([from,a]);from=b}
     runs.push([from,half]);
     let list=runs.filter(([a,b])=>b-a>.05);const doors=new Set(runs.flat().filter(u=>abs(u)!==half));
     for(const b of bulk)if(dx?(dx>0?b.x1>=r.x+r.hx-.01:b.x0<=r.x-r.hx+.01):dz>0?b.z1>=r.z+r.hz-.01:b.z0<=r.z-r.hz+.01)list=less(list,(dx?b.z0:b.x0)-mid,(dx?b.z1:b.x1)-mid);
     fn({runs:list.map(([a,b])=>[a,b,doors.has(a)?0:1,doors.has(b)?0:1]),cuts:cuts.map(d=>({d,a:(dx?d.z0:d.x0)-mid,b:(dx?d.z1:d.x1)-mid})),on,at,yaw,dx,dz,half})
   }
   for(const b of bulk)for(const [dx,dz] of SIDES){
     // `dx`, `dz` point into the masonry, as they do for a wall.
     const e=dx?(dx>0?b.x0:b.x1):dz>0?b.z0:b.z1,mid=dx?r.z:r.x,half=dx?r.hz:r.hx,yaw=atan2(-dx,-dz);if(dx?abs(e-r.x)>r.hx-.01:abs(e-r.z)>r.hz-.01)continue;
     const at=(u,out)=>dx?[e-dx*out,mid+u]:[mid+u,e-dz*out],on=(id,u,v,wide,high,deep,out=deep/2,o={})=>{const [x,z]=at(u,out);box(id,x,r.y+v,z,dx?deep:wide,high,dx?wide:deep,o)};
     let list=[[max(-half,(dx?b.z0:b.x0)-mid),min(half,(dx?b.z1:b.x1)-mid)]];
     for(const o of bulk)if(o!==b){const [x,z]=dx?[e-dx*.05,0]:[0,e-dz*.05];if(dx?x>o.x0&&x<o.x1:z>o.z0&&z<o.z1)list=less(list,(dx?o.z0:o.x0)-mid,(dx?o.z1:o.x1)-mid)}
     fn({runs:list.map(([p,q])=>[p,q,hollow(r,...at(p-.1,.1))?-1:1,hollow(r,...at(q+.1,.1))?-1:1]),cuts:[],on,at,yaw,dx,dz,half,inner:true})
   }
 }
 const strips=(r,sides,high=1.5)=>{for(const s of sides)for(const [a,b] of s.runs){
   const c=(a+b)/2,w=b-a,[x,z]=s.at(c,.012),[p,q]=s.at(c,high/2);
   add('edge','e',new T.Matrix4().makeRotationFromEuler(euler.set(0,s.yaw,0)).scale(scale.set(w,high,1)).setPosition(x,r.y+high/2,z),[1,1,1]);
   add('edge','e',new T.Matrix4().makeRotationFromEuler(euler.set(-PI/2,s.yaw,PI)).scale(scale.set(w,high,1)).setPosition(p,r.y+.01,q),[1,1,1]);
   add('edge','e',new T.Matrix4().makeRotationFromEuler(euler.set(0,s.yaw,PI)).scale(scale.set(w,high*1.5,1)).setPosition(x,r.y+r.head-high*.75,z),[1,1,1])
 }};
 // An I beam as three boxes. Long side along x, or along z when `turned`.
 const beam=(x,y,z,long,turned,id='dark',s=1,k=1)=>{
   const b=(dy,w,h)=>box(id,x,y+dy,z,turned?w:long,h,turned?long:w,{k,g:0});b(0,.07*s,.42*s);b(.215*s,.27*s,.045*s);b(-.215*s,.27*s,.045*s)
 };
 const column=(s,r,u,id='dark',top=r.head,k=1)=>{
   if(id==='none')return;
   if(pics_[id]){s.on(id,u,top/2,.74,top,.34,.17,{k});s.on(id,u,.22,.92,.44,.48,.24,{k:k*.9});s.on(id,u,top-.25,.94,.5,.5,.25,{k:k*.8});s.on('dark',u,1.35,.80,.09,.40,.2,{k:.6});return}
   s.on(id,u,top/2,.30,top,.05,.045,{k});s.on(id,u,top/2,.07,top,.22,.13,{k});s.on(id,u,top/2,.30,top,.05,.245,{k});
   s.on('steel',u,.10,.52,.2,.34,.17,{k:.8});for(const q of [-.19,.19])s.on('trim',u+q,.22,.05,.06,.05,.29,{k:.6})
 };
 // Three rules keep the rooms together. What hangs reaches the ceiling, what runs along a wall is held by
 // it, and the end of a cable is fixed to something.
 const ceiling=()=>{const r=here();return r.y+r.head};
 // The nearest face of the room: which way it lies and how far. Openings do not count.
 function nearest(x,y,z){
   const r=here();let best=[0,1,0,r.y+r.head-y];
   for(const [dx,dz] of SIDES){const d=dx?r.hx-(x-r.x)*dx:r.hz-(z-r.z)*dz;if(d<best[3]&&!r.doors.some(o=>o.across===!!dx&&(dx?o.x-r.x:o.z-r.z)*(dx+dz)>0&&y<o.top+.3&&(dx?z>o.z0-.3&&z<o.z1+.3:x>o.x0-.3&&x<o.x1+.3)))best=[dx,0,dz,d]}
   for(const b of r.bulk||[])for(const [dx,dz] of SIDES){if(dx?z<b.z0||z>b.z1:x<b.x0||x>b.x1)continue;const d=dx?(dx>0?b.x0-x:x-b.x1):dz>0?b.z0-z:z-b.z1;if(d>0&&d<best[3])best=[dx,0,dz,d]}
   return best
 }
 const strap=(x,y,z,w=.03)=>{const t=ceiling()+.03;box('black',x,(y+t)/2,z,w,t-y,w)};
 const ends=new Map(),fixed=p=>{const k=p.join();if(ends.has(k))return ends.get(k);const [dx,dy,dz,d]=nearest(...p),q=d<.62?[p[0]+dx*(d+.01),p[1]+dy*(d+.01),p[2]+dz*(d+.01)]:p;ends.set(k,q);
   // Too far below the ceiling to be fixed to it, too high to stand on anything: it hangs from a strap.
   if(q===p&&ceiling()-p[1]<1.75)strap(p[0],p[1]-.02,p[2],.022);return q};
 const sag=(a,b,drop,r,id='rubber',steps=18)=>{if(warping){const p=moved(a),q=moved(b);return real(()=>sag(p,q,drop,r,id,steps))}a=fixed(a);b=fixed(b);const p=[];for(let i=0;i<=6;i++){const t=i/6;p.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-drop*4*t*(1-t)+swing(.02),a[2]+(b[2]-a[2])*t])}geo(id,tube(p,r,steps,6))};
 // A pipe along a list of corners, with a collar at every joint.
 function pipe(points,r,id='pipe'){
   if(warping){const p=points.map(moved);return real(()=>pipe(p,r,id))}
   for(let i=1;i<points.length;i++){
     const a=new V(...points[i-1]),b=new V(...points[i]),d=b.clone().sub(a),l=d.length();
     geo(id,tube([a,a.clone().lerp(b,.33),a.clone().lerp(b,.66),b],r,2,12));
     const q=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),d.normalize()),'YXZ'),ring=(t,f,h)=>{const c=a.clone().addScaledVector(d,t);cyl('steel',c.x,c.y,c.z,r*f,h,q.x,q.y,q.z,.75)};
     const grip=t=>{const c=a.clone().addScaledVector(d,t),[dx,dy,dz,w]=nearest(c.x,c.y,c.z);if(own===YARD||w<r*.9||w>1.1||abs(d.x*dx+d.y*dy+d.z*dz)>.5)return;const m=w/2+.01,s=max(.045,r*.42);box('dark',c.x+dx*m,c.y+dy*m,c.z+dz*m,dx?w:s,dy?w:s,dz?w:s,{k:.7});const e=w-.012,p=s*3.2;box('dark',c.x+dx*e,c.y+dy*e,c.z+dz*e,dx?.03:p,dy?.03:p,dz?.03:p,{k:.6})};
     for(let t=.35;t<l;t+=2.4){ring(t,1.22,.09);grip(t)}ring(0,1.12,r*2);ring(l,1.12,r*2)
   }
 }
 const torn=(x,y,z,n=5)=>{if(warping){const p=moved([x,y,z]);return real(()=>torn(...p,n))}const e=ends.get([x,y,z].join());if(e)[x,y,z]=e;for(let i=0;i<n;i++){const a=R()*TAU,l=.10+.16*R();geo(i%3?'copper':'rubber',tube([[x,y,z],[x+cos(a)*l*.4,y-l*.5,z+sin(a)*l*.4],[x+cos(a)*l,y-l*(.6+.8*R()),z+sin(a)*l]],.0065,5,4))}};
 // Loose bits: plaster, glass and spent cases. Small, flat, and everywhere people fought.
 // A row of equal pieces. Where a cut pulled it apart, more of them close the gap.
 const row=(n,step,at,put)=>{let last=null;for(let i=0;i<n;i++){const p=moved(at(i)),q=last;last=p;if(q){const l=hypot(p[0]-q[0],p[2]-q[2]),m=round(l/step);for(let j=1;j<m;j++)real(()=>put(q[0]+(p[0]-q[0])*j/m,p[1],q[2]+(p[2]-q[2])*j/m,-1))}real(()=>put(...p,i))}};
 const rubble=(x,z,y,n,wide)=>{if(warping&&!hold)return rigid(x,z,()=>rubble(x,z,y,n,wide));for(let i=0;i<n;i++){const a=R()*TAU,l=wide*R()**.7,s=.03+.15*R()**3;box(R()<.7?'peel':'slab',x+cos(a)*l,y+s*.22,z+sin(a)*l,s*(1+R()),s*.5,s*(.7+R()),{ry:R()*3,rx:swing(.4),rz:swing(.4),g:0,k:.6+.5*R()})}};
 const cases=(x,z,y,n,wide)=>{if(warping&&!hold)return rigid(x,z,()=>cases(x,z,y,n,wide));for(let i=0;i<n;i++){const a=R()*TAU,l=wide*R()**.8;add('rod','brass',lay(x+cos(a)*l,y+.013,z+sin(a)*l,PI/2,R()*TAU,0,.0125,.066,.0125),[1,1,1])}};
 mats.cloth=cloth;mats.brass=new T.MeshStandardMaterial({color:0x7d5a2c,roughness:.42,metalness:.9});

 // Lamps with a body. A hanging tube throws a cone, a wall lamp a plain glow.
 function hung(x,y,z,o={}){
   if(warping&&!hold)return rigid(x,z,()=>hung(x,y,z,o));
   const {ry=0,drop,tilt=0,...rest}=o,i=lamp({x,y:y-.12,z,cone:1.12,power:620,reach:20,tone:'dfe6df',...rest});
   for(const q of [-.55,.55]){const a=x+cos(ry)*q,b=z-sin(ry)*q,low=y+.09+tilt*q;strap(a,low,b,.022)}
   box('steel',x,y+.055,z,1.5,.055,.30,{ry,rz:tilt,k:.7});box('dark',x,y+.10,z,1.36,.07,.16,{ry,rz:tilt});
   for(const q of [-.07,.07])lit(i,'prop','tubecage',lay(x+sin(ry)*q,y+.02,z+cos(ry)*q,PI,ry,-tilt,1.35,1.2,1.2));
   return i
 }
 // `off` is how far the wall already stands out where the lamp goes: a pilaster, a pier.
 function mounted(s,u,v,{off=0,lead=.12,...o}={}){
   if(warping&&!hold){const [x,z]=s.at(u,0);return rigid(x,z,()=>mounted(s,u,v,{off,lead,...o}))}
   const [x,z]=s.at(u,.19+off),i=lamp({x:x+sin(s.yaw)*lead,y:v+plan.rooms.get(own).y,z:z+cos(s.yaw)*lead,power:120,reach:13,tone:'ffbf80',...o}),y=v+plan.rooms.get(own).y;
   const [a,b]=s.at(u,.05+off);box('dark',a,y,b,s.dx?.10:.30,.46,s.dx?.30:.10);prop('sconce',x,y-.19,z,s.yaw,1,{k:.9,g:0});lit(i,'bulb','g',lay(x,y+.02,z,0,0,0,.055,.085,.055));return i
 }

 // The bare room: two bands of wall, floor, ceiling, a dirty foot, and a frame round every opening.
 function shell(r,{low,high=low,split=3,ground='slab',top='slab',foot='dark',every=4,post='dark',band='steel',floor:laidFloor=true}){
   const drawn_=[],faces=[],R_=plan.rooms.get(r.k);walls(r,s=>drawn_.push(s));
   const end=(u,half)=>abs(abs(u)-half)<.01?Math.sign(u)*.3:0;
   real(()=>walls(R_,s=>{
     // One skin below and one above for the whole room. `was_` is the same wall as it was drawn.
     const was_=drawn_[faces.length];faces.push(s);s.posts=[];
     s.runs.forEach(([a0,b0],i)=>{
       const a=a0+end(a0,s.half),b=b0+end(b0,s.half),c=(a+b)/2,w=b-a;
       if(low===high)s.on(low,c,r.head/2-.1,w,r.head+.2,.6,-.3,{k:.9+.1*R()});
       else{s.on(low,c,split/2-.1,w,split+.2,.6,-.3,{k:.92+.12*R()});s.on(high,c,(split+r.head)/2,w,r.head-split,.6,-.3,{k:.86+.12*R()})}
       s.on(foot,c,.13,w,.26,.07,.035,{k:.7});if(band){s.on(band,c,split,w,.16,.10,.04,{k:.62});s.on('dark',c,split-.11,w,.05,.13,.05)}
       // The columns keep their places between what hangs on the walls. New ones stand where the wall grew.
       const [p0,q0]=was_.runs[i],n=max(1,round((q0-p0)/every)),list=[];
       for(let j=0;j<=n;j++){const u=p0+(q0-p0)*j/n,[x,z]=was_.at(u,0),[p,q]=slide(r.k,x,z);list.push(j===0?a0:j===n?b0:s.dx?z+q-R_.z:x+p-R_.x)}
       for(let j=1;j<list.length;j++){const gap=list[j]-list[j-1],m=every<40?round(gap/every):1;if(m>1){list.splice(j,0,...Array.from({length:m-1},(_,k)=>list[j-1]+gap*(k+1)/m));j+=m-1}}
       s.posts.push(list);list.forEach((u,j)=>{if(abs(abs(u)-s.half)>.4&&w>2.2)column(s,R_,u+(j===0?.2:j===list.length-1?-.2:0),post,r.head,.75+.3*R())})
     });
     for(const {d,a,b} of s.cuts){
       const t=(d.tops?d.tops[d.a===r.k?0:1]:d.top)-r.y,sill=(d.a===r.k?d.la:d.lb)-r.y+(!d.tops&&d.ramp&&d.a===r.k?d.lb-d.la:0),c=(a+b)/2,w=b-a;
       s.on(high,c,(t+r.head)/2,w,r.head-t,.6,-.3);
       if(sill>.3&&!d.tops)s.on(low,c,(sill-.34)/2,w+.1,sill-.06,.12,-.55,{k:.7});
       // A heavy steel portal, darker than the wall, so the way out reads from across the room.
       for(const [u,m] of [[a,-1],[b,1]]){s.on('dark',u+m*.17,t/2+sill/2,.34,t-sill,.42,.12);s.on('rust',u+m*.05,t/2+sill/2,.08,t-sill,.5,.12,{k:.7});for(let v=sill+.5;v<t;v+=1.1)s.on('trim',u+m*.2,v,.09,.09,.05,.35,{k:.5})}
       s.on('dark',c,t+.2,w+.68,.42,.46,.12);s.on('rust',c,t+.02,w+.1,.07,.54,.12,{k:.7});s.on('steel',c,t+.52,w*.7,.16,.3,.1,{k:.6})
     }
     if(faces.length===4){if(laidFloor)box(ground,R_.x,r.y-.2,R_.z,2*R_.hx+.6,.4,2*R_.hz+.6);box(top,R_.x,r.y+r.head+.2,R_.z,2*R_.hx+.6,.4,2*R_.hz+.6,{k:.55});strips(R_,faces)}
   }));
   drawn_.now=faces;return drawn_
 }
 // The passage through the wall and the ramp that climbs to it. A steel lining runs from one room to the other,
 // so the cut through the wall never shows the coats of both.
 function lining(d){
   const h=d.top-d.lb,mid=(d.top+d.lb)/2,t=.05,sx=Math.sign(d.x),x0=d.across?min(sx*30.2,sx*36.1):d.x0,x1=d.across?max(sx*30.2,sx*36.1):d.x1,z0=d.across?d.z0:d.z0-.1,z1=d.across?d.z1:d.z1+.1,long=d.across?x1-x0:z1-z0,n=max(1,round(long/1.5));
   for(let i=0;i<n;i++){const u=(i+.5)*long/n,w=long/n-.02,k=.62+.14*R();for(const e of [0,1]){if(d.across)box('panel',x0+u,mid,e?z1-t/2:z0+t/2,w,h,t,{k,g:0});else box('panel',e?x1-t/2:x0+t/2,mid,z0+u,t,h,w,{k,g:0})}
     if(d.across)box('panel',x0+u,d.top-t/2,(z0+z1)/2,w,t,z1-z0,{k:k*.8,g:0});else box('panel',(x0+x1)/2,d.top-t/2,z0+u,x1-x0,t,w,{k:k*.8,g:0})}
 }
 function way(d){
   lining(d);const h=d.top-d.lb,mid=(d.top+d.lb)/2,x0=d.across?Math.sign(d.x)*32.6:d.x0,x1=d.across?Math.sign(d.x)*36:d.x1,cx=(x0+x1)/2,cz=(d.z0+d.z1)/2,lx=abs(x1-x0),lz=d.z1-d.z0;
   if(d.across){const xs=Math.sign(d.x)*30.45;for(const t of [-1,1])box('wall',(xs+x1)/2,mid,cz+t*(lz/2+.25),abs(x1-xs),h+.6,.5,{k:.7});for(const t of [-1,1])box('wall',Math.sign(d.x)*30.75,mid+.4,cz+t*(lz/2+1.25),.5,h+1.4,2.5,{k:.55});box('slab',cx,d.top+.2,cz,lx,.4,lz+.6,{k:.5});box('slab',cx,d.lb-.2,cz,lx,.4,lz+.4,{k:.8});box('dark',Math.sign(d.x)*31.3,d.lb-.216,cz,2.8,.4,lz+2.4,{k:.6});for(const q of [.3,.7]){box('dark',x0+(x1-x0)*q,mid,cz-lz/2+.09,.28,h,.18);box('dark',x0+(x1-x0)*q,mid,cz+lz/2-.09,.28,h,.18);box('dark',x0+(x1-x0)*q,d.top-.1,cz,.28,.2,lz)}}
   else{for(const t of [-1,1])box('wall',cx+t*(lx/2+.25),mid,cz,.5,h+.6,lz,{k:.7});box('slab',cx,d.top+.2,cz,lx+.6,.4,lz,{k:.5});box('slab',cx,d.lb-.2,cz,lx+.4,.4,lz,{k:.8})}
   if(!d.ramp)return;
   const {across,from,to,base:low,slope}=d.ramp,run=to-from,w=across?lz:lx,long=hypot(run,d.lb-d.la),a=atan(slope),c=(from+to)/2,y=(d.lb+d.la)/2,put=(id,off,up,wide,high,o)=>across?box(id,c-sin(a)*up,y+up,cz+off,long,high,wide,{rz:a,...o}):box(id,cx+off,y+up,c,wide,high,long,{rx:-a,...o});
   put('deck',0,-.06,w-.02,.12);
   for(const t of [-1,1]){put('dark',t*(w/2-.05),.03,.13,.22);put('rust',t*(w/2+.02),-.14,.05,.3,{k:.7})}
   for(let i=0;i<8;i++){const q=(i+.5)/8,at=from+run*q,top=low+(d.lb-d.la)*(q-.06);if(top-low<.12)continue;if(across)box(i%2?'dark':'steel',at,(top+low)/2,cz,abs(run)/8-.02,top-low,w-.1,{k:.7});else box(i%2?'dark':'steel',cx,(top+low)/2,at,w-.1,top-low,abs(run)/8-.02,{k:.7})}
 }
 // What shuts a doorway: a slatted shutter that somebody beat on, or two blast leaves with a bar across.
 // One hangs on each side of the wall, and both are there only while the door is shut.
 function gate(d,n,forever=false){
   const h=d.top-d.lb,along=d.across?(d.z0+d.z1)/2:(d.x0+d.x1)/2,wide=(d.across?d.z1-d.z0:d.x1-d.x0);
   for(const k of [d.a,d.b]){
     if(k<0)continue;const other=k===d.a?d.b:d.a,o=plan.rooms.get(k),y=k===d.a&&!d.ramp?d.la:d.lb;own=k;base=y/8;tag=forever?'':'g'+n;const leaf=forever&&!n?'e':tag;
     const out=d.across?(k===YARD?-Math.sign(d.x):Math.sign(d.x)):Math.sign(o.z-d.z),face=d.across?Math.sign(d.x)*(k===YARD?30.35:35.5):d.z+out*(abs(d.z1-d.z0)/2-.42);
     const at=(id,u,v,w,t,deep,off=0,q={})=>{const a=q.roll||0,rest={k:q.k,g:q.g??0};if(d.across)box(id,face+out*off,y+v,along+u,deep,t,w,{...rest,rx:-a*out,rz:-(q.lean||0)*out});else box(id,along+u,y+v,face+out*off,w,t,deep,{...rest,rz:a*out,rx:(q.lean||0)*out})};
     tag=leaf;at('black',0,h/2-.1,wide+.5,h+.5,.1,-.3);if(!leaf||leaf==='e')tag='';if(k===YARD&&d.across){for(const s of [-1,1]){at('dark',s*(wide/2+1.2),h/2+.35,2.5,h+1.7,.16,-.42,{k:.55});at('rust',s*(wide/2+.10),h/2+.3,.16,h+1.2,.22,-.30,{k:.6})}at('dark',0,h+.62,wide+3.4,1.4,.16,-.42,{k:.5})}at('dark',0,-.09,wide+.3,.2,.62,-.02,{k:.6});tag=leaf;
     if(n%2){
       for(const s of [-1,1]){const w=wide/2-.06,u=s*(wide/4+.01),a=s*.012;at(n%4===1?'plate':'flake',u,h/2,w,h-.08,.16,0,{roll:a,k:.8+.2*R(),g:.12});for(const v of [.16,.5,.84])at('dark',u,h*v,w-.1,.24,.30,.02,{roll:a});for(const e of [-1,1])at('rust',u+e*(w/2-.12),h/2,.20,h-.2,.27,.02,{roll:a,k:.8});
         for(let i=0;i<7;i++)for(const e of [-1,1])at('trim',u+e*(w/2-.12),.3+i*(h-.6)/6,.07,.07,.06,.17,{k:.6})}
       at('steel',0,h*.47,wide*.94,.30,.16,.26,{roll:.05,k:.8});for(const s of [-1,1])at('black',s*wide*.3,h*.47+s*wide*.015,.24,.52,.26,.24);at('trim',0,h*.72,.5,.5,.2,.14,{k:.5});at('black',0,h*.72,.34,.34,.22,.15)
     }else{
       const m=Math.ceil(h/.36);for(let i=0;i<m;i++){const v=(i+.5)*h/m,hit=exp(-(((v-h*.42)/.8)**2));at(i%5===4?'rust':n%4?'shutter':'sheet',0,v,wide-.1,h/m-.025,.09,.10*hit*(R()-.2)+.02*(i&1),{lean:.10+.22*hit*(R()-.5),roll:.012*hit*(R()-.5),k:.75+.35*R(),g:.25*hit})}
       for(const s of [-1,1]){at('dark',s*(wide/2-.09),h/2,.20,h,.30,.02);for(let v=.35;v<h;v+=.8)at('trim',s*(wide/2-.09),v,.07,.07,.05,.19,{k:.6})}
       at('dark',0,.12,wide-.1,.26,.24,.05);at('rust',0,h-.2,wide,.42,.42,.06,{k:.7})
     }
     const yaw=d.across?(out>0?PI/2:-PI/2):(out>0?0:PI),spotAt=(u,off)=>d.across?[face+out*off,along+u]:[along+u,face+out*off];
     {const [a,b]=spotAt(-wide*.16,.31);mark(MARK.claws,a,y+1.5,b,yaw,1.5,1.7,.2);const [c,e]=spotAt(wide*.2,.31);mark(n%3?MARK.hands:MARK.spray,c,y+1.2,e,yaw,n%3?.9:2,n%3?1.2:2,.1)}
   }
   tag=''
 }
 // What lies behind the shutter of the west wall: a few steps of passage, and the first light of a morning.
 const exit={k:0,leaf:[],hall:[],lamp:-1};
 function outside(){
   const d=plan.way,x1=-30.2,x0=-35.9,c=(x0+x1)/2,l=x1-x0,h=d.top;own=YARD;base=0;tag='t';
   for(const s of [-1,1]){box('wall',c,h/2,s*3.35,l,h+.4,.5,{k:.8});for(const x of [-31.2,-33.1,-35])box('dark',x,h/2,s*3.0,.26,h,.24,{k:.8});box('steel',c,.9,s*2.96,l,.10,.14,{k:.7})}
   box('slab',c,h+.2,0,l,.4,7,{k:.6});for(const x of [-31.2,-33.1,-35])box('dark',x,h-.10,0,.26,.24,6.2,{k:.8});box('panel',c,-.05,0,l,.14,6.6,{k:.8});rubble(-33,1.2,.02,16,1.2);tag='';
   exit.lamp=lamp({x:-33.6,y:3.4,z:0,power:.001,reach:36,tone:'dfe8ff',cone:0});
   const sky=new T.Mesh(new T.PlaneGeometry(6.6,h+.2),new T.ShaderMaterial({name:'Morning',uniforms:{grimeField:{value:m.field},flow:{value:0}},vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
     fragmentShader:`varying vec2 q;uniform sampler2D grimeField;uniform float flow;void main(){
      float a=texture2D(grimeField,q*vec2(.35,.5)+vec2(flow*.006,0.)).r,b=texture2D(grimeField,q*vec2(.9,1.3)-vec2(flow*.011,flow*.004)).g,low=exp(-q.y*2.6);
      gl_FragColor=vec4(mix(vec3(.62,.80,1.12),vec3(2.5,2.05,1.55),low)*(.75+.7*a*b)*1.25,1.);}`}));
   sky.name='Rooms / morning';sky.rotation.y=PI/2;sky.position.set(x0,h/2,0);sky.visible=false;sky.userData.flow=sky.material.uniforms.flow;exit.sky=sky;groups_later.push(sky)
 }
 const groups_later=[];
 // From shut to open. The slats fold up under the lintel.
 exit.set=k=>{
   if(k===exit.k&&exit.ready)return;exit.ready=true;exit.k=k;const h=plan.way.top,s=max(.05,1-k);
   for(const o of exit.leaf){o.visible=k<.02||!/ black$/.test(o.name);o.matrix.makeScale(1,s,1).setPosition(0,h*(1-s),0);o.matrixWorldNeedsUpdate=true}
   for(const o of exit.hall)o.visible=k>0
 };
 const trail=(points,wide,id=MARK.drag,power=.9)=>{if(warping){const p=points.map(([x,z])=>{const [a,,b]=moved([x,here().y,z]);return [a,b]});return real(()=>trail(p,wide,id,power))}for(let i=1;i<points.length;i++){const [a,b]=points[i-1],[c,d]=points[i],l=hypot(c-a,d-b);mark(id,(a+c)/2,plan.rooms.get(own).y+.003,(b+d)/2,'up',wide*(.85+.3*R()),l*1.22,atan2(-(c-a),-(d-b)),power*(.8+.2*R()))}};
 // A pile of crates that fills the footprint of its solid, some of them open, none quite straight.
 function crates(s,{size=1.22,open=.16,g=0}={}){
   const w=.81*size,h=.30*size,d=.47*size,long=s.w>=s.d,L=2*max(s.w,s.d),D=2*min(s.w,s.d),nl=max(1,floor(L/w)),nd=max(1,floor(D/d));gore=g;let y=s.base;
   blob(s.x,s.base,s.z,2.9*s.w,2.9*s.d);
   for(let n=0;y+h<=s.hi+.06;n++,y+=h)for(let i=0;i<nl;i++)for(let j=0;j<nd;j++){
     const last=y+2*h>s.hi+.06;if(last&&R()<.24||n&&!last&&R()<.05)continue;
     const u=(i-(nl-1)/2)*L/nl+swing(.03),v=(j-(nd-1)/2)*D/nd+swing(.03),ry=(long?0:PI/2)+swing(last?.2:.05)+(R()<.5?PI:0),x=s.x+(long?u:v),z=s.z+(long?v:u);
     if(last&&R()<open*2){prop('crateopen',x,y,z,ry,size);if(R()<.7)prop('cratelid',x+swing(.2),y+.24*size,z+(long?1:0)*.26*size+swing(.1),ry+swing(.3),size,{rx:-.5-.5*R()})}else prop('crate',x,y,z,ry,size)
   }
   gore=0
 }
 function drums(s,{g=0}={}){
   gore=g;blob(s.x,s.base,s.z,2.9*s.w,2.9*s.d);
   const nx=max(1,floor(2*s.w/.64)),nz=max(1,floor(2*s.d/.64));
   for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
     const x=s.x+(i-(nx-1)/2)*2*s.w/nx+swing(.04),z=s.z+(j-(nz-1)/2)*2*s.d/nz+swing(.04),t=R();
     prop(t<.6?'barrel':'keg',x,s.base,z,R()*TAU,t<.6?1.08:.98);
     if(t<.18)prop('propane',x,s.base+.95,z,R()*TAU,.95);else if(t>.72)prop('crate',x,s.base+.93,z,R()*TAU,.72)
   }
   gore=0
 }
 // Shelves in a row with what was not carried off.
 function shelves(s,{g=0,bare=.35}={}){
   gore=g;const long=s.w>=s.d,L=2*max(s.w,s.d),n=round(L/1.16),ry=long?0:PI/2;blob(s.x,s.base,s.z,long?L*1.12:1.7,long?1.7:L*1.12);
   for(let i=0;i<n;i++){
     const u=(i-(n-1)/2)*L/n,x=s.x+(long?u:0),z=s.z+(long?0:u),lean=swing(.02);prop('shelf',x,s.base,z,ry,1.02,{rz:lean});
     for(const [y,room] of [[.13,.5],[.64,.5],[1.15,.5],[1.65,.45]]){
       if(R()<bare)continue;const t=R(),a=x+(long?swing(.2):0),b=z+(long?0:swing(.2)),v=s.base+y*1.02+.01;
       if(t<.42)prop('crate',a,v,b,ry+swing(.18),1.0);else if(t<.55)prop('crateopen',a,v,b,ry+swing(.2),1);else if(t<.70){prop('medbox',a,v,b,ry+swing(.6),1);prop('medbox',a+(long?.36:0),v,b+(long?0:.36),ry+swing(.6),1)}
       else if(t<.84){for(const q of [-.24,.1,.36])if(R()<.8)prop('propane',x+(long?q:0),v,z+(long?0:q),R()*TAU,.78)}else for(const q of [-.3,.05,.3])if(R()<.7)prop(R()<.5?'pipeshort':'valve',x+(long?q:0),v+.09,z+(long?0:q),R()*TAU,.7,{rx:PI/2})
     }
   }
   gore=0
 }
 // Something fixed that a blast can take. Everything `fn` puts down belongs to it and is gone with it. Some of
 // its bigger pieces are kept aside, where they stood, to fly when that happens.
 const FLIES=new Set(['crate','crateopen','cratelid','medbox','propane','barrel','keg','generator','vice','toolchest','shelf']),SHEET=new Set(['plate','steel','oxide','rust']);
 function brittle(s,hp,fn){
   const all=whole_=[];fn();whole_=null;s.look=all;const parts=[],at=new V(),turn=new T.Quaternion(),size=new V(),fly=(e,name,scale)=>{e[0].decompose(at,turn,size);parts.push(loose_.add(own,name,shapeOf(name),at.clone(),new T.Euler().setFromQuaternion(turn,'YXZ'),scale||size.x,own_[name]?[.9,.86,.82]:e[1],null,true))};
   const can=all.filter(e=>e.kind==='prop'&&FLIES.has(e.id)),n=min(s.top>2.3?10:7,can.length);for(let i=0;i<n;i++){const e=can[floor((i+.99*R())*can.length/n)];fly(e,e.id)}
   if(n<4){const flat=all.filter(e=>e.kind==='box'&&SHEET.has(e.id)).sort((a,b)=>b[0].determinant()-a[0].determinant());for(let i=0;i<5&&flat.length;i++){fly(flat[i%min(5,flat.length)],'panel',.8+.5*R());parts[parts.length-1].p.add(at.set(swing(s.w*.7),swing(.15),swing(s.d*.7)))}}
   return loose_.brace(s,hp,parts)
 }
 // Low things a boot climbs over: they lift whoever walks there, and nothing sinks into them.
 const lump=(x,z,w,d,h)=>{const [a,,b]=moved([x,here().y,z]);[x,z]=[a,b];plan.lumps.push([x-w,x+w,z-d,z+d,plan.rooms.get(own).y+h])};
 // A wall inside a room, dressed like the ones around it, with steel at its ends.
 function partition(p,low_,high_,split){
   if(warping&&!hold)return rigid(p.x,p.z,()=>partition(p,low_,high_,split));
   const r=plan.rooms.get(own),long=p.w>p.d,L=2*max(p.w,p.d),T_=2*min(p.w,p.d),at=(id,u,v,w,h,t,o)=>long?box(id,p.x+u,r.y+v,p.z,w,h,t,o):box(id,p.x,r.y+v,p.z+u,t,h,w,o);
   at(low_,0,split/2,L,split,T_);at(high_,0,(split+r.head)/2,L,r.head-split,T_,{k:.95});at('trim',0,split,L,.10,T_+.07,{k:.6});at('dark',0,.09,L,.18,T_+.09);for(const e of [-1,1])at('dark',e*(L/2+.02),r.head/2,.12,r.head,T_+.12);
   for(const e of [-1,1]){const a=long?(e>0?0:PI):(e>0?PI/2:-PI/2),q=e*(T_/2+.02),put=(y,h,flip)=>add('edge','e',new T.Matrix4().makeRotationFromEuler(euler.set(0,a,flip?PI:0)).scale(scale.set(L,h,1)).setPosition(p.x+(long?0:q),r.y+y,p.z+(long?q:0)),[1,1,1]);put(.6,1.2,false);put(r.head-.6,1.2,true)}
 }
 const solids=k=>k===YARD||!warping?plan.solids.filter(s=>s.k===k):drawnSolids(k,plan),turnTo=(from,to)=>atan2(to[0]-from[0],to[1]-from[1]);
 // Converters and drives of the first map, standing in a closed room.
 const castPlaces=[];
 const engine=(name,x,y,z,ry,s=1)=>castPlaces.push([own,name,carry('prop',lay(x,y,z,0,ry,0,s,s,s))]);
 const meat=(id,x,y,z,ry,s,h=s,rx=0)=>add('meat',id,lay(x,y,z,rx,ry,0,s,h,s),[1,1,1]);

 function store(){
   const r=room(STORE),faces=shell(r,{low:'wall',split:3.1,every:5.4,post:'pier'}),[east,west,south,north]=faces,[A,B,F,D,E1,E2,W1,W2,P3]=solids(STORE);
   for(let i=-2;i<=2;i++)beam(r.x+i*4.7,r.y+r.head-.34,r.z,2*r.hz,true,'dark',1.25,.8);for(const t of [-1,1])beam(r.x,r.y+r.head-.85,r.z+t*5.4,2*r.hx,false,'rust',1,.55);
   // Air duct under the ceiling. One length came down.
   for(let i=0;i<11;i++)if(i!==6)prop('duct',-41.2,6.35,-9.8+i*1.8,0,1);prop('duct',-41.0,4.9,1.4,.18,1,{rx:.62});for(const q of [-.24,.24])strap(-41.13+q,5.62,.72);strap(-40.95,5.2,1.5);for(const q of [-.31,.31])strap(-41.2+q,6.7,9.6);prop('ductdrop',-41.2,6.35,9.6,0,1);torn(-41.2,6.42,.32,7);torn(-41.1,6.42,1.98,5);
   for(let i=0;i<11;i++)for(const q of [-.3,.3])if(i%2)strap(-41.2+q*1.3,6.45,-9.8+i*1.8);
   pipe([[-59.6,5.3,-10.6],[-59.6,5.3,10.6]],.16);pipe([[-59.55,4.75,-10.6],[-59.55,4.75,5],[-59.55,.3,5]],.10);pipe([[-59.6,5.9,-10.6],[-59.6,5.9,10.6]],.07,'rubber');prop('valve',-59.4,1.5,5,PI/2,1.2);
   shelves(A);shelves(B,{bare:.45});shelves(D,{g:.25});
   // The one that fell, and what it threw.
   blob(F.x,0,F.z,3.2,2.4);laid('shelf',F.x+1.08,0,F.z,PI/2,1.02,{rx:-PI/2+.10});
   for(const [n,x,h,z,a,q,o] of [['crate',.3,1.0,.1,.3,1,{rz:.2}],['crateopen',-1.7,.5,1.1,1.2,1,{rz:.6}],['crate',1.75,.6,-.9,.5,1.05,{rx:.5}],['medopen',1.5,.3,1.2,2.1,1.1,{}],['propane',-.3,.6,-1.3,.3,1,{rx:PI/2}],['crate',2.4,.4,.6,1.9,1,{rz:-.7}]])free(n,F.x+x,h,F.z+z,a,q,o);
   for(let i=0;i<8;i++)free(['valve','pipeshort','switch','socket'][i&3],F.x+swing(2.1),.3+.1*i,F.z+(R()<.5?-1:1)*(1+.8*R()),R()*TAU,.8,{rx:R()*3,rz:R()*3});
   crates(E1,{open:.3});drums(E2);drums(P3);
   // The barricade. People stood on this side of it and fired at the door.
   for(const s of [W1,W2]){
     crates(s,{size:1.3,open:0,g:.42});const x=s.x+s.w+.06;
     for(let i=0;i<3;i++){const z=s.z+(i-1)*s.d*.62;box(i%2?'plate':'rust',x+.02*i,s.base+.55+.06*i,z,.045,1.15+.12*R(),s.d*.72,{rz:.16+.08*R(),rx:swing(.12),g:.3})}
     mark(MARK.shots,x+.12,s.base+.62,s.z,PI/2,1.1,.95);mark(MARK.claws,x+.14,s.base+.6,s.z-s.d*.5,PI/2,.9,1.0,.5)
   }
   laid('rack',-42.0,0,.75,PI/2,1,{rx:-PI/2+.06,g:.5});free('stool',-43.3,.4,1.2,.4,1,{rz:1.4});free('chair',-43.9,.0,3.4,-1.2);free('chair',-44.6,.3,-2.6,.9,1,{rx:-1.3});
   cases(-43.1,3.2,0,90,1.1);cases(-43.2,-1.7,0,70,1.0);cases(-41.5,.9,0,26,1.6);
   mark(MARK.pool,-43.3,0,2.4,'up',2.3,2.1,.6);mark(MARK.spill,-43.1,0,-2.4,'up',1.5,1.5,2);mark(MARK.hands,W1.x-W1.w-.05,.72,3.2,-PI/2,.8,.9,.1);
   trail([[-43.2,2.0],[-42.3,.9],[-40.5,.5],[-38.2,.2],[-35.6,-.1],[-33.2,.1]],1.05);free('mask',-42.9,.3,-.4,.8,.95,{rx:-PI/2});
   free('medopen',-44.4,.1,2.3,.9,1.15,{g:.6});free('medlid',-44.9,.1,2.8,2,1.1);
   // What they hit, and what hit back: the frame of the door and the wall round it.
   for(const [z,y,w,id] of [[-4.3,1.9,1.7,MARK.craters],[4.4,2.3,1.9,MARK.craters],[-5.4,3.0,1.5,MARK.craters],[5.6,1.4,1.4,MARK.blast],[-6.6,1.5,1.3,MARK.craters],[7.2,2.9,1.6,MARK.craters]]){const [x,q]=east.at(z,.015);mark(id,x,y,q,east.yaw,w,w,R()*6)}
   {const [x,z]=east.at(-4.2,.02);mark(MARK.rage,x,1.5,z,east.yaw,1.5,1.9,.1);mark(MARK.spray,x,2.2,z-.6,east.yaw,2.3,2.3,.3);const [a,b]=east.at(4.6,.02);mark(MARK.wall,a,1.8,b,east.yaw,2.5,2.9)}
   rubble(-37.2,-4.2,0,26,1.3);rubble(-37.1,5.0,0,30,1.4);rubble(-41,1.5,0,20,2.6);
   mark(MARK.brick,-59.98,2.2,-1.6,west.yaw,2.5,2.4);rubble(-59.2,-1.6,0,20,1.0);mark(MARK.grime,-59.97,3.6,7.0,west.yaw,3.4,4.6);mark(MARK.grime,-59.97,4.2,-9.0,west.yaw,3,5);
   mark(MARK.grime,-54.5,3.9,10.98,south.yaw,4,5);mark(MARK.brick,-41.2,2.6,10.98,south.yaw,1.9,2.1);mark(MARK.steps,-46.4,0,-.8,'up',1.6,2.2,1.4,.8);mark(MARK.steps,-52.6,0,-3.1,'up',1.5,2.2,.3,.7);mark(MARK.scorch,-52.5,0,6.0,'up',3.2,3,1,.8);
   // Power: a board by the ramp, cables ripped off the wall.
   {const [x,z]=west.at(7.0,.2);prop('powerbox',x,1.25,z,west.yaw,1.5);prop('switch',-59.92,1.2,z-1.1,west.yaw,1.2);sag([x+.1,2.0,z],[-59.8,5.6,z+1.3],-.2,.022);sag([-59.8,5.5,z],[-55,7.3,z-2],.9,.02);sag([-55,7.3,z-2],[-50,7.4,z-1.4],.8,.02);torn(-50,7.3,z-1.4,6);torn(x+.15,2.1,z,5)}
   sag([-59,7.5,-6],[-46,7.6,-7.5],1.0,.024);sag([-46,7.6,-7.5],[-37,7.2,-6.4],.8,.024);sag([-46.4,7.5,3.4],[-46.1,2.6,3.0],-.3,.018);torn(-46.1,2.6,3.0,7);
   free('truck',-55.9,.1,5.2,2.2,1.08,{rx:-.3});free('generator',-57.9,.05,7.0,1.0,1.15);free('barrel',-49.4,.35,-6.5,.4,1.05,{rx:PI/2});free('barrel',-51.0,.0,-8.9,.4,1.05);free('keg',-50.2,.0,-9.4,1,1);free('crate',-53.8,.0,-9.6,.2,1.1);free('crate',-53.7,.36,-9.5,.5,1.1);mark(MARK.scorch,-48.4,0,-6.9,'up',1.8,1.6,0,.9);
   hung(-49,5.9,-1.4,{power:693,tone:'e6dcc0',fault:0});hung(-40.6,5.2,5.0,{ry:PI/2,power:441,tone:'cfd9cc',tilt:.16});hung(-55.2,5.7,6.4,{power:399,tone:'e2d6b6',ry:.05});
   mounted(north,-1.6+3.2,3.4,{power:143,tone:'ffc998'});mounted(east,-5.6,4.4,{power:110,tone:'ffc998',reach:12})
 }

 function quarters(){
   const r=room(QUARTERS),faces=shell(r,{low:'tileWall',high:'ward',split:2.05,ground:'flag',every:50,post:'none',band:'trim'}),[east,west,south,north]=faces,y=r.y,[lockers,part,bunk,bed,table]=solids(QUARTERS);
   for(let i=-1;i<=1;i++)beam(r.x+i*6.4,y+r.head-.24,r.z,2*r.hz,true,'dark',.95,.7);
   pipe([[-57.6,y+4.9,-32.6],[-36.4,y+4.9,-32.6]],.11);pipe([[-57.6,y+4.55,-32.65],[-44,y+4.55,-32.65],[-44,y+.2,-32.65]],.07);prop('valve',-44,y+1.4,-32.5,0,.9);
   row(6,1.8,i=>[-56+i*1.8,y+4.75,-14.1],(a,b,c)=>{prop('duct',a,b,c,PI/2,.95);for(const q of [-.33,.33])strap(a,b+.03,c+q)});strap(-45.2,y+5.0,-14.1);prop('ductdrop',-45.2,y+4.75,-14.1,PI/2,.95);
   // Lockers: doors forced, some torn off.
   partition(part,'tileWall','ward',2.05);
   {const L=2*lockers.d,n=13,lw=L/n,x=lockers.x,at=(id,u,v,off,w,h,t,o={})=>box(id,x+off,y+v,lockers.z+u,t,h,w,{...o,ry:o.turn||0});blob(x,y,lockers.z,2,L+1);
    at('dark',0,.05,0,L,.1,1.02);at('plate',0,2.06,0,L+.04,.06,1.06,{k:.7});for(let i=0;i<=n;i++)at('plate',-L/2+i*lw,1.05,0,.035,1.95,1.0,{k:.7});
    for(let i=0;i<n;i++){
      const u=-L/2+(i+.5)*lw,q=R();at('black',u,1.05,.28,lw-.04,1.9,.02);
      if(q<.60){at('plate',u,1.05,.51,lw-.03,1.86,.03,{k:.75+.4*R(),g:R()<.2?.5:.05,rz:swing(.012)});for(const v of [1.62,1.68,1.74])at('black',u,v,.526,lw*.5,.018,.01);at('trim',u+lw*.32,1.0,.54,.03,.13,.03,{k:.6})}
      else if(q<.88){const a=.5+1.2*R();box('plate',x+.51+sin(a)*lw/2,y+1.05,lockers.z+u-lw/2+cos(a)*lw/2,.03,1.86,lw-.03,{ry:a,k:.7+.4*R(),g:.2})}
      else box('plate',x+1.5+.5*R(),y+.02,lockers.z+u+swing(.3),1.86,.03,lw-.03,{ry:swing(.7),k:.8,g:.3})
    }
    mark(MARK.claws,x+.55,y+1.2,lockers.z+1.0,PI/2,1.3,1.5,.2);mark(MARK.hands,x+.55,y+1.1,lockers.z-1.6,PI/2,.8,1.1)}
   // Bunks. One still stands, one is on its side against the way in.
   const frame=(x,z,ry,fall,levels=1)=>{
     const m=new T.Matrix4().makeRotationFromEuler(euler.set(0,ry,fall,'YXZ')).setPosition(x,y+(fall?.46:0),z),at=(id,a,b,c,w,h,d,o={})=>{const q=lay(a,b,c,0,0,0,w,h,d).premultiply(m);add('box',id,q,pics_[id]?[o.k||.8,base,o.g||.1]:[o.k||.7,.7,.7])};
     const top=levels*.82+.1;for(const a of [-.44,.44])for(const c of [-1,1]){at('dark',a,top/2,c,.05,top,.05);at('dark',a,top/2,c,.05,.05,.05)}
     for(let l=0;l<levels;l++){const h=.42+l*.85;for(const a of [-.44,.44])at('rust',a,h,0,.04,.09,1.98);for(let i=-4;i<=4;i++)at('dark',0,h,i*.24,.86,.02,.03);
       // A mattress in five slabs that sag towards the middle.
       for(let i=0;i<5;i++){const c=(i-2)*.385;at('cloth',(fall?.1:0)+swing(.015),h+.09-.035*(1-abs(i-2)/2),c,.84+.04*R(),.13,.40)}}
     for(const c of [-1,1]){at('dark',0,top-.03,c,.88,.05,.05);at('dark',0,.6,c,.88,.03,.03)}
   };
   blob(bunk.x,y,bunk.z,1.8,4.6);frame(bunk.x,bunk.z-.92+.1,.03,0,1);frame(bunk.x+.02,bunk.z+1.06,-.05,0,1);blob(bed.x,y,bed.z,3.6,2);frame(bed.x,bed.z,PI/2+.06,1.45,1);
   // The table was thrown over for cover.
   blob(table.x,y,table.z,2,4);box('plate',table.x-.16,y+.56,table.z,.05,1.12,3.3,{rz:.10,g:.55,k:.8});for(const q of [-1.45,1.45])for(const v of [.16,.95])box('dark',table.x+.22,y+v,table.z+q,.74,.05,.05,{rz:.08});
   mark(MARK.shots,table.x-.22,y+.6,table.z+.5,-PI/2,1.1,.9);mark(MARK.wall,table.x-.23,y+.6,table.z-.8,-PI/2,1.3,1.1);cases(table.x+.8,table.z,y,46,.9);
   free('chair',-44.4,y,-19.6,.3);free('chair',-44.2,y+.3,-22.9,1.2,1,{rz:1.2});free('chair',-48.0,y+.3,-22.6,2.2,1,{rx:1.4});free('chair',-48.6,y+.1,-19.0,-.6);free('stool',-55.0,y+.2,-22.0,1,1,{rz:1.5});free('tray',-46.9,y+.3,-20.4,.4);free('tray',-47.3,y+.4,-21.2,1.4,1,{rx:1});
   // Someone lined up the dead. The last ones were never closed.
   for(const [x,z,a,open] of [[-39.6,-31.2,.06,0],[-41.0,-31.0,-.05,0],[-38.2,-31.3,.02,1],[-37.0,-29.0,.5,0],[-51.6,-31.6,1.45,1]]){const g=bag(open,field);g.rotateY(a);g.translate(x,y+.01,z);geo('vinyl',g);lump(x,z,a?abs(sin(a))>.7?1:.36:.36,abs(sin(a))>.7?.36:1,.24);blob(x,y,z,1.3,2.6,a);if(open)mark(MARK.pool,x,y,z+.3,'up',1.9,2.1,R()*6)}
   mark(MARK.spill,-39.4,y,-29.8,'up',1.7,1.6);trail([[-40.2,-29.2],[-39.9,-26.6],[-39.3,-24.2],[-38.4,-22.0]],.9,MARK.drag,.7);
   // The vent. Something pulled a man through an opening the size of a drawer.
   const vx=-42.9,vz=-32.98;box('black',vx,y+.62,vz+.02,1.24,.98,.05);add('pit','p',lay(vx,y+.62,vz+.05,0,0,0,1.06,.82,1),[1,1,1]);
   for(const [a,b,w,h] of [[0,.45,1.3,.09],[0,-.45,1.3,.09],[-.6,0,.09,.95],[.6,0,.09,.95]])box('dark',vx+a,y+.62+b,vz+.09,w,h,.12,{rz:swing(.03)});
   laid('ventgrid',vx+1.35,y,vz+1.1,.7,2.2,{rx:-PI/2+.03,g:.6});for(let i=0;i<4;i++)box('trim',vx-.42+i*.27,y+.62+swing(.2),vz+.14,.025,.3+.3*R(),.02,{rz:swing(.8),rx:.5,k:.5});
   trail([[table.x-.9,-21.0],[-46.4,-23.4],[-45.6,-26.0],[-44.7,-28.4],[-43.6,-30.6],[-42.95,-32.6]],1.1,MARK.crawl,1);mark(MARK.pool,table.x-1.0,y,-20.4,'up',2.4,2.2,1);
   mark(MARK.hands,vx-.95,y+.75,vz,0,.9,1.2,.35);mark(MARK.hands,vx+.95,y+1.0,vz,0,.9,1.2,-.5);mark(MARK.wall,vx,y+1.7,vz,0,2.3,1.9);mark(MARK.claws,vx+.1,y+.02,vz+.8,'up',1.0,1.3,0,.7);
   // Little things people keep.
   free('medbox',-52.6,y,-22.4,.6,1.15);free('medopen',-53.2,y+.1,-21.6,2.4,1.15,{g:.5});free('mask',-47.9,y+.2,-18.2,2.2,.95,{rx:-PI/2});free('crateopen',-55.8,y,-15.6,.3,1.2);free('crate',-57.0,y,-17.2,1.5,1.2);free('crate',-57.0,y+.37,-17.1,1.3,1.2);
   const bot=(x,z,k)=>{for(let i=0;i<k;i++){const g=bag(false,field);g.scale(.8,.45,.32);g.rotateY(R()*6);g.translate(x+swing(.8),y+.01,z+swing(.8));geo('cloth',g)}};bot(-55.2,-27.6,3);bot(-41.6,-17.2,2);bot(-50.4,-28.6,3);
   mark(MARK.grime,-46,y+3.0,-13.03,PI,3.6,4.4);mark(MARK.brick,-57.98,y+2.7,-19.6,west.yaw,2.3,2.1);rubble(-57.2,-19.6,y,18,.9);mark(MARK.grime,-57.97,y+3,-29.2,west.yaw,3.4,4.6);mark(MARK.brick,-49.4,y+3.7,-32.98,0,2.2,1.7);mark(MARK.spray,-36.03,y+1.9,-25.0,east.yaw,2.6,2.5);mark(MARK.rage,-36.03,y+1.5,-22.3,east.yaw,1.6,2.0);rubble(-36.9,-23,y,12,.7);
   mark(MARK.steps,-52.4,y,-25.0,'up',1.6,2.2,2.6,.8);mark(MARK.steps,-41.4,y,-20.6,'up',1.6,2.2,.8,.8);
   for(const [u,z] of [[-57.93,-22],[-57.93,-16.4]])prop('socket',u,y+.4,z,west.yaw,1.2);prop('powerbox',-36.2,y+1.2,-27.6,east.yaw,1.35);sag([-36.3,y+1.9,-27.6],[-36.4,y+5.3,-27.0],-.15,.02);sag([-36.5,y+5.3,-27],[-46,y+5.2,-25],.9,.02);torn(-46,y+5.2,-25,5);
   hung(-53.6,y+4.0,-28.2,{power:470,tone:'bcd6c4',fault:1,ry:PI/2});hung(-51.8,y+4.0,-17.6,{power:560,tone:'c4d8c4',tilt:.10});hung(-41.6,y+4.0,-26.6,{power:620,tone:'b8d2c6',ry:.06,tilt:-.08});
   mounted(east,-5.2,3.6,{power:120,tone:'ffc998'})
 }

 function hall(){
   const r=room(HALL),faces=shell(r,{low:'sheet',split:2.2,ground:'panel',top:'sheet',every:4.3,post:'dark'}),[east,west,south,north]=faces,[g1,g2,g3,bench,tanks]=solids(HALL);
   for(let i=-2;i<=2;i++){beam(r.x+i*5.2,r.head-.4,r.z,2*r.hz,true,'dark',1.5,.7);for(let j=-2;j<2;j++)box('dark',r.x+i*5.2,r.head-1.05,r.z+(j+.5)*6.2,.09,.09,6.3,{rx:(j&1?1:-1)*.19})}
   beam(r.x,7.36,-4.3,2*r.hx,false,'rust',1.3,.6);beam(r.x,7.36,5.5,2*r.hx,false,'rust',1.3,.6);for(const z of [-4.3,5.5])for(let i=-2;i<=2;i++)box('dark',r.x+i*5.2,8.75,z,.16,2.4,.10,{k:.6});
   // Steel channels in the floor carry what leaks to the corner.
   for(const z of [-3.6,8.6]){box('black',49,-.02,z,25.6,.05,1.0);row(16,1.6,i=>[37.0+i*1.6,.012,z],(a,b,c,i)=>{if(i!==5||z>0)box('gridiron',a,b,c,1.54,.05,.94,{k:.8+.3*R(),ry:i===9?.05:0})})}
   box('gridiron',46.4,.10,-2.5,1.54,.05,.94,{ry:.7,rz:.10});
   for(const [name,s,a] of [['Arc converter',g1,0],['Belt drive',g2,0],['Arc converter',g3,PI/2]]){engine(name,s.x,s.base,s.z,a);blob(s.x,0,s.z,s.w*2.9,s.d*2.9)}
   // The pipe wall: mains, bypasses and valves over the east and north sides.
   pipe([[61.3,1.2,-13.6],[61.3,1.2,-8],[61.3,5.4,-8],[61.3,5.4,11.4]],.30);pipe([[61.4,6.6,-13.6],[61.4,6.6,11.6]],.22);pipe([[61.45,7.4,-13.6],[61.45,7.4,3],[61.45,9.2,3]],.13);pipe([[61.5,4.2,11.6],[61.5,4.2,2.4],[61.5,.2,2.4]],.12);
   pipe([[36.6,5.9,-13.45],[61.2,5.9,-13.45]],.26);pipe([[36.6,7.0,-13.5],[52,7.0,-13.5],[52,9.4,-13.5]],.17);pipe([[41.2,5.9,-13.45],[41.2,2.6,-13.45],[43.6,2.6,-13.45],[43.6,.2,-13.45]],.14);
   for(const [x,y,z,a] of [[61.05,3.0,-8,-PI/2],[61.2,2.2,2.4,-PI/2],[41.2,3.9,-13.2,0],[43.6,1.3,-13.2,0]])prop('valve',x,y,z,a,2.1);
   for(let i=0;i<4;i++)prop('pipearm',61.88,1.0,5.2+i*1.3,-PI/2,1.3);
   for(let i=0;i<7;i++)if(i!==3)prop('duct',38.0,8.2,-11+i*2.7,0,1.5);prop('duct',38.4,6.3,-2.6,.2,1.5,{rx:.9});for(const q of [-.3,.3])strap(38.22+q,7.3,-3.35,.04);for(let i=0;i<7;i++)strap(38,8.5,-11+i*2.7,.05);torn(38.0,8.22,-4.25,7);torn(38.0,8.22,-1.6,5);
   // Generator bench: they tried to bring the light back.
   box('plate',bench.x,.62,bench.z,2*bench.w,.07,2*bench.d*.86);for(const a of [-1,-.33,.33,1])for(const t of [-1,1])box('dark',bench.x+a*(bench.w-.08),.3,bench.z+t*bench.d*.8,.08,.62,.08);blob(bench.x,0,bench.z,6.6,3.6);
   prop('generator',bench.x-1.5,.66,bench.z,.1,1.15);prop('generator',bench.x+.2,.66,bench.z-.1,-.2,1.15);prop('propane',bench.x+1.4,.66,bench.z+.2,1,1);prop('propane',bench.x+1.9,.66,bench.z-.3,2,1);free('crate',bench.x+1.7,.0,bench.z+2.0,.4,1.1);prop('crate',bench.x-1.5,0,bench.z,.05,1.25);
   sag([bench.x-1.5,1.0,bench.z+.3],[bench.x-3.4,.03,bench.z+1.7],-.1,.028);sag([bench.x-3.4,.03,bench.z+1.7],[g1.x+1.2,.03,g1.z-1.9],-.02,.028);sag([bench.x+.2,1.1,bench.z+.3],[bench.x+1.2,.03,bench.z+2.2],-.1,.022);sag([bench.x+1.2,.03,bench.z+2.2],[g2.x-.6,.03,g2.z-2.6],-.01,.022);torn(g2.x-.6,.3,g2.z-2.6,6);
   free('mask',bench.x-.5,.2,bench.z+2.2,.4,.95,{rx:-PI/2});mark(MARK.pool,bench.x-.4,0,bench.z+2.4,'up',2.6,2.4);trail([[bench.x-.3,bench.z+2.8],[50.6,-6.2],[50.2,-3.6],[50.8,-1.0],[52.4,2.0],[53.6,4.8]],1.15,MARK.crawl,1);
   drums(tanks,{g:.15});free('propane',40.4,.3,-8.6,.8,1.05,{rx:PI/2});free('barrel',42.4,.35,.4,1.0,1.05,{rx:PI/2,g:.3});free('barrel',52.0,.0,-6.6,1,1.05);free('barrel',52.7,.0,-6.1,2,1.05);free('keg',47.6,.4,10.6,2,1,{rz:PI/2});free('stool',49.6,.0,-9.4,1);free('pipeshort',47.2,.3,1.2,1,1,{rx:1.5});free('pipeshort',47.9,.3,1.6,2,1,{rx:1.5});free('valve',46.9,.3,2.0,2,1,{rx:1});mark(MARK.scorch,42.6,0,.8,'up',3.4,3.2);free('truck',58.0,.1,8.4,-2,1.08,{rx:-.3});free('crate',59.9,0,9.9,.2,1.25);free('crate',59.8,.38,9.8,.4,1.25);free('crateopen',58.3,0,10.7,1.4,1.2);
   // Cables torn from the roof, still hanging where a machine was fed.
   sag([40,9.1,4],[49,8.8,2.4],1.5,.03);sag([49,8.8,2.4],[60,8.9,4.6],1.6,.03);sag([44,8.9,-7],[45.6,3.2,-6.6],-.6,.034);torn(45.6,3.2,-6.6,9);sag([47,8.9,-7],[46.8,2.6,-7.2],-.3,.028);sag([55,8.9,1],[55.8,3.7,1.5],-.5,.03);sag([57,8.9,3],[59,4.4,4.2],-.4,.026);torn(59,4.4,4.2,8);sag([52,8.8,-10],[53,3.4,-9.4],-.4,.026);torn(53,3.4,-9.4,8);
   {const z=8.6;prop('powerbox',36.34,1.1,z,PI/2,1.9);prop('powerbox',36.34,1.1,z-1.2,PI/2,1.9);prop('switch',36.08,1.2,z-2.2,PI/2,1.3);for(const q of [-.2,0,.2])sag([36.3,2.0,z+q],[36.3,8.3,z+q*2.4],-.05,.022)}
   mark(MARK.grime,36.03,4.4,-9.0,west.yaw,3.8,5.6);mark(MARK.wall,36.03,1.7,-6.2,west.yaw,2.6,2.8);mark(MARK.craters,36.03,2.3,5.6,west.yaw,1.8,1.8);mark(MARK.rage,36.03,1.5,-4.6,west.yaw,1.5,1.9);
   mark(MARK.grime,49,4.4,-13.97,0,4,6);mark(MARK.grime,53,5.4,-13.97,0,3.6,6);mark(MARK.spray,47,1.9,-13.97,0,2.6,2.5);mark(MARK.brick,38.8,2.3,-13.97,0,2,2.1);mark(MARK.grime,43,4.4,11.97,PI,4,6);mark(MARK.craters,46.8,2.0,11.97,PI,1.8,1.8);mark(MARK.craters,48.9,2.8,11.97,PI,1.6,1.6,2);mark(MARK.wall,40.2,1.6,11.97,PI,2.4,2.7);mark(MARK.hands,49.9,1.3,11.97,PI,.9,1.2);rubble(47.6,11.2,0,26,1.5);rubble(37,5.6,0,18,.9);cases(48,3.2,0,60,1.7);cases(42,-3.6,0,44,1.4);
   mark(MARK.shots,g2.x-1.82,1.5,g2.z+.4,-PI/2,1.3,1.1);mark(MARK.claws,g3.x+1.8,1.4,g3.z,PI/2,1.4,1.5);mark(MARK.steps,40.2,0,-6.6,'up',1.6,2.2,2.2,.9);mark(MARK.pool,57.6,0,-6.4,'up',3.1,2.8);mark(MARK.spill,43.6,0,8.9,'up',2.0,2.0);
   hung(49.6,6.2,-2.2,{power:756,tone:'e8d3a8',drop:2.6,reach:22});hung(42.2,6.0,2.0,{power:483,tone:'e2c795',drop:2.8,ry:PI/2,tilt:.09});hung(55.0,5.8,-9.4,{power:546,tone:'dcd6bc',drop:2.9,tilt:-.07});
   mounted(east,6.2,3.6,{power:130,tone:'ffc998',reach:14});mounted(west,-6.4+2.2,4.8,{power:138,tone:'ffc998'});mounted(south,-4.6,4.4,{power:138,tone:'ffc998',fault:1});
   // The crane stopped with its load in the air.
   {const x=52.6,z=-2.6,h=3.15;engine('Arc converter',x,h,z,.5,.82);for(const q of [-1,1])for(const e of [-1,1])geo('rubber',tube([[x+q*1.1,h+1.9,z+e*.9],[x+q*.4,h+2.2,z+e*.35],[x,5.68,z]],.03,6,6))}
 }

 function nest(){
   const r=room(NEST),faces=shell(r,{low:'pier',split:3,ground:'slab',top:'slab',every:4.6}),y=r.y,[m1,gear,m2]=solids(NEST),hurt=plan.alcove(NEST),up=new V(0,1,0);
   for(let i=-1;i<=1;i++)beam(r.x+i*6.6,y+r.head-.34,r.z,2*r.hz,true,'rust',1.25,.6);
   engine('Arc converter',gear.x,y,gear.z,PI/2);blob(gear.x,y,gear.z,5,6);pipe([[59.4,y+3.9,14.5],[59.4,y+3.9,35.5]],.24);pipe([[36.6,y+4.6,35.4],[59.6,y+4.6,35.4]],.2);
   // It grew out of the south wall and is taking the room from there.
   const soft=(a,b,v)=>{v=min(1,max(0,(v-a)/(b-a)));return v*v*(3-2*v)};
   // Pale sinew runs along the ridges of the folds.
   const tone=(x,h,z)=>{const v=field.fbm(x*1.3,h*1.3,z*1.3),c=field.cord(x*1.7,h*1.1,z*1.7),w=field(x*3.1,h*3.1,z*3.1),q=soft(.90,.985,c)*soft(.36,.66,w);return [.12+.26*v+.08*q,.012+.15*q,.010+.01*v+.11*q]};
   real(()=>{const r=plan.rooms.get(NEST),hurt=plan.alcove(NEST),[m1,,m2]=solids(NEST);
   const near=(x,h,z)=>max(0,1-hypot(x-hurt.x,(h-y-2)*.9,z-hurt.z)/14);
   const bulge=(x,h,z)=>{const c=field.cord(x*.42+3,h*.42,z*.42),f=field.fbm(x*1.15,h*1.15,z*1.15+9),q=field.cord(x*1.7,h*1.1,z*1.7);return .62*c*c+.36*f+.15*q*q};
   for(const s of faces.now)for(const [a,b] of s.runs){
     const n=new V(-s.dx,0,-s.dz),dir=new V().crossVectors(up,n),flip=(s.dz?dir.x:dir.z)<0,u0=flip?b:a,[x0,z0]=s.at(u0,0);
     geo('flesh',sheet(new V(x0,y-.05,z0),dir,up,b-a,r.head,.13,(p,q)=>{const x=x0+dir.x*p,z=z0+dir.z*p,k=near(x,y+q,z);const free=s.dz>0?1.5*exp(-((((x-hurt.x)/1.9)**2+((q-2.4)/2.7)**2)**2)):0;return bulge(x,y+q,z)*(.70+.95*k)-.62+.95*k+.40*exp(-q*.8)-free+.16*exp(-(r.head-q)*.8)-.5*max(0,1-min(p,b-a-p)/.8)*(abs(abs(a)-s.half)<.1&&p<1||abs(abs(b)-s.half)<.1&&b-a-p<1?0:1)},(p,q)=>tone(x0+dir.x*p,y+q,z0+dir.z*p)))
   }
   const covered=(x,z)=>max(near(x,y+2,z),.62*max(0,1-hypot(x-m1.x,z-m1.z)/3.6),.62*max(0,1-hypot(x-m2.x,z-m2.z)/3.2),.55*exp(-min(r.x+r.hx-x,x-r.x+r.hx,r.z+r.hz-z,z-r.z+r.hz)*.9));
   geo('flesh',sheet(new V(r.x-r.hx,y,r.z-r.hz),new V(0,0,1),new V(1,0,0),2*r.hz,2*r.hx,.15,(p,q)=>{const x=r.x-r.hx+q,z=r.z-r.hz+p,k=covered(x,z),v=field.cord(x*.62,1,z*.62),f=field.fbm(x*1.5,4,z*1.5),e=min(r.x+r.hx-x,x-r.x+r.hx,r.z+r.hz-z,z-r.z+r.hz);return min(.10+.30*exp(-e*1.6),(v*v*.30+f*.22)-.36+.52*k)},(p,q,d)=>{const s=.12+.88*soft(-.03,.17,d);return tone(r.x-r.hx+q,y,r.z-r.hz+p).map(v=>v*s)}));
   geo('flesh',sheet(new V(r.x-r.hx,y+r.head,r.z-r.hz),new V(1,0,0),new V(0,0,1),2*r.hx,2*r.hz,.19,(p,q)=>{const x=r.x-r.hx+p,z=r.z-r.hz+q,k=near(x,y+r.head-1,z);return bulge(x,2,z)*1.0-.66+1.0*k+.45*max(0,field(x*.35,8,z*.35)-.55)},(p,q)=>tone(r.x-r.hx+p,y+r.head,r.z-r.hz+q)));
   });
   // The two ends of every ring are one place, so they face one way.
   const closed=(g,rows,round_)=>{const q=g.attributes.normal;for(let i=0;i<=rows;i++){const a=i*(round_+1),b=a+round_,x=q.getX(a)+q.getX(b),y=q.getY(a)+q.getY(b),z=q.getZ(a)+q.getZ(b),l=Math.hypot(x,y,z)||1;q.setXYZ(a,x/l,y/l,z/l);q.setXYZ(b,x/l,y/l,z/l)}};
   // Mounds over whatever the crew left standing.
   const x0=cos,raw=(x,h,z)=>{const [a,b,c]=tone(x,h,z);return [a*2.1+.08,b*.9,c]},mound=(s,extra=0)=>{
     const p=[],c=[],iron=[],idx=[],uv=[],na=112,nr=40,round_=max(1,Math.round(1.6*(s.w+s.d)));
     for(let i=0;i<=nr;i++)for(let k=0;k<=na;k++){const t=i/nr,a=k/na*TAU,q=1/Math.pow(Math.pow(abs(cos(a)),3.2)+Math.pow(abs(sin(a)),3.2),1/3.2),f=field.cord(cos(a)*1.6+s.x,t*2.2,sin(a)*1.6+s.z),e=field.fbm(cos(a)*2.4+s.x,t*4,sin(a)*2.4),g2=field.cord(x0(a)*3.1+s.x,t*3.4+s.z,sin(a)*3.1),rad=(t**.75)*q*(.96+.26*(f-.5)+.20*(g2-.5)+.55*t**7),x=s.x+cos(a)*s.w*rad,z=s.z+sin(a)*s.d*rad,h=(s.top+extra)*Math.pow(max(0,1-t**4.2),.62)*(.66+.42*e+.30*(g2-.4))+.20*f*g2*(1-t)-.06*(t>.98);p.push(x,s.base+h,z);c.push(...raw(x,s.base+h,z));iron.push(0);uv.push(k/na*round_/.62,t*(max(s.w,s.d)+s.top));if(i&&k<na){const b=i*(na+1)+k,d=b-na-1;idx.push(d,d+1,b,d+1,b+1,b)}}
     const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('iron',new T.Float32BufferAttribute(iron,1));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();closed(g,nr,na);geo('flesh',g)
   };
   real(()=>{const [a,,b]=solids(NEST);mound(a,.12);mound(b,.1)});prop('barrel',m1.x+1.25,y+.35,m1.z-1.1,.4,1.05,{rx:1.1,g:.7});prop('crate',m2.x-1.15,y+.1,m2.z+.6,.8,1.2,{rz:.35,g:.8});free('chair',52.6,y+.2,17.4,.6,1,{rz:1.2,g:.6});free('barrel',57.4,y,18.4,1,1.05,{g:.5});free('crate',50.9,y+.1,16.0,1.2,1.1,{g:.5});prop('generator',m1.x-1.3,y+.05,m1.z+1.2,.9,1.1,{rz:.3,g:.7});
   // Roots: off the wall, over the floor, up the beams. Thick where they start.
   const hue=(x,h,z)=>()=>[.17+.12*R(),.018,.014],root=(pts,w0,w1=.02,n=30)=>{
     const salt=R()*9,sides=18,thick=t=>max(.012,(w0+(w1-w0)*t**.8)*(.82+.42*field(t*13+salt,salt,2)));n=Math.round(n*1.8);
     const g=tube(pts,thick,n,sides,(t,a)=>{const v=field(t*17+salt,cos(a*TAU)*2,sin(a*TAU)*2+salt);return [.12+.26*v,.012+.02*v,.012]}),p=g.attributes.position,q=g.attributes.normal,u=g.attributes.uv,round_=max(1,Math.round(w0*3.9));
     // Never a hose: cords run along it, it swells and pinches, and it lies heavy on what is below.
     for(let i=0;i<=n;i++)for(let k=0;k<=sides;k++){const j=i*(sides+1)+k,a=k/sides*TAU+i*.045,t=i/n,w=thick(t),d=w*(.34*field.cord(cos(a)*1.5+salt,sin(a)*1.5,t*3.1)+.30*field(cos(a)*1.3+salt,sin(a)*1.3+4,t*15)-.27);
       p.setXYZ(j,p.getX(j)+q.getX(j)*d,p.getY(j)+q.getY(j)*d*(q.getY(j)<0?.4:1),p.getZ(j)+q.getZ(j)*d);u.setX(j,k/sides*round_/.62)}
     g.computeVertexNormals();closed(g,n,sides);geo('flesh',g)
   };
   real(()=>{const r=plan.rooms.get(NEST),hurt=plan.alcove(NEST);
   for(let i=0;i<17;i++){const a=PI*(.06+.88*i/16)+swing(.08),l=5.5+9*R(),pts=[[hurt.x+cos(a)*(2.3+.5*R()),y+.12+2.2*abs(cos(a))*R(),hurt.z+(abs(cos(a))<.45?-.5:.3)]];for(let k=1;k<=5;k++){const d=2.6+l*k/5,b=a+swing(.22);pts.push([min(r.x+r.hx-.4,max(r.x-r.hx+.4,hurt.x+cos(b)*d)),y+.04+.12*R()*(k<5),max(r.z-r.hz+.6,hurt.z-sin(b)*d*.9)])}root(pts,.17+.13*R(),.02,34)}
   for(let i=0;i<12;i++){const x=hurt.x+swing(11),h=y+r.head-.3,z=hurt.z-.3;root([[hurt.x+Math.sign(x-hurt.x)*(1.8+R()),y+3.4+swing(.8),z],[(hurt.x+x)/2,y+4.6,z-.25],[x,h-.3,z-.6],[x+swing(1.2),h,z-3-3*R()],[x+swing(2),h+.05,z-7-6*R()]],.20+.10*R(),.03,34)}
   });
   for(const [x,z] of [[41,22],[52,31],[56,20],[44,31],[39,30]]){const h=y+r.head-.2,t=R();root([[x,h,z],[x+.15,h-1.2,z+.1],[x+.05+swing(.2),h-2.5-1.6*t,z+swing(.2)]],.09,.012,14)}
   root([[gear.x-1.7,y+.05,gear.z-2.2],[gear.x-1.9,y+1.1,gear.z-.9],[gear.x-1.2,y+2.5,gear.z],[gear.x+.4,y+2.65,gear.z+.8],[gear.x+1.9,y+1.2,gear.z+1.6],[gear.x+2.2,y+.05,gear.z+2.6]],.16,.05);root([[gear.x-2.2,y+.04,gear.z+1.6],[gear.x-1.8,y+1.6,gear.z+1.2],[gear.x-.6,y+2.6,gear.z-.6],[gear.x+1.2,y+2.5,gear.z-1.4],[gear.x+2.1,y+.6,gear.z-2.2]],.12,.04);
   // The crew.
   for(const [x,z,a,s] of [[39.9,35.4,PI,1.35],[54.2,35.62,PI,1.5],[59.85,24,-PI/2,1.3],[36.36,26.4,PI/2,1.35]]){meat('nest',x,y+5.0,z,a,s,s*1.15);mark(MARK.pool,x+(x>58?-.6:x<38?.6:0),y+.05,z-(z>33?.7:0),'up',2.8,2.6)}
   for(const [x,z,s] of [[47.4,28.2,1.3],[41.2,19.4,1.15],[52.4,22.6,1.25],[45.2,24.0,1.0]]){meat('hook',x,y+r.head-.14,z,R()*TAU,s,s*1.5);strap(x,y+r.head-.5,z)};
   for(const [x,z,s] of [[46.6,30.2,1.2],[50.6,29.0,1],[40.2,24.4,1.1],[56.8,32.8,1.1],[44.2,18.2,.9],[53.2,18.8,.95]]){meat('bones',x,y+.05,z,R()*TAU,s);mark(MARK.spill,x,y+.03,z,'up',2.2*s,2.2*s)}
   for(const [x,z,s] of [[48.3,31.8,1.2],[42.4,25.6,1.1],[51.4,25.4,1]])meat('arm',x,y+.06,z,R()*TAU,s);
   trail([[53.6,15.2],[53.0,18.0],[51.2,21.6],[49.4,25.2],[47.6,28.4],[46.4,31.6],[46.1,34.0]],1.3,MARK.crawl,1);trail([[38.2,16.8],[41.4,18.6],[44.2,22.6],[45.6,27.0],[46,31]],1.2,MARK.drag,1);free('mask',52.4,y+.3,20.2,1.2,.95,{rx:-PI/2,g:.6});free('medopen',54.8,y+.1,16.4,.6,1.15,{g:.5});cases(53.8,16.8,y,60,1.2);
   mark(MARK.rage,36.03,y+1.5,22.2,PI/2,1.7,2.1);mark(MARK.wall,40.2,y+1.9,14.03,0,2.7,2.9);mark(MARK.hands,49.6,y+1.2,14.03,0,1,1.3);mark(MARK.craters,58.2,y+2.1,14.03,0,1.8,1.8);
   sag([42,y+6.9,17],[50,y+6.7,18.4],1.2,.026);torn(50,y+6.7,18.4,8);sag([57,y+6.8,20],[56.2,y+2.4,21],-.3,.026);torn(56.2,y+2.4,21,8);
   hung(53.4,y+4.4,18.0,{power:560,tone:'dcd2bc',tilt:.24,drop:2.6});hung(42.4,y+4.7,22.4,{power:430,tone:'d6cdb8',fault:1,tilt:-.12,drop:2.3,ry:PI/2});hung(49.6,y+5.0,29.6,{power:520,tone:'c9d2cc',tilt:.10,drop:2.0,ry:.5});
   // The meat gives off its own dull red, low on the ground.
   lamp({x:46,y:y+1.6,z:32.6,power:84,reach:12,tone:'ff3a1c',fault:2});lamp({x:41.6,y:y+2.3,z:29.4,power:34,reach:8,tone:'ff4a24',fault:2});lamp({x:55.4,y:y+3.2,z:29.6,power:40,reach:9,tone:'ff4420',fault:2})
 }
 // A half ring of stones on a wall, or standing free between two piers when no wall is given.
 const ringStones=(rad,thick,n,put)=>{for(let i=0;i<n;i++){const a=PI*(i+.5)/n;put(cos(a)*(rad+thick/2),sin(a)*(rad+thick/2),a,PI*(rad+thick)/n+.02)}};
 const blind=(s,u,v,rad,id='vault',deep=.30)=>ringStones(rad,.46,15,(p,q,a,long)=>s.on(id,u+p,v+q,.46,long,deep,deep/2,{...(s.dx?{rx:-a}:{rz:a}),k:.8+.3*R()}));
 const span=(x0,z0,x1,z1,y,id='vault',deep=.95)=>{const alongX=abs(x1-x0)>abs(z1-z0),c=alongX?(x0+x1)/2:(z0+z1)/2,rad=(alongX?abs(x1-x0):abs(z1-z0))/2-.72;ringStones(rad,.5,17,(p,q,a,long)=>alongX?box(id,c+p,y+q,z0,.5,long,deep,{rz:a,k:.75+.3*R()}):box(id,x0,y+q,c+p,deep,long,.5,{rx:-a,k:.75+.3*R()}));return y+rad+.5};
 const wheel=(x,y,z,yaw,r,id='pipe',w=.03)=>{const g=new T.TorusGeometry(r,w,8,26);g.rotateY(yaw);g.translate(x,y,z);geo(id,g)};

 function cistern(){
   const r=room(CISTERN),faces=shell(r,{low:'brick',split:4.7,every:5.6,post:'brick',band:null,floor:false,top:'vault'}),[east,west,south,north]=faces,y=r.y,{x0,x1,z0,z1,step}=r.pit,[p1,p2,p3,p4,pump,pile,stack]=solids(CISTERN);
   // The floor around the basin, and the two steps that go down into it.
   const slab=(a,b,c,d,top,id='slab')=>box(id,(a+b)/2,top-.45,(c+d)/2,b-a,.9,d-c,{k:.9+.1*R()});
   slab(-60.3,x0,13.7,36.3,y);slab(x1,-35.7,13.7,36.3,y);slab(x0,x1,13.7,z0,y);slab(x0,x1,z1,36.3,y);
   slab(x0,x0+1,z0,z1,y-step,'pier');slab(x1-1,x1,z0,z1,y-step,'pier');slab(x0+1,x1-1,z0,z0+1,y-step,'pier');slab(x0+1,x1-1,z1-1,z1,y-step,'pier');slab(x0+1,x1-1,z0+1,z1-1,y-2*step,'pier');
   for(const [a,b,c,d] of [[x0,x1,z0,z0],[x0,x1,z1,z1],[x0,x0,z0,z1],[x1,x1,z0,z1]])box('rust',(a+b)/2,y-.035,(c+d)/2,max(.12,b-a),.09,max(.12,d-c),{k:.7});
   for(const p of [p1,p2,p3,p4]){box('brick',p.x,y+4.0,p.z,1.5,9.2,1.5);box('pier',p.x,y-.12,p.z,1.86,.9,1.86,{k:.7});box('pier',p.x,y+5.1,p.z,1.80,.34,1.80,{k:.8});box('dark',p.x,y+2.3,p.z,1.60,.12,1.60,{k:.7});for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])mark(MARK.grime,p.x+a*.75,y+1.0,p.z+b*.75,atan2(a,b),1.5,3.0,0,1)}
   for(const [a,b] of [[p1,p3],[p2,p4]]){const top=span(a.x,a.z,b.x,b.z,y+5.25);box('vault',(a.x+b.x)/2,(top+y+r.head)/2-.1,a.z,7,y+r.head-top+.3,.8,{k:.8})}
   for(const [a,b] of [[p1,p2],[p3,p4]]){const top=span(a.x,a.z,b.x,b.z,y+5.25);box('vault',a.x,(top+y+r.head)/2-.1,(a.z+b.z)/2,.8,y+r.head-top+.3,5.5,{k:.8})}
   // Niches between the pilasters. Two of them hold the mouths of the drains.
   const drains=[];real(()=>{for(const s of [faces.now[2],faces.now[1],faces.now[3]])for(const list of s.posts)for(let i=1;i<list.length;i++){const w=list[i]-list[i-1],u=(list[i]+list[i-1])/2;if(w>3.4){blind(s,u,4.2,min(2.0,w/2-.62));if(s===faces.now[2])drains.push([s,u,2.5])}}});
   real(()=>{for(const [s,u,v] of [drains[0],drains.at(-1)]){const [x,z]=s.at(u,.05),yaw=s.yaw;wheel(x,y+v,z,yaw,.92,'pipe',.13);add('pit','p',lay(x+sin(yaw)*.06,y+v,z+cos(yaw)*.06,0,yaw,0,1.55,1.55,1),[1,1,1]);for(let i=-2;i<=2;i++)box('rust',x+cos(yaw)*i*.32,y+v,z+.12*cos(yaw)-sin(yaw)*i*.32,.05,1.7,.05,{k:.7});mark(MARK.grime,x+sin(yaw)*.02,y+.9,z+cos(yaw)*.02,yaw,2.2,2.6,0,1)}});
   // Mains along the ceiling, and the pump that gave up.
   pipe([[-59.3,y+6.9,14.6],[-59.3,y+6.9,35.4]],.30);pipe([[-36.7,y+6.6,20],[-36.7,y+6.6,35.4],[-58,y+6.6,35.4]],.24);pipe([[-38.2,y+1.0,26.2],[-36.7,y+1.0,26.2],[-36.7,y+6.6,26.2]],.18);pipe([[-40.5,y+.15,23.2],[-42.6,y+.15,23.2],[-42.6,y-.7,23.2]],.13);lump(-41.55,23.2,1.15,.16,.28);
   {const {x,z}=pump;blob(x,y,z,3.8,5.6);box('pier',x,y+.16,z,2.3,.34,3.7,{k:.8});cyl('rust',x,y+.98,z-.35,.60,1.7,PI/2,0,0,.9);for(const q of [-.85,.85])cyl('dark',x,y+.98,z-.35+q,.70,.14,PI/2);cyl('dark',x,y+.86,z+1.15,.40,1.15,PI/2);for(let i=0;i<6;i++)box('black',x,y+.86,z+.72+i*.17,.86,.86,.05,{k:.8});box('plate',x-.7,y+.7,z+1.2,.4,.7,.7,{k:.8});wheel(x-.72,y+1.15,z-.35,PI/2,.34,'copper',.028);prop('valve',x-.55,y+1.55,z-1.0,-PI/2,1.4);prop('powerbox',x+.95,y+.35,z+1.3,-PI/2,1.4);torn(x-.7,y+1.05,z+1.2,7)}
   crates(pile,{open:.3});drums(stack);
   for(const [n,x,h,z,a,q,o] of [['barrel',-40.3,.3,20.8,.8,1.05,{rx:PI/2}],['barrel',-48.6,-.1,29.0,.4,1.05,{rx:PI/2,g:.4}],['crate',-53.6,-.1,24.9,.6,1.1,{}],['crate',-57.6,.1,30.8,.6,1.1,{}],['crateopen',-58.4,.1,32.4,2,1.1,{}],['keg',-38.0,.05,31.4,1,1,{}],['propane',-44.4,.2,32.6,1,1,{rz:PI/2}],['chair',-41.0,.1,33.2,2.4,1,{}],['stool',-46.8,-.1,25.6,1,1,{rz:1.5}],['truck',-37.6,.2,22.0,1.6,1.08,{rx:-.4}],['mask',-43.6,.2,19.0,1,.95,{rx:PI/2}],['pipeshort',-41.4,.3,27.6,1,1.2,{rx:1.5}],['pipeshort',-42.0,.3,28.3,2,1.2,{rx:1.5}],['valve',-40.6,.3,28.0,2,1.1,{rx:1}],['medopen',-37.8,.1,20.2,1,1.15,{g:.5}]])free(n,x,y+h,z,a,q,o);
   // They dragged them to the water. Not all of them sank.
   for(const [x,z,a,open] of [[-50.6,22.6,.7,1],[-47.6,26.9,2.2,0],[-54.2,29.2,1.2,0]]){const g=bag(open,field);g.rotateY(a);g.translate(x,y-.52,z);geo('vinyl',g)}
   for(const [x,z,a] of [[-39.0,30.0,.3],[-38.1,29.2,.1]]){const g=bag(false,field);g.rotateY(a);g.translate(x,y+.01,z);geo('vinyl',g);blob(x,y,z,1.3,2.6,a);lump(x,z,.4,1,.24)}
   trail([[-36.8,16.7],[-38.6,17.6],[-40.0,19.2],[-41.2,21.4],[-42.2,23.0]],1.1,MARK.drag,1);trail([[-47,14.8],[-47.4,17.2],[-48.0,19.6]],1.0,MARK.crawl,.9);mark(MARK.pool,-41.0,y,21.0,'up',2.2,2.4);mark(MARK.steps,-43.8,y,17.2,'up',1.6,2.2,1.2,.8);mark(MARK.spill,-57.6,y,21.4,'up',1.9,1.9);
   meat('hook',-49,y+7.75,p1.z,.6,1.25,1.7);strap(-49,y+7.5,p1.z,.04);meat('hook',p3.x,y+6.95,25.5,1.9,1.1,1.5);strap(p3.x,y+6.7,25.5,.04);
   {const [x,z]=west.at(-6.6,.02);mark(MARK.wall,x,y+1.8,z,west.yaw,2.4,2.8);const [a,b]=west.at(8.4,.02);mark(MARK.rage,a,y+1.6,b,west.yaw,1.6,2.0);const [c,d]=north.at(5.4,.02);mark(MARK.craters,c,y+2.0,d,north.yaw,1.8,1.8);const [e,f]=south.at(.2,.02);mark(MARK.hands,e,y+1.2,f,south.yaw,1,1.3);mark(MARK.spray,e+1.6,y+1.7,f,south.yaw,2.3,2.3)}
   rubble(-58.4,17.6,y,20,1.3);rubble(-41.4,34.6,y,16,1.1);cases(-40.4,18.6,y,44,1.3);
   sag([-59,y+7.6,17],[-49,y+7.4,16.2],1.1,.026);sag([-49,y+7.4,16.2],[-37,y+7.5,17.6],1.3,.026);sag([-49,y+7.2,25.5],[-49.2,y+4.9,25.5],-.05,.024);
   hung(-49.0,y+4.6,25.5,{power:1500,tone:'c8dcd4',drop:3.6,reach:24,ry:.35});hung(-39.4,y+4.6,31.4,{power:820,tone:'c6dacc',drop:3.8,ry:PI/2,tilt:.12});hung(-56.4,y+4.8,16.8,{power:300,tone:'d8d2b4',drop:3.8,fault:1,tilt:-.1});
   mounted(west,5.6,3.2,{power:120,tone:'ffc998',off:.34});mounted(north,8.4,3.6,{power:130,tone:'ffc998'});mounted(south,9.6,3.2,{power:110,tone:'ffc998'})
 }

 function mess(){
   const r=room(MESS),faces=shell(r,{low:'oxide',high:'cream',split:1.35,ground:'tile',top:'slab',every:50,post:'none',band:'trim'}),[east,west,south,north]=faces,[w0,w1,hatch,w2,range,fridge,t1,t2,t3,over]=solids(MESS),h=r.head;
   for(const w of [w0,w1,w2])partition(w,'oxide','cream',1.35);
   // The serving hatch: a counter, the wall above it and a shutter that came halfway down.
   box('oxide',hatch.x,.48,hatch.z,2*hatch.w,.96,.5);box('steel',hatch.x,1.0,hatch.z,2*hatch.w+.1,.06,.78,{k:.9});box('cream',hatch.x,(2.25+h)/2,hatch.z,2*hatch.w,h-2.25,.3);box('dark',hatch.x,2.25,hatch.z,2*hatch.w,.12,.42);for(const q of [-1,1])box('dark',hatch.x+q*(hatch.w-.05),1.6,hatch.z,.12,1.3,.42);
   for(let i=0;i<5;i++)box('sheet',hatch.x-1.5,2.12-i*.16,hatch.z+.17,5.6,.15,.035,{rz:-.035-.006*i,k:.8+.2*R(),g:i>2?.5:.1});
   // White tile wherever the kitchen is.
   for(const [x,z,w,d] of [[49,-35.97,24,.06],[37.03,-32.6,.06,6.8],[60.97,-32.6,.06,6.8]])box('metro',x,1.5,z,w,3.0,d);for(const w of [w0,w1,w2])box('metro',w.x,1.5,w.z-w.d-.03,2*w.w,3.0,.06);box('metro',hatch.x,.48,hatch.z-.28,2*hatch.w,.96,.06);
   for(const [x,z,w,d] of [[49,-35.93,24,.05],[37.07,-32.6,.05,6.8],[60.93,-32.6,.05,6.8]])box('trim',x,3.03,z,w,.07,d+.03);
   // Ranges, hoods and what was cooking.
   {const n=5,w=2*range.w/n;blob(range.x,0,range.z,10.4,2.6);for(let i=0;i<n;i++){const x=range.x-range.w+(i+.5)*w,z=range.z+range.d;
     box('dark',x,.47,range.z,w-.03,.86,.98);box('steel',x,.92,range.z,w-.01,.05,1.04,{k:.8});box('plate',x,.42,z-.0,w-.24,.54,.05,{k:.8,g:R()<.4?.5:.1});box('trim',x,.72,z+.03,w-.4,.035,.05);for(let q=-2;q<=2;q++)cyl('black',x+q*.24,.83,z+.02,.032,.05,PI/2);
     for(const a of [-.4,.4])for(const b of [-.24,.24]){wheel(x+a,.955,range.z+b,0,.15,'copper',.012);for(const c of [0,1])box('black',x+a,.965,range.z+b,c?.03:.40,.02,c?.40:.03)}}
    box('plate',range.x,2.42,range.z+.02,2*range.w+.3,.10,1.24,{k:.7});for(const [a,b,c] of [[2.62,1.12,.34],[2.94,.86,.32],[3.24,.62,.30]])box('plate',range.x,a,range.z-.05,2*range.w+.2-(a-2.4)*.7,c,b,{k:.75});for(let i=0;i<8;i++)box('gridiron',range.x-4+i*1.14,2.36,range.z+.05,1.05,.04,1.0,{k:.7});for(const q of [-2.4,2.4])box('dark',range.x+q,(3.3+h)/2,range.z-.05,.6,h-3.3,.5);
    for(const [x,q,a] of [[-3.4,.1,0],[-2.1,-.1,1],[.3,.1,2],[2.5,.05,0]])free('pot',range.x+x,1.0,range.z+q,a,1+.2*R(),{g:.1});mark(MARK.scorch,range.x+.4,1.7,-35.93,0,2.6,1.6)}
   // A shelf of tins, a table to cut on, and a drain in the floor.
   for(let i=0;i<6;i++){box('gridiron',44.2+i*1.4,.012,-32.4,1.34,.05,.9,{k:.7+.3*R()})}box('black',47.7,-.02,-32.4,8.4,.05,.96);
   for(const [n,x,y,z,a,q,o] of [['pot',45.6,.3,-33.2,1,1.1,{rx:1.4}],['pot',51.6,.3,-31.6,2,1,{rz:2}],['tray',46.4,.3,-31.2,.4,1,{}],['tray',49.4,.3,-30.6,1.4,1,{rx:.7}],['crate',39.0,.0,-35.0,.1,1.15,{}],['crate',39.1,.38,-34.9,.3,1.15,{}],['crate',40.3,.0,-35.2,.05,1.15,{}],['crateopen',58.2,.0,-35.2,.3,1.15,{}],['propane',54.0,.0,-35.4,1,1.1,{}],['propane',54.6,.0,-35.3,2,1.1,{}],['keg',56.4,.0,-35.2,1,1,{}],['truck',38.0,.1,-31.2,1.7,1.08,{rx:-.3}]])free(n,x,y,z,a,q,o);
   for(const [x,a,q] of [[47.6,.2,1],[48.4,.9,1],[52.4,.1,1],[53.1,1.2,1]])free('tray',x,1.12,hatch.z+.1,a,q);free('pot',51.2,1.1,hatch.z,0,1.1);
   // The cold store. Whatever was put in it, it was not food.
   {const n=3,w=2*fridge.d/n,x=fridge.x-fridge.w;blob(fridge.x,0,fridge.z,2.4,5);box('plate',fridge.x+.05,1.02,fridge.z,1.1,2.02,2*fridge.d,{k:.9});for(let i=0;i<n;i++){const z=fridge.z-fridge.d+(i+.5)*w;box('black',x+.04,1.05,z,.05,1.82,w-.10);if(i===1){box('plate',x-.42,1.05,z+w/2-.06,.90,1.78,.09,{ry:.35,g:.7});meat('arm',x+.1,.62,z,1.2,1);mark(MARK.pool,x-.8,0,z+.1,'up',2.6,2.3)}else{box('plate',x-.02,1.05,z,.09,1.80,w-.07,{k:1,g:.3});box('trim',x-.09,1.1,z+w*.34,.05,.5,.05,{k:.6})}}mark(MARK.hands,x-.075,1.2,fridge.z-w,-PI/2,.8,1.0)}
   // Long tables, bolted down. Nobody finished eating.
   const board=(t,k=1)=>{box('steel',t.x,.755,t.z,2*t.w,.045,2*t.d,{k:.85*k});box('dark',t.x,.70,t.z,2*t.w-.1,.07,2*t.d-.12);for(const q of [-.86,0,.86]){for(const e of [-1,1])box('dark',t.x+q*t.w,.35,t.z+e*(t.d-.12),.055,.70,.055);box('dark',t.x+q*t.w,.12,t.z,.05,.05,2*t.d-.24)}blob(t.x,0,t.z,2*t.w+.8,2*t.d+1.2)};
   for(const t of [t1,t2,t3])board(t);
   for(const [t,list] of [[t1,[-1.8,-.7,.9]],[t2,[-1.5,.2,1.7]],[t3,[-1.2,.8]]])for(const q of list){free('tray',t.x+q,.84,t.z+swing(.16),swing(.5));if(R()<.3)free('pot',t.x+q+.45,.84,t.z+swing(.1),0,.62)}
   mark(MARK.pool,t2.x+.2,.782,t2.z,'up',1.5,.80);mark(MARK.spill,t2.x+.4,0,t2.z+.9,'up',1.9,1.9);mark(MARK.hands,t3.x-.6,.782,t3.z,'up',.8,.7,1);
   {const {x,z}=over;blob(x,0,z,2.4,4);box('steel',x-.05,.55,z,.05,1.08,3.0,{rz:.10,k:.85,g:.4});box('dark',x+.03,.55,z,.07,.9,2.8,{rz:.10});for(const q of [-1.25,0,1.25])for(const v of [.16,.94])box('dark',x+.40,v-.02,z+q,.70,.055,.055,{rz:.10});mark(MARK.shots,x-.10,.6,z-.5,-PI/2,1.2,.9);mark(MARK.claws,x-.11,.6,z+.8,-PI/2,1.0,.9);cases(x+.9,z,0,70,1.0)}
   // Chairs, the way they were left when everybody got up at once.
   for(const [x,z,a,rx,rz] of [[43.9,-18.7,PI,0,0],[45.2,-18.6,3.0,0,0],[46.8,-18.4,2.2,0,0],[44.2,-20.6,.1,0,0],[46.1,-20.9,-.5,-1.4,0],[50.1,-18.6,3.3,0,0],[51.9,-18.3,2.5,0,1.4],[53.2,-20.6,.2,0,0],[51.0,-20.8,.4,-1.45,0],[43.8,-25.8,.1,0,0],[45.2,-25.9,-.2,0,0],[46.6,-26.3,.9,0,-1.4],[44.0,-23.8,3.1,0,0],[46.0,-23.4,2.6,-1.5,0],[48.9,-22.4,1.0,0,1.5],[55.6,-25.8,-1.9,0,0],[57.6,-20.8,.8,-1.4,0],[41.2,-26.9,1.1,0,1.4],[56.8,-31.4,2.0,0,0]])free('chair',x,rx||rz?.35:.0,z,a,1,{rx,rz,g:R()<.25?.5:.05});
   free('mask',55.0,.3,-24.0,.8,.95,{rx:PI/2});free('medbox',55.4,.0,-23.2,.4,1.15);free('medopen',54.6,.1,-25.4,1.4,1.15,{g:.6});free('medlid',55.2,.1,-26.2,1.1,1.1);
   trail([[55.2,-24.6],[56.8,-25.4],[58.2,-26.2],[59.2,-26.6]],1.0,MARK.drag,1);trail([[57.8,-16.6],[57.0,-19.0],[55.8,-21.6],[55.0,-23.4]],.9,MARK.crawl,.9);mark(MARK.pool,55.1,0,-24.8,'up',2.2,2.1);
   // Bullet holes on the side they fired at.
   for(const [z,y,w,id] of [[-18.2,1.9,1.7,MARK.craters],[-26.4,1.6,1.6,MARK.craters],[-27.4,2.7,1.4,MARK.blast]]){const [x,q]=west.at(z-r.z,.02);mark(id,x,y,q,west.yaw,w,w,R()*6)}
   {const [x,z]=west.at(8.6,.02);mark(MARK.wall,x,1.6,z,west.yaw,2.3,2.6);const [a,b]=south.at(-7,.02);mark(MARK.spray,a,1.6,b,south.yaw,2.4,2.2);const [c,d]=south.at(-2.2,.02);mark(MARK.grime,c,2.6,d,south.yaw,3.4,4.2);const [e,f]=east.at(7.4,.02);mark(MARK.rage,e,1.5,f,east.yaw,1.6,1.9);mark(MARK.hands,52.8,1.3,-28.83,0,.9,1.2);mark(MARK.wall,41.4+2.0,1.5,-28.83,0,1.9,2.2)}
   rubble(38.0,-18.0,0,16,.9);rubble(41.6,-29,0,16,1.0);rubble(59.6,-18.2,0,12,.7);
   // Low ceiling: ducts, mains and one panel that let go.
   row(10,1.8,i=>[38.6+i*1.8,h-.53,-22.2],(a,b,c,i)=>{if(i!==4)prop('duct',a,b,c,PI/2,1)});prop('duct',45.9,h-1.1,-22.1,PI/2+.1,1,{rx:.5});for(const q of [-.24,.24])strap(45.2,h-.62,-22.15+q);torn(45.0,h-.4,-22.2,6);torn(46.9,h-.4,-22.2,6);
   pipe([[37.4,h-.35,-16.5],[60.6,h-.35,-16.5]],.11);pipe([[37.4,h-.30,-16.95],[54,h-.30,-16.95],[54,h-.30,-28.7]],.07);pipe([[60.6,h-.4,-17],[60.6,h-.4,-24.4]],.16);for(let i=-2;i<=2;i++)beam(r.x+i*4.8,h-.13,r.z+3.2,13.4,true,'dark',.6,.6);
   prop('powerbox',37.25,1.1,-19.6,PI/2,1.5);sag([37.3,1.85,-19.6],[37.3,h-.2,-19.2],-.1,.02);prop('switch',60.95,1.2,-19.4,-PI/2,1.2);
   hung(45.4,2.95,-20.4,{power:330,tone:'f0dcae',drop:1.9,reach:15,ry:.05,cone:1.18});hung(52.4,2.9,-22.6,{power:300,tone:'ecd6a4',drop:1.9,reach:15,tilt:.14,cone:1.18});hung(49.6,3.05,-33.0,{power:360,tone:'d6e2da',drop:1.7,reach:14,fault:1,cone:1.2});
   mounted(south,5.4,2.7,{power:80,tone:'ffc998',reach:11});mounted(east,-6.0,2.8,{power:64,tone:'cfe0cc',reach:10});mounted(west,2.2,2.7,{power:84,tone:'f2e2bc',reach:12})
 }
 if(!plan.made)for(const make of [store,quarters,hall,nest,cistern,mess])make();
 // The two walls of a yard corner do not quite meet.
 own=YARD;base=0;gore=0;for(const s of [-1,1])for(const t of [-1,1])box('dark',s*29.7,6.5,t*33.25,1.6,15,.9,{k:.5});
 warping=false;if(plan.made){plan.seals.forEach((d,i)=>gate(d,i,true));outside()}
 else plan.doors.forEach((d,i)=>gate(d,i));
 if(!plan.made)for(const d of plan.doors){room(d.a===YARD?d.b:d.a);real(()=>way(d))}

 const flow={value:0},fires=[];
 const lent={plan,R,swing,room,walls,box,prop,laid,free,mark,blob,cyl,geo,tube,lamp,lit,lay,add,meat,strap,pipe,sag,torn,rubble,cases,trail,solids,fires,rigid,row,real,hung},hangings=dress(lent);
 if(plan.made)furnish({...lent,...hangings,...builder({...lent,box,field,beam,strips,MARK,base:()=>base,own:()=>own}),sheet,field,mounted,beam,engine,weaver,partition,crates,drums,shelves,brittle,bag,lump,V,T});gore=0;warping=false;
 // ---- What a rift does to the wall it opens in ----------------------------------------------------
 const patches=new Map();
 for(const k of plan.made?plan.islands.map(o=>o.ids[o.ids.length-1]):[STORE,QUARTERS,HALL,NEST,CISTERN,MESS]){
   const o=plan.alcove(k),n=new V(sin(o.yaw),0,cos(o.yaw)),u=new V().crossVectors(new V(0,1,0),n),r=plan.rooms.get(k),off=abs(n.x)>.5?(n.x>0?r.x-r.hx-o.x:r.x+r.hx-o.x)*n.x:(n.z>0?r.z-r.hz-o.z:r.z+r.hz-o.z)*n.z;
   const wide=9,start=new V(o.x,o.y-.05,o.z).addScaledVector(n,off).addScaledVector(u,-wide/2),high=min(r.head,6.6);
   const wall=sheet(start,u,new V(0,1,0),wide,high,.15,(a,b)=>{const x=(a-wide/2)/3.9,y=(b-2.3)/3.7,d=hypot(x,y),c=field.cord(a*.8+k*7,b*.8,3),f=field.fbm(a*1.6,b*1.6,k*3);return .72*c*c+.42*f-.36-.62*d*d+.34*exp(-((d-.62)**2)*24)-1.1*exp(-((d/.46)**4))},(a,b)=>{const v=field.fbm(a*1.7,b*1.7,k);return [.15+.30*v,.012+.03*v,.010+.02*v]});
   const ground=sheet(new V(o.x,o.y,o.z).addScaledVector(n,off).addScaledVector(u,-wide/2),new V().copy(n),u,4.6,wide,.16,(a,b)=>{const x=(b-wide/2)/3.7,d=hypot(x,a/4.1),c=field.cord(a*1.1+k*5,b*1.1,8),f=field.fbm(a*1.9,b*1.9,k*5);return min(.16+.3*exp(-a*2),.34*c*c+.30*f-.24-.42*d*d)},(a,b)=>{const v=field.fbm(a*1.7,b*1.7,k+4);return [.15+.28*v,.012+.03*v,.010+.02*v]});
   const mesh=new T.Mesh(weld([wall,ground]),flesh);mesh.name='Rift / growth '+k;mesh.receiveShadow=true;mesh.visible=false;mesh.userData.out=n.clone();mesh.userData.grown=0;patches.set(k,mesh)
 }

 // ---- Into the scene --------------------------------------------------------------------------------
 const groups=new Map(),white=new T.Color(),bodies={nest:[],hook:[],arm:[],bones:[]};
 for(const k of plan.rooms.keys()){const g=new T.Group();g.name='Rooms / '+called(k);g.matrixAutoUpdate=false;groups.set(k,g);scene.add(g)}
 for(const [k,mesh] of patches)groups.get(k).add(mesh);
 // Pieces with many faces are sorted for every picture: only the copies in sight are sent.
 const packs=[],place=(k,name,geometry,mat,list,{mass,cast=false,receive=true,order=0,tinted=true}={})=>{
   const mesh=new T.InstancedMesh(share(geometry),mat,list.length);mesh.name='Rooms / '+called(k)+' / '+name;
   list.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);if(tinted&&color)mesh.setColorAt(i,white.setRGB(...color))});
   for(const [i,e] of list.entries())if(e.kind){e.mesh=mesh;e.i=i}
   mesh.userData.staticBatch=true;if(mass)mesh.userData.mass=mass;mesh.matrixAutoUpdate=false;mesh.castShadow=cast;mesh.receiveShadow=receive;mesh.renderOrder=order;mesh.computeBoundingSphere();groups.get(k).add(mesh);
   const g=mesh.geometry,faces=(g.index?g.index.count:g.attributes.position.count)/3;if(list.length>1&&faces*list.length>1500&&!/^(bulbs|tubes|brick|tile|chunk|tie|bar)/.test(name)){
     if(!g.boundingSphere)g.computeBoundingSphere();const own=mesh.instanceColor&&list.map(([,c])=>c||[1,1,1]);
     packs.push({k,mesh,balls:list.map(([matrix])=>g.boundingSphere.clone().applyMatrix4(matrix)),batch:packer(mesh,list.length,(slot,i)=>{mesh.setMatrixAt(slot,list[i][0]);if(own){mesh.setColorAt(slot,white.setRGB(...own[i]));mesh.instanceColor.needsUpdate=true}})});for(const e of list)if(e.kind)e.pack=packs[packs.length-1].batch
   }
   return mesh
 };
 const pieceMeat=new Map(),leaves=[],cost={};
 // The free pieces share meshes too, but these move.
 {const sets=new Map();for(const o of loose_.bodies){const key=o.k+'|'+o.name;if(!sets.has(key))sets.set(key,[]);sets.get(key).push(o)}
  for(const [key,list] of sets){const [k,name]=key.split('|'),mesh=new T.InstancedMesh(shapeOf(name),own_[name]?own_[name][1]:skinOf(name),list.length);mesh.name='Rooms / '+called(k)+' / loose '+name;mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
   loose_.house(mesh,list);groups.get(+k).add(mesh)}
  litter(plan);const t0=performance.now();loose_.settle();loose_.reset();cost.settle=performance.now()-t0}
 for(const [key,list] of lots){
   const [kk,kind,id,on]=key.split('|'),k=+kk,before=groups.get(k).children.length;
   if(kind==='box')place(k,id,cube,mats[id],list,{mass:id==='deck'?'deck':'lip',cast:id!=='deck'});
   else if(kind==='prop')place(k,id,get(id).geometry,skinOf(id),list,{mass:'plain',cast:true});
   else if(kind==='form'){const [shape,mat]=id.split('@');place(k,shape+' '+mat,shapes[shape],mats[mat],list,{mass:/^(chunk|tie|bar)/.test(shape)?undefined:'plain',cast:!/^(wave|cap|brick|tile|chunk|tie|bar|slab)/.test(shape)})}
   else if(kind==='rod')place(k,'rod '+id,rod,mats[id],list,{mass:id==='brass'?'plain':'plain',cast:false,tinted:id!=='brass'});
   else if(kind==='blob')place(k,'contact',plane,shade.blob,list,{receive:false,order:1,tinted:false});
   else if(kind==='edge')place(k,'corners',plane,shade.edge,list,{receive:false,order:1,tinted:false});
   else if(kind==='mark')place(k,'marks',plane,marks,list,{order:2});
   else if(kind==='pit')place(k,'openings',plane,pit,list,{receive:false,tinted:false});
   else if(kind==='meat'){if(!pieceMeat.has(id))pieceMeat.set(id,carrion(blight[id][0]));place(k,id,pieceMeat.get(id),hung_,list,{tinted:false})}
   if(on)for(const mesh of groups.get(k).children.slice(before))if(on==='e')exit.leaf.push(mesh);else if(on==='t')exit.hall.push(mesh);else leaves.push([plan.doors[+on.slice(1)],mesh])
 }
 for(const [key,list] of geos){
   const [k,part]=key.split('|'),id=part.replace(/~.$/,'~'),mesh=new T.Mesh(weld(list),loose[id]??=coated[id]());mesh.name='Rooms / '+called(k)+' / '+id;mesh.userData.staticBatch=true;if(id!=='flesh'&&loose[id].side===T.FrontSide)mesh.userData.mass='plain';if(id==='gauze')mesh.renderOrder=3;
   mesh.castShadow=id==='pipe'||id==='vinyl'||id==='silk';mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;mesh.geometry.computeBoundingSphere();groups.get(+k).add(mesh)
 }
 {const sets=new Map();for(const [k,name,matrix] of castPlaces){const key=k+'|'+name;if(!sets.has(key))sets.set(key,[]);sets.get(key).push([matrix])}
  for(const [key,list] of sets){const [k,name]=key.split('|');cast.get(name).forEach((g,level)=>{if(level<1)place(+k,name,g,cast.mat,list,{mass:'plain',cast:true,tinted:false})})}}
 // A thing that broke is drawn no more, until the place is as it was.
 {const nil=new T.Matrix4().makeScale(0,0,0);loose_.onfall((f,p)=>{const redo=new Set();fallen++;for(const e of f.s.look){if(!e.mesh)continue;e.was||=e[0];e[0]=p?nil:e.was;if(e.pack)redo.add(e.pack);else{e.mesh.setMatrixAt(e.i,e[0]);e.mesh.instanceMatrix.needsUpdate=true}}for(const b of redo)b.again()})}
 // Whatever glows takes its colour from the lamp it belongs to, flicker included.
 const glows=[],sets=new Map();
 for(const [i,k,kind,id,matrix] of fixtures){const key=k+'|'+kind+'|'+id;if(!sets.has(key))sets.set(key,[]);sets.get(key).push([matrix,[1,1,1],i])}
 for(const [key,list] of sets){const [k,kind,id]=key.split('|'),mesh=kind==='bulb'?place(+k,'bulbs',bulb,glass,list,{receive:false}):place(+k,'tubes',get(id).geometry,skinOf(id),list,{mass:'plain'});glows.push({k:+k,mesh,ids:list.map(a=>a[2])})}

 for(const o of groups_later){groups.get(YARD).add(o);exit.hall.push(o)}if(exit.lamp>=0)exit.set(0);

 // ---- Water -------------------------------------------------------------------------------------
 {const pools=[];if(plan.made){for(const r of plan.rooms.values())for(const a of r.water||[])pools.push([r.k,a.x0,a.x1,a.z0,a.z1,a.y])}
  else{const {y,pit:{x0,x1,z0,z1,step}}=plan.rooms.get(CISTERN);pools.push([CISTERN,x0+1,x1-1,z0+1,z1-1,y-step-.12])}
  const mat=new T.MeshStandardMaterial({color:0x0b0f0b,roughness:.07,metalness:0,transparent:true,opacity:.86});mat.name='Water';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.flow=flow;shader.uniforms.grimeField={value:m.field};
    shader.vertexShader='varying vec3 vAt;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAt=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='varying vec3 vAt;uniform float flow;uniform sampler2D grimeField;\n'+shader.fragmentShader
     .replace('#include <color_fragment>',`#include <color_fragment>
      vec2 q=vAt.xz;vec3 scum=texture2D(grimeField,q*.17+vec2(flow*.004,-flow*.003)).rgb,bits=texture2D(grimeField,q*.9+scum.rg*.1).rgb;
      float skin=smoothstep(.55,.66,scum.r*.6+bits.g*.4),gore=smoothstep(.50,.72,scum.b*.7+bits.r*.3);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.040,.004,.003),gore*.8);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.034,.022)*(.5+bits.b),skin*.8);diffuseColor.a=mix(.80,.97,max(skin,gore));`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness,.62,skin);')
     .replace('#include <normal_fragment_maps>',`vec2 a=texture2D(grimeField,q*.52+vec2(flow*.021,flow*.013)).rg-.5,b=texture2D(grimeField,q*1.31+vec2(-flow*.027,flow*.019)).gb-.5;
      normal=normalize((viewMatrix*vec4(normalize(vec3((a.x+b.x*.6)*.17,1.,(a.y+b.y*.6)*.17)),0.)).xyz);`)
  };mat.customProgramCacheKey=()=>'water-v1';
  for(const [k,x0,x1,z0,z1,y] of pools){const mesh=new T.Mesh(new T.PlaneGeometry(x1-x0,z1-z0).rotateX(-PI/2),mat);mesh.name='Rooms / water';mesh.position.set((x0+x1)/2,y,(z0+z1)/2);mesh.receiveShadow=true;mesh.renderOrder=3;groups.get(k).add(mesh)}}

 // ---- Fire ------------------------------------------------------------------------------------------
 // Embers in the drum and a few flat flames that turn with their own noise. The light is one more lamp.
 if(fires.length){
   const mat=new T.ShaderMaterial({name:'Fire',transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{flow,grimeField:{value:m.field}},
    vertexShader:'varying vec3 vFire;void main(){vec4 at=instanceMatrix*vec4(position,1.);vFire=vec3(uv,instanceMatrix[3].x*1.7+instanceMatrix[3].z+instanceMatrix[0].x*3.);gl_Position=projectionMatrix*viewMatrix*modelMatrix*at;}',
    fragmentShader:`varying vec3 vFire;uniform float flow;uniform sampler2D grimeField;void main(){
     vec2 p=vec2(vFire.x*2.-1.,vFire.y);float s=vFire.z;
     float a=texture2D(grimeField,vec2(p.x*.16+s,p.y*.20-flow*.62)).r,b=texture2D(grimeField,vec2(p.x*.42-s,p.y*.40-flow*1.15)).g;
     p.x+=(a-.5)*1.5*p.y;float w=(1.-p.y)*.62*(.6+.8*a),body=smoothstep(w,w*.25,abs(p.x))*smoothstep(0.,.10,p.y);
     float heat=body*smoothstep(.30+.42*p.y,.62+.42*p.y,a*.55+b*.60+.18*(1.-p.y));if(heat<.01)discard;
     gl_FragColor=vec4(mix(vec3(1.5,.16,.015),vec3(3.4,1.15,.22),heat*heat*(1.-.7*p.y))*heat,1.);}`});
   const n=fires.length,flames=new T.InstancedMesh(new T.PlaneGeometry(1,1).translate(0,.5,0),mat,n*3),coal=new T.InstancedMesh(new T.CircleGeometry(.27,18).rotateX(-PI/2),new T.MeshBasicMaterial({color:new T.Color(1.5,.20,.03),map:m.field}),n);
   fires.forEach(([x,y,z],i)=>{for(let j=0;j<3;j++)flames.setMatrixAt(i*3+j,lay(x+swing(.05),y-.02,z+swing(.05),0,j*PI/3+.3*i,0,.62,.92-.12*j,1));coal.setMatrixAt(i,lay(x,y,z,0,i,0,1,1,1))});
   flames.renderOrder=4;flames.name='Rooms / flames';coal.name='Rooms / embers';for(const o of [flames,coal]){o.frustumCulled=false;o.matrixAutoUpdate=false;groups.get(YARD).add(o)}
 }

 // ---- Every picture ----------------------------------------------------------------------------------
 // Walk from the room of the camera through every doorway still inside the view, narrowing the view to
 // the doorway each time. Seen from above, because doors reach almost to the lintel.
 const shown=new Set(),turned=a=>atan2(sin(a),cos(a)),yard=[],slits=new Map(),eye=new V(),frustum=new T.Frustum(),clip=new T.Matrix4();let whole=true,at_=null,stamp_=0,seen_='';
 function look(k,x,z,mid,half,depth,from){
   shown.add(k);if(!slits.has(k))slits.set(k,[]);slits.get(k).push(mid,half);if(depth>5)return;
   for(const d of plan.rooms.get(k).doors){
     if(d===from||d.shut)continue;const to=d.a===k?d.b:d.a;
     if(x>d.x0-1.6&&x<d.x1+1.6&&z>d.z0-1.6&&z<d.z1+1.6){look(to,x,z,mid,half,depth+1,d);continue}
     let lo=9,hi=-9;for(const a0 of [d.x0,d.x1])for(const b0 of [d.z0,d.z1]){const a=turned(atan2(a0-x,b0-z)-mid);lo=min(lo,a);hi=max(hi,a)}
     if(hi-lo>PI){look(to,x,z,mid,half,depth+1,d);continue}
     lo=max(lo,-half);hi=min(hi,half);if(hi<=lo)continue;look(to,x,z,mid+(lo+hi)/2,(hi-lo)/2+.02,depth+1,d)
   }
 }
 const ahead=new V(),lamplight=new T.Color();let solo=null,later=null;
 // Is this ball, somewhere in room `k`, in sight through the doorways between? Height plays no part.
 function sees(k,p,r){
   if(whole||k===at_)return true;const list=slits.get(k);if(!list)return false;
   const x=p.x-eye.x,z=p.z-eye.z,d=hypot(x,z);if(d<r+.5)return true;
   const a=atan2(x,z),w=asin(r/d)+.03;for(let i=0;i<list.length;i+=2)if(abs(turned(a-list[i]))<=list[i+1]+w)return true;
   return false
 }
 function reveal(cam){
   shown.clear();slits.clear();whole=solo!==null||!cam;
   if(solo!==null){
     // A picture of a place as it will be: what its open doors will let one see is in it too.
     shown.add(solo);if(later!==null)for(const d of plan.rooms.get(solo).doors)if(!plan.closed(d,later))shown.add(d.a===solo?d.b:d.a)
   }
   else if(!cam)for(const k of plan.rooms.keys())shown.add(k);
   else{
     const k=at_=roomAt(cam.position.x,cam.position.z);eye.copy(cam.position);cam.getWorldDirection(ahead);const flat=hypot(ahead.x,ahead.z),half=atan(tan(cam.fov*PI/360)*max(1,cam.aspect));
     if(flat<.5)look(k,cam.position.x,cam.position.z,0,PI,0,null);else look(k,cam.position.x,cam.position.z,atan2(ahead.x,ahead.z),min(PI,half/flat+.12),0,null)
   }
   for(const [k,g] of groups)g.visible=shown.has(k);for(const [d,mesh] of leaves)mesh.visible=later!==null?plan.closed(d,later):!!d.shut;for(const o of yard)o.visible=shown.has(YARD);
   const few=!whole&&device.pack;if(few)frustum.setFromProjectionMatrix(clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
   for(const {k,mesh,balls,batch} of packs)if(!few)batch.restore();else if(shown.has(k)&&mesh.visible)batch.show(i=>frustum.intersectsSphere(balls[i])&&sees(k,balls[i].center,balls[i].radius));
   // Changes with every room and every gate that comes or goes: a shadow that was kept is then out of date.
   const now=[...shown].join()+(plan.made?'':'/'+plan.doors.map(d=>+!!d.shut).join(''));if(now!==seen_){seen_=now;stamp_++}
 }
 // `route` lists the points of the way to the open rift, `sick` the room it is in.
 let route=null,sick=-1;
 function lead(points,k){route=points;sick=k}
 function update(practical,cam,dt=0){
   reveal(cam);flow.value+=dt;if(exit.sky){exit.sky.userData.flow.value=flow.value;practical[exit.lamp].power=max(.001,680*exit.k**1.4)}
   for(const l of practical){
     let want=0;if(route)for(const [x,z] of route)if(hypot(l.p.x-x,l.p.z-z)<(l.cone?6.5:8.5)){want=1;break}
     l.alarm+=((l.cone?0:want)-l.alarm)*min(1,dt*1.1)
   }
   for(const {k,mesh,ids} of glows){if(!shown.has(k))continue;ids.forEach((id,i)=>{const l=practical[id];if(l)mesh.setColorAt(i,lamplight.copy(l.color).multiplyScalar((l.cone?5.2:3.6)*(.012+.988*l.level)))});mesh.instanceColor.needsUpdate=true}
   for(const [k,mesh] of patches){const u=mesh.userData;u.grown+=((k===sick?1:0)-u.grown)*min(1,dt*(k===sick?.8:.35));mesh.visible=u.grown>.02;if(mesh.visible)mesh.position.copy(u.out).multiplyScalar(-.75*(1-u.grown)).add(ahead.set(0,-.35*(1-u.grown),0))}
 }
 loose_.gate(k=>shown.has(k));
 return {update,lead,shown,sees,exit,get mark(){return stamp_+fallen*2**30+exit.k*.5},yard,groups,patches,loose:loose_,cost,only(k,stage=null){solo=k;later=stage;reveal(null)}}
}
