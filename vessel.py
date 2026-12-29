"""Fractured pressure tank, in metres. Exports an offline mesh and optionally a Blender scene."""
import sys, json, math, random
from pathlib import Path
from math import pi,sin,cos
path=Path(__file__).resolve().parent
rng=random.Random(1828)
body=[]
# Color is in sRGB. Portable mesh stores solid panels with their own pivot points.
swatches={'enamel':'b3200f','chip':'6b150b','iron':'393f48','rim':'87949d','zinc':'adb1ac','gold':'bf7731','seal':'151921','hot':'ff4a0d','warning':'efa752'}
def group(name):
    global obj
    obj=dict(name=name,xyz=[],faces=[])
    body.append(obj)
def face(key,*p):
    i=len(obj['xyz'])
    obj['xyz'].extend(p)
    obj['faces'].append([key,i,len(p)])
def polar(a,y,r):
    return (r*cos(a),y,r*sin(a))
def arc(a,b,n,profile,key):
    for j in range(n):
        u=a+(b-a)*j/n
        v=a+(b-a)*(j+1)/n
        for (y,r),(Y,R) in zip(profile,profile[1:]):
            face(key,polar(u,y,r),polar(u,Y,R),polar(v,Y,R),polar(v,y,r))
def annulus(lo,hi,r,wall,key,n=24,a=0,b=2*pi):
    k=min((hi-lo)/4.,.011)
    arc(a,b,n,[(lo,r-wall),(lo,r-k),(lo+k,r),(hi-k,r),(hi,r-k),(hi,r-wall),(lo,r-wall)],key)
def rail(phi,y,r,depth,h,w,key):
    p=[]
    for sy in (-1,1):
        for sr,st in ((-1,-1),(-1,1),(1,1),(1,-1)):
            x,t=r+sr*depth*.5,w*.5*st
            p.append((cos(phi)*x-sin(phi)*t,y+h*.5*sy,sin(phi)*x+cos(phi)*t))
    for ids in [[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]:
        face(key,*[p[i] for i in ids])
group('Foot')
annulus(.005,.082,.44,.18,'iron')
annulus(.069,.133,.409,.08,'rim')
annulus(.132,.194,.428,.108,'seal')
for i in range(12):
    rail(i*pi/6,.102,.424,.043,.15,.072,'iron')
# Neighbouring plates share the same torn seams. The pressurised skin splits
# at these boundaries when hit. Clamps detach along the scored part lines.
seams=[[i*pi/4+t for t in [0,rng.uniform(-.136,.136),rng.uniform(-.096,.096),0]] for i in range(8)]
seams.append([a+pi*2 for a in seams[0]])
for i in range(8):
    group('Shell_%02d'%i)
    for j,(low,high) in enumerate(zip([.16,.592,1.052],[.592,1.052,1.458])):
        a,b=seams[i][j],seams[i+1][j]
        c,d=seams[i][j+1],seams[i+1][j+1]
        for k in range(4):
            m,n=k/4,(k+1)/4
            A,B=a+(b-a)*m,a+(b-a)*n
            C,D=c+(d-c)*m,c+(d-c)*n
            for r,key in [(.366,'enamel'),(.332,'iron')]:
                face(key,polar(A,low,r),polar(C,high,r),polar(D,high,r),polar(B,low,r))
            for t,u in [(A,C),(B,D)]:
                if (k==0 and t==A) or (k==3 and t==B):
                    face('rim',polar(t,low,.332),polar(t,low,.366),polar(u,high,.366),polar(u,high,.332))
    a=i*pi/4
    rail(a,.806,.371,.041,1.26,.069,'iron')
    rail(a,.811,.396,.017,.79,.038,'seal')
    rail(a,.828,.409,.012,.64,.018,'zinc')
    for y in [.208,.392,1.232,1.413]:
        rail(a,y,.402,.053,.088,.096,'rim')
        rail(a,y,.431,.024,.043,.047,'seal')
    # An enamel warning lozenge inset on the curved cylinder skin.
    az=a+pi/8
    face('warning',polar(az,.992,.381),polar(az+.217,.832,.383),polar(az,.684,.381),polar(az-.217,.832,.383))
    rail(az,.874,.387,.016,.111,.028,'seal')
    rail(az,.776,.387,.016,.028,.028,'seal')
    for y in [.31,1.326]:
        annulus(y-.039,y+.039,.399,.051,'iron',4,a,a+pi/4)
        annulus(y-.007,y+.007,.405,.019,'gold',4,a,a+pi/4)
    for y in [.49,1.144]:
        annulus(y-.013,y+.013,.375,.015,'chip',4,a,a+pi/4)
group('Dome')
arc(0,2*pi,32,[(1.401,.361),(1.478,.374),(1.536,.314),(1.584,.23),(1.621,.119),(1.621,0)],'enamel')
annulus(1.445,1.502,.426,.112,'rim')
annulus(1.585,1.671,.172,.12,'iron',12)
group('Manifold')
annulus(1.624,1.762,.104,.104,'gold',8)
annulus(1.728,1.791,.203,.048,'iron',18)
for i in range(6):
    rail(i*pi/3,1.752,.113,.157,.026,.021,'rim')
for i in range(4):
    a=i*pi*.5
    rail(a,1.635,.35,.065,.342,.082,'iron')
    rail(a,1.61,.387,.014,.139,.048,'warning')
annulus(1.77,1.831,.393,.071,'iron')
annulus(1.821,1.839,.384,.063,'rim')
for o in body:
    coords=o['xyz']
    pivot=[sum(p[i] for p in coords)/len(coords) for i in range(3)]
    o['pivot']=[round(x,5) for x in pivot]
    o['xyz']=[[round(a-b,5) for a,b in zip(p,pivot)] for p in coords]
(path/'vessel.json').write_text(json.dumps(dict(palette=swatches,parts=body),separators=(',',':')),encoding='utf8')
print('Vessel',len(body),'fracture groups',sum(len(o['faces']) for o in body),'quads')
if '--blend' in sys.argv:
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats={}
    for key,color in swatches.items():
        mat=bpy.data.materials.new(key)
        mat.use_nodes=True
        bsdf=mat.node_tree.nodes.get('Principled BSDF')
        rgba=tuple((b/255)**2.2 for b in bytes.fromhex(color))+(1,)
        bsdf.inputs['Base Color'].default_value=rgba
        bsdf.inputs['Metallic'].default_value=.62
        bsdf.inputs['Roughness'].default_value=.38
        if key=='hot':
            (bsdf.inputs.get('Emission Color') or bsdf.inputs.get('Emission')).default_value=rgba
            bsdf.inputs['Emission Strength'].default_value=7.
        mats[key]=mat
    def zup(v):return (v[0],-v[2],v[1])
    for part in body:
        geo=bpy.data.meshes.new(part['name'])
        geo.from_pydata([zup(p) for p in part['xyz']],[],[list(range(i,i+n)) for k,i,n in part['faces']])
        for mat in mats.values():geo.materials.append(mat)
        for face,(k,i,n) in zip(geo.polygons,part['faces']):face.material_index=list(mats).index(k)
        geo.update()
        obj=bpy.data.objects.new(part['name'],geo)
        bpy.context.collection.objects.link(obj)
        obj.location=zup(part['pivot'])
    bpy.ops.wm.save_as_mainfile(filepath=str(path/'vessel.blend'))
