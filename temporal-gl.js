import * as T from 'three';

// WebGL 2 camera reprojection. Input and output RGB are display encoded.
// History A stores log view depth with disjoint ranges for world and weapon.
// Neither history nor velocity passes touch the tone map or perform sharpening.
export function temporalGL(renderer,stage,pass,hdr){
  const target=(name,filter)=>{
    const t=new T.WebGLRenderTarget(1,1,{
      type:hdr?T.HalfFloatType:T.UnsignedByteType,format:T.RGBAFormat,
      minFilter:filter,magFilter:filter,generateMipmaps:false,
      depthBuffer:false,stencilBuffer:false
    });
    t.texture.name=name;
    return t;
  };
  const velocity=target('Camera velocity and depth',T.NearestFilter);
  let previous=target('Temporal A',T.LinearFilter),next=target('Temporal B',T.LinearFilter);
  const pixel=new T.Vector2(1,1),size=new T.Vector2();
  const worldVP=new T.Matrix4(),gunVP=new T.Matrix4(),lastWorld=new T.Matrix4(),lastGun=new T.Matrix4();
  const unjittered=new T.Matrix4(),reprojectWorld=new T.Matrix4(),reprojectGun=new T.Matrix4();
  let valid=false,wasShown=false;
  // In RGBA8 store log pixel displacement around an exact zero code. Packing
  // normalized UV velocity directly into eight bits would lose subpixel motion.
  const motion=stage(`
    uniform highp sampler2D worldZ,weaponZ;
    uniform mat4 reproWorld,reproGun;
    uniform vec2 px;
    uniform bool showGun;
    void main(){
      ivec2 i=ivec2(gl_FragCoord.xy);
      float g=showGun?texelFetch(weaponZ,i,0).x:1.;
      bool arm=g<.999999;
      float d=arm?g:texelFetch(worldZ,i,0).x;
      // Reciprocal depth gives the correct near and far limits on both lenses.
      float nearInv=arm?100.:20.;
      float farInv=arm?.1:.00625;
      float z=1./(d*farInv+(1.-d)*nearInv);
      vec4 clip=vec4(v*2.-1.,d*2.-1.,1.);
      vec4 last=arm?reproGun*clip:reproWorld*clip;
      vec2 delta=.5*last.xy/max(last.w,.00001)+.5-v;
      // Because clip.w above is 1, last.w is previous z divided by current z.
      float k=arm?.04615793:.03950603; // .46 / log2(far / near)
      float base=arm?.54:0.;
      float key=base+clamp(log2(z*nearInv)*k,0.,.46);
      float expected=base+clamp(log2(max(z*last.w*nearInv,1.))*k,0.,.46);
      if(last.w<=0.||abs(last.z)>last.w*1.0001||any(greaterThan(abs(last.xy),vec2(last.w))))expected=.5;
      `+(hdr?'':`
      vec2 stepPx=delta/px;
      if(any(greaterThan(abs(stepPx),vec2(240.))))expected=.5;
      delta=(128.+round(sign(stepPx)*log2(1.+abs(stepPx))*16.))/255.;
      `)+`
      gl_FragColor=vec4(delta,key,expected);
    }
  `,{worldZ:null,weaponZ:null,reproWorld:reprojectWorld,reproGun:reprojectGun,px:pixel,showGun:false});

  const filter=stage(`
    uniform sampler2D sourceTex,historyTex,velocityTex;
    uniform vec2 px;
    uniform bool resetFrame;
    uniform float reactive;
    vec3 toYCoCg(vec3 c){
      float rb=.5*(c.r+c.b);
      return vec3(.5*(rb+c.g),.5*(c.r-c.b),.5*(c.g-rb));
    }
    vec3 toRgb(vec3 c){return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}
    void main(){
      ivec2 i=ivec2(gl_FragCoord.xy);
      vec4 motion=texelFetch(velocityTex,i,0);
      vec3 current=clamp(texelFetch(sourceTex,i,0).rgb,0.,1.);
      gl_FragColor=vec4(current,motion.z);
      if(resetFrame||abs(motion.w-.5)<.025)return;
      vec2 delta=motion.xy;
      `+(hdr?'':`
      vec2 bits=round(delta*255.)-128.;
      delta=sign(bits)*(exp2(abs(bits)/16.)-1.)*px;
      `)+`
      vec2 oldUv=v+delta;
      if(any(lessThan(oldUv,px*.5))||any(greaterThan(oldUv,1.-px*.5)))return;
      // Nearest depth avoids phantom depths between the hand and the background.
      vec4 history=texture2D(historyTex,oldUv);
      float nearest=texelFetch(historyTex,ivec2(oldUv/px),0).a;
      float depthError=abs(motion.w-nearest);
      float stable=1.-smoothstep(.004,.012,depthError);
      if(stable<=0.)return;
      vec3 center=toYCoCg(current);
      vec3 lo=center,hi=center;
      vec3 first=center*4.,second=center*center*4.;
      ivec2 end=textureSize(sourceTex,0)-1;
      // 3 x 3 binomial moments, with the center sample reused above.
      for(int y=-1;y<=1;y++){
        for(int x=-1;x<=1;x++){
          if(x==0&&y==0)continue;
          ivec2 p=clamp(i+ivec2(x,y),ivec2(0),end);
          vec3 c=toYCoCg(clamp(texelFetch(sourceTex,p,0).rgb,0.,1.));
          float w=(x==0||y==0)?2.:1.;
          first+=c*w;
          second+=c*c*w;
          lo=min(lo,c);
          hi=max(hi,c);
        }
      }
      vec3 mean=first*.0625;
      vec3 sigma=sqrt(max(second*.0625-mean*mean,vec3(0.)));
      float speed=length(delta/px);
      float moving=smoothstep(.84,19.,speed);
      float gamma=mix(1.48,1.02,max(moving,reactive));
      vec3 radius=sigma*gamma+vec3(.004,.002,.002);
      lo=max(lo,mean-radius);
      hi=min(hi,mean+radius);
      // Project along a ray into the variance box to avoid hue shifts.
      vec3 pivot=.5*(lo+hi), extent=.5*(hi-lo)+vec3(.0005);
      vec3 past=toYCoCg(history.rgb);
      vec3 diff=past-pivot;
      vec3 test=abs(diff)/extent;
      float scale=max(max(test.x,test.y),max(test.z,1.));
      vec3 clipped=pivot+diff/scale;
      float disagreement=abs(past.x-center.x)/(.035+sigma.x*1.43);
      float changed=smoothstep(.56,1.84,disagreement);
      // No per-object velocities on this path. Trust new samples at moving
      // edges, during impacts, and especially on a cycling weapon.
      float trust=mix(.907,.665,moving)*(1.-reactive*.92)*stable;
      trust*=1.-changed*(motion.z>.5?.77:.63);
      trust*=1.-.32*smoothstep(.021,.1,abs(motion.w-history.a));
      gl_FragColor.rgb=clamp(mix(current,toRgb(clipped),trust),0.,1.);
    }
  `,{sourceTex:null,historyTex:null,velocityTex:velocity.texture,px:pixel,resetFrame:true,reactive:0});

  function resize(w,h){
    const width=Math.max(1,w|0),height=Math.max(1,h|0);
    for(const t of [velocity,previous,next])t.setSize(width,height);
    pixel.set(1/width,1/height);valid=false;
  }
  function resolve(input,worldDepth,gunDepth,cam,gun,show,reset,reactive){
    const img=input.image;
    if(img&&(img.width!==velocity.width||img.height!==velocity.height))resize(img.width,img.height);
    else if(!img&&!valid){
      renderer.getDrawingBufferSize(size);resize(size.x,size.y);
    }
    const visible=!!(show&&gunDepth),discardHistory=!!reset||!valid||visible!==wasShown;
    unjittered.copy(cam.projectionMatrix);unjittered.elements[8]=unjittered.elements[9]=0;
    worldVP.multiplyMatrices(unjittered,cam.matrixWorldInverse);
    unjittered.copy(gun.projectionMatrix);unjittered.elements[8]=unjittered.elements[9]=0;
    gunVP.multiplyMatrices(unjittered,gun.matrixWorldInverse);
    if(discardHistory){
      reprojectWorld.identity();reprojectGun.identity();
    }else{
      reprojectWorld.copy(worldVP).invert().premultiply(lastWorld);
      reprojectGun.copy(gunVP).invert().premultiply(lastGun);
    }
    const m=motion.uniforms;
    m.worldZ.value=worldDepth;
    m.weaponZ.value=gunDepth||worldDepth;
    m.showGun.value=visible;
    pass(motion,velocity);
    const f=filter.uniforms;
    f.sourceTex.value=input;
    f.historyTex.value=previous.texture;
    f.resetFrame.value=discardHistory;
    f.reactive.value=T.MathUtils.clamp(reactive||0,0,1);
    pass(filter,next);
    lastWorld.copy(worldVP);lastGun.copy(gunVP);
    valid=true;wasShown=visible;
    const old=previous;previous=next;next=old;
    return previous.texture;
  }
  return {resize,resolve};
}
