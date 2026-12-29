// The weight of a blow on the view, in two parts. A tremor has no direction, follows the strength and
// the distance of whatever struck and dies out in about half a second. A lurch throws the head away
// from where the blow came from and swings back like a neck does. Most of both is roll and travel, so
// the crosshair stays close to where it was.
const {sin,cos,min,max,hypot}=Math;
const STIFF=19,LOOSE=.36;

// The setting, in percent. The default is half as strong again as the blows were first tuned for,
// and the last quarter of the slider adds a little more.
export const shakeScale=n=>Math.min(n,100)*.015+Math.max(0,n-100)*.01;
export function makeImpact(s){
 let tremor=0,scale=1,t=0,turn=1;const sway={x:0,y:0,z:0,r:0,vx:0,vy:0,vz:0,vr:0};
 // One blow. Several at once add up, but never past the point where the screen is unreadable.
 function jar(k){tremor=min(1,hypot(tremor,k))}
 // Something that lasts: it holds the tremor at a level and does not pile up.
 function hum(k){tremor=max(tremor,min(1,k))}
 const near=(p,reach)=>max(0,1-hypot(p.x-s.p.x,.6*(p.y-s.p.y),p.z-s.p.z)/reach);
 function thump(p,k,reach){const n=near(p,reach);if(n)jar(k*n**.8)}
 function drone(p,k,reach){const n=near(p,reach);if(n)hum(k*n**.8)}
 function shove(p,k){
   let x=s.p.x-p.x,z=s.p.z-p.z;const l=hypot(x,z);if(l<1e-4)return;
   const c=cos(s.yaw),n=sin(s.yaw),push=33*k;x/=l;z/=l;
   const side=x*c-z*n,ahead=-x*n-z*c;
   // Struck from the side the head tips over. Struck in the face it goes back and twists, one way
   // and then the other.
   turn=-turn;sway.vx+=push*side;sway.vz+=push*ahead;sway.vy-=.4*push;sway.vr+=push*(side+.55*turn*Math.abs(ahead))
 }
 // A shock wave: everything near shakes and whoever is close is also pushed.
 function blast(p,k,reach){thump(p,k,reach);const n=near(p,reach*.62);if(n)shove(p,.75*k*n)}
 // What the body takes, from the base damage of the attack.
 function struck(p,n){const k=min(1,(n/38)**.7);jar(.34+.56*k);shove(p,.30+.75*k)}
 function tick(dt){
   t+=dt;tremor=max(0,tremor-1.75*dt);
   for(const [x,v] of [['x','vx'],['y','vy'],['z','vz'],['r','vr']]){
     sway[v]+=dt*(-2*LOOSE*STIFF*sway[v]-STIFF*STIFF*sway[x]);
     const far=x==='r'?.95:1.35;sway[x]=max(-far,min(far,sway[x]+sway[v]*dt))
   }
 }
 // Around 11 and 18 Hz: fast enough to feel like a hit, slow enough to be drawn at 60 frames.
 const wave=(a,b)=>.62*sin(t*71+a)+.38*sin(t*113+b);
 function apply(cam,yaw){
   const a=tremor**1.6*scale,c=cos(yaw),n=sin(yaw),x=.095*sway.x*scale+.050*a*wave(0,1),z=.110*sway.z*scale+.035*a*wave(4,2);
   cam.position.x+=x*c-z*n;cam.position.z-=x*n+z*c;cam.position.y+=.075*sway.y*scale+.055*a*wave(2,5);
   cam.rotation.x+=-.036*sway.z*scale+.0065*a*wave(1,3);cam.rotation.y+=.0045*a*wave(5,0);
   cam.rotation.z+=-.082*sway.r*scale+.034*a*wave(3,4)
 }
 function clear(){tremor=0;for(const k in sway)sway[k]=0}
 return {jar,hum,thump,drone,shove,blast,struck,tick,apply,clear,get level(){return tremor},get sway(){return sway},set scale(x){scale=x},get scale(){return scale}}
}
