// Use one movement stream. Some browsers deliver the very same displacement
// to pointerrawupdate, pointermove and mousemove. Consuming all three drifts.
// All thresholds below refer to mouse counts, before user sensitivity.
export function pointer(canvas,onLook,active=()=>true){
  const doc=canvas.ownerDocument||document,host=doc.defaultView||window;
  let request=0,pending=false,drag=false,armedAt=0;
  let last=0,pace=0,axisX=0,axisY=0,heldX=0,heldY=0,heldT=0,heldSize=0;
  function reset(){
    drag=false;
    last=pace=axisX=axisY=heldX=heldY=heldT=heldSize=0;
    armedAt=performance.now()
  }
  function cancel(){request++;pending=false;reset()}
  function changed(){
    // A report can be sampled after the request but before Chromium
    // dispatches pointerlockchange. Keep the request's clock boundary.
    const since=armedAt,acquired=pending&&doc.pointerLockElement===canvas;
    pending=false;reset();
    if(acquired)armedAt=since;
    if(doc.pointerLockElement===canvas&&(!active()||doc.hidden))doc.exitPointerLock()
  }
  function rejected(){pending=false;reset()}
  async function lock(){
    if(!active()||doc.hidden||pending||doc.pointerLockElement===canvas)return;
    reset();pending=true;
    const id=++request;
    try{
      // Opt out of system pointer acceleration where raw input is available.
      try{await canvas.requestPointerLock({unadjustedMovement:true})}
      catch(e){
        if(e?.name!=='NotSupportedError'&&e?.name!=='TypeError')throw e;
        if(request!==id||!active()||doc.hidden)return;
        await canvas.requestPointerLock()
      }
    }catch(e){
      // A denied request leaves drag-to-look and keyboard aiming available.
      if(id===request)rejected()
    }
  }
  function accept(x,y,n,dt){
    // Time affects only the anomaly detector. Deliver the precise original
    // counts. Multiplying mouse displacement by a frame delta causes drift.
    const scale=1/Math.max(1,Math.min(dt,36));
    pace=Math.max(pace*.68,Math.min(30,n*scale));
    axisX=Math.max(axisX*.68,Math.min(30,Math.abs(x)*scale));
    axisY=Math.max(axisY*.68,Math.min(30,Math.abs(y)*scale));
    onLook(x,y)
  }
  function move(event){
    if(!active()||doc.hidden)return;
    if(doc.pointerLockElement!==canvas){
      if(!event.buttons||pending||doc.pointerLockElement){
        if(drag)reset();
        return
      }
      if(!drag){reset();drag=true}
    }
    const x=event.movementX,y=event.movementY;
    if(!Number.isFinite(x)||!Number.isFinite(y)||!(x||y))return;
    const t=Number.isFinite(event.timeStamp)&&event.timeStamp>0?event.timeStamp:performance.now();
    const n=Math.hypot(x,y),dt=last?t-last:0;
    // Small reports queued during capture are valid counts, even if the
    // UI thread was busy. Reject stale warps and out-of-order reports.
    if(t<last||t+1<armedAt&&(n>48||t+150<armedAt))return;
    if(dt>80){heldSize=0;pace=axisX=axisY=0}
    last=t;
    // A coordinate warp is often an isolated report near half a monitor's
    // width followed by an opposite correction. Neither should steer aim.
    if(n>=512){heldSize=0;pace=axisX=axisY=0;return}
    const elapsed=Math.max(2,Math.min(34,dt))*2.65;
    const limit=Math.min(325,Math.max(90,34+pace*elapsed));
    if(heldSize){
      const dot=(x*heldX+y*heldY)/(n*heldSize),ratio=n/heldSize;
      const timely=t-heldT<=50;
      heldSize=0;
      if(timely&&dot<-.92&&ratio>.76&&ratio<1.32)return;
      if(timely&&dot>.72&&ratio>.37&&ratio<2.7){
        // A second consistent report confirms an intentional fast swipe.
        accept(heldX,heldY,Math.hypot(heldX,heldY),dt);
        accept(x,y,n,dt);
        return
      }
    }
    // A fast horizontal sweep must not raise the accepted pitch threshold.
    if(n>limit||Math.abs(y)>77+axisY*elapsed||Math.abs(x)>88+axisX*elapsed){
      heldX=x;heldY=y;heldSize=n;heldT=t;
      return
    }
    accept(x,y,n,dt)
  }
  function release(){if(drag)reset()}
  const listeners=[
    [host,'mousemove',move],[host,'mouseup',release],[host,'blur',cancel],
    [doc,'visibilitychange',cancel],[doc,'pointerlockchange',changed],
    [doc,'pointerlockerror',rejected]
  ];
  reset();
  for(const [target,name,fn] of listeners)target.addEventListener(name,fn,{passive:true});
  function dispose(){
    cancel();
    for(const [target,name,fn] of listeners)target.removeEventListener(name,fn)
  }
  return {reset,lock,dispose}
}
