import * as T from 'three';
import {device} from 'device';
// Encode the correlated roughness and metallic channels of steel into
// opaque BC1 blocks. Build each mip from the uncompressed source for stable
// specular response. The normal/albedo and cutout maps retain full precision.
export function surfacePack(source,renderer){
 if(!renderer.extensions.has('WEBGL_compressed_texture_s3tc'))return source;
 const levels=[],ib=new Uint8Array(16),blue=new Uint8Array(16);
 let data=source.image.data,w=source.image.width;
 while(w){
   let out=new Uint8Array(Math.ceil(w/4)**2*8),at=0;
   for(let y=0;y<w;y+=4)for(let x=0;x<w;x+=4){
     let lo=255,hi=0,low=0,high=0;
     for(let j=0;j<16;j++){
       const k=(Math.min(w-1,x+(j&3))+Math.min(w-1,y+(j>>2))*w)*4;
       const v=ib[j]=data[k+1],b=blue[j]=data[k+2];
       if(v<lo){lo=v;low=b}if(v>=hi){hi=v;high=b}
     }
     const a=(hi>>3)<<11|(hi>>2)<<5|(high>>3),b=(lo>>3)<<11|(lo>>2)<<5|(low>>3);
     let indices=0;
     if(a>b){
       const span=hi-lo,db=high-low,r=3/Math.max(1,span*span*4+db*db);
       for(let j=0;j<16;j++){
         const k=Math.max(0,Math.min(3,Math.round(((hi-ib[j])*span*4+(high-blue[j])*db)*r)));
         indices|=(k===3?1:k===0?0:k+1)<<(j*2)
       }
     }
     out[at++]=a;out[at++]=a>>8;out[at++]=b;out[at++]=b>>8;
     for(let j=0;j<4;j++)out[at++]=indices>>>(8*j)
   }
   levels.push({data:out,width:w,height:w});
   const n=w>>1,next=new Uint8Array(n*n*4);
   for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(let c=1;c<=2;c++){
     const k=((y*w+x)*8+c);
     next[(y*n+x)*4+c]=(data[k]+data[k+4]+data[k+4*w]+data[k+4*w+4]+2)>>2
   }
   w=n;data=next
 }
 const packed=new T.CompressedTexture(levels,source.image.width,source.image.height,T.RGB_S3TC_DXT1_Format);
 packed.wrapS=packed.wrapT=T.RepeatWrapping;packed.minFilter=T.LinearMipmapLinearFilter;packed.magFilter=T.LinearFilter;
 packed.anisotropy=Math.min(device.modest?4:16,renderer.capabilities.getMaxAnisotropy());packed.needsUpdate=true;
 document.body.dataset.packing='BC1';return packed
}
