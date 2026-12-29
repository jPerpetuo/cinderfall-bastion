import * as T from 'three';

// Compact visibility buffer used by temporal resolve. The transform stream has
// one pair per rigid part, per batch instance or per skinning joint. The first
// instance of each draw indexes into this stream, even for skinned parts.
const velocitySource=`
struct Pose { cur:mat4x4f, old:mat4x4f }
struct Stream { header:vec4f, pose:array<Pose> }
@group(0) @binding(0) var<storage,read> transforms:Stream;
@group(1) @binding(0) var grating:texture_2d<f32>;
@group(1) @binding(1) var gridSampler:sampler;
struct Proj {
  @builtin(position) pos:vec4f,
  @location(0) @interpolate(perspective,centroid) current:vec3f,
  @location(1) @interpolate(perspective,centroid) previous:vec3f,
  @location(2) @interpolate(flat) layer:f32,
  @location(3) @interpolate(perspective,sample) texcoord:vec2f
}
fn project(cur:vec4f,old:vec4f,id:u32,uv:vec2f)->Proj {
  var out:Proj;
  // Three's WebGL projection spans [-w,w]. WebGPU clips to [0,w].
  out.pos=vec4f(cur.xy,(cur.w+cur.z)*.5,cur.w);
  out.current=cur.xyw;
  out.previous=old.xyw+vec3f(2.*transforms.header.y*old.w,-2.*transforms.header.z*old.w,0.);
  out.layer=select(1.,-1.,f32(id)>=transforms.header.x);
  out.texcoord=uv;
  return out;
}
// Static arena instances share the camera entry. Their world matrices
// are uploaded once. No CPU-side matrix multiplication per bolt or beam.
@vertex fn fixedBatch(@location(0) p:vec3f,@location(1) a:vec4f,@location(2) b:vec4f,
  @location(3) c:vec4f,@location(4) d:vec4f)->Proj{
  let world=mat4x4f(a,b,c,d)*vec4f(p,1.);
  let pose=transforms.pose[0];
  return project(pose.cur*world,pose.old*world,0u,vec2f(0.));
}
@vertex fn rigid(@location(0) p:vec3f,@builtin(instance_index) id:u32)->Proj {
  let a=transforms.pose[id];
  return project(a.cur*vec4f(p,1.),a.old*vec4f(p,1.),id,vec2f(0.));
}
@vertex fn cutout(@location(0) p:vec3f,@location(1) uv:vec2f,@builtin(instance_index) id:u32)->Proj {
  let a=transforms.pose[id];
  return project(a.cur*vec4f(p,1.),a.old*vec4f(p,1.),id,uv);
}
@vertex fn skin(@location(0) p:vec3f,@location(1) ids:vec4u,@location(2) weights:vec4f,
                @builtin(instance_index) base:u32)->Proj {
  var cur=vec4f(0.);
  var old=vec4f(0.);
  for(var j=0u;j<4u;j++){
    if(weights[j]>0.){
      let a=transforms.pose[base+ids[j]];
      let local=vec4f(p,1.)*weights[j];
      cur+=a.cur*local;
      old+=a.old*local;
    }
  }
  return project(cur,old,base,vec2f(0.));
}
fn encode(now:vec3f,old:vec3f,layer:f32)->vec4f {
  let delta=(now.xy/max(now.z,.0001)-old.xy/max(old.z,.0001))*vec2f(.5,-.5);
  return vec4f(clamp(delta,vec2f(-2.),vec2f(2.)),layer*now.z,1.);
}
@fragment fn solid(
  @location(0) @interpolate(perspective,centroid) now:vec3f,
  @location(1) @interpolate(perspective,centroid) old:vec3f,
  @location(2) @interpolate(flat) layer:f32
)->@location(0) vec4f { return encode(now,old,layer); }
@fragment fn screen(i:Proj)->@location(0) vec4f {
  if(textureSample(grating,gridSampler,i.texcoord).a<.43){discard;}
  return encode(i.current,i.previous,i.layer);
}
`;

export function visibility(device,format){
 const target='rgba16float';let samples=1;
 const shader=device.createShaderModule({code:velocitySource,label:'Motion and coverage'});
 const streamLayout=device.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.VERTEX,buffer:{type:'read-only-storage'}}]});
 const mapLayout=device.createBindGroupLayout({entries:[
   {binding:0,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:'float'}},
   {binding:1,visibility:GPUShaderStage.FRAGMENT,sampler:{type:'filtering'}}
 ]});
 const layouts=[device.createPipelineLayout({bindGroupLayouts:[streamLayout]}),
                device.createPipelineLayout({bindGroupLayouts:[streamLayout,mapLayout]})];
 const layoutsFor=(stride,format,location)=>({arrayStride:stride,attributes:[{shaderLocation:location,offset:0,format}]});
 const pos=layoutsFor(12,'float32x3',0),uv=layoutsFor(8,'float32x2',1);
 const joints=layoutsFor(8,'uint16x4',1),weights=layoutsFor(16,'float32x4',2);
 const instanceBuffer={arrayStride:64,stepMode:'instance',attributes:[0,1,2,3].map(j=>({shaderLocation:1+j,offset:j*16,format:'float32x4'}))};
 const staticObjects=new WeakMap();
 const pipelines=new Map();
 function pipeline(kind,side){
   const key=kind*3+side+(samples===4?12:0);
   if(!pipelines.has(key)){
     const cut=kind===1;
     pipelines.set(key,device.createRenderPipeline({
       label:'Visibility '+key,layout:layouts[cut?1:0],
       vertex:{module:shader,entryPoint:kind===3?'fixedBatch':kind===2?'skin':cut?'cutout':'rigid',buffers:kind===3?[pos,instanceBuffer]:kind===2?[pos,joints,weights]:cut?[pos,uv]:[pos]},
       fragment:{module:shader,entryPoint:cut?'screen':'solid',targets:[{format:target}]},
       primitive:{topology:'triangle-list',frontFace:'ccw',cullMode:side===2?'none':side?'front':'back'},
       multisample:{count:samples},
       depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less-equal'}
     }));
   }
   return pipelines.get(key)
 }
 const resources=new Set(),geometryCache=new WeakMap(),alphaCache=new WeakMap();
 function own(object,buffers){
   const release=()=>{
     for(let b of buffers)b.destroy();
     resources.delete(release);
     object.removeEventListener('dispose',release);
     geometryCache.delete(object);alphaCache.delete(object)
   };
   object.addEventListener('dispose',release);resources.add(release)
 }
 function upload(array,usage){
   const size=Math.max(4,(array.byteLength+3)&~3);
   const b=device.createBuffer({size,usage,mappedAtCreation:true});
   new Uint8Array(b.getMappedRange()).set(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
   b.unmap();return b
 }
 function attribute(a,size,Type=Float32Array){
   const data=a.isInterleavedBufferAttribute?a.data:a;
   const src=data.array;
   if(!a.isInterleavedBufferAttribute&&src instanceof Type&&size===a.itemSize)return src;
   const output=new Type(a.count*size),stride=data.stride||a.itemSize,start=a.offset||0;
   for(let i=0,p=start,k=0;i<a.count;i++,p+=stride)for(let j=0;j<size;j++)output[k++]=src[p+j];
   return output
 }
 function geometry(g){
   let data=geometryCache.get(g);if(data)return data;
   const a=g.attributes,buffers=[];
   function vertex(attr,n,Type){
     const b=upload(attribute(attr,n,Type),GPUBufferUsage.VERTEX);buffers.push(b);return b
   }
   data={p:vertex(a.position,3),size:g.index?.count??a.position.count};
   if(g.index){
     const src=g.index.array;
     data.index=upload(src,GPUBufferUsage.INDEX);buffers.push(data.index);
     data.format=src instanceof Uint32Array?'uint32':'uint16'
   }
   if(a.skinIndex&&a.skinWeight){data.joints=vertex(a.skinIndex,4,Uint16Array);data.weights=vertex(a.skinWeight,4)}
   if(a.uv)data.uv=()=>{if(!data.tex)data.tex=vertex(a.uv,2);return data.tex};
   own(g,buffers);geometryCache.set(g,data);return data
 }
 function alphaMap(map){
   let entry=alphaCache.get(map);if(entry)return entry;
   const image=map.image,w=image.width,h=image.height,mips=1+Math.floor(Math.log2(Math.max(w,h)));
   const tex=device.createTexture({size:[w,h],mipLevelCount:mips,format:'rgba8unorm',
     usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});
   const c=document.createElement('canvas');
   for(let level=0;level<mips;level++){
     c.width=Math.max(1,w>>level);c.height=Math.max(1,h>>level);
     c.getContext('2d').drawImage(image,0,0,c.width,c.height);
     device.queue.copyExternalImageToTexture({source:c,flipY:map.flipY},{texture:tex,mipLevel:level},[c.width,c.height])
   }
   const sampler=device.createSampler({minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',maxAnisotropy:16});
   entry=device.createBindGroup({layout:mapLayout,entries:[{binding:0,resource:tex.createView()},{binding:1,resource:sampler}]});
   own(map,[tex]);alphaCache.set(map,entry);return entry
 }
 let ms,depth,resolved,msView,zView,output,W=0,H=0;
 function freeTargets(){ms?.destroy();depth?.destroy();resolved?.destroy()}
 function allocate(w,h){
   freeTargets();W=w;H=h;
   const usage=GPUTextureUsage.RENDER_ATTACHMENT,size=[w,h],sampleCount=samples;
   ms=samples===4?device.createTexture({label:'Hybrid geometry motion',size,sampleCount,format:target,usage}):null;
   depth=device.createTexture({label:'Geometry depth',size,sampleCount,format:'depth32float',usage});
   resolved=device.createTexture({label:'Visibility resolve',size,format:target,usage:usage|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC});
   msView=ms?.createView();zView=depth.createView();output=resolved.createView()
 }
 let jitterX=0,jitterY=0;
 const history=new WeakMap(),skeletonStamp=new WeakMap(),commands=[];
 let count=0,frame=0,used=0,cut=false,storage,group;
 let stream=new Float32Array(4+16384*32),last=new Float32Array(stream.length);
 const frustum=new T.Frustum(),vp=new T.Matrix4(),base=new T.Matrix4(),local=new T.Matrix4(),joint=new T.Matrix4();
 let camera;
 function put(matrix,index,old){
   const at=4+index*32;
   matrix.toArray(stream,at);
   const prev=old<0?stream:last,read=old<0?at:4+old*32;
   for(let k=0;k<16;k++)stream[at+16+k]=prev[read+k]
 }
 function gather(obj){
   if(!obj.isMesh||!obj.layers.test(camera.layers)||obj.count===0)return;
   const m=obj.material,g=obj.geometry;
   if(!m?.visible||m.transparent||!m.depthWrite||!g?.attributes.position)return;
   if(obj.frustumCulled&&!frustum.intersectsObject(obj))return;
   const skin=obj.isSkinnedMesh,instanced=obj.isInstancedMesh;
   const n=skin?obj.skeleton.bones.length:instanced?obj.count:1;
   if(!n)return;
   const fixed=instanced&&obj.userData.staticBatch&&!(m.alphaTest>0);
   const offset=fixed?0:count;if(!fixed)count+=n;
   if(4+count*32>stream.length){
     let size=stream.length;while(size<4+count*32)size*=2;
     const a=new Float32Array(size);a.set(stream);stream=a;
     const b=new Float32Array(size);b.set(last);last=b
   }
   let prev=history.get(obj);
   if(!prev){prev={frame:-1};history.set(obj,prev)}
   const ready=!cut&&prev.frame===frame-1&&prev.g===g;
   base.multiplyMatrices(vp,obj.matrixWorld);
   if(fixed){
     // The copies in view are packed to the front whenever that set changes.
     let copies=staticObjects.get(obj);const {array,version}=obj.instanceMatrix;
     if(!copies)staticObjects.set(obj,copies={buffer:upload(array,GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST),version});
     else if(copies.version!==version){device.queue.writeBuffer(copies.buffer,0,array);copies.version=version}
   }else if(skin){
     const sk=obj.skeleton;
     if(skeletonStamp.get(sk)!==frame){sk.update();skeletonStamp.set(sk,frame)}
     base.multiply(obj.bindMatrixInverse);
     for(let i=0;i<n;i++){
       joint.fromArray(sk.boneMatrices,16*i).multiply(obj.bindMatrix);
       put(local.multiplyMatrices(base,joint),offset+i,ready&&i<prev.count?prev.offset+i:-1)
     }
   }else if(instanced){
     const a=obj.instanceMatrix.array;
     for(let i=0;i<n;i++){
       local.fromArray(a,16*i).premultiply(base);
       put(local,offset+i,ready&&i<prev.count?prev.offset+i:-1)
     }
   }else put(base,offset,ready?prev.offset:-1);
   prev.frame=frame;prev.offset=offset;prev.count=n;prev.g=g;
   const d=geometry(g),cmd=commands[used]||(commands[used]={});used++;
   const alpha=m.alphaTest>0&&m.map?.image&&d.uv;
   const side=m.side===T.DoubleSide?2:(m.side===T.BackSide)!==(obj.matrixWorld.determinant()<0)?1:0;
   cmd.fixed=fixed?staticObjects.get(obj).buffer:null;
   cmd.pipe=pipeline(fixed?3:skin?2:alpha?1:0,side);cmd.data=d;cmd.alpha=alpha?alphaMap(m.map):null;
   cmd.start=g.drawRange.start;cmd.length=Math.min(d.size-cmd.start,g.drawRange.count);
   cmd.instances=instanced?n:1;cmd.first=offset
 }
 function collect(scene,cam){
   camera=cam;
   vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
   if(!count)put(vp,count++,cut?-1:0);
   frustum.setFromProjectionMatrix(vp);scene.traverseVisible(gather)
 }
 function draw(encoder,scene,cam,view,gun,show,width,height,reset=false,countAA=1){
   const changed=width!==W||height!==H||samples!==countAA;
   cut=!!reset||changed;
   if(changed){samples=countAA;allocate(width,height)}
   count=0;used=0;frame++;
   // The color renderer has updated both scene graphs before this pass.
   // Subtract the change of Halton sample, never the actual camera or rig motion.
   // The history lives on the stationary output grid.
   const jx=-.5*cam.projectionMatrix.elements[8],jy=.5*cam.projectionMatrix.elements[9];
   stream[1]=cut?0:jx-jitterX;stream[2]=cut?0:jy-jitterY;jitterX=jx;jitterY=jy;
   collect(scene,cam);const weapon=used;stream[0]=count;
   if(show)collect(view,gun);
   if(!storage||storage.size<stream.byteLength){
     storage?.destroy();
     storage=device.createBuffer({label:'Current and previous pose stream',size:stream.byteLength,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
     group=device.createBindGroup({layout:streamLayout,entries:[{binding:0,resource:{buffer:storage}}]})
   }
   device.queue.writeBuffer(storage,0,stream.buffer,0,(4+count*32)*4);
   const pass=encoder.beginRenderPass({
    label:'Scene and weapon visibility',
    colorAttachments:[samples===4?
      {view:msView,resolveTarget:output,loadOp:'clear',storeOp:'discard',clearValue:[0,0,160,0]}:
      {view:output,loadOp:'clear',storeOp:'store',clearValue:[0,0,160,0]}],
     depthStencilAttachment:{view:zView,depthLoadOp:'clear',depthStoreOp:'discard',depthClearValue:1}
   });
   // Disjoint hardware depth ranges provide the weapon's separate depth layer
   // without breaking MSAA coverage along its silhouette or clearing the color.
   pass.setViewport(0,0,W,H,.5,1);pass.setBindGroup(0,group);
   let current=null;
   for(let j=0;j<used;j++){
     if(j===weapon)pass.setViewport(0,0,W,H,0,.4999);
     const cmd=commands[j],d=cmd.data;
     if(current!==cmd.pipe){current=cmd.pipe;pass.setPipeline(current)}
     pass.setVertexBuffer(0,d.p);
     if(cmd.fixed)pass.setVertexBuffer(1,cmd.fixed);
     if(cmd.alpha){pass.setVertexBuffer(1,d.uv());pass.setBindGroup(1,cmd.alpha)}
     if(d.joints){pass.setVertexBuffer(1,d.joints);pass.setVertexBuffer(2,d.weights)}
     if(d.index){
       pass.setIndexBuffer(d.index,d.format);
       pass.drawIndexed(cmd.length,cmd.instances,cmd.start,0,cmd.first)
     }else pass.draw(cmd.length,cmd.instances,cmd.start,cmd.first)
     cmd.data=cmd.alpha=null
   }
   pass.end();
   const swap=last;last=stream;stream=swap;
   return output
 }
 function dispose(){
   freeTargets();storage?.destroy();
   for(let release of resources)release();
   commands.length=0;pipelines.clear()
 }
 return {draw,dispose}
}
