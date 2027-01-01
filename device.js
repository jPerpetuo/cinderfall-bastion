// What the game is running on. Decided once, before anything is built. Every module may read it.
// ?mobile and ?desktop force the choice.
const web=typeof window!=='undefined'&&typeof window.matchMedia==='function';
const query=web?window.location.search:'';
const handheld=web&&!query.includes('desktop')&&(query.includes('mobile')||
 navigator.maxTouchPoints>0&&window.matchMedia('(pointer:coarse)').matches);
// touch: thumbs are steering right now. A laptop with a touch screen can switch back and forth.
// lean: the reduced geometry setting. Models start one level lower and distant fittings drop out sooner.
// pack: instanced batches submit only the copies in view. Off until the first frame of the game, because
// the reflection probes look in every direction.
// modest: graphics built into the processor, or none at all. Set as soon as there is a context to ask.
export const device={handheld,touch:handheld,lean:handheld,pack:false,modest:false};

// Names what draws. 0 has no graphics card worth the name, 1 is a strong built-in one, 2 is anything else.
// A browser that hides the name counts as 2, and the resolution then follows the frame rate.
export function strength(gl){
 const info=gl.getExtension('WEBGL_debug_renderer_info'),name=String(gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER));
 if(/swiftshader|llvmpipe|softpipe|basic render|\bwarp\b/i.test(name))return 0;
 if(/intel/i.test(name))return /arc ?(\(tm\))? (pro )?[ab]\d{2,3}\b/i.test(name)?2:/iris\W+.*xe|\barc\b/i.test(name)?1:0;
 if(/radeon/i.test(name)&&!/\brx\b|\bpro w|\br9\b/i.test(name))return /\b[678]\d0m\b/i.test(name)?1:/graphics|vega|\br[2-7]\b/i.test(name)?0:2;
 return 2
}

// Moves the visible copies of a batch to the front and draws only those. Shadow maps still draw every
// copy, so nothing behind the camera stops casting. move(slot,copy) writes one copy into one slot.
export function packer(mesh,total,move){
 const seen=new Uint8Array(total).fill(1),flag=new Uint8Array(total);let tidy=true,shown=total;
 const before=mesh.onBeforeShadow,after=mesh.onAfterShadow;
 mesh.onBeforeShadow=(...a)=>{mesh.count=total;before.apply(mesh,a)};
 mesh.onAfterShadow=(...a)=>{mesh.count=shown;after.apply(mesh,a)};
 function order(){
   let n=0;
   for(const want of [1,0])for(let i=0;i<total;i++)if(seen[i]===want)move(n++,i);
   mesh.instanceMatrix.needsUpdate=true
 }
 return {again:order,restore(){if(tidy)return;tidy=true;seen.fill(1);mesh.count=shown=total;order()},
  show(test){
   let same=true,n=0;
   for(let i=0;i<total;i++){flag[i]=test(i)?1:0;n+=flag[i];if(flag[i]!==seen[i])same=false}
   if(same)return;
   tidy=false;seen.set(flag);mesh.count=shown=n;order()
  }}
}

// Resolution follows the frame rate. It drops fast, climbs slowly, and gives the pixels back when
// fewer of them do not help, which means the processor or a 30 Hz power saver sets the pace.
export function pacer(apply,{target=()=>60,floor=.5,start=.8}={}){
 let thrift=false,single=false,scale=start,span=0,frames=0,good=0,patience=4,before=0,wasted=0,hold=2,climbed=false;
 const set=v=>{v=Math.round(Math.min(1,Math.max(floor,v))*20)/20;if(v===scale)return false;scale=v;apply(v);return true};
 return {get scale(){return scale},
  // True once the smallest picture is still too slow. Smoothing edges is the next thing to go.
  get thrift(){return thrift},
  // True once a frame came late. The edges are smoothed on a second graphics queue, and when something else
  // keeps the card busy each picture waits for it twice. One queue does the same work with one wait.
  get single(){return single},
  // The first seconds of a run load and compile. They say nothing about the machine.
  reset(){span=frames=good=before=0;hold=Math.max(hold,2)},
  frame(ms){
   // A stall is a shader or a tab switch, not a trend.
   if(ms>250){span=frames=0;return}
   if(frames>8&&ms>3.5*span/frames)return;
   span+=ms;frames++;
   if(span<1000)return;
   const fps=frames*1000/span,goal=target();span=frames=0;
   if(hold>0){hold--;return}
   if(before){
     // The last window drew fewer pixels. Did it pay?
     wasted=fps<before*1.06?wasted+1:0;before=0;
     if(wasted>1){wasted=0;hold=30;set(scale+.2);return}
   }
   if(fps<goal*.8){
     // First the picture keeps every pixel. The next window says whether that was enough.
     if(!single){single=true;hold=1;return}
     if(climbed)patience=Math.min(40,patience*2);
     good=0;climbed=false;
     if(set(scale-(fps<goal*.6?.15:.1)))before=fps;
     else thrift=true
   }else if(fps>goal*.92){
     if(++good>=patience){good=0;thrift=false;climbed=set(scale+.05)}
   }else good=0
  }}
}
