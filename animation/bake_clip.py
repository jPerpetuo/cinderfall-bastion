"""Turn a dictionary of channels into skin matrices. Channels are functions of the sampled time array."""
from rig import *
SUB=4;DT=1/60
def edge(s):
    # Sample points along the claw or the right hand, relative to the wrist, for the floor guard.
    g=surface(0);j=g.J[:,0];q=g.P[(j==OLD.index('elbow1' if s>0 else 'claws-1'))&(g.P[:,1]<1.2)]
    return np.array([q[np.argmin(q@d)] for d in map(np.array,((0,1,0),(0,1,.5),(0,1,-.5),(.5,1,0),(-.5,1,0),(0,1,1.),(0,1,-1.)))])-REST[ID[f'hand{s}']]
EDGE={s:edge(s) for s in (-1,1)};FLOOR=.09;ENTRY=EDGE[1][0]*.70   # point of the blade that enters the ground
def part(R,w):
    # Fraction of a rotation.
    a=np.array([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]]);t=np.arccos(np.clip((np.trace(R)-1)/2,-1,1));return about(a,t*w) if t>1e-5 and np.linalg.norm(a)>1e-9 else np.eye(3)
def lift(shoulder,Wa,arm,low):
    # Keep an elbow above the floor while the body lies down.
    a=Wa@arm;y=shoulder[1]+a[1];need=.03*np.log1p(np.exp((low-y)/.03))
    if need<1e-3:return np.eye(3)
    L=np.linalg.norm(a);return about(np.cross(a,(0,1.,0)),np.arcsin(np.clip((a[1]+need)/L,-1,1))-np.arcsin(np.clip(a[1]/L,-1,1)))
def keep_above(elbow,We,Wh,fore,s=1,floor=FLOOR):
    """Lift forearm and blade together when the blade would cross the floor."""
    w=elbow+We@fore;q=w+(Wh@EDGE[s].T).T;k=np.argmin(q[:,1]);need=.03*np.log1p(np.exp((floor-q[k,1])/.03))
    if need<1e-3:return We,Wh
    a=q[k]-elbow;flat=np.hypot(a[0],a[2]);ax=np.cross(a,(0,1.,0));L=np.linalg.norm(a);now=np.arcsin(np.clip(a[1]/L,-1,1));goal=np.arcsin(np.clip((a[1]+need)/L,-1,1))
    if flat<1e-4:return We,Wh
    G=about(ax,goal-now);return G@We,G@Wh
def bake(name,frames,ch,rootz,report=True):
    # Optional channels: rooty, loop, world+-1 (arm keys in root space), lying (elbow guard), raise (extra pelvis height).
    n=frames*SUB;t=np.arange(n)*DT/SUB;warm=int(.8*60)*SUB;get=lambda k,d=0.:ch[k](t-d) if k in ch else None
    hip,hr=get('hip'),get('hipr');sp=[get('spine',d) for d in (.010,.028,.050)];sh=(.30,.36,.34);hd=get('head',.03);jaw=get('jaw',.02);tl=get('tail');rz_=rootz(t)
    clav={s:get(f'clav{s}',.035) for s in (-1,1)};arm={s:Arm(s) for s in (-1,1)};leg={s:Leg(s) for s in (-1,1)};foot={s:get(f'foot{s}') for s in (-1,1)};cl=get('claw');ry_=ch['rooty'](t) if 'rooty' in ch else 0*t;world={s:get(f'world{s}') for s in (-1,1)};lying=ch.get('lying');loop=ch.get('loop');up=ch['raise'](t) if 'raise' in ch else 0*t;hq,nq=get('hiptw'),get('headtw');ground=get('ground');tf=get('tailflat');pin={s:ch.get(f'pin{s}') for s in (-1,1)};pw={s:pin[s][1](t) if pin[s] else None for s in (-1,1)};held={}
    for s in (-1,1):arm[s].keys(ch[f'arm{s}']);arm[s].sample(ch['armtime'](t-.05) if 'armtime' in ch else t-.0,ch.get('lag',.016))
    seg=[(TAIL+[TIP])[i+1]-np.array(TAIL[i]) for i in range(len(TAIL))];spr=[Spring(np.array(r),4.6-.25*i,.62+.05*i,.62-.05*i) for i,r in enumerate(seg)];sc=Spring(REST[ID['claws-1']]-REST[ID['hand-1']]+np.array((0,-.3,.08)),7.,.38);sv=Spring(np.array((0,-.22,.05)),4.2,.25);sj=0.;vj=0.;ine=1-ch.get('inertia',1)
    out=np.zeros((frames,len(B),3,4),'f');info=[];muzzle=[];short={};gl=get('glow');R=[None]*len(B);P=np.zeros((len(B),3));contact=[]
    for i in range(-warm,n):
        k=i%n if loop else max(0,i);root=np.array((0,ry_[k]+up[k],rz_[k]));still=root*ine;R[0]=eul(hr[k]) if hq is None else eul(hr[k])@ry(hq[k,0]);P[0]=root+hip[k]
        def put(nm,W):b=ID[nm];p=PAR[b];P[b]=P[p]+R[p]@(REST[b]-REST[p]);R[b]=W
        for nm,c,f in zip(('spine1','spine2','chest'),sp,sh):put(nm,R[PAR[ID[nm]]]@eul(c[k]*f))
        Rc=R[ID['chest']];put('heart',Rc);H=eul(hd[k]) if nq is None else eul(hd[k])@ry(nq[k,0]);rel=Rc.T@H;ax=np.array([rel[2,1]-rel[1,2],rel[0,2]-rel[2,0],rel[1,0]-rel[0,1]]);an=np.arccos(np.clip((np.trace(rel)-1)/2,-1,1));half=about(ax,an*.45) if an>1e-5 else np.eye(3)
        put('neck',Rc@half);put('skull',H);dj=(jaw[k,0]-sj)*900-vj*32;vj+=dj*DT/SUB;sj+=vj*DT/SUB;put('jaw',H@rx(sj))
        put('viscera',R[1]);v=ID['viscera'];R[v]=sv.step(P[v]-still,R[1],DT/SUB)
        for s in (-1,1):
            e,pr=clav[s][k];put(f'clav{s}',Rc@rz(s*e)@ry(-s*pr));Wa,We,Wh=arm[s].solve(k,Rc if world[s] is None else Rc@part(Rc.T,world[s][k,0]));put(f'arm{s}',Wa)
            b=ID[f'elbow{s}'];a_=ID[f'arm{s}'];off=REST[b]-REST[a_];sh_=P[PAR[a_]]+R[PAR[a_]]@(REST[a_]-REST[PAR[a_]])
            if lying:G=lift(sh_,Wa,off,.13);Wa,We,Wh=G@Wa,G@We,G@Wh
            if s>0 or lying or world[s] is not None:We,Wh=keep_above(sh_+Wa@off,We,Wh,REST[ID[f'hand{s}']]-REST[b],s,(.15 if lying else FLOOR) if s<0 else FLOOR if ground is None else ground[k,0])
            if pin[s] and i>=0 and t[k]>=pin[s][0]:
                fa_=REST[ID[f'hand{s}']]-REST[b]+(ENTRY if s>0 else 0);w_=sh_+Wa@off+We@fa_;held.setdefault(s,(w_.copy(),Wh.copy()));u_=pw[s][k,0]
                if u_>0:roll=We.T@Wh;Wa,We=reach(sh_,Wa,We,off,fa_,w_+(held[s][0]-w_)*u_);Wh=We@roll if s>0 else Wh@part(Wh.T@held[s][1],u_)
            put(f'elbow{s}',We);put(f'hand{s}',Wh)
            put(f'claws{s}',Wh);c=ID[f'claws{s}']
            if s<0:R[c]=sc.step(P[c]-still,Wh@about(arm[s].n0,cl[k,0]),DT/SUB)
            x,y,z,pi_,yw,fl=foot[s][k];put(f'thigh{s}',R[0]);T=ID[f'thigh{s}'];pole=ry(.5*hr[k,1]+.5*yw)@np.array((s*.24,0,1.));m0_=leg[s].miss;leg[s].miss=0;a,b,c_,d=leg[s].solve(P[T],np.array((x,y,z)),pi_,yw,fl,pole)
            short.setdefault(s,{}).update({i//SUB:leg[s].miss} if leg[s].miss>.005 and i>=0 else {});leg[s].miss=max(m0_,leg[s].miss);R[T]=a;put(f'shin{s}',b);put(f'paw{s}',c_);put(f'toe{s}',d)
        for j in range(len(TAIL)):
            nm=f'tail{j+1}';b=ID[nm];p=PAR[b];P[b]=P[p]+R[p]@(REST[b]-REST[p]);base=R[p]@eul(tl[k]*(.32,.2,.16,.12,.08,.06,.06)[j])
            if tf is not None and tf[k,0]>0:f_=.10+.20*j;base=part(swing(base@seg[j],np.array((sin(f_),-.45 if j<2 else -.12 if j<4 else 0,-cos(f_)))),tf[k,0])@base
            R[b]=spr[j].step(P[b]-still,base,DT/SUB)
            if lying:
                a_=R[b]@seg[j];y_=P[b][1]+a_[1];n_=.02*np.log1p(np.exp((.075-y_)/.02))
                if n_>1e-3:l_=np.linalg.norm(a_);R[b]=about(np.cross(a_,(0,1.,0)),np.arcsin(np.clip((a_[1]+n_)/l_,-1,1))-np.arcsin(np.clip(a_[1]/l_,-1,1)))@R[b]
        if i>=0 and i%SUB==0:
            f=i//SUB
            for b in range(len(B)):out[f,b,:,:3]=R[b];out[f,b,:,3]=P[b]-R[b]@REST[b]
            info.append([float(rz_[k]),0,0,float(ry_[k]),float(gl[k,0]) if gl is not None else 1.]);muzzle.append(P[ID['hand-1']]+R[ID['elbow-1']]@(MUZZLE-REST[ID['hand-1']]));contact.append([P[ID[f'toe{s}']].copy() for s in (-1,1)])
    if report:print(name.ljust(12),frames,'frames | leg out of reach (m): right %.3f left %.3f'%(max(0,leg[-1].miss),max(0,leg[1].miss)),{('right' if s<0 else 'left'):{f:round(v,2) for f,v in d.items()} for s,d in short.items() if d} or '',flush=True)
    bake.muzzle=np.array(muzzle);return out,info,np.array(contact)
MUZZLE=np.array((-.71,1.345,.40))
def reach(sh,Wa,We,ua,fa,goal):
    """Two-bone solve that puts the wrist on a fixed point and keeps the elbow side."""
    a,b=np.linalg.norm(ua),np.linalg.norm(fa);d=goal-sh;L=min(np.linalg.norm(d),a+b-.01);e=unit(d);k=Wa@ua;x=(a*a-b*b+L*L)/(2*L);p=unit(k-e*(k@e));el=e*x+p*np.sqrt(max(0,a*a-x*x));return swing(k,el)@Wa,swing(We@fa,e*L-el)@We
