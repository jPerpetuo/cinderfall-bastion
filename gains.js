// Prototype. The upgrades of a run: what each one does at each of its three levels, and which three
// are put on the table. Nothing here draws or moves anything.
const pick=(list,n)=>list[Math.min(n,list.length-1)];
export const GAINS=[
 {id:'ram',group:'Movement',name:'TRAMPLE',v:[91,260,380,520],text:(v,n)=>n>1?'Dash hits even harder':'Dash through them throws them'},
 {id:'air',group:'Movement',name:'UPDRAFT',v:[0,1,2,2],text:(v,n)=>'Kills in the air refill '+(v>1?'both dashes':'a dash')},
 {id:'fall',group:'Movement',name:'IRON FALL',v:[0,120,200,280],text:()=>'Heavy landings burst'},
 {id:'close',group:'Shotgun',name:'POINT BLANK',v:[0,.6,.9,1.25],text:v=>'Shotgun +'+Math.round(v*100)+'% up close'},
 {id:'shell',group:'Shotgun',name:'MARROW SHELLS',v:[0,1,2,3],text:v=>'Weak points give back '+(v>1?v+' shells':'the shell')},
 {id:'bounce',group:'Shotgun',name:'RICOCHET',v:[0,.7,.85,1],text:()=>'Pellets leave the wall once'},
 {id:'arc',group:'Plasma',name:'ARC',v:[0,5,4,3],text:(v,n)=>'Plasma leaps to '+(n>2?'three':'two')+' more'},
 {id:'mark',group:'Plasma',name:'BRAND',v:[0,.6,.9,1.3],text:v=>'Shotgun after plasma +'+Math.round(v*100)+'%'},
 {id:'plate',group:'Body',name:'CARAPACE',v:[75,125,160,200],text:v=>'Armor up to '+v},
 {id:'reflex',group:'Body',name:'REFLEX',v:[0,1.3,1.9,2.5],text:()=>'A close dodge slows them'},
 {id:'blood',group:'Pact',name:'BAD BLOOD',v:[0,.4,.65,.9],text:v=>'+'+Math.round(v*100)+'% damage, half the life'},
 {id:'hunger',group:'Pact',name:'NO RETURN',v:[0,14,20,26],text:v=>'Only killing heals: '+v}
];
// The colour of each one: in the folds of its organ, on its sign, and in the ring when it works.
export const HUE={ram:'#e0a468',air:'#a4d4ff',fall:'#b4bcc6',close:'#ff5340',shell:'#f3e3b4',bounce:'#ffcf3f',arc:'#8b86ff',mark:'#ff8a2b',plate:'#a3bd62',reflex:'#57e2cf',blood:'#e0162c',hunger:'#c077e6'};
export function makeKit(s,cue=()=>{}){
 const level={},marks=new WeakMap(),used=new Set();let shots=0;
 const at=id=>pick(GAINS.find(g=>g.id===id).v,level[id]||0);
 function clear(){for(const k in level)delete level[k];s.signs.length=0;shots=0;s.plate=75;s.vow=false}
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
   if(id==='blood'&&level.blood===1){s.full=Math.round(s.full/2);s.hp=Math.min(s.hp,s.full)}
   if(id==='hunger')s.vow=true
 }
 // What a blow is worth once every upgrade had its say.
 function deal(e,dmg,far,gun,force){
   if(level.blood)dmg*=1+at('blood');
   if(force)return dmg;
   if(gun===0){
     if(level.close&&far<6.5){dmg*=1+at('close');cue(.8,'close')}
     // One blast uses the brand up.
     if(level.mark&&(marks.get(e)??-9)>s.t){dmg*=1+at('mark');used.add(e);cue(1.15,'mark')}
   }else if(level.mark)marks.set(e,s.t+5);
   return dmg
 }
 function killed(){
   if(level.air&&!s.grounded){cue(1.4,'air');s.dashes=Math.min(2,s.dashes+at('air'));if(level.air>2)s.ammo=Math.min(24,s.ammo+4)}
   if(level.hunger){if(s.hp<s.full){s.pickupFlash=1;cue(.9,'hunger')}s.hp=Math.min(s.full,s.hp+at('hunger'))}
 }
 return {level,at,clear,spent(){for(const e of used)marks.delete(e);used.clear()},offer,take,deal,killed,marked:e=>(marks.get(e)??-9)>s.t,
   leaps(){if(!level.arc||++shots<at('arc'))return 0;shots=0;return level.arc>2?3:2},
   list:()=>GAINS.filter(g=>level[g.id]).map(g=>g.name+' '+'I'.repeat(level[g.id]))}
}
