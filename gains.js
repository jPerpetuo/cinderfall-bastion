// Prototype. The upgrades of a run: what each one does at each of its three levels, and which three
// are put on the table. Nothing here draws or moves anything.
const pick=(list,n)=>list[Math.min(n,list.length-1)];
// How many others the plasma reaches, and what it does to each.
const LEAP=[[0,0],[2,40],[3,40],[3,48]];
export const GAINS=[
 {id:'ram',group:'Movement',name:'TRAMPLE',v:[91,180,250,320],text:v=>`Dash into an enemy: ${v} damage and it is thrown back`},
 {id:'air',group:'Movement',name:'UPDRAFT',v:[0,1,2,2],text:(v,n)=>'Kill while in the air: '+['','one dash comes back','both dashes come back','both dashes and 4 shells come back'][n]},
 {id:'fall',group:'Movement',name:'IRON FALL',v:[0,5,6.2,7.4],text:v=>`Land from a double jump: everything within ${Math.round(v)} m is thrown back`},
 {id:'close',group:'Shotgun',name:'POINT BLANK',v:[0,.25,.4,.55],text:v=>`Shotgun deals +${Math.round(v*100)}% within 5 m`},
 {id:'shell',group:'Shotgun',name:'MARROW SHELLS',v:[0,2,3,4],text:v=>`A shotgun kill on a weak point gives back ${v} shells`},
 {id:'bounce',group:'Shotgun',name:'RICOCHET',v:[0,.4,.55,.7],text:v=>`Pellets that miss leave the wall or the floor for the nearest enemy, ${Math.round(v*100)}% damage`},
 {id:'arc',group:'Plasma',name:'ARC',v:[0,4,4,3],text:(v,n)=>`Every ${v===3?'3rd':'4th'} plasma hit jumps to ${LEAP[n][0]} other enemies nearby, ${LEAP[n][1]} damage each`},
 {id:'mark',group:'Plasma',name:'BRAND',v:[0,.6,.9,1.25],text:v=>`Plasma marks its target. The next shotgun blast on it deals +${Math.round(v*100)}%`},
 {id:'plate',group:'Body',name:'CARAPACE',v:[75,125,160,200],text:v=>`Armor holds up to ${v}, and it is filled now`},
 {id:'reflex',group:'Body',name:'REFLEX',v:[0,1.3,1.9,2.5],text:v=>`Dash out of a blow: enemies slow down for ${v} s`},
 {id:'blood',group:'Pact',name:'BAD BLOOD',v:[0,.25,.4,.55],text:(v,n)=>`All damage +${Math.round(v*100)}%. `+(n>1?'No more life is lost':'Life drops by a quarter')},
 {id:'hunger',group:'Pact',name:'LEECH',v:[0,.04,.06,.08],text:(v,n)=>`${Math.round(v*100)}% of the damage dealt comes back as life.`+(n>1?'':' Life no longer returns by itself')}
];
// What the carriers grow. Each is a small, plain gain, they add up over the whole run, and every one has a
// ceiling. `step` is one of them, `most` the sum of all.
export const BITS=[
 {id:'life',step:10,most:100,text:n=>`+${n} LIFE`},
 {id:'mend',step:15,most:120,text:n=>`+${n}% RECOVERY`},
 {id:'pace',step:2.5,most:20,text:n=>`+${n}% SPEED`},
 {id:'rate',step:4,most:32,text:n=>`+${n}% FIRE RATE`},
 {id:'load',step:2,most:16,text:n=>`+${n} SHELLS HELD`},
 {id:'hide',step:4,most:48,text:n=>`-${n}% DAMAGE TAKEN`}
];
// The colour of each one: in the folds of its organ, on its sign, and in the ring when it works.
export const HUE={ram:'#e0a468',air:'#a4d4ff',fall:'#b4bcc6',close:'#ff5340',shell:'#f3e3b4',bounce:'#ffcf3f',arc:'#8b86ff',mark:'#ff8a2b',plate:'#a3bd62',reflex:'#57e2cf',blood:'#e0162c',hunger:'#c077e6',
 life:'#4fe070',mend:'#2fdcc4',pace:'#4fa8ff',rate:'#ffd02e',load:'#fff0cf',hide:'#a07dff'};
export function makeKit(s,cue=()=>{}){
 const level={},bits={},marks=new WeakMap(),used=new Set();let shots=0,sip=0;
 const at=id=>pick(GAINS.find(g=>g.id===id).v,level[id]||0);
 function clear(){for(const k in level)delete level[k];for(const k in bits)delete bits[k];s.signs.length=0;shots=sip=0;s.plate=75;s.vow=false;s.morsel=null;apply()}
 const sum=id=>(bits[id]||0)*BITS.find(b=>b.id===id).step;
 function apply(){s.pace=1+sum('pace')/100;s.haste=1+sum('rate')/100;s.pouch=24+sum('load');s.tough=1-sum('hide')/100;s.heal=1+sum('mend')/100}
 // `n` different ones that can still grow.
 function draw(R,n){const open=BITS.filter(b=>sum(b.id)<b.most&&!(b.id==='mend'&&s.vow)),out=[];while(out.length<n&&open.length)out.push(open.splice(R()*open.length|0,1)[0].id);return out}
 function feed(id){
   const b=BITS.find(b=>b.id===id);if(sum(id)<b.most){bits[id]=(bits[id]||0)+1;if(id==='life'){s.full+=b.step;s.hp=Math.min(s.full,s.hp+b.step)}if(id==='load')s.ammo=Math.min(s.pouch+b.step,s.ammo+b.step);apply()}
   s.morsel={id,title:b.text(b.step),t:2.4}
 }
 // Three from three different groups, and never one that is already full.
 function offer(R){
   const open=GAINS.filter(g=>(level[g.id]||0)<3),groups=[...new Set(open.map(g=>g.group))],out=[];
   while(out.length<3&&groups.length){
     const group=groups.splice(R()*groups.length|0,1)[0],from=open.filter(g=>g.group===group),g=from[R()*from.length|0],n=(level[g.id]||0)+1;
     out.push({id:g.id,group,name:g.name,level:n,text:g.text(g.v[n],n)})
   }
   return out
 }
 function take(id){
   level[id]=(level[id]||0)+1;const o=s.signs.find(o=>o.id===id);if(o){o.level=level[id];o.t=s.t}else s.signs.push({id,level:1,t:s.t,used:-9});
   if(id==='plate'){s.plate=at('plate');s.armor=s.plate}
   if(id==='blood'&&level.blood===1){s.full=Math.round(s.full*.75);s.hp=Math.min(s.hp,s.full)}
   if(id==='hunger')s.vow=true
 }
 // What a blow is worth once every upgrade had its say.
 function deal(e,dmg,far,gun,force){
   if(level.blood)dmg*=1+at('blood');
   if(force)return dmg;
   if(gun===0){
     if(level.close&&far<5.6){dmg*=1+at('close');cue(.8,'close')}
     // One blast uses the brand up.
     if(level.mark&&(marks.get(e)??-9)>s.t){dmg*=1+at('mark');used.add(e);cue(1.15,'mark')}
   }else if(level.mark)marks.set(e,s.t+5);
   return dmg
 }
 // Part of every blow comes back. Only whole points are given, the rest waits for the next one.
 function drink(dmg){if(!level.hunger||s.hp<=0||s.hp>=s.full)return;sip+=dmg*at('hunger');const n=Math.floor(sip);sip-=n;s.hp=Math.min(s.full,s.hp+n)}
 function killed(weak,gun){
   if(level.shell&&weak&&gun===0){cue(1.35,'shell');s.ammo=Math.min(s.pouch,s.ammo+at('shell'))}
   if(level.air&&!s.grounded){cue(1.4,'air');s.dashes=Math.min(2,s.dashes+at('air'));if(level.air>2)s.ammo=Math.min(s.pouch,s.ammo+4)}
   if(level.hunger&&s.hp<s.full)cue(.9,'hunger')
 }
 return {level,bits,sum,draw,feed,at,clear,spent(){for(const e of used)marks.delete(e);used.clear()},offer,take,deal,drink,killed,marked:e=>(marks.get(e)??-9)>s.t,
   leaps(){if(!level.arc||++shots<at('arc'))return 0;shots=0;return LEAP[level.arc][0]},spark:()=>LEAP[level.arc||0][1],
   tally:()=>BITS.filter(b=>bits[b.id]).map(b=>b.text(sum(b.id))),
   list:()=>GAINS.filter(g=>level[g.id]).map(g=>g.name+' '+'I'.repeat(level[g.id]))}
}
