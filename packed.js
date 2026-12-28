// Native packed views for Pages, base64 for the standalone offline game.
export function bytes(data,Type=Uint8Array){
  let raw=data;
  if(typeof data==='string'){
    if(Uint8Array.fromBase64)raw=Uint8Array.fromBase64(data);
    else{
      const src=atob(data);raw=new Uint8Array(src.length);
      for(let i=0;i<src.length;i++)raw[i]=src.charCodeAt(i)
    }
  }
  if(raw.byteLength%Type.BYTES_PER_ELEMENT)throw Error('Misaligned geometry data');
  return Type===Uint8Array?raw:new Type(raw.buffer,raw.byteOffset,raw.byteLength/Type.BYTES_PER_ELEMENT)
}
