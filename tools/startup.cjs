// Local, automated cold/warm Pages measurement. Only serve release artifacts.
const {chromium}=require('playwright'), http=require('node:http'), fs=require('node:fs');
const {gzipSync}=require('node:zlib'), assert=require('node:assert/strict');
const dir=process.argv[2]||'docs', files=new Map(), server=http.createServer((req,res)=>{
  const file=files.get(req.url);
  if(!file){res.writeHead(404);res.end();return}
  res.writeHead(200,file.headers);res.end(file.body)
});
function add(path,mime,compress=false){
  const raw=fs.readFileSync(dir+'/'+path),body=compress?gzipSync(raw,{level:6}):raw;
  files.set('/'+path,{body,headers:{'Content-Type':mime,'Content-Length':body.length,
    'Cache-Control':path==='index.html'?'no-store':'public,max-age=600',
    ...(compress?{'Content-Encoding':'gzip'}:{})}})
}
add('index.html','text/html; charset=utf-8',true);
if(fs.existsSync(dir+'/assets'))for(const f of fs.readdirSync(dir+'/assets')){
  if(/^[a-z0-9.-]+\.bin$/.test(f))add('assets/'+f,'application/octet-stream');
  if(/^[a-z0-9.-]+\.js$/.test(f))add('assets/'+f,'text/javascript',true)
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({channel:process.env.QA_BROWSER||'chrome',headless:true,
    args:['--enable-precise-memory-info',...(process.env.CI?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])]});
  try{
    const p=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    await p.addInitScript(()=>{
      window.phases={};
      const watch=new MutationObserver(()=>{
        const phase=document.getElementById('phase')?.textContent;
        if(phase&&!window.phases[phase])window.phases[phase]=Math.round(performance.now());
        if(document.getElementById('loading')?.hidden){
          window.bootTime=performance.now();watch.disconnect()
        }
      });
      watch.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
    });
    const session=await p.context().newCDPSession(p);
    for(const load of ['cold','warm']){
      await p.goto('http://127.0.0.1:'+server.address().port+'/index.html');
      await p.waitForFunction(()=>window.bootTime||/error|failed|invalid/i.test(document.querySelector('#loading')?.textContent),null,{timeout:process.env.CI?240000:85000});
      assert.deepEqual(errors,[]);
      const meta=await p.evaluate(()=>({readyMs:Math.round(window.bootTime),phases:window.phases,mode:document.body.dataset.aa,
        materials:document.body.dataset.compute,volume:document.body.dataset.volumes,
        assets:performance.getEntriesByType('resource').filter(e=>e.name.includes('/assets/')).map(e=>[e.name.split('/').pop(),e.transferSize]),
        transfer:performance.getEntriesByType('navigation')[0].transferSize,
        visor:document.querySelector('#visor')?.value}));
      assert(meta.readyMs>0);
      if(files.size>1)assert.equal(meta.assets.length,6);
      await session.send('HeapProfiler.collectGarbage');
      const heap=await session.send('Runtime.getHeapUsage');
      const data={load,...meta,bytes:meta.transfer+meta.assets.reduce((s,a)=>s+a[1],0),
        jsHeap:heap.usedSize,external:heap.backingStorageSize};
      console.log(JSON.stringify(data))
    }
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>server.close());
