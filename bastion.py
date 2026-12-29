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
from mathutils.geometry import tessellate_polygon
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
 # Burnt out tubes, banked coals behind the furnace doors and working lamp glass.
 ('Dead glass','262b2b',.12,.40,0),('Ember','ff4a12',0,.95,1.15),('Lamp glass','ffffff',0,.6,6.5),
]
DEAD,EMBER,LIT=18,19,20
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
rounded=False
def start(label):
    global name,parts,lod,turnings
    name=label; parts=[([],[],[]) for i in range(3)];lod=0
    turnings=[[] for i in range(3)]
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
    turnings[lod].append(rounded)
# Turned and swept tools mark their faces as rounded. Plates stay flat.
def turned(tool):
    def run(*a,**kw):
        global rounded
        previous,rounded=rounded,True
        tool(*a,**kw)
        rounded=previous
    return run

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
# Close range castings: every plate gets a small chamfer and every turned part more sides.
# Pieces that only exist on the skyline switch this off.
fine=True
def panel(c,x,y,z,w,h,d,cut=0,bevel=0,rim=None):
    # Machined plate with a planar bevel following the cut corners.
    if fine and not bevel:bevel=min(.016,.16*min(w,h),.42*d)
    if bevel<.0025:bevel=0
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
@turned
def tube(c,p,q,r,n=10,r2=None,open=False):
    # Plane-normalized sweep with deterministic radial phase.
    if fine and n>6 and r>.05:n=min(48,round(n*1.7))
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
@turned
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
    grain(mesh,pos,[f[0] for f in faces])
    print(name,len(attrs),len(idx)//6,'triangles')
    return [len(attrs),base64.b64encode(data+idx).decode('ascii')]
def grain(mesh,pos,normals):
    uv=mesh.uv_layers.new(name='Steel grains')
    for p,n in zip(mesh.polygons,normals):
        a=max(range(3),key=lambda i:abs(n[i]))
        for li in p.loop_indices:
            x,y,z=pos[mesh.loops[li].vertex_index]
            uv.data[li].uv=((z if a==0 else x)*.52,(z if a==1 else y)*.52)

# Detailed castings use the same 11 byte vertices with corner normals and
# corner occlusion. Slim chamfers borrow the normal of the plate beside them,
# so an edge catches light without another loop of geometry.
def newell(ring):
    n=V((0,0,0))
    for a,b in zip(ring,ring[1:]+ring[:1]):n+=a.cross(b)
    return n
def facets(ring):
    # Fan for convex outlines. Haunch plates are concave and need ear clipping.
    m=len(ring);n=newell(ring)
    turns=[(ring[(i+1)%m]-ring[i]).cross(ring[(i+2)%m]-ring[(i+1)%m]).dot(n) for i in range(m)]
    if m<5 or min(turns)>=-1e-3*n.length:return [(0,i,i+1) for i in range(1,m-1)]
    return [t if (ring[t[1]]-ring[t[0]]).cross(ring[t[2]]-ring[t[0]]).dot(n)>0 else t[::-1]
            for t in tessellate_polygon([ring])]
def bake_rounded(mesh,part,marks,tree):
    verts,faces,cols=part
    back=basis.transposed()
    pos=[back@p for p in verts]
    snap=[V([round(e*1000) for e in p]) for p in pos]
    rays=[]
    for i in range(20):
        a=2.4*i;s=sqrt((i+.3)/20)
        rays.append((s*cos(a),s*sin(a),sqrt(1-s*s)))
    normals=[];areas=[];widths=[];centres=[];around={}
    for i,f in enumerate(faces):
        ring=[verts[k] for k in f]
        n=newell(ring)
        assert n.length>1e-9,(name,'degenerate face',i)
        normals.append(n/n.length)
        areas.append(n.length/2)
        widths.append(n.length/2/max((a-b).length for a,b in zip(ring,ring[1:]+ring[:1])))
        centres.append(sum(ring,V((0,0,0)))/len(ring))
        for k in f:around.setdefault(k,[]).append(i)
    def corner(i,k):
        n=V((0,0,0))
        for j in around[k]:
            if normals[j].dot(normals[i])>.62 and (j==i or marks[i] and marks[j] or min(widths[i],widths[j])<.09):
                n+=normals[j]*areas[j]
        return n.normalized()
    def occlusion(i,k,n):
        # Start slightly inside the face to keep clear of the adjoining wall.
        inward=centres[i]-verts[k]
        origin=verts[k]+inward*min(.2,.12/max(1e-6,inward.length))+n*.004
        a=n.orthogonal().normalized();b=n.cross(a)
        occ=0
        for u,v,w in rays:
            dist=tree.ray_cast(origin,u*a+v*b+w*n,1.6)[3]
            if dist is not None:occ+=1/(1+dist*2.6)
        return round(max(0,min(1,1-.98*occ/len(rays)))*255)//5*5
    attrs={};data=bytearray();idx=bytearray();shade={};seen=set();loops=[]
    for i,f in enumerate(faces):
        ring=[]
        for k in f:
            n=corner(i,k)
            loops.append(n)
            # Broad plates keep their own occlusion gradient at a shared corner.
            key=(k,tuple(round(e*40) for e in n),i if areas[i]>.05 else -1)
            if key not in shade:shade[key]=occlusion(i,k,n)
            desc=(*map(int,snap[k]),*(round(e*127) for e in back@n),cols[i],shade[key])
            index=attrs.get(desc)
            if index==None:
                index=attrs[desc]=len(attrs)
                data+=struct.pack('<hhhbbbBB',*desc)
            ring.append(index)
        for a,b,c in facets([snap[k] for k in f]):
            # Rounding to a millimetre can collapse a sliver or repeat a facet.
            p,q,r=(snap[f[j]] for j in (a,b,c))
            key=tuple(sorted((ring[a],ring[b],ring[c])))
            if (q-p).cross(r-p).length<1 or key in seen:continue
            seen.add(key)
            idx+=struct.pack('<HHH',ring[a],ring[b],ring[c])
    assert len(attrs)<65536,name
    mesh.calc_loop_triangles()
    mesh.polygons.foreach_set('use_smooth',[True]*len(faces))
    mesh.normals_split_custom_set(loops)
    grain(mesh,pos,[back@n for n in normals])
    print(name,len(attrs),len(idx)//6,'triangles')
    return [len(attrs),base64.b64encode(data+idx).decode('ascii')]
def finish(detailed=None):
    if detailed is None:detailed=fine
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
    if detailed:
        # Twisted fan blades stay quads. A fixed diagonal would shade itself.
        ff=[t for f in ff for t in ([f] if len(f)<5 else
            [tuple(f[j] for j in t) for t in facets([vv[k]*1000 for k in f])])]
    tree=BVHTree.FromPolygons(vv,ff,epsilon=.000025)
    kit[name]=[bake_rounded(me,part,marks,tree) if detailed else bake(me,tree)
               for me,part,marks in zip(meshes,parts,turnings)]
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


# Turned, folded and forged stock for the furnace envelope.
def axes(d):
    e=V(d).normalized()
    a=e.cross(V((1,0,0) if abs(e.x)<.87 else (0,1,0))).normalized()
    return e,a,e.cross(a)
@turned
def lathe(c,p,d,rows,n=16,ends=True):
    # Rows hold (distance along the axis, radius).
    p=V(p);e,a,b=axes(d)
    skin(c,[[p+e*t+(a*cos(2*pi*i/n)+b*sin(2*pi*i/n))*r for i in range(n)] for t,r in rows],ends)
@turned
def torus(c,p,d,radius,r,n=20,m=6,squash=1.):
    p=V(p);e,a,b=axes(d);loops=[]
    for i in range(n):
        t=2*pi*i/n
        u=a*cos(t)*squash+b*sin(t);o=u.normalized()
        loops.append(vertexlist([p+u*radius+(o*cos(2*pi*j/m)+e*sin(2*pi*j/m))*r for j in range(m)]))
    for i in range(n):
        q,s=loops[i],loops[(i+1)%n]
        for j in range(m):
            k=(j+1)%m
            face(c,(q[j],s[j],s[k],q[k]))
def outline(x,y,z,w,h,k):
    a,b=w/2,h/2
    k=max(.004,min(k,.9*min(a,b)))
    return [(x+u,y+v,z) for u,v in ((-a+k,-b),(a-k,-b),(a,-b+k),(a,b-k),(a-k,b),(-a+k,b),(-a,b-k),(-a,-b+k))]
def surround(c,x,y,z,front,w,h,t,cut,b=.03):
    # Hollow casting around an opening, chamfered on both edges.
    ring=lambda i,d:outline(x,y,d,w-2*i,h-2*i,cut-i*.59)
    skin(c,[ring(0,z),ring(0,front-b),ring(b,front),ring(t-b,front),ring(t,front-b),ring(t,z)],False)
def box(c,x,y,z,w,h,d,b=.018):panel(c,x,y,z,w,h,d,0,b)
def bolt(x,y,z,r=.036,c=3):
    skin(c,[[(x+q*cos(i*pi/3),y+q*sin(i*pi/3),z+t) for i in range(6)] for t,q in ((-.01,r),(r*.8,r),(r*1.05,r*.8))],False)
    n=len(parts[lod][0])
    face(c,range(n-6,n))
def flange(c,p,d,r,w=.1,n=16):
    lathe(c,p,d,[(-w/2,r*.82),(-w*.34,r),(w*.34,r),(w/2,r*.82)],n,False)
def pipe(c,points,r,bend=.2,n=10):
    # Straight runs joined by quadratic elbows.
    path=[V(p) for p in points];run=[path[0]]
    for a,p,b in zip(path,path[1:],path[2:]):
        u,v=a-p,b-p
        k=min(bend,u.length*.49,v.length*.49)
        u=p+u.normalized()*k;v=p+v.normalized()*k
        run+=[u*(1-t)**2+p*2*t*(1-t)+v*t*t for t in [i/4 for i in range(5)]]
    wire(c,run+[path[-1]],r,n)
def handwheel(c,x,y,z,radius,r=.03,n=20):
    torus(c,(x,y,z),(0,0,1),radius,r,n)
    lathe(3,(x,y,z-.12),(0,0,1),[(0,radius*.2),(.1,radius*.2),(.13,radius*.3),(.17,radius*.3),(.19,radius*.18)],10)
    for i in range(5):
        a=2*pi*i/5+.3
        tube(c,(x+cos(a)*radius*.2,y+sin(a)*radius*.2,z),(x+cos(a)*radius,y+sin(a)*radius,z),r*.62,6)
def hoist(x,y,low,z,hook=True):
    k=0
    while y>low:
        torus(1,(x,y,z),(0,0,1) if k%2 else (1,0,0),.068,.0145,8,4,.56 if k%2 else 1.)
        y-=.105;k+=1
    if hook:
        lathe(2,(x,y+.06,z),(0,-1,0),[(0,.03),(.03,.05),(.13,.05),(.17,.026)],8)
        wire(2,[(x+.10*sin(a),y-.21-.10*cos(a)*1.15,z) for a in [pi*(1.0-.17*i) for i in range(10)]],.026,6)
def gauge(x,y,z,r):
    lathe(1,(x,y,z-.07),(0,0,1),[(0,r*.7),(.03,r),(.075,r),(.085,r*.9),(.07,r*.86)],14,False)
    lathe(14,(x,y,z-.004),(0,0,1),[(0,r*.87),(.002,r*.86)],14)
    bar(13,(x,y),(x+r*.45,y+r*.45),.012,.01,z+.004)
def swept(c,curve,w,t):
    # Flat strip following a side profile, the flange of a haunch.
    path=[V((0,y,z)) for z,y in curve];rings=[]
    for i,p in enumerate(path):
        e=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
        n=V((0,-e.z,e.y));side=V((w/2,0,0))
        rings.append([p-side-n*t/2,p+side-n*t/2,p+side+n*t/2,p-side+n*t/2])
    skin(c,rings)

# Load-bearing furnace envelope. Up to the service deck nothing passes local
# z=1.05, which stays behind the collision line. The guard rail, the upper
# piers and the hoods overhang it by up to 1.6. Bay pitch 8.0, spring height 16.
EYE=3.30
HINGES=(EYE-1.32,EYE+.10,EYE+1.36)
def haunch(t):return .40+1.02*(1-cos(t)),4.95+2.0*sin(t)
def bay_frame(hot,glow):
    # Weather skin, fireproofing, ribbed plinth and the wall behind the machine.
    panel(6,0,7.77,-2.64,8.085,16.15,1.34)
    panel(7,0,7.9,-1.855,7.61,15.94,.28)
    box(6,0,.17,-.42,8.06,.34,2.0,.05)
    box(1,0,.66,-.55,7.2,.66,1.7,.05)
    box(2,0,1.03,-.42,7.0,.09,1.62,.025)
    panel(1,0,3.3,-1.35,6.6,4.7,.5)
    panel(7,0,3.3,-1.08,6.2,4.6,.06)
    box(1,0,5.92,-.62,6.7,.62,1.72,.06)
    box(0,0,6.27,-.62,6.9,.1,1.9,.03)
    panel(7,0,6.73,-.85,7.11,1.03,1.2)
    arc=[haunch(pi/2*i/7) for i in range(8)]
    for s in (-1,1):
        # H section pier in a flared anchor shoe.
        x=3.57*s
        box(1,x,7.75,-1.0,.95,16.09,1.72,.04)
        for u in (-.355,.355):box(2 if u*s>0 else 11,x+u,6.2-.1,.10,.20,9.9-2.1,.66,.035)
        shoe=((0,.60,.98,.05),(.13,.60,.98,.05),(.17,.57,.95,.05),(1.02,.52,.62,.05),(1.16,.52,.56,.05))
        skin(11,[[(x+w,y,-.9),(x+w,y,z-b),(x+w-b,y,z),(x-w+b,y,z),(x-w,y,z-b),(x-w,y,-.9)] for y,w,z,b in shoe])
        guide(1,x,2.63,-.05,.087,1.38,glow)
        with Place(x,0,0,-pi/2):
            # Twin haunch plates carry the deck.
            for u in (-.27,.27):profile(11,[(-.2,4.95)]+arc+[(1.42,7.1),(-.2,7.1)],u,.07)
            profile(1,[(-.93,7.29),(1.26,7.29),(1.26,8.91),(.76,10.1),(.76,14.9),(-.93,14.9)],0,.79)
            profile(1,[(-1.46,14.6),(.52,14.6),(1.47,15.8),(1.47,16.52),(-1.46,16.52)],0,.84)
        with Place(x,0,0):swept(2,arc,.72,.06)
        panel(2,x,11.68,.738,.48,6.53,.23,.05,.04)
        panel(4 if hot else 11,x,8.08,1.24,.694,1.28,.22,.11,.03)
        box(1,x,16.18,1.45,.995,.62,.29,.05)
    # Service deck, a plate girder instead of a solid slab.
    box(0,0,7.47,.42,8.01,.10,2.14,.01)
    box(2,0,7.53,1.38,8.0,.05,.26,.012)
    box(4 if hot else 1,0,7.28,1.33,8.0,.42,.07,.012)
    box(2,0,7.06,1.31,8.0,.06,.30,.015)
    box(11,0,15.36,-.49,8,.82,1.478,.06)
    panel(0,0,15.91,-.826,8,.39,2.926)
    box(2,0,16.26,-.75,8,.378,2.4,.05)
    # Hooded lamp above the machine and the casting that frames it.
    guide(0,0,5.56,.30,2.612,.091,glow)
    box(1,0,5.70,.36,2.95,.07,.36,.02)
    surround(2 if hot else 11,0,EYE,-1.0,.16,5.10,4.30,.27,.52,.05)
def furnace_front():
    # Double furnace door. The seam and both ports show the fire behind it.
    for s in (-1,1):
        panel(2,s*1.13,EYE,-.52,2.16,3.72,.42,.30,.07)
        panel(11,s*1.13,EYE-1.08,-.27,1.72,.86,.12,.12,.04)
        panel(11,s*1.13,EYE+.98,-.27,1.72,1.06,.12,.16,.04)
        panel(EMBER,s*1.13,EYE+1.03,-.200,.62,.30,.03)
    panel(EMBER,0,EYE,-.60,.07,3.5,.05)
    lathe(1,(0,EYE,-.38),(0,0,1),[(0,.70),(.22,.70),(.27,.65),(.27,.48),(.36,.42),(.40,.30)],24)
    # Three stacks rise into a common header.
    panel(1,0,10.047,-1.15,5.6,5.2,.9,.3)
    for i in (-1,0,1):
        x=i*1.79
        lathe(4 if i else 11,(x,7.52,-.237),(0,1,0),[(0,.74),(.16,.74),(.22,.665),(4.62,.665),(4.74,.60),(5.0,.42),(5.6,.40)],20)
        guide(7,x,9.924,.455,.067,2.314,DEAD)
    lathe(11,(-3.02,13.62,-.10),(1,0,0),[(0,.22),(.05,.42),(.18,.56),(.30,.60),(5.74,.60),(5.86,.56),(5.99,.42),(6.04,.22)],20)
    for i in (-1,0,1):
        box(1,i*1.755,14.10,.42,1.2,.30,.26,.05)
        guide(2,i*1.755,14.12,.50,.879,.062,DEAD)
def scrubber_front():
    # Extraction fan with pitched blades in a deep turned duct.
    panel(2,0,EYE,-.66,4.62,3.82,.40,.34,.05)
    lathe(7,(0,EYE,-.47),(0,0,1),[(0,1.52),(.012,1.51)],40)
    lathe(2,(0,EYE,-.47),(0,0,1),[(0,1.84),(.10,1.84),(.13,1.80),(.13,1.68),(.50,1.68),(.56,1.62),(.56,1.52),(.48,1.47),(0,1.47)],40,False)
    lathe(3,(0,EYE,-.46),(0,0,1),[(0,.36),(.26,.36),(.33,.30),(.38,.12)],16)
    for k in range(7):
        a=2*pi*k/7;blade=[]
        for r,chord,twist in ((.30,.34,1.05),(.85,.56,.72),(1.44,.72,.46)):
            o=V((cos(a)*r,EYE+sin(a)*r,-.26))
            t=V((-sin(a),cos(a),0))*cos(twist)+V((0,0,1))*sin(twist)
            n=V((cos(a),sin(a),0)).cross(t)
            blade.append([o-t*chord/2,o-n*.02,o+t*chord/2,o+n*.02])
        skin(1,blade)
    # Upper louver banks and their distribution box.
    panel(1,0,10.31,-1.10,6.168,5.614,1.2,.413,.10)
    for s in (-1,1):
        surround(11,s*1.377,10.26,-.52,.16,2.62,4.90,.17,.30,.04)
        guide(1,s*1.377,12.83,.12,1.893,.179,DEAD)
    panel(2,0,13.87,-.05,5.39,1.9,.62,.18,.06)
    panel(4,0,13.87,.30,4.9,1.5,.12,.16,.04)
def bay_services(hot):
    for s in (-1,1):
        x=3.57*s
        for y in (4.18,9.05,14.35):box(11 if y<5 else 2,x,y,.47 if y<5 else .84,.98,.50,.10,.025)
        for y in (1.55,3.55,5.0):box(1,x,y,.03,.52,.09,.40,.02)
        for u in (-.30,0,.30):
            with Place(x+u,0,0,-pi/2):profile(2,[(.55,.17),(1.04,.17),(1.04,.26),(.70,1.0),(.55,1.02)],0,.05)
        box(5,x,1.09,.575,1.03,.13,.06,.012)
        box(4,x,.09,1.0,1.18,.10,.03,.008)
        conduit=12 if hot else 1
        pipe(conduit,[(x-.02*s,1.1,.02),(x-.02*s,1.75,.02)],.07,.1,8)
        pipe(conduit,[(x,3.5,.0),(x,4.9,.0),(x,5.6,-.3)],.07,.2,8)
        # Riser with flanged joints, a valve and a pressure gauge.
        q=2.80*s;c=4 if hot else 16
        pipe(c,[(q,1.08,.02),(q,5.05,.02),(q,5.05,-.9)],.125,.34,12)
        for y in (1.22,2.02,3.42,4.52):flange(3 if y!=3.42 else 1,(q,y,.02),(0,1,0),.205)
        lathe(1,(q,2.72,-.16),(0,0,1),[(0,.21),(.30,.21),(.36,.15),(.42,.12)],14)
        handwheel(5 if hot else 4,q,2.72,.36,.21,.021,18)
        pipe(3,[(q,3.86,.02),(q-.02*s,3.86,.22)],.026,.05,6)
        gauge(q-.02*s,3.98,.27,.115)
        box(11,s*2.80,.72,.36,.62,.44,.16,.03)
        for y in (8.95,10.2,11.4,12.6,13.7):box(1,x,y,.80,.62,.10,.22,.02)
    for i in range(-5,6):box(2 if i%5 else 11,i*.50,.66,.32,.075,.50,.10,.015)
    for i in range(-5,6):box(0,i*.62,5.92,.27,.10,.52,.07,.015)
    # Girder stiffeners and joists, then the services hung below the deck.
    for i in range(-5,5):
        x=i*.8+.4
        box(2,x,7.28,1.33,.05,.36,.20,.01)
        box(1,x,7.36,.42,.09,.14,1.8,.02)
    for y,z,r,c in ((6.78,.62,.135,12 if hot else 16),(6.70,.98,.075,3),(6.86,.28,.06,1)):
        tube(c,(-4,y,z),(4,y,z),r,12)
        for x in (-2.67,0,2.67):flange(2,(x,y,z),(1,0,0),r*1.45,.09,14)
    for x in (-1.9,1.9):
        for z in (.42,1.14):box(1,x,6.98,z,.05,.62,.04,.008)
        box(1,x,6.62,.78,.06,.05,.80,.01)
    # Guard rail.
    for i in range(9):box(4 if i%4==0 else 2,min(3.97,max(-3.97,i*1.0-4)),8.06,1.42,.055,1.04,.07,.012)
    for y,r in ((8.58,.032),(8.20,.022),(7.92,.022)):tube(12,(-4,y,1.42),(4,y,1.42),r,8)
    box(5,0,7.63,1.46,8,.15,.02,.005)
    for i in range(-9,10):box(2,i*.42,15.36,.27,.07,.6,.06,.012)
def furnace_services():
    for s in (-1,1):
        surround(2,s*1.13,EYE+1.03,-.24,-.07,.94,.58,.13,.10,.025)
        for u in (-.2,0,.2):box(0,s*1.13+u,EYE+1.03,-.14,.035,.36,.05,.01)
        for y in (EYE-1.08,EYE+.1):box(2,s*1.40,y,-.24,1.56,.13,.14,.03)
        surround(4,s*1.13,EYE-1.08,-.24,-.16,1.50,.66,.055,.08,.012)
        for y in HINGES:
            lathe(3,(s*2.17,y-.20,-.12),(0,1,0),[(0,.08),(.02,.105),(.38,.105),(.40,.08)],12)
            skin(1,[[(s*x,y-h,-.26),(s*x,y-h,-.15),(s*x,y+h,-.15),(s*x,y+h,-.26)][::s] for x,h in ((2.14,.15),(1.55,.09),(1.45,.05))][::-s])
    # Locking wheel and the four bars it drives.
    handwheel(5,0,EYE,.17,.40,.034,28)
    for a in (0,pi/2,pi,3*pi/2):
        u=V((cos(a),sin(a),0));reach=1.72 if abs(u.y)>.5 else .98
        o=V((0,EYE,-.17));end=o+u*(reach-.10)
        tube(3,o+u*.60,o+u*reach,.058,10)
        lathe(1,end-u*.14,u,[(0,.075),(.02,.10),(.26,.10),(.28,.075)],8)
    for i in (-1,0,1):
        x=i*1.79
        for y in (8.40,9.0,11.35,12.02):flange(1 if y<9.5 else 2,(x,y,-.237),(0,1,0),.755,.13,20)
        for y in (9.35,9.92,10.49):torus(3,(x,y,.50),(0,1,0),.12,.012,8,5)
        for s in (-1,1):pipe(12,[(x+s*.47,7.62,.36),(x+s*.47,12.1,.36),(x+s*.30,12.75,.25)],.045,.25,8)
        flange(2,(x,12.98,-.237),(0,1,0),.52,.11,18)
    for x in (-2.68,-.895,.895,2.68):flange(2,(x,13.62,-.10),(1,0,0),.70,.13,20)
    for i in range(12):box(1,2.68,8.0+i*.32,.62,.40,.035,.035,.006)
    for s in (-1,1):box(1,2.68+s*.21,9.8,.62,.045,4.3,.05,.01)
def scrubber_services():
    # Fan guard, hub cap, mounting pads and the two drain hoses.
    for r in (.52,.84,1.16,1.44):torus(3,(0,EYE,.09),(0,0,1),r,.017,32,5)
    for k in range(8):
        a=2*pi*k/8+.2
        tube(3,(cos(a)*.18,EYE+sin(a)*.18,.075),(cos(a)*1.56,EYE+sin(a)*1.56,.075),.020,6)
    lathe(4,(0,EYE,.05),(0,0,1),[(0,.20),(.05,.20),(.075,.15)],16)
    for s in (-1,1):
        for t in (-1,1):panel(2,s*1.93,EYE+t*1.54,-.38,.52,.52,.20,.12,.03)
    pipe(7,[(-2.25,1.12,-.30),(-2.25,1.12,.27),(-1.0,1.12,.33),(-.2,1.12,.27),(-.2,1.60,.12)],.045,.2,8)
    pipe(4,[(-2.40,1.105,-.30),(-2.40,1.105,.22),(-.7,1.105,.24),(.35,1.105,.29),(.35,1.62,.12)],.030,.2,8)
    for s in (-1,1):
        for j in range(12):
            with Place(s*1.377,8.18+j*.372,-.10,-pi/2):
                profile(11 if j%5 else 2,[(-.24,.13),(-.21,.155),(.02,.075),(.19,-.075),(.20,-.115),(.17,-.115),(0,.035)],0,2.30)
        x=1.021*s
        pipe(0,[(x,16.1,.30),(x,15.1,.62),(x,13.1,.62),(x,12.75,.20)],.15,.40,12)
        for y in (14.72,13.42):flange(2,(x,y,.62),(0,1,0),.23)
        box(3,s*1.377+s*.9,10.2,.10,.03,4.1,.03,.006)
    for x in (-2.2,-.73,.73,2.2):box(2,x,13.87,.36,.08,1.62,.10,.02)
def bay_fixings(hot):
    for s in (-1,1):
        x=3.57*s
        for u in (-.47,.47):
            for z in (.72,.30):lathe(3,(x+u,.13,z),(0,1,0),[(0,.075),(.05,.075),(.06,.05),(.14,.05),(.15,.035)],6)
        for y,z in ((4.18,.53),(9.05,.90),(14.35,.90)):
            for u in (-.36,-.12,.12,.36):
                for v in (-.15,.15):bolt(x+u,y+v,z,.034)
        # Wire cage over the pier lamp.
        for y in (2.05,2.34,2.63,2.92,3.21):torus(2,(x,y,.045),(0,1,0),.115,.011,8,4)
        for u in (-.10,.10):tube(2,(x+u,1.9,.10),(x+u,3.36,.10),.010,5)
        for u in (-.355,.355):
            for i in range(9):bolt(x+u,1.42+i*.36,.43,.020,1)
        q=2.80*s
        for u in (-.24,.24):
            for v in (-.15,.15):bolt(q+u,.72+v,.445,.022)
        for j in range(4):box(0,q,.60+j*.075,.445,.34,.022,.02,.004)
        wire(7,[(q-.13*s,.94,.36),(q-.20*s,1.3,.30),(q-.16*s,1.9,.19),(q-.21*s,2.6,.16),(q-.15*s,3.4,.17),(q-.05*s,3.84,.20)],.020,6)
        box(14,q,4.24,.175,.17,.09,.012,.003)
        for i in range(6):
            z,y=haunch(pi/2*(i+.5)/6)
            tube(3,(x-.31,y+.13,z-.13),(x+.31,y+.13,z-.13),.026,6)
    for i in range(-5,6):
        for y in (.50,.82):bolt(i*.50,y,.385,.020)
    # Warning paint lies flush on the plinth nosing.
    for j in range(15):
        x=-3.15+j*.45
        skin(5,[[(x-.10,.992,z),(x+.03,.992,z),(x+.10,1.068,z),(x-.03,1.068,z)] for z in (.38,.394)])
    for i in range(-5,6):
        for y in (6.08,5.76):bolt(i*.62,y,.32,.02)
    for i in range(-6,7):
        if i:
            bolt(i*.40,5.30,.165,.026)
            bolt(i*.40 if abs(i)<6 else i*.36,1.29,.165,.026)
    for s in (-1,1):
        for y in (1.95,2.4,2.85,3.3,3.75,4.2,4.65):bolt(s*2.42,y,.165,.026)
    for i in range(-5,5):
        for u in (.1,.7):bolt(i*.8+.4+u-.4,7.28,1.37,.018)
    for i in range(33):box(1,-4+i*.25,7.535,.95,.03,.03,.66,.004)
    hoist(-1.62,7.0,5.95 if hot else 5.55,.80)
    hoist(2.05,7.0,6.15,.72,not hot)
    # Slack cables between the deck hangers.
    for k,(z,sag,c) in enumerate(((1.16,.24,7),(1.10,.17,4),(.44,.30,7))):
        wire(c,[(-3.1+6.2*t,6.70-sag*4*t*(1-t)*(1+.25*sin(9*t+k)),z+.03*sin(7*t+2*k)) for t in [i/14 for i in range(15)]],.021,6)
def furnace_fixings():
    for s in (-1,1):
        for y in HINGES:
            for u in (1.98,1.82,1.66):bolt(s*u,y,-.145,.024)
        for u in (-.40,.40):
            for v in (-.22,.22):bolt(s*1.13+u,EYE+1.03+v,-.068,.017)
        for i in range(5):bolt(s*(.75+i*.31),EYE-1.08,-.165,.020)
        box(14,s*1.62,EYE+.42,-.295,.34,.16,.014,.004)
    for i in range(12):
        a=2*pi*(i+.5)/12
        bolt(cos(a)*.575,EYE+sin(a)*.575,-.105,.030)
    for i in (-1,0,1):
        x=i*1.79
        for s in (-1,1):
            for y in (8.7,9.7,10.7,11.7):box(3,x+s*.47,y,.35,.15,.05,.12,.008)
        for y in (8.05,12.3):
            for a in (-.9,-.45,.45,.9):bolt(x+sin(a)*.66,y,-.237+cos(a)*.66,.022)
def scrubber_fixings():
    for i in range(16):
        a=2*pi*(i+.5)/16
        bolt(cos(a)*1.745,EYE+sin(a)*1.745,-.335,.030)
    for s in (-1,1):
        for t in (-1,1):
            for u,v in ((-.13,-.13),(.13,-.13),(-.13,.13),(.13,.13)):bolt(s*1.93+u,EYE+t*1.54+v,-.275,.034)
    for i in range(6):
        a=2*pi*i/6
        bolt(cos(a)*.27,EYE+sin(a)*.27,-.115,.026)
    for s in (-1,1):
        for y in (8.3,9.6,10.9,12.2):
            for u in (-1.225,1.225):bolt(s*1.377+u,y,.165,.024)
    for x in (-2.2,-.73,.73,2.2):
        for y in (13.2,13.87,14.54):bolt(x,y,.41,.022)
    box(14,1.45,EYE+1.66,-.45,.40,.18,.014,.004)
def tower_bay(hot=False):
    start('Superheater' if hot else 'Scrubber')
    bay_frame(hot,DEAD)
    furnace_front() if hot else scrubber_front()
    level(1)
    bay_services(hot)
    furnace_services() if hot else scrubber_services()
    level(2)
    bay_fixings(hot)
    furnace_fixings() if hot else scrubber_fixings()
    finish(True)

tower_bay()
tower_bay(True)


def screw_ring(x,y,z,r,n,m,rad=.036):
    for i in range(n):
        a=i*pi*2/n+.171
        tube(m,(x+cos(a)*r,y+sin(a)*r,z),(x+cos(a)*r,y+sin(a)*r,z+.031),rad,6)
def cover(fans):
    start('Belt drive' if fans else 'Arc converter')
    # Containerised plant on a forged skid: square posts with lifting castings,
    # four recessed faces and a walkable lid. 4.0 x 3.4 m footprint, 2.5 m high.
    # Every piece stays inside that envelope, which is the collision box.
    def slab(c,y,w,d,h,k,b=0):
        with Place(0,y,0,rx=-pi/2):panel(c,0,0,0,w,d,h,k,b)
    slab(1,.075,3.94,3.34,.15,.10,.03)
    slab(7,.19,3.6,3.0,.12,.08)
    slab(0,1.2,3.36,2.76,1.98,.06)
    slab(2,2.285,3.90,3.30,.15,.13,.035)
    slab(1,2.395,3.70,3.10,.09,.12,.025)
    for s in (-1,1):
        with Place(s*.86,2.445,0,rx=-pi/2):panel(11,0,0,0,1.55,2.62,.05,.09,.02)
        for t in (-1,1):
            x,z=s*1.80,t*1.50
            box(11,x,1.21,z,.25,1.98,.25,.035)
            for y in (.17,2.26):
                box(2,x,y,z,.37,.31,.37,.045)
                for d in ((s,0,0),(0,0,t)):
                    c=V((x,y,z))+V(d)*.178
                    lathe(7,c,d,[(.006,.082),(.0085,.078)],16)
                    lathe(1,c,d,[(.004,.086),(.018,.092),(.018,.108),(.004,.114)],18,False)
    for k in range(4):
        with Place(0,0,0,k*pi/2):
            front=k%2==0
            w,z=(3.32,1.38) if front else (2.72,1.68)
            box(1,0,.35,z+.10,w,.17,.2,.03)
            box(1,0,2.09,z+.10,w,.13,.2,.03)
            for s in (-1,1):box(0,s*.62,.33,z+.196,.46,.11,.012,.004)
            if front and fans:
                for s in (-1,1):
                    x=s*.82
                    panel(11,x,1.23,z+.05,1.56,1.55,.1,.16,.03)
                    lathe(2,(x,1.23,z+.09),(0,0,1),[(0,.715),(.05,.735),(.11,.70),(.15,.655),(.14,.61),(-.02,.585)],40,False)
                    lathe(7,(x,1.23,z+.09),(0,0,1),[(.012,.60),(.016,.595)],32)
                    lathe(1,(x,1.23,z+.10),(0,0,1),[(0,.18),(.07,.175),(.11,.13),(.125,.05)],24)
                    for i in range(9):
                        with Place(x,1.23,z+.145,rz=i*2*pi/9):
                            with Place(.375,0,0,rx=.62):panel(2,0,0,0,.42,.21,.012,.075,.005)
            elif front:
                # Two latched doors and a bay of ribbed bushings.
                surround(2,-.50,1.22,z,z+.17,2.14,1.55,.075,.05)
                panel(7,-.50,1.22,z+.03,2.04,1.46,.06)
                for s in (-1,1):
                    x=-.50+s*.495
                    panel(4 if s>0 else 11,x,1.22,z+.085,.965,1.40,.06,.035,.014)
                    for i in range(5):panel(4 if s>0 else 11,x,.70+i*.26,z+.118,.80,.165,.05,.045,.022)
                surround(1,1.14,1.22,z,z+.17,.92,1.55,.08,.05)
                panel(7,1.14,1.22,z+.02,.84,1.46,.04)
                for i in (-1,1):
                    x=1.14+i*.20
                    rows=[(0,.10)]
                    for j in range(9):rows+=[(.06+j*.105,.072),(.085+j*.105,.142),(.105+j*.105,.142),(.135+j*.105,.075)]
                    lathe(6,(x,.62,z+.135),(0,1,0),rows+[(1.06,.095)],18)
                    for y in (.60,1.70):lathe(3,(x,y,z+.135),(0,1,0),[(-.05,.09),(-.035,.112),(.035,.112),(.05,.09)],18)
            else:
                surround(2,-.22,1.23,z,z+.17,1.96,1.45,.085,.07)
                panel(7,-.22,1.23,z+.02,1.84,1.33,.04)
                for i in range(9):
                    with Place(-.22,.70+i*.133,z+.095,rx=-.62):box(11,0,0,0,1.82,.155,.018,.005)
                panel(0,1.04,1.38,z+.085,.42,.86,.17,.05,.02)
                panel(1,1.04,1.38,z+.178,.34,.76,.03,.04,.01)
            level(1)
            if front and fans:
                for s in (-1,1):
                    x=s*.82
                    for r in (.14,.26,.38,.50,.62):torus(1,(x,1.23,z+.238),(0,0,1),r,.0085,36,5)
                    for i in range(3):
                        a=i*pi/3+.26
                        tube(1,(x-cos(a)*.66,1.23-sin(a)*.66,z+.249),(x+cos(a)*.66,1.23+sin(a)*.66,z+.249),.011,6)
                    lathe(3,(x,1.23,z+.236),(0,0,1),[(0,.075),(.018,.075),(.03,.05)],16)
                pipe(12,[(-.06,.44,z+.15),(-.06,1.98,z+.15)],.032,.1,10)
                pipe(1,[(.04,.44,z+.15),(.04,1.98,z+.15)],.026,.1,10)
                for y in (.62,1.23,1.84):box(2,-.01,y,z+.16,.20,.05,.075,.012)
            elif front:
                for s in (-1,1):
                    x=-.50+s*.495
                    for u in (.10,.30):
                        q=x-s*u
                        tube(2,(q,.50,z+.178),(q,1.94,z+.178),.0165,10)
                        for y in (.55,1.02,1.45,1.89):
                            box(1,q,y,z+.165,.085,.055,.055,.012)
                        with Place(q-s*.10,1.10+.06*(u>.2),z+.205,rz=.06*s):
                            box(3,0,0,0,.27,.035,.014,.005)
                        box(1,q-s*.21,1.10+.06*(u>.2),z+.185,.045,.09,.05,.01)
                    for y in (.62,1.22,1.82):
                        lathe(1,(x+s*.478,y-.075,z+.14),(0,1,0),[(0,.026),(.045,.026),(.047,.022),(.053,.022),(.055,.026),(.10,.026),(.102,.022),(.108,.022),(.11,.026),(.15,.026)],12)
                        box(1,x+s*.40,y,z+.122,.15,.09,.016,.005)
                panel(14,-.50+.26,1.745,z+.147,.17,.10,.008)
                for i in range(4):box(0,-.50+.26,1.775-i*.02,z+.1525,.13-.03*(i%2),.006,.003,0)
                for i in (-1,1):
                    x=1.14+i*.20
                    pipe(12,[(x,1.73,z+.135),(x,1.89,z+.135),(x,1.89,z+.02)],.03,.07,10)
                    pipe(7,[(x,.57,z+.135),(x,.47,z+.15),(x-.3*i,.47,z+.16)],.028,.06,10)
            else:
                for u in (-.83,.39):box(2,u,1.23,z+.16,.045,1.33,.04,.008)
                pipe(1,[(.95,.44,z+.10),(.95,.95,z+.10)],.034,.1,10)
                pipe(12,[(1.10,.44,z+.10),(1.10,.95,z+.10)],.026,.1,10)
                pipe(1,[(1.04,1.81,z+.09),(1.04,1.98,z+.09),(-1.2,1.98,z+.13)],.03,.08,10)
                lathe(3,(1.04,1.52,z+.19),(0,0,1),[(0,.075),(.025,.075),(.035,.06)],18)
                with Place(1.04,1.52,z+.232,rz=.7):box(4,0,0,0,.13,.028,.02,.006)
                gauge(1.04,1.20,z+.26,.075)
                for i in range(6):
                    with Place(-.95+i*.10,.355,z+.202,rz=-.6):box(5,0,0,0,.038,.12,.004,0)
            level(2)
            for s in (-1,1):
                for y in (.35,2.09):
                    for i in range(5):bolt(s*(w*.5-.10-i*.29),y,z+.20,.021)
            if front and fans:
                for s in (-1,1):
                    for i in range(12):
                        a=i*pi/6+.13
                        bolt(s*.82+cos(a)*.675,1.23+sin(a)*.675,z+.232,.020)
                    for a in (-1,1):
                        for b in (-1,1):bolt(s*.82+a*.70,1.23+b*.60,z+.10,.026)
            elif front:
                for x0,a in ((-.50,1.035),(1.14,.43)):
                    for s in (-1,1):
                        for i in range(6):bolt(x0+s*a,.55+i*.268,z+.17,.018)
            else:
                for s in (-1,1):
                    for i in range(6):bolt(-.22+s*.938,.62+i*.244,z+.17,.02)
                    for y in (1.03,1.73):bolt(1.04+s*.145,y,z+.19,.015)
            level(0)
    level(1)
    # Pressed lid with a grated tread strip and flush lifting rings.
    with Place(0,2.468,0,rx=-pi/2):
        for s in (-1,1):
            for i in range(6):panel(11,s*.86,-1.05+i*.42,0,1.32,.24,.022,.05,.01)
        for i in range(17):box(1,0,-1.36+i*.17,-.008,.12,.10,.018,.004)
        for x in (-1.73,1.73):
            for y in (-1.02,1.02):
                torus(2,(x,y,.004),(0,0,1),.075,.017,20,6)
                box(1,x,y+.085,.0,.09,.05,.03,.008)
    level(2)
    with Place(0,2.44,0,rx=-pi/2):
        for s in (-1,1):
            for t in (-1,1):
                for i in range(6):bolt(s*(.20+i*.265),t*1.36,.0,.022)
    for r in (0,pi):
        with Place(ry=r):
            for s in (-1,1):
                for y in (.45,1.0,1.55,1.98):bolt(s*1.80,y,1.625,.02)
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
    guide(0,x,2.67,.047,.072,1.846,DEAD)
    with Place(x,7.552,.014,-pi/2):
        profile(11,[(-.199,-1.598),(.073,-1.598),(1.144,-.199),(1.144,.011),(-.199,.011)],0,.424)
        bar(3,(.063,-1.346),(1.116,-.113),.112,.443,.002)
    panel(11,x,.49,-.211,.512,.899,.548,.093,.067)
level(1)
for i in range(3):
    y=4.576+i*.589
    for x in (-1.821,-1.656,.133,1.875):
        flange(1,(x,y,-.171),(1,0,0),.275,.15,28)
        if abs(x)>1:
            for k in range(5):
                a=.25+k*.62
                with Place(x+.085,y,-.171,rx=a):bolt(0,.248,0,.02)
# Service side: return line with elbows, isolation valve and a pressure gauge.
pipe(3,[(-2.05,4.24,.02),(-2.05,6.62,.02),(1.35,6.62,.02),(1.35,7.35,.02)],.062,.2,14)
pipe(12,[(-1.88,4.24,.0),(-1.88,6.44,.0),(1.52,6.44,.0),(1.52,7.35,.0)],.045,.17,12)
for x,y in ((-1.96,4.9),(-1.96,5.9),(-1.1,6.53),(.35,6.53)):
    box(2,x,y,.0,.30 if x<-1.5 else .07,.07 if x<-1.5 else .30,.12,.014)
handwheel(4,-.42,6.62,.17,.15,.018,24)
lathe(1,(-.42,6.62,-.02),(0,0,1),[(0,.10),(.05,.10),(.07,.075),(.10,.05)],18)
gauge(.86,6.72,.15,.10)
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
guide(0,0,.342,-.041,1.91,.057,DEAD)
wire(7,[(-2.432,6.141,.056),(-1.296,5.759,.139),(-.766,5.654,.167),(-.171,5.593,.179),(.556,5.673,.157),(1.65,6.019,.103),(2.372,6.174,.056)],.048)
level(2)
for s in (-1,1):
    for y in (1.088,2.286,3.541):
        for x in (1.835,2.099):stud(s*x,y,-.073,.041)
    for i in range(5):
        stud(s*(.373+i*.307),.137,-.021,.032)
    for i in range(9):bolt(s*2.02,.95+i*.33,-.06,.022)
    for i in range(7):bolt(s*(.2+i*.27),4.13,-.01,.024)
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
guide(1,0,8.405,1.011,3.199,.146,DEAD)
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
    guide(0,s*3.419,12.81,.775,.13,1.881,DEAD)
    for j in range(5):
        panel(0,s*3.191,15.826-j*.195,.383,.311,.129,.298)
    for j in range(6):
        panel(1,s*2.213,12.533+j*.418,.249,1.609,.171,.257)
    wire(7,[(s*3.301,14.462,.922),(s*3.12,12.043,1.111),(s*2.57,11.511,1.201),(s*1.811,11.113,1.239),(s*1.287,11.357,1.207),(s*.333,14.711,1.039)],.074)
    # Counterweight guides: polished rams, gland flanges and a stack of cast weights.
    x=s*2.30
    for y,r in ((9.62,.30),(9.80,.26),(11.95,.24),(12.10,.29)):flange(2,(x,y,.62),(0,1,0),r,.14,22)
    tube(1,(x,9.55,.62),(x,12.0,.62),.20,14);tube(3,(x,12.0,.62),(x,15.3,.62),.095,12)
    for k in range(5):panel(0,s*1.02,9.98+k*.27,.40,.46,.235,.30,.05,.02)
    pipe(12,[(x-s*.24,9.75,.70),(x-s*.42,9.75,.70),(x-s*.42,13.2,.70),(x-s*.10,13.2,.70)],.036,.12,9)
    for y in (10.4,11.3,12.4):box(1,x-s*.42,y,.66,.13,.05,.10,.008)
    for k in range(9):
        for u in (-.09,.09):bolt(s*3.42+u,9.9+k*.66,.84,.026)
    for k in range(13):bolt(s*(.25+k*.285),8.93,.70,.030);bolt(s*(.25+k*.285),7.95,.70,.030)
    for k in range(12):bolt(s*(.2+k*.31),15.70,.36,.032)
# Ribs across the lintel and a sagging bundle under it.
for k in range(9):panel(2,-3.2+k*.8,12.9,.16,.09,4.4,.07,0,.012)
for q,r in ((0,.042),(1,.030),(2,.034)):wire(7,[(-3.6,7.66-q*.03,.86+q*.07),(-1.9,7.52-q*.05,.90+q*.07),(0,7.58-q*.02,.88+q*.07),(1.7,7.50-q*.06,.90+q*.07),(3.6,7.66-q*.03,.86+q*.07)],r,8)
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
    panel(DEAD,0,7.168,s*1.349,2.713,.071,.147)
    tube(12,(-2.527,7.302,s*.381),(2.527,7.302,s*.381),.279,10)
level(1)
for s in (-1,1):
    for j in (-1,0,1):
        x=j*1.351
        flange(1,(x,7.302,s*.381),(1,0,0),.335,.13,24)
        panel(2,x,7.127,s*1.349,.043,.061,.349)
    for j in range(9):
        panel(1,j*.481-1.918,7.359,s*2.88,.341,.431,1.082)
    # Cable ladder and drip line under the slab.
    for u in (.80,1.06):box(2,0,7.10,s*u,4.9,.07,.022,.006)
    for j in range(16):box(2,-2.3+j*.306,7.085,s*.93,.035,.022,.25,.004)
    for u in (.86,.92,.99):wire(7,[(-2.5,7.125,s*u),(-1.2,7.118,s*(u+.01)),(.3,7.125,s*(u-.01)),(2.5,7.12,s*u)],.022,7)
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
    panel(DEAD,s*1.513,14.217,0,.182,.067,6.443)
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
        flange(2,(s*2.818,14.333,z),(0,0,1),.49,.16,28)
        panel(11,s*1.53,14.116,z,.677,.167,.11)
    # Rolled purlins with riveted cleats, a cable ladder and sprinkler main.
    for i in range(5):
        z=-4.4+i*2.2
        box(1,s*.55,14.52,z,1.1,.26,.03,.006);box(2,s*.55,14.385,z,1.1,.03,.17,.006)
    for u in (.18,.50):box(2,s*u,14.08,0,.024,.09,10.9,.006)
    for i in range(24):box(2,s*.34,14.055,-5.3+i*.46,.30,.024,.04,.004)
    for u in (.25,.33,.42):wire(7,[(s*u,14.09,-5.5),(s*(u+.015),14.08,-1.8),(s*(u-.015),14.092,1.9),(s*u,14.085,5.5)],.026,7)
    tube(4,(s*2.12,13.98,-5.5),(s*2.12,13.98,5.5),.055,12)
    for i in range(4):
        z=-4.1+i*2.72
        torus(1,(s*2.12,13.98,z),(0,0,1),.075,.016,16,6)
        tube(1,(s*2.12,14.05,z),(s*2.12,14.45,z),.014,6)
        lathe(3,(s*2.12,13.94,z+.9),(0,-1,0),[(0,.022),(.05,.022),(.06,.05),(.066,.05),(.07,.012),(.10,.012)],12)
hoist(-.9,14.2,11.35,2.2)
hoist(1.0,14.2,12.1,-3.3)
for k in range(8):
    a=-3.4+k*.97
    for z in (-5.27,5.27):
        for y in (13.86,14.55):bolt(a,y,z+(.0 if z>0 else .0),.03) if z>0 else None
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
    collar(2,0,0,1.282,3.484,.161,48)
    collar(12,0,0,1.299,3.246,.216,48)
    circle(7,0,0,1.275,3.098,.297,48)
    circle(0,0,0,1.427,2.909,.096,48)
    circle(2,0,0,1.663,1.583,.562,32,1.267)
    collar(1,0,0,1.861,1.244,.199,32)
    circle(1,0,0,2.011,1.104,.257,32)
    collar(12,0,0,2.118,.986,.075,32)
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
    guide(0,x,10.127,1.545,.188,4.627,DEAD)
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
    panel(DEAD,1.33*i,4.171,1.253,.91,.096,.046)
finish()

fine=False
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
panel(4,2.611,29.579,1.591,.19,.354,.182)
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
    panel(DEAD,2.857*s,17.58,3.677,.182,.907,.122)
# Everything below changes the outline: ribs, galleries, ladders and rigging against the sky.
for y,w,d,e in ((14.62,7.5,6.9,0),(21.35,5.9,5.7,-.9)):
    x=0 if y<18 else -.618
    panel(1,x,y,e,w,.14,d)
    for h in (.52,1.02):
        for s in (-1,1):
            panel(2,x,y+h,e+s*d*.5,w,.055,.055);panel(2,x+s*w*.5,y+h,e,.055,.055,d)
    for i in range(6):
        for s in (-1,1):panel(2,x-w*.5+w*i/5,y+.5,e+s*d*.5,.06,1.02,.06)
for i in range(5):
    panel(2,-2.9+i*1.45,7.4,3.28,.30,13.6,.34)
    if i<4:
        for j in range(5):panel(0,-2.17+i*1.45,2.1+j*2.55,3.24,.84,1.7,.12)
for s in (-1,1):
    for j in range(4):panel(2,s*3.44,7.4,-2.1+j*1.45,.26,13.6,.28)
    bar(1,(s*3.2,9.9),(s*4.35,14.5),.24,.5,1.9);bar(1,(s*3.2,9.9),(s*4.35,14.5),.24,.5,-1.7)
    # Down pipes with offsets.
    wire(12 if s>0 else 2,[(s*2.55,15.9,3.72),(s*2.55,12.2,3.72),(s*2.15,11.6,3.72),(s*2.15,5.3,3.72),(s*2.55,4.7,3.72),(s*2.55,0,3.72)],.17,7)
# Lattice mast, with stays down to the parapet.
for u,v in ((-1,-1),(1,-1),(1,1),(-1,1)):
    tube(1,(-.62+u*.62,27.7,-1.5+v*.62),(-.62+u*.10,32.6,-1.5+v*.10),.055,5)
    tube(1,(-.62+u*.1,31.6,-1.5+v*.1),(-.62+u*2.5,27.6,-.91+v*2.3),.026,4)
for j in range(5):
    y=27.8+j*.93;k=.62-.52*(y-27.7)/4.9
    for u,v,a,b in ((-1,-1,1,-1),(1,-1,1,1),(1,1,-1,1),(-1,1,-1,-1)):
        tube(1,(-.62+u*k,y,-1.5+v*k),(-.62+a*(k-.09),y+.9,-1.5+b*(k-.09)),.028,4)
for y,l in ((29.7,1.5),(31.0,1.1),(32.1,.7)):panel(1,-.62,y,-1.5,l*2,.07,.07)
lathe(2,(1.1,28.9,-2.6),(.45,.55,.7),[(-.1,.12),(0,.55),(.12,.86),(.17,.90),(.13,.84),(.02,.5)],12)
# Ladder cage up the chimney.
for s in (-1,1):panel(2,2.611+s*.24,23.4,2.16,.05,11.4,.05)
for i in range(19):panel(2,2.611,18.0+i*.6,2.16,.48,.04,.04)
for y in (19.6,22.4,25.0,27.9):tube(1,(2.611,y,1.027),(2.611,y+.16,1.027),1.13-.03*(y-18),12)
finish()

fine=True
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
    panel(5,-4.918,.643,z*1.287,.116,.415,.107)
wire(7,[(i-4.985,-2.1*sin(pi*i/10),-.672) for i in range(11)],.068,6)
level(1)
for s in (-1,1):
    z=s*1.056
    # Riveted gussets at every node and a walkway rail on the outside.
    for j in range(7):
        x=min(4.8,max(-4.8,-5+j*1.666));y=1.94 if j%2==0 else .36
        panel(2,x,y,z+s*.115,.52,.34,.03,.09,.008)
        for u in (-.17,-.06,.06,.17):
            with Place(x+u,y,z+s*.13,0 if s>0 else pi):bolt(0,0,0,.022)
    for y in (2.75,3.15):tube(2,(-5,y,z*1.05),(5,y,z*1.05),.024,6)
    for j in range(6):tube(2,(-4.5+j*1.8,2.3,z*1.05),(-4.5+j*1.8,3.16,z*1.05),.026,6)
# Idlers carry the belt, heaped with ore, between the two trusses.
for j in range(10):
    x=-4.5+j
    tube(1,(x,.60,-.40),(x,.60,.40),.085,9);panel(0,x,.42,0,.10,.24,.95)
panel(7,0,.70,0,10.0,.03,.92)
ore=random.Random(77)
for j in range(34):
    x=-4.85+j*.294;r=ore.uniform(.09,.20)
    lathe(6 if j%3 else 0,(x,.70,ore.uniform(-.24,.24)),(ore.uniform(-.3,.3),1,ore.uniform(-.3,.3)),[(-.02,r*.9),(r*.55,r),(r*1.1,r*.45)],5)
for x in (-3.33,3.33):
    for z in (-.78,.78):hoist(x,-.1,-1.1,z,z<0)
finish()

fine=False
start('Reflux silos')
for i in (-1,1):
    x=i*1.874
    tube(2,(x,13.562,-.512),(x,23.776,-.512),1.757,16,1.686)
    for y in (14.111,18.731,22.868):
        tube(1,(x,y-.183,-.512),(x,y+.196,-.512),1.857,16)
    tube(1,(x,23.731,-.512),(x,24.677,-.512),1.713,16,1.042)
    tube(0,(x,24.619,-.512),(x,25.213,-.512),1.184,16)
    panel(4,x,25.291,.634,.229,.128,.116)
    panel(4,x,19.119,1.261,.693,7.483,.247)
    tube(1,(x+1.163,15.711,.987),(x+1.163,24.037,.987),.273,8)
    panel(0,x,18.529,1.681,.693,1.177,.656,.143)
    panel(DEAD,x,18.681,2.033,.403,.131,.065)
panel(1,0,12.449,-.529,7.898,4.946,5.362)
panel(11,0,17.29,.071,7.926,.352,4.946)
panel(1,0,17.663,2.501,7.883,.536,.257)
level(1)
for x in (-3,-1,1,3):
    panel(1,x,18.273,2.416,.079,1.214,.079)
for y in (18.3,18.786):tube(12,(-4,y,2.431),(4,y,2.431),.036,6)
for i in range(21):panel(2,-.081,19.047+i*.284,1.367,.59,.041,.049)
for s in (-1,1):panel(1,s*.292-.081,21.911,1.339,.067,6.344,.062)
for i in (-1,1):
    x=i*1.874
    # Domed cap with a relief stack, plate seams, staves and a railed ring.
    lathe(1,(x,25.18,-.512),(0,1,0),[(0,1.20),(.10,1.18),(.30,.98),(.44,.62),(.48,.30),(1.25,.27),(1.28,.40),(1.42,.40),(1.44,.20)],20)
    for k in range(20):
        a=k*pi/10
        tube(11 if k%2 else 1,(x+1.765*cos(a),14.3,-.512+1.765*sin(a)),(x+1.70*cos(a),23.6,-.512+1.70*sin(a)),.055,5)
    for y in (16.3,20.6):
        lathe(2,(x,y,-.512),(0,1,0),[(-.05,1.76),(-.05,2.28),(.03,2.28),(.03,1.76)],24,False)
        for h in (.5,.95):torus(2,(x,y+h,-.512),(0,1,0),2.25,.026,24,4)
        for k in range(12):
            a=k*pi/6+.2
            tube(2,(x+2.25*cos(a),y,-.512+2.25*sin(a)),(x+2.25*cos(a),y+.96,-.512+2.25*sin(a)),.028,5)
        for k in range(8):
            a=k*pi/4
            tube(1,(x+1.72*cos(a),y-.62,-.512+1.72*sin(a)),(x+2.22*cos(a),y-.04,-.512+2.22*sin(a)),.045,5)
    pipe(12,[(x-i*.9,25.0,.20),(x-i*.9,26.3,.20),(x-i*1.874,26.3,.20),(x-i*1.874,24.2,.20)],.14,.3,10)
finish()


fine=True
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
                (7.61,.708,.23,1),(7.26,.64,.59,0),(6.93,.69,.136,3),(6.84,.543,.133,9)):
    tube(c,(0,y+l/2,0),(0,y-l/2,0),r,32)
for i in range(18):
    a=i*2*pi/18
    with Place(ry=a):
        panel(2,0,10.989,1.474,.399,3.328,.28,.091,.045,3)
        panel(0,0,10.844,1.626,.229,2.646,.123,.091,.031,1)
        panel(0,0,10.92,1.698,.074,2.21,.027,.012)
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
            tube(3,(0,y+.25,0),(0,y+.285,0),.681,16)
        wire(3,[(0,8.14,0),(0,7.62,.19),(0,7.24,.67),(0,7.24,4.61),(0,7.54,5.14),(0,14.91,7.58)],.254,10)
        wire(16,[(0,8.71,.56),(0,8.14,1.24),(0,8.14,4.19),(0,9.51,5.13),(0,14.91,5.91)],.132)
        for z in (1.42,3.16,4.35):
            circle(0,0,7.24,z,.331,.176,16)
            circle(3,0,7.24,z,.36,.055,16)
panel(1,0,7.031,1.486,5.45,.359,3.22,.081,.049,3)
panel(0,0,7.081,3.049,5.47,.397,.366,.116,.041)
panel(DEAD,0,7.072,3.254,3.451,.068,.049)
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
    panel(DEAD,j*1.44,3.851,.097,.456,.045,.023)
    panel(4,j*1.81,3.97,.122,.228,.49,.203,.041,.022,12)
    bar(1,(j*1.83,3.77),(j*1.24,4.115),.078,.077,.093,.024)
    for k in range(3):
        z=-1.5-3*k
        if j<0:continue
        panel(1,0,3.706,z,3.973,.125,.291,.031,.014)
        panel(7,0,3.63,z,1.88,.057,.244,.011)
        panel(DEAD,0,3.593,z,1.48,.036,.142)
level(2)
for j in (-1,1):
    for y in (3.84,4.087):
        stud(j*1.811,y,.229,.032)
        stud(j*.986,y,.106,.029)
    tube(1,(j*1.811,4.41,-.15),(j*1.811,4.84,-.15),.089,8)
    for i in range(8):
        panel(2,j*1.417,3.763,-.618-i,.222,.206,.063,.023)
    for i in range(5):
        bolt(j*(.25+i*.34),4.15,.095,.019);bolt(j*(.25+i*.34),3.84,.095,.019)
    for y in (4.20,4.33):
        for k in (-1,1):bolt(j*1.811+k*.095,y,-.0,.018)
level(1)
# Pressed pans between the beams close the soffit of the passage below.
for k in range(4):
    for x in (-1.24,0,1.24):
        with Place(x,3.708,-1.95-k*2.0,rx=pi/2):
            panel(11,0,0,.012,1.16,1.70,.034,.09,.012)
            panel(0,0,0,.030,.94,1.48,.008,.07,.003)
            for u in (-.24,.24):box(1,u,0,.042,.05,1.36,.022,.006)
            for u in (-.51,.51):
                for v in (-.76,0,.76):bolt(u,v,.028,.017)
# Floor beams with web stiffeners, slung conduits and a drain under the lid.
for k in range(4):
    z=-.95-k*2.0
    box(1,0,3.60,z,3.6,.22,.022,.005);box(2,0,3.485,z,3.6,.022,.15,.005)
    for x in (-1.35,-.45,.45,1.35):box(1,x,3.60,z,.018,.20,.13,.004)
for x,r,c in ((-.98,.045,3),(-.84,.032,12),(-.73,.024,7),(.92,.06,1)):
    tube(c,(x,3.43,-.35),(x,3.43,-8.98),r,14)
for k in range(4):
    z=-1.9-k*2.0
    box(2,-.85,3.47,z,.42,.03,.05,.006);box(2,.92,3.455,z,.18,.04,.05,.006)
    flange(1,(.92,3.43,z-.6),(0,0,1),.088,.06,20)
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
# Nine metres of framed bays: pressed plate, louvres and a valve bay, up to 17 cm deep.
def framed_bays(place,shift):
    with place:
        panel(2,0,.15,.05,8.98,.30,.14,0,.03)
        panel(1,0,3.57,.05,8.98,.19,.13,0,.02)
        for i in range(5):
            x=-4.4+2.2*i
            panel(1,x,1.87,.055,.20,3.22,.17,0,.028)
            panel(2,x,1.87,.145,.09,3.10,.03,0,.008)
        for i in range(4):
            x=-3.3+2.2*i;k=(i+shift)%3
            surround(11,x,1.87,-.01,.075,1.96,3.16,.10,.16,.018)
            if k==0:
                # Louvred intake over a dark duct.
                for q in range(15):
                    with Place(x,.52+q*.193,.026,rx=-.62):panel(1,0,0,0,1.74,.17,.014,0,.004)
                for u in (-.44,.44):box(2,x+u,1.87,.062,.035,2.9,.02,.006)
            elif k==1:
                # Pressed plate with a cross brace and a bolted cover.
                panel(1,x,1.87,.008,1.74,2.94,.03,.11,.012)
                for u in (-1,1):bar(2,(x-.80*u,.52),(x+.80*u,3.22),.085,.03,.034)
                panel(4,x,1.87,.055,.62,.62,.05,.12,.014)
                panel(1,x,1.87,.088,.40,.40,.03,.08,.01)
            else:
                # Valve bay.
                panel(0,x,1.87,.006,1.74,2.94,.02,.05,.006)
                for u,r,c in ((-.62,.052,2),(-.44,.036,12),(.60,.060,1)):
                    tube(c,(x+u,.33,.078),(x+u,3.44,.078),r,12)
                panel(11,x+.08,2.42,.045,.56,.74,.09,.05,.016)
                panel(1,x+.08,2.42,.095,.42,.58,.02,.04,.006)
    level(1)
    with place:
        for u,r,c in ((3.36,.030,7),(3.29,.022,12),(3.225,.026,7)):tube(c,(-4.46,u,.115),(4.46,u,.115),r,10)
        for i in range(9):box(2,-4.0+i*1.0,3.29,.12,.05,.24,.075,.008)
        for i in range(4):
            x=-3.3+2.2*i;k=(i+shift)%3
            if k==2:
                handwheel(4,x+.60,1.35,.135,.125,.014,24)
                for y in (.62,2.05,3.0):
                    for u,r in ((-.62,.052),(-.44,.036),(.60,.060)):flange(3,(x+u,y,.078),(0,1,0),r+.022,.05,18)
                gauge(x+.08,1.72,.10,.095)
                pipe(12,[(x-.44,1.72,.078),(x-.18,1.72,.078),(x+.01,1.72,.078)],.016,.05,8)
                for q in range(6):box(0,x+.08,2.24+q*.07,.108,.32,.03,.012,.004)
            if k==1:
                for a in range(8):bolt(x+.25*cos(a*pi/4+.39),1.87+.25*sin(a*pi/4+.39),.077,.021)
                box(5,x,1.87,.106,.20,.05,.008,.002)
    level(2)
    with place:
        for i in range(5):
            for y in (.42,1.15,1.87,2.59,3.12):
                for u in (-.072,.072):bolt(-4.4+2.2*i+u,y,.138,.014)
        for i in range(4):
            x=-3.3+2.2*i
            for u in (-.93,.93):
                for y in (.45,1.40,2.34,3.29):bolt(x+u,y,.071,.018)
        for i in range(22):bolt(-4.3+i*.41,.22,.112,.020)
start('Air recuperator')
panel(0,0,1.833,-4.5,7.7,3.666,9)
# Both flanks line a passage. Nothing stands further out than 4.03, inside the collision wall.
for side in (-1,1):framed_bays(Place(side*3.85,0,-4.5,side*pi/2),side>0)
level(0)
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
    panel(DEAD,3.71*j,2.39,.189,.07,.29,.043,.03)
finish()
# Closes the high end of an outer ramp towards the cross aisle.
start('Ramp heel')
panel(0,0,1.86,-.10,8.98,3.72,.2)
framed_bays(Place(),False)
level(0)
panel(2,0,3.80,.02,8.98,.24,.24,0,.03)
finish()
for s in (-1,1):
    for i in range(-5,5):
        put(0,'Rail foundation',21*s,0,4*i+2,-s*pi/2)
    for t in (-1,1):
        put(0,'Air recuperator',21*s,0,t*8,-s*pi/2)
        slope=atan2(4.2,10)
        put(0,'Track riser',25.5*s,1.952,t*24.938,rx=t*slope)
        put(0,'Ramp heel',25.5*s,0,t*20.17,pi if t>0 else 0)
        put(s,'Track riser',s*58.954,1.577,16.5*t,-s*pi/2,7/9,1,10.58/10.84,rx=atan2(3.45,10))
        put(s,'Air recuperator',70*s,0,13*t,pi if t==1 else 0,12/7.9,3.19/3.666,7/9)
# Practical lamps. A handful still burns. The rest hang dead between them, so
# light comes in pools and the halls stay dark. Local origin sits in the bulb.
def pendant(lit):
    start('Pendant' if lit else 'Pendant dead')
    down=(0,-1,0)
    lathe(1,(0,0,0),down,[(-.52,.05),(-.50,.085),(-.30,.10),(-.27,.17),(-.20,.19),(-.16,.24),(.02,.47),(.10,.52),(.13,.53)],28,False)
    lathe(14,(0,0,0),down,[(.13,.53),(.125,.505),(.02,.445),(-.15,.215),(-.17,.05)],28,False)
    lathe(11,(0,0,0),down,[(-.17,.052),(-.09,.052),(-.08,.04)],12)
    lathe(LIT if lit else DEAD,(0,0,0),down,[(-.08,.036),(-.04,.06),(.02,.088),(.07,.088),(.12,.055),(.135,.012)],14)
    wire(7,[(0,.50,0),(.01,2.2,.012),(-.012,4.4,-.01),(0,6.5,0)],.021,7)
    level(1)
    torus(2,(0,-.12,0),down,.53,.014,28,6)
    for r,y in ((.36,-.20),(.17,-.245)):torus(2,(0,y,0),down,r,.009,20,5)
    for i in range(8):
        a=pi*i/4
        wire(2,[(.52*cos(a),-.12,.52*sin(a)),(.36*cos(a),-.20,.36*sin(a)),(.17*cos(a),-.245,.17*sin(a)),(.02*cos(a),-.25,.02*sin(a))],.0085,5)
    for k in range(6):torus(1,(0,.56+k*.075,0),(0,0,1) if k%2 else (1,0,0),.046,.011,8,4,.6 if k%2 else 1.)
    panel(1,0,6.36,0,.42,.30,.36,.05,.02)
    for u in (-.14,.14):bolt(u,6.42,.18,.026)
    finish(True)
def bulkhead(lit):
    start('Bulkhead' if lit else 'Bulkhead dead')
    panel(1,0,0,-.17,.40,.52,.10,.09,.022)
    lathe(11,(0,0,-.13),(0,0,1),[(0,.185),(.05,.185),(.075,.165),(.075,.135)],24,False)
    lathe(LIT if lit else DEAD,(0,0,-.10),(0,0,1),[(0,.13),(.07,.13),(.14,.112),(.19,.07),(.21,.015)],20)
    skin(1,[[(-.24,.20,-.12),(.24,.20,-.12),(.24,.23,-.12),(-.24,.23,-.12)],[(-.21,.155,.20),(.21,.155,.20),(.21,.175,.20),(-.21,.175,.20)]])
    pipe(2,[(0,.25,-.17),(0,2.3,-.17)],.028,.1,8)
    level(1)
    for z,r in ((-.03,.152),(.05,.142)):torus(2,(0,0,z),(0,0,1),r,.0095,24,5)
    for i in range(6):
        a=pi*i/3+.26
        wire(2,[(.155*cos(a),.155*sin(a),-.09),(.150*cos(a),.150*sin(a),.03),(.105*cos(a),.105*sin(a),.115),(.02*cos(a),.02*sin(a),.135)],.0085,5)
    for u in (-.155,.155):
        for v in (-.215,.215):bolt(u,v,-.12,.020)
    for y in (.62,1.5):box(1,0,y,-.17,.13,.05,.08,.008)
    finish(True)
for state in (True,False):
    pendant(state);bulkhead(state)
WARM,SODIUM,COLD,MOLTEN,ALARM='ffd2a4','ffb673','d3e4e2','ff7a38','ff4a2a'
# x, y, z, aim, colour, candela, reach, fault, cone. Zero fault burns steadily,
# one buzzes and drops out, two is molten metal, three is a slow alarm pulse.
lamps=[]
def lamp_at(sector,x,y,z,colour,power,reach,fault=0,cone=0.,fixture=None,ry=0):
    if fixture:put(sector,fixture,x,y,z,ry,variant=len(lamps)+1)
    lamps.append([x,y,z,colour,power,reach,fault,cone])
def hang(s,x,z,colour=None,fault=0,y=7.35,power=1150):
    if colour:lamp_at(s,x,y,z,colour,power,27,fault,1.02,'Pendant')
    else:put(s,'Pendant dead',x,y,z)
def wall(sector,x,y,z,ry,colour=None,fault=0,power=26,reach=11):
    if colour:lamp_at(sector,x,y,z,colour,power,reach,fault,0,'Bulkhead',ry)
    else:put(sector,'Bulkhead dead',x,y,z,ry)
for s,tint in ((-1,WARM),(1,COLD)):
    # Three working pendants a hall, off the centre line, and the dead ones between.
    hang(s,s*53.5,-s*9.5,tint)
    hang(s,s*64.5,s*3.2,tint,1,power=1000)
    hang(s,s*60.5,s*15.6,tint,power=900)
    for x,z in ((50.5,4.5),(57.5,-1.5),(66,-12.5),(71,11.5),(52,17.5)):hang(s,s*x,s*z)
    # Bulkheads on the piers of the entrance wall and of one long wall.
    wall(s,s*46.44,3.3,s*11.93,s*pi/2,tint,1,power=210,reach=16)
    wall(s,s*61.57,3.3,-s*21.56,pi if s<0 else 0,tint,power=230,reach=17)
    for z in (-4.07,4.07,-11.93*s):wall(s,s*46.44,3.3,z,s*pi/2)
    for x,t in ((53.57,1),(69.57,1),(53.57,-1),(70.43,-1)):wall(s,s*x,3.3,s*t*21.56,pi if s*t>0 else 0)
    # The two sidelocks. One lamp is steady, the middle one is about to fail.
    lamp_at(2*s,s*38,6.55,0,tint,420,19,1,1.05,'Pendant')
    lamp_at(2*s,s*38,6.55,-s*16,tint,380,19,0,1.05,'Pendant')
    put(2*s,'Pendant dead',s*38,6.55,s*16)
    # Under the galleries of the open forge.
    wall(0,s*29.56,3.1,s*4.05,-s*pi/2,SODIUM,power=190,reach=16)
    wall(0,s*29.56,3.1,s*19.99,-s*pi/2,SODIUM,power=190,reach=16)
    wall(0,s*29.56,3.1,-s*19.99,-s*pi/2)
    wall(0,s*29.56,3.1,-s*11.95,-s*pi/2)
    wall(0,s*14.6,5.2,33.56,pi,SODIUM if s<0 else None,1,power=260,reach=22)
    wall(0,s*22.1,5.2,33.56,pi,SODIUM if s>0 else None,power=260,reach=22)
    # Pressure doors carry one alarm lamp each.
    lamp_at(0,s*28.55,8.4,0,ALARM,80,15,3,0,'Bulkhead',-s*pi/2)
for t in (-1,1):
    # Iron falling from the crucibles is the main light of the slag vault.
    lamp_at(-1,-74.2,2.3,t*6.59,MOLTEN,190,20,2)
    lamp_at(0,t*13.4,2.6,-31.4,MOLTEN,230,21,2)
lamp_at(1,72.6,8.8,0,COLD,230,24)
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
fine=False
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
        if j%3:panel(1,11.49,0,.735,.121,.677,.053,.033)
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
data={'palette':palette,'kit':kit,'stage':placements,'lamps':lamps}
(out/'bastion.js').write_text('// Generated by Blender. Geometry is shared across chambers.\nexport const bastion='+json.dumps(data,separators=(',',':'))+';\n',encoding='ascii')
print('Fabricated',len(placements),'assemblies,',count,'triangles')

