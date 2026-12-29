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
def face(key,*p,soft=0):
    # Every panel is a quad. Soft ones turn about the tank axis and shade round.
    i=len(obj['xyz'])
    obj['xyz'].extend(p)
    obj['faces'].append([key,i,len(p),soft])
def polar(a,y,r):
    return (r*cos(a),y,r*sin(a))
def tangent(phi,y,r,t):
    return (cos(phi)*r-sin(phi)*t,y,sin(phi)*r+cos(phi)*t)
def arc(a,b,n,profile,key,soft=1):
    for j in range(n):
        u=a+(b-a)*j/n
        v=a+(b-a)*(j+1)/n
        for (y,r),(Y,R) in zip(profile,profile[1:]):
            face(key,polar(u,y,r),polar(u,Y,R),polar(v,Y,R),polar(v,y,r),soft=soft)
def annulus(lo,hi,r,wall,key,n=56,a=0,b=2*pi):
    k=min((hi-lo)/4.,.011)
    arc(a,b,n,[(lo,r-wall),(lo,r-k),(lo+k,r),(hi-k,r),(hi,r-k),(hi,r-wall),(lo,r-wall)],key)
def torus(y,r,q,key,n=40,m=8):
    arc(0,2*pi,n,[(y+q*sin(2*pi*i/m),r+q*cos(2*pi*i/m)) for i in range(m+1)],key)
def loft(key,rings):
    # Closed contours joined by quads. The last ring is capped.
    for p,q in zip(rings,rings[1:]):
        for i in range(len(p)):
            j=(i+1)%len(p)
            face(key,p[i],p[j],q[j],q[i])
    p=rings[-1]
    if len(p)==4:face(key,*p)
    else:
        for i in range(1,len(p)-2,2):face(key,p[0],p[i],p[i+1],p[i+2])
def strap(phi,y,r,depth,h,w,key,b=.007):
    # Forged bar on the skin, chamfered on the outside.
    b=min(b,h*.3,w*.3,depth*.6)
    ring=lambda R,k:[tangent(phi,y+s*(h*.5-k),R,t*(w*.5-k)) for s,t in ((-1,-1),(-1,1),(1,1),(1,-1))]
    loft(key,[ring(r-depth*.5,0),ring(r+depth*.5-b,0),ring(r+depth*.5,b)])
def screw(phi,y,r,q,h,key='zinc',t=0.):
    ring=lambda R,k:[tangent(phi,y+k*sin(i*pi/3+.2),R,t+k*cos(i*pi/3+.2)) for i in range(6)]
    loft(key,[ring(r,q),ring(r+h*.75,q),ring(r+h,q*.76)])
def nut(phi,R,y,q,h,key='zinc'):
    ring=lambda Y,k:[tangent(phi,Y,R+k*sin(i*pi/3),k*cos(i*pi/3)) for i in range(6)]
    loft(key,[ring(y,q),ring(y+h*.75,q),ring(y+h,q*.76)])
def stub(phi,y,key,rows,n=16):
    # Short turned part on a radial axis.
    loft(key,[[tangent(phi,y+k*sin(2*pi*i/n),R,k*cos(2*pi*i/n)) for i in range(n)] for R,k in rows])
def lozenge(phi,y,key,rows):
    loft(key,[[tangent(phi,y+v*k,R,u*k) for u,v in ((-.74,0),(0,-1),(.74,0),(0,1))] for R,k in rows])
group('Foot')
annulus(.005,.082,.44,.18,'iron')
annulus(.069,.133,.409,.08,'rim')
annulus(.132,.194,.428,.108,'seal')
for i in range(12):
    strap(i*pi/6,.102,.424,.043,.15,.072,'iron')
    screw(i*pi/6,.074,.445,.013,.011)
    screw(i*pi/6,.136,.445,.013,.011)
    nut(i*pi/6+pi/12,.421,.081,.012,.012)
# Neighbouring plates share the same torn seams. The pressurised skin splits
# at these boundaries when hit. Clamps detach along the scored part lines.
seams=[[i*pi/4+t for t in [0,rng.uniform(-.136,.136),rng.uniform(-.096,.096),0]] for i in range(8)]
seams.append([a+pi*2 for a in seams[0]])
# Two rolled hoops stiffen the skin.
hoop=[(-.036,0),(-.026,.009),(-.012,.0165),(0,.019),(.012,.0165),(.026,.009),(.036,0)]
skin=[[(.16,0)]+[(.478+y,r) for y,r in hoop]+[(.592,0)],[(.592,0),(1.052,0)],[(1.052,0)]+[(1.152+y,r) for y,r in hoop]+[(1.458,0)]]
for i in range(8):
    group('Shell_%02d'%i)
    for j,(low,high) in enumerate(zip([.16,.592,1.052],[.592,1.052,1.458])):
        def seam(side,y):
            t=(y-low)/(high-low)
            return seams[i+side][j]*(1-t)+seams[i+side][j+1]*t
        def at(u,y,r):return polar(seam(0,y)*(1-u)+seam(1,y)*u,y,r)
        for (y,r),(Y,R) in zip(skin[j],skin[j][1:]):
            for k in range(8):
                face('enamel',at(k/8,y,.366+r),at(k/8,Y,.366+R),at((k+1)/8,Y,.366+R),at((k+1)/8,y,.366+r),soft=1)
            for u in (0,1):face('rim',at(u,y,.332),at(u,y,.366+r),at(u,Y,.366+R),at(u,Y,.332))
        for k in range(4):
            face('iron',at(k/4,low,.332),at(k/4,high,.332),at((k+1)/4,high,.332),at((k+1)/4,low,.332),soft=1)
    a=i*pi/4
    strap(a,.806,.374,.047,1.26,.072,'iron')
    strap(a,.811,.399,.017,.79,.040,'seal')
    strap(a,.828,.409,.012,.64,.018,'zinc',.004)
    for y in [.208,.392,1.232,1.413]:
        strap(a,y,.402,.053,.088,.100,'rim')
        strap(a,y,.430,.016,.030,.040,'seal',.004)
        for t in (-.034,.034):screw(a,y,.427,.0115,.012,t=t)
    # An enamel warning lozenge riveted to a backing plate on the curved skin.
    az=a+pi/8
    lozenge(az,.838,'iron',[(.350,.186),(.380,.186),(.385,.178)])
    lozenge(az,.838,'warning',[(.380,.158),(.388,.158),(.390,.153)])
    strap(az,.874,.392,.007,.108,.026,'seal',.003)
    strap(az,.783,.392,.007,.028,.028,'seal',.003)
    for u,v in ((-.118,0),(.118,0),(0,-.163),(0,.163)):screw(az,.838+v,.384,.007,.006,t=u)
    for y in [.31,1.326]:
        annulus(y-.039,y+.039,.399,.051,'iron',8,a,a+pi/4)
        annulus(y-.007,y+.007,.405,.019,'gold',8,a,a+pi/4)
        for t in (-.115,.115):screw(az,y+.024,.392,.0085,.012,t=t);screw(az,y-.024,.392,.0085,.012,t=t)
group('Dome')
arc(0,2*pi,64,[(1.401,.361),(1.44,.371),(1.478,.374),(1.508,.360),(1.536,.325),(1.561,.281),(1.584,.23),(1.603,.176),(1.615,.119),(1.621,.05)],'enamel')
annulus(1.445,1.502,.426,.112,'rim')
for i in range(16):nut(i*pi/8+pi/16,.402,1.501,.0145,.015)
annulus(1.585,1.671,.172,.12,'iron',40)
for i in range(8):nut(i*pi/4+.2,.146,1.669,.0125,.013)
group('Manifold')
annulus(1.624,1.762,.104,.104,'gold',32)
annulus(1.700,1.716,.112,.02,'rim',32)
# Hand wheel on the stem, a sealed outlet and a pressure gauge.
torus(1.779,.176,.0135,'rim',44)
for i in range(4):
    a=i*pi*.5+.4
    strap(a,1.777,.112,.112,.014,.024,'rim',.004)
annulus(1.762,1.797,.060,.055,'zinc',20)
a=1.1
stub(a,1.690,'gold',[(.09,.030),(.155,.030),(.157,.043),(.180,.043),(.184,.034),(.214,.034),(.220,.027)])
stub(a,1.690,'seal',[(.219,.022),(.2205,.021)])
a=-1.9
stub(a,1.686,'gold',[(.09,.020),(.190,.020)])
stub(a,1.692,'rim',[(.186,.040),(.192,.052),(.222,.052),(.228,.046),(.223,.044)],24)
stub(a,1.692,'warning',[(.2225,.043),(.2235,.042)],24)
for i in range(4):
    a=i*pi*.5
    strap(a,1.635,.35,.065,.342,.082,'iron')
    strap(a,1.61,.387,.014,.139,.048,'warning')
    for y in (1.52,1.72):screw(a,y,.380,.013,.012)
    nut(a,.352,1.829,.018,.010)
annulus(1.77,1.831,.393,.071,'iron',64)
annulus(1.821,1.839,.384,.063,'rim',64)
for o in body:
    coords=o['xyz']
    pivot=[sum(p[i] for p in coords)/len(coords) for i in range(3)]
    o['pivot']=[round(x,5) for x in pivot]
    o['xyz']=[[round(a-b,4) for a,b in zip(p,pivot)] for p in coords]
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
        geo.from_pydata([zup(p) for p in part['xyz']],[],[list(range(i,i+n)) for k,i,n,soft in part['faces']])
        for mat in mats.values():geo.materials.append(mat)
        for face,(k,i,n,soft) in zip(geo.polygons,part['faces']):face.material_index=list(mats).index(k)
        geo.update()
        obj=bpy.data.objects.new(part['name'],geo)
        bpy.context.collection.objects.link(obj)
        obj.location=zup(part['pivot'])
    bpy.ops.wm.save_as_mainfile(filepath=str(path/'vessel.blend'))
