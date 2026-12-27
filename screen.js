import * as T from 'three';
import {stations} from 'terrain';
const pad=x=>String(x).padStart(2,'0'),{min,max,abs,PI,sin,cos}=Math;
const unit=x=>max(0,min(1,x));
export const timer=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60));
export function interfaceLayer(canvas,cam){
 const c=canvas.getContext('2d'),point=new T.Vector3();
 const red='#ff603f',white='#fcfaf1',ice='#85e1ff',amber='#ffc373',dark='#07111eda';
 let w,h,z;
 function resize(){
  const ratio=Math.min(2,devicePixelRatio);
  canvas.width=innerWidth*ratio;canvas.height=innerHeight*ratio;
  z=Math.min(canvas.width/1060,canvas.height/780);w=canvas.width/z;h=canvas.height/z;
  c.setTransform(z,0,0,z,0,0);c.lineJoin='round';c.lineCap='round'
 }
 function number(n,x,y,size,color=white,align='left'){
  c.font='bold '+size+'px "Segoe UI",Arial,sans-serif';c.textAlign=align;c.fillStyle=color;c.fillText(String(n),x,y)
 }
 function path(coords,color,width=0,close=false){
  c.beginPath();c.moveTo(coords[0],coords[1]);
  for(let i=2;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
  if(close)c.closePath();
  if(width){c.lineWidth=width;c.strokeStyle=color;c.stroke()}else{c.fillStyle=color;c.fill()}
 }
 function bar(x,y,width,height,value,color,n=1,inverted=false){
  c.fillStyle=dark;c.fillRect(x-1,y-1,width+2,height+2);
  const step=width/n,gap=n===1?0:1.7;
  for(let i=0;i<n;i++){
   const j=inverted?n-i-1:i;
   const a=x+j*step,fill=unit(value*n-i);
   c.fillStyle='#b0c7e335';c.fillRect(a,y,step-gap,height);
   if(fill){c.fillStyle=color;c.fillRect(inverted?a+(step-gap)*(1-fill):a,y,fill*(step-gap),height)}
  }
 }
 function symbol(name,x,y,color,scale=1){
  c.save();c.translate(x,y);c.scale(scale,scale);
  if(name===0)path([-7,-2,-2,-2,-2,-7,2,-7,2,-2,7,-2,7,2,2,2,2,7,-2,7,-2,2,-7,2],color);
  if(name===1){path([0,-8,6.6,-5.5,6,2,4,5,0,8,-4,5,-6,2,-6.6,-5.5],color,1.8,true);path([0,-4,-4,-3,-3,.8,0,4],color)}
  if(name===2)for(let k of [-3.4,3.4]){
    path([k-2.4,4,k-2.4,-6,k-1.45,-7.7,k+1.45,-7.7,k+2.4,-6,k+2.4,4],color);
    path([k-2.5,6.7,k+2.5,6.7],color,1.9)
  }
  if(name===3)path([1,-9,-6,1,-1,1,-2,9,6,-2,1,-2,4,-9],color);
  c.restore()
 }
 function clear(){c.clearRect(0,0,w,h)}
 function draw(s,enemies,fps){
  clear();const x=w/2,y=h/2,base=h-34;
  c.save();
  let v=c.createLinearGradient(0,h-106,0,h);v.addColorStop(0,'#02071100');v.addColorStop(1,'#02071199');
  c.fillStyle=v;c.fillRect(0,h-106,w,106);
  c.shadowColor='#000b';c.shadowBlur=2*z;c.shadowOffsetY=z;
  // Two small instrument clusters, with a single shared visual scale.
  const pulse=s.hp<=30?.68+.32*sin(s.t*6):1;
  symbol(0,44,base-21,red,1.17);number(s.hp,61,base-11,28,s.hp<31?red:white);
  c.globalAlpha=pulse;bar(34,base,91,4,s.hp/100,red,5);c.globalAlpha=1;
  symbol(1,152,base-20,ice);number(s.armor,166,base-11,22,ice);
  bar(142,base,65,4,s.armor/75,ice,3);
  const meter=s.weapon?ice:amber,ammo=s.weapon?Math.floor(s.charge):s.ammo;
  symbol(2+s.weapon,w-103,base-21,meter,1.1);
  number(ammo,w-34,base-11,28,ammo<(s.weapon?12:3)?red:white,'right');
  bar(w-140,base,107,4,s.weapon?s.charge/100:s.ammo/24,meter,s.weapon?5:12,true);
  for(let i=0;i<2;i++){
   const q=x-23+i*26,k=unit(s.dashes-i),col=k===1?ice:'#dae4f85c';
   for(let j of [0,5])path([q+4+j,base-13,q+9+j,base-9,q+4+j,base-5],col,1.85);
   bar(q,base+1,20,1.7,k,ice)
  }
  if(fps)number(fps,24,33,13,ice);
  for(const e of enemies){
   if(e.dead)continue;
   if(e.boss){
     bar(x-128,29,256,3,e.hp/e.max,e.open?amber:red,4);
     path([x,18,x+3,21,x,24,x-3,21],e.open?amber:white)
   }
   point.copy(e.center).project(cam);
   const back=point.z>1||point.z< -1,off=back||abs(point.x)>.97||abs(point.y)>.96;
   if(off){
     const a=Math.atan2(e.pos.x-s.p.x,s.p.z-e.pos.z)+s.yaw;
     let k=sin(a),j=-cos(a),d=min((x-35)/max(.001,abs(k)),(y-87)/max(.001,abs(j)));
     // Side threats remain on the edges. A rear threat stays just above the charge cells.
     c.save();c.translate(x+k*d,y+j*d);c.rotate(a);
     c.globalAlpha=e.attack?.94:.52;
     path([-6,2,0,-3,6,2],e.attack?red:amber,2);
     if(e.attack)path([-4,7,0,4,4,7],red,1.8);
     c.restore()
   }else if(!e.boss&&(e.hurt>0||e.stagger>0||e.guard)){
     point.copy(e.pos);point.y+=e.rig.height+.23;point.project(cam);
     const u=x+x*point.x,v=max(29,y-y*point.y);
     if(e.guard)symbol(1,u,v,ice,.81);
     else {c.globalAlpha=e.stagger?1:max(.16,e.hurt);bar(u-21,v,42,2,e.hp/e.max,e.open?amber:red);c.globalAlpha=1}
   }
  }
  if(s.travel){
    const dest=stations[s.stage+1],X=abs(s.p.x),sgn=Math.sign(dest||s.p.x),dir=dest?sgn:-sgn;
    let lane=X>30&&X<46&&s.routeZ!=null?s.routeZ:Math.round(T.MathUtils.clamp(s.p.z/16,-1,1))*16;
    let mark=dest?sgn*50:sgn*17;
    if(X<30&&dest){
      mark=sgn*20;
      if(s.p.x*sgn>18&&s.p.y<2.2&&abs(s.p.z-lane)<3.49)mark=sgn*49;
      if(abs(s.p.x)>21&&s.p.y>2.21)mark=Math.sign(s.p.x)*18;
    }else if(!dest&&X>46&&abs(s.p.z-lane)>3.35)mark=sgn*48;
    if(X>=30&&X<=46)mark=s.p.x+dir*(dest?52-X:X-16);
    const a=Math.atan2(mark-s.p.x,s.p.z-lane)+s.yaw;
    point.set(mark,1.71,lane).project(cam);
    const back=point.z>1||point.z< -1||abs(point.x)>.93;
    const u=back?(sin(a)>0?w-37:37):x+x*point.x,v=back?y:T.MathUtils.clamp(y-y*point.y,55,h-110);
    c.save();c.translate(u,v);if(back)c.rotate(sin(a)>0?PI/2:-PI/2);
    path([0,-10,10,0,0,10,-10,0],dark,4,true);path([0,-10,10,0,0,10,-10,0],amber,1.8,true);
    if(back)path([-5,-10,0,-15,5,-10],amber,1.8);
    else {c.globalAlpha=.72+.28*sin(s.t*6);path([0,-4,4,0,0,4,-4,0],amber)}
    c.restore()
  }
  // A cast can form underfoot while the player's attention is above the horizon.
  if(s.danger>.02){
    c.save();c.translate(x,y+68);c.globalAlpha=.45+.55*s.danger;
    const k=s.danger> .79?red:amber,l=18*(1-s.danger);
    path([-9,5,0,-2,9,5],k,2.24);path([-6,11,0,6,6,11],k,1.61);
    path([-18-l,0,-13-l,0],k,1.73);path([13+l,0,18+l,0],k,1.73);
    c.restore()
  }
  if(s.hurt>0){
   c.save();c.translate(x,y);c.rotate(s.damageDir+s.yaw);c.strokeStyle=red;c.globalAlpha=s.hurt;c.beginPath();c.arc(0,0,84,-1.98,-1.16);c.lineWidth=3;c.stroke();c.restore()
  }
  c.translate(x,y);
  const gap=(s.weapon?5:9)+s.kick*90+s.speed*1.8;
  for(let i=0;i<4;i++){
    const arm=[0,gap,0,gap+(s.weapon?3:5.5)];
    path(arm,'#090c13bd',2.7);path(arm,white,1.32);
    if(s.hit){
      const u=4+(1-s.hit/.16)*3,q=u+(s.kill?8:4);
      path([u,u,q,q],s.kill?red:s.crit?amber:white,s.kill?2.7:1.8)
    }
    c.rotate(PI/2)
  }
  c.beginPath();c.arc(0,0,1.28,0,PI*2);c.fillStyle=white;c.fill();
  if(!s.weapon&&s.cool>.064){c.beginPath();c.arc(0,0,21,-PI/2,-PI/2+PI*2*(1-s.cool/.82));c.strokeStyle='#fff6d58a';c.lineWidth=1.36;c.stroke()}
  c.restore()
 }
 resize();return {resize,draw,clear}
}
