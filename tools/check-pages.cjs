// Verify the actual loader, all hashed filenames and the packed data against
// the source exports. This also catches mixed deployments and damaged slices.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=process.argv[2]||'docs';
const page=fs.readFileSync(root+'/index.html','utf8');
const manifest=page.match(/<script type="application\/json" id="assets">([^<]+)<\/script>/)[1];
const names=JSON.parse(manifest);
assert.deepEqual(Object.keys(names).sort(),['bastion','bestiary','blight','motion','vessel']);
function read(url){
  assert(/^assets\/[a-z]+\.[a-f0-9]{16}\.(bin|js)$/.test(url),url);
  const bytes=fs.readFileSync(root+'/'+url);
  assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0,16),url.split('.')[1],url);
  return bytes
}
const runtime=read(page.match(/<script defer src="([^"]+)"/)[1]).toString();
const loader=fs.readFileSync('pages-loader.js','utf8');
assert(runtime.includes(loader));
assert(!runtime.includes('/*GAME_BUNDLE*/'));
const requests=new Set(),ctx={
  __bundle:{},document:{getElementById:id=>{assert.equal(id,'assets');return {textContent:manifest}}},
  fetch:async url=>{
    assert(!requests.has(url)&&page.includes('as="fetch" crossorigin href="'+url+'"'),url);
    requests.add(url);
    return new Response(read(url))
  },DecompressionStream,Response,TextDecoder,Uint8Array
};
(async()=>{
  await vm.runInNewContext('(async()=>{'+loader+'})()',ctx);
  assert.equal(requests.size,5);
  for(const key of Object.keys(names)){
    const raw=fs.readFileSync(key+(key==='vessel'?'.json':'.js'),'utf8');
    const expected=JSON.parse(key==='vessel'?raw:raw.split('export const '+key+'=')[1].trim().slice(0,-1));
    const actual=ctx.__bundle[key][key==='vessel'?'default':key];
    const result=JSON.stringify(actual,(_,v)=>v instanceof Uint8Array?Buffer.from(v).toString('base64'):v);
    assert(result===JSON.stringify(expected),key+' did not round-trip');
    console.log('Verified',names[key])
  }
})().catch(e=>{console.error(e);process.exitCode=1});
