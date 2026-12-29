import * as T from 'three';
import {stations} from 'terrain';
import {device} from 'device';
const pad=x=>String(x).padStart(2,'0'),{min,max,abs,PI,sin,cos}=Math;
const unit=x=>max(0,min(1,x));
export const timer=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60));
// Two independent optical layers let bruising come in before the fine
// capillaries. One-time, seeded bake keeps the combat path to two blits.
function woundedVisor(){
 const W=1440,H=810;
 let seed=792124;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function plate(){
   const el=document.createElement('canvas');el.width=W;el.height=H;
   return el.getContext('2d')
 }
 const bruise=plate(),plexus=plate();
 plexus.lineCap='round';
 function vein(x,y,angle,width,length,depth){
   let dir=angle,k=width;
   const n=5+Math.floor(rnd()*5);
   for(let i=0;i<n;i++){
     const a=dir+(rnd()-.5)*.95,span=length*(.45+rnd())/n;
     dir=a*.69+angle*.31;
     const nx=x+sin(dir)*span,ny=y+cos(dir)*span;
     const b=(rnd()-.5)*span*.71;
     plexus.beginPath();plexus.moveTo(x,y);
     plexus.quadraticCurveTo((x+nx)*.5+b,(y+ny)*.5,nx,ny);
     plexus.strokeStyle='#b00c142b';plexus.lineWidth=k*2.95;plexus.stroke();
     plexus.strokeStyle='#260007bf';plexus.lineWidth=k;plexus.stroke();
     if(depth>0&&(i===2||i===n-2)){
       vein(nx,ny,dir+(i===2?1:-1)*(.44+rnd()*.81),k*.56,length*(.28+rnd()*.29),depth-1)
     }
     k*=.83+rnd()*.09;x=nx;y=ny
   }
 }
 for(let j=0;j<4;j++){
   const w=j%2?H:W,h=j%2?W:H;
   for(const layer of [bruise,plexus]){
     layer.setTransform(1,0,0,1,[0,W,W,0][j],[0,0,H,H][j]);layer.rotate(j*PI*.5)
   }
   const wash=bruise.createLinearGradient(0,0,0,.31*h);
   wash.addColorStop(0,'rgba(24,0,3,.98)');wash.addColorStop(.19,'rgba(114,0,12,.73)');
   wash.addColorStop(.46,'rgba(95,3,16,.34)');wash.addColorStop(1,'rgba(39,0,9,0)');
   bruise.fillStyle=wash;bruise.fillRect(0,0,w,.31*h);
   for(let i=0;i<47;i++){
     const x=w*rnd(),y=(rnd()-.16)*h*.135,r=h*(.016+.078*rnd());
     const bloom=bruise.createRadialGradient(x,y,0,x,y,r);
     bloom.addColorStop(0,'rgba(168,6,14,'+(.18+.6*rnd())+')');
     bloom.addColorStop(1,'rgba(114,1,4,0)');
     bruise.fillStyle=bloom;bruise.fillRect(x-r,y-r,2*r,2*r)
   }
   for(let i=0;i<14;i++){
     const x=(i+rnd())*w/14;
     vein(x,-3,(rnd()-.5)*1.51,1.3+rnd()*5.63,h*(.095+.16*rnd()),2)
   }
   for(let i=0;i<32;i++){
     // Blood beads collect along the edge.
     const x=rnd()*w,y=rnd()**2*h*.139,scale=.3+rnd()**2*2.6;
     for(let k=0;k<15;k++){
       const xx=x+sin(k*2.36)*1.47*k,yy=y+rnd()*2.9*k,r=scale*(1.6-k/11)*rnd()+.24;
       plexus.beginPath();plexus.ellipse(xx,yy,r,r*(1.1+rnd()*.63),-.5+rnd(),0,2*PI);
       plexus.fillStyle='#460005bb';plexus.fill();
       if(r>1.4){
         plexus.beginPath();plexus.arc(xx-.31*r,yy-.59*r,.57*r,3.5,5.76);
         plexus.strokeStyle='#fc6a594d';plexus.lineWidth=.67;plexus.stroke()
       }
     }
   }
 }
 return [bruise.canvas,plexus.canvas]
}

function visorPlate(row,z){
 // On touch the dash button carries its own gauge.
 const width=row?(device.touch?158:220):76,height=row?40:80;
 const film=document.createElement('canvas');
 film.width=Math.ceil(width*z);film.height=Math.ceil(height*z);
 const ink=film.getContext('2d');
 ink.setTransform(z,0,0,z,0,0);ink.lineJoin='round';ink.lineCap='round';
 ink.shadowColor='#000f';ink.shadowBlur=1.7*z;ink.shadowOffsetY=.7*z;
 const tint=ink.createLinearGradient(0,0,width,0);
 tint.addColorStop(0,'#06162000');tint.addColorStop(.45,'#05172342');tint.addColorStop(1,'#06162000');
 const edge=ink.createLinearGradient(4,0,width,0);
 edge.addColorStop(0,'#89e1ff00');edge.addColorStop(.8,'#8feaffaa');edge.addColorStop(1,'#89e1ff30');
 return {film,ink,width,height,tint,edge,row}
}

export function interfaceLayer(canvas,cam){
 let c=canvas.getContext('2d');const point=new T.Vector3();
 const [bruise,veins]=woundedVisor();
 const red='#ff603f',white='#fcfaf1',ice='#85e1ff',amber='#ffc373',dark='#07111eda';
 let w,h,z,visor,notch=0;
 function resize(){
  visor=null;
  const ratio=Math.min(2,devicePixelRatio);
  canvas.width=innerWidth*ratio;canvas.height=innerHeight*ratio;
  z=Math.min(canvas.width/1060,canvas.height/780);
  if(device.touch){
   // Small glass, read at arm's length. Thumbs own the lower corners, so the plate moves up.
   z=Math.min(canvas.width/830,canvas.height/430);
   notch=parseFloat(getComputedStyle(document.getElementById('touch')).getPropertyValue('--inset'))||0
  }
  w=canvas.width/z;h=canvas.height/z;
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
  if(name===1){path([0,-8,6.6,-5.5,6,2,4,5,0,8,-4,5,-6,2,-6.6,-5.5],color,1.8,true);path([0,-4,-4,-3,-3,.8,0,4],color)}
  if(name===2)for(let k=-3.4;k<=3.4;k+=6.8){
    path([k-2.4,4,k-2.4,-6,k-1.45,-7.7,k+1.45,-7.7,k+2.4,-6,k+2.4,4],color);
    path([k-2.5,6.7,k+2.5,6.7],color,1.9)
  }
  if(name===3)path([1,-9,-6,1,-1,1,-2,9,6,-2,1,-2,4,-9],color);
  c.restore()
 }
 // Machined numerals cut as one path apiece.
 const digits=[
  'M0 2.1L2.1 0H7L9 2V12L7 14H2L0 12ZM2.5 2.5V11.5H6.5V2.5Z',
  'M1 2L4 0H6.6V11.5H9V14H1V11.5H4V3L1 5Z',
  'M0 0H7L9 2V6.3L7 8.3H2.5V11.5H9V14H0V7.75L2 5.8H6.5V2.5H0Z',
  'M0 0H7L9 2V5.6L7.6 7L9 8.4V12L7 14H0V11.5H6.5V8.25H2.25V5.75H6.5V2.5H0Z',
  'M4 0H6.5L2.8 7.8H5.9V4.9H8.2V7.8H9.4V10.2H8.2V14H5.9V10.2H0V8Z',
  'M0 0H9V2.5H2.5V5.8H7L9 7.8V12L7 14H0V11.5H6.5V8.3H0Z',
  'M0 2L2 0H9V2.5H2.5V5.6H7L9 7.6V12L7 14H2L0 12ZM2.5 8V11.5H6.5V8Z',
  'M0 0H9V3L4.1 14H1.1L6.25 2.5H0Z',
  'M0 2L2 0H7L9 2V5.7L7.7 7L9 8.3V12L7 14H2L0 12V8.3L1.3 7L0 5.7ZM2.5 2.4V5.8H6.5V2.4ZM2.5 8.2V11.6H6.5V8.2Z',
  'M0 2L2 0H7L9 2V12L7 14H0V11.5H6.5V8.4H2L0 6.4ZM2.5 2.5V6H6.5V2.5Z'
 ].map(d=>new Path2D(d));
 // The three indicators sit inside the threat markers, well below the firing line.
 // Re-rasterize only on a visible state change. A stable HUD costs one blit.
 function instruments(s,layout){
   const row=layout==='row';
   if(!visor||visor.row!==row)visor=visorPlate(row,z);
   const {film,ink,width,height}=visor;
   const ammo=s.weapon?Math.floor(s.charge):s.ammo;
   const pickup=Math.round(unit(s.pickupFlash||0)*12);
   const dash=Math.round(s.dashes*32),armor=Math.round(s.armor*2);
   if(visor.ammo!==ammo||visor.weapon!==s.weapon||visor.pickup!==pickup||
       visor.dash!==dash||visor.armor!==armor){
     visor.ammo=ammo;visor.weapon=s.weapon;visor.pickup=pickup;visor.dash=dash;visor.armor=armor;
     const main=c;c=ink;
     c.clearRect(0,0,width,height);
     c.fillStyle=visor.tint;c.fillRect(0,0,width,height);
     // One hairline follows the lens, with no surrounding frame.
     c.beginPath();c.moveTo(6,height-9);c.quadraticCurveTo(width*.52,height-3,width-5,height-11);
     c.strokeStyle=visor.edge;c.lineWidth=1;c.stroke();
     const low=ammo<(s.weapon?12:3),tint=low?red:s.weapon?ice:amber;
     c.save();c.translate(15,row?17:20);
     symbol(2+s.weapon,0,0,pickup&&!low?'#fff4b5':tint,.72);
     const readout=pad(ammo),size=1.31;
     c.translate(51-(readout.length*11-2)*size,-7*size);c.transform(size,0,-.06,size,0,0);
     for(let i=0;i<readout.length;i++){
       const d=digits[readout[i]];
       c.strokeStyle='#00111bd9';c.lineWidth=1.55;c.stroke(d);
       c.fillStyle=low?'#ff7755':pickup?'#ffefb7':'#e0faff';c.fill(d,'evenodd');c.translate(11,0)
     }
     c.restore();
     if(!device.touch){
       c.save();c.translate(row?88:15,row?17:41);
       const ready=dash>=32?'#b3f6ff':'#839fae';
       path([-5,-3.6,-1,0,-5,3.6],ready,1.6);path([0,-3.6,4,0,0,3.6],ready,1.6);
       for(let i=0;i<2;i++){
         const a=12+i*21,k=unit(dash/32-i);
         path([a,2,a+1.5,-2,a+19,-2,a+17.5,2],'#93bdd857');
         if(k>0)path([a,2,a+1.5,-2,a+1.5+17.5*k,-2,a+17.5*k,2],k===1?'#a6eaff':'#55b6d7')
       }
       c.restore()
     }
     c.save();c.translate(row?(device.touch?96:158):15,row?16:57);
     symbol(1,0,0,armor?'#abd0ff':'#899aa6',.62);
     bar(12,-1.65,41,3.3,armor/150,'#91bfff',3);c.restore();
     c=main
   }
   c.save();c.shadowBlur=c.shadowOffsetY=0;
   c.globalAlpha=ammo<(s.weapon?12:3)?.98:.84+pickup*.012;
   if(device.touch)c.translate(Math.round((notch*Math.min(2,devicePixelRatio)/z+16)*z)/z,12);
   else c.translate(Math.round((w-max(58,w*.055)-width)*z)/z,Math.round((h-max(69,h*.09)-height)*z)/z);
   c.drawImage(film,0,0,film.width/z,film.height/z);c.restore()
 }
 function clear(){c.clearRect(0,0,w,h)}
 function draw(s,enemies,fps,layout){
  clear();const x=w/2,y=h/2;
  c.save();
  const loss=unit(1-s.hp/s.full),critical=unit((loss-.53)*2.38);
  if(loss>0){
    // Slow pulse only at critical health. Fades continuously during regeneration.
    const beat=critical*Math.pow(.5+.5*sin(s.t*9.9),5);
    c.globalAlpha=unit(.83*loss+.094*beat+.11*s.hurt);
    c.drawImage(bruise,0,0,w,h);
    c.globalAlpha=unit(.33*loss*loss+.55*critical+.08*beat);
    c.drawImage(veins,0,0,w,h);c.globalAlpha=1
  }
  c.shadowColor='#000b';c.shadowBlur=2*z;c.shadowOffsetY=z;
  instruments(s,device.touch?'row':layout);
  if(fps)number(fps,device.touch?w-86:24,33,13,ice,device.touch?'right':'left');
  for(const e of enemies){
   if(e.dead||e.arrival>0)continue;
   if(e.boss){
     bar(x-128,29,256,3,e.hp/e.max,e.open?amber:red,4);
     path([x,18,x+3,21,x,24,x-3,21],e.open?amber:white)
   }
   point.copy(e.center).project(cam);
   const back=point.z>1||point.z< -1,off=back||abs(point.x)>.97||abs(point.y)>.96;
   if(off){
     const a=Math.atan2(e.pos.x-s.p.x,s.p.z-e.pos.z)+s.yaw;
     let k=sin(a),j=-cos(a),d=min((x-35)/max(.001,abs(k)),(y-52)/max(.001,abs(j)));
     // Leave room at the edge for the directional threat mark.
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
    c.save();c.translate(x,y-43);c.globalAlpha=.45+.55*s.danger;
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
