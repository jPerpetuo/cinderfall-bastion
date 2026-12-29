"""Read the shipped surfaces out of bestiary.js, so clips and weights always match the pack."""
import base64,functools,hashlib,json,os
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(HERE);KEY='export const bestiary='
_t=open(os.path.join(ROOT,'bestiary.js'),encoding='utf8').read();PACK=json.loads(_t[_t.index(KEY)+len(KEY):].strip().rstrip(';'));reaper=PACK['reaper']
OLD=[b[0] for b in reaper['bones']];AT={b[0]:np.array(b[2:],float)/1000 for b in reaper['bones']}
# Ties motion.js to one export: positions, influences and triangles of the four surfaces.
digest=lambda body:hashlib.sha256(''.join(s[0]+s[3]+s[4] for s in body['skins']).encode()).hexdigest()[:16]
SOURCE=digest(reaper)
class surface_:
    def __init__(g,level,body=reaper):
        raw=[np.frombuffer(base64.b64decode(b),t) for b,t in zip(body['skins'][level],('<i2','u1','<u2','u1','<u2'))]
        g.P=raw[0].reshape(-1,3)/8000.;g.I=raw[4].reshape(-1,3).astype(int);k=raw[3].reshape(-1,3).astype(int);w=k[:,2]/255.;g.J=k[:,:2];g.W=np.stack([1-w,w],1)
        # The atlas keeps bone in the lower right quadrant.
        uv=raw[2].reshape(-1,2)/65535.;g.bone=(uv[:,0]>=.5)&(uv[:,1]<.5)
surface=functools.lru_cache(None)(surface_)
class load:
    """Bones, source digest and surfaces of any species in the pack."""
    def __init__(k,kind):k.data=PACK[kind];k.bones=k.data['bones'];k.source=digest(k.data);k.surface=functools.lru_cache(None)(lambda level:surface_(level,k.data))
