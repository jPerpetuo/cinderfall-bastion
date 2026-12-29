"""Build the Cinderfall bestiary in a clean Blender process.

Coordinates in the sculpt functions are millimetres in game space, facing +Z.
Convert to Blender metres before populating the armatures and bake two lower
detail meshes per creature with Blender's topology-aware collapse modifier.
The Seer is a set of tissue tubes fused by voxel remesh. The Reaper and the
Warden are sculpted as signed distance clay and meshed with the bundled OpenVDB.
"""
import bpy, bmesh, base64, json, math, random
import numpy as np
import openvdb as vdb
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from math import sin, cos, pi, exp, radians
from collections import defaultdict
from types import SimpleNamespace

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
def bulge(tri,p,mid,first,k=.62):
    # Phong tessellation: pull the new edge points towards the tangent planes of
    # both ends, so rings, lenses and horns gain a round section when refined.
    n=facing(p,tri);e=np.sort(np.stack([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]],1),axis=2).reshape(-1,2);key=np.unique(e[:,0].astype(np.int64)*2**32+e[:,1])
    a=(key>>32).astype(int);b=(key&(2**32-1)).astype(int);m=(p[a]+p[b])/2
    crisp=ramp((n[a]*n[b]).sum(1),.1,.5)
    lift=(((p[a]-m)*n[a]).sum(1)[:,None]*n[a]+((p[b]-m)*n[b]).sum(1)[:,None]*n[b])*.5
    out=mid.copy();out[first:]=m+k*crisp[:,None]*lift
    return out
def armature(label,offset,bones):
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
    return collection,rig

# The Seer's eye in the finished bind pose: centre and radius in millimetres. seer.js aims it.
ORB=(0,2700,398,88)
def beast(kind,offset):
    ghost=kind=='seer'
    label='Oracle'
    rng=random.Random(1345+offset);R=rng.random
    flesh=rgb(0x8d3431 if not ghost else 0x733448)
    sinew=rgb(0xa55849 if not ghost else 0x9b6070)
    bone=rgb(0xd6c8ab if ghost else 0xb29578,1)
    hide=rgb(0x51333c if ghost else 0x73302c)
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
    scale=.86 if ghost else 1.
    black=rgb(0x2e2025,3)
    fascia=rgb(0xad5947 if not ghost else 0xba746d)
    bone=rgb(0xb7a586,1)
    shell=rgb(0x645150 if not ghost else 0x97878b,3)
    enamel=rgb(0xe8cfab,1)
    stain=rgb(0x68272d)
    under=rgb(0x31141c)
    vein=rgb(0x461529)
    muscle=rgb(0x9d2822 if not ghost else 0x853145)
    pink=rgb(0xbc5142)
    pearl=rgb(0xcfbba0 if not ghost else 0xebe5d9,1)
    horn=rgb(0x604139,3)
    arterial=rgb(0x92332c)
    art=rgb(0xeb1932 if ghost else 0xeb3d08,4)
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
        taper(muscle if S>0 else flesh,[(79,2071,159,47),(147,2147,214,129,86),(235,2184,215,134,94),
             (344,2197,159,112,86),(431,2192,124,57),(516,2158,75,24)],16,3)
        for j in range(8):
            y=2063+j*29;z=222+46*sin(j*.45)
            taper([flesh,muscle,cooked,stain,muscle,blood,flesh,stain][j],[(74,y,208,27),(146,y+8,z,29,39),
                (231,y+19,z+12,24,42),(321,y+24,z-18,18,34),(408,y+32-j*8,z-92,11),(468,2188,123,4)],7,3)
            if j%2:
                vessel(fascia if j==3 else clot,[(98,y+17,z-13),(168,y+18,z+33),(236,y+29,z+45),(334,y+37,z+9),(392,y+27,z-51)],5,5,3)
        taper(old,[(39,2259,199,12),(137,2292,259,38,29),(288,2324,228,36,46),
                    (362,2341,142,47,36),(448,2332,72,21)],11,3)
        taper(stain,[(397,2231,-112,33),(297,2379,-80,108,142),(196,2445,-38,106,156),
             (119,2480,62,88,120),(63,2543,144,53)],11,4)
        taper(flesh,[(89,2187,144,28),(120,2307,192,68,51),(96,2451,204,58,61),(118,2597,249,37)],10,3)
        for j in range(3):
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
            taper(bone if j==2 else shell if j==3 else old,rows,11,3,.024)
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
        if not ghost:
            taper(art,[(46,y-9,418,1),(57,y-4,430,6.4,9),(75,y+2,427,7.6,9),(93,y+9,409,1)],9,3)
            taper(rgb(0xffdca0,4),[(54,y-6,431,1.5),(66,y-1,436,6,6),(80,y+4,430,1.5)],8,2)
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
            if ghost:c=old if j%2 else bone
            path=[(x-15,2669+j*4,411-11*j,11),(x,2711+j*12,419-12*j,21,29),
                (x+17,2774+j*7,361-6*j,22,35),(x+7,2822,267,31,41),
                (x-13,2842+26*R()-6*j,141,29,36),(x-2,2813+74*ghost,37,4)]
            # Over the great eye the brow starts higher and hangs like a hood.
            if ghost:path[:2]=[(x-15,2786+j*3,420-13*j,9),(x-2,2803+j*3,402-12*j,20,24)]
            taper(c,path,9,3,.071)
            vessel(blood if j%2 else clot,[(a+12,b,d+22) for a,b,d,*_ in path[:-1]],6,5,3)
        if S<0:
            for j in range(5):
                x=54+8*j;h=2607+j*23;z=438-j*7
                vessel(clot,[(x-29,h-16,z-29),(x,h,z),(x+19,h+18,z-11),(x+25,h+21,z-42)],7,5,2)
        if ghost:
            # Cheekbone and temple split around the socket of the great eye.
            plate(bone,[(9,2534,431,7,7),(58,2566,431,28,24),(107,2612,400,27,24),
                 (134,2690,362,29,24),(126,2766,336,25,23),(121,2812,275,6,9)])
        # Nose, teeth, gingiva and mucin. Inter-jaw bridges are skinned
        # to both bones using their insertion heights.
        taper(maw,[(14,2537,463,4),(17,2562,463,12,9),(16,2598,457,3)],9)
        vessel(flesh,[(29,2538,452),(32,2562,467),(31,2590,459),(26,2614,438)],6,6,2)
        taper(blood,[(1,2513,458,18,16),(47,2518,448,18,22),(83,2517,426,14,21),
             (102,2512,393,17,24),(107,2517,337,19)],11,3)
        for j in range(8):
            t=j/7;x=7+98*sin(t*1.48);y=2512+7*R();z=459-117*(1-cos(t*1.55))
            w=(14 if j==3 else 8)*(.91+.19*R())
            h=(92 if j==3 else 58 if j==4 else 28+17*R())*(.92)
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
        if ghost:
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
        if ghost:
            for i in range(3):
                x=36+i*24
                taper(horn if i%2 else shell,[(x,2445,368,13),(x+11,2401,432,28),(x-6,2324,476,23),
                    (x+15,2221+i*12,454,12),(x+53,2151+i*27,398,2)],9,3,.063)
        else:
            tooth(pearl,(71,2376,419),(93,2404,456),(113,2476,484),24)
        for k in range(3):
            x=23+19*k
            draw(rgb(0xca908a) if k==1 else blood,x,2424,463-k*10,51+R()*114,3.8)
    for S in (-1,1):
        q=str(S);m=scale
        joint('arm'+q,'chest',(418*S,2240,-12))
        # The deltoid wraps over the humeral head and splits into three
        # muscle groups. One shoulder grows a lamellar guard.
        k=1
        taper(hide,[(351,2340,-52,77*m*k),(463,2286,-47,164*m*k,184*m*k),(533,2133,-64,151*m*k,159*m*k),
             (571,1964,-53,117*m,134*m),(615,1773,-52,92*m,99*m),(629,1687,-13,61*m)],16,3)
        taper(muscle,[(437,2226,55,51*m),(517,2112,89,94*m,82*m),(565,1985,76,111*m,118*m),
             (594,1849,61,77*m,67*m),(626,1741,36,22*m)],13,4)
        taper(flesh,[(517,2221,-132,83*m),(578,2077,-136,126*m,128*m),(620,1891,-139,99*m,102*m),(641,1723,-61,39*m)],12,3)
        for j in range(6):
            x=447+41*j;z=114-12*abs(j-2)
            taper([clot,muscle,flesh,stain,blood,flesh][j],[(x-41,2224,z-52,22),(x,2108,z+34,35,34),
                (x+21,2017,z+51,33,41),(x+32,1933,z+44,24),(598+j*14,1803,79,13),(607+9*j,1722,41,5)],8,3)
        vessel(vein,[(488,2124,169),(509,2062,184),(563,2011,206),(581,1951,194),(597,1866,144),(611,1809,111)],9,6,3)
        vessel(blood,[(563,2011,202),(534,1983,199),(521,1924,171),(479,1888,124)],6,5,3)
        taper(flesh,[(345,2336,-77,48*m),(443,2314,-42,153*m,162*m),(524,2227,-5,173*m,191*m),
            (593,2117,-24,116*m,141*m),(636,1993,24,31*m)],15,3)
        for j in range(7):
            x=343+41*j;y=2271+13*j
            taper([clot,flesh,stain,arterial,cooked,muscle,blood][j],[(x,2319,-16,19),(x+11,y+16,131,26,39),
                (x+89,y-87,171,38,39),(x+119,y-164,129,31),(x+133,y-249,71,8)],8,3)
            vessel(clot if j%2 else fascia,[(x+18,y+8,141),(x+83,y-63,202),(x+114,y-129,183),(x+133,y-221,101)],6,5,3)
        if not ghost and S==1:
            for j in range(4):
                x=391+64*j;h=2232-28*j;z=102-32*j
                plate(old if j%2 else shell,[(x+73,h-145,z+51,19,11),(x+37,h-28,z+74,85,64),
                    (x+59,h+87,z+26,116,89),(x+95,h+169,z-84,100,64),
                    (x+149,h+248,z-201,51,48),(x+174,h+322+71*R(),z-314,1,1)])
            for j in range(5):
                x=459+53*j;h=2247-34*j
                tooth(bone,(x,h-12,95),(x+74,h+42,142),(x+187,h+123,81),54)
        else:
            for j in range(4):
                x=387+54*j
                tooth(old,(x,2223,-32),(x+33,2359,-54),(x+98,2417+R()*91,-162),52)
            if not ghost:
                for j in range(4):draw(clot,443+48*j,2199-15*j,198,61+114*R(),8)
        joint('elbow'+q,'arm'+q,(626*S,1718,-36))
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
                (x+16,1463,371),(x-34,1397,403),(x-16,1289,428)],5+R()*4,6,3)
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
        # One eye is left and it may not close. A forged ring is bolted over the socket and its
        # claws keep the lids apart. The ball is shaded in the engine, so here it is a clean sphere.
        # `at` undoes the cranial stretch below: these points are where the parts end up.
        S=1;E=ORB
        def at(x,y,z):return (x/.88,2610+(y-2610)/1.16,z+max(0,y-2710)*.33)
        def round_(r,z,a):return at(E[0]+r*cos(a),E[1]+r*sin(a),E[2]+z)
        ball=[]
        for i in range(17):
            a=pi*i/16;p=at(E[0],E[1],E[2]-E[3]*cos(a));w=max(.4,E[3]*sin(a));ball.append((*p,w/.88,w/1.16,1))
        taper(rgb(0xb9aca0)+(1,),ball,30,1,0,0,anchor='skull')
        for r,z,w,c,wave in ((E[3]*1.07,E[3]*.28,14,flesh,.04),(E[3]*.95,E[3]*.50,9.5,stain,.09),(E[3]*1.25,E[3]*.04,19,hide,.03)):
            # The lids are drawn out where the claws bite, so the opening has corners.
            taper(c,[(*round_(r*(1+wave*cos(6*(a-.52))),z-w*.3*cos(6*(a-.52)),a),w) for a in [2*pi*i/36 for i in range(37)]],9,1,.03,.05,anchor='skull')
        vessel(blood,[round_(E[3]*.865*(1+.09*cos(6*(a-.52))),E[3]*.60,a) for a in [2*pi*i/36 for i in range(37)]],4.5,5,1,anchor='skull')
        for i in range(14):
            a=.3+i*.449;l=.16+.12*R();vessel(garnet if i%3 else clot,[round_(E[3]*q,E[3]*z+3,a+.05*sin(9*q+i)) for q,z in ((.88,.62),(.98,.55),(1.08,.40),(1.14+l,.24))],3.4,5,2,anchor='skull')
        hoop(dark,at(E[0],E[1],E[2]+34),(0,0,1),(E[3]*1.30)/.88,(E[3]*1.30)/1.16,'skull',8,11,(0,360),44)
        for i in range(6):
            a=.52+i*pi/3
            taper(blade,[(*round_(E[3]*1.36,40,a),9,7),(*round_(E[3]*1.24,E[3]*.62,a),7,5.5),(*round_(E[3]*1.08,E[3]*.86,a),6,4.5),(*round_(E[3]*.91,E[3]*.84,a),5,4),(*round_(E[3]*.82,E[3]*.63,a),2,2)],8,2,0,.01,anchor='skull')
            drum(iron,round_(E[3]*1.30,46,a),round_(E[3]*1.30,62,a),10,'skull',8,1.1)
        for s in (-1,1):taper(iron,[(*at(s*E[3]*1.28,E[1]+22,E[2]+26),15,8),(*at(s*(E[3]*1.28+34),E[1]+44,E[2]-46),15,8),(*at(s*(E[3]*1.28+48),E[1]+70,E[2]-150),13,7)],8,3,0,.01,anchor='skull',square=.8)
    S=1
    # All sculpted components use one rig and pose space with continuous
    # two-joint deformation for muscles and rigid weights for bony projections.
    collection,rig=armature(label,offset,bones)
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
    girdle=lambda p:across(p,(455,2240,-12),(.9,-.42,0),.11 if ghost else .09)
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
        if ghost:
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
        lean=(.70,.70,1,1,.70)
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
        # Bands of calcified scar tissue, incomplete hide and blanching
        # between vessels, all independent of UV orientation.
        sin=np.sin;cos=np.cos
        mottling=sin(37*x+9*z+15*y)*cos(32*y-14*z+7*x)
        erosion=cos(82*x-43*z)*sin(48*y+26*z+3*mottling)
        dots=sin(243*x-89*z)*cos(183*y+81*z)
        damage=mottling*.56+erosion*.33+dots*.16
        intensity=np.where(face,.36,1.)
        if ghost:
            # The weathering below would dent the eyeball, which has to stay a true sphere.
            intensity=np.where(np.linalg.norm(loc-np.array(blender(ORB[:3])),axis=1)<ORB[3]*.00102,0,intensity)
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
            aged=np.array([.89,.92,1.0]) if ghost else np.array([.84,.75,.72])
            hue[:,:3]*=aged*(1+.19*damage+.082*warp)[:,None]
            hue[:,:3]*=1+exposed[:,None]*[-.18,.36,.59]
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
        for times in ((34,16,8,5)):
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
        hm,hr,thick=grow(hm),grow(hr),grow(thick);hp2=bulge(t[big],hp,hp2,len(hp));hp,hs,hw,hc,ht=hp2,hs2,hw2,hc2,ht2;t=np.concatenate([fine,t[~big]])
        slot=(hs[:,0]>=.5)*1+(hs[:,1]>=.5)*2
        kd=KDTree(len(hp));
        for i,v in enumerate(hp.tolist()):kd.insert(v,i)
        kd.balance()
        sd=11;gut=tint(0x4a1a1c)
        for g,p,q,e,base,W,T,chart in skins:
            nor=facing(p,q);x,z,y=p.T;along=(p*T).sum(1)[:,None]*T;across=p-along
            near=[kd.find(v) for v in p.tolist()];gap=np.array([n[2] for n in near]);metal=hm[np.array([n[1] for n in near])]
            lump=fbm(p/.12,sd,2);field=fbm(p/.27,sd+4,3)+.32*perlin(p/.052,sd+9)
            bias=P['bias']+.20*ramp(y,1.35,1.5)*(1-ramp(y,1.75,2.0))*(z<0)-.16*ramp(y,2.5,2.6)+(.12 if g=='jaw' else 0)
            # The lids were forced open. What is left of them is raw.
            sore_=1-ramp(np.linalg.norm(p-np.array(blender(ORB[:3])),axis=1),ORB[3]*.00118,ORB[3]*.00165);bias=bias+.42*sore_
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
      'seer':dict(skin=(0x968f88,0x625c64,0x42364a),vein=0x2a2238,meat=(0x3d0b12,0x8a2a2a),fat=0x9c8c78,pus=0x9c965f,bone=(0xbfb196,0x7d6f5c),horn=(0x34303c,0x68616a),bias=-.10,gut=(0x8f6470,0x4e2440))}
    print(label,'before processing',len(solid.tris),len(emission.tris),flush=True)
    # Eye centres after the craniometric deformation, in metres. The flesh around them is sore.
    eye=[(0,-(ORB[2]+ORB[3]*.55)/1000,ORB[1]/1000,1)]
    return bake(label,collection,rig,bones,mesh(solid,False),mesh(emission,True),eye,cold=ghost)

def simplify(obj,count):
    bpy.context.view_layer.objects.active=obj
    ratio=count/len(obj.data.polygons)
    if ratio<.99:
        d=obj.modifiers.new('Preserve outline','DECIMATE')
        d.ratio=ratio; d.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=d.name)
    return obj

def bake(label,collection,rig,bones,main,hot,eye,cold=False,trim=False,speck=.0036):
    # Reduce, shade and pack one creature. With trim, buried pieces leave the
    # distant levels and the organs are reduced as well.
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
        gaze=[Vector((s*x,y,z)) for x,y,z,*one in eye for s in ((1,) if one else (-1,1))]
        g=obj.data;n=len(g.vertices)
        xyz=np.empty((n,3),'f');g.vertices.foreach_get('co',xyz.ravel())
        norm=np.empty((n,3),'f');g.vertices.foreach_get('normal',norm.ravel())
        c=np.empty((n,4),'f');g.color_attributes['Pigment'].data.foreach_get('color_srgb',c.ravel())
        tri=np.empty((len(g.polygons),3),'i');g.polygons.foreach_get('vertices',tri.ravel())
        bvh=BVHTree.FromPolygons(xyz.tolist(),tri.tolist(),all_triangles=True)
        rays=[Vector((sin(2.4*i)*math.sqrt(1-h*h),cos(2.4*i)*math.sqrt(1-h*h),h)) for i in range(8) for h in [1-2*(i+.5)/8]]
        for i in range(n):
            normal=Vector(norm[i]);p=Vector(xyz[i])+normal*.001
            total=wide=sky=0.
            for d in rays:
                a=normal.dot(d)
                if a<.12:continue
                if trim:
                    hit=bvh.ray_cast(p,d,.092)[3]
                    if hit is not None:total+=a*(1-hit/.092)
                    continue
                # Two reaches: creases between tendons, then whole limbs and plates.
                hit=bvh.ray_cast(p,d,.27)[3];sky+=a
                if hit is not None:
                    total+=a*max(0,1-hit/.075);wide+=a*(1-hit/.27)
            x,y,z=xyz[i]
            warm=max(0,1-math.hypot(x,z-1.996,y+.34)/.372)**2
            c[i,:3]*=.30+.80*exp(-1.0*total) if trim else .10+1.04*(1-total/max(1e-6,sky))**2.1*(1-.62*wide/max(1e-6,sky))
            for e in gaze:
                ray=e-Vector(xyz[i]);near=max(0,1-ray.length/.085)
                if near>0:c[i,:3]+=np.array([.72,.17,.035] if not cold else [.62,.06,.09])*near*near*max(0,.35+.65*normal.dot(ray.normalized()))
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
    main=simplify(main,94600)
    occlusion(main)
    far=main.copy();far.data=main.data.copy();collection.objects.link(far)
    low=simplify(expose(far,.0008) if trim else far,24300)
    backup=low.copy();backup.data=low.data.copy();collection.objects.link(backup)
    distant=simplify(expose(backup,speck) if trim else backup,7500)
    if trim:hot=simplify(hot,2150)
    for ob in [main,low,distant,hot]:finish(ob)
    for ob,term in [(low,' • mid'),(distant,' • far')]:
        ob.name=main.name+term
        ob.hide_render=True;ob.hide_set(True)
    return {'bones':[[n,p,*v] for n,(p,v) in bones.items()],'skins':[pack(ob) for ob in (main,low,distant,hot)]}

A3=lambda *v:np.array(v,float)
unit=lambda v:A3(*v)/np.linalg.norm(A3(*v))
tri_=lambda a:np.arcsin(.998*np.sin(a))*2/pi
mix=lambda a,b,k:a*(1-k[:,None])+b*k[:,None]
def smooth_curve(rows,sub):
    P=np.array(rows,float);out=[]
    for i in range(len(P)-1):
        a,b,p,q=P[i],P[i+1],P[max(i-1,0)],P[min(i+2,len(P)-1)]
        for j in range(sub):
            t=j/sub;out.append(.5*(2*a+(b-p)*t+(2*p-5*a+4*b-q)*t*t+(3*a-p-3*b+q)*t**3))
    out.append(P[-1]);out=np.array(out);out[:,3]=np.maximum(out[:,3],1.2);return out

def across(p,piv,ax,band):
    t=np.clip(.5+((p-A3(*piv))@A3(*ax))/(2*band),0,1);return t*t*(3-2*t)

def atelier(label,offset,BONES,AX,weigh,PAL,seats,soot,lash=None):
    # Sculpting tools bound to one skeleton: distance clay, wounds, horn, torn
    # hide, embers and the final assembly. Species only describe their forms.
    bones={n:(parent,(x,y,z)) for n,parent,x,y,z in BONES};NAMES=list(bones);IDX={n:i for i,n in enumerate(NAMES)}
    class Clay:
        """Signed distance volume. Adding blends two forms over k millimetres."""
        def __init__(s,slot,h):s.slot,s.h,s.ops=slot,h,[]
        def add(s,owner,rows,k=12,flat=None,sub=4,cut=False):
            c=smooth_curve(rows,sub);r=c[:,3].max();s.ops.append((owner,c,None,k,flat,cut,c[:,:3].min(0)-r,c[:,:3].max(0)+r));return s
        def cut(s,rows,k=10,flat=None,sub=4):return s.add(None,rows,k,flat,sub,True)
        def fn(s,owner,f,lo,hi,k=8,cut=False):s.ops.append((owner,None,f,k,None,cut,A3(*lo),A3(*hi)));return s
        def lump(s,owner,c,r,axis=(0,1,0),k=22,front=(0,0,1),cut=False):
            # Ellipsoid muscle. r is (width, length along axis, depth).
            v=A3(*axis);v/=np.linalg.norm(v);w=A3(*front);w=w-(w@v)*v;w/=np.linalg.norm(w);u=np.cross(v,w);c=A3(*c);M_=np.stack([u,v,w]);r=A3(*r);h=np.sqrt(((M_*r[:,None])**2).sum(0))
            def f(X,Y,Z):
                X,Y,Z=X-c[0],Y-c[1],Z-c[2];a,b,d=((X*m[0]+Y*m[1]+Z*m[2]) for m in M_);q=np.sqrt((a/r[0])**2+(b/r[1])**2+(d/r[2])**2);return q*(q-1)/np.maximum(1e-5,np.sqrt((a/r[0]**2)**2+(b/r[1]**2)**2+(d/r[2]**2)**2))
            s.ops.append((owner,None,f,k,None,cut,c-h,c+h));return s
        def pair(s,owner,c,r,axis=(0,1,0),k=22,front=(0,0,1),cut=False):
            for S in (-1,1):s.lump(owner and (owner+str(S) if owner[-1]=='#' else owner).replace('#',''),(c[0]*S,*c[1:]),r,(axis[0]*S,*axis[1:]),k,(front[0]*S,*front[1:]),cut)
            return s
        def grid(s):
            lo=np.min([o[6] for o in s.ops if not o[5]],0)-4*s.h;hi=np.max([o[7] for o in s.ops if not o[5]],0)+4*s.h
            n=np.ceil((hi-lo)/s.h).astype(int)+1;D=np.full(n,50.,'f');W=np.zeros(n,'u1')
            for owner,c,f,k,flat,cut,a,b in s.ops:
                i0=np.clip(np.floor((a-k-2*s.h-lo)/s.h).astype(int),0,n);i1=np.clip(np.ceil((b+k+2*s.h-lo)/s.h).astype(int)+1,0,n)
                if (i1<=i0).any():continue
                sl=tuple(slice(p,q) for p,q in zip(i0,i1));X,Y,Z=[(lo[j]+s.h*np.arange(i0[j],i1[j])).astype('f') for j in range(3)]
                X,Y,Z=X[:,None,None],Y[None,:,None],Z[None,None,:]
                if f is not None:v=np.broadcast_to(f(X,Y,Z),D[sl].shape).astype('f')
                else:
                    c=c.copy()
                    if flat:
                        nx,ny,nz=(np.array(flat[0],float)/np.linalg.norm(flat[0]));g=1/flat[1]-1
                        q=(X*nx+Y*ny+Z*nz)*g;X,Y,Z=X+q*nx,Y+q*ny,Z+q*nz;c[:,:3]+=(c[:,:3]@A3(nx,ny,nz))[:,None]*g*A3(nx,ny,nz)
                    v=np.full(D[sl].shape,1e4,'f')
                    for p,q in zip(c[:-1],c[1:]):
                        d=q[:3]-p[:3];L=max(1e-6,d@d);dx,dy,dz=X-p[0],Y-p[1],Z-p[2];t=np.clip((dx*d[0]+dy*d[1]+dz*d[2])/L,0,1)
                        np.minimum(v,np.sqrt((dx-t*d[0])**2+(dy-t*d[1])**2+(dz-t*d[2])**2)-(p[3]+(q[3]-p[3])*t),out=v)
                E=D[sl];u=-E if cut else E;m=np.maximum(k-np.abs(u-v),0)/k;r=np.minimum(u,v)-m*m*k*.25
                if cut:D[sl]=-r
                else:W[sl]=np.where(v<E,IDX[owner],W[sl]);D[sl]=r
            return D,W,lo,n
        def build(s):
            D,W,lo,n=s.grid();band=3*s.h;g=vdb.FloatGrid(band);g.copyFromArray(np.clip(D,-band,band));p,t,q=g.convertToPolygons(isovalue=0.,adaptivity=0.)
            q=q.astype(int);t=np.concatenate([t.astype(int).reshape(-1,3),q[:,[0,1,2]],q[:,[0,2,3]]]);i=np.clip(np.rint(p).astype(int),0,n-1);own=W[i[:,0],i[:,1],i[:,2]].astype(int);p=p*s.h+lo
            a,b,c=(p[t[:,j]] for j in range(3))
            if (np.cross(a,b)*c).sum()<0:t=t[:,::-1]
            return p,t,own

    def chart(p,own,slot,e,times=8):
        uv=np.zeros((len(p),2))
        for i in np.unique(own):
            m=own==i;a,b,k=AX[NAMES[i]];a,b=A3(*a),A3(*b);d=(b-a)/np.linalg.norm(b-a);q=p[m]-a;l=q@d;q=q-l[:,None]*d
            u=np.cross(d,A3(1,0,0) if abs(d[0])<.8 else A3(0,0,1));u/=np.linalg.norm(u);w=np.cross(d,u);ang=np.arctan2(q@w,q@u)
            k_,l_=(({1:3,2:5,3:8}[k],78) if slot==0 else (k,185));uv[m]=np.stack([tri_(k_*ang+.7),tri_(l/l_*pi+.4)],1)
        uv=relax(uv,e,3 if slot==0 else times)*.20+.25;slot=1 if slot==3 else slot
        return uv+[(slot%2)*.5,(slot//2)*.5]

    parts=[];hot=[]
    rw=np.random.RandomState(77);CUTS=[];SCARS=[];DRIPS=[]
    def claw(c,d,n,length,count=3,gap=46,w=13,deep=15,bend=.12,drip=3):
        # Parallel rakes of one paw. The middle talon bites deepest and longest.
        c,n=A3(*c),unit(n);d=A3(*d);d=unit(d-(d@n)*n);q=np.cross(n,d)
        for i in range(count):
            o=i-(count-1)/2;k=1-.20*abs(o)-.08*rw.rand();a=[c+q*(o*gap*(1+.10*t)+bend*length*(t*t-.3))+d*(t*length*.5*k+18*o) for t in np.linspace(-1,1,7)];CUTS.append((np.array(a),n,w*k,deep*k))
            for _ in range(drip):j=rw.randint(3,7);DRIPS.append((a[j],n,120+210*rw.rand(),6.5+5.5*rw.rand()))
    def scar(pts,n,w=10):SCARS.append((np.array(pts,float),unit(n),w))
    def gap_to(p,pts,n,reach=130):
        # Distance to a polyline seen along the surface normal, and arc length along it.
        G=np.full(len(p),1e4);S_all=np.zeros(len(p));near=np.nonzero(((p>pts.min(0)-150)&(p<pts.max(0)+150)).all(1))[0];p=p[near];g=np.full(len(p),1e4);s_=np.zeros(len(p));acc=0
        for a,b in zip(pts[:-1],pts[1:]):
            d=b-a;d=d-(d@n)*n;L=np.linalg.norm(d);q=p-a;h=q@n;q=q-h[:,None]*n;t=np.clip(q@d/(L*L),0,1);r=np.linalg.norm(q-t[:,None]*d,axis=1);r=np.where(abs(h)<reach,r,1e4);m=r<g;g[m]=r[m];s_[m]=acc+t[m]*L;acc+=L
        G[near]=g;S_all[near]=s_;return G,S_all,acc
    def flesh(clay,pale=None,raw=None,rough=1.,seed=3,hurt=False):
        p,t,own=clay.build();e=edges_of(t);p=relax(p,e,3);nor=facing(p,t);W=weigh(p,own,e);uv=chart(p,own,0,e);m=p/1000;x,y,z=m.T
        # Leathery hide: slack folds, pores and long tendon ridges. Raw tissue only where it was flayed.
        warp=perlin(m/.09,seed)[:,None]*.03;Fa,_r=cells((m+warp)*[1,.72,1]/.030,seed+2);Fb,_r2=cells((m+warp)/.082,seed+3);fold=ramp(Fa,.0,.55)*-1.;fold=-.9*ramp(Fa,.35,.75)-1.1*ramp(Fb,.45,.8);pore=perlin(m/.014,seed+6);lump=fbm(m/.13,seed,2)
        joints=np.max([np.exp(-(np.linalg.norm(np.stack([abs(p[:,0]),p[:,1],p[:,2]],1)-A3(*j_),axis=1)/110)**2) for j_ in seats],0);slack=1-2*np.abs(perlin((m+warp)*[8,46,8],seed+7));fold=fold+1.6*joints*slack
        bare=np.zeros(len(p)) if raw is None else np.clip(raw(x,y,z),0,1);bare=ramp(bare+.42*fbm(m/.07,seed+4,2),.38,.62);lip=np.exp(-((bare-.5)/.24)**2)
        slit=np.zeros(len(p));dig=np.zeros(len(p));rim=np.zeros(len(p));weal=np.zeros(len(p));tick=np.zeros(len(p));blood=np.zeros(len(p))
        if hurt:
            jag=perlin(m/.022,seed+31)*5
            for pts,n_,w,deep in CUTS:
                g,a_,L=gap_to(p,pts,n_);k=(nor@n_>-.1);taper_=np.sin(pi*np.clip(a_/L,.02,.98))**.55;g=(g+jag*.5)/(w*np.maximum(taper_,.12));slit=np.maximum(slit,k*np.exp(-np.maximum(g-.62,0)**2*7.));dig=np.maximum(dig,k*deep*taper_*np.exp(-(g*g*.9)**2));rim=np.maximum(rim,k*taper_*np.exp(-((g-1.75)/.55)**2))
            for pts,n_,w in SCARS:
                g,a_,L=gap_to(p,pts,n_);k=(nor@n_>-.1)*np.sin(pi*np.clip(a_/L,.02,.98))**.4;weal=np.maximum(weal,k*np.exp(-((g+jag*.4)/w)**2));tick=np.maximum(tick,k*np.exp(-((g-2.3*w)/6.5)**2)*np.exp(-((a_/40-np.round(a_/40))*40/6.5)**2));weal=np.maximum(weal,.55*k*(g<2.4*w)*np.exp(-((a_/40-np.round(a_/40))*40/4.5)**2))
            for c_,n_,L,w in DRIPS:
                side_=unit(np.cross(n_,A3(0,1,0)));near=np.nonzero((abs(p-c_)<L+140).all(1))[0];q=p[near]-c_;h=-q[:,1];lat=q@side_+7*perlin(np.stack([h/60,h*0+c_[0],h*0],1),5);blood[near]=np.maximum(blood[near],(nor[near]@n_>.0)*(abs(q@n_)<130)*(h>-6)*np.exp(-(lat/(w*(1-.45*np.clip(h/L,0,1))))**2)*ramp(-h,-L,-.55*L))
        fibre=1-2*np.abs(perlin(m*[52,9,52],seed+8))
        d=rough*(2.6*lump+(1-bare)*(2.2*fold+.7*pore)+bare*(-6.0+4.2*fibre)+2.6*lip)-dig+3.4*rim+3.6*weal-3.*tick+1.0*blood;p=p+nor*d[:,None];rel=d-relax(d[:,None],e,9)[:,0];cav=np.clip(rel/2.4,-1,1)
        cav=cav*(1-.6*slit)
        c=mix(tint(PAL['skin'][0])[None],tint(PAL['skin'][1])[None],ramp(fbm(m/.2,seed+12),-.35,.4));c=mix(c,tint(PAL['skin'][2])[None],.7*ramp(fbm(m/.1,seed+15),.05,.5))
        if pale is not None:
            k=np.clip(pale(x,y,z),0,1);c=mix(c,mix(tint(PAL['pale'][0])[None],tint(PAL['pale'][1])[None],ramp(fbm(m/.06,seed+17),-.3,.4)),k)
        v=ramp(1-np.abs(perlin(m/.075+.3*perlin(m/.04,3)[:,None],seed+20))/.06,0,1);c=mix(c,tint(PAL['vein'])[None],.55*v*(1-bare))
        meat=mix(tint(PAL['raw'][0])[None],tint(PAL['raw'][1])[None],ramp(fibre,-.7,.8));meat=mix(meat,tint(PAL['fat'])[None],.35*ramp(perlin(m*[30,6,30],seed+25),.4,.8))
        if hurt:c=mix(c,tint(0x1f1719)[None],.62*ramp(fbm(m/.16,seed+41,3),.10,.42)*(1-bare));c=mix(c,tint(0x6b2a2a)[None],.45*ramp(fbm(m/.11,seed+44,2),.12,.5)*(1-bare))
        # Bruised halo, then the wound bed, clotted edge, healed weals and dried runs.
        if hurt:
            halo=np.clip(relax(np.maximum(slit,bare)[:,None],e,26)[:,0]*2.2,0,1);c=mix(c,tint(0x5a1f2c)[None],.72*halo*(1-bare));c=mix(c,tint(0xe0b0a0)[None],.85*np.clip(weal,0,1));c=mix(c,tint(0x2a1214)[None],.85*tick)
            bed=mix(tint(0xb82012)[None],tint(0x1e0202)[None],np.clip((dig-2)/8,0,1));c=mix(c,tint(0xc0604c)[None],.62*rim*(1-slit))
        c=mix(c,meat,bare);c=mix(c,tint(0x1a0808)[None],.6*lip*bare)
        if hurt:c=mix(c,bed,np.clip(slit*1.15,0,1));c=mix(c,tint(0x7a0c07)[None],.96*np.clip(blood*1.7,0,1)*(1-.6*slit))
        c=c*(1-np.clip(soot(x,y,z),0,.66))[:,None]
        c=c*(1+.42*np.where(cav>0,cav*.8,cav*1.2))[:,None];parts.append((p,t,np.clip(c,0,1),uv,W));return p
    def hard(clay,seed=40,rigid=True,relief=None,edge=None,rough=1.,tones=None,stain=None):
        p,t,own=clay.build();e=edges_of(t);p=relax(p,e,2);nor=facing(p,t);m=p/1000;uv=chart(p,own,clay.slot,e,5);W=np.zeros((len(p),len(NAMES)));W[np.arange(len(p)),own]=1
        if not rigid:W=weigh(p,own,e,10)
        elif lash:lash(p,own,W)
        metal=clay.slot==2;chip=np.minimum(0,perlin(m/.028,seed)+.12);F,rnd=cells(m/.05,seed+2);bite=(rnd>.82)*ramp(1-F/.4,0,1);long=-np.abs(perlin(m*[60,11,60] if clay.slot!=2 else m*40,seed+1))
        d=rough*(1.2*chip-1.4*bite if metal else 5.0*chip+3.4*long-5.5*bite+3*fbm(m/.05,seed+4,2));extra=relief(p,nor) if relief else 0;d=d+extra
        p=p+nor*np.asarray(d)[:,None];rel=d-relax(np.asarray(d)[:,None],e,5)[:,0];cav=np.clip(rel/2.2,-1,1)
        if metal:c=mix(tint(0x4c4541)[None],tint(0x6a5a4e)[None],ramp(fbm(m/.06,seed+5),-.3,.4));c=mix(c,tint(0x5a2a16)[None],.7*ramp(fbm(m/.04,seed+6),.05,.45))
        else:
            a,b=tones or PAL['bone' if clay.slot==1 else 'horn'];c=mix(tint(a)[None],tint(b)[None],ramp(fbm(m/.08,seed+5),-.3,.4));c=mix(c,tint(0x24110c)[None],.5*ramp(fbm(m/.05,seed+7),.05,.5))
        if edge is not None:c=mix(c,tint(PAL['edge'])[None],np.clip(edge(p),0,1))
        if stain is not None:c=mix(c,tint(0x6a0e08)[None],np.clip(stain(p),0,1))
        c=c*(1+.5*np.where(cav>0,cav,cav*.95))[:,None];parts.append((p,t,np.clip(c,0,1),uv,W))

    def ring(clay,owner,c,ax,r,t,k=5,n=18):
        ax=A3(*ax)/np.linalg.norm(ax);u=np.cross(ax,A3(0,1,0));u/=np.linalg.norm(u);w=np.cross(ax,u);clay.add(owner,[(*(A3(*c)+r*(cos(a)*u+sin(a)*w)),t) for a in np.linspace(0,2*pi,n+1)],k,sub=2)
    def shred(owner,top,width,length,out,lean,seed,tie=None,hold=.5,thick=4.5):
        nu,nv=13,18;rs=np.random.RandomState(seed);top=A3(*top);w=A3(*width);o=A3(*out);o/=np.linalg.norm(o);cutx=1-.20*rs.rand(nu)-.16*np.abs(np.sin(np.arange(nu)*1.3+seed));cutx[rs.randint(2,nu-2)]*=.62;P=[]
        for j in range(nv):
            for i in range(nu):
                a=i/(nu-1)-.5;t=j/(nv-1)*cutx[i];taperw=1-.20*t+.06*sin(9*t+seed);wave=26*sin(3.1*a*2+seed+2.6*t)*t+20*sin(5*t+seed*2+4*a)*t
                P.append(top+w*a*taperw+A3(0,-length*t+26*cos(pi*a),0)+o*(lean*t+wave+(5+17*t)*cos(23*a+seed+1.5*t))+w*(.10*sin(4*t+seed))*t)
        P=np.array(P);q=[];g=lambda j,i:j*nu+i
        for j in range(nv-1):
            for i in range(nu-1):q+=[(g(j,i),g(j+1,i),g(j+1,i+1)),(g(j,i),g(j+1,i+1),g(j,i+1))]
        q=np.array(q);n=facing(P,q);q=q if (n@o).mean()>0 else q[:,::-1];n=facing(P,q);th=thick*(1-.5*np.repeat(np.arange(nv)/(nv-1),nu))[:,None];c=len(P);V=np.concatenate([P+n*th,P-n*th]);t=[q,q[:,::-1]+c]
        loop=[g(0,i) for i in range(nu)]+[g(j,nu-1) for j in range(1,nv)]+[g(nv-1,i) for i in range(nu-2,-1,-1)]+[g(j,0) for j in range(nv-2,0,-1)];side=[]
        for a,b in zip(loop,loop[1:]+loop[:1]):side+=[(a,b,b+c),(a,b+c,a+c)]
        side=np.array(side);mid=V[side].mean(1);nn=np.cross(V[side[:,1]]-V[side[:,0]],V[side[:,2]]-V[side[:,0]]);side=side if ((mid-P.mean(0))*nn).sum()>0 else side[:,::-1];t=np.concatenate(t+[side])
        fine=refine(t,[V]);V,t=fine[1][0],fine[0]
        m=V/1000;f=np.clip((top[1]-V[:,1])/length,0,1);V=V+facing(V,t)*(3*perlin(m/.04,seed+5))[:,None];W=np.zeros((len(V),len(NAMES)));k=hold*ramp(f,.05,.9) if tie else np.zeros(len(V));W[:,IDX[owner]]=1-k
        if tie:W[:,IDX[tie]]+=k
        edge=ramp(f,.55,1.)*.6+.5*ramp(np.abs(perlin(m/.06,seed+3)),.25,.5);c=mix(tint(0x3f3330)[None],tint(0x5d2219)[None],np.clip(edge,0,1)*.8);c=mix(c,tint(0x6f6055)[None],.55*(1-ramp(f,0,.3)));c*=(1+.35*perlin(m/.03,seed+7))[:,None]
        uv=np.stack([.25+.2*tri_(m[:,0]*22+m[:,2]*19),.25+.2*tri_(m[:,1]*21)],1);parts.append((V,t,np.clip(c,0,1),uv,W))
    def ember(owner,rows,color,h=6.,flat=None,rough=0,seed=1):
        k=Clay(4,h);[k.add(owner,r,10,flat) for r in rows];p,t,own=k.build();e=edges_of(t);p=relax(p,e,2);m=p/1000
        if rough:p=p+facing(p,t)*(rough*fbm(m/.05,seed,2))[:,None]
        W=np.zeros((len(p),len(NAMES)));W[np.arange(len(p)),own]=1;c=np.tile(tint(color),(len(p),1))*(1+.3*perlin(m/.03,seed))[:,None];hot.append((p,t,np.clip(c,0,1),np.stack([.25+.2*tri_(m[:,0]*20),.25+.2*tri_(m[:,1]*20)],1),W))
    collection,rig=armature(label,offset,bones)
    def assemble(items,mat,name):
        n=0;t=[]
        for q in items:t.append(q[1]+n);n+=len(q[0])
        p=np.concatenate([q[0] for q in items]);t=np.concatenate(t);c=np.concatenate([q[2] for q in items]);uv=np.concatenate([q[3] for q in items]);W=np.concatenate([q[4] for q in items]);p=p.copy();p[:,1]=np.maximum(2,p[:,1])
        loc=np.stack([p[:,0],-p[:,2],p[:,1]],1)/1000;g=bpy.data.meshes.new(name);g.from_pydata(loc.tolist(),[],t.tolist());g.update();g.validate();ob=bpy.data.objects.new(name,g);collection.objects.link(ob);ob.parent=rig;g.materials.append(mat);g.polygons.foreach_set('use_smooth',np.ones(len(g.polygons),dtype=bool))
        i1=W.argmax(1);r=np.arange(n);w1=W[r,i1].copy();W=W.copy();W[r,i1]=0;i2=W.argmax(1);w2=W[r,i2];q=np.rint(255*w2/np.maximum(1e-9,w1+w2)).astype(int);q[q<4]=0;split=defaultdict(list)
        for v in range(n):
            split[i1[v],255-q[v]].append(v)
            if q[v]:split[i2[v],q[v]].append(v)
        gr=[ob.vertex_groups.new(name=x) for x in NAMES]
        for (b,k),ids in split.items():gr[b].add(ids,k/255,'REPLACE')
        at=g.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT');at.data.foreach_set('color_srgb',np.column_stack([c,np.ones(n)]).astype('f').ravel());at=g.attributes.new(name='Swatch',type='FLOAT_VECTOR',domain='POINT');at.data.foreach_set('vector',np.column_stack([uv,np.zeros(n)]).astype('f').ravel());return ob
    def finish(gaze,share=None,speck=.0036):
        print(label,'before processing',sum(len(q[1]) for q in parts),sum(len(q[1]) for q in hot),flush=True)
        if share:
            # Reduce each part to its own share, so fur and rivets never take triangles from the hide.
            pieces=[simplify(assemble([q],wet,label+' part'),share[min(i,len(share)-1)]) for i,q in enumerate(parts)]
            print(label,'parts',[(len(q[1]),len(o.data.polygons)) for q,o in zip(parts,pieces)],flush=True)
            bpy.ops.object.select_all(action='DESELECT');[o.select_set(True) for o in pieces];body=pieces[0];bpy.context.view_layer.objects.active=body;bpy.ops.object.join();body.name=label+' near'
        else:body=assemble(parts,wet,label+' near')
        return bake(label,collection,rig,bones,body,assemble(hot,bright,label+' organs'),gaze,trim=True,speck=speck)
    return SimpleNamespace(Clay=Clay,claw=claw,scar=scar,flesh=flesh,hard=hard,ring=ring,shred=shred,ember=ember,finish=finish,parts=parts,hot=hot)

def ravager(offset):
    # The Reaper, a living harvester. A keratin cowl grows over a cadaver's face,
    # the left arm ends in a scythe of its own bone and the right forearm carries
    # an ember gland, a natural muzzle for the shots the engine may give it.
    # Bones, pivots and the exposed heart are those of the runtime contract.
    label='Ravager'
    R=np.random.RandomState(1345)
    BONES=[["hips",None,0,1320,-83],["chest","hips",0,1400,-61],["heart","chest",0,1996,251],["viscera","chest",0,1686,133],["skull","chest",0,2580,194],["jaw","skull",0,2500,272]]
    for s in (-1,1):BONES+=[[f"arm{s}","chest",418*s,2240,-12],[f"elbow{s}",f"arm{s}",626*s,1718,-36],[f"hand{s}",f"elbow{s}",598*s,1288,374],[f"claws{s}",f"hand{s}",617*s,1103,449],[f"thigh{s}","hips",181*s,1317,-79],[f"shin{s}",f"thigh{s}",297*s,809,202],[f"paw{s}",f"shin{s}",337*s,134,-43]]
    bones={n:(parent,(x,y,z)) for n,parent,x,y,z in BONES};NAMES=list(bones);IDX={n:i for i,n in enumerate(NAMES)};PIV={b[0]:A3(*b[2:]) for b in BONES}

    AX={'hips':((0,1000,-60),(0,2000,-60),3),'chest':((0,1000,-40),(0,2000,-40),3),'viscera':((0,1000,-60),(0,2000,-60),3),'heart':((0,1000,200),(0,2000,200),2),'skull':((0,2000,190),(0,3000,190),2),'jaw':((0,2000,190),(0,3000,190),2)}
    for s in (-1,1):
        for a,b in (('arm','elbow'),('elbow','hand'),('hand','claws'),('thigh','shin'),('shin','paw')):AX[a+str(s)]=(PIV[a+str(s)],PIV[b+str(s)],1)
        AX[f'claws{s}']=(PIV[f'hand{s}'],PIV[f'claws{s}'],1);AX[f'paw{s}']=((337*s,60,-100),(337*s,60,300),1)
    # ---- joint weights -------------------------------------------------------
    TAIL=[(0,1385,-190,118),(0,1330,-330,104),(0,1190,-505,82),(-14,985,-665,63),(-44,790,-835,47),(-70,668,-1030,35),(-66,640,-1230,26),(-30,700,-1410,20)]
    def lash(p,own,W):
        # The tail hangs from the pelvis and borrows the thorax towards its tip, so it
        # lashes against every twist. Flesh, vertebrae and hook share one gradient.
        m=(own==IDX['hips'])&(p[:,2]<-300)&(p[:,1]<1420);w=.49*ramp(-p[:,2],340,1150);W[m]=0;W[m,IDX['hips']]=1-w[m];W[m,IDX['chest']]=w[m]
    def weigh(p,own,e,times=14):
        W=np.zeros((len(p),len(NAMES)));W[np.arange(len(p)),own]=1;name=np.array(NAMES)[own];s=np.where(p[:,0]>0,1,-1);q=p.copy();q[:,0]=abs(q[:,0])
        base=np.array([n.rstrip('-1') for n in name])
        def put(m,a,b,w):
            # b takes the weight w
            W[m]=0;k=np.nonzero(m)[0]
            for S in (-1,1):
                z=k[s[k]==S];A=IDX[a.replace('#',str(S))];B=IDX[b.replace('#',str(S))];W[z,A]=1-w[z];W[z,B]+=w[z]
        gird=across(q,(440,2240,-12),(.9,-.42,0),105);bend=across(q,(626,1718,-36),(.18,-.92,.36),85);wrist=across(q,(598,1288,374),(.03,-.9,.44),55)
        # The left forearm is one bone with its blade, so nothing there follows the wrist.
        wrist=np.where(p[:,0]>0,0,wrist)
        arm=np.isin(base,('arm','elbow','hand'))
        m=arm&(bend<=0);put(m,'chest','arm#',gird);m=arm&(bend>0)&(bend<1);put(m,'arm#','elbow#',bend);m=arm&(bend>=1);put(m,'elbow#','hand#',wrist)
        hipw=across(q,PIV['thigh1']-A3(0,17,0),(.35,-.93,.1),120);knee=across(q,PIV['shin1'],(.139,-.988,.073),105);ank=across(q,PIV['paw1'],(.03,-.93,.33),56)
        leg=np.isin(base,('thigh','shin'))
        m=leg&(knee<=0);put(m,'hips','thigh#',hipw);m=leg&(knee>0)&(knee<1);put(m,'thigh#','shin#',knee);m=leg&(knee>=1);put(m,'shin#','paw#',ank)
        m=base=='chest';w=ramp(p[:,1],2390,2580)*.8*(q[:,0]<230)*ramp(p[:,2],-190,20);g=gird*ramp(p[:,1],1950,2100);z=m&(g>0);put(z,'chest','arm#',g);z=m&(g<=0)&(w>0);W[z]=0;W[z,IDX['chest']]=1-w[z];W[z,IDX['skull']]=w[z]
        w=1-ramp(p[:,1],1330,1500);z=m&(w>0)&(g<=0);W[z]=0;W[z,IDX['chest']]=1-w[z];W[z,IDX['hips']]=w[z]
        lash(p,own,W)
        W=relax(W,e,times)
        for k in (6,3):
            third=np.sort(W,axis=1)[:,-3][:,None];W=np.maximum(0,W-third);W/=np.maximum(1e-9,W.sum(1))[:,None];W=relax(W,e,k)
        return W

    PAL=dict(skin=(0x7b6c63,0x4f4442,0x40353c),pale=(0xb7a68b,0x8a7663),raw=(0x7c1710,0xe0644a),fat=0xa88c62,vein=0x36242f,bone=(0xc8b793,0x8a7557),horn=(0x342b29,0x65564a),edge=0xe8d4b8)
    SEATS=((626,1718,20),(598,1288,374),(297,809,150),(338,150,-20),(0,2430,190),(120,1480,60))
    soot=lambda x,y,z:ramp(-y,-1.0,-.35)*.62+ramp(abs(x),.50,.62)*ramp(-y,-1.75,-1.22)*.66
    K_=atelier(label,offset,BONES,AX,weigh,PAL,SEATS,soot,lash);Clay,claw,scar,flesh,hard,ring,shred,ember=K_.Clay,K_.claw,K_.scar,K_.flesh,K_.hard,K_.ring,K_.shred,K_.ember
    both=(-1,1)
    def M(s,rows):return [(x*s,y,z,r) for x,y,z,r in rows]
    class Limb:
        """Writes one mirrored leg in left-side coordinates."""
        def __init__(s,clay,side):s.c,s.s=clay,side
        def add(s,o,rows,k,**kw):s.c.add(o+str(s.s),M(s.s,rows),k,**kw);return s
        def lump(s,o,c,r,axis,k):s.c.lump(o+str(s.s),(c[0]*s.s,*c[1:]),r,(axis[0]*s.s,*axis[1:]),k);return s
    TOES=((232,244),(354,330),(480,238))
    def limb(clay,side):
        L=Limb(clay,side)
        # Thigh: four heads of muscle over a thick core, hamstrings and glute behind.
        L.add('thigh',[(168,1345,-60,142),(240,1140,14,132),(290,960,112,104),(302,835,194,84)],36)
        L.lump('thigh',(256,1112,108),(94,280,96),(.20,-1,.36),20).lump('thigh',(344,1096,40),(78,276,110),(.10,-1,.34),20).lump('thigh',(220,1006,96),(68,188,80),(.26,-1,.36),18).lump('thigh',(246,1122,-116),(112,280,104),(.24,-1,.42),22).lump('thigh',(182,1336,-172),(134,164,128),(.3,-1,.1),32).lump('thigh',(142,1190,6),(74,190,96),(.3,-1,.1),30)
        # Shank: a bulky calf that narrows into a rope of tendon.
        L.add('shin',[(302,812,188,88),(322,670,86,92),(336,500,-44,76),(342,330,-136,62)],26)
        L.lump('shin',(372,652,8),(78,212,98),(.08,-1,-.72),18).lump('shin',(284,650,4),(72,200,92),(.10,-1,-.72),18).lump('shin',(332,650,126),(50,206,46),(.08,-1,-.76),15)
        L.add('shin',[(334,520,-112,38),(342,350,-190,44)],16).add('shin',[(342,330,-140,66),(341,230,-92,62),(340,150,-46,66)],20)
        # Paw: broad knuckled toes and a heel spur that carry the weight.
        L.add('paw',[(340,160,-52,70),(346,100,34,86),(354,70,138,74)],24).add('paw',[(340,120,-90,48),(338,62,-190,36)],20)
        for x1,z1 in TOES:L.add('paw',[(346,76,100,54),((346+x1)/2+4,84,(100+z1)/2+14,54),(x1,46,z1,42)],15)
    # ---- trunk, arms and legs ------------------------------------------------
    B=Clay(0,6.2)
    # Rib barrel, sunken belly and pelvis.
    B.lump('chest',(0,2010,-40),(292,330,232),k=30).lump('viscera',(0,1640,-20),(190,248,136),k=50).lump('hips',(0,1360,-90),(216,128,146),k=50)
    B.pair('hips',(150,1440,-40),(44,96,96),(.35,1,-.1),30).lump('chest',(0,1600,-140),(70,300,70),k=40)
    # A vulture's hump carries the cowl. The head hangs in front of it.
    B.lump('chest',(0,2330,-215),(262,270,205),(0,1,.25),60).lump('chest',(0,2520,-70),(150,150,170),(0,.8,1),60).add('chest',[(0,2360,20,144),(0,2500,100,118)],40)
    B.pair('chest',(215,2425,-125),(150,260,146),(1,-.60,.12),44).pair('chest',(150,2200,-330),(110,240,78),(.25,1,.15),34,(.2,0,-1))
    # Chest: two heavy fans that run under the shoulder, parted by the furnace.
    B.pair('chest',(212,2150,160),(86,186,94),(1,.16,-.30),24).pair('chest',(236,2236,110),(74,200,84),(1,.22,-.22),26)
    B.pair('chest',(276,1905,-95),(102,296,166),(.32,1,.02),40).pair('chest',(310,2060,-150),(112,198,112),(.6,1,.1),36)
    for s in both:
        for j in range(5):
            y=1985-68*j;q=1-.07*j;B.add('chest',M(s,[(250*q,y+52,-70,20),(276*q,y+4,62,22),(206*q,y-42,176*q,17),(120,y-56,214*q-8*j,7)]),21)
        for y,x in ((1720,64),(1600,60),(1490,54)):B.lump('viscera',(x*s,y,102-(1720-y)*.12),(58,58,46),k=15)
        B.lump('hips',(182*s,1600,-10),(64,162,104),(-.10*s,1,0),k=30)
        B.add('chest',M(s,[(46,2236,170,17),(170,2276,150,19),(300,2322,70,20),(420,2352,10,24)]),16)
        big=1.37 if s>0 else 1.27
        # Shoulder in three heads, then biceps, triceps and the brachialis between them.
        B.lump(f'arm{s}',(480*s,2270,-10),(152,174,152),(s*.6,-1,0),k=44)
        B.lump(f'arm{s}',(486*s,2205,86),(66*big,176,62*big),(s*.42,-1,-.22),k=24).lump(f'arm{s}',(566*s,2198,0),(74*big,186,84*big),(s*.20,-1,0),k=24,front=(0,0,1)).lump(f'arm{s}',(500*s,2196,-104),(72*big,182,62*big),(s*.45,-1,.12),k=24)
        B.add(f'arm{s}',M(s,[(440,2230,-20,84),(545,1960,-22,66*big),(626,1722,-40,72)]),34)
        B.lump(f'arm{s}',(578*s,1968,58),(64*big,186,62*big),(s*.26,-1,-.05),k=24).lump(f'arm{s}',(560*s,1965,-104),(66*big,214,58*big),(s*.28,-1,.10),k=24).lump(f'arm{s}',(628*s,1910,-52),(44*big,170,52*big),(s*.16,-1,.05),k=22).lump(f'arm{s}',(598*s,1880,-122),(40*big,150,40*big),(s*.20,-1,.2),k=22)
        B.lump(f'elbow{s}',(632*s,1730,-66),(52,64,50),k=22)
        if s>0:
            B.add('elbow1',[(636,1735,-20,80),(658,1600,76,112),(636,1450,220,96),(606,1330,332,74),(600,1285,372,66)],30)
            B.lump('elbow1',(706,1610,80),(66,196,84),(0,-1,.72),k=14).lump('elbow1',(590,1590,128),(58,190,70),(.02,-1,.75),k=14).lump('elbow1',(668,1540,48),(66,196,54),(0,-1,.80),k=12,front=(0,-.7,-1)).add('elbow1',[(604,1660,70,20),(590,1500,196,19),(596,1360,330,16)],9).add('elbow1',[(648,1640,140,22),(630,1470,276,20),(612,1340,384,16)],9)
        else:
            B.add('elbow-1',M(s,[(634,1725,-20,86),(646,1610,66,92),(626,1460,210,72),(604,1320,342,52),(600,1285,372,48)]),24)
            B.lump('elbow-1',(-596,1600,110),(56,182,62),(0,-1,.75),k=12).lump('elbow-1',(-668,1600,40),(58,188,60),(0,-1,.78),k=12)
    for s in both:limb(B,s)
    T=TAIL;B.add('hips',T[:6]+[(-70,650,-1130,24)],34)
    for s in both:B.add('hips',[(x+s*r*.52,y+r*.30,z,r*.60) for x,y,z,r in T[:6]],16).add('hips',[(x+s*r*.40,y-r*.50,z+r*.2,r*.50) for x,y,z,r in T[:5]],14)
    # Deep separations read at distance: sternum, under the chest, deltoid edge.
    B.pair(None,(352,2150,170),(14,150,40),(.35,1,-.25),16,(.4,0,1),True).pair(None,(200,2062,236),(16,130,30),(1,.12,-.35),16,(0,0,1),True)
    B.cut([(0,2230,-440,20),(0,2000,-330,20),(0,1700,-235,16)],22)
    B.cut([(0,2090,300,74),(0,1996,300,104),(0,1896,290,70)],20,((0,0,1),.9))
    # Rakes, flayed patches and healed scars are placed where the player looks:
    # chest, shoulders, thighs and the leading arm. The back carries the oldest ones.
    claw((-226,2160,236),(.62,-.80,0),(-.22,0,1),330,3,50,15,17)
    claw((-560,2205,96),(.18,-1,0),(-.65,.1,1),250,3,40,12,13)
    claw((612,1985,104),(.45,-1,0),(.45,0,1),230,3,40,12,14)
    claw((262,1105,196),(.42,-1,0),(.22,0,1),300,3,50,15,17)
    claw((-352,1140,78),(.12,-1,.35),(-1,0,.35),270,2,54,14,15)
    claw((176,1745,120),(1,.42,-.4),(.7,0,1),230,2,46,12,13)
    claw((-120,1560,120),(-.8,.6,0),(-.4,0,1),180,2,40,11,12)
    claw((110,2170,-430),(.66,-1,0),(.1,.2,-1),460,4,66,16,18)
    claw((-250,1960,-250),(-.5,-1,0),(-.5,0,-1),300,3,52,14,15)
    claw((-346,640,120),(.3,-1,-.4),(-.1,.3,1),190,3,34,10,10)
    claw((330,1090,-160),(.2,-1,0),(.6,0,-1),260,3,46,13,14)
    scar([(92,2290,190),(190,2215,250),(262,2120,240),(300,2030,170)],(.25,.1,1),11)
    scar([(-330,1290,120),(-262,1190,190),(-190,1100,190),(-160,1010,170)],(-.3,0,1),11)
    scar([(-640,1660,120),(-676,1540,150),(-650,1430,250)],(-.7,.2,1),9)
    scar([(-60,2420,-380),(-170,2280,-420),(-230,2110,-380)],(-.2,.3,-1),12)
    FLAYED=((-.60,2.24,-.02,.085,.12,.13,1.15),(.285,1.93,.02,.09,.15,.13,1.0),(-.345,1.22,.06,.09,.12,.13,1.1),(.375,.63,.02,.085,.13,.10,1.05),(-.20,1.50,-.10,.09,.10,.12,.9),(.20,1.98,-.27,.13,.16,.12,.95),(0,1.05,-.62,.09,.22,.13,.9),(-.05,.72,-.95,.12,.12,.22,1.2))
    flesh(B,pale=lambda x,y,z:.95*ramp(z,-.02,.14)*ramp(y,1.38,1.62)*(1-ramp(abs(x),.34,.60))+.35*np.exp(-((y-1.10)/.18)**2)*ramp(z,.02,.14),
        raw=lambda x,y,z:1.25*np.exp(-((x/.15)**2+((y-1.99)/.19)**2))*(z>.05)+.7*np.exp(-((abs(x)-.47)/.07)**2-((y-2.06)/.12)**2)+.95*ramp(z,.0,.06)*np.exp(-((y-1.6)/.17)**2-(x/.030)**2)+.65*np.exp(-((x-.62)/.1)**2-((y-1.42)/.13)**2)+sum(k*np.exp(-((x-a)/ra)**2-((y-b)/rb)**2-((z-c_)/rc)**2) for a,b,c_,ra,rb,rc,k in FLAYED)+.12,hurt=True)
    # ---- head: a cadaver's face deep inside the cowl -------------------------
    H=Clay(0,3.4)
    H.lump('skull',(0,2690,150),(112,124,170),(0,1,0),24).lump('skull',(0,2610,270),(92,100,118),(0,1,.1),26).lump('skull',(0,2560,346),(52,40,86),(0,1,.1),18).lump('skull',(0,2640,352),(26,64,44),(0,1,-.45),16)
    H.add('chest',[(0,2400,30,104),(0,2530,100,86)],24)
    # Brow, cheekbone and maxilla run into each other. Then the sockets are dug out.
    H.pair('skull',(54,2662,352),(27,62,40),(1,.36,-.42),20).pair('skull',(96,2578,322),(24,78,26),(.62,.20,-1),14,(1,0,.6)).pair('skull',(34,2548,398),(17,34,22),(.8,-.35,-.6),12)
    H.pair(None,(60,2618,416),(40,29,54),(.12,1,.1),10,(.25,.05,1),True).pair(None,(62,2616,372),(27,21,30),(0,1,0),8,(.2,0,1),True)
    H.pair(None,(12,2583,432),(12,33,40),(-.34,1,-.1),5,(0,0,1),True).pair(None,(96,2526,326),(30,46,64),(.1,1,.2),14,(1,0,.2),True).pair(None,(142,2650,250),(34,60,80),(0,1,0),20,(1,0,.3),True)
    # Torn cheeks: skin straps left between the skull and the fallen jaw.
    for s in both:
        for x0,x1,z0,z1,r in ((108,88,300,276,14),(101,80,330,306,8)):H.add('skull',M(s,[(x0,2560,z0,r*1.5),((x0+x1)/2-5,2468,(z0+z1)/2-6,r*.7),(x1,2386,z1,r*1.2)]),7)
    flesh(H,pale=lambda x,y,z:1.0*ramp(z,.18,.30),raw=lambda x,y,z:.9*(1-ramp(y,2.505,2.54))*ramp(z,.2,.3)+.55*np.exp(-(((abs(x)-.06)/.03)**2+((y-2.612)/.022)**2))+.2*ramp(-z,-.2,0),rough=.55,seed=9)
    # The jaw hangs unhinged and narrow. Its corners fall, so the mouth never smiles.
    J=Clay(0,3.4)
    J.pair('jaw',(92,2462,262),(17,92,34),(-.16,-1,.40),12,(1,0,.2)).pair('jaw',(60,2372,344),(20,82,30),(-.62,-.24,1),12,(1,0,.6)).lump('jaw',(0,2344,402),(46,34,28),(0,1,.2),14).add('jaw',[(0,2334,404,21),(0,2296,414,15),(0,2258,408,6)],12)
    J.lump('jaw',(0,2352,316),(64,20,84),(0,1,.2),16).lump('jaw',(0,2368,322),(27,13,66),(0,1,.30),7)
    flesh(J,pale=lambda x,y,z:1.0*ramp(z,.24,.33)*(1-ramp(y,2.39,2.41)*(abs(x)<.05)),raw=lambda x,y,z:.95*(abs(x)<.058)*ramp(y,2.36,2.385)*(z<.385),rough=.45,seed=13)
    # ---- hands: a clawed right hand. The left forearm has none, it grows into the blade --
    K=Clay(0,4.2)
    FA=unit(PIV['hand1']-PIV['elbow1']);lat=A3(1,0,0);lat=unit(lat-(lat@FA)*FA);low=np.cross(FA,lat);low=low if low[1]<0 else -low
    vt=-FA;hz=unit(-cos(.62)*low+sin(.62)*lat);side=unit(np.cross(hz,vt));O_=PIV['hand1'];at=lambda u,v,w=0:tuple(O_+hz*u+vt*v+side*w)
    K.add('hand-1',[(-598,1300,364,48),(-604,1212,412,58),(-606,1140,444,48)],14,((1,0,0),.95))
    F_=[(-548,1140,446,-520,1010,520,-512,890,512),(-596,1122,466,-590,972,548,-588,832,530),(-646,1136,452,-668,1000,520,-680,872,500)]
    for a in F_:K.add('claws-1',[(*a[:3],27),(*[(p+q)/2 for p,q in zip(a[:3],a[3:6])],22),(*a[3:6],25),(*[(p+q)/2 for p,q in zip(a[3:6],a[6:])],18),(*a[6:],19)],9)
    K.add('hand-1',[(-556,1240,412,30),(-502,1180,476,24),(-476,1110,520,19)],10)
    # Flesh tapers onto the bone in torn tongues. Tendons run on over the flat of the blade.
    K.add('elbow1',[(*at(6,90),70),(*at(14,-20),60),(*at(26,-130),38),(*at(34,-250),9)],22,((*side,),.80))
    for w_,u0,u1,l,r0 in ((1,58,96,330,17),(1,8,40,430,15),(1,-34,-6,250,13),(-1,54,92,300,16),(-1,4,34,400,15),(-1,-36,-4,270,13)):
        K.add('elbow1',[(*at(u0+(u1-u0)*t,130-(130+l)*t,w_*(58-36*min(1,t*1.5))),r0*(1-.74*t)) for t in np.linspace(0,1,7)],9,sub=2)
    flesh(K,raw=lambda x,y,z:.95*(x>0)*ramp(-y,-1.36,-1.20),rough=.6,seed=17)
    # Ember gland on the right forearm. The engine can use its mouth as a muzzle.
    G=Clay(0,4.)
    G.add('elbow-1',[(-672,1690,20,34),(-732,1580,120,78),(-742,1450,262,98),(-712,1345,380,76)],18).add('elbow-1',[(-650,1560,130,50),(-650,1440,250,50)],24).cut([(-704,1312,424,60),(-722,1390,336,54),(-738,1470,240,24)],8)
    for j in range(7):
        a=j*2*pi/7+.3;u=A3(cos(a),.62*sin(a),.78*sin(a));c=A3(-712,1345,380);f=A3(.14,-.62,.77);G.add('elbow-1',[(*(c+u*70-f*40),20),(*(c+u*84+f*34),19),(*(c+u*58+f*96),12),(*(c+u*22+f*126),3)],8)
    flesh(G,raw=lambda x,y,z:.85*ramp(z,.3,.40)+.12,rough=.8,seed=21)
    # ---- keratin cowl --------------------------------------------------------
    # Broad overlapping plates close into a pointed arch. The brim overhangs the face.
    OG=96;C0,R0=A3(0,2640,96),A3(240+OG,330,400);C1,R1=A3(0,2616,104),A3(202+OG,290,376)
    def ogive(C,Rr,step=None):
        def f(X,Y,Z):
            a,b,c=(np.abs(X-C[0])+OG)/Rr[0],(Y-C[1])/Rr[1],(Z-C[2])/Rr[2];k=np.sqrt(a*a+b*b+c*c);d=k*(k-1)/np.maximum(1e-5,np.sqrt((a/Rr[0])**2+(b/Rr[1])**2+(c/Rr[2])**2))
            return d if step is None else d-step(X,Y,Z)
        return f
    brim=lambda y:np.where(y<2700,226+.80*(y-2470),410+.62*(y-2700))
    def band(X,Y,Z):return (brim(Y)-Z+.20*np.abs(X))/214+.05*np.sin(Y/39.)+.02*np.sin(Y/11.)+.02
    def plates(X,Y,Z):t=band(X,Y,Z);w=t-np.floor(t);return 34*np.exp(-w*2.6)-8
    Q=Clay(3,4.4);lo,hi=A3(-280,2280,-350),A3(280,3020,560)
    Q.fn('skull',ogive(C0,R0,plates),lo,hi,4).add('skull',[(0,2880,430,20),(0,2928,300,34),(0,2938,90,40),(0,2926,-120,32),(0,2914,-350,6)],20,((1,0,0),.42))
    for s in both:
        # Heavy natural horns, swept out and back.
        Q.add('skull',M(s,[(120,2758,170,62),(215,2816,118,61),(324,2862,36,51),(406,2934,-78,37),(434,3010,-200,21),(418,3056,-280,5)]),24)
        Q.add('skull',M(s,[(170,2844,16,36),(224,2902,-68,26),(251,2954,-182,6)]),16)
        # The lower corner of the cowl grows into one broad pointed plate.
        Q.add('skull',M(s,[(206,2560,120,88),(222,2450,96,84),(226,2350,92,48),(214,2262,108,5)]),20,((1,.08,.25),.30))
        Q.add('skull',M(s,[(212,2560,-60,96),(232,2440,-70,80),(240,2340,-56,40),(238,2270,-40,5)]),20,((1,.08,-.2),.30))
    Q.fn(None,ogive(C1,R1),lo,hi,6,True).fn(None,lambda X,Y,Z:(brim(Y)-Z+0*X)*.75,(-330,2260,60),(330,3020,640),5,True).fn(None,lambda X,Y,Z:np.where(np.abs(X)<168,Y-2410+.3*np.abs(X)+.18*Z,60.)+0*Z,(-330,2180,-360),(330,2480,640),8,True)
    rs=np.random.RandomState(8)
    for i in range(11):
        y=2450+430*(i+.5)/11;s=1 if i%2 else -1;z=float(brim(np.array(y)));g=1-((y-2631)/306)**2-((z-120)/415)**2
        if g>.03:x=max(0,(218+OG)*math.sqrt(g)-OG);r=10+17*rs.rand();Q.cut([(x*s*1.05,y,z+4,r),(x*s*.95,y+6,z-r*1.8,r*.35)],4,sub=1)
    for i,(y,l) in enumerate(((2560,46),(2618,74),(2668,40),(2716,92),(2768,52),(2818,70))):
        z=float(brim(np.array(y)))-16;g=1-((y-2640)/326)**2-((z-96)/396)**2
        if g<.02:continue
        x=max(0,(236+OG)*math.sqrt(g)-OG)
        for s in both:o=A3(.75*s*min(1,x/150),.16+(y-2655)/420,.60);o/=np.linalg.norm(o);p=A3(x*s,y,z);l_=l*(.8+.4*rs.rand());Q.add('skull',[(*(p-o*26),21),(*(p+o*l_*.4),13),(*(p+o*l_+A3(0,.12*l_,0)),2.5)],14,sub=2)
    def growth(p,nor):
        # Growth lines follow each plate edge; a few cracks cross them.
        w=band(*p.T);w=w-np.floor(w);hornc=ramp(abs(p[:,0]),215,260);r=np.linalg.norm(p-A3(0,2700,120),axis=1);return (1-hornc)*(1.5*np.sin(w*52+2*perlin(p/70,5))*ramp(w,.05,.3)-6*np.exp(-(perlin(p*[1/70,1/70,1/260],77)/.045)**2))+hornc*(3.2*np.sin(r/8.5+2*perlin(p/60,6)))
    def plate_edge(p):
        w=band(*p.T);w=w-np.floor(w);h=ramp(abs(p[:,0]),225,262);return .80*(1-h)*np.exp(-w*13)+.75*h*ramp(np.linalg.norm(p-A3(0,2700,120),axis=1),380,560)
    hard(Q,relief=growth,edge=plate_edge,rough=.42)
    # ---- the scythe ----------------------------------------------------------
    # One bone from the elbow to the tip: it surfaces halfway down the forearm and hooks like a talon.
    Z=Clay(1,4.2)
    def arc(a,b,sag):
        a,b=A3(*a),A3(*b);d=b-a;L=np.linalg.norm(d);m=(a+b)/2;n=A3(-d[1],d[0])/L;n=n if n[0]>0 else -n;r=(L*L/4+sag*sag)/(2*sag);return m-n*(r-sag),r
    TIP=(-215,-1175);(cO,rO),(cI,rI)=arc((112,330),TIP,300),arc((-40,95),TIP,150)
    def plane(X,Y,Z_):X,Y,Z_=X-O_[0],Y-O_[1],Z_-O_[2];return X*hz[0]+Y*hz[1]+Z_*hz[2],X*vt[0]+Y*vt[1]+Z_*vt[2],X*side[0]+Y*side[1]+Z_*side[2]
    def edge_gap(X,Y,Z_):u,v,w=plane(X,Y,Z_);return np.sqrt((u-cI[0])**2+(v-cI[1])**2)-rI
    def crescent(X,Y,Z_):
        u,v,w=plane(X,Y,Z_);do=np.sqrt((u-cO[0])**2+(v-cO[1])**2)-rO;di=np.sqrt((u-cI[0])**2+(v-cI[1])**2)-rI
        th=2.4+np.clip(di,0,95)*.19-np.clip(di-120,0,80)*.10;return np.maximum(np.maximum(do,-di),(np.abs(w)-th)*.93)
    corners=np.array([O_+hz*u+vt*v+side*w for u in (-270,400) for v in (-1230,380) for w in (-44,44)])
    Z.fn('elbow1',crescent,corners.min(0),corners.max(0),4)
    # Spurs along the spine and a knuckle of bone where the hand used to be.
    for i in range(7):
        v=235-185*i;u=cO[0]+math.sqrt(max(1,rO**2-(v-cO[1])**2));l=74-9*i;q=lambda a,b:tuple(O_+hz*a+vt*b);Z.add('elbow1',[(*q(u-34,v-20),26),(*q(u+l*.35,v+l*.35),15),(*q(u+l*.7,v+l),3)],14,(side,.6),sub=3)
    Z.add('elbow1',[(*at(74,330),30),(*at(88,210),56),(*at(72,70),76),(*at(66,-90),74),(*at(84,-300),50),(*at(104,-520),16)],24,((*side,),.60))
    Z.add('elbow1',[(*at(-22,120),34),(*at(-22,-20),44),(*at(-6,-190),24),(*at(16,-330),7)],20,((*side,),.70))
    rs=np.random.RandomState(21)
    for i in range(7):
        v=-60-960*(i+.5)/7;u=cI[0]+math.sqrt(max(1,rI**2-(v-cI[1])**2));l=9+20*rs.rand();q=lambda a,b:tuple(O_+hz*a+vt*b);Z.cut([(*q(u-6,v),l),(*q(u+l*1.2,v+l*.8),l*.3)],3,(side,3.),sub=1)
    Z.add('elbow1',[(660,1710,-30,66),(700,1800,-150,50),(730,1920,-300,28),(734,2030,-420,5)],18,((1,0,0),.7))
    S_=Clay(3,4.4)
    x,y,z,r=TAIL[-1];S_.add('hips',[(x-10,y-22,z+50,25),(x+6,y+22,z-28,34),(x+42,y+120,z-86,34),(x+92,y+238,z-64,24),(x+128,y+330,z+26,11),(x+138,y+372,z+92,2.6)],10,((1,.1,.2),.42)).add('hips',[(x,y+10,z-10,22),(x-34,y+64,z-74,13),(x-46,y+92,z-128,3)],9,sub=3)
    for i,(c,r,ax) in enumerate((((452,2368,-18),(134,128,158),(.62,1,0)),((580,2288,-12),(116,160,162),(1,.46,0)),((652,2136,-14),(96,160,140),(1,.06,0)),((672,1980,-22),(80,140,112),(1,-.06,0)))):
        n=A3(*ax);n/=np.linalg.norm(n);dn=A3(n[1],-n[0],0);c=A3(*c)+n*8
        S_.lump('arm1',c,(r[0]*.42,r[1],r[2]),dn,6,(0,0,1)).add('arm1',[(*(c+dn*r[1]*.55),r[0]*.36),(*(c+dn*r[1]*1.02+n*20),r[0]*.17),(*(c+dn*r[1]*1.32+n*44),3)],16,sub=3)
    for (c,r,t) in (((716,1640,30),(30,140,84),0),((716,1530,118),(28,140,78),1),((690,1420,214),(26,130,66),2)):S_.lump('elbow1',c,r,(.10-.12*t,-1,.75),7,(0,.6,1)).add('elbow1',[(c[0]+6,c[1]+20,c[2]-20,26),(c[0]+44,c[1]+96,c[2]-92,15),(c[0]+58,c[1]+168,c[2]-150,3)],14,sub=3)
    hard(S_,seed=81,relief=lambda p,nor:1.6*np.sin(p[:,1]/9.5+1.8*perlin(p/80,6)),edge=lambda p:.55*ramp(perlin(p/50,8),.1,.5),rough=.6)
    def blade_edge(p):
        g=edge_gap(*p.T);u,v,w=plane(*p.T);on=(np.abs(w)<30)*(v<40)*(u<330);return on*(1.0*np.exp(-np.maximum(g-2,0)/34))
    def blade_relief(p,nor):
        g=edge_gap(*p.T);u,v,w=plane(*p.T);on=(np.abs(w)<30)*(v<60);return on*(2.2*np.sin(g/9.5+1.5*perlin(p/90,4))*ramp(g,40,90)-7*np.exp(-((g-52-14*perlin(p/160,9))/6)**2))
    hard(Z,seed=60,relief=blade_relief,edge=blade_edge,rough=.45,tones=(0xc3967a,0x63402f),stain=lambda p:.88*(plane(*p.T)[1]<-250)*(p[:,2]>300)*ramp(perlin(p*[1/60,1/150,1/60],91)+.75*np.exp(-np.maximum(edge_gap(*p.T),0)/46)+.35*ramp(-plane(*p.T)[1],600,1000),.42,.78))
    # ---- claws, teeth, dorsal thorns, ribs around the heart --------------------
    N=Clay(3,3.6)
    for a in F_:
        x,y,z=a[6:];N.add('claws-1',[(x,y+18,z+2,17),(x-2,y-70,z+16,16),(x-4,y-158,z-16,10),(x-4,y-214,z-74,2)],5,((1,0,0),.7))
    N.add('hand-1',[(-476,1112,518,15),(-466,1040,540,12),(-474,968,520,2)],5)
    for s in both:
        L=Limb(N,s)
        for x1,z1 in TOES:o=(x1-346)*.16;L.add('paw',[(x1-o*.3,62,z1-26,36),(x1+o*.6,56,z1+44,27),(x1+o*1.4,8,z1+112,4)],7)
        L.add('paw',[(338,66,-176,31),(337,40,-236,20),(337,8,-272,4)],8).add('shin',[(342,322,-172,38),(342,366,-250,25),(343,440,-300,4)],12)
        # Keratin caps the knee and runs down the shin like a greave.
        L.lump('thigh',(301,856,256),(70,78,42),(0,1,-.10),8).add('thigh',[(301,884,272,36),(303,944,292,20),(304,1000,288,4)],14)
        for x,y,z,w,h in ((307,764,268,60,64),(316,672,214,53,62),(325,584,150,44,58),(332,506,84,35,50)):L.lump('shin',(x,y,z),(w,h,30),(.06,-1,-.50),5).add('shin',[(x,y+h*.35,z+14,w*.34),(x,y+h*.95,z+36,w*.20),(x,y+h*1.25,z+44,3)],10)
    hard(N,seed=50,rough=.7,relief=lambda p,nor:2.0*ramp(p[:,1],470,540)*np.sin(p[:,1]/7.5+2*perlin(p/70,6)),edge=lambda p:.6*ramp(p[:,1],470,540)*ramp(perlin(p/45,8),.05,.5))
    T_=Clay(1,2.6)
    for s in both:
        # Uneven fangs with clear gaps. Neighbours must not fuse into a slab.
        for i,(lu,ll) in enumerate(((50,44),(88,78),(46,40),(68,56))):
            t=(i+.5)/4;x=2+58*t;z=430-100*t*t;l=lu*(.92+.16*R.rand());a=5*(R.rand()-.5);T_.add('skull',M(s,[(x*.92,2542,z-12,7.5),(x*.94+a*.4,2530-l*.5,z+4,6.2),(x*.92+a,2526-l,z-6,1.3)]),1.5,sub=3)
            x=3+56*t;z=424-94*t*t;l=ll*(.92+.16*R.rand());a=5*(R.rand()-.5);T_.add('jaw',M(s,[(x,2350+18*t,z-10,7.5),(x*1.03+a*.4,2362+18*t+l*.5,z+4,6.2),(x*1.02+a,2362+18*t+l,z-4,1.3)]),1.5,sub=3)
    hard(T_,seed=44,rough=.2,tones=(0xd6c8a6,0xa48a62),stain=lambda p:.8*ramp(perlin(p/26,93)+.9*np.exp(-np.minimum(abs(p[:,1]-2532),abs(p[:,1]-2366))/14),.42,.8))
    V=Clay(1,4.6)
    for i in range(9):
        t=i/8;y=2500-1050*t;z=np.interp(y,[1400,1700,2000,2250,2400,2500],[-190,-232,-355,-455,-430,-385]);l=60+150*sin(pi*(.18+.72*(1-t)))**1.5;V.add('chest' if y>1500 else 'hips',[(0,y,z+34,34),(0,y+l*.22,z-l*.5,20),(0,y+l*.10,z-l,3)],12,((1,0,0),.62))
    for s in both:
        for y0,y1,l in ((2098,2062,.86),(2030,1998,.72),(1952,1938,.8),(1890,1886,.6)):V.add('chest',M(s,[(172,y0,214,20),(124,y0-6,300,17),(122-90*l,(y0+y1)/2,350,12),(110-100*l,y1,346,3)]),8)
    c=smooth_curve(TAIL,10);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c[:,:3],axis=0),axis=1))];n=19
    for i in range(n):
        t=(i+.5)/n*d[-1];x,y,z,r=(np.interp(t,d,c[:,j]) for j in range(4));u=A3(*(np.interp(min(d[-1],t+20),d,c[:,j])-np.interp(t-20,d,c[:,j]) for j in range(3)));u/=np.linalg.norm(u);up=np.cross(u,A3(1,0,0));up=up if up[1]>0 else -up;c0=A3(x,y,z);bare=i/n>.50;q=c0+up*(0 if bare else r*.62)
        V.lump('hips',q,((r*1.02 if bare else r*.42),(d[-1]/n)*.44,(r*.92 if bare else r*.5)),u,5,up)
        l=(34+66*sin(pi*min(1,(i+2.5)/(n+2))))*(.75+.3*(i%2));b=q+up*r*(.55 if bare else .25);V.add('hips',[(*b,r*.38+5),(*(b+up*l*.5-u*-l*.22),r*.2+4),(*(b+up*l*.86+u*l*.62),2.6)],7,sub=2)
        if bare:
            for S in both:side_=np.cross(up,u)*S;V.add('hips',[(*(c0+side_*r*.6),r*.34),(*(c0+side_*r*1.55+u*r*.7),3)],5,sub=1)
    hard(V,seed=47)
    # ---- few forged implants ---------------------------------------------------
    I=Clay(2,3.8)
    ring(I,'elbow-1',(-738,1475,236),(.05,-.66,.75),103,13);ring(I,'elbow-1',(-728,1580,122),(.1,-.62,.78),86,10)
    for i,y in enumerate((1690,1622,1556,1492)):
        z=112-(1690-y)*.14;t=(8,-10,6,-4)[i];I.add('viscera',[(-66,y-t,z-10,10),(-64,y-t,z+36,10),(0,y,z+48,10.5),(64,y+t,z+36,10),(66,y+t,z-10,10)],4,sub=3)
    for q,d,l,o in (((-330,2330,-250),(-.35,.75,-.55),150,'chest'),((150,2060,-400),(.25,.25,-1),170,'chest'),((318,1180,-150),(.55,.35,-1),120,'thigh1'),((-452,2370,40),(-.35,1,.35),110,'chest')):
        q,d=A3(*q),unit(d);I.add(o,[(*(q-d*50),13),(*(q+d*l*.5),12),(*(q+d*l),9.5)],3,(np.cross(d,A3(0,0,1))+A3(.01,0,0),.45),sub=2)
    hard(I,seed=52)
    L=Clay(2,4.)
    L.add('elbow-1',[(-728,1610,90,17),(-752,1700,-10,17),(-722,1800,-110,17)],4).add('arm-1',[(-722,1800,-110,17),(-690,1990,-190,17),(-560,2200,-250,17)],4).add('chest',[(-560,2200,-250,17),(-400,2330,-340,17),(-240,2300,-430,18),(-110,2180,-440,20)],4)
    hard(L,seed=54,rigid=False)
    # ---- torn hide hanging like a shroud ---------------------------------------
    shred('hips',(0,1404,66),(200,0,0),540,(0,0,1),86,36,None,.5,9.)
    for i,a in enumerate((92,124,236,268)):
        r=radians(a);x,z=190*sin(r),-90+165*cos(r);s=1 if x>0 else -1;shred('hips',(x,1400,z),(215*cos(r),0,-215*sin(r)),640+220*R.rand(),(sin(r),0,cos(r)),95,31+i,f'thigh{s}' if abs(x)>70 else None,.55)
    for i,(x,l,w) in enumerate(((-330,620,230),(-170,980,270),(10,820,250),(180,1060,270),(330,700,230))):shred('chest',(x,2400-.55*abs(x),-400+.55*abs(x)),(w,0,w*.0016*x),l,(x*.0016,0,-1),70,51+i)
    shred('elbow1',(676,1590,40),(20,-150,150),300,(1,0,-.2),26,71)
    for q,w_,l,o,b in (((-352,1196,84),(20,0,120),150,(-1,0,.2),'thigh-1'),((-300,1180,176),(110,0,60),120,(-.4,0,1),'thigh-1'),((292,1880,60),(60,0,-130),150,(1,0,.3),'chest'),((-640,2190,20),(20,0,130),130,(-1,0,.1),'arm-1')):shred(b,q,w_,l,o,14,int(90+l+q[1])%97,None,.5,5.)
    shred('elbow1',(650,1440,190),(10,-110,110),220,(1,0,-.2),16,73)

    # ---- emissive organs -------------------------------------------------------
    ember('heart',[[(0,2064,270,44),(6,2005,282,68),(-4,1930,276,42)],[(-40,2040,280,36),(-30,1980,290,40)]],0xf44d10,9.,rough=7)
    for s in both:ember('skull',[M(s,[(44,2609,392,4.5),(58,2614,391,8.5),(74,2623,380,4)])],0xff8a3c,3.6)
    ember('elbow-1',[[(-738,1480,236,50),(-722,1390,334,56),(-708,1340,392,44)]],0xff6a1c,8.,rough=6)

    # ---- assemble, reduce, bake and pack ---------------------------------------
    return K_.finish([(.058,-.390,2.614)])

def warden(offset):
    # The Warden, jailer of the foundry. An old brute on goat legs whose right forearm was
    # replaced by a breaching gun. Iron holds it together: a cage bolted over the open
    # chest, plates riveted into the muscle, staples across the belly, half a helm grown into the skull.
    label='Warden';both=(-1,1)
    R=np.random.RandomState(4112)
    GUN=unit((-.01,-.60,.80));E_=A3(-830,1730,-75);NW=A3(880,1190,215)
    # Sculpted around the pelvis. The soles rest at GY and everything rises by that much at the end.
    GY=-170;HS=1.02;OW=A3(740,1165,205);hp=lambda c:NW+(A3(*c)-OW)*HS
    FING=[((672,1004,300),(660,900,352),(664,810,300)),((722,986,312),(718,876,372),(716,776,314)),((772,988,304),(778,882,362),(774,786,304)),((818,1010,280),(834,916,326),(826,834,276))]
    TH=(A3(664,1112,268),A3(612,1020,346),A3(628,922,360))
    BONES=[["hips",None,0,1270,-70],["spine1","hips",0,1430,-100],["spine2","spine1",0,1690,-130],["chest","spine2",0,1960,-140],["heart","chest",0,1996,251],["viscera","spine1",0,1560,150],["neck","chest",0,2350,40],["skull","neck",0,2480,215],["jaw","skull",0,2420,285]]
    for s in both:
        BONES+=[[f"clav{s}","chest",150*s,2290,-40],[f"arm{s}",f"clav{s}",575*s,2270,-40],[f"elbow{s}",f"arm{s}",830*s,1730,-75]]
        if s>0:BONES+=[["hand1","elbow1",*NW],["claws1","hand1",*hp((746,997,299))],["tips1","claws1",*hp((747,893,353))],["thumb1","hand1",*hp((640,1066,306))],["link1","hand1",1012,1204,178],["link2","link1",1022,1040,158]]
        else:BONES+=[["hand-1","elbow-1",*(round(float(v),1) for v in E_+GUN*150)],["barrel-1","hand-1",*(round(float(v),1) for v in E_+GUN*520)]]
        BONES+=[[f"thigh{s}","hips",285*s,1250,-70],[f"shin{s}",f"thigh{s}",425*s,815,250],[f"hock{s}",f"shin{s}",440*s,300,-215],[f"paw{s}",f"hock{s}",462*s,10,10]]
    NAMES=[b[0] for b in BONES];IDX={n:i for i,n in enumerate(NAMES)};PIV={b[0]:A3(*b[2:]) for b in BONES};BONES=[[n,p,*(round(float(v),1) for v in (x,y-GY,z))] for n,p,x,y,z in BONES]
    AX={n:((0,1000,-60),(0,2000,-60),3) for n in ('hips','spine1','spine2','chest','viscera')};AX.update({n:((0,2300,0),(0,2450,400),2) for n in ('neck','skull','jaw')});AX['heart']=((0,1000,200),(0,2000,200),2)
    for s in both:
        AX[f'clav{s}']=((0,1000,-40),(0,2000,-40),3)
        chain=[f'arm{s}',f'elbow{s}',f'hand{s}']+(['claws1','tips1'] if s>0 else ['barrel-1'])
        for a,b in zip(chain,chain[1:]+chain[-1:]):AX[a]=(PIV[a],PIV[b],1) if a!=b else (AX[chain[-2]][0],PIV[a],1)
        chain=[f'thigh{s}',f'shin{s}',f'hock{s}',f'paw{s}']
        for a,b in zip(chain,chain[1:]):AX[a]=(PIV[a],PIV[b],1)
        AX[f'paw{s}']=((462*s,-100,-100),(462*s,-100,300),1)
    AX['thumb1']=(PIV['hand1'],PIV['thumb1'],1)
    for n in ('link1','link2'):AX[n]=((1016,1240,150),(1016,940,150),1)
    FAM={};[FAM.update({n:'leg'}) for n in NAMES if n.rstrip('-1') in ('thigh','shin','hock','paw')];[FAM.update({n:'arm'}) for n in NAMES if n.rstrip('-1') in ('arm','elbow','hand','claws','tips')]
    def weigh(p,own,e,times=10):
        W=np.zeros((len(p),len(NAMES)));name=np.array(NAMES)[own];fam=np.array([FAM.get(n,'trunk') for n in NAMES])[own];s=np.where(p[:,0]>0,1,-1);q=p.copy();q[:,0]=abs(q[:,0])
        def chain(m,first,steps):
            # Walk down a limb. Each joint hands its share over inside a planar band.
            left=np.ones(len(p));prev=first
            for nm,piv,ax,band in steps:
                t=across(q,piv,ax,band)*left
                for S in both:
                    z=m&(s==S)
                    if z.any():W[z,IDX[prev.replace('#',str(S))]]+=(left-t)[z]
                left=t;prev=nm
            for S in both:
                z=m&(s==S)
                if z.any():W[z,IDX[prev.replace('#',str(S))]]+=left[z]
        chain(fam=='leg','hips',[('thigh#',PIV['thigh1']+A3(0,10,0),(.30,-.93,.16),165),('shin#',PIV['shin1'],(.13,-.98,-.10),112),('hock#',PIV['hock1'],(.04,-.95,-.30),70),('paw#',PIV['paw1'],(.03,-.86,.50),50)])
        arm=fam=='arm';up=[('arm#',PIV['arm1']+A3(-20,0,0),(.86,-.50,0),130),('elbow#',PIV['elbow1'],(.20,-.95,.22),100)]
        chain(arm&(s>0),'clav#',up+[('hand#',PIV['hand1'],(.03,-.90,.43),52),('claws#',PIV['claws1'],(.03,-.90,.43),26),('tips#',PIV['tips1'],(.0,-.88,-.48),20)]);chain(arm&(s<0),'clav#',up)
        z=name=='thumb1'
        if z.any():t=across(p,PIV['thumb1'],(-.45,-.70,.55),34);W[z]=0;W[z,IDX['hand1']]=1-t[z];W[z,IDX['thumb1']]=t[z]
        z=np.char.startswith(name,'link')
        W[z]=0;W[z,own[z]]=1
        m=fam=='trunk';m&=(name!='thumb1')&~z;y=p[:,1];base=np.ones(len(p));prev='hips'
        for nm,lo,hi in (('spine1',1330,1530),('spine2',1560,1810),('chest',1830,2090)):t=ramp(y,lo,hi);W[m,IDX[prev]]+=(base-base*t)[m];base=base*t;prev=nm
        nk=across(p,PIV['neck'],(0,.55,.84),110)*ramp(y,2200,2340)*(1-ramp(q[:,0],230,330));sk=across(p,PIV['skull'],(0,.45,.89),70)*(1-ramp(q[:,0],240,330));cl=ramp(q[:,0],150,420)*ramp(y,1880,2120)*(1-nk)
        c=base*(1-nk)*(1-cl);W[m,IDX['chest']]+=c[m];W[m,IDX['neck']]+=(base*nk*(1-sk))[m];W[m,IDX['skull']]+=(base*nk*sk)[m]
        for S in both:z=m&(s==S);W[z,IDX[f'clav{S}']]+=(base*(1-nk)*cl)[z]
        # The belly hangs from the spine and swings on its own.
        b=.34*ramp(p[:,2],20,220)*np.exp(-((y-1560)/190)**4)*m;W*=(1-b)[:,None];W[:,IDX['viscera']]+=b
        for z_,nm in ((name=='jaw','jaw'),(name=='skull','skull')):
            t=.0 if nm=='skull' else 0;W[z_]=0;W[z_,IDX[nm]]=1
        z=name=='skull';t=sk;W[z]=0;W[z,IDX['neck']]=1-t[z];W[z,IDX['skull']]=t[z]
        W=relax(W,e,times)
        for k in (6,3):
            third=np.sort(W,axis=1)[:,-3][:,None];W=np.maximum(0,W-third);W/=np.maximum(1e-9,W.sum(1))[:,None];W=relax(W,e,k)
        return W
    PAL=dict(skin=(0x7d5f4c,0x513a2e,0x33241f),pale=(0xa58a6c,0x7a5d47),raw=(0x5a100c,0xa8432f),fat=0x8f7752,vein=0x2e1c22,bone=(0xb9a37f,0x7a6549),horn=(0x2f2723,0x5f5043),edge=0xd9c4a2)
    SEATS=((830,1730,-20),(880,1190,225),(520,2060,80),(150,2390,150),(300,1420,80),(425,800,320))
    soot=lambda x,y,z:ramp(x,.66,.80)*ramp(-y,-1.32,-.95)*.45+ramp(-y,-.95,-.20)*.45+ramp(-x,.70,.82)*ramp(-y,-1.78,-1.53)*.6
    K_=atelier(label,offset,BONES,AX,weigh,PAL,SEATS,soot);Clay,claw,scar,flesh,hard,ring,shred,ember,parts=K_.Clay,K_.claw,K_.scar,K_.flesh,K_.hard,K_.ring,K_.shred,K_.ember,K_.parts
    M=lambda s,rows:[(x*s,y,z,r) for x,y,z,r in rows]
    # ---- body ----------------------------------------------------------------
    def body(h):
        B=Clay(0,h)
        # A wedge of muscle: narrow waist, barrel of ribs, traps that swallow the neck.
        B.lump('hips',(0,1300,-75),(292,200,222),k=50).lump('chest',(0,1990,-80),(440,360,322),k=50).lump('spine2',(0,1640,-50),(272,330,212),k=60)
        B.lump('chest',(0,2320,-245),(400,310,272),(0,1,.25),60).pair('chest',(300,2430,-115),(196,350,176),(1,-.52,.06),40).pair('chest',(150,2470,-60),(150,190,170),(.4,1,.2),40)
        B.pair('chest',(245,2140,-385),(165,320,112),(.25,1,.18),30,(.2,0,-1)).pair('spine2',(112,1690,-232),(92,420,86),(.05,1,.02),24,(0,0,-1))
        # Pectorals in two heads over the wound, lats that flare under the arms.
        B.pair('chest',(262,2085,205),(150,262,122),(1,.30,-.34),18).pair('chest',(330,2218,140),(126,286,130),(1,.12,-.32),18)
        B.pair('chest',(424,1975,-140),(150,372,222),(.36,1,.02),36).pair('spine2',(292,1700,-60),(96,270,176),(.34,1,.02),30)
        for s in both:
            # Abdominal plates, obliques and serratus fingers.
            for y,x,w_,d_ in ((1806,82,84,62),(1694,78,80,58),(1584,74,76,56),(1474,66,72,56)):B.lump('spine2',(x*s,y,150-.08*(1806-y)),(w_,60,d_),(0,1,0),13)
            B.lump('spine1',(70*s,1375,150),(84,104,56),(.12,1,-.2),16);B.lump('spine1',(228*s,1520,62),(96,236,146),(.30,1,.10),20);B.lump('spine1',(196*s,1372,118),(74,150,74),(-.72,1,-.2),18)
            for j in range(5):y=2010-74*j;B.add('chest',M(s,[(430-10*j,y+58,-90,24),(436-22*j,y+8,60,30),(352-18*j,y-34,176,24),(250-10*j,y-58,238,10)]),15)
            B.add('chest',M(s,[(60,2330,80,60),(220,2372,70,56),(400,2370,20,48)]),22)
            big=1.10 if s<0 else 1.04
            # Shoulder in three heads, upper arm with its biceps and triceps.
            B.lump(f'arm{s}',(672*s,2268,-40),(244*big,252,244*big),(s*.5,-1,0),k=50)
            B.lump(f'arm{s}',(668*s,2182,120),(122,282,112),(s*.42,-1,-.25),k=11).lump(f'arm{s}',(806*s,2170,-30),(122,292,142),(s*.18,-1,0),k=11).lump(f'arm{s}',(684*s,2172,-190),(118,270,106),(s*.42,-1,.12),k=11)
            B.add(f'arm{s}',M(s,[(622,2270,-40,172),(760,2000,-55,134),(830,1735,-75,116)]),40)
            B.lump(f'arm{s}',(780*s,1960,76),(124,236,122),(s*.20,-1,-.05),k=10).lump(f'arm{s}',(764*s,1956,-200),(126,276,116),(s*.22,-1,.14),k=10).lump(f'arm{s}',(880*s,1906,-70),(82,216,100),(s*.12,-1,.03),k=10)
            B.lump(f'elbow{s}',(840*s,1718,-160),(86,94,74),k=20)
        # Left forearm: a slab of muscle down to a fist that hangs beside the knee.
        B.add('elbow1',[(831,1735,-75,120),(854,1590,-5,146),(872,1400,112,122),(880,1250,190,90),(880,1180,216,80)],32)
        B.lump('elbow1',(938,1570,30),(106,252,128),(.08,-1,.42),k=10).lump('elbow1',(784,1550,50),(98,246,118),(.12,-1,.46),k=10).lump('elbow1',(868,1495,154),(102,236,78),(.04,-1,.50),k=10).add('elbow1',[(876,1500,-50,46),(886,1360,52,36),(888,1220,136,30)],14)
        # Cords of vein over the biceps, the forearms, the shoulders and the groin.
        B.add('arm1',[(642,2350,160,10),(730,2175,224,12),(746,2015,190,13),(794,1875,158,12),(782,1765,70,8)],7).add('arm1',[(746,2015,190,11),(836,1925,130,10),(900,1825,66,6)],6)
        B.add('elbow1',[(800,1720,60,8),(794,1620,158,12),(836,1510,222,13),(848,1360,248,12),(856,1240,290,8)],7).add('elbow1',[(836,1510,222,10),(924,1430,230,11),(946,1320,244,8)],6)
        for s in both:B.add('chest',M(s,[(120,2350,200,8),(240,2335,240,11),(340,2255,270,11),(410,2135,255,7)]),6);B.add('spine1',M(s,[(230,1500,196,7),(188,1420,210,9),(150,1330,214,7)]),6)
        # The right forearm ends in a stump that disappears into the gun.
        B.add('elbow-1',[(*E_,136),(*(E_+GUN*90),146),(*(E_+GUN*210),136),(*(E_+GUN*300),110)],34)
        for s in both:
            L=lambda o,rows,k,**kw:B.add(o+str(s),M(s,rows),k,**kw)
            U=lambda o,c,r,ax,k:B.lump(o if o=='hips' else o+str(s),(c[0]*s,*c[1:]),r,(ax[0]*s,*ax[1:]),k)
            # Pillars of legs: haunch, quadriceps in three heads, knee carried forward, a thick shank back to the hock.
            L('thigh',[(250,1290,-80,228),(330,1120,30,240),(398,940,156,204),(426,826,232,166)],44)
            U('thigh',(364,1070,186),(140,345,132),(.24,-1,.66),13);U('thigh',(498,1070,62),(118,340,168),(.10,-1,.52),14);U('thigh',(436,905,262),(92,170,84),(.10,-1,.40),12);U('thigh',(300,905,210),(86,170,92),(.34,-1,.40),12)
            U('thigh',(362,1080,-182),(174,350,150),(.22,-1,.62),18);U('hips',(238,1330,-232),(204,224,164),(.25,-1,.10),30);U('thigh',(236,1020,56),(102,270,132),(.34,-1,.50),18)
            L('shin',[(425,826,236,166),(432,690,126,178),(438,500,-56,148),(441,310,-200,120)],28)
            U('shin',(512,690,14),(110,280,138),(.02,-1,-.95),12);U('shin',(368,680,4),(100,264,130),(.04,-1,-.95),12);U('shin',(430,710,212),(80,206,74),(.02,-1,-.80),14);U('shin',(426,826,316),(92,96,70),(0,1,.1),16)
            L('shin',[(442,540,-150,56),(442,420,-240,54),(440,306,-300,60)],18)
            L('hock',[(440,316,-210,124),(447,190,-128,112),(456,80,-44,106),(462,14,10,118)],20);L('hock',[(441,306,-288,56),(450,166,-172,44),(460,40,-70,52)],14)
            for o in (-1,1):L('hock',[(446+o*80,270,-146,24),(452+o*78,150,-66,24),(458+o*78,40,18,28)],10)
            L('paw',[(462,10,10,112),(464,-46,56,124),(465,-92,104,112)],20)
        # Cuts that read from afar: sternum, under the chest, between the shoulder heads, groin.
        B.pair(None,(468,2095,216),(20,200,50),(.30,1,-.22),16,(.5,0,1),True).pair(None,(262,1958,268),(16,215,40),(1,.24,-.30),14,(0,0,1),True)
        B.cut([(0,1800,232,10),(0,1600,218,12),(0,1420,214,10)],14).cut([(0,2360,-560,30),(0,2100,-480,30),(0,1760,-330,26),(0,1500,-290,16)],26).cut([(0,2250,250,16),(0,2140,310,26)],20)
        # The open chest.
        B.cut([(0,2110,350,84),(0,2000,345,130),(0,1890,350,90)],22,((0,0,1),.95))
        B.add('neck',[(0,2320,-60,268),(0,2400,70,226),(0,2462,180,172)],50).pair('neck',(164,2385,112),(82,220,100),(.35,-.7,1),16).pair('neck',(58,2340,190),(42,150,44),(.1,-1,.35),12)
        return B
    # A coarse proxy lets every wound, tuft and staple sit on the real surface.
    PX=body(13.);pp,pt,po=PX.build();pn=facing(pp,pt)
    def onto(x,y,d,near=None):
        # Outermost point seen from direction d, at two coordinates across it.
        d=unit(d);u=unit(np.cross(A3(0,1,0),d));v=np.cross(d,u);q=pp-0;aim=A3(x,y);k=np.hypot(q@u-aim[0],q@v-aim[1]*v[1]-0*q[:,0]);m=(pn@d>.1)&(True if near is None else np.isin(po,[IDX[n] for n in near]))
        k=np.where(m,k,1e9);near=np.argsort(k)[:12];i=near[np.argmax((pp[near]@d))];return pp[i],pn[i]
    def front(x,y):return onto(x,y,(0,0,1))
    def back(x,y):return onto(-x,y,(0,0,-1))
    def rake(at,d,length,count,gap,w,deep):p_,n_=at;claw(p_,d,n_,length,count,gap,w,deep)
    rake(front(250,2150),(-.75,-.75,0),420,4,56,16,20);rake(front(-190,1600),(.8,-1,0),360,3,54,16,18);rake(front(190,1500),(.9,-.35,0),220,3,44,12,13)
    rake(onto(-60,2120,(1,0,.25)),(0,-1,.2),330,3,52,15,18);rake(onto(60,2050,(-1,0,.4)),(0,-1,.25),260,3,46,13,15);rake(onto(-20,1500,(1,0,.3)),(0,-1,.4),300,3,46,14,16)
    rake(back(210,2330),(.8,-1,0),520,4,70,18,22);rake(back(-220,2050),(-.6,-1,0),380,3,58,16,18);rake(back(120,1660),(1,-.3,0),320,3,50,14,15)
    rake(onto(0,1080,(.7,0,1)),(.2,-1,0),340,3,54,16,18);rake(onto(0,1000,(-.4,0,1)),(-.3,-1,0),280,2,52,14,16)
    def weal(points,face,w):
        q=[face(x,y) for x,y in points];scar([p_ for p_,_ in q],np.mean([n_ for _,n_ in q],0),w)
    BELLY=[(-150,1790),(-96,1700),(-40,1610),(10,1520),(74,1440),(150,1380)]
    weal(BELLY,front,17);weal([(330,2300),(300,2190),(330,2080),(290,1980)],front,14);weal([(-320,2260),(-230,2190),(-210,2090)],front,12);weal([(240,1760),(200,1700),(180,1620)],front,11);weal([(-60,2420),(-170,2300),(-150,2140),(-240,1980)],back,16);weal([(250,1900),(160,1800),(190,1690)],back,12)
    # Flayed patches, a burn over the left flank and shoulder, and flesh worn raw by the iron.
    FLAYED=((.80,2.14,.13,.09,.14,.11,.80),(-.33,2.30,-.42,.15,.16,.16,.75),(.24,1.80,-.36,.13,.14,.16,.70),(-.76,1.90,.06,.08,.11,.11,.70),(.52,1.05,.20,.07,.13,.12,.60))
    B=body(6.8)
    flesh(B,pale=lambda x,y,z:.85*ramp(z,.10,.30)*ramp(y,1.30,1.45)*(1-ramp(y,1.72,1.92))*(1-ramp(abs(x),.16,.30))+.35*ramp(z,.10,.24)*np.exp(-((y-2.10)/.10)**2),
        raw=lambda x,y,z:1.3*np.exp(-((x/.17)**2+((y-1.996)/.19)**2))*(z>.05)+.95*np.exp(-((np.linalg.norm(np.stack([x,y,z],1)-(E_+GUN*270)/1000,axis=1))/.17)**4)+.75*np.exp(-((np.linalg.norm(np.stack([x,(y-2.38)*1.6,z-.10],1),axis=1)-.25)/.05)**2)*ramp(z,-.15,.1)+sum(k*np.exp(-((x-a)/ra)**2-((y-b)/rb)**2-((z-c_)/rc)**2) for a,b,c_,ra,rb,rc,k in FLAYED)-.02,rough=1.25,hurt=True)
    sp,st=parts[-1][0],parts[-1][1];sn=facing(sp,st)
    # ---- head: a horned skull with the hide shrunk onto it, lips long gone ---
    H=Clay(0,3.8)
    H.lump('skull',(0,2566,225),(148,178,132),(0,.15,1),30).lump('skull',(0,2512,372),(128,150,94),(0,-.32,1),26).add('skull',[(0,2512,430,86),(0,2466,560,64),(0,2432,652,46),(0,2412,690,30)],22,((1,0,0),.92))
    # The brow is one low wedge: it dives to the nose and lifts over the temples.
    H.add('skull',[(168,2624,300,30),(140,2596,400,40),(84,2556,474,40),(28,2520,524,34)],12,sub=4).add('skull',[(-168,2624,300,30),(-140,2596,400,40),(-84,2556,474,40),(-28,2520,524,34)],12,sub=4)
    H.pair('skull',(152,2498,330),(40,120,44),(.25,-.30,-1),14,(1,0,.4)).add('skull',[(158,2498,372,32),(128,2462,470,30),(84,2432,566,24),(58,2420,630,16)],12).add('skull',[(-158,2498,372,32),(-128,2462,470,30),(-84,2432,566,24),(-58,2420,630,16)],12)
    H.add('skull',[(0,2600,420,20),(0,2546,520,20),(0,2500,590,16),(0,2462,650,10)],10)
    # Sockets, long nostril slits, sunken cheeks and temples.
    H.pair(None,(88,2520,474),(27,56,64),(1,.52,-.62),8,(.3,-.2,1),True).pair(None,(90,2522,424),(24,36,46),(1,.45,-.5),8,(.3,-.1,1),True)
    H.add(None,[(26,2482,628,9),(24,2458,664,15),(18,2434,690,12)],5,cut=True).add(None,[(-26,2482,628,9),(-24,2458,664,15),(-18,2434,690,12)],5,cut=True)
    H.pair(None,(112,2452,430),(26,34,92),(0,1,0),12,(-.45,0,1),True).pair(None,(172,2556,262),(30,58,92),(0,1,0),18,(1,0,.3),True)
    # Strips of cheek still tie the skull to the jaw.
    for s in both:
        for z0,z1,r_ in ((350,352,18),(398,414,10)):H.add('skull',M(s,[(140,2446,z0,r_*1.6),(140,2392,(z0+z1)/2,r_*.8),(130,2336,z1,r_*1.2)]),8)
    flesh(H,pale=lambda x,y,z:.95*ramp(z,.36,.50)+.35*ramp(y,2.54,2.60)*ramp(z,.2,.4),raw=lambda x,y,z:.85*np.exp(-((abs(x)-.13)/.035)**2-((y-2.40)/.05)**2)*(z>.3)+.6*np.exp(-((abs(x)-.09)/.05)**2-((y-2.52)/.035)**2)*(z>.36)+.35*(1-ramp(y,2.405,2.43))*ramp(z,.36,.44)-.03,rough=.85,seed=9)
    J=Clay(0,3.6);fl=((0,1,0),1.7)
    # A long forked mandible, open on a black throat.
    for s in both:J.add('jaw',M(s,[(140,2430,286,26),(142,2350,318,34),(126,2292,400,30),(94,2262,500,27),(56,2250,590,25),(18,2246,640,26)]),10,fl,sub=3)
    J.lump('jaw',(0,2222,628),(44,46,34),(0,1,-.3),14).pair('jaw',(46,2206,610),(17,50,22),(.2,1,-.35),8).pair('jaw',(136,2300,352),(18,66,56),(0,1,-.2),12)
    J.lump('jaw',(0,2290,420),(104,18,140),(0,1,.16),14).add('jaw',[(0,2330,380,40),(0,2316,480,34),(0,2300,560,20)],10,((0,1,0),.6))
    flesh(J,pale=lambda x,y,z:.7*ramp(z,.42,.56),raw=lambda x,y,z:.8*(abs(x)<.10)*ramp(y,2.27,2.30)*(z<.59)+.6*ramp(abs(x),.11,.14)*(z<.38)*ramp(y,2.33,2.38)-.02,rough=.8,seed=13)
    # ---- left hand -----------------------------------------------------------
    K=Clay(0,4.4);hx=lambda q:(*hp(q[:3]),q[3]*HS)
    def Kw(o,rows,k,**kw):K.add(o,[hx(q) for q in rows],k*HS,**kw)
    Kw('hand1',[(740,1190,196,80),(742,1090,238,92),(744,1000,282,80)],20,flat=((1,0,.1),1.12))
    for a,b,c in FING:
        a,b,c=A3(*a),A3(*b),A3(*c);Kw('claws1',[(*(a+(0,30,-14)),40),(*a,43),(*((a+b)/2),35),(*b,39)],12);Kw('tips1',[(*b,38),(*((b+c)/2),31),(*c,31)],9)
    Kw('hand1',[(*TH[0],50),(*((TH[0]+TH[1])/2),42)],16);Kw('thumb1',[(*((TH[0]+TH[1])/2),42),(*TH[1],38),(*TH[2],30)],10)
    for a,_,_ in FING:Kw('hand1',[(742+(a[0]-742)*.35,1180,236,17),(742+(a[0]-742)*.75,1080,296,17),(a[0],a[1]+8,a[2]+30,20)],9)
    flesh(K,raw=lambda x,y,z:.8*np.exp(-((y-1.17)/.05)**2)+.05,rough=.8,seed=17)
    # ---- pelt ----------------------------------------------------------------
    def pelt(clay,seed,dark=0.):
        p,t,own=clay.build();e=edges_of(t);p=relax(p,e,2);nor=facing(p,t);W=weigh(p,own,e,6);m=p/1000;uv=np.stack([.25+.2*tri_(m[:,0]*24+m[:,2]*21),.25+.2*tri_(m[:,1]*13)],1)
        # Hair mats into strands that run down the limb, wet and clotted at the tips.
        warp=perlin(m/.10,seed)[:,None]*.05;st_=1-2*np.abs(perlin((m+warp)*[74,9,74],seed+1));fi=perlin((m+warp)*[150,16,150],seed+2);d=3.6*st_+1.3*fi;p=p+nor*d[:,None];rel=d-relax(d[:,None],e,7)[:,0];cav=np.clip(rel/2.6,-1,1)
        c=mix(tint(0x2b1812)[None],tint(0x4a3024)[None],ramp(fbm(m/.12,seed+3)+.35*st_,-.4,.7));c=mix(c,tint(0x6d5341)[None],.45*ramp(cav,.25,.95));c=mix(c,tint(0x3f0c08)[None],.6*ramp(fbm(m/.15,seed+5),.12,.5));c=c*(1+.62*np.where(cav>0,.6*cav,cav))[:,None]*(1-dark);parts.append((p,t,np.clip(c,0,1),uv,W))
    def grow(clay,region,flow,spacing,length,width,seed,lift=.16):
        # Poisson-like choice of roots on the skin, one matted tuft on each.
        rs=np.random.RandomState(seed);ids=np.nonzero(region(sp,sn))[0];ids=ids[rs.permutation(len(ids))];taken=[];cell={}
        for i in ids:
            q=sp[i];key=tuple((q//spacing).astype(int))
            if any(np.linalg.norm(q-o)<spacing for a in (-1,0,1) for b in (-1,0,1) for c in (-1,0,1) for o in cell.get((key[0]+a,key[1]+b,key[2]+c),())):continue
            cell.setdefault(key,[]).append(q);taken.append(i)
        top=parts_own
        for i in taken:
            q,n=sp[i],sn[i];f=flow(q,n);f=f-(f@n)*n;f=f/max(1e-6,np.linalg.norm(f));side=np.cross(n,f);L_=length*(.65+.7*rs.rand());w=width*(.75+.5*rs.rand());b=(rs.rand()-.5)*.5
            clay.add(NAMES[top[i]],[(*(q-n*w*.45-f*w*.4),w*.85),(*(q+f*L_*.30+n*w*.22),w*.80)],8,(tuple(n),.60),sub=1)
            for k_ in (-1,0,1):
                g_=side*k_*(.30+.25*rs.rand())+side*b*.6;l=L_*(1-.22*abs(k_)-.18*rs.rand());v=w*(.52-.08*abs(k_));clay.add(NAMES[top[i]],[(*(q+f*l*.18+n*w*.22+side*k_*w*.42),v),(*(q+f*l*.62+n*(w*.20+lift*l*.42)+g_*l*.42),v*.72),(*(q+f*l+n*(lift*l*.72)+g_*l*.80),2.6)],5,sub=2)
        return len(taken)
    parts_own=parts[0][4].argmax(1)
    bone=np.array(NAMES)[parts_own];limb=np.array([n.rstrip('-1') for n in bone])
    F=Clay(0,5.2);legs=np.isin(limb,('thigh','shin','hock'))|((limb=='hips')&(sp[:,1]<1330))
    wet=lambda q,n:A3(0,-1,-.22)+.24*A3(perlin(q[None]/170,5)[0],0,perlin(q[None]/170,6)[0])
    # Short, matted hair on the back of the haunch and shank. The front of the leg stays bare muscle.
    n1=grow(F,lambda p,n:legs&(p[:,1]>300)&(p[:,1]<1300)&(n[:,2]+.45*np.abs(n[:,0])<-.10+.22*perlin(p/110,3)),wet,47,150,24,5,.10)
    n2=grow(F,lambda p,n:legs&(p[:,1]<300)&(p[:,1]>60)&(n[:,2]<-.35),wet,42,112,18,6,.10)
    n3=grow(F,lambda p,n:(np.isin(limb,('paw','hock')))&(p[:,1]<36)&(p[:,1]>-50),wet,46,82,21,7,.22)
    pelt(F,31)
    Q=Clay(0,5.2);ridge=lambda p,n:(np.isin(limb,('chest','neck','spine2','spine1','clav')))&(n[:,2]<.35)&(abs(p[:,0])<(112+50*perlin(p/80,4))*ramp(p[:,1],1700,2300)+16)&(p[:,1]>1720)
    n4=grow(Q,ridge,lambda q,n:A3(.25*np.sign(q[0]),-.55,-1.) if q[1]>2380 else A3(.12*np.sign(q[0]),-1,-.25),46,175,23,8,.26)
    n5=grow(Q,lambda p,n:(limb=='elbow')&(p[:,0]>0)&(p[:,1]<1640)&(p[:,1]>1470)&(n@unit((.55,.0,-.85))>.55),wet,54,110,24,9,.18)
    pelt(Q,37,.12);print('tufts',n1,n2,n3,n4,n5,flush=True)
    # ---- horn: a bull's sweep, its twin snapped off, claws and hooves ---------
    N=Clay(3,4.4)
    N.add('skull',[(92,2620,235,66),(196,2672,196,84),(330,2690,160,78),(446,2726,166,64),(520,2806,214,48),(544,2896,284,31),(530,2966,350,15),(512,3000,388,4)],20)
    N.add('skull',[(-92,2620,235,66),(-196,2672,196,84),(-330,2690,160,77),(-430,2718,162,66),(-486,2772,190,56)],20)
    for q,r_ in (((-520,2800,190),38),((-474,2822,226),32),((-500,2770,250),28),((-446,2806,176),24)):N.lump(None,q,(r_,r_*1.2,r_),(.4,1,.2),6,cut=True)
    # Smaller spikes crown the brow and the cheekbones.
    for s in both:
        N.add('skull',M(s,[(118,2622,372,27),(140,2668,356,23),(160,2726,316,14),(172,2772,270,3)]),7).add('skull',M(s,[(166,2500,330,24),(204,2492,302,18),(246,2500,262,4)]),7).add('skull',M(s,[(56,2612,424,19),(62,2648,410,15),(66,2694,376,3)]),6)
        N.add('jaw',M(s,[(140,2300,352,24),(166,2272,336,18),(196,2256,300,3)]),6)
    for a,b,c in FING:
        c=A3(*c);N.add('tips1',[hx(q) for q in ((*(c+(0,26,16)),25),(*(c+(0,-30,-14)),28),(*(c+(0,-104,-62)),18),(*(c+(2,-150,-142)),2.))],6,((1,0,0),.72))
    c=TH[2];N.add('thumb1',[hx(q) for q in ((*(c+(-4,24,-4)),23),(*(c+(8,-36,-6)),23),(*(c+(26,-98,-34)),13),(*(c+(46,-138,-80)),2.))],6,((1,0,0),.72))
    for s in both:
        hf=lambda rows:M(s,[(464+(x-368)*1.62,y*1.44+GY,10+(z-20)*1.50,r_*1.55) for x,y,z,r_ in rows])
        for o in (-1,1):N.add(f'paw{s}',hf([(368+o*42,142,8,58),(368+o*50,92,74,68),(368+o*46,44,142,62),(368+o*36,20,188,40)]),14).add(f'paw{s}',hf([(368+o*48,80,20,60),(368+o*48,30,0,60),(368+o*46,20,80,62)]),16)
        N.add(None,hf([(368,150,60,9),(368,60,190,13),(368,0,260,18)]),6,cut=True).fn(None,lambda X,Y,Z:Y-GY-6+0*X+0*Z,(464*s-300,GY-160,-240),(464*s+300,GY+12,480),4,True)
        N.add(f'hock{s}',M(s,[(456+64,76,-108,38),(456+76,24,-150,27),(456+76,-16,-164,8)]),8).add(f'hock{s}',M(s,[(456-60,76,-108,38),(456-72,24,-150,27),(456-72,-16,-164,8)]),8)
    def ridged(p,nor):
        r=np.where(p[:,1]>2250,np.abs(p[:,0])+.75*(p[:,1]-2690)*(p[:,1]>2690),p[:,1]*.9);h=ramp(abs(p[:,0]),190,240)*ramp(p[:,1],2600,2640);return h*6.*np.sin(r/9.+1.6*perlin(p/70,6))+(1-h)*2.*np.sin(p[:,1]/8.+2*perlin(p/70,6))
    hard(N,seed=50,rough=.9,tones=(0x241d1a,0x4a3e34),relief=ridged,edge=lambda p:.55*ramp(perlin(p/45,8),.1,.5)*ramp(np.abs(p[:,0]),300,460)*(p[:,1]>2250)+.5*(p[:,1]<GY+70)*ramp(perlin(p/40,9),.0,.4))
    # ---- teeth, tusks and rib ends --------------------------------------------
    T_=Clay(1,3.)
    def fang(o,s,x,y,z,l,w,out,fwd):
        # One conical tooth: x y z of the root, signed length, thickness, lean.
        k=1+.16*(R.rand()-.5);T_.add(o,M(s,[(x,y-l*.10,z,w*1.05),(x+out*.35,y+l*.42*k,z+fwd*.45,w*.84),(x+out,y+l*k,z+fwd,1.6)]),2,sub=3)
    for s in both:
        # Upper row, short and long by turns, with a sabre at each corner of the snout.
        for x,z,l,w in ((16,684,54,11),(40,664,46,11),(62,628,132,18),(76,586,48,11),(88,548,78,13),(102,508,46,11),(114,470,66,12),(124,434,38,10)):fang('skull',s,x,2424+.10*(690-z),z,-l,w,4+R.rand()*6,-10*R.rand())
        for x,z,l,w in ((14,652,60,12),(40,634,104,17),(62,592,50,11),(78,554,74,13),(92,514,46,11),(106,470,62,12),(116,430,36,10)):fang('jaw',s,x,2258+.13*(640-z)*.6,z,l,w,6+R.rand()*8,12+10*R.rand())
        fang('jaw',s,104,2274,520,150 if s>0 else 96,21,46,26)
        for i in range(4):
            y=2104-68*i;T_.add('chest',M(s,[(196,y+16,262,17),(150,y+6,306,18),(104,y-4+R.rand()*10,312,16),(78+R.rand()*18,y-10,300,9)]),5,sub=3)
    hard(T_,seed=43,rough=.55,stain=lambda p:.62*ramp(perlin(p/40,21),.0,.5)*(p[:,1]<2200)+.6*(p[:,1]>2200)*np.exp(-np.maximum(0,np.minimum(abs(p[:,1]-2272),abs(2434-p[:,1])))/14))
    # ---- iron ----------------------------------------------------------------
    def lathe(clay,owner,a,d,prof,k=2,cut=False):
        # Turned part: radius read from a profile along one axis.
        a,d=A3(*a),unit(d);us=np.array([q[0] for q in prof],float);rs=np.array([q[1] for q in prof],float);top=rs.max()
        def f(X,Y,Z):
            X,Y,Z=X-a[0],Y-a[1],Z-a[2];u=X*d[0]+Y*d[1]+Z*d[2];q=np.sqrt(np.maximum(0,X*X+Y*Y+Z*Z-u*u));return np.maximum((q-np.interp(u,us,rs))*.86,np.maximum(us[0]-u,u-us[-1]))
        c=np.stack([a+d*us[0],a+d*us[-1]]);clay.fn(owner,f,c.min(0)-top,c.max(0)+top,k,cut)
    def box(clay,owner,c,axes,half,r=6,k=2,cut=False):
        c=A3(*c);A=np.stack([unit(v) for v in axes]);h=A3(*half)-r
        def f(X,Y,Z):
            X,Y,Z=X-c[0],Y-c[1],Z-c[2];q=[np.abs(X*m[0]+Y*m[1]+Z*m[2])-h[i] for i,m in enumerate(A)];return np.sqrt(sum(np.maximum(v,0)**2 for v in q))+np.minimum(np.maximum(np.maximum(q[0],q[1]),q[2]),0)-r
        z=np.abs(A.T)@A3(*half);clay.fn(owner,f,c-z,c+z,k,cut)
    def bolt(clay,owner,p_,n_,r=15,h=13):lathe(clay,owner,A3(*p_)-unit(n_)*8,n_,[(0,r*1.45),(8+h*.35,r*1.45),(8+h*.36,r),(8+h,r*.92)],1)
    def iron(clay,seed,soot_=None,blood=None,dent=1.,tones=(0x37322f,0x57504a,0x4e2817)):
        # Cast and forged plate: dents, pitting, bright worn edges, rust and soot in the recesses.
        p,t,own=clay.build();e=edges_of(t);p=relax(p,e,1);nor=facing(p,t);m=p/1000;curve=((p-relax(p,e,10))*nor).sum(1);ed=np.clip(curve/2.4,-1,1)
        F_,r_=cells(m/.042,seed+2);pit=(r_>.80)*ramp(1-F_/.42,0,1);d=dent*(5.5*np.minimum(0,fbm(m/.16,seed,2)+.05)+1.3*np.minimum(0,perlin(m/.03,seed+1)+.1)-1.7*pit)-2.4*np.maximum(0,ed)*np.maximum(0,perlin(m/.05,seed+9)+.1);p=p+nor*d[:,None]
        rust=ramp(fbm(m*[1,.45,1]/.07,seed+6)+.25*(ed<-.1)-.2*np.maximum(0,ed),-.02,.42);c=mix(tint(tones[0])[None],tint(tones[1])[None],ramp(fbm(m/.09,seed+5),-.35,.4));c=mix(c,tint(tones[2])[None],.78*rust);c=mix(c,tint(0x7a4524)[None],.45*ramp(fbm(m/.02,seed+7),.1,.5)*rust);c=mix(c,tint(0x9a9388)[None],.75*ramp(ed+.35*perlin(m/.03,seed+8),.38,.85));c=c*(1-.62*np.clip(-ed*1.4,0,1))[:,None]*(1-.35*pit)[:,None]
        if soot_ is not None:c=c*(1-np.clip(soot_(p),0,.9))[:,None]
        if blood is not None:c=mix(c,tint(0x4a0a06)[None],np.clip(blood(p),0,1)*ramp(fbm(m/.05,seed+12)+.25*(ed<0),-.05,.3))
        uv=np.stack([.25+.2*tri_(m[:,0]*17+m[:,2]*15),.75+.2*tri_(m[:,1]*17)],1);W=np.zeros((len(p),len(NAMES)));W[np.arange(len(p)),own]=1;parts.append((p,t,np.clip(c,0,1),uv,W));return p
    gx=unit(np.cross(GUN,A3(0,1,0)));gy=np.cross(gx,GUN);GS=1.34;GL=1.14;gp=lambda u,v=0,w=0:E_+GUN*u*GL+gy*v*GS+gx*w*GS;gr=lambda prof:[(u*GL,q*GS) for u,q in prof];gh=lambda h:(h[0]*GL,h[1]*GS,h[2]*GS)
    C=Clay(2,4.2);HB,HR='hand-1','barrel-1'
    # Socket clamped on the stump, breech block, side doors and trunnion.
    lathe(C,HB,gp(0),GUN,gr([(148,138),(166,150),(206,150),(208,134),(236,134),(238,154),(290,158)]));box(C,HB,gp(392,6),(GUN,gy,gx),gh((128,158,146)),26)
    box(C,HB,gp(392,150),(GUN,gy,gx),gh((104,30,92)),10);box(C,HB,gp(400,0,150),(GUN,gy,gx),gh((92,104,20)),8);box(C,HB,gp(400,0,-148),(GUN,gy,gx),gh((92,104,18)),8)
    lathe(C,HB,gp(330,-20,120),gx,gr([(0,70),(58,70),(60,46),(84,44)]))
    for i in range(3):box(C,None,gp(352+44*i,-4,176),(GUN,gy,gx),gh((11,66,34)),5,1,True)
    for a in range(8):
        w=a*pi/4+.2;n_=gy*cos(w)+gx*sin(w);bolt(C,HB,gp(187)+n_*150*GS,n_,13,12)
    for u in (318,482):
        for v in (-84,84):bolt(C,HB,gp(u,v,168),gx,11,11);bolt(C,HB,gp(u,v,-164),-gx,11,11)
    lathe(C,HB,gp(0),GUN,gr([(500,132),(520,146),(566,146),(568,128)]))
    # The barrel slides through the breech. Shrunk hoops, a cracked ring and a blunt battering crown.
    lathe(C,HR,gp(0),GUN,gr([(480,104),(640,104),(642,126),(690,126),(692,102),(780,98),(782,116),(812,116),(814,96),(900,94),(902,120),(926,142),(1064,150),(1080,140)]))
    lathe(C,None,gp(0),GUN,gr([(760,66),(1040,68),(1090,88)]),3,True)
    for a in range(6):
        w=a*pi/3+.5;n_=gy*cos(w)+gx*sin(w);box(C,None,gp(992)+n_*140*GS,(GUN,np.cross(GUN,n_),n_),(32,23,70),6,2,True)
        w+=pi/6;n_=gy*cos(w)+gx*sin(w);C.add(HR,[(*(gp(1010)+n_*132*GS),45),(*(gp(1070)+n_*150*GS),40),(*(gp(1124)+n_*147*GS),16)],7,sub=2)
    # Recoil cylinders over the barrel and the keel it uses as a club.
    for w in (-66,66):
        lathe(C,HB,gp(0,136,w),GUN,gr([(430,34),(640,34),(642,40),(664,40),(666,30),(700,30)]));lathe(C,HR,gp(0,136,w),GUN,gr([(690,17),(872,17),(874,28),(906,28)]))
    box(C,HR,gp(890,128),(GUN,gy,gx),gh((20,26,96)),6);box(C,HB,gp(560,140),(GUN,gy,gx),gh((26,30,112)),6)
    for i,u in enumerate((610,730,850)):C.add(HR,[(*gp(u,-86),44),(*gp(u+14,-140),30),(*gp(u+40,-192-10*(i==1)),7)],10,(tuple(gx),.62),sub=3)
    iron(C,60,soot_=lambda p:.80*ramp((p-E_)@GUN,900,1080)*ramp(fbm(p/90,71),-.5,.2)+.45*ramp(-np.abs((p-E_)@GUN-400),-90,-20)*((p-E_)@gx>150),blood=lambda p:.8*ramp((p-E_)@GUN,600,1050)*((p-E_)@gy<20)+.6*((p-E_)@GUN<230))
    I=Clay(2,4.6)
    # Plates follow the muscle: a shell at a fixed distance from the body, cut to an outline with a rolled rim.
    def field(clay):
        D_,_w,f0,fn_=clay.grid();D_=np.clip(D_,-80,120);h_=clay.h
        for _ in range(3):D_[1:-1,1:-1,1:-1]=(D_[1:-1,1:-1,1:-1]*2+D_[:-2,1:-1,1:-1]+D_[2:,1:-1,1:-1]+D_[1:-1,:-2,1:-1]+D_[1:-1,2:,1:-1]+D_[1:-1,1:-1,:-2]+D_[1:-1,1:-1,2:])/8
        def depth(X,Y,Z):
            q=[np.clip((v-f0[i])/h_,0,fn_[i]-1.001) for i,v in enumerate(np.broadcast_arrays(X,Y,Z))];i=[v.astype(int) for v in q];t=[v-j for v,j in zip(q,i)];o=0
            for a in (0,1):
                for b in (0,1):
                    for c in (0,1):o=o+D_[i[0]+a,i[1]+b,i[2]+c]*(t[0] if a else 1-t[0])*(t[1] if b else 1-t[1])*(t[2] if c else 1-t[2])
            return o
        return depth
    depth=field(PX)
    def strap(clay,owner,c,axis,reach,off=8,r_=17,n=20,flat=2.4):
        # A band pulled tight: every point slides in along the limb's section until it meets the hide.
        d=unit(axis);u=unit(np.cross(d,A3(0,0,1) if abs(d[2])<.8 else A3(1,0,0)));v=np.cross(d,u);c=A3(*c);rows=[]
        for i in range(n):
            a=i/n*2*pi;w_=u*cos(a)+v*sin(a);t=reach
            while t>20 and float(depth(*[np.array([k]) for k in c+w_*t])[0])>off:t-=3
            rows.append((*(c+w_*t),r_))
        clay.add(owner,rows+rows[:1],3,(tuple(d),1/flat),sub=3)
    def plate(clay,owner,c,n,up,w,h,off=22,th=8,taper=0.,reach=170,seed=0,keel=0,rivets=()):
        # c centre, n outward normal, up the long axis, w and h half sizes. taper narrows the lower end.
        n=unit(n);v=A3(*up);v=unit(v-(v@n)*n);u=np.cross(v,n);c=A3(*c)
        def shape(a,b):
            k=w*(1-taper*np.clip(-b/h,-1,1)*.5-taper*.5);wob=6*np.sin(a/19.+seed*1.7)+5*np.sin(b/27.+2.3*seed);e=np.maximum(np.maximum(np.abs(a)-k,np.abs(b)-h),(np.abs(a)/k+np.abs(b)/h-1.52)*.66*min(w,h));g=seed*2.4;return np.maximum(e+wob,(26+(seed%3)*9)-np.hypot(a-k*cos(g)*1.02,b-h*sin(g)*1.02))
        def f(X,Y,Z):
            X_,Y_,Z_=X-c[0],Y-c[1],Z-c[2];a=X_*u[0]+Y_*u[1]+Z_*u[2];b=X_*v[0]+Y_*v[1]+Z_*v[2];d=X_*n[0]+Y_*n[1]+Z_*n[2];s_=shape(a,b);rim=np.clip(1+s_/26.,0,1);return np.maximum(np.maximum(np.abs(depth(X,Y,Z)-off-keel*np.maximum(0,1-np.abs(a)/60.)-7*rim)-th-5*rim,s_),np.abs(d)-reach)
        z=np.abs(u)*w+np.abs(v)*h+np.abs(n)*reach;clay.fn(owner,f,c-z-20,c+z+20,2)
        for a,b in rivets:
            q=c+u*a*w+v*b*h+n*reach
            for _ in range(80):
                d=float(depth(*[np.array([t]) for t in q])[0])-off-th
                if d<3:break
                q=q-n*max(2,.6*d)
            bolt(clay,owner,q,n,12,12)
    def pauldron(owner,S,so_,size,lames,keep):
        for j,(a0,a1,g_) in enumerate(lames):
            r_=A3(size[0]+g_,size[1]+g_,size[2]+g_);lo_,hi_=radians(a0),radians(a1)
            def f(X,Y,Z,r_=r_,lo_=lo_,hi_=hi_,j=j):
                x,y,z=S*(X-so_[0]),Y-so_[1],Z-so_[2];q=np.sqrt((x/r_[0])**2+(y/r_[1])**2+(z/r_[2])**2);d=q*(q-1)/np.maximum(1e-5,np.sqrt((x/r_[0]**2)**2+(y/r_[1]**2)**2+(z/r_[2]**2)**2));wob=9*np.sin(Z/43.+j*2)+5*np.sin(Z/17.+j);low=x*cos(hi_)-y*sin(hi_)-wob;side=np.abs(z)-(r_[2]*keep-30*j)-.8*wob;edge=np.maximum(low,side);rim=np.clip(1+edge/34.,0,1)
                return np.maximum(np.maximum(np.abs(d-9*rim-16*np.maximum(0,1-np.abs(z)/70.)*(j<2))-11-7*rim,y*sin(lo_)-x*cos(lo_)),edge)
            I.fn(owner,f,so_-r_-46,so_+r_+46,2)
            for z_ in (-.72,-.36,0,.36,.72):
                am=radians(a0+11);dv=A3(S*sin(am),cos(am),0);zz=z_*r_[2]*keep*(1-.09*j);k_=math.sqrt(max(.05,1-(zz/r_[2])**2));q_=so_+A3(dv[0]*r_[0]*k_,dv[1]*r_[1]*k_,zz)
                if z_ or j==2:bolt(I,owner,q_+dv*4,(dv[0],dv[1],zz/r_[2]*.9),15,14)
    so_=A3(-638,2272,-40);pauldron('arm-1',-1,so_,(312,300,316),((-34,30,44),(20,74,26),(64,116,10)),.90)
    pauldron('arm1',1,A3(650,2262,-40),(284,274,286),((-6,46,30),(38,88,12)),.74);I.cut([(700,2620,150,46),(800,2500,210,38),(930,2360,250,30)],6,sub=2)
    ng=[(-486,2560,-268,14),(-420,2690,-190,14),(-398,2742,-60,14),(-414,2712,80,14),(-470,2590,190,14)];I.add('arm-1',ng,4,(tuple(unit((.55,.80,0))),4.6),sub=5);I.add('arm-1',[(x+20,y+56,z,17) for x,y,z,_ in ng],4,sub=5)
    for a,z_,l_ in ((-8,-120,150),(-4,60,168),(34,-40,140),(40,130,112),(82,20,96)):
        am=radians(a);dv=A3(-sin(am),cos(am),.0);dv=unit(dv+A3(0,0,z_/900));q_=so_+A3(dv[0]*350,dv[1]*338,z_);I.add('arm-1',[(*(q_-dv*24),46),(*(q_+dv*l_*.32),34),(*(q_+dv*l_+A3(-10,14,0)),5)],10,sub=3)
    for c_,y_,r_ in ((-760,2600,32),(-600,2640,24),(-930,2400,26)):I.cut([(c_-30,y_,340,r_),(c_+10,y_-20,190,r_*.3)],4,sub=1)
    # Breastplate shard on the gun side, a plate on the other shoulder, bracer, faulds, knee cops and greaves.
    corners=((-.56,.70),(.60,.70),(-.40,-.70),(.40,-.70))
    plate(I,'chest',front(-318,2130)[0],(-.45,.10,1),(.16,1,.0),168,170,taper=.30,seed=1,rivets=corners)
    plate(I,'elbow1',(912,1470,140),(.55,.35,.9),(-.05,1,-.50),118,190,off=18,taper=.30,seed=4,keel=18,rivets=((-.52,.72),(.52,.72),(-.36,-.72),(.36,-.72)))
    for i,(l_,o_) in enumerate(((96,24),(82,20),(64,14))):
        q=A3(920,1590-118*i,150+52*i);d_=unit((.42,.55,.80));q=q+d_*46;I.add('elbow1',[(*(q-d_*30),26),(*(q+d_*l_*.4),19),(*(q+d_*l_+A3(0,22,0)),4)],6,sub=3)
    for s in both:
        plate(I,'hips',onto(-80*s,1270,(s,0,.25),('hips','spine1',f'thigh{s}'))[0],(s,.18,.42),(0,1,0),176,142,off=30,taper=.10,keel=14,seed=5+s,rivets=((-.54,.66),(0,.74),(.54,.66)));plate(I,f'thigh{s}',onto(-60*s,1105,(s,0,.30),(f'thigh{s}',))[0],(s,.10,.44),(.10*s,1,0),158,136,off=18,taper=.26,seed=7+s,rivets=((-.52,.68),(.52,.68)))
        plate(I,f'shin{s}',(428*s,836,330),(0,.12,1),(0,1,.1),124,112,off=16,taper=.1,seed=9+s,keel=24,rivets=((-.66,.0),(.66,.0)));plate(I,f'shin{s}',(434*s,630,190),(0,.62,.80),(0,.80,-.62),132,196,off=16,taper=.34,seed=11+s,keel=20,rivets=((-.52,.70),(.52,.70),(-.36,-.66),(.36,-.66)))
        strap(I,f'shin{s}',(434*s,716,140),(0,-.76,-.65),330);strap(I,f'shin{s}',(438*s,520,-40),(0,-.76,-.65),300);strap(I,f'thigh{s}',(330*s,1040,70),(.24*s,-.84,.48),380,r_=20)
    # Half a helm, riveted over the brow on the gun side. The eye burns through its slit.
    skin_=field(H)
    def mask(X,Y,Z):
        d=skin_(X,Y,Z);w_=5*np.sin(Y/17.)+4*np.sin(Z/23.);e=np.maximum(np.maximum(X-4-w_,2486-Y-.62*(X+40)+w_),np.maximum(214-Z,Z-606+w_));rim=np.clip(1+e/20.,0,1);return np.maximum(np.abs(d-9-5*rim)-7-4*rim,e)
    I.fn('skull',mask,(-230,2430,190),(30,2760,630),2)
    I.lump(None,(-92,2519,500),(20,50,130),(1,.52,-.40),4,cut=True)
    for q,d_ in (((-150,2680,330),(-.6,.8,.3)),((-210,2560,310),(-1,.2,.2)),((-26,2580,560),(-.1,.7,.8)),((-196,2490,380),(-1,.0,.3))):
        q=A3(*q);d_=unit(d_)
        for _ in range(60):
            k_=float(skin_(*[np.array([t]) for t in q])[0])-15
            if k_<3:break
            q=q-d_*max(2,.6*k_)
        bolt(I,'skull',q,d_,10,12)
    # Cage over the heart: four bars let into the flesh and two straps bolted to the ribs.
    top=[front(x,2168)[0]+A3(0,0,-6) for x in (-96,-33,33,96)];low=[front(x,1838)[0]+A3(0,0,-6) for x in (-96,-33,33,96)]
    for i,(a,b) in enumerate(zip(top,low)):
        z_=max(a[2],b[2],395)+26-6*abs(i-1.5);bend=(0,-14,9,0)[i];I.add('chest',[(*(a+(0,18,-40)),17),(*(a+(0,0,16)),17),(a[0]+bend*.5,2090,z_,17),(a[0]+bend,1996,z_+10,17),(b[0]+bend*.5,1905,z_,17),(*(b+(0,0,16)),17),(*(b+(0,-18,-40)),17)],3)
    for y,xs in ((2150,(-214,-120,0,120,214)),(1856,(-196,-110,0,110,196))):
        pts=[front(x,y)[0] for x in xs];zc=max(q[2] for q in pts[1:4]);pts=[(q[0],y+(6 if i%2 else -4),max(q[2],zc-60*(abs(q[0])>150)-10*(abs(q[0])>60))+12,24) for i,q in enumerate(pts)];I.add('chest',pts,3,((0,0,1),.42))
        for q in (pts[0],pts[1],pts[3],pts[4]):bolt(I,'chest',(q[0],q[1],q[2]+8),(q[0]/420,0,1),14,13)
    # Collar with its lug, wrist shackle, nose ring and jaw strap.
    ring(I,'neck',(0,2388,104),(0,.55,.84),262,34,3,30);ring(I,'neck',(0,2366,70),(0,.55,.84),274,21,3,30)
    for a in (0,pi*.5,pi,pi*1.5):
        u=A3(1,0,0);v=np.cross(unit((0,.55,.84)),u);q=A3(0,2386,100)+(u*cos(a)+v*sin(a))*286;box(I,'neck',q,(u*cos(a)+v*sin(a),np.cross(unit((0,.55,.84)),u*cos(a)+v*sin(a)),(0,.55,.84)),(24,38,34),7)
    ax_=unit((.03,-.90,.43));ring(I,'hand1',A3(880,1222,200),ax_,116,28,3,24);ring(I,'hand1',A3(880,1222,200)+ax_*34,ax_,112,21,3,24);box(I,'hand1',(1000,1216,186),((1,0,0),ax_,np.cross(ax_,A3(1,0,0))),(26,34,26),6)
    def link(owner,c,down,turn,l=34,t=9):
        down=unit(down);u=unit(np.cross(down,A3(0,0,1)));w=np.cross(down,u);v=u*cos(turn)+w*sin(turn);c=A3(*c);n=12;I.add(owner,[(*(c+down*(l*sin(a)*1.0)+v*(l*.62*cos(a))),t) for a in np.linspace(0,2*pi,n+1)],1.5,sub=2)
    for i in range(3):link('link1',(1022,1166-56*i,172-6*i),(0.02,-1,-.10),i%2*pi/2+.3,40,11)
    for i in range(3):link('link2',(1025,998-56*i,154-6*i),(0.02,-1,-.10),(i+1)%2*pi/2+.3,40,11)
    I.add('link2',[(1026,832,136,11),(1042,788,128,11),(1034,762,148,9)],3)
    for i in range(6):
        t_=i/5;q,n_=front(150+44*t_,2270-300*t_);link('chest',q+n_*(22 if i%2 else 14),(.14,-1,-.1),(i%2)*pi/2+.15,36,10)
    # Staples across the belly scar, spine braces, spikes left in the hump by older fights.
    for (x0,y0),(x1,y1) in zip(BELLY[:-1],BELLY[1:]):
        for t_ in (.25,.75):
            x,y=x0+(x1-x0)*t_,y0+(y1-y0)*t_;d_=unit((y0-y1,x1-x0,0));a,na=front(x-d_[0]*50,y-d_[1]*50);b,nb=front(x+d_[0]*50,y+d_[1]*50);I.add('viscera',[(*(a-na*16),8),(*(a+na*13),8.5),(*((a+b)/2+(na+nb)*9),8.5),(*(b+nb*13),8),(*(b-nb*16),8)],2,sub=2)
    for i,(y,w,o) in enumerate(((2140,120,'chest'),(1960,104,'chest'),(1790,90,'spine2'),(1630,80,'spine1'))):
        q,n_=back(0,y);box(I,o,q+n_*10,(unit(np.cross(A3(0,1,0),n_)),np.cross(n_,unit(np.cross(A3(0,1,0),n_))),n_),(w,44,24),8)
        for sx in both:bolt(I,o,q+n_*32+A3(sx*w*.7,0,0),n_,13,12)
    for x,y,l,d_ in ((-190,2420,250,(-.45,.55,-.6)),(140,2300,210,(.35,.30,-1)),(-60,2150,170,(-.25,.45,-1)),(270,1700,170,(1,.35,-.35))):
        q,n_=back(x,y);d_=unit(d_);o='chest' if y>1900 else 'spine2';u=unit(np.cross(d_,A3(.3,1,.2)));I.add(o,[(*(q-d_*60),15),(*(q+d_*l*.45),14),(*(q+d_*l*.75+u*8),13),(*(q+d_*l+u*30),10)],3,sub=2)
    # Magazine drum on the right shoulder blade.
    dc,dn=back(-215,2190);dn=unit(dn+A3(0,.1,-.4));lathe(I,'chest',dc-dn*30,dn,[(0,128),(96,128),(98,140),(120,140),(122,112),(150,108),(152,52),(172,50)])
    for a in range(6):
        w=a*pi/3;u=unit(np.cross(dn,A3(0,1,0)));v=np.cross(dn,u);bolt(I,'chest',dc+dn*90+(u*cos(w)+v*sin(w))*126,dn,12,12)
    # Iron shoes nailed to the hooves and the hip plate of the belt.
    for s in both:
        I.add(f'paw{s}',M(s,[(464-132,GY+26,-80,24),(464-156,GY+24,90,26),(464-118,GY+22,240,26),(464-50,GY+20,306,22)]),3,((0,1,0),.9)).add(f'paw{s}',M(s,[(464+132,GY+26,-80,24),(464+156,GY+24,90,26),(464+118,GY+22,240,26),(464+50,GY+20,306,22)]),3)
        d_=unit((.03*s,-.79,.61));ring(I,f'hock{s}',(444*s,236,-162),d_,146,22,3,22);ring(I,f'hock{s}',(456*s,90,-52),d_,140,22,3,22)
    iron(I,52,blood=lambda p:.7*(p[:,1]>1780)*(p[:,2]>250)*(abs(p[:,0])<230)*(p[:,1]<2440)+.5*(p[:,1]<40))
    # Hoses carry the feed from the drum over the shoulder into the breech.
    V=Clay(2,4.6)
    for k_,(a,b,c_,d_) in enumerate((((-300,2230,-560),(-650,2330,-640),(-1010,2040,-480),(-975,1790,-190)),((-230,2110,-590),(-620,2090,-680),(-960,1850,-480),(-900,1620,-225)))):
        c0=smooth_curve([(*a,30),(*b,30),(*c_,30),(*d_,30),(*(gp(330,90-140*k_,40)),30)],14);n=len(c0)
        for i in range(n-1):
            o='chest' if i<n*.34 else 'arm-1' if i<n*.62 else 'elbow-1';V.add(o,[(*c0[i][:3],32+6*(i%2)),(*c0[i+1][:3],32+6*((i+1)%2))],2,sub=2)
    hard(V,seed=54,rigid=False)
    # ---- belt and hanging hide ------------------------------------------------
    Z=Clay(3,4.8);loop=[]
    for i in range(25):
        a=i/24*2*pi;d_=(sin(a),0,cos(a));k_=(np.abs(pp@unit(np.cross(A3(0,1,0),d_)))<40)&(np.abs(pp[:,1]-(1372-46*cos(a)))<30)&(np.abs(pp[:,0])<480);q=pp[k_][np.argmax(pp[k_]@A3(*d_))];loop.append((*(q+A3(*d_)*4),21))
    loop[-1]=loop[0];Z.add('hips',loop,6,((0,1,0),2.9),sub=3);hard(Z,seed=61,rough=.5,tones=(0x2a1b14,0x4a3223))
    fc=front(0,1290)[0];bc=back(0,1300)[0];shred('hips',(0,1290,fc[2]+18),(330,0,0),560,(0,0,1),50,36,None,.5,9.);shred('hips',(-70,1286,fc[2]+8),(190,0,30),400,(-.2,0,1),70,39,None,.4,8.)
    for i,(x,w_,l) in enumerate(((-150,(-300,0,50),520),(140,(-300,0,-50),470))):shred('hips',(x,1310,bc[2]-10),w_,l,(.3*np.sign(x),0,-1),90,43+i,None,.45,8.)
    shred('chest',(-270,2460,-520),(-360,0,60),600,(-.2,0,-1),70,51);shred('arm-1',(-790,2100,-210),(-60,0,220),380,(-1,0,-.3),30,53)
    for x,y,f_,l in ((230,1690,front,120),(-190,1500,front,110),(-300,1980,back,190),(200,1600,back,150)):
        q,n_=f_(x,y);shred('spine1' if y<1700 else 'spine2',q+n_*6,np.cross(A3(0,1,0),n_)*130,l,n_,18,int(70+l+x)%97,None,.5,5.)
    # ---- light: heart, one good eye, the breech -------------------------------
    ember('heart',[[(0,2072,268,46),(8,2006,286,74),(-6,1922,272,46)],[(-46,2046,280,38),(-36,1974,292,46)],[(44,2010,276,40),(34,1950,280,36)]],0xf44d10,9.,rough=8)
    for s in both:ember('skull',[[(66*s,2506,440,7),(88*s,2518,440,14),(110*s,2532,420,6)]],0xff7a2a,4.)
    for i in range(3):ember('hand-1',[[(*gp(352+44*i,-58,150),7),(*gp(352+44*i,50,150),7)]],0xc23a0c,5.,rough=3)
    # Stand it on the floor. Parts: body, skull, jaw, hand, leg pelt, crest, horn, teeth, gun, iron, hoses, belt, rags.
    for bag in (parts,K_.hot):
        for i,(p,t,c,uv,W_) in enumerate(bag):
            # A shorter snout keeps the goat in the skull.
            k_=(W_[:,IDX['skull']]+W_[:,IDX['jaw']])*np.maximum(0,p[:,2]-440)*.24;bag[i]=(p-A3(0,GY,0)-k_[:,None]*A3(0,0,1),t,c,uv,W_)
    SHARE=[36000,6800,3100,4800,7000,3300,6000,4000,6600,13500,900,450]+[300,220]+[190]*2+[260,170]+[90]*4
    return K_.finish([(.088,-.44,(2518-GY)/1000)],SHARE,.009)

assets={'reaper':ravager(0),'seer':beast('seer',1),'titan':warden(2)}
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(DIR/'Bestiary.blend'),compress=True)
(DIR/'bestiary.js').write_text('// Generated by Blender from bestiary.py. Units in 1/8000 metre.\nexport const bestiary='+json.dumps(assets,separators=(',',':'))+';\n',encoding='utf8')
