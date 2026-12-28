"""Animation skeleton for the Reaper: spine chain, neck, clavicles, toes and tail over the shipped mesh.
Angles in radians, metres, game axes: +X creature left, +Y up, +Z forward."""
import numpy as np
from math import sin,cos,pi,radians as rad
from mesh import OLD,AT,surface
TAIL=[(0,1.36,-.27),(0,1.20,-.52),(-.02,1.00,-.70),(-.05,.79,-.88),(-.07,.67,-1.08),(-.05,.68,-1.27),(0,.82,-1.44)];TIP=np.array((0,.99,-1.52))
B=[('hips',None,AT['hips']),('spine1','hips',(0,1.44,-.10)),('spine2','spine1',(0,1.70,-.13)),('chest','spine2',(0,1.96,-.14)),('heart','chest',AT['heart']),('viscera','spine1',AT['viscera']),('neck','chest',(0,2.36,-.04)),('skull','neck',AT['skull']),('jaw','skull',AT['jaw'])]
for s in (-1,1):
    B+=[(f'clav{s}','chest',(s*.13,2.27,0)),(f'arm{s}',f'clav{s}',AT[f'arm{s}']),(f'elbow{s}',f'arm{s}',AT[f'elbow{s}']),(f'hand{s}',f'elbow{s}',AT[f'hand{s}']),(f'claws{s}',f'hand{s}',AT[f'claws{s}']),(f'thigh{s}','hips',AT[f'thigh{s}']),(f'shin{s}',f'thigh{s}',AT[f'shin{s}']),(f'paw{s}',f'shin{s}',AT[f'paw{s}']),(f'toe{s}',f'paw{s}',(s*.352,.05,.15))]
B+=[(f'tail{i+1}',f'tail{i}' if i else 'hips',p) for i,p in enumerate(TAIL)]
NAMES=[b[0] for b in B];ID={n:i for i,n in enumerate(NAMES)};PAR=[ID[b[1]] if b[1] else -1 for b in B];REST=np.array([b[2] for b in B],float)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def weights(level):
    """Four influences per vertex on the animation skeleton, derived from the shipped two."""
    skin=surface(level);P,I=skin.P,skin.I;n=len(P)
    old=np.zeros((n,len(OLD)));np.add.at(old,(np.arange(n)[:,None],skin.J),skin.W);o={k:old[:,i] for i,k in enumerate(OLD)};w=np.zeros((n,len(B)));x,y,z=P.T
    for k in OLD:
        if k not in ('hips','chest','skull'):w[:,ID[k]]+=o[k]
    # Skull and chest blend becomes a neck. The jaw keeps its own pivot.
    a=o['skull'];c=o['chest'];both=(a>0)&(c>0);t=np.where(both,a/np.maximum(1e-9,a+c),0);m=np.where(both,a+c,0)
    neck=m*np.where(t<.5,2*t,2-2*t);w[:,ID['skull']]+=np.where(both,m*np.clip(2*t-1,0,1),a);c=np.where(both,m*np.clip(1-2*t,0,1),c)
    low=ss(2.34,2.5,y)*(1-ss(.14,.26,np.abs(x)))*.55;w[:,ID['neck']]+=neck+c*low;c=c*(1-low)
    # Shoulder girdle.
    for s in (-1,1):g=ss(.15,.40,s*x)*ss(1.86,2.12,y)*.9;w[:,ID[f'clav{s}']]+=c*g;c=c*(1-g)
    # Tail by arc length, then the remaining trunk by height.
    T=np.vstack([TAIL,TIP]);best=np.full(n,9.);par=np.zeros(n)
    for i in range(len(TAIL)):
        d=T[i+1]-T[i];u=np.clip(((P-T[i])@d)/(d@d),0,1);r=np.linalg.norm(P-T[i]-u[:,None]*d,axis=1);on=r<best;best[on]=r[on];par[on]=(i+u)[on]
    # The shipped two bone rig lashes the tail by borrowing the chest. Here its own bones take all of it.
    on=ss(-.24,-.44,z)*(y<1.42)*((best<.21)&(np.abs(x)<.2)|(z<-.62));h=o['hips'];tl=on*(h+c);h=h*(1-on);c=c*(1-on)
    par=np.clip(par-.15,0,len(TAIL)-1.0001);i=par.astype(int);f=ss(.55,1.,par-i);np.add.at(w,(np.arange(n),ID['tail1']+i),tl*(1-f));np.add.at(w,(np.arange(n),ID['tail1']+np.minimum(i+1,len(TAIL)-1)),tl*f)
    tr=h+c;base=0
    for k,(lo,hi) in (('hips',(1.33,1.58)),('spine1',(1.56,1.84)),('spine2',(1.80,2.10)),('chest',(9,10))):e=1-ss(lo,hi,y);w[:,ID[k]]+=tr*(e-base);base=e
    # Toes roll over the ball of the foot.
    for s in (-1,1):g=ss(.09,.21,z);k=ID[f'paw{s}'];w[:,ID[f'toe{s}']]+=w[:,k]*g;w[:,k]*=1-g
    # The left forearm and the claw are one bone in the shipped rig. The forearm rolls along its
    # length, so the whole root of the blade turns as one piece with hand1.
    e_,h_=ID['elbow1'],ID['hand1'];d=AT['hand1']-AT['elbow1'];d=d/np.linalg.norm(d);along=(P-AT['elbow1'])@d;tot=w[:,e_]+w[:,h_]
    rigid=(o['elbow1']>.995)&skin.bone&(along>.02);r=np.where(rigid,1,ss(.04,.25,along));w[:,e_]=tot*(1-r);w[:,h_]=tot*r
    # Two light smoothing passes over welded vertices soften the new borders.
    _,key=np.unique(np.round(P*4000).astype(int),axis=0,return_inverse=True);key=key.ravel();m=key.max()+1;cnt=np.bincount(key,minlength=m)[:,None];q=np.zeros((m,len(B)));np.add.at(q,key,w);q/=cnt
    E=np.vstack([key[I[:,[0,1]]],key[I[:,[1,2]]],key[I[:,[2,0]]]]);deg=np.bincount(E.ravel(),minlength=m)[:,None]
    for _ in range(3 if n>5000 else 0):r=np.zeros_like(q);np.add.at(r,E[:,0],q[E[:,1]]);np.add.at(r,E[:,1],q[E[:,0]]);q=.5*q+.5*r/np.maximum(1,deg)
    w=q[key];o4=np.argsort(-w,axis=1)[:,:4];v=np.take_along_axis(w,o4,1);v[v<.004]=0;v/=v.sum(1,keepdims=True);return o4,v
# ---- rotations -----------------------------------------------------------
def rx(a):c,s=cos(a),sin(a);return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ry(a):c,s=cos(a),sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rz(a):c,s=cos(a),sin(a);return np.array([[c,-s,0],[s,c,0],[0,0,1]])
eul=lambda e:ry(e[1])@rx(e[0])@rz(e[2])
unit=lambda v:v/max(1e-9,np.linalg.norm(v))
def about(a,t):a=unit(a);K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]);return np.eye(3)+sin(t)*K+(1-cos(t))*K@K
def swing(a,b):
    a,b=unit(a),unit(b);c=np.cross(a,b);d=a@b
    if d<-.9999:return about(np.cross(a,(0,0,1.)),pi)
    K=np.array([[0,-c[2],c[1]],[c[2],0,-c[0]],[-c[1],c[0],0]]);return np.eye(3)+K+K@K/(1+d)
def frame(a,n):a=unit(a);n=unit(n-a*(a@n));return np.stack([a,n,np.cross(a,n)],1)
# ---- keys ----------------------------------------------------------------
def pchip(T,V,t):
    """Monotone cubic through the keys, flat at every extreme. Never overshoots a pose."""
    T=np.asarray(T,float);V=np.asarray(V,float).reshape(len(T),-1);h=np.diff(T)[:,None];d=np.diff(V,axis=0)/h;m=np.zeros_like(V)
    if len(T)>2:a,b=2*h[1:]+h[:-1],h[1:]+2*h[:-1];ok=d[:-1]*d[1:]>0;m[1:-1]=np.where(ok,(a+b)/(a/np.where(ok,d[:-1],1)+b/np.where(ok,d[1:],1)),0)
    t=np.clip(t,T[0],T[-1]);i=np.clip(np.searchsorted(T,t,'right')-1,0,len(T)-2);u=((t-T[i])/h[i,0])[:,None];H=h[i]
    return V[i]*(1+2*u)*(1-u)**2+m[i]*H*u*(1-u)**2+V[i+1]*u*u*(3-2*u)+m[i+1]*H*u*u*(u-1)
def direction(s,az,el):a,e=rad(az),rad(el);return np.array([s*sin(a)*cos(e),sin(e),cos(a)*cos(e)])
FLEX=.6   # the left blade is one bone with the forearm: old wrist keys flex the elbow instead
class Arm:
    """Shoulder swing, humeral twist and elbow flexion, authored as two aim directions."""
    def __init__(k,s):
        k.s=s;k.u0=unit(AT[f'elbow{s}']-AT[f'arm{s}']);k.f0=unit(AT[f'hand{s}']-AT[f'elbow{s}']);k.n0=unit(np.cross(k.u0,k.f0));k.bend0=np.arccos(k.u0@k.f0)
    def keys(k,rows):
        # rows: t, upper(az,el), fore(az,el), wrist hinge, wrist twist, optional humeral twist.
        # A nearly straight arm has no elbow plane, so those keys state the twist.
        T,U,S,last=[],[],[],0.
        for t,ua,ue,fa,fe,h,tw,*fix in rows:
            u,f=direction(k.s,ua,ue),direction(k.s,fa,fe);b=np.arccos(np.clip(u@f,-1,1));n=swing(k.u0,u)@k.n0
            if fix:last=fix[0]
            elif b>.2:m=unit(np.cross(u,f));a=np.arctan2(np.cross(n,m)@u,n@m);last=a+2*pi*round((last-a)/(2*pi))
            T.append(t);U.append(u);S.append((last,b,h,tw))
        k.T,k.U,k.S=T,U,S
    def sample(k,t,lag):
        k.u=pchip(k.T,k.U,t);k.v=np.c_[pchip(k.T,[r[:2] for r in k.S],t-lag),pchip(k.T,[r[2:] for r in k.S],t-2*lag)]
    def solve(k,i,Rc):
        u=unit(k.u[i]);tw,b,h,ht=k.v[i];b=max(.06,b+FLEX*h) if k.s>0 else b;Wa=about(u,tw)@swing(k.u0,u);n=Wa@k.n0;We=about(n,b-k.bend0)@Wa
        if k.s>0:over=np.sign(ht)*max(0,abs(ht)-1.05);return Rc@Wa,Rc@We@about(k.f0,over) if over else Rc@We,Rc@We@about(k.f0,ht)
        Wh=We@about(k.n0,h)@about(k.f0,ht);return Rc@Wa,Rc@We,Rc@Wh
class Leg:
    def __init__(k,s):
        k.s=s;k.A=AT[f'shin{s}']-AT[f'thigh{s}'];k.B=AT[f'paw{s}']-AT[f'shin{s}'];k.a,k.b=np.linalg.norm(k.A),np.linalg.norm(k.B);k.n0=unit(np.cross(k.A,k.B));k.ball=REST[ID[f'toe{s}']];k.off=AT[f'paw{s}']-k.ball;k.miss=0
    def solve(k,hip,ball,pitch,yaw,flat,pole):
        Rf=ry(yaw)@rx(pitch);ank=ball+(0,k.ball[1],0)+Rf@k.off;d=ank-hip;L=np.linalg.norm(d);lim=k.a+k.b-.02;k.miss=max(k.miss,L-lim);e=d/L;L=min(L,lim);x=(k.a**2-k.b**2+L*L)/(2*L);p=unit(pole-e*(pole@e));knee=e*x+p*np.sqrt(max(0,k.a**2-x*x));n=np.cross(knee,e*L-knee)
        return frame(knee,n)@frame(k.A,k.n0).T,frame(e*L-knee,n)@frame(k.B,k.n0).T,Rf,ry(yaw)@rx(pitch*(1-flat))
class Spring:
    """Tip of a limb segment dragged through the air behind its driven direction."""
    def __init__(k,rest,hz,z,lim=.6):k.lim=lim;k.r=rest;k.l=np.linalg.norm(rest);k.k=(2*pi*hz)**2;k.c=2*z*2*pi*hz;k.p=None
    def step(k,piv,R,dt):
        goal=piv+R@k.r
        if k.p is None:k.p=goal.copy();k.v=np.zeros(3);k.q=piv.copy()
        vp=(piv-k.q)/dt;k.q=piv.copy();k.v+=((goal-k.p)*k.k-(k.v-vp)*k.c)*dt;k.p=k.p+k.v*dt;d=unit(k.p-piv);g=unit(goal-piv);an=np.arccos(np.clip(d@g,-1,1))
        if an>k.lim*.5:over=k.lim*.5*(1+np.tanh((an-k.lim*.5)/(k.lim*.5)));d=about(np.cross(g,d),over)@g
        new=piv+d*k.l;k.v+=(new-k.p)/dt*.5;k.p=new
        return swing(R@k.r,new-piv)@R
