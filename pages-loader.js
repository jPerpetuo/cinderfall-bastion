// Linked only into the hosted build. Preloads start while Three.js is parsing.
const manifest=JSON.parse(document.getElementById('assets').textContent);
await Promise.all(Object.entries(manifest).map(async ([key,url])=>{
  try{
    const response=await fetch(url,{mode:'cors',credentials:'same-origin'});
    if(!response.ok)throw Error('HTTP '+response.status);
    const unpacked=response.body.pipeThrough(new DecompressionStream('gzip'));
    const buffer=await new Response(unpacked).arrayBuffer();
    const length=new DataView(buffer).getUint32(0,true);
    const start=4+((length+3)&~3);
    const meta=new TextDecoder().decode(new Uint8Array(buffer,4,length));
    const object=JSON.parse(meta,(_,v)=>v?.$slice?
      new Uint8Array(buffer,start+v.$slice[0],v.$slice[1]):v);
    __bundle[key]={[key==='vessel'?'default':key]:object};
  }catch(error){throw Error('Failed to load '+key+' ('+error.message+'). Reload this page to retry.')}
}));
