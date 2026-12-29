// Thumb controls. The left side of the glass is a stick that appears under the finger. The right
// side steers the aim, and so does every button on it: one thumb can hold fire and keep tracking.
import {sight} from 'tactics';
const {hypot,min,max,atan2,cos,exp,PI}=Math;
const REACH=54,DEAD=.16;
// Finger offset in units of the stick radius. Direction is exact, and full speed comes before the rim.
export function thumb(x,y){
 const n=hypot(x,y);
 if(n<DEAD)return {x:0,y:0,pace:0};
 return {x:x/n,y:y/n,pace:min(1,max(.3,(n-DEAD)/.5))}
}
// Slow drags aim finely. Fast swipes turn around.
export const swipe=(px,ms)=>.0052+.0043*min(1,px/max(4,ms)/1.5);

export function touchControls(root,{look,press,release,fire,pause,active}){
 const doc=root.ownerDocument,stick=root.querySelector('#stick'),knob=stick.firstElementChild;
 const fingers=new Map(),state={x:0,y:0,pace:0,firing:false,steered:-1e9};
 let home=null;
 function drive(f){
   const box=root.getBoundingClientRect(),u=f.unit;
   let x=(f.x-f.cx)/u,y=(f.y-f.cy)/u;const n=hypot(x,y);
   // Past the rim the base follows, so turning back answers at once.
   if(n>1.25){f.cx+=x/n*(n-1.25)*u;f.cy+=y/n*(n-1.25)*u;x*=1.25/n;y*=1.25/n}
   Object.assign(state,thumb(x,y));
   const k=min(1,1/max(.001,hypot(x,y)));
   stick.style.transform='translate('+(f.cx-box.left)+'px,'+(f.cy-box.top)+'px)';
   knob.style.transform='translate('+x*k*u*.62+'px,'+y*k*u*.62+'px)'
 }
 function rest(){
   Object.assign(state,{x:0,y:0,pace:0});stick.classList.remove('held');stick.style.transform=knob.style.transform=''
 }
 function down(e){
   if(e.pointerType==='mouse'&&e.button)return;
   e.preventDefault();
   if(!active())return;
   const pad=e.target.closest('[data-act]'),act=pad?.dataset.act;
   if(act==='pause'){pause();return}
   try{root.setPointerCapture(e.pointerId)}catch{}
   const f={x:e.clientX,y:e.clientY,t:e.timeStamp,pad,act,mode:'look'};
   if(!act&&e.clientX<root.clientWidth*.42&&![...fingers.values()].some(a=>a.mode==='move')){
     f.mode='move';f.unit=REACH*(parseFloat(getComputedStyle(root).getPropertyValue('--u'))||1);f.cx=f.x;f.cy=f.y;stick.classList.add('held');drive(f)
   }
   fingers.set(e.pointerId,f);
   if(pad){pad.classList.add('down');if(act==='fire'){state.firing=true;fire(true)}else press(act)}
 }
 function move(e){
   const f=fingers.get(e.pointerId);if(!f)return;
   e.preventDefault();
   const dx=e.clientX-f.x,dy=e.clientY-f.y,ms=e.timeStamp-f.t;
   f.x=e.clientX;f.y=e.clientY;f.t=e.timeStamp;
   if(!active())return;
   if(f.mode==='move'){drive(f);return}
   if(!dx&&!dy)return;
   const k=swipe(hypot(dx,dy),ms);state.steered=performance.now();look(dx*k,dy*k)
 }
 function up(e){
   const f=fingers.get(e.pointerId);if(!f)return;
   fingers.delete(e.pointerId);e.preventDefault();
   if(f.mode==='move')rest();
   if(f.pad&&![...fingers.values()].some(a=>a.pad===f.pad)){
     f.pad.classList.remove('down');
     if(f.act==='fire'){state.firing=false;fire(false)}else release(f.act)
   }
 }
 // Stops the synthetic mouse events, the magnifier and the page zoom that follow a touch.
 const swallow=e=>{if(e.cancelable)e.preventDefault()};
 root.addEventListener('pointerdown',down);root.addEventListener('pointermove',move);
 for(const n of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(n,up);
 for(const n of ['touchstart','touchmove','touchend'])root.addEventListener(n,swallow,{passive:false});
 doc.addEventListener('gesturestart',swallow,{passive:false});
 function clear(){
   for(const f of fingers.values())f.pad?.classList.remove('down');
   fingers.clear();state.firing=false;rest()
 }
 // Buttons show what they would do. Written only when something changes.
 let shown='',gauges=null;
 function sync(s){
   const ammo=Math.round(100*(s.weapon?s.charge/100:s.ammo/24)),dash=Math.round(s.dashes*32);
   const now=[s.weapon,ammo,dash].join();
   if(now===shown)return;
   shown=now;gauges||=[...root.querySelectorAll('[data-fill]')];
   Object.assign(root.dataset,{weapon:s.weapon,dashes:Math.floor(s.dashes),low:+(ammo<12)});
   const level={ammo,dash0:dash/.32,dash1:dash/.32-100};
   for(const g of gauges)g.setAttribute('stroke-dasharray',max(0,min(100,level[g.dataset.fill])).toFixed(1)+' 200')
 }
 return {state,clear,sync}
}

// Aim help for thumbs only: the view drags a little over a target and leans towards it while firing.
// It never fires, never picks a target behind cover and never moves a still view.
export function aimHelp(){
 let slow=1,yaw=0,pitch=0;
 return {
  get slow(){return slow},
  update(dt,s,enemies,firing,steering){
   let best=1,target=null;
   const x=s.p.x,y=s.p.y+1.64,z=s.p.z;
   for(const e of enemies){
     if(e.dead||e.arrival>0)continue;
     const dx=e.center.x-x,dy=e.center.y-y,dz=e.center.z-z,flat=hypot(dx,dz),d=hypot(flat,dy);
     if(d<1.2||d>45)continue;
     let a=atan2(-dx,-dz)-s.yaw;a=atan2(Math.sin(a),cos(a));
     const b=atan2(dy,flat)-s.pitch,size=atan2((e.body||.7)+.25,d),cone=size+.09;
     const off=hypot(a*cos(s.pitch),b)/cone;
     if(off<best){best=off;target={e,a,b,inner:size/cone}}
   }
   if(target&&!sight({x,y,z},target.e.center,s.lock))target=null;
   yaw=pitch=0;
   const goal=target?.62+.38*max(0,(best-target.inner)/(1-target.inner)):1;
   slow+=(goal-slow)*(1-exp(-dt*18));
   if(target&&(firing||steering)&&best>target.inner*.35){
     const k=(1-exp(-dt*(firing?2.6:1.1)))*(1-best);
     yaw=target.a*k;pitch=target.b*k
   }
   return {yaw,pitch}
  }}
}
