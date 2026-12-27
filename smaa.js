import * as T from 'three';
// SMAA 1x with analytical coverage. Use the endpoint displacements and
// crossing edges directly instead of shipping precomputed area images.
export function morphological(stage,pass){
 const rt=(format=T.RGBAFormat)=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,format});
 const edge=rt(T.RGFormat),weight=rt(),final=rt();
 const px=new T.Vector2();
 const detect=stage(`
 uniform sampler2D src;uniform vec2 px;
 float y(vec2 uv){return dot(texture2D(src,uv).rgb,vec3(.25,.62,.13));}
 void main(){
  vec2 X=vec2(px.x,0.),Y=vec2(0.,px.y);
  float l=y(v),left=y(v-X),down=y(v-Y);
  vec2 d=abs(l-vec2(left,down));
  float a=max(d.x,d.y);
  if(a<.056){gl_FragColor=vec4(0.);return;}
  a=max(a,max(abs(l-y(v+X)),abs(l-y(v+Y))));
  a=max(a,max(abs(left-y(v-X-X)),abs(down-y(v-Y-Y))));
  gl_FragColor=vec4(step(vec2(max(.056,a*.46)),d),0.,1.);
 }`,{px,src:null});
 const find=stage(`
 uniform sampler2D edges;uniform vec2 px;
 vec2 pairAt(vec2 q, bool horiz){
   vec2 e=texture2D(edges,q).rg;
   return horiz?e.yx:e.xy;
 }
 // Record the first topological change and the signed turn of the line.
 vec2 endAt(vec2 q,vec2 along,vec2 across,bool h,float signD){
   vec2 p=q;
   for(int i=1;i<=12;i++){
     vec2 stepQ=p+along*signD;
     vec2 turn=signD>0.?stepQ:p;
     float u=pairAt(turn,h).y, d=pairAt(turn-across,h).y;
     if(pairAt(stepQ,h).x<.5||u+d>.5)return vec2(float(i)-.5,u-d);
     p=stepQ;
   }
   return vec2(12.5,0.);
 }
 vec2 area(bool h){
   vec2 along=h?vec2(px.x,0.):vec2(0.,px.y);
   vec2 across=h?vec2(0.,px.y):vec2(px.x,0.);
   vec2 a=endAt(v,along,across,h,-1.),b=endAt(v,along,across,h,1.);
   if(a.y==0.&&b.y==0.)return vec2(0.);
   float dist=a.x+b.x;
   float level=dot(a.yx,vec2(b.x,b.y))/dist;
   if(a.y*b.y>0.)level*=1.-smoothstep(1.,min(5.,dist*.5+.55),min(a.x,b.x));
   float corner=1.-.32*step(.5,a.y*b.y);
   float coverage=level*corner*.48;
   return clamp(vec2(coverage,-coverage),0.,.48);
 }
 void main(){
  vec2 e=texture2D(edges,v).rg;
  gl_FragColor=vec4(e.r>.5?area(false):vec2(0.),e.g>.5?area(true):vec2(0.));
 }`,{px,edges:edge.texture});
 const apply=stage(`
 uniform sampler2D src,weights;uniform vec2 px;
 void main(){
  vec2 x=vec2(px.x,0.),y=vec2(0.,px.y);
  vec4 center=texture2D(weights,v);
  vec2 w=vec2(center.r,texture2D(weights,v+x).g),h=vec2(center.b,texture2D(weights,v+y).a);
  vec2 d=max(w.x,w.y)>max(h.x,h.y)?x*(w.y-w.x):y*(h.y-h.x);
  gl_FragColor=texture2D(src,v+d);
 }`,{px,src:null,weights:weight.texture});
 return src=>{
   const {width,height}=src.image;
   px.set(1/width,1/height);
   for(const b of [edge,weight,final])b.setSize(width,height);
   detect.uniforms.src.value=apply.uniforms.src.value=src;
   pass(detect,edge);pass(find,weight);pass(apply,final);return final.texture
 }
}
