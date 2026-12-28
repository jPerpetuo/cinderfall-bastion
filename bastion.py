"""ARES / Bastion foundry and containment halls.
Build with blender --background --factory-startup --python bastion.py -- --blend
All dimensions in metres. The construction frame is Y-up, with local Z pointing
into each hall. Mesh objects, Blender normals and materials use Z-up. Linked
objects allow editing a casting once for every bay. LODs are additive.
"""
from pathlib import Path
from math import sin,cos,sqrt,pi,hypot,atan2
from mathutils import Vector as V, Matrix
from mathutils.bvhtree import BVHTree
import bpy, sys, struct, base64, json, random

out=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.name='Ares / Thermal Extraction'
scenes={}
# sRGB, metallic fraction, roughness multiplier, emission gain
palette=[
 ('Baked soot','252732',.41,1.2,0),('Mill scale','414b52',.78,1,0),
 ('Forged steel','79848c',.76,.99,0),('Cast nickel','a09f93',.88,.83,0),
 ('Powder primer','8e442d',.54,1.15,0),('Safety paint','c58130',.26,1.08,0),
 ('Slag concrete','766f67',.055,1.46,0),('Insulator','16191c',.15,1.3,0),
 ('Radium','ffd5a5',0,.76,5.4),('Tungsten','ff5b15',0,.88,5.7),
 ('Induction','8eddfc',0,.8,4.8),('Ash grey','5a6365',.51,1.16,0),
 ('Fired bronze','a76548',.81,.87,0),('Phosphor','ce3015',0,.79,3.7),
 ('Medical enamel','c1bbaa',.28,.82,0),('Seal yellow','dd9b33',.31,.97,0),
 ('Slate blue','345971',.56,.91,0),('Surge','ffa153',0,.72,2.65),
]
materials=[]
for label,h,m,r,g in palette:
    mat=bpy.data.materials.new(label)
    col=[(c/255)**2.2 for c in bytes.fromhex(h)]+[1]
    mat.diffuse_color=col
    mat.metallic=m
    mat.roughness=.60*r
    if g:
        mat.use_nodes=True
        p=mat.node_tree.nodes['Principled BSDF'].inputs
        p['Base Color'].default_value=col
        p['Emission Color'].default_value=col
        p['Emission Strength'].default_value=g
    materials.append(mat)

basis=Matrix(((1,0,0),(0,0,-1),(0,1,0)))
def frame(x=0,y=0,z=0,ry=0,rz=0,rx=0):
    m=Matrix.Rotation(ry,4,'Y')@Matrix.Rotation(rz,4,'Z')@Matrix.Rotation(rx,4,'X')
    m.translation=V((x,y,z))
    return m
class Place:
    def __init__(self,*a,**kw):
        self.transform=frame(*a,**kw)
    def __enter__(self):chain.append(chain[-1]@self.transform)
    def __exit__(self,*args):chain.pop()
chain=[Matrix.Identity(4)]
kit={}
assembly={}
count=0
def start(label):
    global name,parts,lod
    name=label; parts=[([],[],[]) for i in range(3)];lod=0
def level(i):
    global lod
    lod=i
def vertexlist(pts):
    vv=parts[lod][0]
    n=len(vv)
    mat=basis.to_4x4()@chain[-1]
    vv.extend([mat@V(p) for p in pts])
    return range(n,n+len(pts))
def face(c,idx):
    parts[lod][1].append(tuple(idx))
    parts[lod][2].append(c)

def skin(c,rings,ends=True,outsides=None):
    loops=[]
    for pts in rings:
        loops.append(vertexlist(pts))
    if ends:
        face(c,reversed(loops[0]))
        face(c,loops[-1])
    for i,(a,b) in enumerate(zip(loops,loops[1:])):
        for j in range(len(a)):
            k=(j+1)%len(a)
            face(outsides[i] if outsides else c,(a[j],a[k],b[k],b[j]))
def panel(c,x,y,z,w,h,d,cut=0,bevel=0,rim=None):
    # Machined plate with a planar bevel following the cut corners.
    a,b=w*.5,h*.5
    k=min(cut,.92*min(a,b))
    def contour(depth,inset):
        u=a-inset;v=b-inset;l=k-inset*.59
        if k>0:
            pts=((-u+l,-v),(u-l,-v),(u,-v+l),(u,v-l),(u-l,v),(-u+l,v),(-u,v-l),(-u,-v+l))
        else:pts=((-u,-v),(u,-v),(u,v),(-u,v))
        return [(x+u,y+v,z+depth) for u,v in pts]
    r=[contour(-d*.5,0)]
    if bevel:
        q=min(bevel,a*.46,b*.46,d*.91,k if k else 10)
        r.append(contour(d*.5-q,0))
        r.append(contour(d*.5,q))
    else:r.append(contour(d*.5,0))
    skin(c,r,outsides=[c,c if rim==None else rim])
def profile(c,pts,z,d):
    skin(c,[[(x,y,z+u) for x,y in pts] for u in (-d*.5,d*.5)])
def tube(c,p,q,r,n=10,r2=None,open=False):
    # Plane-normalized sweep with deterministic radial phase.
    p=V(p);q=V(q)
    e=(q-p).normalized()
    a=e.cross(V((1,0,0) if abs(e.x)<.87 else (0,1,0))).normalized()
    b=e.cross(a)
    radial=[a*cos(2*pi*i/n)+b*sin(2*pi*i/n) for i in range(n)]
    skin(c,[[v+t*m for t in radial] for v,m in ((p,r),(q,r2 or r))],not open)
def stud(x,y,z,l=.053,c=3):
    tube(1,(x,y,z-.008),(x,y,z+.01),l*1.35,8)
    tube(c,(x,y,z+.01),(x,y,z+l*.8),l,6,l*.84)
def guide(c,x,y,z,w,h,glow):
    panel(0,x,y,z,w+.14,h+.14,.12,.055)
    panel(c,x,y,z+.058,w+.066,h+.064,.082,.033)
    panel(glow,x,y,z+.106,w,h,.032)
def wire(c,points,r,n=7):
    # Mitered continuous tube with transported cross section.
    path=list(map(V,points));rings=[]
    f=V((0,0,1))
    for i,p in enumerate(path):
        e=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
        if abs(e.dot(f))>.985:f=V((1,0,0))
        right=e.cross(f).normalized()
        f=right.cross(e)
        rings.append([p+r*(f*cos(i*pi*2/n)+right*sin(i*pi*2/n)) for i in range(n)])
    skin(c,rings)
def bar(c,p,q,w,d,z,cut=0):
    x,y=p;a,b=q
    with Place((x+a)*.5,(y+b)*.5,z,rz=atan2(b-y,a-x)):
        panel(c,0,0,0,hypot(b-y,a-x),w,d,cut)
def tie(c,x,y,z,r,n=8):
    tube(c,(x,y-.08,z),(x,y+.08,z),r*1.24,n)

# Store positions with 0.5 mm precision, face normals, material IDs and
# local occlusion baked from the near mesh. The archive shares topology
# across all placements in all five districts.
def bake(mesh,tree):
    mesh.calc_loop_triangles()
    pos=[basis.transposed()@v.co for v in mesh.vertices]
    vn=[tuple(round(e*1000) for e in p) for p in pos]
    # Low discrepancy cosine-weighted hemisphere quadrature local to each face.
    rays=[]
    for i in range(11):
        a=2.4*i
        s=sqrt((i+.22)/11)
        rays.append((s*cos(a),s*sin(a),sqrt(1-s*s)))
    faces=[]
    for p in mesh.polygons:
        n=p.normal
        a=n.orthogonal().normalized();b=n.cross(a)
        origin=p.center+n*.002
        occ=0
        for h,k,t in rays:
            dist=tree.ray_cast(origin,h*a+k*b+t*n,1.9)[3]
            if dist is not None:occ+=1/(1+dist*2.1)
        ao=round(max(0,min(1,1-.92*occ/len(rays)))*255)
        normal=basis.transposed()@n
        faces.append((tuple(round(e*127) for e in normal),p.material_index,ao//6*6))
    attrs={};data=bytearray();idx=bytearray()
    for t in mesh.loop_triangles:
        desc=faces[t.polygon_index]
        normal,c,ao=desc
        for i in t.vertices:
            key=(vn[i],desc)
            index=attrs.get(key)
            if index==None:
                index=attrs[key]=len(attrs)
                data+=struct.pack('<hhhbbbBB',*vn[i],*normal,c,ao)
            idx+=struct.pack('<H',index)
    uv=mesh.uv_layers.new(name='Steel grains')
    for p,(n,c,ao) in zip(mesh.polygons,faces):
        a=max(range(3),key=lambda i:abs(n[i]))
        for li in p.loop_indices:
            x,y,z=pos[mesh.loops[li].vertex_index]
            uv.data[li].uv=((z if a==0 else x)*.52,(z if a==1 else y)*.52)
    print(name,len(attrs),len(idx)//6,'triangles')
    return [len(attrs),base64.b64encode(data+idx).decode('ascii')]
def finish():
    meshes=[]
    vv=[];ff=[]
    for j,(verts,faces,cols) in enumerate(parts):
        if not verts:break
        me=bpy.data.meshes.new(name+(' / casting',' / service',' / fixtures')[j])
        me.from_pydata(verts,[],faces)
        for m in materials:me.materials.append(m)
        for p,c in zip(me.polygons,cols):p.material_index=c
        me.update()
        assert not me.validate(verbose=True),name
        ff.extend([tuple(len(vv)+k for k in f) for f in faces])
        vv.extend(verts)
        meshes.append(me)
    tree=BVHTree.FromPolygons(vv,ff,epsilon=.000025)
    kit[name]=[bake(me,tree) for me in meshes]
    assembly[name]=meshes
placements=[]
def put(sector,key,x,y,z,ry=0,sx=1,sy=1,sz=1,variant=0,rx=0):
    global count
    p=frame(x,y,z,ry,rx=rx)@Matrix.Diagonal((sx,sy,sz,1))
    mat=basis.to_4x4()@p@basis.transposed().to_4x4()
    if sector not in scenes:
        layer=bpy.data.collections.new({-2:'West locks',-1:'Smelting hall',0:'Open forge',1:'Isolation hall',2:'East locks'}[sector])
        scene.collection.children.link(layer)
        scenes[sector]=layer
    for i,mesh in enumerate(assembly[key]):
        o=bpy.data.objects.new(mesh.name,mesh);scenes[sector].objects.link(o)
        o.matrix_world=mat
        count+=len(mesh.loop_triangles)
        if variant:
            for j in (4,9,13,17):
                o.material_slots[j].link='OBJECT';o.material_slots[j].material=materials[{4:16,9:10,13:10,17:10}[j]]
    placements.append([sector,key,x,y,z,round(ry,7),sx,sy,sz,variant,round(rx,7)])


# Load-bearing furnace envelope. Clearances at y <= 5.5 stop at the
# collision line. Service balconies and refractory hoods overhang it.
def tower_bay(hot=False):
    start('Superheater' if hot else 'Scrubber')
    # Bay pitch 8.0, spring height 16, weather skin, fireproofing.
    panel(6,0,7.77,-2.64,8.085,16.15,1.34)
    panel(7,0,7.9,-1.855,7.61,15.94,.28)
    panel(1,0,.49,-.78,8,1.14,1.54)
    panel(2,0,1.67,-1.084,7.57,1.68,1.164,.29,.096)
    panel(1,0,3.44,-.992,6.87,3.84,.75,.31,.087)
    panel(2,0,5.485,-.52,6.79,.34,1.009,.109)
    panel(1,0,5.95,-.66,7.7,.69,1.48,.074)
    panel(7,0,3.38,-.615,5.92,3.48,.273,.294,.06)
    panel(11,0,3.37,-.466,5.64,3.16,.23,.255,.054,2)
    panel(0,0,3.41,-.344,5.498,3.054,.061,.219)
    panel(1,0,3.33,-.285,4.62,2.79,.168,.155)
    # Side resistance spines with flared shoes and cantilevered knees.
    for s in (-1,1):
        x=3.57*s
        panel(1,x,7.75,-1.03,.95,16.09,1.916)
        panel(2,x,7.64,-.118,.664,15.86,.329,.158,.055)
        panel(0,x,7.4,.018,.312,14.71,.092,.073)
        panel(12 if hot else 3,x,3.5,.063,.111,5.59,.036)
        panel(11,x,.75,-.12,1.11,1.82,.33,.173,.039)
        panel(4,x,1.27,.036,1,.39,.064,.031)
        guide(1,x,2.63,-.013,.087,1.38,17 if hot else 8)
        with Place(x,0,0,-pi/2):
            # Recessed taper cut in side profile. Its load travels down the pier.
            profile(11,[(-1,4.3),(.01,4.3),(.17,5.81),(1.48,7.15),(1.48,7.58),(-1,7.58)],0,.68)
            profile(1,[(-.93,7.29),(1.26,7.29),(1.26,8.91),(.76,10.1),(.76,14.9),(-.93,14.9)],0,.79)
            profile(1,[(-1.46,14.6),(.52,14.6),(1.47,15.8),(1.47,16.52),(-1.46,16.52)],0,.84)
        panel(2,x,11.68,.738,.48,6.53,.23)
        panel(4 if hot else 11,x,8.08,1.24,.694,1.28,.22,.11)
        panel(1,x,16.18,1.45,.995,.62,.29)
    # Window under the cantilever separating the low and high service decks.
    panel(7,0,6.73,-.85,7.11,1.03,1.2)
    panel(0,0,7.23,-.13,8.01,.48,2.808)
    panel(2,0,7.43,1.118,7.995,.449,.509)
    panel(4 if hot else 1,0,7.38,1.405,7.94,.215,.106)
    # Edge-lit recessed maintenance grille.
    panel(1,0,13.78,-.83,6.59,3.13,1.52,.359,.12)
    panel(11,0,15.36,-.49,8,.82,1.478,.29)
    panel(0,0,15.91,-.826,8,.39,2.926)
    panel(2,0,16.26,-.75,8,.378,2.4)
    if hot:
        # Hot stack / canted pressure manifold
        for i in (-1,0,1):
            x=i*1.79
            panel(1,x,10.047,-.965,1.71,5.1,1.26,.41)
            tube(4 if i else 11,(x,7.53,-.237),(x,12.485,-.237),.661,14)
            for y in (8.087,11.94):
                tube(2,(x,y-.236,-.237),(x,y+.237,-.237),.786,14)
            guide(7,x,9.924,.455,.067,2.314,9)
        panel(7,0,13.705,-.026,5.573,2.632,.31,.355)
        for i in (-1,0,1):
            panel(1,i*1.755,13.71,.094,1.502,2.318,.47,.22)
            guide(2,i*1.755,14.153,.34,.879,.062,17)
    else:
        panel(1,0,10.31,-1.018,6.168,5.614,1.357,.413,.18)
        panel(0,0,10.19,-.392,5.76,5.131,.561,.359)
        for s in (-1,1):
            x=s*1.377
            panel(11,x,10.26,-.046,2.6,4.843,.252,.319,.14)
            panel(7,x,10.25,.09,2.269,4.502,.131,.237)
            guide(1,x,12.83,.173,1.893,.179,8)
        panel(2,0,13.87,-.046,5.39,1.99,.604,.273,.117)
        panel(4,0,13.872,.271,4.996,1.734,.153,.186)
        panel(0,0,13.96,.428,4.475,1.38,.236,.149)
    guide(0,0,5.564,-.035,2.612,.091,17 if hot else 8)
    # Guard rail, raceways, transient louvres.
    level(1)
    for y in (8.122,8.596):
        tube(12,(-4,y,1.16),(4,y,1.16),.048,6)
    for i in range(7):
        panel(4 if i%3==0 else 2,-3.1+i*1.049,8.077,1.153,.077,1.096,.095)
        panel(7,-3+i,6.687,-.218,.108,1.185,.204)
    for y,r in ((6.46,.15),(6.87,.18)):
        tube(12 if y>6.6 else 1,(-3.35,y,-.041),(3.35,y,-.041),r,10)
        for x in (-2,0,2):
            tube(2,(x-.079,y,-.041),(x+.079,y,-.041),r*1.14,10)
    if hot:
        for i in (-1,0,1):
            x=i*1.79
            for y in (8.38,8.71,11.51,11.7):
                tube(1,(x,y-.051,-.237),(x,y+.051,-.237),.71,12)
            for s in (-1,1):
                cx=x+s*.475
                tube(3,(cx,7.98,.349),(cx,11.98,.349),.059,7)
                for j in (12.781,13.31,13.843):
                    panel(2,cx,j,.319,.29,.18,.141)
        for y in (.46,.62,1.351):
            panel(0,0,y,-.025,6.38,.067,.114)
        # Service doors with worn safety bands
        for s in (-1,1):
            x=1.242*s
            panel(11,x,3.372,-.197,2.388,2.691,.137,.146,.045)
            panel(1,x,3.598,-.117,2.038,1.968,.138,.221,.052)
            panel(4,x,2.253,-.051,1.864,.262,.069)
            guide(0,x-.432*s,3.751,-.073,.058,.516,9)
    else:
        for s in (-1,1):
            for j in range(11):
                with Place(1.377*s,8.381+j*.376,.17,rx=-.57):
                    panel(11 if j%4 else 2,0,0,0,2.087,.221,.52)
            x=1.021*s
            wire(0,[(x,16.13,.19),(x,15.441,.262),(x,15.141,.441),(x,14.819,.673),(x,13.163,.673),(x,12.908,.577),(x,12.803,.301)],.154,9)
        for j in range(9):
            with Place(0,2.138+j*.308,-.158,rx=-.48):
                panel(2 if j in (2,6) else 11,0,0,0,4.252,.139,.224)
        panel(1,0,3.421,-.024,.14,2.893,.103)
        for i in range(3):
            panel(0,0,.173+i*.241,-.029,6.12,.105,.057)
    for s in (-1,1):
        x=s*3.575
        for j in (3.8,5.16,9.61,14.663):
            panel(3,x,j,.163 if j<6 else .871,.556,.141,.132)
        bar(2,(x,5.312),(x,6.981),.18,.196,.11)
        panel(7,s*2.613,3.391,-.276,.412,2.651,.267,.119)
        tube(12 if hot else 2,(s*2.612,2.32,-.109),(s*2.612,4.542,-.109),.111,10)
        for y in (2.373,2.684,4.249,4.511):tie(3,s*2.612,y,-.109,.111)
        panel(4,s*2.564,5.504,-.035,.91,.208,.176)
        for j in range(3):
            panel(0,x,1.613+j*.135,.026,.467,.041,.118)
        with Place(x,0,0,-pi/2):
            bar(2,(.146,5.642),(1.481,7.143),.174,.473,0)
    level(2)
    # Cast screw heads, weather baffles, valve reliefs and ceramic fuses.
    for s in (-1,1):
        for y in (.371,.611,1.608,1.966):
            for i in (-1,1):stud(s*3.596+i*.262,y,.055,.048)
        for y in (2.307,4.289,4.604):
            for x in (2.257,2.848):stud(s*x,y,-.202,.049)
        for j in range(6):
            x=(j+.53)*.478
            bar(5,(s*x,1.364),(s*x+s*.161,1.536),.107,.036,-.497)
        for y in (2.123,4.57,6.114):
            panel(11,s*3.125,y,-.214,.289,.173,.44,.023,.023)
        x=s*3.061
        wire(7,[(x,1.756,-.137),(x,1.999,-.077),(x,3.714,-.077),(x+s*.138,4.528,-.038),(x+s*.23,5.68,-.061)],.042,8)
    for j in (-1,0,1):
        panel(2,j*.885,5.55,.091,.043,.171,.073)
    finish()

tower_bay()
tower_bay(True)


def screw_ring(x,y,z,r,n,m,rad=.036):
    for i in range(n):
        a=i*pi*2/n+.171
        tube(m,(x+cos(a)*r,y+sin(a)*r,z),(x+cos(a)*r,y+sin(a)*r,z+.031),rad,6)
def cover(accumulator):
    start('Belt drive' if accumulator else 'Arc converter')
    # Isolated press skid. The two outward-facing assemblies differ by an
    # eighth-turn in tooling, but share lift lugs and a sheared reinforced tray.
    # 4.0 × 3.40 m service envelope incl spring isolators, 2.5 m clear height.
    def slab(c,y,w,d,h,k,b=0):
        with Place(0,y,0,rx=-pi/2):
            panel(c,0,0,0,w,d,h,k,b)
    slab(1,.105,3.993,3.391,.204,.311,.052)
    slab(7,.246,3.658,3.07,.18,.317,.026)
    slab(0,1.146,3.564,2.784,1.892,.275)
    slab(11,2.247,3.91,3.336,.187,.27,.049)
    slab(1,2.376,3.822,3.209,.139,.307,.052)
    slab(2,2.439,3.475,2.801,.063,.22,.022)
    for sx in (-1,1):
        for sz in (-1,1):
            x=sx*1.74;z=sz*1.435
            tube(1,(x,.191,z),(x,2.256,z),.183,8)
            for y in (.361,2.051):
                tube(2,(x,y-.136,z),(x,y+.139,z),.247,8)
            # Diagonal skid edges and shock struts.
            with Place(x,1.261,z,atan2(sx,sz)):
                panel(2,0,0,.154,.329,1.885,.203,.12,.057,3)
                panel(1,0,.107,.25,.174,.876,.053,.071)
                panel(4,0,.571,.274,.136,.392,.052,.052)
    for k in range(4):
        with Place(0,0,0,k*pi/2):
            front=k%2==0
            w=3.084 if front else 2.505
            z=1.417 if front else 1.735
            panel(7,0,1.232,z,w+.09,1.971,.159,.135)
            panel(2,0,1.239,z+.058,w,1.83,.171,.137,.042,11)
            panel(1,0,1.245,z+.138,w-.124,1.699,.089,.17,.041)
            panel(7,0,1.244,z+.18,w-.316,1.398,.057,.113)
            panel(11,0,.325,z+.127,w-.177,.109,.183,.031,.023)
            panel(4 if front else 11,0,2.217,z+.217,w-.188,.15,.116,.043,.031)
            if front and accumulator:
                for i in (-1,1):
                    x=i*.664
                    tube(1,(x,1.23,z+.188),(x,1.23,z+.264),.656,24)
                    tube(12,(x,1.23,z+.255),(x,1.23,z+.286),.566,24)
                    tube(7,(x,1.23,z+.28),(x,1.23,z+.307),.489,24)
                    tube(11,(x,1.23,z+.305),(x,1.23,z+.393),.188,12,.133)
                    tube(3,(x,1.23,z+.394),(x,1.23,z+.413),.117,8)
            elif front:
                x=-.397
                panel(11,x,1.225,z+.198,1.86,1.209,.13,.111,.033)
                panel(4,x,1.246,z+.255,1.644,.867,.046,.071)
                panel(1,x,1.256,z+.278,1.477,.753,.044,.083)
                panel(7,x,1.253,z+.308,1.333,.591,.029,.037)
                for i in (0,1):
                    cx=.783+.312*i
                    tube(4 if i else 11,(cx,.638,z+.24),(cx,1.837,z+.24),.116,11)
                guide(1,-.36,1.251,z+.27,.809,.044,17)
            else:
                guide(1,0,1.995,z+.126,.904,.043,8 if accumulator else 17)
                for i in range(7):
                    with Place(0,.673+i*.197,z+.213,rx=-.53):
                        panel(11,0,0,0,2.024,.129,.135,.051,.014)
            level(1)
            for s in (-1,1):
                x=s*(w*.5-.174)
                panel(3,x,1.875,z+.176,.215,.229,.132,.069,.034)
                panel(0,x,1.875,z+.224,.137,.158,.08,.045,.022)
                tube(3,(x,1.875,z+.262),(x,1.875,z+.294),.064,6)
                panel(4,x,.529,z+.194,.14,.139,.127,.029)
                if not front:
                    panel(0,x,1.118,z+.267,.116,1.112,.112,.041)
                    panel(2,x,1.077,z+.316,.068,.864,.051,.032)
            if front and accumulator:
                for i in (-1,1):
                    x=i*.664
                    for j in range(10):
                        with Place(x,1.23,z+.309,rz=j*pi/5):
                            with Place(.311,0,0,rx=.366):
                                panel(2,0,0,0,.334,.099,.04)
                    for j in (-2,-1,0,1,2):
                        w2=sqrt(.255-.032*j*j)
                        bar(1,(x-w2,1.23+j*.178),(x+w2,1.23+j*.178),.044,.034,z+.361)
            elif front:
                for i in range(12):
                    panel(1,-1.074+i*.121,1.736,z+.263,.076,.056,.037)
                for i in (0,1):
                    for y in (.696,.813,1.586,1.805):
                        tie(2,.783+i*.312,y,z+.24,.116)
                for j in (-1,1):
                    panel(3,-.389+j*.687,1.256,z+.326,.071,.237,.067,.019)
                panel(7,-.376,.697,z+.274,1.36,.083,.03)
                for i in range(6):panel(13 if i==0 else 5,-.926+i*.118,.697,z+.293,.078,.043,.036)
            else:
                for i in range(7):
                    with Place(-.704+i*.237,.432,z+.193,rz=-.53):
                        panel(5,0,0,0,.114,.112,.014)
            # Ground clamps, ring lugs and bolt caps. 
            level(2)
            for s in (-1,1):
                x=s*(w*.5-.127)
                stud(x,.524,z+.243,.042)
                for y in (.694,1.039,1.523):
                    stud(x,y,z+.195,.032)
                for i in (1,2,3):
                    stud(s*i*(w*.115),2.21,z+.275,.027)
            if front and accumulator:
                for x in (-.664,.664):screw_ring(x,1.23,z+.268,.604,12,3,.036)
            if front and not accumulator:
                for y in (.824,1.657):
                    for x in (-1.213,.422):stud(x,y,z+.255,.037)
            level(0)
    level(1)
    with Place(0,2.475,0,rx=-pi/2):
        for s in (-1,1):
            panel(1,0,s*.632,0,2.475,1.059,.033,.146,.013)
            panel(11,0,s*.632,.013,2.37,.992,.036,.143,.018)
            panel(7,s*1.457,0,.001,.296,2.056,.047,.117)
            for i in range(11):
                panel(1,s*1.455,-.832+i*.166,.022,.251,.089,.039,.039)
    # Service handle with cylindrical grip.
    for x in (-1.71,1.71):
        for z in (-.634,.634):
            panel(1,x,2.379,z,.256,.136,.224,.031)
        tube(12,(x,2.392,-.653),(x,2.392,.653),.071,12)
    level(2)
    for sx in (-1,1):
        for sz in (-1,1):
            x=sx*1.74;z=sz*1.435
            with Place(x,1.261,z,atan2(sx,sz)):
                for y in (-.848,-.638,.746):
                    stud(0,y,.247,.041)
    finish()
cover(False)
cover(True)


# Recirculation lock. The top shell and short offset H legs are closed at
# their edges, even when the adjacent district is culled behind a gate.
start('Lock cheek')
panel(6,0,3.77,-.928,5.056,7.63,1.016)
panel(1,0,3.671,-.452,4.921,7.441,.362,.209)
panel(2,0,.258,-.202,5,.547,.378,.07,.035)
panel(0,0,2.37,-.235,4.54,3.551,.154,.153)
panel(11,0,2.27,-.14,4.184,3.163,.121,.178,.052)
panel(1,0,2.259,-.077,3.766,2.809,.106,.197,.041)
panel(4,0,2.271,-.031,3.464,.403,.021)
panel(0,0,5.389,-.371,4.769,2.507,.189,.207)
panel(2,0,4.073,-.168,4.942,.366,.315)
panel(11,0,6.58,-.23,4.99,.234,.383)
for j in range(3):
    y=4.576+j*.589
    tube(12 if j==1 else 2,(-2.51,y,-.171),(2.51,y,-.171),.221,12)
for s in (-1,1):
    x=s*2.265
    panel(2,x,3.764,-.176,.466,7.628,.433,.184,.059)
    panel(1,x,2.32,.039,.287,3.813,.118,.124,.031)
    guide(0,x,2.67,.047,.072,1.846,9)
    with Place(x,7.552,.014,-pi/2):
        profile(11,[(-.199,-1.598),(.073,-1.598),(1.144,-.199),(1.144,.011),(-.199,.011)],0,.424)
        bar(3,(.063,-1.346),(1.116,-.113),.112,.443,.002)
    panel(11,x,.49,-.211,.512,.899,.548,.093,.067)
level(1)
for i in range(3):
    y=4.576+i*.589
    for x in (-1.821,-1.656,.133,1.875):
        tube(1,(x-.077,y,-.171),(x+.077,y,-.171),.267,12)
for s in (-1,1):
    panel(7,s*1.539,2.264,-.044,.229,2.374,.083,.107)
    tube(2,(s*1.539,1.287,.009),(s*1.539,3.331,.009),.056,8)
    for y in (1.418,1.613,3.115):tie(3,s*1.539,y,.009,.064)
    panel(0,s*.593,1.491,-.024,1.059,.632,.096,.105)
    for i in range(5):
        panel(11,s*.593,1.273+i*.112,.023,.939,.064,.055)
    for x in (.211,.496,.779):
        with Place(s*x,2.272,-.012,rz=.508):
            panel(5,0,0,0,.126,.343,.014)
    panel(7,s*2.263,5.41,-.021,.381,1.624,.117)
    for j in range(5):
        panel(1,s*2.263,4.871+j*.268,.068,.347,.147,.115)
guide(0,0,.342,-.041,1.91,.057,8)
wire(7,[(-2.432,6.141,.056),(-1.296,5.759,.139),(-.766,5.654,.167),(-.171,5.593,.179),(.556,5.673,.157),(1.65,6.019,.103),(2.372,6.174,.056)],.048)
level(2)
for s in (-1,1):
    for y in (1.088,2.286,3.541):
        for x in (1.835,2.099):stud(s*x,y,-.073,.041)
    for i in range(5):
        stud(s*(.373+i*.307),.137,-.021,.032)
    for s2 in (-1,1):
        stud(s*2.266+s2*.121,.591,.06,.037)
finish()

start('Lock throat')
# Right beneath the storm shutters.
panel(6,0,11.888,-1.313,7.32,8.795,2.01)
panel(1,0,8.56,-.303,7.764,2.131,1.31)
panel(2,0,8.439,.36,7.628,1.858,.694,.253,.073)
panel(0,0,8.435,.663,7.284,1.467,.251,.262)
panel(4,0,8.41,.81,6.928,.761,.188,.147)
panel(1,0,8.373,.935,4.161,.659,.166,.231)
guide(1,0,8.405,1.011,3.199,.146,9)
panel(0,0,12.603,-.155,7.026,5.831,.61,.295)
panel(2,0,15.699,-.091,7.718,.559,.912,.137)
panel(11,0,16.194,-.11,7.721,.474,1.326,.109)
for s in (-1,1):
    panel(1,s*3.355,12.604,.185,.542,6.387,1.122)
    panel(2,s*3.42,12.581,.739,.312,6,.196,.127)
    bar(11,(s*3.012,9.437),(s*1.343,15.43),.603,.72,.361,.138)
    bar(2,(s*3.041,9.56),(s*1.425,15.304),.273,.152,.713,.061)
    tube(12,(s*.578,9.44,.531),(s*.578,15.489,.531),.456,12)
    for y in (9.81,14.497):
        tie(3,s*.578,y,.531,.477,12)
level(1)
for s in (-1,1):
    for j in range(6):
        with Place(s*(2.213+j*.219),8.419,.914,rz=.461):
            panel(5,0,0,0,.136,.539,.033)
    for j in range(4):
        tie(1,s*.578,10.476+j*.911,.531,.45,12)
    guide(0,s*3.419,12.81,.775,.13,1.881,9)
    for j in range(5):
        panel(0,s*3.191,15.826-j*.195,.383,.311,.129,.298)
    for j in range(6):
        panel(1,s*2.213,12.533+j*.418,.249,1.609,.171,.257)
    wire(7,[(s*3.301,14.462,.922),(s*3.12,12.043,1.111),(s*2.57,11.511,1.201),(s*1.811,11.113,1.239),(s*1.287,11.357,1.207),(s*.333,14.711,1.039)],.074)
finish()

start('Chiller roof')
# Lock roof local x runs along passage. Local z is lateral.
panel(6,0,7.94,0,5.061,.821,7.257)
panel(1,0,7.654,0,4.986,.413,7.193)
panel(0,0,7.421,0,4.179,.271,4.728)
for s in (-1,1):
    panel(2,2.344*s,7.408,0,.284,.421,7.197)
    panel(11,0,7.358,s*2.026,4.671,.259,.295)
    panel(0,0,7.318,s*1.343,4.124,.267,.786)
    panel(8,0,7.168,s*1.349,2.713,.071,.147)
    tube(12,(-2.527,7.302,s*.381),(2.527,7.302,s*.381),.279,10)
level(1)
for s in (-1,1):
    for j in (-1,0,1):
        x=j*1.351
        tube(1,(x-.063,7.302,s*.381),(x+.063,7.302,s*.381),.328,10)
        panel(2,x,7.127,s*1.349,.043,.061,.349)
    for j in range(9):
        panel(1,j*.481-1.918,7.359,s*2.88,.341,.431,1.082)
finish()

start('Vault rafters')
# 8 × 11 roof truss with service rails and suspended cables.
panel(1,0,15.467,0,8.113,1.051,11.07)
panel(0,0,14.907,0,7.911,.513,10.924)
for s in (-1,1):
    x=3.763*s
    panel(2,x,14.331,0,.497,.971,11.011)
    panel(11,x,13.933,0,.668,.311,11.037)
    tube(4,(s*2.818,14.333,-5.516),(s*2.818,14.333,5.516),.412,10)
    panel(1,s*1.573,14.499,0,.853,.541,9.672)
    panel(8,s*1.513,14.217,0,.182,.067,6.443)
    z=s*5.386
    panel(11,0,14.197,z,7.489,.992,.246)
    panel(2,0,13.016,z,7.574,.217,.25)
    for k in range(4):
        bar(11,(-3.624+k*1.815,13.061 if k%2 else 13.891),(-1.81+k*1.815,13.891 if k%2 else 13.061),.163,.139,z)
    # Catenary on one half to break mirror symmetry.
    wire(7,[(s*(1.283+.713*sin(i*.31)),13.109-(1.188+.45*s)*sin(pi*i/10),i*1.079-5.395) for i in range(11)],.076,6)
level(1)
for s in (-1,1):
    for i in range(4):
        z=-4.084+i*2.714
        tube(2,(s*2.818,14.333,z-.114),(s*2.818,14.333,z+.114),.487,10)
        panel(11,s*1.53,14.116,z,.677,.167,.11)
finish()


# Massive vault end-block. Nested counter-rotor housings sit under the
# lateral pumping gantry. The discharge nozzles have an outer thermal return
# and inset diffusion vanes instead of an unbroken emissive disk.
def circle(c,x,y,z,r,length,n=18,r1=None):
    tube(c,(x,y,z-length*.5),(x,y,z+length*.5),r,n,r1)
def collar(c,x,y,z,r,d,n=20):
    # continuous forged ring with chamfered cross section
    sec=[(r-d*.57,-d*.51),(r+d*.57,-d*.51),(r+d*.57,d*.36),(r+d*.43,d*.51),(r-d*.43,d*.51),(r-d*.57,d*.36)]
    loops=[]
    for a,b in sec:
        loops.append(vertexlist([(x+a*cos(2*pi*i/n),y+a*sin(2*pi*i/n),z+b) for i in range(n)]))
    for a,b in zip(loops,loops[1:]+loops[:1]):
        for j in range(n):
            k=(j+1)%n
            face(c,(a[j],a[k],b[k],b[j]))
start('Cyclotron')
with Place(0,8.788,0):
    circle(1,0,0,.454,4.256,1.378,48,4.053)
    collar(2,0,0,1.038,3.911,.453,48)
    circle(0,0,0,1.107,3.781,.221,48)
    collar(9,0,0,1.282,3.484,.161,48)
    collar(12,0,0,1.299,3.246,.216,48)
    circle(7,0,0,1.275,3.098,.297,48)
    circle(13,0,0,1.427,2.909,.096,48)
    circle(2,0,0,1.663,1.583,.562,32,1.267)
    collar(1,0,0,1.861,1.244,.199,32)
    circle(1,0,0,2.011,1.104,.257,32)
    collar(17,0,0,2.118,.986,.075,32)
    circle(2,0,0,2.132,.842,.318,20,.729)
    circle(12,0,0,2.317,.483,.187,16,.313)
    circle(0,0,0,2.447,.299,.105,16)
    for i in range(28):
        with Place(0,0,0,rz=pi*i/14):
            with Place(2.195,0,1.494,rz=.252,rx=-.521):
                panel(11,0,0,0,1.79,.342,.25,.072)
            if i%2==0:
                with Place(3.767,0,1.416):
                    panel(1,0,0,0,.997,.303,.423,.091,.047)
                    panel(2,.114,0,.197,.597,.19,.136,.046)
    level(1)
    screw_ring(0,0,2.155,.66,12,3,.059)
    screw_ring(0,0,1.299,3.707,49,2,.069)
    for i in range(14):
        with Place(0,0,0,rz=pi*i/7):
            circle(3,3.766,0,1.718,.074,.114,6)
            circle(0,1.389,0,1.779,.101,.132,6)
    level(0)
for s in (-1,1):
    x=s*4.707
    panel(1,x,8.988,.676,1.246,9.921,1.511,.35,.151)
    panel(2,x,7.935,1.393,.871,5.031,.297,.232,.095)
    bar(4,(s*1.026,4.536),(x,6.557),.217,.354,1.759)
    bar(1,(s*1.216,4.189),(x,6.227),.551,.411,1.687)
    guide(0,x,10.127,1.545,.188,4.627,9)
    for y in (5.089,13.194):
        panel(1,x,y,1.506,1.289,.74,.619,.113,.084)
        for h in (-1,1):
            circle(3,x+h*.393,y,1.831,.133,.139,7)
    panel(1,s*5.793,9.022,.569,.817,10.79,1.221,.142)
    level(1)
    for j in range(3):
        h=6.079+j*.69
        wire(12 if j==1 else 0,[(x+s*.489,h,1.256),(x+s*.981,h-.393,1.467),(x+s*1.449,h-.017,1.689),(x+s*1.59,h+.54,1.801),(x+s*1.645,12.108,1.469+j*.329),(x+s*2.011,13.529,1.045),(x+s*3.868,14.688,-.239)],.133+j*.022)
    level(0)
panel(1,0,13.729,.639,11.17,.781,2.278,.249,.114)
panel(2,0,4.893,.739,7.857,.449,1.888,.071)
panel(11,0,4.037,.486,10.446,.812,1.347,.217,.071)
panel(1,0,3.28,.169,11.986,.636,.772,.176,.069)
for i in (-3,-2,-1,0,1,2,3):
    panel(0,1.33*i,4.178,1.138,1.013,.413,.216,.109)
    panel(17,1.33*i,4.171,1.253,.91,.096,.046)
finish()

start('Venting spire')
# Distant silhouettes above the district walls. Individual pilasters have
# high mast lights, bridge canopies and red obstruction beacons.
panel(1,0,7.511,.142,6.711,18.126,6.116,.212)
panel(11,0,16.799,.011,7.382,3.983,7.29,.553,.199)
panel(1,-.618,22.166,-.912,4.976,9.635,4.797,.287)
panel(0,-.618,22.419,1.637,3.944,7.971,.263)
for s in (-1,1):
    x=-.612+1.269*s
    tube(2,(x,18.64,1.946),(x,25.988,1.946),.547,8)
    panel(1,-.623+2.066*s,22.318,1.636,.487,9.346,.466)
    panel(3,-.623+2.066*s,25.676,1.918,.207,1.17,.277)
tube(2,(2.611,18,1.027),(2.611,29.186,1.027),1.074,10,.729)
tube(12,(2.611,25.781,1.027),(2.611,26.934,1.027),.927,10)
tube(0,(2.611,29.026,1.027),(2.611,29.459,1.027),.907,10)
panel(13,2.611,29.579,1.591,.19,.354,.182)
panel(2,-.618,27.222,-.912,5.346,1.039,5.017)
panel(1,-.987,28.657,-.634,2.86,2.079,2.537,.501)
for x,h in ((-1.959,32.067),(-.956,31.577),(-1.688,29.681)):
    panel(1,x,(h+27)*.5,-.346,.117,h-27,.117)
panel(13,-1.959,32.081,-.346,.156,.216,.156)
level(1)
for j in range(14):
    panel(1,-.645,19.014+j*.509,2.673,3.769,.099,.459)
for s in (-1,1):
    x=-.612+1.269*s
    for y in (18.991,21.379,25.653):
        tie(12,x,y,1.946,.549)
    wire(7,[(x,23.147,2.016),(x+s*1.576,21.116,2.382),(x+s*1.743,19.013,2.692),(x+s*1.826,18.221,3.764),(x+s*1.948,14.349,3.811)],.114)
    panel(8,2.857*s,17.58,3.677,.182,.907,.122)
finish()

start('Aerial ore bridge')
# Modular suspended gantry, 10 m between hangers.
panel(1,0,.046,0,10.011,.293,2.338)
panel(2,0,2.201,0,10.011,.245,2.338)
for s in (-1,1):
    z=s*1.056
    panel(11,0,.263,z,10.004,.261,.298)
    panel(11,0,2.013,z,10.004,.238,.297)
    for j in range(6):
        bar(1,(-5+j*1.666,.34 if j%2 else 1.966),(-3.333+j*1.666,1.966 if j%2 else .34),.164,.176,z)
    tube(12,(-5,.834,.515*s),(5,.834,.515*s),.35,8)
    panel(2,-4.913,1.171,z,.211,2.131,.471)
    panel(17,-4.918,.643,z*1.287,.116,.415,.107)
wire(7,[(i-4.985,-2.1*sin(pi*i/10),-.672) for i in range(11)],.068,6)
finish()

start('Reflux silos')
for i in (-1,1):
    x=i*1.874
    tube(2,(x,13.562,-.512),(x,23.776,-.512),1.757,16,1.686)
    for y in (14.111,18.731,22.868):
        tube(1,(x,y-.183,-.512),(x,y+.196,-.512),1.857,16)
    tube(1,(x,23.731,-.512),(x,24.677,-.512),1.713,16,1.042)
    tube(0,(x,24.619,-.512),(x,25.213,-.512),1.184,16)
    panel(9,x,25.291,.634,.229,.128,.116)
    panel(4,x,19.119,1.261,.693,7.483,.247)
    tube(1,(x+1.163,15.711,.987),(x+1.163,24.037,.987),.273,8)
    panel(0,x,18.529,1.681,.693,1.177,.656,.143)
    panel(17,x,18.681,2.033,.403,.131,.065)
panel(1,0,12.449,-.529,7.898,4.946,5.362)
panel(11,0,17.29,.071,7.926,.352,4.946)
panel(1,0,17.663,2.501,7.883,.536,.257)
level(1)
for x in (-3,-1,1,3):
    panel(1,x,18.273,2.416,.079,1.214,.079)
for y in (18.3,18.786):tube(12,(-4,y,2.431),(4,y,2.431),.036,6)
for i in range(21):panel(2,-.081,19.047+i*.284,1.367,.59,.041,.049)
for s in (-1,1):panel(1,s*.292-.081,21.911,1.339,.067,6.344,.062)
finish()


start('Supply catenary')
for j in range(3):
    wire(7 if j else 12,[(i-10,-(3.453-.892*j)*sin(i*pi/20),.411*j+.293*sin(i*pi/20)) for i in range(21)],.111 if j<1 else .071,6)
finish()
# District stage and exact collision envelope.
rng=random.Random(32143)
def bay(d,x,z,yaw,w,kind,sy=1):
    put(d,'Superheater' if kind else 'Scrubber',x,0,z,yaw,w/8,sy,variant=1 if d>0 else 0)
for s in (-1,1):
    for t in (-1,1):
        # Apertures are frame clear at z=0,±16. All access locks are identical
        # in world-space width, including the H cross aisle.
        bay(0,s*30,t*8,-s*pi/2,8.8,t==s)
        bay(s,s*46,t*8,s*pi/2,8.8,t!=s)
        bay(s,s*46,t*20.8,s*pi/2,2.412,False)
        for j in range(2):
            bay(0,s*30,t*(23.2+7.2*j),-s*pi/2,7.2,j%2==0)
            bay(0,s*(19.5+7*j),-34,0,7,j==1)
        # Linked skids. Front service panels face the long sightline.
        put(0,'Arc converter',s*10,0,t*10,(0 if t<0 else pi),4.2/4,2.45/2.5,3.3/3.4)
        put(0,'Belt drive',s*18,0,t*22,-s*pi/2,4.5/4,3.35/2.5,3.3/3.4)
        put(s,'Belt drive',s*62,0,t*8,0 if t<0 else pi,3.9/4,2.55/2.5,3.6/3.4,variant=int(s==1))
        put(s,'Arc converter',s*70,0,t*4,-s*pi/2,4/4,1.4/2.5,2.8/3.4,variant=int(s==1))
        for j in range(4):
            bay(s,s*(50+8*j),t*22,pi if t>0 else 0,8,(j+t+s)%3!=0)
        # Short run of stack pairs behind the high outer parapet.
        put(0,'Reflux silos',s*31.2,1.393,t*21.41,-s*pi/2,variant=int(s==1))
        put(0,'Venting spire',s*36.4,1.792,t*33.807,-s*pi/2,1,1.294,1)
    for z in (-16,0,16):
        put(0,'Lock throat',s*30,0,z,-s*pi/2,variant=int(s==1))
        put(s,'Lock throat',s*46,0,z,s*pi/2,variant=int(s==1))
        for cx in (32.5,43.5):
            for t in (-1,1):
                put(2*s,'Lock cheek',s*cx,0,z+t*3.6,pi if t>0 else 0,variant=int(s==1))
            put(2*s,'Chiller roof',s*cx,0,z,variant=int(s==1))
        put(2*s,'Chiller roof',s*38,0,z,0,1.20,variant=int(s==1))
    for t in (-1,1):
        for j in range(2):
            for x,k in ((35,1),(41,-1)):
                put(2*s,'Lock cheek',s*x,0,t*(5.8+j*4.4),k*s*pi/2,.88,variant=int(s==1))
            put(2*s,'Chiller roof',s*38,0,t*(5.8+j*4.4),pi/2,.88,1,6/7.2,variant=int(s==1))
        put(2*s,'Lock cheek',s*38,0,t*19.6,pi if t>0 else 0,1.202,variant=int(s==1))
    # Bottled reactor hall.
    for j in range(6):
        bay(s,s*78,(-2.5+j)*44/6,-s*pi/2,44/6,j not in (2,3))
    put(s,'Cyclotron',s*78,0,0,-s*pi/2,variant=int(s==1))
    for i in range(4):
        for j in range(4):put(s,'Vault rafters',s*(50+i*8),0,(-1.5+j)*11,variant=int(s==1))
    # Cable drops crossing the open furnace from the crane power stations.
    for j in range(2):
        put(0,'Supply catenary',s*26,20.8+j*.783,1.601+j*.734,pi/2,2.971,1+j*.26,1)
    put(0,'Supply catenary',s*17.271,21.022,-30.69,0,1.202,1.162)
    put(0,'Venting spire',s*33.9,0,28.369,pi,1.05,1.022,1)
    for j in range(6):
        put(0,'Aerial ore bridge',s*33.29,18.73,(j-2.5)*10,pi/2)
for j in range(8):bay(0,(j-3.5)*7.5,34,pi,7.5,j in (1,2,5))
for x in (-24.773,-18.773,19.963,26.188):
    put(0,'Venting spire',x,0,-38.203,0,.79,rng.uniform(.735,1.22),1)
for x in (-18.916,-9.867,8.143):
    put(0,'Reflux silos',x,0,36.131,pi,1,rng.uniform(.861,1.23),1)
for x in (-22.5,-13.5,-4.5,4.5,13.5,22.5):put(0,'Aerial ore bridge',x,20.264,32.173,pi,.9)
# Parallax skyline. Keep the jagged backdrop non-uniform at oblique angles.
for quadrant in range(4):
    a=quadrant*pi/2
    for i in range(-6,7):
        if rng.random()<.296 and abs(i)>2:continue
        u=i*9+rng.uniform(-1.69,1.69)
        v=-rng.uniform(88,103) if quadrant%2 and abs(u)<31 else -rng.uniform(49.6,68.6)
        h=rng.uniform(.852,1.818)
        if quadrant==0 and abs(i)<2:h*=.73
        put(0,'Venting spire',round(cos(a)*u+sin(a)*v,3),0,round(-sin(a)*u+cos(a)*v,3),a+rng.choice([0,0,0,.371]),round(rng.uniform(.836,1.421),3),round(h,3),1)

# The west hall vents through paired suspended iron crucibles. The east
# hall has refrigerant drums, a cold manifold and cracked rime on the coils.
start('Tapping furnace')
for y,r,l,c in ((11,1.46,5.22,1),(8.89,1.66,.74,12),(8.36,1.32,.63,7),(7.92,1.08,.45,4),
                (7.61,.708,.23,17),(7.26,.64,.59,0),(6.93,.69,.136,3),(6.84,.543,.133,9)):
    tube(c,(0,y+l/2,0),(0,y-l/2,0),r,32)
for i in range(18):
    a=i*2*pi/18
    with Place(ry=a):
        panel(2,0,10.989,1.474,.399,3.328,.28,.091,.045,3)
        panel(0,0,10.844,1.626,.229,2.646,.123,.091,.031,1)
        panel(9,0,10.92,1.698,.074,2.21,.027,.012)
        bar(4,(-.154,8.961),(.154,8.193),.142,.18,1.335,.022)
for t in (-1,1):
    wire(2,[(1.81*t,13.96,0),(1.81*t,10.66,0),(1.96*t,9.41,0),(1.81*t,8.46,0),(.71*t,7.28,0)],.14,10)
    bar(4,(1.9*t,13.82),(2.25*t,11.52),.37,1.68,-.64,.063)
    tube(2,(t*2.6,14.9,-1.65),(t*1.36,9.23,0),.163,10)
level(1)
for i in range(16):
    with Place(ry=i*pi/8):
        panel(0,0,8.912,1.672,.414,.354,.117,.084,.033,2)
        for u in (-1,1):stud(u*.112,8.912,1.744,.055)
        tube(2,(0,7.52,.663),(0,7.06,.663),.062,6)
finish()
start('Refrigerant manifold')
for j in (-1,0,1):
    with Place((j*1.53),0,0):
        tube(2,(0,7.63,0),(0,14.9,0),.62,16)
        for k in range(10):
            y=7.68+k*.682
            tube(16,(0,y,0),(0,y+.25,0),.746,16)
            tube(1,(0,y+.067,0),(0,y+.173,0),.785,16)
            tube(10,(0,y+.25,0),(0,y+.285,0),.681,16)
        wire(3,[(0,8.14,0),(0,7.62,.19),(0,7.24,.67),(0,7.24,4.61),(0,7.54,5.14),(0,14.91,7.58)],.254,10)
        wire(16,[(0,8.71,.56),(0,8.14,1.24),(0,8.14,4.19),(0,9.51,5.13),(0,14.91,5.91)],.132)
        for z in (1.42,3.16,4.35):
            circle(0,0,7.24,z,.331,.176,16)
            circle(3,0,7.24,z,.36,.055,16)
panel(1,0,7.031,1.486,5.45,.359,3.22,.081,.049,3)
panel(0,0,7.081,3.049,5.47,.397,.366,.116,.041)
panel(10,0,7.072,3.254,3.451,.068,.049)
for j in (-1,1):bar(2,(2.5*j,7.11),(3.29*j,14.7),.265,.85,.37,.041)
level(1)
cold=random.Random(505)
for j in range(90):
    x=cold.uniform(-2.67,2.67)
    length=.35+cold.random()**2*(1.17+.55*cos(x*4))
    z=cold.uniform(2.531,3.223)
    tube(2 if j%4 else 16,(x,7.105,z),(x+length*.061,7.105-length,z+.074),cold.uniform(.032,.114),6,.003)
finish()
for t in (-1,1):
    put(-1,'Tapping furnace',-75.3,0,t*6.59,pi*.5)
    put(1,'Refrigerant manifold',75.86,0,t*7.43,-pi*.5,variant=1)


# Lower gallery and north aperture. The actual travel surfaces and the exposed
# fascia use the same components in both the stage and the browser.
start('Rail foundation')
panel(0,0,3.821,-4.5,4,.23,8.997)
panel(1,0,3.981,-.105,3.99,.46,.259,.056,.035,2)
for j in (-1,1):
    panel(1,j*1.82,3.723,-4.5,.211,.162,8.995,.028)
    tube(2,(j*1.417,3.76,-.35),(j*1.417,3.76,-8.98),.083,8)
    panel(4,j*1.811,4.549,-.15,.135,.926,.156,.045,.01)
    panel(2,j*1.811,4.992,-.15,.189,.104,.182,.018,.011)
    panel(0,j*1.811,4.262,-.15,.268,.278,.287,.034,.027,2)
level(1)
for j in (-1,1):
    panel(2,0,3.996+j*.154,.061,3.974,.052,.072,.011,.009)
    panel(0,j*1.44,3.84,.058,.812,.137,.066,.036,.012)
    panel(8,j*1.44,3.851,.097,.456,.045,.023)
    panel(4,j*1.81,3.97,.122,.228,.49,.203,.041,.022,12)
    bar(1,(j*1.83,3.77),(j*1.24,4.115),.078,.077,.093,.024)
    for k in range(3):
        z=-1.5-3*k
        if j<0:continue
        panel(1,0,3.706,z,3.973,.125,.291,.031,.014)
        panel(7,0,3.63,z,1.88,.057,.244,.011)
        panel(10,0,3.593,z,1.48,.036,.142)
level(2)
for j in (-1,1):
    for y in (3.84,4.087):
        stud(j*1.811,y,.229,.032)
        stud(j*.986,y,.106,.029)
    tube(1,(j*1.811,4.41,-.15),(j*1.811,4.84,-.15),.089,8)
    for i in range(8):
        panel(2,j*1.417,3.763,-.618-i,.222,.206,.063,.023)
finish()
start('Track riser')
panel(0,0,0,0,8.991,.16,10.84)
level(1)
for j in (-1,1):
    for i in range(5):
        z=i*2.15-4.3
        panel(1,4.435*j,-.042,z,.14,.297,2.122,.041)
        panel(12,4.327*j,.134,z,.09,.038,2.03,.008,.006)
level(2)
for j in (-1,1):
    for i in range(20):
        z=(i-9.5)*.542
        tube(0,(4.025*j,.145,z),(4.025*j,.168,z),.054,8)
        tube(3,(4.025*j,.168,z),(4.025*j,.181,z),.035,6)
finish()
start('Air recuperator')
panel(0,0,1.833,-4.5,7.9,3.666,9)
for j in (-1,1):
    panel(1,j*3.71,1.831,.033,.359,3.61,.207,.114,.023,2)
    panel(4,j*3.71,2.94,.103,.486,.799,.285,.086,.033,12)
    panel(12,j*3.71,.233,.137,.491,.468,.364,.08,.03)
level(1)
for j in (-1,1):
    for h in (3.04,3.23,.81):
        bar(0,(3.535*j,h-.082),(3.87*j,h+.083),.06,.035,.259,.016)
    for h in (1.12,1.96):
        stud(3.71*j,h,.151)
    panel(7,3.71*j,2.39,.141,.177,.43,.068,.052)
    panel(8,3.71*j,2.39,.189,.07,.29,.043,.03)
finish()
for s in (-1,1):
    for i in range(-5,5):
        put(0,'Rail foundation',21*s,0,4*i+2,-s*pi/2)
    for t in (-1,1):
        put(0,'Air recuperator',21*s,0,t*8,-s*pi/2)
        slope=atan2(4.2,10)
        put(0,'Track riser',25.5*s,1.952,t*24.938,rx=t*slope)
        put(s,'Track riser',s*58.954,1.577,16.5*t,-s*pi/2,7/9,1,10.58/10.84,rx=atan2(3.45,10))
        put(s,'Air recuperator',70*s,0,13*t,pi if t==1 else 0,12/7.9,3.19/3.666,7/9)
# Paired rails and gallery lids in the editor. The game lays the wet,
# reflective material and the portals' trim separately in terrain.js.
linings=bpy.data.collections.new('Contact surfaces and moving furnace')
scene.collection.children.link(linings)
def liner(label):
    mesh=bpy.data.meshes.new(label)
    mesh.from_pydata(parts[0][0],[],parts[0][1])
    for mat in materials:mesh.materials.append(mat)
    for p,c in zip(mesh.polygons,parts[0][2]):p.material_index=c
    linings.objects.link(bpy.data.objects.new(label,mesh))
start('Deck')
def tiles(x,z,m,n):
    for j in range(m):
        for k in range(n):
            with Place(x+(j-(m-1)/2)*4,-.135,z+(k-(n-1)/2)*4,rx=-pi/2):
                panel(2,0,0,0,3.994,3.994,.27,.105,.016)
tiles(0,0,15,17)
for s in (-1,1):
    tiles(s*62,0,8,11);tiles(s*38,0,4,10)
    for j in range(-5,5):
        for k in (-1,0,1):
            with Place(s*25.5+3*k,4.05,j*4+2,rx=-pi/2):
                panel(2,0,0,0,2.988,3.985,.3,.043,.009)
        if abs(j*4+2) in (6,10):
            for h in (4.63,4.99):
                tube(4,(21.15*s,h,j*4+.144),(21.15*s,h,j*4+3.856),.046)
    for t in (-1,1):
        for j in range(6):
            panel(2,s*(65+2*j),3.31,t*16.5,1.991,.28,6.99)
        for i in range(20):
            dz=(i+.5)*.5
            with Place(s*25.5,(10-dz)*.42-.049,t*(20+dz),rx=t*atan2(4.2,10)):
                panel(2,0,0,0,8.988,.095,.534,.015)
            with Place(s*(54+dz),dz*.345-.062,t*16.5,rz=s*atan2(3.45,10)):
                panel(2,0,0,0,.526,.123,6.993,.015)
liner('Walkable deck and ramp treads')
start('Discharge')
panel(0,0,9.06,-1.622,32.09,19.573,1.249)
# Refractory flange sits behind the turning gameplay iris.
for j in range(48):
    az=j*pi/24
    with Place(0,8.3,-.24,rz=az):
        panel(1,11.72,0,0,1.33,1.529,.88,.14,.052,2)
        panel(12,11.62,0,.33,.79,1.24,.62,.118,.068,2)
        panel(0,11.49,0,.619,.39,1.015,.218,.084,.039)
        if j%3:panel(17,11.49,0,.735,.121,.677,.053,.033)
level(1)
for j in range(48):
    with Place(0,8.3,-.24,rz=j*pi/24):
        for t in (-1,1):stud(11.839,.48*t,.647,.075)
finish()
put(0,'Discharge',0,0,-34)
start('Iris')
circle(9,0,8.3,-33.83,8.11,.367,112)
for r,d,m in ((8.2,.311,3),(8.38,.083,9),(8.83,.441,1),(9.7,.217,12),(10.24,.42,0),(10.61,.112,17)):
    collar(m,0,8.3,-33.4,r,d,96)
for j in range(48):
    with Place(0,8.3,-32.94,rz=j*pi/24):
        panel(1,9.36,0,0,2.661,.999,.515,.192,.076)
        panel(4,9.56,0,.29,1.678,.731,.181,.114,.035)
        panel(9,9.127,0,.391,.231,.517,.071,.025)
for s in (-1,1):panel(9,13.81*s,7.11,-34,2.34,14.711,.213)
liner('Furnace aperture and flow')

# Art direction preview camera and area lighting for the editable stage.
def shoot(title,p,to,lens):
    cam=bpy.data.cameras.new(title);cam.lens=lens
    obj=bpy.data.objects.new(title,cam)
    obj.location=basis@V(p)
    obj.rotation_euler=(basis@V(to)-obj.location).to_track_quat('-Z','Y').to_euler()
    scene.collection.objects.link(obj)
    return obj
scene.camera=shoot('01 / furnace court',(4,2.09,14),(17,5,-12),21)
shoot('02 / vault',(49,3,2),(78,7,0),22)
shoot('03 / transfer chamber',(-37.5,2.104,-13.3),(-38,4,6),23)
shoot('04 / controller',(6.3,1.591,14.45),(10,1.159,10),36)
world=bpy.data.worlds.new('Night shift')
world.color=(.059,.087,.145)
scene.world=world
def lamp(label,kind,p,rgb,watts,size):
    bulb=bpy.data.lights.new(label,kind)
    bulb.energy=watts
    bulb.color=rgb
    if kind=='AREA':bulb.size=size
    if kind=='POINT':bulb.shadow_soft_size=size
    obj=bpy.data.objects.new(label,bulb)
    scene.collection.objects.link(obj)
    obj.location=basis@V(p)
    return obj
lamp('Storm light','SUN',(0,0,31),(.631,.861,1),2.1,0).rotation_euler=(.54,-.43,.23)
lamp('Furnace','POINT',(0,8,-24),(1,.159,.029),11441,3.7)
for s in (-1,1):
    lamp('Transfer','POINT',(38*s,6,0),(.837,.767,.567),1121,1.6)
    lamp('Discharge','POINT',(73*s,8,0),(1,.226,.083) if s==-1 else (.247,.612,1),3511,2.345)
    lamp('Service fill','AREA',(62*s,12,0),(.711,.796,1),3117,16.)
scene.render.resolution_x=1920;scene.render.resolution_y=1080
for scr in bpy.data.screens:
    for ar in scr.areas:
        if ar.type=='VIEW_3D':
            sp=ar.spaces.active
            sp.shading.color_type='MATERIAL'
            sp.shading.show_cavity=True
            sp.shading.cavity_type='BOTH'
            sp.overlay.show_floor=False;sp.overlay.show_extras=False
            sp.region_3d.view_distance=93
            sp.region_3d.view_location=(0,0,6)
            sp.clip_end=650
if '--blend' in sys.argv:
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Bastion.blend'),compress=True)
data={'palette':palette,'kit':kit,'stage':placements}
(out/'bastion.js').write_text('// Generated by Blender. Geometry is shared across chambers.\nexport const bastion='+json.dumps(data,separators=(',',':'))+';\n',encoding='ascii')
print('Fabricated',len(placements),'assemblies,',count,'triangles')

