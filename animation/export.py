"""Bake the Reaper and Warden clips and write motion.js. Needs Python 3 with numpy.
python animation/export.py [--study dir]   The option also keeps the raw matrices for inspection."""
import base64,importlib,json,os,sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from mesh import ROOT,SOURCE,surface
from rig import B,ID,NAMES,PAR,REST,weights
UNIT=8000.;RATE=60
# Clip in the pack: module, function, lead-in before the action, settle time, marks in seconds after the action starts.
CLIPS={
 'run':('clips_ground','run',0,None,{'left':0,'right':.5}),
 'idle':('clips_action','idle',0,None,{}),
 'sweep':('clips_ground','sweep',.30,1.45,{'hits':[.50,.866]}),
 'guard':('clips_action','block',.30,1.70,{'open':1.11}),
 'charge':('clips_heavy','charge',.30,2.25,{'dash':[.72,1.23],'steps':[.81,.92,1.04,1.18],'brake':1.16}),
 'leap':('clips_heavy','leap',.30,2.35,{'takeoff':.31,'land':.90,'planted':[.94,1.55]}),
 'volley':('clips_action','volley',.30,1.62,{'shots':[.65,.862]}),
 'cutRise':('clips_cut','cut_rise',.30,1.55,{'release':.65}),
 'cutBack':('clips_cut','cut_back',.30,1.55,{'release':.65}),
 'cutDiagonal':('clips_cut','cut_diagonal',.30,1.55,{'release':.65}),
 'stagger':('clips_ground','stagger',.30,1.14,{}),
 'death':('clips_heavy','death',.30,None,{'knees':.60,'chest':1.12})}
# The Warden: clip, lead-in, settle time and marks. Its walk fills the slot the engine calls run.
WARDEN={
 'run':('walk',0,None,{'left':0,'right':.5}),
 'idle':('idle',0,None,{}),
 'sweep':('sweep',.30,1.90,{'hits':[.62,1.075]}),
 'slam':('slam',.30,2.60,{'hit':1.12}),
 'charge':('charge',.30,2.50,{'dash':[.723,1.234],'steps':[.78,.91,1.04,1.17],'brake':1.19}),
 'leap':('leap',.30,2.75,{'takeoff':.311,'land':.90,'planted':[.94,1.62]}),
 'volley':('volley',.30,2.15,{'shots':[1.0]}),
 'barrage':('barrage',.30,2.70,{'shots':[1.0,1.55]}),
 'stagger':('stagger',.30,1.36,{}),
 'death':('death',.30,None,{'knees':.72,'chest':1.74})}
def bake_warden(k):
    import warden_clips
    return k,warden_clips.CLIPS[WARDEN[k][0]]()
def bake_one(k):
    mod=importlib.import_module(CLIPS[k][0]);m,info,_=getattr(mod,CLIPS[k][1])()
    home=importlib.import_module('clips_cut' if k.startswith('cut') else 'clips_action');return k,m,info,getattr(home,'SHOTS',{}).get(CLIPS[k][1],[])
def quats(R):
    """Unit quaternions x,y,z,w. The dominant eigenvector stays exact for any angle."""
    K=np.empty(R.shape[:-2]+(4,4));a=R
    for i in range(3):K[...,i,i]=2*a[...,i,i]-np.trace(a,axis1=-2,axis2=-1)
    K[...,3,3]=np.trace(a,axis1=-2,axis2=-1)
    for i,j in ((0,1),(0,2),(1,2)):K[...,i,j]=K[...,j,i]=a[...,i,j]+a[...,j,i]
    for i,(p,q) in enumerate(((2,1),(0,2),(1,0))):K[...,i,3]=K[...,3,i]=a[...,p,q]-a[...,q,p]
    return np.linalg.eigh(K)[1][...,:,-1]
def local(m,info):
    """World skin matrices to local rotations plus the pelvis relative to the root."""
    R=m[...,:3].astype(float);P=np.einsum('fij,j->fi',R[:,0],REST[0])+m[:,0,:,3];P[:,1]-=[r[3] for r in info];P[:,2]-=[r[0] for r in info]
    q=quats(np.stack([R[:,b] if PAR[b]<0 else np.einsum('fji,fjk->fik',R[:,PAR[b]],R[:,b]) for b in range(len(B))],1))
    q[0]*=np.where(q[0,:,3:]<0,-1,1)
    for f in range(1,len(q)):q[f]*=np.where((q[f]*q[f-1]).sum(-1,keepdims=True)<0,-1,1)
    return q,P,np.array([r[4] for r in info])
def warden_pack(baked):
    import warden_rig as W,warden_clips as C
    clips={}
    for k,c in baked:
        _,lead,end,marks=WARDEN[k];R=c['R'];q=quats(np.stack([R[:,b] if W.PAR[b]<0 else np.einsum('fji,fjk->fik',R[:,W.PAR[b]],R[:,b]) for b in range(len(W.B))],1))
        q[0]*=np.where(q[0,:,3:]<0,-1,1)
        for f in range(1,len(q)):q[f]*=np.where((q[f]*q[f-1]).sum(-1,keepdims=True)<0,-1,1)
        d={'loop':end is None and k!='death'}
        if k=='run':d['distance']=round(2*C.STEP*W.SCALE,4)
        assert np.abs(c['hips']).max()<4 and c['glow'].max()<4
        d.update(frames=len(q),lead=lead,end=end if end else round(len(q)/RATE-lead,4),marks=marks)
        if np.abs(c['rise']).max()+np.abs(c['travel']).max()>1e-6 and k!='run':d['travel']=b64(np.rint(np.stack([c['rise'],c['travel']],1)*2000).astype('<i2'))
        d['data']=b64(np.rint(np.concatenate([q.reshape(len(q),-1)*32767,c['hips']*UNIT,c['glow'][:,None]*UNIT],1)).astype('<i2'));clips[k]=d
    r3=lambda v:[round(1000*float(x),3) for x in v]
    return {'source':W.BODY.source,'rate':RATE,'unit':1/UNIT,'scale':W.SCALE,'bones':[[n,W.NAMES[W.PAR[i]] if W.PAR[i]>=0 else None,*r3(W.REST[i])] for i,n in enumerate(W.NAMES)],
        'sockets':{'muzzle':['elbow-1',*[round(float(v),4) for v in W.GUN*W.MUZZLE]],'bore':[round(float(v),4) for v in W.GUN]},'clips':clips}
def stride(q,P,g,cycle,n=48):
    """One gait cycle, resampled so the last frame wraps onto the first."""
    t=(cycle+cycle*np.arange(n)/n)*RATE;i=t.astype(int);u=(t-i)[:,None];a,b=q[i],q[i+1];d=np.clip((a*b).sum(-1),-1,1);w=np.arccos(d)[...,None];s=np.sin(w);u_=u[...,None]
    r=np.where(s<1e-5,a,(np.sin((1-u_)*w)*a+np.sin(u_*w)*b)/np.maximum(s,1e-9));return r/np.linalg.norm(r,axis=-1,keepdims=True),P[i]*(1-u)+P[i+1]*u,np.interp(t,np.arange(len(g)),g)
b64=lambda a:base64.b64encode(a.tobytes()).decode()
def skin(level):
    # Largest remainder rounding keeps every vertex at exactly 255.
    j,w=weights(level);w=w*255;k=np.floor(w).astype(int);need=255-k.sum(1);o=np.argsort(-(w-k),axis=1);k+=np.take_along_axis((np.arange(4)[None]<need[:,None]).astype(int),np.argsort(o,axis=1),1);j=np.where(k>0,j,0)
    assert (k.sum(1)==255).all() and j.max()<len(B);return b64(np.concatenate([j,k],1).astype('u1'))
if __name__=='__main__':
    keep=sys.argv[sys.argv.index('--study')+1] if '--study' in sys.argv else None
    with ProcessPoolExecutor(min(6,os.cpu_count() or 1)) as pool:
        skins=pool.map(skin,range(4));heavy=pool.map(bake_warden,WARDEN);baked=list(pool.map(bake_one,CLIPS));skins=list(skins);heavy=list(heavy)
    from bake_clip import EDGE,MUZZLE
    from clips_ground import CYC,ROOT as TRAVEL,STEP
    clips={}
    for k,m,info,shots in baked:
        _,fn,lead,end,marks=CLIPS[k];q,P,g=local(m,info);c={'loop':end is None and k!='death'}
        if k=='run':q,P,g=stride(q,P,g,CYC);c['distance']=2*STEP
        assert np.abs(P).max()<4 and g.max()<4
        row=np.concatenate([q.reshape(len(q),-1)*32767,P*UNIT,g[:,None]*UNIT],1);c.update(frames=len(q),lead=lead,end=end if end else round(len(q)/RATE-lead,4),marks=marks)
        if k.startswith('cut'):s=shots[0];c['arc']={'from':[round(v,3) for v in s[1:4]],'axis':[round(v,3) for v in s[7:10]],'length':2.83,'speed':14}
        if fn in TRAVEL:r=TRAVEL[fn];z=np.array(r['z']);c['travel']=b64(np.rint(np.stack([np.array(r.get('y',0*z)),z],1)*2000).astype('<i2'))
        c['data']=b64(np.rint(row).astype('<i2'));clips[k]=c
        if keep:os.makedirs(keep,exist_ok=True);m.tofile(os.path.join(keep,k+'.mat'))
    socket=lambda bone,p:[bone,*[round(float(v),4) for v in p]]
    tip=EDGE[1][0]
    pack={'reaper':{'source':SOURCE,'rate':RATE,'unit':1/UNIT,'bones':[[n,NAMES[PAR[i]] if PAR[i]>=0 else None,*[round(1000*float(v),3) for v in REST[i]]] for i,n in enumerate(NAMES)],
        'sockets':{'muzzle':socket('elbow-1',MUZZLE-REST[ID['elbow-1']]),'bladeMid':socket('hand1',tip*.45),'bladeTip':socket('hand1',tip)},'skins':skins,'clips':clips},'titan':warden_pack(heavy)}
    text='// Generated by animation/export.py from bestiary.js. Do not edit by hand.\nexport const motion='+json.dumps(pack,separators=(',',':'))+';\n'
    open(os.path.join(ROOT,'motion.js'),'w',encoding='utf8',newline='\n').write(text)
    print('motion.js',len(text),'bytes');[print(' ',k,len(v['bones']),'bones,',sum(c['frames'] for c in v['clips'].values()),'frames,',len(v['clips']),'clips, source',v['source']) for k,v in pack.items()]
