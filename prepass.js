// Depth first. The large solid shapes are laid down once without colour, so the lit shader, by far
// the dearest step of a frame, runs only for the surface that ends up in view.
// A mesh joins by naming its shape: userData.mass is 'plain', or 'lip' and 'deck' for the boxes
// that agedMetal chamfers. Anything that bends its vertices any other way must stay out.
import * as T from 'three';
import {device} from 'device';
import {chamfer} from 'terrain';

function bare(kind,side){
 // Pushed back by a hair: the real surface always wins the test against its own stand-in.
 const mat=new T.MeshBasicMaterial({colorWrite:false,fog:false,toneMapped:false,side,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
 if(kind!=='plain'){
   mat.onBeforeCompile=shader=>{
     shader.vertexShader='attribute vec3 inset;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+chamfer(kind==='deck'))
   };
   mat.customProgramCacheKey=()=>'bare-'+kind
 }
 return mat
}
const mats=new Map(),identity=new T.Matrix4();
export function depthFirst(renderer,root,reach=0){
 // The graphics chip of a phone already sorts surfaces by itself. There this would be a second trip.
 if(device.handheld)return Object.assign(()=>{},{prepare(){}});
 const gl=renderer.getContext(),stage=new T.Scene(),groups=new Map(),jobs=[];stage.matrixWorldAutoUpdate=false;
 const frustum=new T.Frustum(),clip=new T.Matrix4(),pose=new T.Matrix4(),ball=new T.Sphere();
 let eye;
 // three.js opens each group with one speck that covers nothing. That sets the program and every state.
 // The rest needs a pose and a call each, so they go straight to the driver at a tenth of the cost.
 function open(kind,side,instanced){
   const key=kind+side;if(!mats.has(key))mats.set(key,bare(kind,side));
   const id=key+instanced;let group=groups.get(id);if(group)return group;
   const speck=new T.BufferGeometry();
   for(const name of ['position','inset'])speck.setAttribute(name,new T.BufferAttribute(new Float32Array(9),3));
   const lead=instanced?new T.InstancedMesh(speck,mats.get(key),1):new T.Mesh(speck,mats.get(key));
   if(instanced)lead.setMatrixAt(0,identity);
   lead.frustumCulled=false;lead.renderOrder=-1;stage.add(lead);
   group={mat:mats.get(key),list:[],place:null};groups.set(id,group);
   lead.onAfterRender=()=>{
     const home=gl.getParameter(gl.VERTEX_ARRAY_BINDING);
     group.place??=gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM),'modelViewMatrix');
     for(const {o,twin,vao,size,type} of group.list){
       if(twin.visible||!vao)continue;
       const n=twin.count??1;if(!n)continue;
       const range=o.geometry.drawRange,length=Math.min(size-range.start,range.count);
       gl.uniformMatrix4fv(group.place,false,pose.multiplyMatrices(eye,o.matrixWorld).elements);
       gl.bindVertexArray(vao);
       if(!type){if(instanced)gl.drawArraysInstanced(gl.TRIANGLES,range.start,length,n);else gl.drawArrays(gl.TRIANGLES,range.start,length)}
       else{
         const at=range.start*(type===gl.UNSIGNED_INT?4:2);
         if(instanced)gl.drawElementsInstanced(gl.TRIANGLES,length,type,at,n);else gl.drawElements(gl.TRIANGLES,length,type,at)
       }
       renderer.info.update(length,gl.TRIANGLES,n)
     }
     // Leave everything the way three.js remembers it.
     gl.uniformMatrix4fv(group.place,false,lead.modelViewMatrix.elements);gl.bindVertexArray(home)
   };
   return group
 }
 // Copies the vertex layout three.js has just bound, buffers included. Nothing is stored twice.
 function copy(){
   const list=[],index=gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING),home=gl.getParameter(gl.VERTEX_ARRAY_BINDING),most=gl.getParameter(gl.MAX_VERTEX_ATTRIBS);
   for(let k=0;k<most;k++)if(gl.getVertexAttrib(k,gl.VERTEX_ATTRIB_ARRAY_ENABLED)){
     const a=name=>gl.getVertexAttrib(k,gl['VERTEX_ATTRIB_ARRAY_'+name]);
     list.push([k,a('BUFFER_BINDING'),a('SIZE'),a('TYPE'),a('NORMALIZED'),a('STRIDE'),gl.getVertexAttribOffset(k,gl.VERTEX_ATTRIB_ARRAY_POINTER),a('DIVISOR')])
   }
   const vao=gl.createVertexArray();gl.bindVertexArray(vao);
   for(const [k,buffer,...layout] of list){
     const divisor=layout.pop();
     gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(k);gl.vertexAttribPointer(k,...layout);gl.vertexAttribDivisor(k,divisor)
   }
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bindVertexArray(home);return vao
 }
 root.traverse(o=>{
   const kind=o.userData.mass;if(!kind)return;
   const g=o.geometry,instanced=!!o.isInstancedMesh;
   if(!g.boundingSphere)g.computeBoundingSphere();
   // A small part hides too little to pay for its own draw.
   if(!instanced&&g.boundingSphere.radius<reach)return;
   if(instanced&&!o.boundingSphere)o.computeBoundingSphere();
   const group=open(kind,o.material.side,instanced),twin=instanced?new T.InstancedMesh(g,group.mat,0):new T.Mesh(g,group.mat);
   if(instanced)twin.instanceMatrix=o.instanceMatrix;
   twin.matrixWorld=o.matrixWorld;twin.matrixAutoUpdate=twin.matrixWorldAutoUpdate=twin.frustumCulled=false;
   const job={o,twin,vao:null,version:-1,size:g.index?g.index.count:g.attributes.position.count,type:g.index?g.index.array instanceof Uint32Array?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT:0};
   twin.onAfterRender=()=>{job.vao??=copy()};
   jobs.push(job);group.list.push(job);stage.add(twin)
 });
 const shown=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true};
 return Object.assign(camera=>{
   eye=camera.matrixWorldInverse;frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,eye));
   for(const job of jobs){
     const {o,twin}=job,version=o.instanceMatrix?.version??0;
     const seen=shown(o)&&(!o.frustumCulled||frustum.intersectsSphere(ball.copy(o.boundingSphere||o.geometry.boundingSphere).applyMatrix4(o.matrixWorld)));
     // three.js draws a shape the first time, and again whenever its copies were repacked, to send them over.
     twin.visible=seen&&(!job.vao||job.version!==version);twin.count=seen?o.count??1:0;
     if(twin.visible)job.version=version
   }
   renderer.render(stage,camera)
 },{prepare(camera){renderer.compile(stage,camera)}})
}
