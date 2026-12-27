import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {spot} from 'terrain';

// One set of reusable hard-surface meshes and luminous insets per item type.
export function fieldKits(scene,m){
 const metal=m.steel.clone();metal.vertexColors=true;metal.color.set(0xffffff);metal.metalness=.51;
 const bright=new T.MeshBasicMaterial({vertexColors:true});
 const shade=new T.PlaneGeometry(1.44,1.44),gradient=spot();
 const black=0x1a2228,gun=0x4c5963,chrome=0xc3b7a7,brass=0xe7a039;
 const forms=new Map();
 function manufacture(type,paint,flux){
  let merged=[[],[]];
  const p=new T.Vector3(),n=new T.Vector3(),q=new T.Quaternion();
  function part(mesh,x,y,z,id,ax=0,ay=0,az=0){
    const col=id===0?flux:new T.Color(id);
    const g=merged[id===0?1:0],a=mesh.attributes;
    q.setFromEuler(new T.Euler(ax,ay,az));
    for(let j=0;j<(mesh.index?.count||a.position.count);j++){
      let i=mesh.index?mesh.index.getX(j):j;
      p.fromBufferAttribute(a.position,i).applyQuaternion(q);n.fromBufferAttribute(a.normal,i).applyQuaternion(q);
      p.x+=x;p.y+=y;p.z+=z;
      g.push(p.x,p.y,p.z,n.x,n.y,n.z,col.r,col.g,col.b,
        (Math.abs(n.x)>.65?p.z:p.x)*1.4,(Math.abs(n.y)>.65?p.z:p.y)*1.4)
    }
  }
  function slab(x,y,z,a,b,c,id,r=.009,roll=0){
    const key=[a,b,c,r].join('/');
    if(!forms.has(key))forms.set(key,r?new RoundedBoxGeometry(a,b,c,1,r):new T.BoxGeometry(a,b,c));
    part(forms.get(key),x,y,z,id,0,0,roll)
  }
  function drum(x,y,z,r,h,c,across=0,k=1){
    const key='d'+[r,h,k].join('/');
    if(!forms.has(key))forms.set(key,new T.CylinderGeometry(k*r,r,h,10));
    part(forms.get(key),x,y,z,c,across)
  }
  const kit=type==='health',shell=type==='ammo';
  slab(0,-.158,0,.69,.188,.365,black,.042);
  slab(0,-.22,0,.704,.066,.363,gun,.023);
  slab(0,-.183,0,.705,.019,.375,0,0);
  if(!shell){
    slab(0,.018,0,.62,.397,.326,gun,.048);
    slab(0,.048,0,.565,.332,.38,paint,.04);
    slab(0,.207,0,.46,.061,.302,black,.018);
    slab(0,.263,0,.277,.045,.079,chrome,.011);
    slab(0,.272,0,.19,.04,.084,black);
  }else{
    slab(0,.011,0,.664,.342,.038,gun);
    for(let i=-2;i<=2;i++)for(let side of [-1,1]){
      const x=i*.119,z=side*.088;
      drum(x,.028,z,.055,.242,0xa7311a);
      drum(x,.186,z,.059,.083,brass);
      drum(x,.234,z,.063,.016,chrome);
      drum(x,.244,z,.031,.007,gun);
      drum(x,.084,z,.057,.038,0);
      drum(x,.133,z,.058,.024,black)
    }
  }
  for(let s of [-1,1]){
    if(!shell){
      slab(.13*s,.229,0,.044,.11,.07,black);
      drum(.321*s,.018,0,.071,.319,kit?0xb92c14:0x297ab1);
      drum(.321*s,.016,0,.074,.168,0);
      for(let j of [-1,1]){
        drum(.321*s,.02+j*.155,0,.082,.082,black);
        drum(.321*s,.02+j*.201,0,.067,.021,chrome)
      }
      slab(0,.045,.188*s,.338,.31,.025,black,.011);
      if(kit){
        slab(0,.044,.205*s,.241,.079,.015,0,0);
        slab(0,.044,.205*s,.079,.241,.016,0,0)
      }else{
        for(let j of [-1,1]){
          slab(.094*j,.075,.205*s,.029,.136,.018,0,0);
          slab(.047*j,-.032,.205*s,.028,.133,.018,0,0,-.89*j);
          slab(.049*j,.145,.205*s,.118,.025,.018,0,0);
          slab(.027*j,.043,.205*s,.057,.088,.019,0,0)
        }
      }
    }else{
      slab(0,-.031,.159*s,.66,.122,.044,paint,.017);
      slab(0,-.033,.184*s,.48,.084,.012,black,0);
      for(let j=-3;j<=3;j++)slab(j*.058,-.033,.193*s,.031,.058,.016,0,0,-.36)
    }
    for(let j of [-1,1]){
      slab(.286*j,-.134,.164*s,.086,.174,.074,gun);
      drum(.286*j,-.104,.202*s,.024,.017,chrome,Math.PI/2);
      if(!shell){
        slab(.213*j,.053,.186*s,.054,.332,.043,gun);
        slab(.213*j,.122,.215*s,.064,.056,.03,chrome);
        for(let k=0;k<3;k++)slab(.213*j,-.055+.03*k,.211*s,.037,.012,.011,0,0)
      }
    }
  }
  const model=new T.Group();
  merged.forEach((array,i)=>{
    const g=new T.BufferGeometry(),data=new T.InterleavedBuffer(new Float32Array(array),11);
    for(const [name,size,offset] of [['position',3,0],['normal',3,3],['color',3,6],['uv',2,9]])
      g.setAttribute(name,new T.InterleavedBufferAttribute(data,size,offset));
    const part=new T.Mesh(g,i?bright:metal);part.receiveShadow=!i;model.add(part)
  });
  const pool=new T.Mesh(shade,new T.MeshBasicMaterial({map:gradient,color:flux.clone().multiplyScalar(.18),depthWrite:false,transparent:true,blending:T.AdditiveBlending}));
  pool.rotation.x=-Math.PI/2;pool.position.y=-.345;model.add(pool);
  return model
 }
 const stock={health:manufacture('health',0xb01b10,new T.Color(5.5,.058,.017)),
  shield:manufacture('shield',0x1c6cac,new T.Color(.03,2.58,6)),
  ammo:manufacture('ammo',0xc38625,new T.Color(5,1.91,.04))};
 forms.clear();
 return function supply(type,p){
   const g=stock[type].clone();g.position.copy(p);scene.add(g);return g
 }
}
