"""Braid clearance and lag report for the six joints of the supplied mesh.
This sampled vertex test detects close encounters. It is not a continuous
collision test. Pass numbers from the raceX-data.json capture files.
"""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys
import numpy as np
from scipy.spatial import cKDTree
from course import race
from verify import ART, deform, names, mesh

def audit(n):
    data,root,world,_=race(n)
    braid=mesh.where('Braid_03','Braid_04','Braid_05','Braid_06')
    body=mesh.where('Spine','Hips','LeftUpLeg','RightUpLeg','LeftArm','RightArm','LeftForeArm','RightForeArm')
    # Avoid considering the hood at the hair socket a collision.
    counts=defaultdict(list)
    active=0
    observed=0
    low=[]
    for i,f in enumerate(data['frames']):
        if i%2:continue
        pos=deform(world[i])
        locks=pos[braid]
        bounding=(np.all(pos>=locks.min(axis=0)-.083,axis=1)&np.all(pos<=locks.max(axis=0)+.083,axis=1))&body
        observed+=1
        if not bounding.any():continue
        dist,point=cKDTree(pos[bounding]).query(locks)
        d=dist.argmin()
        joint=mesh.names[mesh.owner[bounding][point[d]]]
        strand=mesh.names[mesh.owner[braid][d]]
        counts[f['action']].append((round(float(dist[d]*1000),3),i,strand,joint))
        if dist[d]<.0035:
            active+=1
            low.append((i,f['action'],round(float(dist[d]*1000),3),strand,joint))
    tail=world[:,names.index('Braid_06'),:3,3]
    speed=np.linalg.norm(np.diff(tail,axis=0),axis=-1)/data['dt']
    width=world[:,names.index('Braid_06'),:3,3]-world[:,names.index('Braid_01'),:3,3]
    yaw=np.array([a['yaw'] for a in data['frames']])
    wave=width[:,0]*np.cos(yaw)-width[:,2]*np.sin(yaw)
    return dict(job=n,observations=observed,near=active,minima={k:min(v) for k,v in counts.items()},
        swing_mm=round(float(np.max(abs(wave)))*1000),speed=round(float(speed.max()),3),frame=int(speed.argmax()+1),contacts=low)

if __name__=='__main__':
    jobs=[int(n) for n in sys.argv[2:]]
    results=list(ThreadPoolExecutor(min(5,len(jobs))).map(audit,jobs))
    dest=ART/('hair-'+sys.argv[1]+'.json')
    dest.write_text(json.dumps(results,indent=2)+'\n')
    for r in results:
        print(r['job'],r['near'],'near in',r['observations'],'poses','max swing',r['swing_mm'],'mm',
              r['speed'],'m/s at',r['frame'],{name:m for name,m in r['minima'].items() if m[0]<10})
