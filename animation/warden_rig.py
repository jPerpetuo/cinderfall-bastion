"""Skeleton, limb solvers and baker for the Warden. Conventions follow rig.py: radians, model metres,
game axes with +X creature left, +Y up, +Z forward. The legs are goat legs, so each one has three segments."""
import numpy as np
from math import pi,radians
from mesh import load
from rig import about,direction,eul,frame,pchip,rx,ry,rz,Spring,swing,unit
BODY=load('titan');B=BODY.bones;NAMES=[b[0] for b in B];ID={n:i for i,n in enumerate(NAMES)}
PAR=[ID[b[1]] if b[1] else -1 for b in B];REST=np.array([b[2:] for b in B],float)/1000;AT={n:REST[i] for n,i in ID.items()}
SCALE=1.64;RATE=60;SUB=4;DT=1/RATE;A0=.30   # A0 is the lead-in before the action starts
GUN=unit(AT['barrel-1']-AT['elbow-1']);MUZZLE=1.28   # muzzle distance from the elbow along the bore
CLAW=np.array((-.02,-.55,-.03));BALL=.20;FLOOR=.05
TALL=REST[0][1]/1.27   # pelvis keys are written for a 1.27 m hip
def part(R,w):
    a=np.array([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]]);t=np.arccos(np.clip((np.trace(R)-1)/2,-1,1));return about(a,t*w) if t>1e-5 and np.linalg.norm(a)>1e-9 else np.eye(3)
class Arm:
    """Shoulder swing, humeral twist and elbow flexion from two aim directions."""
    def __init__(k,s):
        k.s=s;k.up=AT[f'elbow{s}']-AT[f'arm{s}'];k.fore=AT['hand1']-AT['elbow1'] if s>0 else GUN*MUZZLE;k.u0=unit(k.up);k.f0=unit(k.fore);k.n0=unit(np.cross(k.u0,k.f0));k.b0=np.arccos(k.u0@k.f0)
    def keys(k,rows,t,lag=.02):
        # rows: t, upper(az,el), fore(az,el), wrist hinge, forearm twist, optional humeral twist.
        # A nearly straight arm has no elbow plane, so its twist comes from the poses around it.
        T,U,S,W,last=[],[],[],[],0.
        for q,ua,ue,fa,fe,h,tw,*fix in rows:
            u,f=direction(k.s,ua,ue),direction(k.s,fa,fe);b=np.arccos(np.clip(u@f,-1,1));n=swing(k.u0,u)@k.n0
            if fix:last=fix[0];W.append((q,last))
            elif b>.55:m=unit(np.cross(u,f));a=np.arctan2(np.cross(n,m)@u,n@m);last=a+2*pi*round((last-a)/(2*pi));W.append((q,last))
            T.append(q);U.append(u);S.append((b,h,tw))
        k.u=pchip(T,U,t);k.v=np.c_[pchip([w[0] for w in W],[w[1:] for w in W],t-lag),pchip(T,[r[:1] for r in S],t-lag),pchip(T,[r[1:] for r in S],t-2*lag)];k.twist=W
    def solve(k,i,Rc):
        u=unit(k.u[i]);tw,b,h,ht=k.v[i];Wa=about(u,tw)@swing(k.u0,u);n=Wa@k.n0;We=about(n,max(.05,b)-k.b0)@Wa;We=We@about(k.f0,ht)
        return Rc@Wa,Rc@We,Rc@We@about(k.n0,h)
def reach(sh,Wa,We,ua,fa,goal):
    """Two-bone solve that puts the end of the forearm on a point and keeps the elbow side."""
    a,b=np.linalg.norm(ua),np.linalg.norm(fa);d=goal-sh;L=np.clip(np.linalg.norm(d),abs(a-b)+.02,a+b-.012);e=unit(d);k=Wa@ua;x=(a*a-b*b+L*L)/(2*L);p=unit(k-e*(k@e));el=e*x+p*np.sqrt(max(0,a*a-x*x));return swing(k,el)@Wa,swing(We@fa,e*L-el)@We
def above(elbow,We,q,floor):
    """Lift the forearm when the point q (from the elbow) would cross the floor."""
    need=.03*np.log1p(np.exp((floor-elbow[1]-q[1])/.03))
    if need<1e-3:return We
    L=np.linalg.norm(q);return about(np.cross(q,(0,1.,0)),np.arcsin(np.clip((q[1]+need)/L,-1,1))-np.arcsin(np.clip(q[1]/L,-1,1)))@We
def drag(old,new,most=radians(8)):
    """Turn a chain link toward its new pose at a limited rate."""
    R=new@old.T;a=np.arccos(np.clip((np.trace(R)-1)/2,-1,1));return new if a<=most else part(R,most/a)@old
class Leg:
    """Knee forward, hock back, hoof on the ground. The shank follows how far the leg is folded."""
    def __init__(k,s):
        p=AT[f'paw{s}'];k.s=s;k.A=AT[f'shin{s}']-AT[f'thigh{s}'];k.B=AT[f'hock{s}']-AT[f'shin{s}'];k.C=AT[f'hock{s}']-p;k.a,k.b=np.linalg.norm(k.A),np.linalg.norm(k.B)
        k.n0=unit(np.cross(k.A,k.B));k.off=p-np.array((p[0],0,BALL));k.d0=np.linalg.norm(AT[f'thigh{s}']-p);k.miss=0
    def solve(k,hip,ball,pitch,yaw,pole):
        Rf=ry(yaw)@rx(pitch);ank=ball+Rf@k.off;r=.72*np.tanh((np.linalg.norm(hip-ank)-k.d0)/.30)+.42*pitch;lim=k.a+k.b-.012
        for n in range(9):
            Rh=ry(yaw)@rx(r);d=ank+Rh@k.C-hip;L=np.linalg.norm(d)
            if L<lim:break
            r+=.09
        k.miss=max(0,L-lim);e=d/L;L=min(L,lim);x=(k.a**2-k.b**2+L*L)/(2*L);p=unit(pole-e*(pole@e));knee=e*x+p*np.sqrt(max(0,k.a**2-x*x));m=np.cross(knee,e*L-knee)
        return frame(knee,m)@frame(k.A,k.n0).T,frame(e*L-knee,m)@frame(k.B,k.n0).T,Rh,Rf
def bake(name,frames,ch,travel=None,rise=None,loop=False,lying=False,report=True):
    """Channels are functions of the sampled times. Returns world rotations, pelvis path, glow and the muzzle path.
    Feet live in the world, so travel (forward) and rise (up) of the root are added to the body only."""
    n=frames*SUB;t=np.arange(n)*DT/SUB;warm=(frames if loop else int(.7*RATE))*SUB;get=lambda k,d=0.:ch[k](t-d) if k in ch else None
    z=travel(t) if travel else 0*t;y=rise(t) if rise else 0*t;up=ch['raise'](t) if 'raise' in ch else 0*t
    hip,hr=get('hip')*(1,TALL,1),get('hipr');sp=[get('spine',d) for d in (.012,.034,.060)];sh=(.30,.36,.34);hd=get('head',.035);jw=get('jaw',.02);cl=get('claw');gl=get('glow');grip=get('grip');tw=get('hiptw');hw=get('headtw')
    clav={s:get(f'clav{s}',.035) for s in (-1,1)};arm={s:Arm(s) for s in (-1,1)};leg={s:Leg(s) for s in (-1,1)};foot={s:get(f'foot{s}') for s in (-1,1)};world={s:get(f'world{s}') for s in (-1,1)}
    for s in (-1,1):arm[s].keys(ch[f'arm{s}'],ch['armtime'](t) if 'armtime' in ch else t)
    links=[Spring(np.array((0,-.165,-.02)),2.6,.20,1.5),Spring(np.array((0,-.22,-.02)),2.0,.16,1.7)];gut=Spring(np.array((0,-.24,.12)),3.1,.22,.32);sj=vj=0.;held_=[None,None]
    R=[np.eye(3)]*len(B);P=np.zeros((len(B),3));out=np.zeros((frames,len(B),3,3));pel=np.zeros((frames,3));mouth=np.zeros((frames,6));short={};D=DT/SUB;feet=np.zeros((frames,2,3));world_=np.zeros((frames,len(B),3))
    for i in range(-warm,n):
        k=i%n if loop else max(0,i);root=np.array((0,y[k],z[k]+(i//n)*(travel(np.array([n*D]))[0]-z[0]) if loop and travel else z[k]));sway=np.array((0,up[k],0))
        R[0]=eul(hr[k]) if tw is None else eul(hr[k])@ry(tw[k,0]);P[0]=root+sway+hip[k]
        def put(nm,W):b=ID[nm];p=PAR[b];P[b]=P[p]+R[p]@(REST[b]-REST[p]);R[b]=W
        for nm,c,f in zip(('spine1','spine2','chest'),sp,sh):put(nm,R[PAR[ID[nm]]]@eul(c[k]*f))
        Rc=R[ID['chest']];put('heart',Rc);H=eul(hd[k]) if hw is None else eul(hd[k])@ry(hw[k,0]);put('neck',Rc@part(Rc.T@H,.5));put('skull',H);dj=(jw[k,0]-sj)*700-vj*26;vj+=dj*D;sj+=vj*D;put('jaw',H@rx(sj))
        put('viscera',R[1]);v=ID['viscera'];R[v]=gut.step(P[v],R[1],D)
        held=None
        for s in (-1,1):
            e,pr=clav[s][k];put(f'clav{s}',Rc@rz(s*e)@ry(-s*pr));Wa,We,Wh=arm[s].solve(k,Rc if world[s] is None else Rc@part(Rc.T,world[s][k,0]));a_,b_=ID[f'arm{s}'],ID[f'elbow{s}'];p=PAR[a_];S=P[p]+R[p]@(REST[a_]-REST[p]);off=REST[b_]-REST[a_];roll=We.T@Wh
            if lying:
                q=Wa@off;need=.03*np.log1p(np.exp((.15-S[1]-q[1])/.03));L=np.linalg.norm(q)
                if need>1e-3:G=about(np.cross(q,(0,1.,0)),np.arcsin(np.clip((q[1]+need)/L,-1,1))-np.arcsin(np.clip(q[1]/L,-1,1)));Wa,We=G@Wa,G@We
            if s>0 and grip is not None and grip[k,0]>0:
                fa=arm[1].fore;w=S+Wa@off+We@fa;goal=held+(0,-.05,0);Wa,We=reach(S,Wa,We,off,fa,w+(goal-w)*grip[k,0])
            E=S+Wa@off;fl=FLOOR if not lying else .09
            if s>0:We=above(E,We,We@arm[1].fore+We@roll@CLAW,fl)
            else:We=above(E,We,We@(GUN*MUZZLE),fl+.12)
            put(f'arm{s}',Wa);put(f'elbow{s}',We)
            if s<0:put('hand-1',We);put('barrel-1',We);held=E+We@(GUN*.60)
            else:
                Wh=We@roll;c=cl[k,0];put('hand1',Wh);put('claws1',Wh@rx(c));put('tips1',Wh@rx(1.9*c+.12));put('thumb1',Wh@rx(.8*c)@rz(-.35*c))
                for j,nm in enumerate(('link1','link2')):b=ID[nm];p=PAR[b];P[b]=P[p]+R[p]@(REST[b]-REST[p]);R[b]=links[j].step(P[b],swing(Wh@np.array((0,-1.,0)),np.array((0,-1.,0)))@Wh if j==0 else R[b-1],D);local=R[p].T@R[b];held_[j]=local if i==-warm else drag(held_[j],local);R[b]=R[p]@held_[j]
        for s in (-1,1):
            x,fy,fz,pi_,yw=foot[s][k][:5];put(f'thigh{s}',R[0]);T=ID[f'thigh{s}'];pole=ry(.5*hr[k,1]+.6*yw)@np.array((s*.26,.10,1.));base=(i//n)*(travel(np.array([n*D]))[0]-z[0]) if loop and travel else 0
            a,b,c,d=leg[s].solve(P[T],np.array((x,fy,fz+base)),pi_,yw,pole);R[T]=a;put(f'shin{s}',b);put(f'hock{s}',c);put(f'paw{s}',d)
            if leg[s].miss>.004 and i>=0:short.setdefault(s,{})[i//SUB]=leg[s].miss
        if i>=0 and i%SUB==0:
            f=i//SUB;out[f]=R;pel[f]=P[0]-root;e=P[ID['elbow-1']]-root;g=R[ID['elbow-1']]@GUN;mouth[f]=[*(e+g*MUZZLE),*g];feet[f]=[P[ID[f'paw{s}']]-root for s in (-1,1)];world_[f]=P-root
    if report:print(name.ljust(9),frames,'frames',{('right' if s<0 else 'left'):'%d frames, %.0f mm short'%(len(d),1000*max(d.values())) for s,d in short.items()} or 'legs reach',flush=True)
    return dict(R=out,hips=pel,glow=gl[::SUB,0] if gl is not None else np.ones(frames),muzzle=mouth,points=world_,travel=z[::SUB],rise=y[::SUB])
def skinned(clip,f,skin):
    """Vertices of one frame relative to the root."""
    M=clip['R'][f];Q=clip['points'][f]
    return sum(skin.W[:,j,None]*(np.einsum('vij,vj->vi',M[skin.J[:,j]],skin.P-REST[skin.J[:,j]])+Q[skin.J[:,j]]) for j in range(2))
