"""Score real surface positions and motion during the post-buzzer heart.
First run 'node scripts/hero/qa.mjs --measure finish'. Distances in mm.
"""
import json
from scipy.spatial import cKDTree
import numpy as np
from verify import ART, names, deform, load, parts

root, matrices, local=load('finish')
poses=len(root)
dt=root[-1,1]/(poses-1)
q=local/np.linalg.norm(local,axis=-1,keepdims=True)
arc=np.abs(np.einsum('ijk,ijk->ij',q[1:],q[:-1]))
angles=np.rad2deg(2*np.arccos(np.clip(arc,0,1)))
peak=np.unravel_index(angles.argmax(),angles.shape)
record={'count':poses,'rate':round(1/dt),'peakDegrees':float(angles.max()), 'peakBone':names[peak[1]], 'tick':int(peak[0])}
rows=[]
pairs=[('Index','Index'),('Thumb','Thumb'),('','')]
for i,m in enumerate(matrices):
    p=deform(m)*1000
    def gap(a,b):
        return cKDTree(p[parts[a]]).query(p[parts[b]])[0].min()
    tips=[gap('LeftHand'+a,'RightHand'+b) for a,b in pairs]
    rows.append([*tips, min(gap(n+'Hand','Head') for n in ('Left','Right')),
                 min(gap(n+'Hand','Body') for n in ('Left','Right')),
                 p[parts['LeftFoot']|parts['RightFoot'],1].min()-root[i,3]*1000])
data=np.array(rows)
for j,key in enumerate(['index','thumb','both','head','body','sole']):
    a=data[:,j]
    held=a[root[:,1]>=1.04]
    record[key]={'min':round(float(a.min()),4),'tick':int(a.argmin()),
                 'heldMax':round(float(held.max()),4),'heldMin':round(float(held.min()),4)}
print(record)
(ART/'heart.json').write_text(json.dumps(record,indent=2))
assert record['head']['min']>8 and record['body']['min']>7
assert record['peakDegrees']<16
assert record['both']['min']>.05
assert record['sole']['min']>-.35
assert max(record[k]['heldMax'] for k in ('index','thumb'))<2
