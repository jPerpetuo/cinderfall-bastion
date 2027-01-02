// What the builders of the closed rooms left behind: pillars, plinths and ledges along the walls, blind arches,
// barred windows, paving with joints one can see, and a ceiling that is held up by something. Every wall of a
// drawn room is built here. Nothing stands out further than a pillar does, so a wall still feels like a wall.
import * as T from 'three';
import {relics,slabs,worn,faceted,coats,COAT} from 'coats';
const {PI,min,max,abs,sin,cos,hypot,round,floor,ceil}=Math,V=T.Vector3;

// ---- Shapes ---------------------------------------------------------------------------------------------
// A shape is as wide as one metre and looks along +z, out of the wall. Flat faces, each with its own corners.
function solidOf(faces){
 const p=[],n=[],uv=[],idx=[],a=new V(),b=new V(),c=new V();
 for(const f of faces){
   const at=p.length/3;a.set(...f[0]);b.set(...f[1]).sub(a);c.set(...f[2]).sub(a);b.cross(c).normalize();
   for(const q of f){p.push(...q);n.push(b.x,b.y,b.z);uv.push(q[0]+q[2],q[1])}
   for(let i=1;i<f.length-1;i++)idx.push(at,at+i,at+i+1)
 }
 const g=new T.BufferGeometry();for(const [name,list,size] of [['position',p,3],['normal',n,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(list,size));g.setIndex(idx);return g
}
// A profile of points (out, up), pulled along the wall. It runs from the foot of the wall round to its top.
const pulled=(line,w=1)=>{const f=[],x=w/2;for(let i=1;i<line.length;i++){const [o,v]=line[i-1],[p,q]=line[i];f.push([[-x,v,o],[x,v,o],[x,q,p],[-x,q,p]])}
 const cap=T.ShapeUtils.triangulateShape(line.map(([o,v])=>new T.Vector2(o,v)),[]);for(const t of cap){const c=t.map(i=>line[i]),turn=(c[1][0]-c[0][0])*(c[2][1]-c[0][1])-(c[1][1]-c[0][1])*(c[2][0]-c[0][0])>0?c:[...c].reverse();f.push([...turn].reverse().map(([o,v])=>[x,v,o]),turn.map(([o,v])=>[-x,v,o]))}
 return solidOf(f)};
// The same standing up: points (along, out), one metre high.
const standing=line=>{const f=[];for(let i=1;i<line.length;i++){const [u,o]=line[i-1],[p,q]=line[i];f.push([[u,0,o],[p,0,q],[p,1,q],[u,1,o]])}return solidOf(f)};
const block=(f,x,y,z,w,h,d)=>{const X=[x-w/2,x+w/2],Y=[y-h/2,y+h/2],Z=[z-d/2,z+d/2];f.push([[X[0],Y[0],Z[1]],[X[1],Y[0],Z[1]],[X[1],Y[1],Z[1]],[X[0],Y[1],Z[1]]],[[X[1],Y[0],Z[1]],[X[1],Y[0],Z[0]],[X[1],Y[1],Z[0]],[X[1],Y[1],Z[1]]],[[X[0],Y[0],Z[0]],[X[0],Y[0],Z[1]],[X[0],Y[1],Z[1]],[X[0],Y[1],Z[0]]],[[X[0],Y[1],Z[1]],[X[1],Y[1],Z[1]],[X[1],Y[1],Z[0]],[X[0],Y[1],Z[0]]],[[X[0],Y[0],Z[0]],[X[1],Y[0],Z[0]],[X[1],Y[0],Z[1]],[X[0],Y[0],Z[1]]])};
// A bar with a round section between two points, for grilles and radiators.
const bar=(f,a,b,r,n=7)=>{const d=new V(...b).sub(new V(...a)),l=d.length();d.normalize();const u=(abs(d.y)<.9?new V(0,1,0):new V(1,0,0)).cross(d).normalize(),w=d.clone().cross(u),at=(i,e)=>{const t=i/n*2*PI,p=new V(...(e?b:a)).addScaledVector(u,cos(t)*r).addScaledVector(w,sin(t)*r);return [p.x,p.y,p.z]};if(l>0)for(let i=0;i<n;i++)f.push([at(i,0),at(i+1,0),at(i+1,1),at(i,1)])};
const ARCH=1.5;
export function forms(dice){
 const out={...relics(dice),...slabs(dice)};
 out.plinth=pulled([[0,0],[.21,0],[.21,.25],[.19,.28],[.12,.35],[0,.37]]);
 out.ledge=pulled([[0,-.13],[.05,-.11],[.07,-.05],[.13,-.02],[.13,.05],[.02,.10],[0,.10]]);
 out.crown=pulled([[0,-.52],[.05,-.52],[.07,-.44],[.10,-.41],[.10,-.33],[.20,-.22],[.22,-.15],[.29,-.12],[.29,0]]);
 out.cap=pulled([[0,0],[.08,0],[.095,.02],[.095,.055],[.07,.075],[0,.08]]);
 // Pillars: two steps with broken edges, a flat one for plastered rooms, and a head that spreads under the ceiling.
 out.pillar=standing([[-.45,0],[-.45,.09],[-.41,.13],[-.33,.13],[-.33,.23],[-.27,.29],[.27,.29],[.33,.23],[.33,.13],[.41,.13],[.45,.09],[.45,0]]);
 out.strip=standing([[-.30,0],[-.30,.09],[-.26,.13],[-.10,.13],[-.08,.10],[.08,.10],[.10,.13],[.26,.13],[.30,.09],[.30,0]]);
 out.head=pulled([[0,-.95],[.29,-.95],[.31,-.90],[.31,-.74],[.52,-.34],[.52,0]],.92);
 // Trapezoid sheet, four waves to a piece of 1.2 m and one metre high.
 {const l=[],n=4,w=1/n;for(let i=0;i<n;i++){const x=-.5+i*w;l.push([x,0],[x+w*.30,0],[x+w*.42,.055],[x+w*.84,.055],[x+w*.96,0])}l.push([.5,0]);out.wave=standing(l)}
 // The arch: a half circle cut out of a block, its front, its inner side, and the ring of stones round it.
 {const f=[],g=[],n=22,a=ARCH,top=a+.36,d=.24,at=(i,r=a)=>{const t=PI*i/n;return [-cos(t)*r,sin(t)*r]};
  for(let i=0;i<n;i++){const [x,y]=at(i),[p,q]=at(i+1);f.push([[x,y,d],[p,q,d],[p,top,d],[x,top,d]]);f.push([[x,y,0],[p,q,0],[p,q,d],[x,y,d]])}
  const m=17;for(let i=0;i<m;i++){const t=PI*(i+.06)/m,s=PI*(i+.94)/m,r=a-.02,R=a+(i===(m-1)/2?.44:.30),e=d+(i===(m-1)/2?.09:.045),P=(t,r,z)=>[-cos(t)*r,sin(t)*r,z];g.push([P(t,r,e),P(s,r,e),P(s,R,e),P(t,R,e)],[P(t,r,0),P(s,r,0),P(s,r,e),P(t,r,e)],[P(t,R,e),P(s,R,e),P(s,R,d-.02),P(t,R,d-.02)],[P(t,R,d-.02),P(t,r,d-.02),P(t,r,e),P(t,R,e)],[P(s,r,d-.02),P(s,R,d-.02),P(s,R,e),P(s,r,e)])}
  out.arch=solidOf(f);out.stones=solidOf(g)}
 // A window of 1.5 by 1.7 m, its middle in the middle: the frame of stone, and the grille over it.
 {const f=[],w=.75,h=.85;for(const s of [-1,1])block(f,s*(w+.10),0,.06,.20,2*h,.15);block(f,0,h+.14,.08,2*w+.56,.28,.19);block(f,0,-h-.09,.13,2*w+.56,.18,.30);out.window=solidOf(f);
  const g=[];for(let i=0;i<7;i++){const x=-w+.1+i*(2*w-.2)/6;bar(g,[x,-h,.10],[x,h,.10],.016)}for(const y of [-.5,0,.5])block(g,0,y,.10,2*w,.05,.018);out.grille=solidOf(g)}
 // Slats in a frame: what the yard has on every wall.
 {const f=[],w=1.5,h=1.1;for(const s of [-1,1]){block(f,s*(w/2-.05),0,.06,.10,h,.12);block(f,0,s*(h/2-.05),.06,w-.2,.10,.12)}for(let i=0;i<8;i++){const y=-h/2+.16+i*(h-.32)/7,x=w/2-.1;f.push([[-x,y-.05,.095],[x,y-.05,.095],[x,y+.045,.025],[-x,y+.045,.025]],[[-x,y-.065,.08],[x,y-.065,.08],[x,y-.05,.095],[-x,y-.05,.095]])}for(const s of [-1,1])for(const t of [-1,1])block(f,s*(w/2-.05),t*(h/2-.05),.125,.045,.045,.02);out.louvre=solidOf(f)}
 // A radiator of eleven ribs on two feet, with the pipe that fed it.
 {const f=[],n=11;for(let i=0;i<n;i++){const x=(i-(n-1)/2)*.092;for(const z of [.07,.15]){bar(f,[x,.15,z],[x,.72,z],.026,8)}block(f,x,.73,.11,.062,.055,.15);block(f,x,.14,.11,.062,.055,.15);block(f,x,.43,.11,.03,.5,.06)}for(const y of [.17,.70])bar(f,[-n*.046,y,.11],[n*.046,y,.11],.024,8);for(const s of [-1,1])block(f,s*.42,.06,.11,.05,.12,.13);bar(f,[n*.046,.17,.11],[n*.046+.13,.17,.11],.016);bar(f,[n*.046+.13,0,.11],[n*.046+.13,.19,.11],.016);out.radiator=solidOf(f)}
 // One length of a roof truss, 1.4 m: two chords of angle iron, the web between them, and the plates that join it.
 {const f=[],l=1.4,h=.72;for(const s of [-1,1]){block(f,0,s*h/2,s*0,l,.045,.17);block(f,0,s*(h/2-.05),0,l,.085,.022)}const web=(a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],q=hypot(dx,dy),u=[-dy/q*.026,dx/q*.026];for(const z of [.028,-.028])for(const s of [1,-1]){const e=[[a[0]-u[0],a[1]-u[1],z],[b[0]-u[0],b[1]-u[1],z],[b[0]+u[0],b[1]+u[1],z],[a[0]+u[0],a[1]+u[1],z]];f.push(s>0?e:e.reverse())}};
  web([-l/2,-h/2+.03],[0,h/2-.03]);web([0,h/2-.03],[l/2,-h/2+.03]);web([0,-h/2+.03],[0,h/2-.03]);block(f,0,h/2-.09,0,.26,.16,.03);block(f,l/2,-h/2+.09,0,.13,.16,.03);block(f,-l/2,-h/2+.09,0,.13,.16,.03);out.truss=solidOf(f)}
 // The long profiles again, in lengths of one metre with their edges knocked off. Three of each.
 const P={plinth:[[0,0],[.21,0],[.21,.25],[.19,.28],[.12,.35],[0,.37]],ledge:[[0,-.13],[.05,-.11],[.07,-.05],[.13,-.02],[.13,.05],[.02,.10],[0,.10]],crown:[[0,-.52],[.05,-.52],[.07,-.44],[.10,-.41],[.10,-.33],[.20,-.22],[.22,-.15],[.29,-.12],[.29,0]]};
 for(let i=0;i<3;i++){
   for(const [id,l] of Object.entries(P))out[id+i]=faceted(worn(l.map(([o,v])=>[v,o]),false,dice,i*13+id.length));
   out['pillar'+i]=faceted(worn([[-.45,0],[-.45,.09],[-.41,.13],[-.33,.13],[-.33,.23],[-.27,.29],[.27,.29],[.33,.23],[.33,.13],[.41,.13],[.45,.09],[.45,0]],true,dice,i*17+3,1.25));
   out['strip'+i]=faceted(worn([[-.30,0],[-.30,.09],[-.26,.13],[-.10,.13],[-.08,.10],[.08,.10],[.10,.13],[.26,.13],[.30,.09],[.30,0]],true,dice,i*19+5,.7))
 }
 return out
}

// ---- How each trade was built -----------------------------------------------------------------------------
const BUILT={
 store:{post:'pillar',stone:'pier',every:4.6,roof:'joists',pave:[2.5,2.5,.05],bays:['window','bare','louvre','bare'],foot:'pier'},
 quarters:{post:'strip',every:4.1,roof:'tiles',pave:[1.35,1.35,.03],bays:['window','bare','window','bare'],foot:'trim',dado:true},
 hall:{post:'steel',every:4.3,roof:'truss',pave:[1.5,3,.10],bays:['louvre','bare','bare','louvre'],foot:'dark',plates:true},
 nest:{post:'pillar',stone:'pier',every:4.6,roof:'joists',pave:[2.5,2.5,.05],bays:['bare'],foot:'pier'},
 cistern:{post:'none',every:4.6,roof:'vault',pave:[1.6,1.6,.02],bays:['arch'],foot:'pier'},
 mess:{post:'strip',every:4.1,roof:'tiles',pave:[1.35,1.35,.05],bays:['window','bare','louvre','bare'],foot:'trim',dado:true}
};

export function builder(kit){
 const {plan,R,swing,field,walls,box,add,lay,geo,mark,MARK,beam,strips,base}=kit;
 const pick=a=>a[R()*a.length|0],photo=id=>!/^(dark|black|steel|trim|rust|iron|paint|silk|egg)(@|$)/.test(id);
 const form=(name,id,x,y,z,ry,w=1,h=1,d=1,{rx=0,rz=0,k=1,g=0}={})=>add('form',name+'@'+id,lay(x,y,z,rx,ry,rz,w,h,d),photo(id)?[k,base(),g]:[k,k,k]);
 const coat=coats({...kit,form});
 // The masonry of a stretch of wall, and the coat in front of it.
 const clad=(s,r,id,a,b,v0,v1,k,o={})=>{const [step,mat,shade]=coat.back(id),{grow=[0,0],whole=false,...q}=o;s.on(mat,(a-grow[0]+b+grow[1])/2,(v0+v1)/2,b-a+grow[0]+grow[1],v1-v0,.6,-.3-step,{k:k*shade});coat.cover(s,r,id,a,b,whole?v0:max(0,v0),whole?v1:min(r.head,v1),{k,...q})};

 // ---- Walls ---------------------------------------------------------------------------------------------
 // Stone comes in lengths of a metre with its edges knocked off, steel in one piece.
 const length=(put,name,id,a,b,v,q={})=>{if(!photo(id)){put(name,id,(a+b)/2,v,b-a,1,1,0,q);return}const n=max(1,round((b-a)/1.1)),l=(b-a)/n;for(let i=0;i<n;i++)put(name+(R()*3|0),id,a+(i+.5)*l,v,l,1,1,0,{...q,k:(q.k??1)*(.9+.2*R())})};
 const upright=(put,name,id,u,v,h,q={})=>{const n=max(1,round(h/1.15)),l=h/n;for(let i=0;i<n;i++){const turn=R()<.5;put(name+(R()*3|0),id,u,v+(i+(turn?1:0))*l,1,l,1,0,{...q,rz:turn?PI:0})}};
 function raise(r,o){
   const b=BUILT[r.theme],faces=[],high=o.high||o.low,{low,split}=o,stone=b.stone||high,H=r.head;
   walls(r,s=>{
     faces.push(s);s.posts=[];
     const put=(name,id,u,v,w=1,h=1,d=1,out=0,q)=>{const [x,z]=s.at(u,out);form(name,id,x,r.y+v,z,s.yaw,w,h,d,q)};
     for(const [a0,b0,ka,kb] of s.runs){
       const grow=k=>k===1?.3:k?-.02:0,a=a0-grow(ka),e=b0+grow(kb),c=(a+e)/2,w=e-a,k0=.9+.1*R();
       const more={grow:[grow(ka),grow(kb)],more:swing(.04)};
       if(low===high)clad(s,r,low,a0,b0,-.2,H,k0,more);
       else{clad(s,r,low,a0,b0,-.2,split,k0+.03,more);clad(s,r,high,a0,b0,split,H,k0-.03,more)}
       // What runs along the foot, the middle and the top stops at a doorway and turns with a corner.
       const from=(wide,k,u,q)=>k===0?u+q*.35:k===1?u:u-q*wide,run=(name,id,v,wide,q)=>{const p=from(wide,ka,a0,1),t=from(wide,kb,b0,-1);if(t-p>.12)length(put,name,id,p,t,v,q)};
       run('plinth',b.foot,0,.20,{k:b.foot==='pier'?.62:.8});
       if(r.theme!=='hall')run('crown',stone,H,.27,{k:.72});else run('ledge','dark',H-.3,.12);
       if(b.dado)run('cap',pick(['trim','trim','dark']),split,.09,{k:.8});else if(b.post!=='none')run('ledge',b.post==='steel'?'dark':stone,split,.12,{k:.7});
       if(H>8.6&&b.post!=='steel')run('ledge',stone,split+(H-split)*.52,.12,{k:.66});
       // Pillars, and what fills the bays between them.
       const A=ka===0?a0+.84:a0,E=kb===0?b0-.84:b0,span=E-A,n=max(1,round(span/b.every)),list=[];for(let j=0;j<=n;j++)list.push(A+span*j/n);s.posts.push(list);
       const wide=span>2.2;
       if(wide)list.forEach((u,j)=>{
         if(j===0&&ka||j===n&&kb)return;const k=.74+.3*R();
         if(b.post==='pillar'){upright(put,'pillar',stone,u,0,H-.9,{k});put('head',stone,u,H,1,1,1,0,{k:k*.9});s.on(stone,u,.3,1.02,.6,.36,.18,{k:k*.72});s.on('dark',u,1.5,.70,.10,.05,.31,{k:.6})}
         else if(b.post==='strip'){upright(put,'strip',high,u,split,H-split-.5,{k:k*1.1});if(COAT[low]?.tile){s.on('glaze',u,split/2,.64,split,.15,.068,{k:k*.62});coat.cover(s,r,low,u-.318,u+.318,0,split,{k,off:.15,more:-.05})}else s.on(low,u,split/2,.64,split,.15,.075,{k})}
         else if(b.post==='steel'){for(const q of [.05,.27])s.on('dark',u,H/2,.34,H,.045,q,{k});s.on('dark',u,H/2,.05,H,.24,.16,{k});s.on('steel',u,.06,.60,.12,.40,.2,{k:.8});for(let v=.9;v<H-.5;v+=2.1){s.on('rust',u,v,.42,.30,.03,.30,{k:.6});for(const q of [-.14,.14])for(const t of [-.08,.08])s.on('trim',u+q,v+t,.045,.045,.03,.32,{k:.5})}}
       });
       if(!wide)continue;
       const style=b.bays,shift=R()*style.length|0;
       for(let j=1;j<=n;j++){
         const u=(list[j-1]+list[j])/2,g=list[j]-list[j-1],id=style[(j+shift)%style.length],free=g-(b.post==='pillar'?.95:b.post==='none'?0:.66);if(g<2)continue;
         if(b.dado&&!COAT[low]){s.on(low,u,(split+.3)/2,free,split-.3,.05,.025,{k:k0+.05})}
         if(b.plates){
           // Plates with a broken edge below, trapezoid sheet above, lapped where two lengths meet.
           const m=max(1,round(free/1.25)),q=free/m;for(let i=0;i<m;i++){const p=u-free/2+(i+.5)*q,lost=R()<.07;if(!lost)s.on(low,p,(split+.32)/2,q-.035,split-.40,.055,.03,{k:k0*(.8+.35*R()),rz:0});for(const v of [.55,split-.25])for(const t of [-1,1])if(!lost)s.on('trim',p+t*(q/2-.12),v,.05,.05,.025,.065,{k:.55})}
           let v=split+.12;while(v<H-.5){const h=min(2.6,H-.42-v);if(h<.3)break;const m=max(1,round(free/1.2));for(let i=0;i<m;i++)if(R()>.04)put('wave',high==='plate'||high==='flake'?'sheet':high,u-free/2+(i+.5)*free/m,v,free/m+.01,h+.06,1,.005,{k:k0*(.82+.3*R())});v+=h;s.on('dark',u,v,free,.07,.10,.05,{k:.6})}
         }
         if(id==='arch'){
           // Blind arches between square pillars. Above them one more storey of brick where the room is tall.
           const a=ARCH,d=.24,f=min(1.15,(g-.5)/(2*a)),half=a*f,spring=max(.9,min(3.1,H-half-1.25)),top=spring+(a+.36)*f,side=(g-2*half)/2,kk=k0*(.9+.15*R());
           for(const t of [-1,1]){s.on(low,u+t*(half+side/2),top/2,side+.02,top,d,d/2,{k:kk});s.on('pier',u+t*(half+side/2+.0),spring-.10,side+.10,.20,d+.12,d/2+.02,{k:.66});s.on('pier',u+t*(half+side/2),.24,side+.08,.48,d+.10,d/2+.02,{k:.56})}
           put('arch',low,u,spring,f,f,1,0,{k:kk});put('stones',pick(['vault','vault','brick']),u,spring,f,f,1,0,{k:kk*1.06});
           if(H-top>.5){s.on(low,u,(top+H)/2,g+.02,H-top,d-.05,(d-.05)/2,{k:kk*.9});s.on('pier',u,top+.02,g+.02,.16,d+.10,d/2+.02,{k:.66})}
           if(H-top>3.4)opening(s,put,u,top+(H-top)*.52,pick(['brick','shutter']),.19,1)
         }else if(id==='window'&&H-split>2.5&&g>2.9)opening(s,put,u,min(H-1.75,split+(r.theme==='store'?2.1:1.35)),pick(b.dado?['brick','shutter','shutter']:['ruin','brick','shutter']),0,b.dado?.92:1.1);
         else if(id==='louvre'&&g>2.6&&H-split>2.4){const v=min(H-1.5,split+(b.plates?2.3:1.5));put('louvre',pick(['plate','flake','rust']),u,v,1.05,1.05,1,b.plates?.06:0,{k:.8+.2*R()});s.on('black',u,v,1.4,1,.02,b.plates?.075:.015)}
       }
     }
     // Openings. Steel portals, darker than the wall, so the way out reads from across the room.
     for(const {d,a,b:z} of s.cuts){
       const t=(d.tops?d.tops[d.a===r.k?0:1]:d.top)-r.y,sill=(d.a===r.k?d.la:d.lb)-r.y+(!d.tops&&d.ramp&&d.a===r.k?d.lb-d.la:0),c=(a+z)/2,w=z-a;
       clad(s,r,high,a,z,t,H,.95);if(H-t>.9)length(put,r.theme==='hall'?'ledge':'crown',r.theme==='hall'?'dark':stone,a,z,H,{k:.72});
       if(sill>.3&&!d.tops)s.on(low,c,(sill-.34)/2,w+.1,sill-.06,.12,-.55,{k:.7});
       for(const [u,m] of [[a,-1],[z,1]]){
         s.on('dark',u+m*.17,t/2+sill/2,.34,t-sill,.42,.12);s.on('rust',u+m*.05,t/2+sill/2,.08,t-sill,.5,.12,{k:.7});s.on('steel',u+m*.30,t/2+sill/2,.07,t-sill,.30,.22,{k:.7});
         s.on('dark',u+m*.19,sill+.16,.50,.32,.56,.14,{k:.8});for(let v=sill+.6;v<t-.2;v+=.74){s.on('trim',u+m*.17,v,.10,.10,.05,.345,{k:.5});s.on('steel',u+m*.17,v+.37,.30,.06,.05,.335,{k:.5})}
       }
       s.on('dark',c,t+.2,w+.68,.42,.46,.12);s.on('rust',c,t+.02,w+.1,.07,.54,.12,{k:.7});s.on('steel',c,t+.52,w*.7,.16,.3,.1,{k:.6});for(let i=0;i<5;i++)s.on('steel',c+(i-2)*w*.2,t+.2,.10,.36,.05,.37,{k:.55})
     }
   });
   strips(r,faces);faces.now=faces;return faces
 }
 function opening(s,put,u,v,fill,out,size){
   const k=.7+.3*R();s.on(fill,u,v,1.5*size,1.7*size,.05,out+.012,{k:fill==='shutter'?.9:.62});put('window','pier',u,v,size,size,1,out,{k});
   if(R()<.7)put('grille','rust',u,v,size,size,1,out,{k:.8});else for(let i=0;i<3;i++)s.on('dark',u+swing(.05),v-.55*size+i*.55*size,1.72*size,.17,.035,out+.16+.01*i,{k:.8});
   const [x,z]=s.at(u,out+.01);mark(MARK.grime,x,plan.rooms.get(kit.own()).y+v-1.65*size,z,s.yaw,1.6,1.5,0,.9)
 }

 // ---- Floors ----------------------------------------------------------------------------------------------
 // Slabs laid one by one: none quite level, none quite the same, here and there one gone and a grate in its place.
 function pave(r,id,x0,x1,z0,z1,y,covered=()=>false,more=-.02){
   const [w,l,lost]=BUILT[r.theme].pave,turn=(x1-x0)<(z1-z0)&&w!==l,sx=turn?l:w,sz=turn?w:l,nx=max(1,round((x1-x0)/sx)),nz=max(1,round((z1-z0)/sz)),dx=(x1-x0)/nx,dz=(z1-z0)/nz,steel=r.theme==='hall';
   box('slab',(x0+x1)/2,y-.26,(z0+z1)/2,x1-x0+2*more,.4,z1-z0+2*more,{k:.32});
   for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
     const x=x0+(i+.5)*dx,z=z0+(j+.5)*dz;if(covered(x,z,dx/2,dz/2))continue;
     const t=field.fbm(x*.16+3,1,z*.16+r.k),gone=R()<lost*(t>.52?2:.4),k=.80+.30*R()+.3*(t-.5);
     if(gone&&steel){box('gridiron',x,y-.03,z,dx-.05,.05,dz-.05,{k});continue}
     if(gone){for(let q=0;q<4;q++)box(id,x+(q%2-.5)*dx*.52+swing(.04),y-.045-.012*R(),z+((q>>1)-.5)*dz*.52+swing(.04),dx*.44*(.8+.2*R()),.04,dz*.44*(.8+.2*R()),{ry:swing(.10),rx:swing(.02),rz:swing(.02),k:k*.8});continue}
     const f=steel?.0012:.0022,a=swing(f),b=swing(f),Y=y-.05-.007*R()-(abs(a)*dz+abs(b)*dx)/2;if(steel){box(id,x,Y,z,dx-.016,.1,dz-.016,{rx:a,rz:b,k});continue}
     // Most are only chipped. Where the floor is worn out, many have cracked or lost a corner.
     const n=R(),bad=.10+.9*max(0,t-.44)*2.6,turned=R()*4|0,odd=turned&1;form('slab'+(n<bad*.55?3+(R()*2|0):n<bad*.9?2:R()*2|0),id,x,Y,z,turned*PI/2,(odd?dz:dx)-.012,.1,(odd?dx:dz)-.012,{rx:odd?0:a,rz:odd?0:b,k})
   }
 }
 function ground(r,o){
   const inside=(x,z,a,b)=>[[-1,-1],[1,-1],[1,1],[-1,1]].every(([p,q])=>{const l=r.level(x+p*a*.9,z+q*b*.9);return l>90||l>r.y+.12&&!r.ramps.some(t=>x>t.x0-a&&x<t.x1+a&&z>t.z0-b&&z<t.z1+b)});
   pave(r,o.ground||'slab',r.x-r.hx,r.x+r.hx,r.z-r.hz,r.z+r.hz,r.y,inside,.3)
 }

 // ---- Ceilings ----------------------------------------------------------------------------------------------
 function roof(r,o,things){
   const b=BUILT[r.theme],top=r.y+r.head,long=r.hx>=r.hz,len=long?r.hx:r.hz,span=long?r.hz:r.hx,X=(u,v)=>long?r.x+u:r.x+v,Z=(u,v)=>long?r.z+v:r.z+u,at=(id,u,v,y,w,h,d,q)=>box(id,X(u,v),y,Z(u,v),long?w:d,h,long?d:w,q),stuck=(u,v)=>r.level(X(u,v),Z(u,v))>90;
   box(o.top||'slab',r.x,top+.2,r.z,2*r.hx+.6,.4,2*r.hz+.6,{k:.55});
   if(b.roof==='joists'){
     // Ribs of concrete from girder to girder, steel girders under them.
     const n=max(2,round(len/2.9)),g=2*len/n;for(let i=0;i<n;i++)beam(X((i-(n-1)/2)*g,0),top-.36-.30,Z((i-(n-1)/2)*g,0),2*span,long,r.theme==='nest'?'rust':'dark',1.1,.8);
     const m=round(2*span/1.3);for(let j=0;j<m;j++)at('pier',0,(j-(m-1)/2)*2*span/m,top-.19,2*len,.38,.24,{k:.6+.2*R()})
   }else if(b.roof==='truss'){
     const n=max(2,round(len/2.7)),g=2*len/n,m=round(2*span/1.4);for(let i=0;i<n;i++)for(let j=0;j<m;j++){const u=(i-(n-1)/2)*g,v=(j-(m-1)/2)*2*span/m;if(!stuck(u,v))form('truss','dark',X(u,v),top-.62,Z(u,v),long?PI/2:0,2*span/m/1.4,1,1,{k:.9})}
     const p=round(2*span/2.8);for(let j=0;j<=p;j++)at('rust',0,-span+.1+j*(2*span-.2)/p,top-.2,2*len,.14,.09,{k:.6});
     const q=round(2*len/1.2);for(let i=0;i<q;i++)form('wave','sheet',X((i+.5-q/2)*2*len/q,0),top-.02,Z((i+.5-q/2)*2*len/q,0),long?0:PI/2,2*len/q,2*span,1,{rx:PI/2,k:.55+.15*R()})
   }else if(b.roof==='tiles'){
     // A hung ceiling. Much of it has come down, in patches, and what was above it shows.
     const y=top-.66,s=1.2,nx=round(2*r.hx/s),nz=round(2*r.hz/s),dx=2*r.hx/nx,dz=2*r.hz/nz,salt=R()*50,low=r.head<5.3;
     const n=max(2,round(len/2.9));for(let i=0;i<n;i++)beam(X((i-(n-1)/2)*2*len/n,0),top-.2,Z((i-(n-1)/2)*2*len/n,0),2*span,long,'dark',.7,.7);
     const there=(i,j)=>{const x=r.x-r.hx+(i+.5)*dx,z=r.z-r.hz+(j+.5)*dz;return field.fbm(x*.17+salt,2,z*.17)+.10*(field(x*1.3,salt,z*1.3)-.5)<.53&&r.level(x,z)<90};
     for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
       const x=r.x-r.hx+(i+.5)*dx,z=r.z-r.hz+(j+.5)*dz;if(r.level(x,z)>90)continue;const q=there(i,j),edge=q&&!(there(i-1,j)&&there(i+1,j)&&there(i,j-1)&&there(i,j+1)),t=R();
       if(q&&!(edge&&t<.32))box('ceil',x,y+.012,z,dx-.035,.022,dz-.035,{k:.62+.34*R()});
       else if(edge&&t<.16){const a=(R()<.5?1:-1)*(.35+.6*R());box('ceil',x+swing(.05),y-.55*dz*abs(sin(a)),z,dx-.05,.022,dz-.05,{rx:a,ry:swing(.05),k:.7})}
       if((q||there(i-1,j))&&i)box('trim',x-dx/2,y,z,.032,.03,dz,{k:.75});if((q||there(i,j-1))&&j)box('trim',x,y,z-dz/2,dx,.03,.032,{k:.75});
       if(q&&(i+j)%4===0)box('black',x-dx/2,(y+top)/2,z-dz/2,.012,top-y,.012)
     }
   }else if(b.roof==='vault'){
     // Brick vaults from wall to wall, resting on the girders that the pillars carry.
     const q=things.filter(s=>s.type==='pier').map(s=>long?s.x-r.x:s.z-r.z).sort((a,b)=>a-b).filter((u,i,l)=>!i||u-l[i-1]>1.5),cuts=q.length>1?q:Array.from({length:max(1,round(2*len/4.8)-1)},(_,i,n=max(2,round(2*len/4.8)))=>-len+2*len*(i+1)/n),deep=.95;
     for(const u of cuts){at('vault',u,0,top-deep/2,1.1,deep,2*span,{k:.8});at('pier',u,0,top-deep-.02,1.24,.16,2*span,{k:.6})}
     // Between the girders: small vaults side by side, each from one iron beam to the next.
     const m=max(2,round(2*span/2.4)),w=2*span/m,h=w/2-.07,rise=.40,rad=(h*h+rise*rise)/(2*rise),half=Math.asin(h/rad),mid=top-.04-rad,n=10,l=max(2,round(len/2.5));
     for(let i=0;i<=m;i++)if(i&&i<m)beam(X(0,-span+i*w),top-.44,Z(0,-span+i*w),2*len,!long,'rust',.55,.7);
     for(let i=0;i<m;i++){
       const c=-span+(i+.5)*w,p=[],nn=[],uv=[],idx=[];
       for(let j=0;j<=l;j++)for(let t=0;t<=n;t++){const f=-half+2*half*t/n,v=c+sin(f)*rad,y=mid+cos(f)*rad,u=-len+2*len*j/l;p.push(X(u,v),y,Z(u,v));nn.push(long?0:-sin(f),-cos(f),long?-sin(f):0);uv.push(u/1.68,f*rad/1.68+i*.37);if(j&&t){const b=j*(n+1)+t,d=b-n-1;idx.push(...(long?[d-1,b,d,d-1,b-1,b]:[d-1,d,b,d-1,b,b-1]))}}
       const g=new T.BufferGeometry();for(const [name,list,size] of [['position',p,3],['normal',nn,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(list,size));g.setIndex(idx);geo('vaulted',g)
     }
   }
 }
 return {raise,ground,pave,roof,form,clad,coat,length,BUILT}
}
