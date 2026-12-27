"""Create the infection, amputated feeder limb, mooring hook and scattered bone.
blender --background --factory-startup --python-exit-code 1 --python blight.py
Each asset has game-space Y up. Blender scene transforms are Z up.
"""
import bpy, bmesh, random, base64, json
from pathlib import Path
from math import sin,cos,pi
from mathutils import Vector as V
import numpy as np
out=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
if hasattr(bpy.context.preferences,'filepaths'):
    bpy.context.preferences.filepaths.save_version=0
rng=random.Random(81278)
r=rng.random
tau=2*pi
# RGBA. The final channel selects the dielectric / oxidized iron blend.
wet=(120,21,26,0); vein=(64,7,21,0); cut=(161,35,30,0)
bone=(191,158,126,0); enamel=(222,200,153,0); ligament=(164,108,89,0)
hide=(59,42,47,0); metal=(96,96,99,255); rust=(128,69,36,211)
pitch=(36,29,32,70); gold=(177,131,63,222)
mat=bpy.data.materials.new('Scorched iron | wet fascia')
mat.use_nodes=True
bs=mat.node_tree.nodes.get('Principled BSDF')
def node(kind,x,y):
    n=mat.node_tree.nodes.new('ShaderNode'+kind);n.location=(x,y)
    return n
links=mat.node_tree.links
vc=node('VertexColor',-520,380);vc.layer_name='Stain'
links.new(vc.outputs['Color'],bs.inputs['Base Color'])
iron=node('Attribute',-530,90);iron.attribute_name='Iron'
links.new(iron.outputs['Fac'],bs.inputs['Metallic'])
tex=node('TexNoise',-710,-120);tex.inputs['Scale'].default_value=79
bump=node('Bump',-360,-150);bump.inputs['Strength'].default_value=.26;bump.inputs['Distance'].default_value=.0028
links.new(tex.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs['Normal'],bs.inputs['Normal'])
bs.inputs['Roughness'].default_value=.33
bs.inputs['Coat Weight'].default_value=.23
P=[];C=[];F=[];pack={}
def vertex(p,c,g=1):
    x,y,z=p
    P.append((x,-z,y))
    C.append((min(255,c[0]*g),min(255,c[1]*g),min(255,c[2]*g),c[3]))
    return len(P)-1
def sample(arr,x):
    j=min(len(arr)-2,int(x*(len(arr)-1)));f=x*(len(arr)-1)-j
    b,c=arr[j],arr[j+1];a=arr[max(j-1,0)];d=arr[min(j+2,len(arr)-1)]
    return b+.5*f*((c-a)+f*((2*a-5*b+4*c-d)+f*((d-a)+3*(b-c))))
def wrap(coords,width,c,n=9,l=10,rough=.045,oval=1.,loop=False):
    control=list(map(V,coords))
    widths=width if isinstance(width,(tuple,list)) else (width,width)
    rings=[];turn=r()*tau;ax=None
    for j in range(l if loop else l+1):
        t=j/l
        pos=sample(control,t)
        tangent=sample(control,min(1,t+.005))-sample(control,max(0,t-.005))
        tangent.normalize()
        if ax is None: ax=V((0.,0.,1.)) if abs(tangent.z)<.84 else V((1.,0.,0.))
        ax=(ax-tangent*ax.dot(tangent)).normalized()
        ort=tangent.cross(ax)
        rad=max(.0009,sample(widths,t))
        ring=[]
        for i in range(n):
            alpha=tau*i/n
            bump=1.+rough*(sin(i*4.16+turn+t*9.1)*.49+sin(7*alpha+turn+t*6)*.31+(r()-.5)+.41*cos(3*alpha+22*t))
            delta=ort*(sin(alpha)*rad)+ax*(cos(alpha)*rad*oval)
            col=c[min(int(t*len(c)),len(c)-1)] if isinstance(c,list) else c
            shade=(.91+r()*.16)*(.72+.28*sin(t*pi)**.28 if not loop else 1)
            point=pos+delta*bump
            ring.append(vertex(point,col,shade*(1+(bump-1)*1.6)))
        rings.append(ring)
    if loop:rings.append(rings[0])
    for j in range(l):
        for i in range(n):
            k=(i+1)%n
            F.append((rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]))
    if not loop:
        F.extend((tuple(reversed(rings[0])),tuple(rings[-1])))
def ring(center,u,v,R,T,c,n=18,m=6):
    outer=[]
    for i in range(n+1):
        a=tau*i/n
        outer.append(V(center)+V(u)*(cos(a)*R)+V(v)*(sin(a)*R))
    wrap(outer,T,c,m,n,.026,loop=True)
def chain(pos,count,step=.15,size=.061):
    for j in range(count):
        p=V(pos)+V((0,-j*step,0))
        a=j*pi*.5+.26+.33*sin(j*.32)
        ring(p,(cos(a),0,sin(a)),(0,1.59,0),size,.017,[metal,metal,rust,metal],16,6)
def serialize(mesh):
    v=len(mesh.vertices); mesh.calc_loop_triangles()
    pos=np.empty((v,3),'f'); mesh.vertices.foreach_get('co',pos.ravel())
    pos=pos[:,[0,2,1]]*[6400,6400,-6400]
    assert np.abs(pos).max()<32767 and v<65535
    col=np.empty((v,4),'f'); mesh.color_attributes['Stain'].data.foreach_get('color_srgb',col.ravel())
    ii=np.empty(v,'f');mesh.attributes['Iron'].data.foreach_get('value',ii);col[:,3]=ii
    tri=np.empty((len(mesh.loop_triangles),3),'i');mesh.loop_triangles.foreach_get('vertices',tri.ravel())
    print(mesh.name,v,len(tri))
    def enc(data,fmt):
        return base64.b64encode(np.rint(data).astype(fmt).tobytes()).decode()
    return [enc(pos,'<i2'),enc(np.clip(col,0.,1.)*255,'u1'),enc(tri,'<u2')]
def bake(key,name,where,ratio):
    geo=bpy.data.meshes.new(name)
    geo.from_pydata(P,[],F);geo.update()
    obj=bpy.data.objects.new(name,geo)
    scene.collection.objects.link(obj);obj.location=where
    geo.materials.append(mat)
    rgba=np.asarray(C,'f')/255
    iron=geo.attributes.new('Iron','FLOAT','POINT')
    iron.data.foreach_set('value',np.ascontiguousarray(rgba[:,3]))
    rgba[:,3]=1
    stain=geo.color_attributes.new(name='Stain',type='BYTE_COLOR',domain='POINT')
    stain.data.foreach_set('color_srgb',rgba.ravel())
    mesh=bmesh.new();mesh.from_mesh(geo)
    bmesh.ops.recalc_face_normals(mesh,faces=list(mesh.faces))
    mesh.to_mesh(geo);mesh.free();geo.update()
    geo.polygons.foreach_set('use_smooth',np.ones(len(geo.polygons),dtype=bool))
    pack[key]=[serialize(geo)]
    lod=obj.copy();lod.data=geo.copy();scene.collection.objects.link(lod)
    lod.name=name+' | far';bpy.context.view_layer.objects.active=lod
    mod=lod.modifiers.new('Contour budget','DECIMATE');mod.ratio=ratio;mod.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    pack[key].append(serialize(lod.data))
    lod.hide_render=True;lod.hide_set(True)
    P.clear();F.clear();C.clear()
# Vent parasite. An exposed spinal column, split rib cage, feeding roots and a prolapsed gut.
wrap([(0,-.34,0),(.03,-.66,.17),(-.04,-1.08,.13),(.02,-1.36,.11),(-.03,-1.99,.09)],
    [.022,.24,.397,.345,.25,.18,.05,.01],[hide,vein,wet,vein],19,27,.163,.84)
for j in range(14):
    y=-.42-j*.097
    size=.071+.051*sin(j*.25)
    x=.037*sin(7*y); z=.245+.182*sin(j*.26)+.111*sin(j*.43)**2
    wrap([(x,y+.076,z),(x,y,z+.012),(x,y-.052,z)],[size*.54,size,size*.83,size*.58],
        [ligament,bone,ligament],9,5,.105,.74)
    wrap([(x,y,z),(x-.02,y+.026,z+.092),(x-.018,y+.066,z+.17)],(.046,.036,.001),[ligament,bone,enamel],6,5,.064)
for s in (-1,1):
    for j in range(7):
        y=-.59-j*.157;w=(.36+sin(pi*(j+1)/7)*.257)*(.94+.1*r())
        wrap([(.048*s,y,.351),(.23*s,y+.026,.387),(w*s,y-.052,.222),(.92*w*s,y-.155,.168),(.69*w*s,y-.22-r()*.068,.38)],
            [.056,.074,.054,.037,.021,.003],[ligament,bone,bone,enamel],9,14,.071,.7)
    for j in range(6):
        z=.18+j*.012;k=(r()-.5)*.41;y=-.71-.113*j
        x=s*(.91+r()*.64)
        wrap([(s*.09,y,z),(s*.4,y+.13,z*.35),(s*.707,y+k,.08),(x*.77,y+k*2,.02),(x,y+k*2.4,-.041)],
            [.036,.085,.05,.016,.001],[wet,vein,hide],7,11,.16)
    for j in range(3):
        x=s*(.185+.064*j);z=.16+.053*j
        wrap([(s*.04,-.93,z),(x,-1.51,z+.095),(x*1.3,-1.718,z),(x*.97,-1.937-j*.047,z+.025),(x*.66,-1.73,z+.034),(x*.48,-1.58,.16)],
            [.042,.065,.055,.049,.051,.04],[wet,wet,cut,vein],7,18,.084,.78)
    for j in range(3):
        x=s*(.12+r()*.37);h=1.924+r()*.521
        wrap([(s*.08,-1.144,.28),(x,-1.304,.37),(x*.75,-1.61,.36),(x*.69,-h,.337)],(.046,.029,.019,.005),[wet,vein,wet],6,10,.083)
    chain((s*.31,.012,.082),5,.151)
    wrap([(.31*s,-.59,.08),(.26*s,-.76,.14),(.128*s,-.89,.061)],(.074,.041,.011),rust,8,4,.039)
    # Dorsal cords drag over the exposed rib stumps into the root bed.
    for j in range(7):
        x=s*(.064+j*.036)
        wrap([(s*.19,-.406,.182),(x*.66,-.704,.403),(x,-.913,.473-.012*j),
              (x+.031*s,-1.22,.397),(x*.68,-1.47,.345),(x*.43,-1.69,.272)],
            [.021,.047,.031,.019,.039,.008],[hide,vein,wet,ligament,vein],7,15,.19)
bake('nest','01 | Intake parasite',(0,0,2.57),.184)
# Amputated limb. Torn artery strands trail out of a sheared mechanical collar.
wrap([(-.84,.128,.02),(-.55,.187,.038),(-.12,.147,-.029),(.14,.122,.04),(.37,.094,.092)],
    [.123,.172,.184,.161,.081,.061,.089,.051],[cut,wet,vein,hide],19,22,.12,1.21)
for j in range(10):
    a=pi*j/10;d=cos(a);h=sin(a)
    wrap([(-.87,.14+h*.082,d*.13),(-.464,.167+h*.179,d*.217),(-.104,.117+h*.141,d*.141),(.227,.13+h*.064,.031+d*.085)],
        [.022,.041,.031,.009],[cut,wet,ligament],7,11,.146)
    if j%3:
        wrap([(-.812,.134+h*.116,d*.106),(-.619,.176+h*.176,d*.194),(-.44,.159+h*.188,d*.236),
              (-.251,.163+h*.146,d*.199),(-.019,.124+h*.119,d*.142)],
            [.007,.011,.009,.007,.002],[wet,cut,vein],6,13,.101)
    if j%2:
        wrap([(-.86,.11+h*.126,d*.137),(-.99,.125+h*.046,d*.168),(-1.206,.014,d*.265),(-1.37-r()*.25,.017,d*.36+r()*.14)],
            (.043,.023,.019,.006),[wet,vein,cut],6,8,.127)
for j in range(5):
    ring((-.787+j*.038,.156,0),(0,1,0),(0,0,1.21),.18,.022,[metal,pitch,rust,metal,metal][j],20)
for j in range(3):
    ring((.054+j*.037,.128,.016),(0,1,0),(0,0,1.17),.111,.021,[metal,rust,metal][j],18)
wrap([(.113,.108,.013),(.342,.107,.079),(.49,.068,.114)],(.078,.115,.079),hide,12,8,.131,1.72)
for j in range(5):
    d=j-2;x=.658-.039*d*d;z=.084*d+.11
    wrap([(.282,.096,.037+.025*d),(.409,.113,z),(.49,.134,z+.019*d),(x,.061,z+.028*d)],
        [.032,.048,.038,.029,.021],[wet,hide,vein],8,9,.083)
    wrap([(x-.06,.069,z+.029*d),(x+.041,.051,z+.032*d),(x+.091,.011,z+.028*d),(x+.131,.006,z-.063+.031*d)],
        [.027,.022,.015,.001],[bone,enamel],7,7,.039)
bake('arm','02 | Severed feeder',(.3,0,.0),.192)
# Dismantled loading hook with forged chain and a broken swivel.
chain((0,.0,0),16)
wrap([(0,-2.302,0),(0,-2.435,0),(0,-2.556,0)],(.042,.115,.078,.099,.043),[metal,rust,metal],12,8,.02)
wrap([(0,-2.45,0),(-.017,-2.599,0),(.117,-2.754,0),(.051,-2.918,0),(-.151,-2.883,0),(-.178,-2.737,0),(-.101,-2.682,0)],
     [.05,.067,.061,.051,.044,.029,.004],[rust,metal,metal,vein],9,20,.048,.83)
bake('hook','03 | Winch chain',(-1.68,0,3.0),.23)
# Shattered spindle bone, flaked enamel, spinal segments and torn sinew.
for j in range(8):
    a=r()*tau;x=cos(a)*r()*.58;z=sin(a)*r()*.53
    w=.107+.16*r()
    a=r()*tau
    def tilt(u,y,v):
        return (x+u*cos(a)+v*sin(a),y,z-u*sin(a)+v*cos(a))
    wrap([tilt(-w,.045,-.044),tilt(0,.07,0),tilt(w*.87,.033,.093),tilt(w,.055,.126)],
        [.007,.025,.035,.041,.06,.044],[vein,bone,bone,ligament],7,8,.15)
    if j%3==0:
        wrap([tilt(.03,.05,.01),tilt(.1,.101+r()*.108,-.085),tilt(.162,.025,-.217)],
            [.012,.015,.007,.001],bone,6,6,.13)
    else:
        wrap([tilt(.028,.039,.042),tilt(.057,.072,.092),tilt(.06,.026,.175),tilt(.09,.011,.249)],
            [.03,.024,.008,.002],[cut,vein,wet],6,7,.14)
bake('bones','04 | Castings',(1.54,0,0),.31)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Blight.blend'),compress=True)
(out/'blight.js').write_text('// Generated in Blender from blight.py.\nexport const blight='+json.dumps(pack,separators=(',',':'))+';\n',encoding='utf8')
