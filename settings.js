const presets={
 low:   ['smaa',false,65,0,false,1,1,30,30,false,48],
 medium:['taa',false,85,1,true,1,2,60,55,true,56],
 high:  ['taa',true,100,1,true,2,2,80,75,true,66],
 ultra: ['hybrid',true,100,2,true,2,3,100,100,true,72]
};
const keys=['aa','gpu','quality','shadows','contact','reflections','fog','rain','particles','bloom','sharpness'];
export function settings($,opt,prefs,hw,post,resize,save,volume,sound){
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
   $('backend').textContent='Three.js  /  '+document.body.dataset.compute+' materials  /  VSync via browser';
 }
 const defaultScale=Math.max(50,Math.min(100,5*Math.floor(20*Math.sqrt(2650000/(innerWidth*innerHeight))/devicePixelRatio)));
 for(const e of all){
    defaults[e.id]=read(e);
    let v=prefs[e.id]??defaults[e.id];
    // Migrate the former High preset but respect an explicitly customized mix.
    if(e.id==='aa'&&prefs.preset==='high'&&v==='hybrid')v='taa';
    if(e.id==='quality'&&prefs.quality===undefined)v=defaultScale;
    if(e.id==='silence')v=prefs.muted??v;
    set(e,v);
    e.oninput=()=>{
      set(e,check(e)?e.checked:e.value);
      if(e.id==='preset'&&presets[opt.preset])keys.forEach((k,i)=>set($(k),presets[opt.preset][i]));
      else if(keys.includes(e.id))set($('preset'),'custom');
      if(e.id==='quality'||e.id==='preset')resize();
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
   sync();volume();resize();post.invalidate();save()
 };
 page('video');sync();volume();resize();window.addEventListener('resize',resize)
}
