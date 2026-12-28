import {visibility} from 'webgpu-visibility';

// The WebGL shading pass and the WebGPU visibility pass use exactly the
// same jittered projections. No CPU pixel readback, fence or frame queue.
const fullscreen=`
@vertex fn tri(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
 let xy=vec2f(f32(i & 1u),f32(i >> 1u));
 return vec4f(xy*4.-1.,0.,1.);
}
`;
const temporal=fullscreen+`
@group(0) @binding(0) var frame:texture_2d<f32>;
@group(0) @binding(1) var record:texture_2d<f32>;
@group(0) @binding(2) var motion:texture_2d<f32>;
@group(0) @binding(3) var bilinear:sampler;
@group(0) @binding(4) var<uniform> param:vec4f;
fn encode(c:vec3f)->vec3f{
 return vec3f(.25*(c.x+c.z)+.5*c.y,.5*(c.x-c.z),.5*c.y-.25*(c.x+c.z));
}
fn decode(c:vec3f)->vec3f{
 return vec3f(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);
}
fn color(q:vec2i,limit:vec2i)->vec3f{
 return encode(textureLoad(frame,clamp(q,vec2i(0),limit),0).rgb);
}
// Reduced five-bilinear-tap Catmull-Rom history filter keeps subpixel
// details from diffusing through the feedback loop.
fn cubic(q:vec2f,res:vec2f)->vec3f{
 let s=q*res-.5;let f=fract(s);let a=floor(s)+.5;
 let m=-.5*f*(1.-f)*(1.-f);let p=-.5*f*f*(1.-f);
 let mid=1.-m-p;
 let g=(a+(f*f*(2.0-1.5*f)+.5*f)/mid)/res;
 let it=1./res;
 let c=textureSampleLevel(record,bilinear,g,0.).rgb*mid.x*mid.y;
 let l=textureSampleLevel(record,bilinear,vec2f((a.x-1.)*it.x,g.y),0.).rgb*m.x*mid.y;
 let r=textureSampleLevel(record,bilinear,vec2f((a.x+2.)*it.x,g.y),0.).rgb*p.x*mid.y;
 let u=textureSampleLevel(record,bilinear,vec2f(g.x,(a.y-1.)*it.y),0.).rgb*m.y*mid.x;
 let d=textureSampleLevel(record,bilinear,vec2f(g.x,(a.y+2.)*it.y),0.).rgb*p.y*mid.x;
 return (c+l+r+u+d)/(mid.x+mid.y-mid.x*mid.y);
}
@fragment fn accumulate(@builtin(position) pos:vec4f)->@location(0) vec4f {
 let q=vec2i(pos.xy);let res=vec2f(textureDimensions(frame));let lim=vec2i(res)-vec2i(1);
 let v=textureLoad(motion,q,0);let z=v.z;
 var vel=v.xy;
 // Resolved background samples contribute no movement at a silhouette.
 if(v.w>.01 && v.w<.999){vel=vel/v.w;}
 let prev=pos.xy/res-vel;
 let fresh=textureLoad(frame,q,0).rgb;
 if(param.x>.5||any(prev<=vec2f(0.))||any(prev>=vec2f(1.))){
    return vec4f(fresh,z);
 }
 let lastDepth=textureLoad(record,vec2i(prev*res),0).w;
 let variance=abs(lastDepth-z)/max(abs(z),.08);
 let speed=length(vel*res);
 let centre=encode(fresh);
 var lo=centre;var hi=centre;var mean=vec3f(0.);var second=vec3f(0.);
 for(var y=-1;y<=1;y++){
   for(var x=-1;x<=1;x++){
     let pixel=color(q+vec2i(x,y),lim);
     lo=min(lo,pixel);hi=max(hi,pixel);mean+=pixel;second+=pixel*pixel;
   }
 }
 mean/=9.;
 let stddev=sqrt(max(vec3f(0.),second/9.-mean*mean));
 let history=encode(cubic(prev,res));
 let fast=smoothstep(1.,27.,speed);
 let radius=stddev*mix(1.55,1.02,fast)+vec3f(.006,.003,.003);
 let minBound=max(lo,mean-radius);let maxBound=min(hi,mean+radius);
 let origin=(minBound+maxBound)*.5;
 let extent=max((maxBound-minBound)*.5,vec3f(.001));
 let delta=history-origin;
 let excursion=abs(delta/extent);
 let clipped=origin+delta/max(1.,max(excursion.x,max(excursion.y,excursion.z)));
 let reveal=smoothstep(.024,.125,variance);
 let reaction=smoothstep(.07,.31,abs(history.x-centre.x)-stddev.x*.48);
 var gain=mix(.882,.57,fast);
 // Mixed depth along wires is common. Retain some evidence if the
 // color still agrees, but discard the history of a revealed gun edge.
 gain*=1.-mix(.48,.96,smoothstep(.22,2.6,speed))*reveal;
 gain*=1.-.89*reaction;
 gain*=1.-.83*param.y;
 gain*=1.-.64*smoothstep(64.,240.,speed);
 if(lastDepth*z<0.){gain=0.;}
 let c=decode(mix(centre,clipped,clamp(gain,0.,.91)));
 return vec4f(clamp(c,vec3f(0.),vec3f(1.)),z);
}
`;
const detail=fullscreen+`
@group(0) @binding(0) var src:texture_2d<f32>;
@group(0) @binding(1) var<uniform> param:vec4f;
fn fetch(q:vec2i)->vec3f{
 return textureLoad(src,clamp(q,vec2i(0),vec2i(textureDimensions(src))-vec2i(1)),0).rgb;
}
@fragment fn sharpen(@builtin(position) p:vec4f)->@location(0) vec4f{
 let q=vec2i(p.xy);
 let n=fetch(q+vec2i(0,-1));let s=fetch(q+vec2i(0,1));
 let e=fetch(q+vec2i(1,0));let w=fetch(q-vec2i(1,0));let c=fetch(q);
 let low=min(min(n,s),min(e,w));let high=max(max(n,s),max(e,w));
 let headroom=clamp(min(low,1.-high)/max(high,vec3f(.003)),vec3f(0.),vec3f(1.));
 let strength=param.z*(.22+.57*sqrt(headroom.y))*(1.-.48*param.y);
 let residual=c-(n+s+e+w)*.25;
 let edge=clamp(residual*strength,vec3f(-.045),vec3f(.045));
 return vec4f(clamp(c+edge,vec3f(0.),vec3f(1.)),1.);
}
`;
export async function clarity(canvas){
 if(!navigator.gpu||/cpu|noaa|glonly/.test(location.search))return null;
 let d,layer,healthy=true;
 function fault(error){
   if(!healthy)return;
   healthy=false;console.warn('Visibility pass disabled',error?.message||error);
   if(layer)layer.hidden=true;
 }
 try{
   const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
   if(!adapter)return null;
   d=await adapter.requestDevice();
   d.addEventListener('uncapturederror',e=>fault(e.error));
   d.lost.then(fault);
   const format=navigator.gpu.getPreferredCanvasFormat();
   layer=document.createElement('canvas');layer.id='resolve';layer.setAttribute('aria-hidden','true');
   layer.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;';
   layer.hidden=true;canvas.after(layer);
   const context=layer.getContext('webgpu');
   context.configure({device:d,format,alphaMode:'opaque'});
   const make=(code,entryPoint,fmt)=>{
     const module=d.createShaderModule({code,label:entryPoint});
     return d.createRenderPipelineAsync({label:entryPoint,layout:'auto',vertex:{module,entryPoint:'tri'},
       fragment:{module,entryPoint,targets:[{format:fmt}]}})
   };
   const [aa,sharp]=await Promise.all([make(temporal,'accumulate','rgba16float'),make(detail,'sharpen',format)]);
   const vis=visibility(d,format);
   const sampler=d.createSampler({magFilter:'linear',minFilter:'linear'});
   const constants=d.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
   const param=new Float32Array(4);
   let color,front,back,W=0,H=0;
   function createTexture(format,extra=0){
     return d.createTexture({size:[W,H],format,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT|extra})
   }
  let velocity,boundMotion,pairs,index=0;
  function run(cmd,pipeline,target,group){
    const pass=cmd.beginRenderPass({colorAttachments:[{view:target,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]});
    pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(3);pass.end()
  }
  function begin(scene,cam,view,gun,show,reset,sampleCount){
     if(!healthy)return false;
     try{
       if(W!==canvas.width||H!==canvas.height){
         W=layer.width=canvas.width;H=layer.height=canvas.height;reset=true;
         color?.destroy();front?.destroy();back?.destroy();
         color=createTexture('rgba8unorm',GPUTextureUsage.COPY_DST);
         front=createTexture('rgba16float');back=createTexture('rgba16float')
       }
     const cmd=d.createCommandEncoder({label:'Visibility and motion'});
     velocity=vis.draw(cmd,scene,cam,view,gun,show,W,H,reset,sampleCount);
       d.queue.submit([cmd.finish()]);
     }catch(err){fault(err)}
   }
   function draw(reset,reactive,strength){
     if(!healthy||!velocity)return false;
     try{
       const cmd=d.createCommandEncoder({label:'Temporal accumulation and CAS'});
       d.queue.copyExternalImageToTexture({source:canvas},{texture:color},[W,H]);
       param[0]=reset?1:0;param[1]=reactive;param[2]=strength;d.queue.writeBuffer(constants,0,param);
    // Both ping-pong bind groups stay valid until the size or sample count changes.
    if(boundMotion!==velocity){
      boundMotion=velocity;
      const bind=(pipe,resources)=>d.createBindGroup({layout:pipe.getBindGroupLayout(0),
        entries:resources.map((resource,binding)=>({binding,resource}))});
      const src=color.createView(),params={buffer:constants},views=[front.createView(),back.createView()];
      pairs=views.map((v,i)=>({v,
        history:bind(aa,[src,views[1-i],velocity,sampler,params]),
        detail:bind(sharp,[v,params])}));
      index=0
    }
    const pair=pairs[index];
    run(cmd,aa,pair.v,pair.history);
    run(cmd,sharp,context.getCurrentTexture().createView(),pair.detail);
    d.queue.submit([cmd.finish()]);index=1-index;
       if(layer.hidden)layer.hidden=false;return true
     }catch(err){fault(err);return false}
   }
   return {draw,begin,get healthy(){return healthy},hide(){layer.hidden=true}}
 }catch(e){fault(e);d?.destroy();return null}
}
