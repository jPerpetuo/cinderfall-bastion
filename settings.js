import {device} from 'device';
// Columns follow keys. The last one lets the resolution follow the frame rate. Ultra never gives a pixel up.
const presets={
 mobile:['smaa',false,60,0,false,1,1,30,30,true,60,0,true],
 low:   ['smaa',false,65,0,false,1,1,30,30,false,48,0,true],
 medium:['taa',false,85,1,true,1,2,60,55,true,56,1,true],
 high:  ['taa',true,100,1,true,2,2,80,75,true,66,1,true],
 ultra: ['hybrid',true,100,2,true,2,3,100,100,true,72,1,false]
};
const keys=['aa','gpu','quality','shadows','contact','reflections','fog','rain','particles','bloom','sharpness','geometry','adaptive'];
export function settings($,opt,prefs,hw,post,resize,save,volume,sound,muscle=2){
 const all=[...document.querySelectorAll('#prefs input,#prefs select')];
 const defaults={},check=e=>e.type==='checkbox';
 const read=e=>opt[e.id]=check(e)?e.checked:['preset','aa','visor'].includes(e.id)?e.value:Number(e.value);
 function set(e,value){
   if(check(e))e.checked=!!value;
   else if(e.type==='range'||[...e.options].some(a=>a.value===String(value)))e.value=value;
   read(e);
   if(e.type==='range')e.nextElementSibling.value=e.value+(e.id==='fovy'?'°':'%')
 }
 function sync(){
   $('gpu').disabled=!hw?.healthy||!['taa','hybrid'].includes(opt.aa);
   if(!hw?.healthy){$('gpu').checked=false;opt.gpu=false}
   $('backend').textContent='Three.js  /  WebGL 2'+(hw?.healthy?' + WebGPU':'')+'  /  VSync via browser';
 }
 const defaultScale=Math.max(50,Math.min(100,5*Math.floor(20*Math.sqrt(2650000/(innerWidth*innerHeight))/devicePixelRatio)));
 if(device.handheld){
   // A phone shows a small picture on a dense screen. It starts from its own preset.
   // About 1.8 pixels per point is sharp in the hand. A tablet has more points, so it gets fewer each.
   const density=Math.min(1.8,Math.sqrt(1.2e6/(innerWidth*innerHeight)));
   presets.mobile[2]=Math.max(25,Math.min(100,5*Math.round(20*density/devicePixelRatio)));
   $('quality').min=25;$('preset').value='mobile';
   keys.forEach((k,i)=>set($(k),presets.mobile[i]))
 }
 // Graphics built into the processor cannot carry High. The first run starts from what they can.
 if(!device.handheld){
   const pick=['low','medium','high'][muscle];
   $('preset').value=pick;keys.forEach((k,i)=>set($(k),presets[pick][i]))
 }
 for(const e of all){
    defaults[e.id]=read(e);
    // Settings added after a preset was saved take that preset's value.
    // Whoever chose a preset by name keeps the preset, also after its values change. A custom mix stays as it was.
    let v=presets[prefs.preset]?.[keys.indexOf(e.id)]??prefs[e.id]??defaults[e.id];
    if(e.id==='quality'&&prefs.quality===undefined&&!device.handheld)v=Math.min(v,defaultScale);
    if(e.id==='silence')v=prefs.muted??v;
    set(e,v);
    e.oninput=()=>{
      set(e,check(e)?e.checked:e.value);
      if(e.id==='preset'&&presets[opt.preset])keys.forEach((k,i)=>set($(k),presets[opt.preset][i]));
      else if(keys.includes(e.id))set($('preset'),'custom');
      if(['quality','preset','adaptive'].includes(e.id))resize();
      device.lean=!opt.geometry;
      if(['aa','gpu','shadows','reflections','preset','bloom'].includes(e.id))post.invalidate();
      if(e.id==='volume'&&opt.volume>0)set($('silence'),false);
      if(['volume','sfx','ambience','silence'].includes(e.id))volume();
      sync();save()
    };
    if(['sfx','ambience','volume'].includes(e.id))e.onchange=()=>sound.preview(e.id==='ambience'?'ambience':'sfx')
 }
 if(keys.some((k,i)=>opt[k]!==presets[opt.preset]?.[i]))set($('preset'),'custom');
 function page(id){
   for(const a of document.querySelectorAll('#prefs nav button')){
     const sel=a.dataset.page===id;a.classList.toggle('active',sel);a.setAttribute('aria-pressed',String(sel));$(a.dataset.page).hidden=!sel
   }
 }
 for(const a of document.querySelectorAll('#prefs nav button'))a.onclick=()=>page(a.dataset.page);
 $('defaults').onclick=()=>{
   for(const e of all)set(e,defaults[e.id]);
   device.lean=!opt.geometry;
   sync();volume();resize();post.invalidate();save()
 };
 page('video');device.lean=!opt.geometry;sync();volume();resize();window.addEventListener('resize',resize)
}
