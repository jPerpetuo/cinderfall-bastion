"""Read the shipped Reaper surfaces out of bestiary.js, so clips and weights always match the pack."""
import base64,functools,hashlib,json,os
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(HERE);KEY='export const bestiary='
_t=open(os.path.join(ROOT,'bestiary.js'),encoding='utf8').read();reaper=json.loads(_t[_t.index(KEY)+len(KEY):].strip().rstrip(';'))['reaper']
OLD=[b[0] for b in reaper['bones']];AT={b[0]:np.array(b[2:],float)/1000 for b in reaper['bones']}
# Ties motion.js to one export: positions, influences and triangles of the four surfaces.
SOURCE=hashlib.sha256(''.join(s[0]+s[3]+s[4] for s in reaper['skins']).encode()).hexdigest()[:16]
class surface_:
    def __init__(g,level):
        raw=[np.frombuffer(base64.b64decode(b),t) for b,t in zip(reaper['skins'][level],('<i2','u1','<u2','u1','<u2'))]
        g.P=raw[0].reshape(-1,3)/8000.;g.I=raw[4].reshape(-1,3).astype(int);k=raw[3].reshape(-1,3).astype(int);w=k[:,2]/255.;g.J=k[:,:2];g.W=np.stack([1-w,w],1)
        # The atlas keeps bone in the lower right quadrant.
        uv=raw[2].reshape(-1,2)/65535.;g.bone=(uv[:,0]>=.5)&(uv[:,1]<.5)
surface=functools.lru_cache(None)(surface_)
