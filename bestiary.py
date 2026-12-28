"""Build the Cinderfall bestiary in a clean Blender process.

Coordinates in the sculpt functions are millimetres in game space, facing +Z.
Convert to Blender metres before populating the armatures and bake two lower
detail meshes per creature with Blender's topology-aware collapse modifier.
"""
import bpy, bmesh, base64, json, math, random
import numpy as np
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from math import sin, cos, pi, exp, radians
from collections import defaultdict

DIR=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.unit_settings.system='METRIC'

encode=lambda arr:base64.b64encode(arr.tobytes()).decode('ascii')

def blender(p):return (p[0]*.001,-p[2]*.001,p[1]*.001)
def soft(t):
    t=min(1,max(0,t))
    return t*t*(3-2*t)
def swatch(name,hot):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    nt=m.node_tree
    v=nt.nodes.new('ShaderNodeVertexColor')
    v.layer_name='Pigment'
    bs=nt.nodes.get('Principled BSDF')
    nt.links.new(v.outputs[0],bs.inputs['Base Color'])
    if hot:
        nt.links.new(v.outputs[0],bs.inputs['Emission Color'])
        bs.inputs['Emission Strength'].default_value=3
    else:
        bs.inputs['Roughness'].default_value=.31
        bs.inputs['Subsurface Weight'].default_value=.09
        bs.inputs['Subsurface Scale'].default_value=.003
        tex=nt.nodes.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value=178
        tex.inputs['Detail'].default_value=5
        bump=nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.4
        bump.inputs['Distance'].default_value=.003
        nt.links.new(tex.outputs['Fac'],bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    return m
wet=swatch('Viscera and weathered keratin',False)
bright=swatch('Hot blood and retina',True)
# Pigments share the runtime material's four quadrants. The fourth component
# is the atlas slot. Slot 4 is exported separately as an emissive skin.
def rgb(c,m=0):
    return ((c>>16)&255,(c>>8)&255,c&255,m)
clot=rgb(0x520d19); maw=rgb(0x200914); fascia=rgb(0xb45b4d); fat=rgb(0xd6a57d)
pale=rgb(0xc6ae8e,1); old=rgb(0x896654,1); black=rgb(0x20151b,3)
steel=rgb(0x675956,2); rim=rgb(0x9a7f63,2)
fire=rgb(0xf9460a,4); lava=rgb(0xe02f0b,4); gold=rgb(0xffc562,4)
blood=rgb(0x80111f); garnet=rgb(0xa62624); cooked=rgb(0x62211b)
class Field:
    def __init__(self):
        self.vertices=[]; self.tris=[]; self.uv=[]; self.color=[];self.bones=[]
        self.bridge={};self.flex=set();self.graft=None;self.flow=[];self.wide=[];self.run=((0,1,0),0)
    def vertex(self,p,color,k,uv,bone,link=None):
        if link:self.bridge[len(self.vertices)]=link
        # A fifth pigment component marks cable that bends like tissue.
        if len(color)>4:self.flex.add(len(self.vertices))
        self.vertices.append(blender(p));self.flow.append(blender(self.run[0]));self.wide.append(self.run[1])
        self.color.append([min(1,c*k/255.) for c in color[:3]]+[1])
        self.uv.append(uv);self.bones.append(bone)
# Vectorised gradient noise with fixed tables, independent of each species' seed.
_perm=np.random.RandomState(77).permutation(256);_perm=np.concatenate([_perm,_perm,_perm])
_grad=np.random.RandomState(5).normal(size=(256,3));_grad/=np.linalg.norm(_grad,axis=1)[:,None]
def perlin(p,seed=0):
    p=p+np.array([seed*17.13,seed*-9.71,seed*5.37]);i=np.floor(p).astype(int);f=p-i;u=f*f*f*(f*(f*6-15)+10);i&=255;out=np.zeros(len(p))
    for a in (0,1):
        for b in (0,1):
            for c in (0,1):
                h=_perm[_perm[_perm[i[:,0]+a]+i[:,1]+b]+i[:,2]+c]
                out+=(_grad[h]*(f-[a,b,c])).sum(1)*(u[:,0] if a else 1-u[:,0])*(u[:,1] if b else 1-u[:,1])*(u[:,2] if c else 1-u[:,2])
    return out*1.7
def fbm(p,seed=0,n=3):return sum(perlin(p*2**k,seed+k)*.5**k for k in range(n))/1.5
def cells(p,seed=0):
    # Distance to the nearest scattered point and a random value for its cell.
    i=np.floor(p).astype(int);best=np.full(len(p),9.);tag=np.zeros(len(p));rs=np.random.RandomState(seed+31);jit=rs.rand(256,3);val=rs.rand(256)
    for a in (-1,0,1):
        for b in (-1,0,1):
            for c in (-1,0,1):
                q=i+[a,b,c];h=_perm[_perm[_perm[q[:,0]&255]+(q[:,1]&255)]+(q[:,2]&255)]
                d=np.linalg.norm(q+jit[h]-p,axis=1);m=d<best;best[m]=d[m];tag[m]=val[h[m]]
    return best,tag
def ramp(x,a,b):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def tint(c):return np.array([(c>>16)&255,(c>>8)&255,c&255])/255.
def edges_of(tri):
    e=np.sort(np.concatenate([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]]),axis=1);return np.unique(e[:,0].astype(np.int64)*2**32+e[:,1]).view(np.int64)
def relax(x,e,times,k=.5):
    a=(e>>32).astype(int);b=(e&(2**32-1)).astype(int);n=len(x);d=np.maximum(1,np.bincount(a,minlength=n)+np.bincount(b,minlength=n));x=x.copy();flat=x.reshape(n,-1)
    for _ in range(times):
        flat+=k*(np.stack([(np.bincount(a,flat[b,j],n)+np.bincount(b,flat[a,j],n))/d for j in range(flat.shape[1])],1)-flat)
    return flat.reshape(x.shape)
def facing(p,tri):
    n=np.cross(p[tri[:,1]]-p[tri[:,0]],p[tri[:,2]]-p[tri[:,0]]);out=np.stack([sum(np.bincount(tri[:,k],n[:,j],len(p)) for k in range(3)) for j in range(3)],1)
    return out/np.maximum(1e-12,np.linalg.norm(out,axis=1))[:,None]
def refine(tri,fields):
    # Split each triangle in four, sharing the new edge points.
    e=np.sort(np.stack([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]],1),axis=2).reshape(-1,2);key,inv=np.unique(e[:,0].astype(np.int64)*2**32+e[:,1],return_inverse=True);inv=inv.reshape(-1,3)
    a=(key>>32).astype(int);b=(key&(2**32-1)).astype(int);n=len(fields[0]);m=inv+n
    out=[np.concatenate([f,(f[a]+f[b])/2]) for f in fields]
    return np.concatenate([np.stack([tri[:,0],m[:,0],m[:,2]],1),np.stack([m[:,0],tri[:,1],m[:,1]],1),np.stack([m[:,2],m[:,1],tri[:,2]],1),m]),out,a
def beast(kind,offset):
    ghost=kind=='seer'; giant=kind=='titan'; reaper=kind=='reaper'
    label={'reaper':'Ravager','seer':'Oracle','titan':'Warden'}[kind]
    rng=random.Random(1345+offset);R=rng.random
    flesh=rgb(0x8d3431 if not ghost else 0x733448)
    sinew=rgb(0xa55849 if not ghost else 0x9b6070)
    bone=rgb(0xbc9d78 if giant else 0xd6c8ab if ghost else 0xb29578,1)
    hide=rgb(0x53252b if giant else 0x51333c if ghost else 0x73302c)
    art=rgb(0xf22515 if ghost else 0xf44d10,4)
    solid,emission=Field(),Field()
    bones={}
    def joint(name,parent,p):
        nonlocal active
        bones[name]=(parent,p); active=name
    def taper(c,rows,n=8,sub=2,rib=0,rough=.045,side=0,anchor=None,bridge=None,square=0):
        # Parallel transport, allowing asymmetric cross sections to wind
        # around curved limbs, returning horns, and deeply folded guts.
        # A bridge (bone, start, end) ramps a second influence along a tendon.
        # The Ravager lost its left forearm: tissue becomes braided cable,
        # bone becomes steel. A square section turns a tube into a plate.
        if reaper and (anchor or active) in ('elbow1','hand1','claws1') and c[3] in (0,1,3) and len(c)<5:
            c=wire.get(c,sheath) if c[3]==0 else blade if c[3]==1 else dark
        if len(c)>4 and max(r[3] for r in rows)>17 and not rib:rib=.05;sub+=2;rough=.012
        sign=side or S; layer=emission if c[3]==4 else solid
        vals=[(x*sign,y,z,r,a[0] if len(a)>0 else r,a[1] if len(a)>1 else 1) for x,y,z,r,*a in rows]
        if (anchor or active)=='elbow1' and len(c)>4:
            vals=[(x,y,z,r*.74 if r>34 else r,d*.74 if d>34 else d,k) for x,y,z,r,d,k in vals]
        curve=[]
        for i in range(len(vals)-1):
            pre=vals[max(i-1,0)];nxt=vals[min(i+2,len(vals)-1)]
            for j in range(sub):
                t=j/sub
                curve.append(tuple(a+(b-a)*t*t*(3-2*t)+.5*t*((1-t)**2*(b-v)-t*(1-t)*(w-a)) for a,b,v,w in zip(vals[i],vals[i+1],pre,nxt)))
        curve.append(vals[-1])
        ctr=[Vector(a[:3]) for a in curve]
        u=Vector((1,0,0));phase=R()*6;offset=R()*.075
        for i,(x,y,z,r,d,k) in enumerate(curve):
            tang=(ctr[min(i+1,len(ctr)-1)]-ctr[max(0,i-1)]).normalized()
            if abs(tang.dot(u))>.99:u=Vector((0,1,0)) if abs(tang.y)<.95 else Vector((0,0,1))
            u=(u-tang*u.dot(tang)).normalized();v=tang.cross(u)
            t=i/(len(curve)-1);start=len(layer.vertices)
            layer.run=(tuple(tang),max(max(q[3],q[4]) for q in vals))
            ring=1+rib*sin(2.12*i+.36*sin(i*.9+phase))
            for j in range(n):
                a=j*2*pi/n
                f=ring*(1+rough*(sin(3*a+phase+2*t)+.6*cos(7*a+7*t+phase)+.47*(R()-.5)))
                if square:f*=1-square+square/max(abs(cos(a)),abs(sin(a)))
                point=ctr[i]+u*(max(.3,r)*f*cos(a))+v*(max(.3,d)*f*sin(a))
                m=c[3] if c[3]<4 else 0
                uv=((m%2)*.5+.239+.212*math.asin(.997*sin(a+phase+t))*2/pi+offset*.37,(m//2)*.5+.021+.411*t+offset*.6)
                value=k*(.92+.14*R())*(1+(ring-1)*1.9)
                layer.vertex(point,c,value,uv,anchor or active,
                    bridge and (bridge[0],bridge[1]+(bridge[2]-bridge[1])*soft(t)))
                if i:
                    a0=start+j;a1=start+(j+1)%n
                    layer.tris.extend(((a0-n,a1-n,a0),(a0,a1-n,a1)))
            if i==0:layer.tris.extend((start,start+j+1,start+j) for j in range(1,n-1))
            if i==len(curve)-1:layer.tris.extend((start,start+j,start+j+1) for j in range(1,n-1))
    def tooth(c,base,mid,tip,w,n=7):
        A,B,C=Vector(base),Vector(mid),Vector(tip);bow=Vector((R()-.5,R()-.5,R()-.5))*w*.55
        snap=.5+.34*R() if w>24 and R()<.42 else 1
        rows=[]
        for t in (0,.22,.48,.74,1):
            t*=snap;p=A*(1-t)**2+(2*B-(A+C)*.5)*(2*t*(1-t))+C*t*t+bow*sin(pi*t)
            k=(1-t)**.8*(.86+.3*R());rows.append((*p,max(.5,w*k),max(.5,w*k*(.72+.3*R())),.5+.6*t))
        if snap<1:rows.append((*(p+(C-A).normalized()*w*.14),w*k*.45,w*k*.3,.5))
        taper(c,rows,n,2,.03,.13)
    def vessel(c,path,w,n=5,sub=1,**tie):
        taper(c,[(*p,w*(.39 if i==0 or i==len(path)-1 else .85+.26*R())) for i,p in enumerate(path)],n,sub,**tie)
    def draw(c,x,y,z,length,w):
        a=R()*18-9
        taper(c,[(x,y,z,w),(x+a*.3,y-length*.22,z+5,w*.55),(x+a,y-length*.84,z+8,w*.22),(x+a,y-length*.97,z+8,w*.53),(x+a,y-length,z+8,.75)],5,1)
    # Bastion creatures are built around a 2.84 m bind skeleton.
    # Joint pivots on a Ravager sit 1320 (hips), 2240 (humerus)
    # and 2640 mm (eye line) above the floor. The skull fits between
    # the clavicles instead of projecting over the pectoral girdle.
    scale=.86 if ghost else 1.16 if giant else 1.
    black=rgb(0x2e2025,3)
    fascia=rgb(0xad5947 if not ghost else 0xba746d)
    bone=rgb(0xb7a586 if not giant else 0x998164,1)
    shell=rgb(0x645150 if not ghost else 0x97878b,3)
    enamel=rgb(0xe8cfab,1)
    stain=rgb(0x68272d)
    under=rgb(0x31141c)
    vein=rgb(0x461529)
    muscle=rgb(0x9d2822 if not ghost else 0x853145)
    pink=rgb(0xbc5142)
    pearl=rgb(0xcfbba0 if not ghost else 0xebe5d9,1)
    horn=rgb(0x604139 if not giant else 0x564338,3)
    arterial=rgb(0x92332c)
    art=rgb(0xeb1932 if ghost else 0xff3b06 if giant else 0xeb3d08,4)
    marrow=rgb(0xfbad6b if not ghost else 0xff8062,4)
    iron=rgb(0x959a99,2);dark=rgb(0x4d5356,2);blade=rgb(0xa9aba6,2)
    brass=rgb(0xb08a52,2);patina=rgb(0x5a8f80,2);sheath=rgb(0x454a4d,2)+(1,)
    wire={vein:rgb(0x4f7d70,2)+(1,),fascia:rgb(0x8a6d42,2)+(1,),flesh:rgb(0x565c5f,2)+(1,)}
    def plate(c,pts,n=9):
        # The resilient shield is striated along the major axis. Mineral
        # builds up irregularly on the edges. UVs follow the grain.
        taper(c,pts,n,4,.034,.062)
        for k in (-1,0,1):
            vessel(old if k==0 else shell,[(x+k*.51*w,y,z+d*(.96-.18*abs(k))) for x,y,z,w,d in pts],max(4,pts[1][3]*.078),5,3)
    def cable(c,pts,w,turns=4):
        taper(c,[(*p,w) for p in pts],9,turns,.081,.027)
    S=1
    active=''
    joint('hips',None,(0,1320,-83))
    taper(hide,[(0,1090,-57,55,59),(0,1170,-71,181,153),(0,1318,-75,249,170),
               (0,1430,-92,229,153),(0,1518,-80,167,117)],22,4)
    for S in (-1,1):
        taper(flesh,[(88,1128,-123,87),(146,1240,-171,156,120),(156,1348,-177,138,105),
                     (113,1449,-117,72),(79,1502,-63,31)],13,3)
        plate(old if S>0 else shell,[(49,1136,16,12,12),(127,1247,76,43,27),
            (224,1330,68,67,39),(269,1419,-34,66,38),(254,1487,-169,32,18),(216,1535,-246,1,1)])
        taper(flesh,[(66,1145,3,24),(119,1250,81,73,51),(178,1352,87,71,48),(222,1445,-7,33)],10,3)
        for k in range(4):
            x=98+35*k
            vessel([fascia,clot,flesh,blood][k],[(x-49,1161+22*k,44),(x,1264+23*k,125),
                (x+48,1333+22*k,109),(x+57,1392+15*k,68)],10,5,3)
    S=1
    joint('chest','hips',(0,1400,-61))
    taper(hide,[(0,1294,-78,170,117),(0,1516,-72,193,148),(0,1730,-76,218,172),
        (0,1842,-52,297,207),(0,2012,-22,359,237),(0,2171,-32,410,250),(0,2289,-75,379,232),
        (0,2409,-95,214,185),(0,2485,-55,152,142),(0,2550,89,107,92)],29,4,.009,.028)
    for S in (-1,1):
        # Latissimus, erector, shoulder blade and fan of the oblique.
        taper(flesh,[(95,1512,-97,38),(143,1676,-163,102,87),(228,1909,-154,137,111),
             (321,2104,-121,146,128),(377,2228,-72,87),(415,2282,-40,35)],13,3)
        taper(cooked,[(63,1426,-174,41),(62,1624,-207,76,58),(93,1914,-247,98,92),
             (171,2181,-250,111,91),(173,2337,-182,73),(126,2432,-102,33)],12)
        plate(shell,[(163,1924,-228,22,19),(222,2085,-244,107,68),(291,2224,-220,128,78),
                     (313,2331,-165,85,44),(284,2414,-172,8,9)])
        taper(sinew,[(84,1438,11,27),(141,1567,72,68,52),(156,1720,105,74,75),
            (188,1836,126,110,89),(286,2017,133,91,97),(327,2142,111,49)],11,3)
        for j in range(5):
            x=111+j*21; y=1412+j*94;z=29+j*24
            taper([cooked,stain,blood,flesh,sinew][j],[(x,y,z+35,19),(x+66,y+113,z+47,37,49),
                (x+99,y+198,z+42,42,44),(x+127,y+297,z-37,26),(x+133,y+344,z-106,8)],9,3)
            vessel(fascia,[(x+27,y+32,z+54),(x+59,y+119,z+83),(x+104,y+226,z+73),(x+119,y+281,z+5)],8,5,2)
        # Exposed abdominal wall, split down the linea alba.
        for j in range(4):
            y=1436+103*j; x=62+j*8;z=90+j*24
            taper([flesh,clot,sinew,stain][j],[(x+23,y-66,z-31,27),(x,y-26,z+24,72,52),
                (x+14,y+18,z+34,77,59),(x+37,y+68,z+12,32)],11,3)
            if j>0:
                vessel(fascia,[(x-53,y-35,z+46),(x-39,y-24,z+70),(x+16,y-14,z+88),(x+76,y+11,z+54)],7,5,3)
        # Stretched pectoral fibres and the exposed inner arc of the clavicle.
        if reaper:
            # The Ravager's pectoral rolls under the deltoid into the humerus,
            # and a latissimus tendon closes the armpit from behind.
            taper(muscle if S>0 else flesh,[(79,2071,159,47),(150,2142,212,128,88),(243,2174,214,134,95),
                 (352,2170,172,116,88),(452,2140,122,86,68),(540,2088,80,48,42),(586,2022,48,18)],16,3)
            taper(flesh,[(300,1880,-128,44),(392,1986,-124,82,64),(478,2040,-104,66,54),(560,2032,-62,22)],12,3)
        else:taper(muscle if S>0 else flesh,[(79,2071,159,47),(147,2147,214,129,86),(235,2184,215,134,94),
             (344,2197,159,112,86),(431,2192,124,57),(516,2158,75,24)],16,3)
        for j in range(8):
            y=2063+j*29;z=222+46*sin(j*.45)
            if reaper:
                fan=y-2165
                taper([flesh,muscle,arterial,flesh,muscle,arterial,flesh,muscle][j],[(74,y,208,24),(146,y+6,z,28,37),
                    (231,2170+fan*.92,z+10,25,38),(330,2156+fan*.7,z-24,22,32),(424,2132+fan*.42,168-abs(fan)*.12,18,24),
                    (512,2096+fan*.2,118,12),(566,2046+fan*.1,74,4)],7,3)
            else:taper([flesh,muscle,cooked,stain,muscle,blood,flesh,stain][j],[(74,y,208,27),(146,y+8,z,29,39),
                (231,y+19,z+12,24,42),(321,y+24,z-18,18,34),(408,y+32-j*8,z-92,11),(468,2188,123,4)],7,3)
            if j%2:
                vessel(fascia if j==3 else clot,[(98,y+17,z-13),(168,y+18,z+33),(236,y+29,z+45),(334,y+37,z+9),(392,y+27,z-51)],5,5,3)
        taper(old,[(39,2259,199,12),(137,2292,259,38,29),(288,2324,228,36,46),
                    (362,2341,142,47,36),(448,2332,72,21)],11,3)
        taper(stain,[(397,2231,-112,33),(297,2379,-80,108,142),(196,2445,-38,106,156),
             (119,2480,62,88,120),(63,2543,144,53)],11,4)
        if reaper:
            lift=('skull',0,.92)
            taper(flesh,[(44,2236,214,18),(82,2318,216,40,34),(118,2420,182,48,42),(136,2520,132,42,38),
                (128,2598,96,16)],12,3,anchor='chest',bridge=lift)
            taper(muscle,[(128,2296,206,16),(142,2372,170,36,30),(148,2462,122,38,34),(138,2566,78,14)],10,3,anchor='chest',bridge=lift)
            for j in range(3):
                vessel([fascia,vein,arterial][j],[(52+j*24,2252,238-j*6),(92+j*20,2330,252-j*22),(132+j*12,2428,222-j*24),
                    (152+j*4,2524,166-j*18),(138,2584,120-j*10)],9-j*1.5,6,3,anchor='chest',bridge=lift)
        else:taper(flesh,[(89,2187,144,28),(120,2307,192,68,51),(96,2451,204,58,61),(118,2597,249,37)],10,3)
        for j in range(0 if reaper else 3):
            x=78+j*36
            vessel([fascia,blood,horn][j],[(75+j*63,2280,245),(x,2388,243-j*21),(95+j*29,2498,261-j*31),(111,2584,279)],14,6,3)
        # Torn alternating costal cartilage embedded in flesh. The broken
        # edge nearest the cardiac cavity is charred and drips in patches.
        for j in range(5):
            x=199+41*j;y=1690+93*j;z=111+24*j
            broken=(j+(S>0))%3==1
            u=(175 if broken else 81)+29*R();v=243+28*j
            rows=[(x-99,y+135,-208,44,40),(x+26,y+66,-71,41,51),(x+74,y+42,z-59,38,40),
                  (x+36,y-5,z+38,31,47),(x-39,y-19,z+101,27,37),(u,y+1,v,22,27),(u-27,y+45-36*broken,v+11,14 if broken else 3,17 if broken else 4)]
            taper(bone if j==2 or giant else shell if j==3 else old,rows,11,3,.024)
            vessel(fascia if j%2 else flesh,[(a,b+23,c+12) for a,b,c,r,d in rows],13,7,2)
            taper(flesh if j%2 else cooked,[(x+20,y+51,z+16,33),(x-19,y+40,z+68,51,35),
                (x-62,y+53,z+117,42,31),(u,y+22,v-7,24),(u-21,y+36,v+13,11)],9)
            if broken:
                for j2 in range(3):
                    h=y-14+j2*12
                    tooth(pearl,(u-18,h,v+11),(u-39,h+6,v+17),(u-48-23*R(),h+R()*21,v+31),9,6)
                draw(clot,u-26,y+4,v+31,67+R()*86,7)
            if j in [2,3]:
                vessel(art,[(x-12,y-22,z+83),(x-97,y-39,z+119),(u+27,y-20,v-8),(u-28,y-11,v+19)],5,5,3)
        # Small serrations bite into the split cartilage. Dark tissue
        # spans edges in different directions so the splits do not line up.
        for j in range(11):
            y=1739+j*31+15*R(); x=171+j*7;z=239+j*9+18*R()
            u=R()
            if u>.48:
                tooth(shell if u<.66 else old,(x,y,z-27),(x-39,y+11,z+8),(x-46-29*R(),y+29,z+31),16+9*R())
            else:
                taper([blood,under,clot][j%3],[(x+74,y+53,z-84,8),(x+11,y+1,z-4,18),
                    (x-26,y-23,z+13,17),(x-43,y-64,z+14,7),(x-54,y-114,z-32,3)],6,2)
        if giant:
            for j in range(3):
                x=312+29*j;y=1986+111*j
                plate(shell,[(222,y-61,279,17,13),(x-12,y+24,241,93,67),(x+49,y+84,176,98,77),
                   (x+31,y+211,61,54,58),(x-18,y+268,-111,2,2)])
                cable(steel,[(118,y+73,297),(x-66,y+23,297),(x+58,y+58,223),(x+94,y+115,111)],15)
    S=1
    # A fused vertebral channel. Irregular trailing hooks emerge between
    # vertebrae like a broken carbon-steel spine.
    for j in range(12):
        y=1385+j*96; z=-201-125*sin(j*.236)
        taper(shell if j%3 else old,[(0,y-49,z,31),(0,y-8,z-14,58,61),(0,y+34,z,56,66),(0,y+58,z+6,28)],9,2)
        if j>3:
            tooth(horn if j%2 else bone,(0,y,z),(0,y+62,z-117),(7*sin(j*3),y+89+14*j,z-96-21*j),55)
    joint('heart','chest',(0,1996,251))
    taper(under,[(0,1798,147,41),(12,1857,218,119,75),(-8,2003,221,148,116),(-18,2127,188,103,113),(0,2224,141,28)],19,3)
    taper(art,[(31,1856,301,8),(28,1919,324,75,39),(17,1990,331,99,46),(-8,2052,334,108,49),(-21,2112,322,89,41),(-36,2152,259,22)],19,3)
    taper(marrow,[(28,1932,368,4),(8,1986,372,47,17),(-12,2031,384,49,16),(-21,2097,363,8)],13,3)
    for S in (-1,1):
        taper(blood,[(119,2174,183,59),(104,2111,302,44),(106,2021,343,27),
            (83,1938,358,21),(48,1884,341,16),(23,1855,315,6)],11,3)
        vessel(fascia,[(109,2107,337),(103,2027,367),(84,1943,381),(49,1904,367),(31,1871,346)],8,5,3)
        vessel(art,[(161,2186,277),(119,2141,297),(126,2077,318),(117,2039,344)],6,6,2)
        vessel(blood,[(66,2163,291),(92,2132,349),(65,2083,373),(39,2069,398),(17,2038,396)],14,6,3)
    S=1
    vessel(clot,[(-19,2104,368),(-23,2017,406),(31,1981,394),(58,1949,374),(72,1867,324)],10,6,3)
    joint('viscera','chest',(0,1686,133))
    # Ragged omentum pulled across a spill of gut and exposed spine.
    for j in range(5):
        x=52+49*R(); y=1698-57*j; z=123+28*j
        lo=y-91-81*R()
        path=[(x,y-11,84,14),(x+37,y-54,z+7,37),(x+15,lo+51,z+42,36),
            (x-51,lo+24,z+20,29),(-61,lo-14,z+59,34),(-x-47,lo+22,z+33,39),
            (-x-28,y+3,z-7,34),(-x+34,y+17,79,13)]
        taper([flesh,stain,clot,blood,arterial][j],path,11,4,.048)
        vessel(clot if j%2 else fascia,[(u,v,w+.89*r) for u,v,w,r in path],5,6,3)
        draw(clot,x-42,lo,z+51,34+118*R(),8)
    if ghost:
        for j in range(9):
            x=(-1)**j*(66+19*j); z=36+R()*141; y=1170+107*R()
            low=235+629*R()
            path=[]
            for i in range(13):
                f=i/12;h=y+(low-y)*f
                path.append((x*(.57+f*.66)+63*sin(f*6+j),h,z+54*sin(f*8+j)-159*f*f,(1-f)**.69*(21+8*sin(f*18))))
            taper([flesh,clot,stain,blood][j%4],path,7,2,.042)
            if j%3==0:vessel(art,[(a,b,c+d) for a,b,c,d in path[:7]],4,5,1)
        taper(hide,[(0,1389,-112,110),(29,1191,-119,194),(13,971,-128,197,128),
            (64,841,-152,139,101),(44,569,-271,43)],12,3)
    # Skull and mandible are sculpted directly in bind space. The upper
    # skull has a recessed field behind the cheek arches for the orbit.
    joint('skull','chest',(0,2580,194))
    taper(hide,[(0,2398,191,59,93),(0,2461,214,96,125),(0,2533,207,131,163),
          (0,2641,209,151,166),(0,2744,194,146,198),(0,2816,173,87,137),(0,2840,148,27,34)],24,5,.015,.036)
    taper(under,[(0,2448,296,78,67),(0,2515,281,118,113),(0,2619,304,108,94),
        (0,2688,281,128,118),(0,2746,264,114,109)],21,4)
    taper(maw,[(0,2371,328,26,32),(0,2424,357,85,51),(0,2478,360,102,54),(0,2537,341,103,88)],20,4)
    taper(old,[(0,2537,419,19,21),(0,2584,422,31,41),(0,2638,404,31,29),(0,2688,385,42,26),
               (0,2746,348,61,37),(0,2805,246,52,67),(0,2829,121,14,17)],14,5,.039,.055)
    for S in (-1,1):
        # Shattered zygomatic arch. The jaw hinge nests behind the ear slit.
        plate(hide if S>0 else horn,[(12,2512,435,10,8),(64,2547,418,43,41),
            (107,2581,386,46,46),(141,2614,315,36,38),(152,2674,207,28,37),(113,2729,117,7,9)])
        taper(stain,[(93,2471,397,8),(129,2523,353,35,51),(149,2565,266,33,54),
            (161,2604,152,41,56),(127,2661,104,14)],11,3)
        for j in range(6):
            x=99+j*9;z=411-j*23;h=2541+j*9
            taper([flesh,clot,blood,pink,cooked,muscle][j],[(x-23,h+13,z-11,7),(x,h-38,z,9,13),
                (x-7,2461,z-7,7,11),(x-16,2419+j*10,z-22,6),(x-41,2406+j*9,z-43,3)],7,3)
        for j in range(3):
            x=74+j*22;y=2548+j*13;z=432-j*28
            tooth(pearl,(x-11,y,z-19),(x+14,y-15,z+11),(x+53,y-49,z-8),16+j*3)
        # Deep narrow sockets containing a luminous slit and a glassy lens.
        y=2642+S*3
        taper(black,[(24,y-8,407,9),(54,y-3,406,31,27),(87,y+4,395,28,26),(122,y+22,354,18,19),(134,y+39,321,4)],12,3)
        taper(art,[(46,y-9,418,1),(57,y-4,430,6.4,9),(75,y+2,427,7.6,9),(93,y+9,409,1)],9,3)
        taper(rgb(0xffb49c if ghost else 0xffdca0,4),[(54,y-6,431,1.5),(66,y-1,436,6,6),(80,y+4,430,1.5)],8,2)
        for j in range(3):
            q=j*8
            taper([flesh,clot,cooked][j],[(19,y-23-q,408,4),(49,y-24-q,425,9,7),(88,y-17-q,414,9,9),
                (115,y+6-q,381,8),(143,y+9-q,333,3)],9,3)
        for j in range(3):
            x=j*8;h=y+j*15;z=425-5*j
            taper([horn,stain,hide][j],[(11+x,h+4,z,8),(41+x,h+17,z+7,19,18),
                (91+x,h+34,z-13,24,24),(149+x,h+57,z-79,26,28),(177+x,h+81,z-161,16,21),
                (163+x,h+101,z-245,1)],10,3,.022)
        # Interlocking coronal sutures, a perforated sagittal blade and
        # asymmetric bony sockets. The Oracle carries an eyeless veil.
        for j in range(5):
            x=22+16*j
            c=[horn,old,shell,stain,hide][j]
            if giant:c=bone if j%2 else old
            if ghost:c=old if j%2 else bone
            path=[(x-15,2669+j*4,411-11*j,11),(x,2711+j*12,419-12*j,21,29),
                (x+17,2774+j*7,361-6*j,22,35),(x+7,2822,267,31,41),
                (x-13,2842+26*R()+41*giant-6*j,141,29,36),(x-2,2813+74*ghost,37,4)]
            taper(c,path,9,3,.071)
            vessel(blood if j%2 else clot,[(a+12,b,d+22) for a,b,d,*_ in path[:-1]],6,5,3)
        if S<0:
            for j in range(5):
                x=54+8*j;h=2607+j*23;z=438-j*7
                vessel(clot,[(x-29,h-16,z-29),(x,h,z),(x+19,h+18,z-11),(x+25,h+21,z-42)],7,5,2)
        if ghost:
            plate(bone,[(7,2534,427,7,7),(31,2611,433,32,31),(62,2651,434,39,23),
                 (94,2707,396,53,21),(102,2757,372,24,23),(121,2803,289,6,9)])
            for j in range(3):
                x=47+j*23;h=2724+j*24;z=457-j*24
                taper(black,[(x,h,z-64,21),(x,h,z-8,21,31),(x,h,z+9,16,26),(x,h,z+19,2)],11)
                taper(art,[(x,h-17,z+16,2),(x,h,z+19,9,6),(x,h+16,z+12,2)],9)
                vessel(clot,[(x-17,h-16,z-12),(x-19,h+13,z-7),(x,h+23,z-3),(x+81,h+43,z-83)],7,5,3)
        # Nose, teeth, gingiva and mucin. Inter-jaw bridges are skinned
        # to both bones using their insertion heights.
        taper(maw,[(14,2537,463,4),(17,2562,463,12,9),(16,2598,457,3)],9)
        vessel(flesh,[(29,2538,452),(32,2562,467),(31,2590,459),(26,2614,438)],6,6,2)
        taper(blood,[(1,2513,458,18,16),(47,2518,448,18,22),(83,2517,426,14,21),
             (102,2512,393,17,24),(107,2517,337,19)],11,3)
        for j in range(8):
            t=j/7;x=7+98*sin(t*1.48);y=2512+7*R();z=459-117*(1-cos(t*1.55))
            w=(14 if j==3 else 8)*(.91+.19*R())
            h=(92 if j==3 else 58 if j==4 else 28+17*R())*(1.11 if giant else .92)
            if j==1 and S<0:h*=.52
            h*=.34+.95*R();x+=5*(R()-.5);w*=.8+.5*R()
            taper(enamel if j%3 else bone,[(x,y+12,z-9,8,7,.54),(x,y-6,z,w,w,.65),
                (x+3,y-.28*h,z+6,w*.94,w*.86,1),(x+4,y-.71*h,z+6,w*.67,w*.74,1.08),
                (x-2,y-h,z-9,1,1,1.17)],9,2)
            vessel(clot if j%2 else pink,[(x-w,y-2,z+7),(x,y-11,z+11),(x+w,y-6,z+9),(x+6,y+17,z-4)],4,5,2)
        for j in range(4):
            x=53+j*14;z=454-j*9
            taper(rgb(0xd8a398 if j==1 else 0x8a2120),[(x,2516,z,3),(x+5,2492,z+3,1.9),
                (x+11,2467,z-9,.9),(x+9,2443,z-19,1.6),(x+2,2424,z-34,4)],6,2)
        if giant:
            roots=[(126,2673,228,65),(193,2717,142,82),(301,2762,121,69),(393,2821,159,54),
                  (437,2924,282,27),(408,3008,462,1)]
            tooth(pearl,(128,2582,297),(218,2641,322),(273,2789,465),42)
        elif ghost:
            roots=[(116,2714,207,63),(163,2847,104,64),(201,3022,87,41),(157,3168,163,28),(77,3193,343,1)]
            tooth(horn,(122,2726,199),(272,2864,115),(349,3173,-92),47)
            tooth(bone,(164,2832,153),(273,2898,211),(321,3077,311),38)
        else:
            roots=[(119,2682,229,59),(178,2754,154,78),(258,2806,57,59),
                 (314,2896,-18,41),(301,3016,-34,26),(217,3106,39,1)]
            tooth(old,(137,2657,196),(263,2724,56),(324,2821,-139),47)
        if S<0 and not ghost:
            x,y,z,w=roots[-2];roots[-1]=(x-9,y+19,z+19,w*.59)
        taper(horn if not ghost else bone,roots,18,10,.018,.12)
        for j in range(5):
            q=j*1.257
            path=[(x+w*.7*cos(q),y+w*.47*sin(q),z+w*.79*sin(q+.9)) for x,y,z,w in roots]
            vessel(shell if j%2 else old,path,6,5,4)
        tooth(old,(126,2591,213),(218,2577,122),(257,2627,25),29)
    S=1
    joint('jaw','skull',(0,2500,272))
    taper(hide,[(0,2344,376,33,37),(0,2374,349,78,81),(0,2414,328,101,109),(0,2437,344,82,67)],14,3)
    taper(garnet,[(0,2411,298,65),(0,2437,363,62,29),(7,2442,407,43,21),(15,2432,438,11,9)],12)
    for S in (-1,1):
        plate(old if S>0 else shell,[(21,2352,396,24,21),(58,2381,396,38,33),
            (106,2422,350,37,36),(125,2487,251,48,61),(126,2531,227,23,28)])
        taper(blood,[(1,2419,434,15,18),(41,2423,429,18,18),(79,2429,401,14,16),(103,2446,351,19,17)],11,3)
        for j in range(6):
            x=8+j*15+R()*3;y=2424+6*R();z=441-61*(j/5)**2;h=(66 if j==4 else 23+21*R())*(.4+.9*R())
            tooth(enamel,(x,y-8,z-8),(x+5,y+h*.44,z+7),(x-2,y+h,z-3),10,9)
            vessel(clot,[(x-9,y+5,z+3),(x,y+11,z+7),(x+9,y+4,z+7)],4,5,2)
        if giant:
            taper(bone,[(64,2374,393,10),(83,2389,433,28),(112,2441,477,26),(117,2519,514,18),(92,2571,518,2)],12,4,.039)
        elif ghost:
            for i in range(3):
                x=36+i*24
                taper(horn if i%2 else shell,[(x,2445,368,13),(x+11,2401,432,28),(x-6,2324,476,23),
                    (x+15,2221+i*12,454,12),(x+53,2151+i*27,398,2)],9,3,.063)
        else:
            tooth(pearl,(71,2376,419),(93,2404,456),(113,2476,484),24)
        for k in range(3):
            x=23+19*k
            draw(rgb(0xca908a) if k==1 else blood,x,2424,463-k*10,51+R()*114,3.8)
    if reaper:
        # Masseter spans zygoma to mandible. The throat floor hangs from the
        # chin and fades into the neck, so an open mouth never shows a void.
        S=1
        taper(stain,[(0,2372,386,34,18),(0,2366,336,70,34),(0,2362,272,88,50),(0,2366,204,98,66),
            (0,2384,126,98,78),(0,2424,52,74,62)],18,4,anchor='jaw',bridge=('chest',0,.96))
        for S in (-1,1):
            for j in range(3):
                b=j*21
                taper([muscle,flesh,arterial][j],[(148-j*5,2612-j*9,262+b,10),(158-j*4,2558,268+b,25,30),(151-j*4,2496,276+b,29,33),
                    (134-j*4,2436,288+b,23,27),(112-j*3,2396,302+b,8)],9,3,anchor='skull',bridge=('jaw',0,1))
            taper(flesh,[(92,2562,176,18),(112,2500,196,48,54),(112,2434,206,52,56),(98,2366,204,44,46),(78,2300,190,18)],12,3,
                anchor='skull',bridge=('chest',.1,.9))
            taper(cooked,[(122,2540,150,12),(140,2478,168,30,34),(136,2402,186,32,34),(112,2328,204,14)],10,3,
                anchor='skull',bridge=('chest',.1,.9))
            vessel(fascia,[(160,2590,318),(166,2530,322),(154,2464,330),(128,2408,338)],7,5,3,anchor='skull',bridge=('jaw',0,1))
            for j in range(3):
                taper([flesh,cooked,muscle][j],[(26+j*24,2366,378-j*22,8),(40+j*24,2346,304-j*16,21,18),(50+j*24,2330,216-j*12,26,22),
                    (52+j*24,2314,132-j*8,24,22),(48+j*22,2282,72,8)],8,3,anchor='jaw',bridge=('chest',0,1))
    for S in (-1,1):
        q=str(S);m=scale
        joint('arm'+q,'chest',(418*S,2240,-12))
        # The deltoid wraps over the humeral head and splits into three
        # muscle groups. One shoulder grows a lamellar guard.
        k=.8 if reaper else 1
        taper(hide,[(351,2340,-52,77*m*k),(463,2286,-47,164*m*k,184*m*k),(533,2133,-64,151*m*k,159*m*k),
             (571,1964,-53,117*m,134*m),(615,1773,-52,92*m,99*m),(629,1687,-13,61*m)],16,3)
        if reaper:
            # Biceps, brachialis and a two-headed triceps taper into tendons
            # that cross the elbow. The planar bind keeps both ends attached.
            taper(muscle,[(500,2150,66,38),(545,2052,92,82,76),(572,1945,100,99,93),(596,1842,90,76,70),
                 (612,1762,84,38,34),(619,1694,98,21),(622,1628,134,12)],14,4)
            taper(cooked,[(604,1968,18,26),(654,1868,12,60,52),(664,1776,30,48,44),(650,1694,66,18)],12,3)
            taper(flesh,[(505,2204,-128,68),(566,2084,-152,110,108),(606,1944,-162,104,98),(634,1826,-148,70,60),
                 (650,1748,-132,38,30),(660,1690,-134,16)],14,3)
            taper(stain,[(664,2010,-62,26),(706,1916,-84,54,50),(696,1816,-106,46,40),(672,1736,-128,16)],11,3)
            taper(sinew,[(628,1896,-196,14),(646,1808,-192,30,17),(660,1732,-184,27,15),(664,1680,-160,10)],10,3)
            for j in range(5):
                x=512+30*j;z=128-9*abs(j-2)
                taper([muscle,arterial,flesh,muscle,arterial][j],[(x-14,2136,z-40,14),(x+4,2046,z+28,25,27),(x+22,1948,z+44,26,30),
                    (596+(x-572)*.5,1848,z+28,19),(612+(x-572)*.16,1768,102,6)],8,3)
            vessel(vein,[(508,2124,166),(531,2062,182),(569,2004,192),(592,1931,190),(606,1846,158),(618,1764,126),(612,1672,152)],9,6,3)
        else:
            taper(muscle,[(437,2226,55,51*m),(517,2112,89,94*m,82*m),(565,1985,76,111*m,118*m),
                 (594,1849,61,77*m,67*m),(626,1741,36,22*m)],13,4)
            taper(flesh,[(517,2221,-132,83*m),(578,2077,-136,126*m,128*m),(620,1891,-139,99*m,102*m),(641,1723,-61,39*m)],12,3)
            for j in range(6):
                x=447+41*j;z=114-12*abs(j-2)
                taper([clot,muscle,flesh,stain,blood,flesh][j],[(x-41,2224,z-52,22),(x,2108,z+34,35,34),
                    (x+21,2017,z+51,33,41),(x+32,1933,z+44,24),(598+j*14,1803,79,13),(607+9*j,1722,41,5)],8,3)
            vessel(vein,[(488,2124,169),(509,2062,184),(563,2011,206),(581,1951,194),(597,1866,144),(611,1809,111)],9,6,3)
            vessel(blood,[(563,2011,202),(534,1983,199),(521,1924,171),(479,1888,124)],6,5,3)
        if reaper:taper(flesh,[(345,2330,-70,44),(446,2284,-40,112,130),(528,2208,-14,136,160),
            (598,2110,-22,100,128),(640,1993,4,30)],15,3)
        else:taper(flesh,[(345,2336,-77,48*m),(443,2314,-42,153*m,162*m),(524,2227,-5,173*m,191*m),
            (593,2117,-24,116*m,141*m),(636,1993,24,31*m)],15,3)
        if reaper:
            # Three deltoid heads fan from clavicle, acromion and scapular
            # spine to one insertion halfway down the humerus.
            arc=lambda a,b,c,f:tuple((1-f)**2*u+2*f*(1-f)*(2*v-.5*(u+w))+f*f*w for u,v,w in zip(a,b,c))
            for j in range(12):
                f=j/11;cleft=.74 if j in (3,8) else 1
                top=arc((342,2322,146),(505,2388,-30),(372,2326,-206),f)
                belly=arc((462,2204,186),(688,2222,-14),(486,2190,-226),f)
                low=arc((574,2066,124),(712,2074,0),(590,2056,-164),f)
                taper([muscle,flesh,arterial][j%3] if cleft==1 else stain,[(*top,11),(*((a*.42+b*.58) for a,b in zip(top,belly)),29*cleft,27*cleft),
                    (*belly,33*cleft,29*cleft),(*low,25*cleft,23*cleft),(652,1966,22-54*f,9),(648,1916,14-40*f,3)],9,3)
            for j in range(3):
                f=.13+j*.31
                vessel([fascia,vein,fascia][j],[(a*1.012,b+3,c*1.07) for a,b,c in (arc((400,2262,176),(620,2322,-20),(430,2262,-222),f),
                    arc((490,2170,186),(704,2190,-10),(510,2150,-222),f),arc((586,2050,128),(722,2060,0),(600,2040,-164),f))]+[(668,1950,20-40*f)],7,5,4)
        for j in range(0 if reaper else 7):
            x=343+41*j;y=2271+13*j
            taper([clot,flesh,stain,arterial,cooked,muscle,blood][j],[(x,2319,-16,19),(x+11,y+16,131,26,39),
                (x+89,y-87,171,38,39),(x+119,y-164,129,31),(x+133,y-249,71,8)],8,3)
            vessel(clot if j%2 else fascia,[(x+18,y+8,141),(x+83,y-63,202),(x+114,y-129,183),(x+133,y-221,101)],6,5,3)
        if not ghost and (giant or S==1):
            for j in range(4):
                x=391+64*j;h=2232-28*j;z=102-32*j
                plate(old if j%2 else shell,[(x+73,h-145,z+51,19,11),(x+37,h-28,z+74,85,64),
                    (x+59,h+87,z+26,116,89),(x+95,h+169,z-84,100,64),
                    (x+149,h+248,z-201,51,48),(x+174,h+322+71*R(),z-314,1,1)])
            for j in range(5):
                x=459+53*j;h=2247-34*j
                tooth(bone,(x,h-12,95),(x+74,h+42,142),(x+187,h+123,81),54)
            if giant:
                for j in range(3):
                    x=422+37*j
                    cable(steel if j==0 else clot,[(284,2359,124),(x,2331,243),(x+165,2241,219),(x+228,2058,117),(x+194,1902,53)],27)
                    if j==0:vessel(art,[(286,2366,154),(x,2331,273),(x+165,2241,251),(x+228,2058,144)],7,5,4)
                taper(horn,[(344,2184,-122,89),(381,2381,-184,138),(387,2556,-231,114),
                      (351,2711,-197,71),(279,2851,-122,9)],13,5,.062)
        else:
            for j in range(4):
                x=387+54*j
                tooth(old,(x,2223,-32),(x+33,2359,-54),(x+98,2417+R()*91,-162),52)
            if not ghost:
                for j in range(4):draw(clot,443+48*j,2199-15*j,198,61+114*R(),8)
        joint('elbow'+q,'arm'+q,(626*S,1718,-36))
        if reaper:
            # Olecranon and epicondyles anchor the joint. Flexors and the
            # brachioradialis start on the humerus and run to the wrist.
            taper(hide,[(622,1790,-82,56),(636,1716,-32,92,90),(646,1640,50,112,106),(650,1556,128,127,120),
                (642,1440,226,115,109),(614,1321,342,78,73),(594,1264,395,61)],15,4)
            taper(old,[(648,1780,-142,10),(660,1734,-160,31,26),(668,1682,-150,39,34),(670,1612,-98,33,28),(668,1520,-6,24,20),(652,1416,120,8)],12,3,.02)
            for x,k in ((728,1),(536,-1)):
                taper(old,[(x-10*k,1790,-52,12),(x,1738,-46,33,30),(x-4*k,1692,-24,24),(x-16*k,1656,2,8)],10,3,anchor='arm'+q)
            taper(muscle,[(688,1908,-16,20),(722,1812,14,49,44),(726,1704,72,62,55),(704,1562,172,54,48),(662,1400,288,29),(630,1306,374,11)],13,4)
            taper(flesh,[(552,1806,-18,18),(540,1722,34,49,46),(546,1602,134,62,57),(566,1460,252,41),(586,1326,364,13)],13,4)
            for j in range(6):
                x=536+34*j;z=140-9*abs(j-2.5)
                taper([arterial,flesh,muscle,flesh,arterial,muscle][j],[(612+(x-621)*.42,1716,74,5),(614+(x-621)*.8,1642,z-6,23,26),
                    (x-10,1546,z+100,27,34),(x-24,1424,z+198,19),(598+(x-621)*.3,1316,410,7)],8,3)
        else:
            taper(hide,[(618,1811,-77,67*m),(635,1711,-7,108*m,111*m),(649,1584,105,132*m,127*m),
                (643,1436,228,119*m,114*m),(614,1321,342,78*m,73*m),(594,1264,395,61*m)],13,4)
            taper(flesh,[(618,1754,-21,52*m),(596,1668,117,97*m,111*m),(583,1526,242,111*m,93*m),
                 (571,1389,321,64*m),(576,1290,393,37*m)],12,3)
            for j in range(6):
                x=526+35*j;z=147-11*abs(j-2)
                taper([blood,cooked,flesh,muscle,clot,stain][j],[(x,1741,51,16),(x,1683,z,34,41),
                    (x-17,1559,z+113,31,42),(x-30,1421,z+208,19),(x-26,1310,399,8)],8,3)
                vessel(fascia if j%3==1 else clot,[(x,1696,z+21),(x-21,1571,z+163),(x-32,1437,z+224),(x-21,1323,413)],6,5,2)
        plate(shell,[(619,1274,383,25,22),(687,1397,301,64,47),(747,1559,127,85,93),
            (729,1681,-67,88,72),(709,1786,-217,53,44),(666,1924,-354,1,1)])
        for j in range(3):
            x=691+22*j;y=1617-j*71;z=126+j*73
            tooth(bone,(x,y,z),(x+92,y+81,z-63),(x+177,y+179,z-227),54)
        if giant:
            joint('graft'+q,'elbow'+q,(741*S,1631,91))
            # Living spall shield surrounding the recessed combustion orifice.
            taper(blood,[(714,1704,-133,77),(769,1641,33,151,155),(777,1577,201,161,158),(758,1531,397,122,133)],17,4)
            taper(steel,[(757,1532,336,132),(749,1519,391,152),(745,1511,418,147),(745,1509,429,128),
               (744,1508,461,127),(744,1507,478,142),(744,1506,492,133),(744,1506,498,109)],23,1,.01,.003)
            taper(black,[(744,1506,498,108),(744,1506,443,96),(744,1506,414,81)],21,1)
            taper(art,[(744,1506,515,93),(744,1506,518,84),(744,1506,521,39,39,.27),(744,1506,523,1,1,.08)],21,1)
            for j in range(11):
                a=j*2*pi/11;u=cos(a);v=sin(a)
                tooth(rim if j%2 else old,(745+140*u,1516+138*v,393),(744+151*u,1506+149*v,471),(743+132*u,1506+127*v,536+R()*46),33)
                cable(blood if j%2 else shell,[(759+119*u,1674+117*v,-64),(771+166*u,1611+163*v,117),
                     (762+151*u,1554+157*v,281),(748+142*u,1526+137*v,401)],35)
            for j in range(3):
                cable(steel if j==0 else flesh,[(634,2092,-146),(802+j*38,1981,-174),(879+j*42,1817,-93),
                    (918+j*41,1711,21),(889+j*38,1614,83)],29+j*4)
        joint('hand'+q,'elbow'+q,(598*S,1288,374))
        taper(hide,[(603,1341,339,56*m),(594,1266,391,81*m,76*m),(619,1171,432,111*m,61*m),(627,1117,453,83*m,54*m)],13,3)
        taper(flesh,[(592,1254,421,48*m),(525,1209,461,51*m),(476,1157,487,41*m),(456,1111,479,28*m)],11,3)
        tooth(bone,(471,1135,476),(428,1088,488),(441,988,388),34*m)
        for j in range(4):
            x=547+j*55;y=1138-min(j,3-j)*27;z=437+37*sin(j*pi/3)
            vessel(fascia,[(596+(x-593)*.43,1274,431),(x,1197,497),(x,y+12,z+36),(x-7,y-41,z+49)],14,7,2)
            taper(flesh,[(593+.71*(x-593),1177,438,35*m),(x,y,z,37*m),(x-8,y-64,z+41,31*m),(x-18,y-104,z+44,22*m)],10,3)
        joint('claws'+q,'hand'+q,(617*S,1103,449))
        for j in range(4):
            x=547+j*55;y=1138-min(j,3-j)*27;z=437+37*sin(j*pi/3)
            taper(flesh,[(x-6,y-41,z+36,31*m),(x-13,y-91,z+49,27*m),(x-28,y-123,z+41,21*m),(x-36,y-147,z+23,12*m)],9,3)
            taper(bone if j%2 else horn,[(x-18,y-91,z+51,27*m),(x-29,y-136,z+37,24*m),
                (x-39,y-189,z+11,16*m),(x-49,y-239,z-43,9*m),(x-61,y-257,z-137,1)],10,3)
            if j==1:draw(clot,x-34,y-134,z+55,97,5)
        for j in range(6):
            x=517+j*31;y=1612+j*9
            vessel(vein if j%2 else fascia,[(x,1686,162),(x+7,1602,273),(x-11,1545,325),
                (x+16,1463,371),(x-34,1397,403),(x-16,1289,428)],5+R()*4,6,3,anchor='elbow'+q if reaper else None)
        if not giant:
            # Long concave ulna is the leading edge of the sweeping attack.
            plate(shell if ghost else horn,[(691,1318,319,42,39),(763,1157,401,64,81),
                (815,958,471,49,70),(804,760,421,38,67),(692,609,327,18,31),(552,566,219,1,1)])
            for j in range(5):
                y=815+54*j
                tooth(old,(799,y,472),(742,y-16,454),(693,y-68,391),29)
        if not ghost:
            joint('thigh'+q,'hips',(181*S,1317,-79))
            taper(hide,[(157,1404,-126,101*m),(194,1291,-42,169*m,201*m),(236,1099,81,168*m,179*m),
                (283,922,171,134*m,129*m),(298,784,218,99*m,106*m)],16,4)
            taper(flesh,[(185,1344,-78,71),(258,1211,39,136*m,146*m),(302,1073,131,133*m,146*m),(328,906,211,77*m),(321,812,219,34)],12,3)
            taper(cooked,[(171,1291,-152,97),(209,1177,-158,118*m),(279,971,-59,108*m),(296,831,106,79*m)],11,3)
            for j in range(5):
                x=119+j*55;y=1259-j*24
                taper([stain,blood,muscle,flesh,cooked][j],[(x,y,76,26),(x+17,y-113,163,54,67),
                    (x+69,996,227,49,71),(x+87,885,258,32,43),(289+12*j,808,247,17)],9,3)
            vessel(vein,[(152,1234,149),(176,1185,208),(223,1149,223),(251,1072,271),(296,987,302),(301,911,301),(319,869,279)],11,6,3)
            for j in range(3):
                x=321+29*j;y=989+j*92
                plate(shell if j%2 else old,[(x-19,y-119,231,11,11),(x+68,y,177,64,53),(x+113,y+115,38,53,46),(x+139,y+198,-121,1,1)])
            # Splits above the knee drift diagonally over the quadriceps.
            for j in range(5):
                x=181+j*31;y=1187-j*17
                vessel([clot,stain,fascia,blood,cooked][j],[(x,y,131),(x+37,y-79,232),
                   (x+77,y-143,289),(x+88,y-197,298),(x+121,y-256,285),(x+113,y-301,237)],7,5,3)
            joint('shin'+q,'thigh'+q,(297*S,809,202))
            taper(hide,[(288,893,193,81*m),(317,746,129,134*m,147*m),(334,574,-16,139*m,151*m),
                (349,418,-171,89*m,119*m),(351,298,-143,73*m,97*m),(338,133,-41,96*m,127*m)],13,4)
            taper(muscle,[(337,794,96,67),(356,653,-91,114*m),(368,512,-188,87*m),(354,318,-239,26)],12)
            plate(old,[(343,196,54,27,22),(339,342,7,52,36),(339,572,128,81,51),
                (317,719,229,101,68),(311,858,233,77,61),(325,949,197,11,12)])
            plate(shell,[(324,636,192,27,21),(327,746,262,68,54),(319,809,313,96,68),(331,887,347,54,37),(369,974,366,1,1)])
            tooth(bone,(361,691,163),(459,742,214),(534,887,207),65)
            tooth(horn,(338,417,-157),(366,494,-313),(384,653,-416),68)
            for j in range(3):
                x=241+j*74
                vessel(cooked if j%2 else fascia,[(x,739,219),(x+11,588,151),(x+31,382,54),(x+35,278,39),(x+45,143,69)],17,7,3)
            joint('paw'+q,'shin'+q,(337*S,134,-43))
            taper(black,[(339,8,-42,112*m,145*m),(337,53,-21,129*m,167*m),(345,123,-28,123*m,151*m),
                   (342,191,-66,96*m,109*m),(351,259,-115,49)],13,3)
            tooth(old,(344,112,-154),(366,68,-221),(391,8,-284),49)
            for j in (-1,0,1):
                x=334+j*93;z=296 if j==0 else 232+j*17
                taper(flesh,[(x-38*j,162,-17,47),(x-26*j,107,64,71*m,78*m),(x,79,z-88,63*m,71*m),(x+11*j,51,z-23,42*m)],9,3)
                taper(horn,[(x,61,z-83,48,44),(x+24*j,73,z-46,53,42),(x+32*j,53,z+16,43,37),(x+36*j,26,z+66,24,21),(x+38*j,9,z+107,1)],11,3)
        else:
            joint('wing'+q,'chest',(291*S,2190,-163))
            for j in range(6):
                t=j/5
                rows=[(263,2117,-147,62),(516,2394-237*t,-211,97,68),(731+301*t,2647-479*t,-333,59,39),
                   (877+592*t,2992-812*t,-492,36,29),(906+811*t,3421-1327*t,-632,1)]
                taper(old if j%2 else shell,rows,11,5,.075)
                vessel(blood,[(457,2403-237*t,-144),(663+255*t,2566-414*t,-209),(767+319*t,2692-496*t,-292),(866+551*t,2961-799*t,-441)],24,7,3)
                if j<5:
                    for i in range(7):
                        if R()<.17:continue
                        u=t+.031*i
                        taper([clot,blood,stain,flesh][i%4],[(465,2276-223*u,-232,17),(713+253*u,2648-472*u,-336,39,17),
                            (878+521*u,2934-789*u,-429,21,8),(896+592*u,2839-822*u+R()*287,-443,1)],7,3)
                if j%2:draw(blood,837+499*t,2921-762*t,-423,311,14)
    S=1
    if ghost:
        joint('spine','hips',(0,1221,-62))
        taper(stain,[(0,1317,-67,124),(14,1071,-82,105),(41,903,-166,91),(47,647,-238,61),(23,484,-322,48)],12,3)
        for i in range(9):
            x=41*sin(i*.41);y=1173-i*91;z=-64-i*31;w=123-8*i
            taper(bone,[(x,y+58,z,w*.68,w*.73),(x,y,z,w,w*.84),(x,y-53,z,w*.64,w*.68)],11)
            tooth(old,(x,y,z),(x,y+21,z-125),(x,y+94,z-222),51-i*3)
            if i%2==0:vessel(art,[(x-62,y,z+56),(x,y,z+w*.89),(x+59,y,z+48)],9,5,2)
        joint('tail','spine',(0,454,-311))
        for S in (-1,1):
            for j in range(4):
                taper(flesh if j else bone,[(35+j*24,498,-297,31),(64+j*51,337,-317,44),
                    (119+j*67,177,-262,33),(91+j*56,28+j*15,-231,14),(13+j*33,-127+27*j,-92,1)],9,3)
    # Living demons with forge implants. Everything sculpted after this mark
    # is hardware: shared tools first, then one block per species.
    solid.graft=len(solid.vertices)
    def drum(c,a,b,r,at,n=16,lip=1.13):
        A,B=Vector(a),Vector(b)
        taper(c,[(*A.lerp(B,t),r*q) for t,q in ((0,.86),(.012,lip),(.11,lip),(.125,1),(.875,1),(.89,lip),(.988,lip),(1,.86))],n,1,0,0,anchor=at)
    def slab(c,rows,at,n=16):taper(c,rows,n,2,0,.006,anchor=at,square=.8)
    def bolt(p,at,r=11):
        taper(brass,[(p[0],p[1],p[2]-8,r),(p[0],p[1],p[2]+3,r*.95),(p[0],p[1],p[2]+9,r*.45)],7,1,0,0,anchor=at)
    def piston(a,b,r,at):
        A,B=Vector(a),Vector(b)
        drum(dark,a,A.lerp(B,.58),r,at,14);drum(brass,A.lerp(B,.56),A.lerp(B,.64),r*.86,at,14,1.05)
        taper(blade,[(*A.lerp(B,.6),r*.5),(*A.lerp(B,.97),r*.5),(*b,r*.3)],10,1,0,0,anchor=at)
        for p in (a,b):drum(iron,(p[0]-r*.9,p[1],p[2]),(p[0]+r*.9,p[1],p[2]),r*.72,at,12,1.04)
    def girth(y,x,z,cap,at,w):
        # Measured outline of the living limb, so a strap rests on the muscle.
        bins=[0]*36
        for i in range(solid.graft):
            if solid.bones[i]!=at or max(solid.uv[i])>=.5:continue
            p=solid.vertices[i];X,Y,Z=p[0]*S*1000-x,p[2]*1000-y,-p[1]*1000-z;r=math.hypot(X,Z)
            if abs(Y)<w and r<cap:
                k=int(math.atan2(Z,X)/(2*pi)*36+36.5)%36;bins[k]=max(bins[k],r)
        known=[k for k in range(36) if bins[k]]
        assert len(known)>11,(at,y,len(known))
        for k in range(36):
            if not bins[k]:bins[k]=bins[min(known,key=lambda q:min((q-k)%36,(k-q)%36))]
        wide=[max(bins[(k+j)%36] for j in (-1,0,1)) for k in range(36)]
        return [sum(wide[(k+j)%36] for j in (-2,-1,0,1,2))/5 for k in range(36)]
    def strap(c,y,x,z,cap,at,w=30,t=9):
        g=girth(y,x,z,cap,at,w+22)
        taper(c,[(x+(g[k%36]+t*.4)*cos(k*pi/18),y,z+(g[k%36]+t*.4)*sin(k*pi/18),t,w) for k in range(37)],10,1,0,.004,anchor=at,square=.8)
        return g
    def armour(c,o,dirs,at,t=14,hold=None,skip=()):
        # A riveted plate formed over the body: rays find the flesh, the
        # hits are smoothed and closed with a back face.
        hold=hold or (at,);near=[q for q in solid.tris if max(q)<solid.graft and all(solid.bones[i] in hold and max(solid.uv[i])<.5 for i in q)]
        tree=BVHTree.FromPolygons([tuple(v) for v in solid.vertices],near,all_triangles=True);M,N=len(dirs),len(dirs[0]);O=Vector((o[0]*S,o[1],o[2]))
        D=[[Vector((d[0]*S,d[1],d[2])).normalized() for d in l] for l in dirs]
        def far(d):
            h=tree.ray_cast(Vector(blender(O+d*900)),Vector(blender(-d)).normalized())[3]
            return 900-h*1000 if h is not None else 0
        raw=[[far(d) for d in l] for l in D];assert sum(r>0 for l in raw for r in l)>M*N*.7,(at,raw)
        area=lambda g,i,j,d:[g[p][q] for p in range(max(0,i-d),min(M,i+d+1)) for q in range(max(0,j-d),min(N,j+d+1)) if g[p][q]>0]
        top=[[max(area(raw,i,j,1) or area(raw,i,j,3)) for j in range(N)] for i in range(M)]
        top=[[sum(area(top,i,j,2))/len(area(top,i,j,2)) for j in range(N)] for i in range(M)]
        start=len(solid.vertices);first=len(solid.tris);solid.run=((0,1,0),60)
        for side in (0,1):
            for i in range(M):
                for j in range(N):
                    rim=i in (0,M-1) or j in (0,N-1);r=top[i][j]+(-22 if side else t*.45 if rim else t)
                    solid.vertex(tuple(O+D[i][j]*r),c,.9+.16*R(),(.06+.38*j/(N-1),.54+.4*i/(M-1)),at)
        k=lambda side,i,j:start+side*M*N+i*N+j
        for i in range(M-1):
            for j in range(N-1):
                p,q,r,w=k(0,i,j),k(0,i+1,j),k(0,i+1,j+1),k(0,i,j+1);solid.tris.extend(((p,q,r),(p,r,w)))
                p,q,r,w=k(1,i,j),k(1,i+1,j),k(1,i+1,j+1),k(1,i,j+1);solid.tris.extend(((p,r,q),(p,w,r)))
        loop=[(i,0) for i in range(M)]+[(M-1,j) for j in range(1,N)]+[(i,N-1) for i in range(M-2,-1,-1)]+[(0,j) for j in range(N-2,0,-1)]
        for x,y in zip(loop,loop[1:]+loop[:1]):
            p,q,r,w=k(0,*x),k(0,*y),k(1,*y),k(1,*x);solid.tris.extend(((p,r,q),(p,w,r)))
        vol=sum(Vector(solid.vertices[a]).dot(Vector(solid.vertices[b]).cross(Vector(solid.vertices[c]))) for a,b,c in solid.tris[first:])
        if vol<0:solid.tris[first:]=[(a,c,b) for a,b,c in solid.tris[first:]]
        for i,j in ((1,1),(1,N-2),(M-2,1),(M-2,N-2),(M//2,1),(M//2,N-2)):
            d=D[i][j];p=O+d*(top[i][j]+t)
            taper(brass,[((p+d*h).x*S,(p+d*h).y,(p+d*h).z,w) for h,w in ((-9,13),(5,12.4),(11,6))],8,1,0,0,anchor=at)
    def hoop(c,o,ax,rx,ry,at,t=12,w=22,span=(0,360),n=36):
        # A flat iron band around an axis, open or closed.
        A=Vector(ax).normalized();U=A.cross(Vector((0,1,0)) if abs(A.y)<.9 else Vector((0,0,1))).normalized();W=A.cross(U);O=Vector(o);q=max(6,int(n*abs(span[1]-span[0])/360))
        start=len(solid.vertices);first=len(solid.tris);solid.run=(tuple(U),max(t,w));shut=span[1]-span[0]==360;sg=S
        for i in range(q+(0 if shut else 1)):
            a=radians(span[0]+(span[1]-span[0])*i/q);d=(U*cos(a)*rx+W*sin(a)*ry);e=d.normalized();chip=.86+.24*R()
            for x,y in ((-1,-1),(1,-1),(1,1),(-1,1)):
                p=O+d+e*(t*x)+A*(w*y*(chip if x>0 else 1));solid.vertex((p.x*sg,p.y,p.z),c,.88+.2*R(),(.07+.36*(i%9)/9,.55+.09*(x+1)+.09*(y+1)),at)
        m=q if shut else q+1
        for i in range(q):
            for j in range(4):
                a0=start+i*4+j;a1=start+i*4+(j+1)%4;b0=start+(i+1)%m*4+j;b1=start+(i+1)%m*4+(j+1)%4;solid.tris.extend(((a0,b0,a1),(a1,b0,b1)))
        if not shut:
            e=start+q*4;solid.tris.extend(((start,start+1,start+2),(start,start+2,start+3),(e,e+2,e+1),(e,e+3,e+2)))
        c0=sum((Vector(v) for v in solid.vertices[start:]),Vector())/(len(solid.vertices)-start)
        if sum((Vector(solid.vertices[a])-c0).dot((Vector(solid.vertices[b])-c0).cross(Vector(solid.vertices[c])-c0)) for a,b,c in solid.tris[first:])<0:solid.tris[first:]=[(a,c,b) for a,b,c in solid.tris[first:]]
    if reaper:
        # The Ravager is a living demon with a few forge implants: a forearm
        # prosthesis, a leg brace, half a face of plates and a heart retainer.
        S=1
        # Heart retainer stapled into the ribs. The weak point stays exposed.
        taper(dark,[(166*cos(a),2004+194*sin(a),326-34*cos(a)**2,19) for a in [i*pi/12 for i in range(25)]],9,2,0,0,anchor='chest')
        for i in range(6):
            a=i*pi/3+.52;u,v=cos(a),sin(a)
            taper(iron,[(150*u,2004+176*v,346-34*u*u,9),(186*u,2004+216*v,342-40*u*u,15,11),(226*u,2004+258*v,300-60*u*u,12,10),(240*u,2004+274*v,262-70*u*u,3)],7,2,0,0,anchor='chest')
        # Cranial plate over one temple. Horns and the other half stay natural.
        slab(iron,[(30,2726,436,38,9),(76,2742,438,44,13),(134,2746,402,52,15),(176,2732,308,50,16),(182,2714,216,42,11)],'skull')
        slab(iron,[(90,2582,434,31,8),(128,2576,418,38,12),(168,2568,320,44,14),(178,2574,226,36,10)],'skull')
        for p in ((62,2730,456),(120,2726,428),(126,2574,436)):bolt(p,'skull',8)
        # Mandible reconstruction on the same side: a flat plate formed over the
        # jawbone. It stops behind the natural tusk and both ends are cut square.
        near=[t for t in solid.tris if max(t)<solid.graft and all(solid.bones[i] in ('jaw','skull') for i in t)]
        jawbone=BVHTree.FromPolygons([tuple(v) for v in solid.vertices],near,all_triangles=True)
        M,N=13,7;ang=[(47-46*i/(M-1))*pi/180 for i in range(M)]
        mid=[2378+26*(i/(M-1))**1.4 for i in range(M)];tall=[33+8*i/(M-1) for i in range(M)]
        def reach(a,y):
            hit=jawbone.ray_cast(Vector(blender((260*cos(a),y,300+260*sin(a)))),Vector(blender((-cos(a),0,-sin(a)))).normalized())[3]
            return 260-hit*1000 if hit is not None else 0
        raw=[[reach(ang[i],mid[i]+tall[i]*(2*j/(N-1)-1)) for j in range(N)] for i in range(M)]
        assert sum(r>0 for l in raw for r in l)>M*N*.9
        area=lambda g,i,j,d:[g[p][q] for p in range(max(0,i-d),min(M,i+d+1)) for q in range(max(0,j-d),min(N,j+d+1))]
        top=[[max(area(raw,i,j,1)) for j in range(N)] for i in range(M)]
        top=[[sum(area(top,i,j,2))/len(area(top,i,j,2)) for j in range(N)] for i in range(M)]
        start=len(solid.vertices);loop=2*N
        for i in range(-1,M+1):
            e=min(max(i,0),M-1);end=i!=e
            for j in range(loop):
                q=j if j<N else loop-1-j;t=2*q/(N-1)-1
                edge=abs(t)==1 or end
                r=top[e][q]+(-20 if j>=N else 3 if edge else 9)
                a=ang[e]+(.022 if i<0 else -.022 if i>=M else 0)
                if i<0 and j==0:solid.run=((0,1,0),40)
                solid.vertex((r*cos(a),mid[e]+tall[e]*t*(.93 if end else 1),300+r*sin(a)),iron,.94+.12*R(),
                    (.239+.2*t,.521+.411*(i+1)/(M+1)),'jaw')
        for i in range(M+1):
            for j in range(loop):
                a0=start+i*loop+j;a1=start+i*loop+(j+1)%loop
                solid.tris.extend(((a0,a0+loop,a1),(a1,a0+loop,a1+loop)))
        q=start+(M+1)*loop
        for j in range(1,loop-1):solid.tris.extend(((start,start+j,start+j+1),(q,q+j+1,q+j)))
        # Closed and facing outward: the game culls back faces.
        assert sum(Vector(solid.vertices[a]).dot(Vector(solid.vertices[b]).cross(Vector(solid.vertices[c]))) for a,b,c in solid.tris if min(a,b,c)>=start)>0
        for i,j in ((1,1),(1,5),(11,1),(11,5)):
            a=ang[i];r=top[i][j]+8;y=mid[i]+tall[i]*(2*j/(N-1)-1)
            taper(brass,[((r+h)*cos(a),y,300+(r+h)*sin(a),w) for h,w in ((-7,8),(3,7.6),(8,3.6))],7,1,0,0,anchor='jaw')
        # Two lines run from the spine over the trapezius to the heart.
        for j in range(2):
            taper((patina if j else brass)+(1,),[(58+j*30,2300-j*70,-262,15),(214+j*34,2482-j*40,-196,21),(318+j*26,2470-j*46,-30,21),
                (300+j*10,2392-j*46,140,20),(214,2280-j*52,276-j*6,18),(146,2170-j*44,316,14)],10,4,.05,0,anchor='chest')
        slab(iron,[(262,2092,310,20,12),(304,2164,322,58,18),(346,2232,288,70,18),(384,2296,204,46,14)],'chest')
        for p in ((282,2132,346),(334,2142,336),(320,2234,328),(388,2236,290)):bolt(p,'chest',11)
        for j in range(4):
            y=1610+j*170;z=-236-108*sin((y-1385)/96*.236)
            drum(iron if j%2 else brass,(-66,y,z-44),(66,y,z-44),42,'chest',14,1.14)
        # Forearm prosthesis. A cuff with claws grips the living upper arm.
        g=strap(dark,1858,612,-40,205,'arm1',40,13)
        for i in range(8):
            k=(i*36//8+2)%36;a=k*pi/18;r=g[k]
            taper(iron,[(612+(r+q)*cos(a),y,-40+(r+q)*sin(a),w,h) for y,q,w,h in ((1796,16,13,12),(1862,24,17,13),(1930,14,13,11),(1972,-14,3,3))],7,2,0,0,anchor='arm1')
        drum(dark,(512,1718,-36),(824,1718,-36),82,'elbow1',20,1.1);drum(brass,(818,1718,-36),(840,1718,-36),50,'elbow1',16,1.05)
        slab(iron,[(640,1700,184,48,14),(644,1640,230,74,18),(636,1508,334,72,18),(616,1382,418,54,16),(606,1330,444,38,10)],'elbow1')
        for j in range(3):taper(art,[(592,1618-j*58,280+j*48,6),(638,1618-j*58,282+j*48,9),(684,1618-j*58,280+j*48,6)],5,1,0,0,anchor='elbow1')
        piston((534,1690,116),(538,1366,406),25,'elbow1')
        # Load-bearing brace on the opposite leg, strapped over living muscle.
        S=-1
        drum(dark,(180,809,202),(468,809,202),100,'shin-1',20,1.1);drum(brass,(462,809,202),(484,809,202),62,'shin-1',16,1.05)
        piston((458,1190,90),(462,880,190),32,'thigh-1');piston((478,742,170),(440,250,-30),30,'shin-1')
        for y,x,z,cap,at in ((1120,246,78,265,'thigh-1'),(590,338,16,235,'shin-1'),(420,346,-50,215,'shin-1')):
            g=strap(dark,y,x,z,cap,at)
            k=1;a=k*pi/18;drum(iron,(x+(g[k]-4)*cos(a),y,z+(g[k]-4)*sin(a)),(x+(g[k]+24)*cos(a),y,z+(g[k]+24)*sin(a)),30,at,14,1.08)
        slab(iron,[(326,690,292,46,12),(334,560,236,64,18),(342,400,150,54,16),(340,250,98,36,10)],'shin-1')
        for p in ((300,640,286),(364,640,286),(342,330,144)):bolt(p,'shin-1',11)
        S=1
    if ghost:
        # The Oracle is kept alive by a surgeon's hardware: a halo screwed
        # into the skull, a retractor holding the chest open, a splinted
        # wing, serum canisters and collars along the bare spine.
        S=1
        O=(0,2716,196);hoop(dark,O,(0,.97,-.24),218,268,'skull',9,17,(28,332))
        for a in (52,96,140,218,262,308):
            r=radians(a);A=Vector((0,.97,-.24)).normalized();U=A.cross(Vector((0,1,0))).normalized();W=A.cross(U);d=U*cos(r)*218+W*sin(r)*268;p=Vector(O)
            taper(blade,[(*(p+d*1.17),9),(*(p+d*1.13),9),(*(p+d*1.12),5.5),(*(p+d*.62),5.5),(*(p+d*.5),1.5)],8,1,0,0,anchor='skull')
            drum(brass,p+d*.96,p+d*1.07,17,'skull',8,1.05)
        for S in (-1,1):
            taper(blade,[(148,2196,298,13,8),(160,2120,340,17,8),(158,2000,356,20,8),(150,1880,338,17,8),(140,1808,300,13,8)],10,3,0,0,anchor='chest',square=.8)
            for y in (2150,2060,1960,1860):taper(iron,[(152,y,346,10),(118,y-4,350,9),(96,y-12,322,7),(92,y-16,284,2)],7,2,0,0,anchor='chest')
        S=1
        taper(iron,[(-214,1822,346,15,10),(0,1806,372,16,10),(238,1822,342,15,10)],8,3,0,0,anchor='chest',square=.8)
        drum(brass,(186,1786,372),(186,1858,362),30,'chest',14,1.1);taper(dark,[(186,1822,372,9),(196,1820,452,8),(200,1820,470,15),(202,1820,484,4)],8,1,0,0,anchor='chest')
        # One wing is splinted: a spar bolted to the leading digit.
        S=-1
        wing=[(300,2150,-128),(516,2396,-170),(731,2650,-290),(872,2980,-448),(902,3270,-560)]
        taper(iron,[(*p,w,w*.6) for p,w in zip(wing,(34,30,25,19,7))],10,4,0,.01,anchor='wing-1',square=.7)
        for p,q,r in (((410,2272,-172),(446,2314,-184),104),((612,2508,-252),(642,2544,-268),84),((800,2806,-406),(812,2838,-420),58)):hoop(dark,[(a+b)/2 for a,b in zip(p,q)],[b-a for a,b in zip(p,q)],r,r*.8,'wing-1',8,20)
        piston((330,2046,-196),(664,2476,-250),24,'wing-1')
        for j in range(2):taper((patina if j else brass)+(1,),[(210,2160-j*40,-240,12),(330,2110-j*30,-270,15),(520,2330-j*40,-262,15),(700,2560-j*46,-330,12)],8,4,.05,0,anchor='wing-1')
        # Serum canisters strapped to the living upper arm.
        S=1
        for y,x,z in ((2006,511,-23),(1862,568,-29)):g=strap(dark,y,x,z,260,'arm1',17,9)
        for k in (33,1,5):
            a=k*pi/18;r=g[k%36]+30;u,v=cos(a)*r,sin(a)*r
            drum(iron,(498+u,2044,-20+v),(588+u,1812,-30+v),25,'arm1',12,1.12);taper(brass,[(494+u,2058,-20+v,12),(478+u,2110,-18+v,8),(430+u*.6,2150,-10+v,7),(396,2170,20,6)],7,2,0,0,anchor='arm1')
        for i in range(1,9,2):
            x=41*sin(i*.41);y=1173-i*91;z=-64-i*31;w=123-8*i
            hoop(iron if i%4==1 else dark,(x,y+38,z+12),(0,.95,.31),w*1.10,w*1.02,'spine',11,24)
            for a in (40,140,220,320):
                r=radians(a);taper(brass,[(x+cos(r)*w*1.0,y+38,z+12+sin(r)*w*1.0,11),(x+cos(r)*w*1.3,y+38,z+12+sin(r)*w*1.26,9),(x+cos(r)*w*1.36,y+38,z+12+sin(r)*w*1.32,4)],7,1,0,0,anchor='spine')
        for j in (-1,1):taper((patina if j>0 else brass)+(1,),[(j*96,1240,-150,13),(j*104+16,1090,-196,17),(j*92+34,900,-250,17),(j*70+40,700,-318,15),(j*46+26,520,-372,11)],8,4,.05,0,anchor='spine')
        for S in (-1,1):
            for j in range(3):
                x=47+j*23;h=2724+j*24;z=457-j*24
                taper(rgb(0xffa08c,4),[(x,h-11,z+20,1),(x,h,z+25,5,3.4),(x,h+10,z+17,1)],6,1,0,0,anchor='skull')
    if giant:
        # Light bleeds from the Warden's eyes: a streak climbs back over
        # each brow and breaks into fading dashes.
        for S in (-1,1):
            trail=[Vector(p) for p in ((90,2652,424),(122,2676,448),(162,2722,446),(200,2782,416),(230,2846,358),(250,2912,276))]
            def along(t):
                t*=len(trail)-1;i=min(int(t),len(trail)-2);return trail[i].lerp(trail[i+1],t-i)
            taper(art,[(*along(t),w) for t,w in ((0,2.5),(.07,6.2),(.18,5.2),(.32,3.9),(.47,.8))],4,1,0,0,anchor='skull')
            for lo,hi,w,tone in ((.52,.65,4,0xc93006),(.71,.81,3.4,0x942105),(.88,.95,2.7,0x631404)):
                taper(rgb(tone,4),[(*along(lo),1),(*along((lo+hi)/2),w),(*along(hi),1)],3,1,0,0,anchor='skull')
            low=Vector((16,-12,-6))
            taper(rgb(0xd03206,4),[(*(along(t)+low*k),w) for t,k,w in ((.03,.3,1.5),(.10,1,3.2),(.21,1.5,2.7),(.33,1.9,.8))],3,1,0,0,anchor='skull')
            taper(rgb(0x7a1a04,4),[(*(along(t)+low*2),w) for t,w in ((.38,1),(.44,3.4),(.51,1))],3,1,0,0,anchor='skull')
        # The Warden was rebuilt as siege machinery: cradled cannons, a
        # yoke, an iron chin, one plated shoulder and a hydraulic leg.
        for S in (-1,1):
            at='graft'+('1' if S>0 else '-1');rings=[((745,1511,420),188,27),((768,1562,262),206,22),((771,1622,84),194,22)][:3 if S>0 else 2]
            for (x,y,z),r,w in rings:hoop(dark if w<25 else iron,(x,y,z),(-.08,-.33,.94) if w<25 else (0,-.03,1),r,r*.97,at,13,w,n=30)
            for a in ((35,125,215,305) if S>0 else (80,)):
                r=radians(a);u,v=cos(r),sin(r);taper(iron,[(x+u*q*1.02,y+v*q,z,17,13) for (x,y,z),q,_ in rings],8,3,0,0,anchor=at,square=.75)
        S=1
        piston((640,1880,-120),(786,1786,60),34,'graft1')
        hoop(iron,(0,2356,10),(0,.93,.36),432,352,'chest',26,46,(-24,204),44)
        for a in (-190,-150,-90,-30,10):
            r=radians(a);A=Vector((0,.93,.36)).normalized();U=A.cross(Vector((0,1,0))).normalized();W=A.cross(U);d=U*cos(r)*432+W*sin(r)*352;p=Vector((0,2356,10));taper(brass,[(*(p+d),24),(*(p+d*1.13),22),(*(p+d*1.17),9)],8,1,0,0,anchor='chest')
        armour(iron,(0,2412,250),[[(sin(radians(a)),e,cos(radians(a))) for e in (-.42,-.26,-.1,.05,.18)] for a in range(-66,67,12)],'jaw',11)
        S=-1
        for lo,hi in ((-24,22),(28,66)):
            armour(iron if lo<0 else dark,(430,2190,-10),[[(.96*cos(radians(e)),sin(radians(e)),.96*cos(radians(e))*math.tan(radians(a))) for e in [lo+(hi-lo)*k/5 for k in range(6)]] for a in range(-46,47,13)],'arm-1',20,('arm-1','chest'))
        S=1
        for e,q in ((158,1),(492,-1)):drum(iron,(e-20,809,202),(e+20,809,202),118,'shin1',20,1.08)
        piston((520,1216,40),(520,872,196),42,'thigh1');piston((516,742,176),(476,236,-40),40,'shin1');piston((300,640,-250),(320,214,-190),34,'shin1')
        for y,x,z,cap,at in ((1130,238,60,330,'thigh1'),(590,338,16,290,'shin1'),(400,346,-50,280,'shin1')):strap(dark,y,x,z,cap,at,36,13)
        armour(iron,(330,540,0),[[(sin(radians(a)),e,cos(radians(a))) for e in (-.95,-.6,-.28,0,.3,.62)] for a in range(-48,49,16)],'shin1',18)
    S=1
    # All sculpted components use one rig and pose space with continuous
    # two-joint deformation for muscles and rigid weights for bony projections.
    collection=bpy.data.collections.new(label)
    scene.collection.children.link(collection)
    arm=bpy.data.armatures.new(label+' anatomy')
    rig=bpy.data.objects.new(label+' rig',arm)
    collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(parent,pos) in bones.items():
        j=arm.edit_bones.new(name);j.head=blender(pos)
        targets=[p for n,(pn,p) in bones.items() if pn==name and n not in ('heart','viscera')]
        if targets:
            j.tail=blender(targets[0])
        elif name=='jaw':j.tail=blender((0,2425,436))
        else:j.tail=j.head+Vector((0,-.043,-.113))
        if parent:j.parent=arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.location.x=offset*3.85
    arm.display_type='STICK'
    keys=list(bones)
    adj={key:[] for key in keys}
    for key,(parent,p) in bones.items():
        if parent and key not in ('heart','graft1','graft-1','viscera','wing-1','wing1'):
            d=.214 if key.startswith('arm') else .102 if key.startswith('hand') or key.startswith('claws') else .157
            point=Vector(blender(p))
            adj[key].append((parent,point,d));adj[parent].append((key,point,d))
    # Ravager soft tissue blends across the plane that bisects each hinge.
    # Neighbouring muscles share the same weight whatever their depth, where
    # a radial falloff left the surface of a thick limb almost rigid.
    def across(p,pivot,axis,band):
        return soft(.5+sum((a-b*.001)*c for a,b,c in zip(p,pivot,axis))/(2*band))
    girdle=lambda p:across(p,(455,2240,-12),(.9,-.42,0),.15 if giant else .11 if ghost else .09)
    def hinge(name,p):
        part=name.rstrip('-1');q=name[len(part):]
        x,back,y=p;s=1 if x>0 else -1;p=(abs(x),y,-back)
        if part in ('arm','elbow','hand'):
            bend=across(p,(626,1718,-36),(.18,-.92,.36),.085)
            if part!='hand' and bend<1:
                if part=='elbow' or bend>0:return 'arm'+q,'elbow'+q,bend
                return 'arm'+q,'chest',1-girdle(p)
            return 'elbow'+q,'hand'+q,across(p,(598,1288,374),(.03,-.9,.44),.06)
        if part in ('thigh','shin','paw'):
            bend=across(p,(297,809,202),(.139,-.988,.073),.095)
            if part=='thigh' and bend==0 or part=='paw':return None
            if bend<1:return 'thigh'+q,'shin'+q,bend
            return 'shin'+q,'paw'+q,across(p,(337,134,-43),(.03,-.93,.33),.05)
        if name=='chest':
            if y>2.38 and abs(x)<.21:return 'chest','skull',.82*soft((y-2.4)/.2)
            w=girdle(p)*soft((y-1.95)/.14)
            if w>0:return 'chest','arm'+str(s),w
    def mesh(data,hot):
        geom=bpy.data.meshes.new(label+(' • luminous organs' if hot else ' • musculature'))
        # Sculpt erosion, asymmetry and species-specific craniometrics
        # before the first decimation. Keep bone pivots and tendon insertions
        # continuous by evaluating the deformation in shared rest space.
        loc=np.array(data.vertices)
        face=np.array([name in ('skull','jaw') for name in data.bones])
        if giant:
            loc[face,0]*=1.08
            loc[face,2]=2.61+(loc[face,2]-2.61)*.92
            loc[face,1]=.96*loc[face,1]-.053
        elif ghost:
            loc[face,0]*=.88
            loc[face,2]=2.61+(loc[face,2]-2.61)*1.16
            loc[face,1]+=np.clip(loc[face,2]-2.71,0,.5)*.33
        else:
            # A hunting profile, lower forehead and sloping nasal bridge.
            loc[face,0]*=.9
            loc[face,2]=2.61+(loc[face,2]-2.61)*.93
            loc[face,1]-=.018+np.clip(2.65-loc[face,2],0,.14)*.38
        # Starve the limbs around their bones and hollow the belly.
        owner=np.array(data.bones)
        lean={'reaper':(.80,.80,.84,.80,.80),'seer':(.70,.70,1,1,.70),'titan':(.92,.96,.9,.9,.9)}[kind]
        for q,A,B,k in (('arm',(418,2240,-12),(626,1718,-36),lean[0]),('elbow',(626,1718,-36),(598,1288,374),lean[1]),
                ('thigh',(181,1317,-79),(297,809,202),lean[2]),('shin',(297,809,202),(337,134,-43),lean[3])):
            for S in (-1,1):
                m=owner==q+str(S)
                if not m.any():continue
                a=np.array(blender((A[0]*S,A[1],A[2])));b=np.array(blender((B[0]*S,B[1],B[2])));d=b-a
                t=np.clip((loc[m]-a)@d/(d@d),0,1);axis=a+t[:,None]*d;g=1-(1-k)*ramp(np.minimum(t,1-t),0,.3)
                loc[m]=axis+(loc[m]-axis)*g[:,None]
        if kind!='seer':
            # The grin becomes a dragging maw: corners sink, cheeks cave in.
            maw=np.isin(owner,('skull','jaw'))*ramp(loc[:,1],-.24,-.33)*ramp(loc[:,2],2.30,2.36)*(1-ramp(loc[:,2],2.52,2.60))
            loc[:,2]-=maw*.062*np.clip((abs(loc[:,0])-.018)/.105,0,1.25)**1.5
            jawline=(owner=='jaw')*ramp(loc[:,1],-.20,-.36);loc[:,2]-=.020*jawline
        belly=np.isin(owner,('hips','chest','viscera'));hollow=ramp(loc[:,2],1.30,1.50)*(1-ramp(loc[:,2],1.62,1.86))*belly
        loc[:,0]*=1-(1-lean[4])*hollow
        loc[:,1]*=np.where(loc[:,1]<0,1-1.5*(1-lean[4])*hollow,1)
        x,z,y=loc.T
        # The heel and toes contact the floor in bind pose.
        if not ghost:
            loc[:,2]=np.maximum(.002,y)
        # Profile the sternum, collar and nuchal crest by species.
        if ghost:
            where=np.clip((y-1.37)*1.9,0,1)*np.clip((2.56-y)*7,0,1)*np.clip((.56-abs(x))*4,0,1)
            x*=1.-.16*where
        if giant:
            bulk=np.clip((y-1.26)*2,0,1)*np.clip((2.53-y)*5,0,1)*np.clip((.84-abs(x))*3,0,1)
            x*=1.+.076*bulk
            z+=.053*bulk*np.clip(3*z,0,1)
        # Bands of calcified scar tissue, incomplete hide and blanching
        # between vessels, all independent of UV orientation.
        sin=np.sin;cos=np.cos
        mottling=sin(37*x+9*z+15*y)*cos(32*y-14*z+7*x)
        erosion=cos(82*x-43*z)*sin(48*y+26*z+3*mottling)
        dots=sin(243*x-89*z)*cos(183*y+81*z)
        damage=mottling*.56+erosion*.33+dots*.16
        intensity=np.where(face,.36,1.)
        loc[:,0]+=(.007*mottling+.005*erosion+.0017*dots)*intensity
        loc[:,1]+=(.006*erosion-.007*mottling+.0026*dots)*intensity
        loc[:,2]+=(.006*damage+.0019*dots)*intensity
        data.vertices=loc.tolist()
        if not hot:
            hue=np.array(data.color)
            warp=sin(19*x-17*z+11*y)*sin(y*14+11*x)
            swatch=np.array(data.uv)
            red=(swatch[:,0]<.5)&(swatch[:,1]<.5)
            exposed=np.clip((.3*warp+.33*damage+sin(x*9-y*5-z*7)*.41+.2)*1.75,0,1)*red
            aged=np.array([.74,.76,.72]) if giant else np.array([.89,.92,1.0]) if ghost else np.array([.84,.75,.72])
            hue[:,:3]*=aged*(1+.19*damage+.082*warp)[:,None]
            hue[:,:3]*=1+exposed[:,None]*[-.18,.36,.59]
            if reaper:
                # Forge soot climbs from the working limbs and leaves the trunk
                # warm, so the furnace heart stays the brightest read.
                soot=np.clip((1.25-y)/1.05,0,1)*.42+np.clip((abs(x)-.5)*4,0,1)*np.clip((1.95-y)*2,0,1)*.3
                soot=np.clip(soot,0,.5)*red
                hue[:,:3]*=1-soot[:,None]*[1.,.72,.62]
            # Bone material under iron deposits and singed keratin on limbs.
            hue[:,:3]+=np.clip((damage-.18)*.81,0,.3)[:,None]*[.12,.076,.049]
            if data.graft is not None:
                metal=(swatch[:,0]<.5)&(swatch[:,1]>=.5)
                rust=np.clip(mottling*.6+erosion*.5+.4*sin(11*y-7*x)-.12,0,.7)*metal
                hue[:,:3]=hue[:,:3]*(1-rust[:,None])+rust[:,None]*np.array([.36,.18,.10])
                # Living tissue reacts to each graft: burnt contact, then a swollen halo.
                kd=KDTree(len(loc)-data.graft)
                for i in range(data.graft,len(loc)):kd.insert(loc[i],i)
                kd.balance()
                for i in np.nonzero(red[:data.graft])[0]:
                    d=kd.find(loc[i])[2]
                    if d<.075:
                        burn=soft(1-d/.026);swell=soft(1-abs(d-.036)/.038)*.62
                        hue[i,:3]=hue[i,:3]*(1-swell)+np.array([.72,.20,.17])*swell
                        hue[i,:3]=hue[i,:3]*(1-burn*.85)+np.array([.11,.05,.05])*burn*.85
            data.color=np.clip(hue,0,1).tolist()
        pairs=[]
        for i,(name,p,uv) in enumerate(zip(data.bones,data.vertices,data.uv)):
            a=Vector(p);x,negz,y=p
            other=None;w=0
            if (uv[0]<.5 and uv[1]<.5 or i in data.flex) and not hot:
                for neighbor,point,d in adj[name]:
                    weight=.48*soft(1-(a-point).length/d)
                    if weight>w:other=neighbor;w=weight
                if name=='skull' and y<2.517 and negz<-.337:
                    other='jaw';w=.99*soft((2.517-y)/.099)
                if name=='chest' and y<1.479:
                    other='hips';w=max(w,.52*soft((1.48-y)/.124))
                if name=='viscera' and y>1.525:other='chest';w=soft((y-1.525)/.151)
                if name not in ('graft1','graft-1'):
                    pair=hinge(name,p)
                    if pair:name,other,w=pair
            if i in data.bridge:other,w=data.bridge[i]
            if name.startswith('graft') and y>1.69 and negz>-.024:
                other=name.replace('graft','arm');w=soft((y-1.69)/.291)
            pairs.append((name,other or name,w))
        slot=np.array(data.uv)
        if hot:mass=pairs;tri=data.tris;where=data.vertices;ink=data.color;chart=data.uv
        else:where,tri,ink,chart,mass=hide_over(data,loc,np.array(data.color),slot,pairs,keys)
        geom.from_pydata(where if hot else where.tolist(),[],tri if hot else tri.tolist());geom.update()
        assert not geom.validate()
        obj=bpy.data.objects.new(geom.name,geom)
        collection.objects.link(obj)
        obj.parent=rig
        geom.materials.append(bright if hot else wet)
        geom.polygons.foreach_set('use_smooth',np.ones(len(geom.polygons),dtype=bool))
        groups={n:obj.vertex_groups.new(name=n) for n in keys}
        split=defaultdict(list)
        for i,(name,other,w) in enumerate(mass):
            q=round(w*255)
            if q<255:split[name,255-q].append(i)
            if q>0:split[other,q].append(i)
        for (name,q),ids in split.items():groups[name].add(ids,q/255,'REPLACE')
        attr=geom.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
        attr.data.foreach_set('color_srgb',np.array(ink,dtype='f').ravel())
        uv=geom.attributes.new(name='Swatch',type='FLOAT_VECTOR',domain='POINT')
        uv.data.foreach_set('vector',np.column_stack((chart,np.zeros(len(chart)))).astype('f').ravel())
        return obj
    def blend(W,e):
        # The engine keeps two bones per point. Alternate smoothing and pruning
        # so no third bone is dropped abruptly between neighbours.
        if reaper:return relax(W,e,14)
        for times in ((60,26,12,6) if giant else (34,16,8,5)):
            W=relax(W,e,times);third=np.sort(W,axis=1)[:,-3][:,None];W=np.maximum(0,W-third);W/=np.maximum(1e-9,W.sum(1))[:,None]
        return W
    def hide_over(data,loc,hue,uv,pairs,keys):
        """Fuse the sculpted muscle into one torn hide and weather the hard parts.
        Tubes of tissue become a dense skin (voxel remesh). Pigment, atlas
        coordinates, fibre direction and weights come from the nearest tube."""
        tri=np.array(data.tris);wide=np.array(data.wide);flow=np.array(data.flow);owner=np.array(data.bones)
        order=list(bones);index={n:i for i,n in enumerate(order)};nb=len(order)
        mass=np.zeros((len(loc),nb),'f')
        for i,(a,b,w) in enumerate(pairs):mass[i,index[a]]+=1-w;mass[i,index[b]]+=w
        count=np.arange(len(loc));flex=np.isin(count,list(data.flex)) if data.flex else np.zeros(len(loc),bool)
        machine=count>=data.graft if data.graft is not None else np.zeros(len(loc),bool)
        red=(uv[:,0]<.5)&(uv[:,1]<.5)&~flex&~machine
        def group(n):
            if n=='heart':return None
            if n in ('jaw','viscera','tail'):return n
            if n.startswith(('hand','claws')):return 'hand'+n[-2:].lstrip('sd')
            if n.startswith(('wing','graft')):return n
            return 'body'
        tag=np.array(['' if n=='viscera' else group(n) or '' for n in owner]);flesh=red&(wide>5.5)&(tag!='')
        P=palette[kind];out=[];skins=[]
        for g in sorted(set(tag[flesh])):
            keep=flesh&(tag==g);t=tri[keep[tri].all(1)];used=np.unique(t);remap=np.zeros(len(loc),int);remap[used]=np.arange(len(used));t=remap[t]
            src=loc[used];tmp=bpy.data.meshes.new('raw');tmp.from_pydata(src.tolist(),[],t.tolist());ob=bpy.data.objects.new('raw',tmp);collection.objects.link(ob)
            m=ob.modifiers.new('hide','REMESH');m.mode='VOXEL';m.voxel_size={'body':.0066,'jaw':.0048,'viscera':.0052}.get(g,.0046)
            ev=ob.evaluated_get(bpy.context.evaluated_depsgraph_get());me=ev.to_mesh();n=len(me.vertices);p=np.empty(3*n,'f');me.vertices.foreach_get('co',p);p=p.reshape(-1,3).astype('d')
            me.calc_loop_triangles();q=np.empty(3*len(me.loop_triangles),'i');me.loop_triangles.foreach_get('vertices',q);q=q.reshape(-1,3).astype(int);ev.to_mesh_clear();bpy.data.objects.remove(ob);bpy.data.meshes.remove(tmp)
            tree=BVHTree.FromPolygons(src.tolist(),t.tolist(),all_triangles=True);hit=[tree.find_nearest(v) for v in p.tolist()]
            f=np.array([h[2] for h in hit]);near=np.array([h[0] for h in hit]);A,B,C=(src[t[f,k]] for k in range(3))
            v0,v1,v2=B-A,C-A,near-A;d00=(v0*v0).sum(1);d01=(v0*v1).sum(1);d11=(v1*v1).sum(1);d20=(v2*v0).sum(1);d21=(v2*v1).sum(1);den=np.maximum(1e-14,d00*d11-d01*d01)
            bv=np.clip((d11*d20-d01*d21)/den,0,1);bw=np.clip((d00*d21-d01*d20)/den,0,1-bv);bary=np.stack([1-bv-bw,bv,bw],1)
            take=lambda x:sum(x[used[t[f,k]]]*bary[:,k,None] for k in range(3))
            e=edges_of(q);base=relax(take(hue[:,:3]),e,5);W=blend(take(mass),e);T=take(flow);T/=np.maximum(1e-9,np.linalg.norm(T,axis=1))[:,None];chart=take(uv)
            p=relax(p,e,2 if g=='viscera' else 5);skins.append([g,p,q,e,base,W,T,chart])
        hard=~flesh;t=tri[hard[tri].all(1)];used=np.unique(t);remap=np.zeros(len(loc),int);remap[used]=np.arange(len(used));t=remap[t]
        hp=loc[used];hs=uv[used];hm=machine[used];hr=red[used]|flex[used];hw=mass[used];hc=hue[used,:3];ht=flow[used]
        thick=wide[used]>9
        big=thick[t].all(1);fine,(hp2,hs2,hw2,hc2,ht2),_=refine(t[big],[hp,hs,hw,hc,ht]);n2=len(hp2);grow=lambda x:np.concatenate([x,x[_]])
        hm,hr,thick=grow(hm),grow(hr),grow(thick);hp,hs,hw,hc,ht=hp2,hs2,hw2,hc2,ht2;t=np.concatenate([fine,t[~big]])
        slot=(hs[:,0]>=.5)*1+(hs[:,1]>=.5)*2
        kd=KDTree(len(hp));
        for i,v in enumerate(hp.tolist()):kd.insert(v,i)
        kd.balance()
        sd={'reaper':3,'seer':11,'titan':23}[kind];gut=tint(0x4a1a1c)
        for g,p,q,e,base,W,T,chart in skins:
            nor=facing(p,q);x,z,y=p.T;along=(p*T).sum(1)[:,None]*T;across=p-along
            near=[kd.find(v) for v in p.tolist()];gap=np.array([n[2] for n in near]);metal=hm[np.array([n[1] for n in near])]
            lump=fbm(p/.12,sd,2);field=fbm(p/.27,sd+4,3)+.32*perlin(p/.052,sd+9)
            bias=P['bias']+.20*ramp(y,1.35,1.5)*(1-ramp(y,1.75,2.0))*(z<0)-.16*ramp(y,2.5,2.6)+(.12 if g=='jaw' else 0)
            torn=ramp(field+bias,.05,.15);lip=np.exp(-((field+bias-.045)/.045)**2)
            if g=='viscera':torn=np.ones(len(p));lip=np.zeros(len(p))
            fibre=1-2*np.abs(perlin(across/.021+along/.17,sd+2));fold=1-2*np.abs(perlin(along/.024+across/.13,sd+7));crease=perlin(p/.019,sd+6)
            F,rnd=cells(p/.075,sd);sore=(rnd>.72)*(1-torn);pit=sore*ramp(1-F/.30,0,1);rim=sore*np.exp(-((F-.33)/.07)**2)
            crust=ramp(1-gap/.016,0,1);swell=np.exp(-((gap-.017)/.010)**2);heat=np.exp(-(gap/.05)**2)*metal
            wet=g=='viscera'
            d=(.0055*lump+(1-torn)*(.0026*fold+.0012*crease)+torn*(-.0065+.0052*fibre)+.0040*lip-.0095*pit+.0034*rim+.0042*swell-.003*crust) if not wet else .003*crease+.004*lump
            if g.startswith(('hand','jaw')):d*=.55
            d*=1-.5*ramp(y,2.5,2.62)*(g=='body')
            p=p+nor*d[:,None];rel=d-relax(d[:,None],e,10)[:,0];cav=np.clip(rel/.0028,-1,1)
            mix=lambda a,b,k:a*(1-k[:,None])+b*k[:,None]
            skin=mix(tint(P['skin'][0]),tint(P['skin'][1]),ramp(fbm(p/.19,sd+12),-.35,.4));skin=mix(skin,tint(P['skin'][2]),ramp(fbm(p/.11,sd+15),.05,.5)*.8)
            vein=ramp(1-np.abs(perlin(p/.085+.35*perlin(p/.04,3)[:,None],sd+20))/.075,0,1);skin=mix(skin,tint(P['vein']),vein*.6)
            meat=mix(tint(P['meat'][0]),tint(P['meat'][1]),ramp(fibre,-.7,.8));meat=mix(meat,tint(P['fat']),ramp(perlin(across/.03+along/.2,sd+25),.35,.75)*.45)
            if wet:meat=mix(gut,tint(P['meat'][0]),ramp(lump,-.3,.4))
            c=mix(skin,meat,torn);c=c*.86+base*.14
            c=mix(c,tint(0x1a0808),lip*torn*.75);c=mix(c,tint(P['fat']),lip*(1-torn)*.35)
            c=mix(c,tint(0x12060a),pit*.9);c=mix(c,tint(P['pus']),rim*.55);c=mix(c,tint(0x6b1a14),heat*.55);c=mix(c,tint(0x120807),crust*.88)
            drip=ramp(perlin(np.stack([x/.03,z/.03,y/.33],1),sd+30),.12,.5)*ramp(y,.9,1.5);c=mix(c,tint(0x1c0909),drip*.5)
            c=c*(1+.42*np.where(cav>0,cav*.75,cav*1.25))[:,None]*(1-.55*(1-ramp(y,.02,.75))*(g=='body'))[:,None]
            out.append((p,q,np.clip(c,0,1),chart,W))
        # Hard parts: chipped, stained at the root and worn pale on the edges.
        nor=facing(hp,t);e=edges_of(t);along=(hp*ht).sum(1)[:,None]*ht;across=hp-along
        solidity=thick&~hr;chip=np.minimum(0,perlin(hp/.03,sd+40)+.1);groove=-np.abs(perlin(across/.014+along/.12,sd+41));F,rnd=cells(hp/.045,sd+42);bite=(rnd>.8)*ramp(1-F/.4,0,1)
        d=np.where(solidity,np.where(hm,.0016*chip-.0022*bite,(.0085*chip+.0058*groove-.0105*bite+.0060*fbm(hp/.055,sd+44,2))),0);hp=hp+nor*d[:,None]
        rel=d-relax(d[:,None],e,4)[:,0];cav=np.clip(rel/.0022,-1,1)
        sk=np.concatenate([o[0] for o in out]);sq=[];o0=0
        for o in out:sq.append(o[1]+o0);o0+=len(o[0])
        sq=np.concatenate(sq);tree=BVHTree.FromPolygons(sk.tolist(),sq.tolist(),all_triangles=True)
        deep=np.zeros(len(hp))
        for i,v in enumerate(hp.tolist()):
            a,n,_f,r=tree.find_nearest(v);deep[i]=r if (Vector(v)-a).dot(n)>0 else -r
        grey=hc.mean(1)[:,None];bonec=mix(tint(P['bone'][0]),tint(P['bone'][1]),ramp(fbm(hp/.09,sd+50),-.3,.4));hornc=mix(tint(P['horn'][0]),tint(P['horn'][1]),ramp(fbm(hp/.07,sd+51),-.2,.5))
        c=hc.copy();c[slot==1]=(bonec*.75+.25*hc*.6)[slot==1];c[slot==3]=(hornc*.8+.2*hc*.5)[slot==3];c[slot==2]=np.where(hm[:,None],hc*.62+grey*.30+.05,hc*.58+.25*grey)[slot==2];c[hr]=(hc*.42)[hr]
        root=1-ramp(deep,-.004,.020);c=np.where((slot%2==1)[:,None],mix(c,tint(0x1d0c0a),root*.72),mix(c,tint(0x170b09),root*np.where(hm,.22,.5)))
        gutted=hr&(hw[:,index['viscera']]>.5);bowel=mix(tint(P['gut'][0]),tint(P['gut'][1]),ramp(fbm(hp/.05,sd+60),-.3,.35));c[gutted]=(bowel*(.75+.25*ramp(perlin(hp/.012,sd+61),-.3,.4))[:,None])[gutted]
        stain=ramp(fbm(hp/.05,sd+55),.05,.5)*np.where(hm,.42,.6)*(~hr);c=mix(c,tint(0x24110c),stain);c=mix(c,tint(0x0d0706),bite*.8*solidity)
        c*=(1+.5*np.where(cav>0,cav,cav*.9)*solidity)[:,None]
        hidden=deep<-.010;t=t[~hidden[t].all(1)];used=np.unique(t);remap=np.zeros(len(hp),int);remap[used]=np.arange(len(used))
        hs=hs.copy();hs[(slot==3)&~hm,1]-=.5
        out.append((hp[used],remap[t],np.clip(c[used],0,1),hs[used],hw[used]))
        V=np.concatenate([o[0] for o in out]);C=np.concatenate([o[2] for o in out]);U=np.concatenate([o[3] for o in out]);M=np.concatenate([o[4] for o in out]);n=0;Q=[]
        for o in out:Q.append(o[1]+n);n+=len(o[0])
        if kind!='seer':V[:,2]=np.maximum(.002,V[:,2])
        first=M.argmax(1);w1=M[np.arange(n),first];M[np.arange(n),first]=0;second=M.argmax(1);w2=M[np.arange(n),second];w=w2/np.maximum(1e-9,w1+w2);w[w<.012]=0
        print(label,'fused hide',sum(len(o[1]) for o in skins),'hard parts',len(used),flush=True)
        return V,np.concatenate(Q),np.column_stack([C,np.ones(n)]),U,[(order[a],order[b],float(k)) for a,b,k in zip(first,second,w)]
    palette={
      'reaper':dict(skin=(0xa08f80,0x6d5b54,0x5c4256),vein=0x3f2539,meat=(0x4c0f0e,0xa83a2a),fat=0xb49a70,pus=0xa8924e,bone=(0xc9b999,0x8d7859),horn=(0x3b312e,0x6f5f52),bias=-.02,gut=(0x93564a,0x5a2630)),
      'seer':dict(skin=(0xb3b0ac,0x7c7a80,0x57485c),vein=0x352b45,meat=(0x3d0f16,0x86302f),fat=0xb5a797,pus=0x9c965f,bone=(0xd6cbb6,0x978976),horn=(0x34303c,0x68616a),bias=-.10,gut=(0x8f6470,0x4e2440)),
      'titan':dict(skin=(0x8b8075,0x4e4542,0x40333a),vein=0x33242a,meat=(0x43100c,0x9c3c22),fat=0xa78558,pus=0xa3864a,bone=(0xb5a07b,0x776245),horn=(0x322b29,0x665848),bias=.02,gut=(0x7d4a3a,0x4a1f22))}
    def simplify(obj,count):
        bpy.context.view_layer.objects.active=obj
        ratio=count/len(obj.data.polygons)
        if ratio<.99:
            d=obj.modifiers.new('Preserve outline','DECIMATE')
            d.ratio=ratio; d.use_collapse_triangulate=True
            bpy.ops.object.modifier_apply(modifier=d.name)
        return obj
    def expose(obj,limit):
        # Overlapping muscles bury much of the sculpt. Drop closed pieces whose
        # visible area is below a limit so distant levels spend triangles on
        # the silhouette. Whole pieces only, an open edge would crack.
        g=obj.data;bm=bmesh.new();bm.from_mesh(g);bm.verts.ensure_lookup_table()
        bvh=BVHTree.FromBMesh(bm);seen=set();gone=[];count=0
        rays=[Vector((sin(2.4*i)*math.sqrt(1-h*h),cos(2.4*i)*math.sqrt(1-h*h),h)) for i in range(16) for h in [1-2*(i+.5)/16]]
        def visible(f):
            p=f.calc_center_median()+f.normal*.002
            return any(f.normal.dot(d)>.05 and bvh.ray_cast(p,d,6)[0] is None for d in rays)
        for v in bm.verts:
            if v in seen:continue
            seen.add(v);piece=[v];faces={}
            for u in piece:
                for f in u.link_faces:
                    faces[f]=None
                    for t in f.verts:
                        if t not in seen:seen.add(t);piece.append(t)
            area=0
            for f in faces:
                if visible(f):
                    area+=f.calc_area()
                    if area>limit:break
            if area<=limit:gone.extend(piece);count+=1
        print(label,'buried pieces removed',count,flush=True)
        bmesh.ops.delete(bm,geom=gone,context='VERTS');bm.to_mesh(g);bm.free();g.update()
        return obj
    def finish(obj):
        mod=obj.modifiers.new('Anatomy','ARMATURE');mod.object=rig
    def occlusion(obj):
        # Short-range occlusion bake into the matte pigment layer. Sampling
        # size approximates a cheek tendon's width, small enough that a
        # moving hand does not bake a silhouette across the abdomen.
        # Eye centres after the craniometric deformation, in metres.
        eye={'reaper':[(.061,-.448,2.640)],'seer':[(.060,-.430,2.647),(.041,-.448,2.742),(.062,-.420,2.770),(.082,-.392,2.798)],'titan':[(.073,-.466,2.639)]}[kind]
        gaze=[Vector((s*x,y,z)) for x,y,z in eye for s in (-1,1)]
        g=obj.data;n=len(g.vertices)
        xyz=np.empty((n,3),'f');g.vertices.foreach_get('co',xyz.ravel())
        norm=np.empty((n,3),'f');g.vertices.foreach_get('normal',norm.ravel())
        c=np.empty((n,4),'f');g.color_attributes['Pigment'].data.foreach_get('color_srgb',c.ravel())
        tri=np.empty((len(g.polygons),3),'i');g.polygons.foreach_get('vertices',tri.ravel())
        bvh=BVHTree.FromPolygons(xyz.tolist(),tri.tolist(),all_triangles=True)
        rays=[Vector((sin(2.4*i)*math.sqrt(1-h*h),cos(2.4*i)*math.sqrt(1-h*h),h)) for i in range(8) for h in [1-2*(i+.5)/8]]
        for i in range(n):
            normal=Vector(norm[i]);p=Vector(xyz[i])+normal*.001
            total=0.
            for d in rays:
                a=normal.dot(d)
                if a<.12:continue
                hit=bvh.ray_cast(p,d,.092)[3]
                if hit is not None:total+=a*(1-hit/.092)
            x,y,z=xyz[i]
            warm=max(0,1-math.hypot(x,z-1.996,y+.34)/.372)**2
            c[i,:3]*=.30+.80*exp(-1.0*total)
            for e in gaze:
                ray=e-Vector(xyz[i]);near=max(0,1-ray.length/.085)
                if near>0:c[i,:3]+=np.array([.72,.17,.035] if not ghost else [.62,.06,.09])*near*near*max(0,.35+.65*normal.dot(ray.normalized()))
            if warm>0:c[i,:3]+=[84/255*warm,17/255*warm,3/255*warm]
        g.color_attributes['Pigment'].data.foreach_set('color_srgb',c.ravel())
    def pack(obj):
        g=obj.data;n=len(g.vertices)
        print(label,n,'points',len(g.polygons),'triangles',flush=True)
        assert n<65536
        xyz=np.empty((n,3),'f');g.vertices.foreach_get('co',xyz.ravel())
        tint=np.empty((n,4),'f');g.color_attributes['Pigment'].data.foreach_get('color_srgb',tint.ravel())
        uv=np.empty((n,3),'f');g.attributes['Swatch'].data.foreach_get('vector',uv.ravel())
        tri=np.empty((len(g.polygons),3),'i');g.polygons.foreach_get('vertices',tri.ravel())
        joints=np.zeros((n,3),'u1')
        for i,v in enumerate(g.vertices):
            top=sorted(((s.weight,s.group) for s in v.groups),reverse=True)
            if not top:raise ValueError('Missing bone assignment')
            joints[i,0]=top[0][1]
            if len(top)>1:
                joints[i,1]=top[1][1]
                joints[i,2]=round(255*top[1][0]/max(.0001,top[0][0]+top[1][0]))
        assert np.isfinite(xyz).all() and np.isfinite(uv).all() and tri.max()<n
        return [encode(np.rint(xyz[:,[0,2,1]]*[8000,8000,-8000]).astype('<i2')),
                encode(np.rint(255*tint[:,:3]).astype('u1')),
                encode(np.rint(uv[:,:2]*65535).astype('<u2')),
                encode(joints),encode(tri.astype('<u2'))]
    print(label,'before processing',len(solid.tris),len(emission.tris),flush=True)
    main=simplify(mesh(solid,False),94600)
    occlusion(main)
    far=main.copy();far.data=main.data.copy();collection.objects.link(far)
    low=simplify(expose(far,.0008) if reaper else far,24300)
    backup=low.copy();backup.data=low.data.copy();collection.objects.link(backup)
    distant=simplify(expose(backup,.0036) if reaper else backup,7500)
    hot=mesh(emission,True)
    if reaper:hot=simplify(hot,2150)
    for ob in [main,low,distant,hot]:finish(ob)
    for ob,term in [(low,' • mid'),(distant,' • far')]:
        ob.name=main.name+term
        ob.hide_render=True;ob.hide_set(True)
    return {'bones':[[n,p,*v] for n,(p,v) in bones.items()],'skins':[pack(ob) for ob in (main,low,distant,hot)]}

assets={key:beast(key,i) for i,key in enumerate(['reaper','seer','titan'])}
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(DIR/'Bestiary.blend'),compress=True)
(DIR/'bestiary.js').write_text('// Generated by Blender from bestiary.py. Units in 1/8000 metre.\nexport const bestiary='+json.dumps(assets,separators=(',',':'))+';\n',encoding='utf8')
