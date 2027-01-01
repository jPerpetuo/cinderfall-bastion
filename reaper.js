import {motion} from 'motion';
import {bytes} from 'packed';
import * as T from 'three';

// Immutable samples are shared by all strains and actors. Pages already
// provides aligned byte views, the offline bundle decodes each clip once.
export const reaper=motion.reaper;
export const warden=motion.titan;
export const cast={reaper,titan:warden};
const data=new Map();
function samples(clip){
  if(!data.has(clip))data.set(clip,bytes(clip.data,Int16Array));
  return data.get(clip)
}

export function createPlayer(joints,character=reaper){
  const {clips,rate,unit}=character,hips=joints[0],stride=joints.length*4+4;
  const q=new T.Quaternion(),end=new T.Quaternion(),pelvis=new T.Vector3();
  // Keep the last blended, unmodified pose. Looking, hit reactions and
  // contact corrections must not accumulate when a blend is interrupted.
  const pose=joints.map(()=>new T.Quaternion()),from=pose.map(x=>x.clone());
  const position=new T.Vector3(),start=new T.Vector3();
  let playing=null,seconds=0,elapsed=0,glow=1,light=1,braked=false;
  function play(dt,state,phase,running){
    const action=state.action,active=clips[action==='volley'&&state.enraged&&clips.barrage?'barrage':action];
    let next;
    if(state.kneel){
      // Brought down, not dead: he goes to his knees the way he dies, heaves there, and gets up again.
      const t=state.stunTime||0,low=clips.death.marks.knees+.10,rise=1.05,up=Math.max(0,Math.min(1,(t-state.kneel+rise)/rise));
      next=clips.death;seconds=Math.min(t*.9,low+.035*Math.sin(t*3.1))*(1-up*up*(3-2*up))
    }else if(state.dead){
      next=clips.death;seconds=state.deathTime??state.dead*3.18
    }else if(active){
      next=active;
      if(active===clips.stagger){
        seconds=state.stunTime??(playing===active?seconds+dt:0)
      }else{
        seconds=(state.attack||0)*(state.wind||1);
        if(active===clips.charge&&state.didStrike){
          if(!braked){elapsed=0;braked=true}
          seconds=Math.max(seconds,active.marks.brake+elapsed)
        }
      }
    }else if(playing&&!playing.loop&&seconds<playing.end){
      next=playing;seconds+=dt
    }else{
      next=running?clips.run:clips.idle;
      seconds=(state.time||0)+(state.seed||0)
    }
    if(playing!==next||braked&&elapsed===0){
      for(let i=0;i<pose.length;i++)from[i].copy(pose[i]);
      start.copy(position);light=glow;
      elapsed=playing?0:1;playing=next;
      if(next!==clips.charge)braked=false
    }
    elapsed+=dt;
    const u=Math.min(1,elapsed/(braked?.08:.112)),mix=u*u*(3-2*u);
    const n=next.frames,d=samples(next);
    const frame=next===clips.run?phase*n:(next.lead+seconds)*rate;
    const f=next.loop?((frame%n)+n)%n:Math.min(n-1,Math.max(0,frame));
    const index=Math.floor(f),a=index*stride,b=(next.loop?(index+1)%n:Math.min(n-1,index+1))*stride;
    const w=f-index;
    for(let i=0,j=0;i<joints.length;i++,j+=4){
      q.fromArray(d,a+j);end.fromArray(d,b+j);
      // Shortest-path normalized lerp, matching animation/player.mjs.
      const v=q.dot(end)<0?-w:w;
      q.set(q.x*(1-w)+end.x*v,q.y*(1-w)+end.y*v,q.z*(1-w)+end.z*v,q.w*(1-w)+end.w*v).normalize();
      if(mix<1)pose[i].slerpQuaternions(from[i],q,mix);
      else pose[i].copy(q);
      joints[i].quaternion.copy(pose[i])
    }
    const k=stride-4;
    for(let j=0;j<3;j++)pelvis.setComponent(j,(d[a+k+j]*(1-w)+d[b+k+j]*w)*unit);
    hips.position.copy(position.lerpVectors(start,pelvis,mix));
    glow=light+(unit*(d[a+k+3]*(1-w)+d[b+k+3]*w)-light)*mix;
    return glow
  }
  return play
}

// Sample the support under the feet and the path of the falling torso.
// At a ledge, on a slope, or while airborne, retain articulated physics.
export function flatDeath(pos,yaw,vy,ground,size=1){
  if(vy||Math.abs(pos.y-ground(pos.x,pos.z,pos.y))>.025)return false;
  const s=Math.sin(yaw),c=Math.cos(yaw);
  for(let j=-1;j<=4;j++)for(let i=-1;i<=1;i++){
    const h=ground(pos.x+size*(.54*i*c+.48*j*s),pos.z-size*(.54*i*s-.48*j*c),pos.y);
    if(Math.abs(h-pos.y)>.025)return false
  }
  return true
}

// Render and collision share the same local polyline. Z is the direction
// of travel, X follows the long axis (including its vertical component).
export const sections=16;
export function bow(u){return -.34*u*u}
export function width(arc,t){return arc.length*.5*(.45+.55*Math.min(1,t*10))}
export function hitsArc(b,p,travel){
  const origin=b.mesh.position,axis=b.axis,forward=b.forward;
  const dx=p.x-origin.x,dz=p.z-origin.z;
  const x=dx*forward.z-dz*forward.x,z=dx*forward.x+dz*forward.z;
  const bottom=p.y-origin.y-.08,top=bottom+1.99;
  const half=b.mesh.scale.x,side=axis[0]*half,rise=axis[1]*half;
  // Clip the line against the player's feet and head first. Test the
  // remaining spans in the horizontal plane, swept over this physics tick.
  if(top < -rise||bottom > rise||Math.abs(x)>Math.abs(side)+.48||z>.48||z<-.82-travel)return false;
  const lo=rise?Math.max(-1,bottom/rise):-1,hi=rise?Math.min(1,top/rise):1;
  for(let i=0;i<sections;i++){
    const a=Math.max(lo,2*i/sections-1),c=Math.min(hi,2*(i+1)/sections-1);
    if(c<a)continue;
    const u=side?Math.min(c,Math.max(a,x/side)):a;
    const depth=bow(u);
    const lateral=x-side*u,axial=Math.max(0,z-depth,depth-z-travel);
    if(lateral*lateral+axial*axial<=.48*.48)return true
  }
  return false
}
