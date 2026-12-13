"""Audit runtime poses against actual obstacles at the skin vertex level.

Run node scripts/hero/qa.mjs --measure ... first. No remote asset sources
or private animation tooling are needed. Units in the report are mm.
"""
import json
import sys
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from skin import ART, Skin

mesh = Skin()
names = json.loads((ART/'bones.json').read_text())
ids = np.array([mesh.id[n] for n in names])
assert np.array_equal(ids, mesh.joints)
sides = ['Left', 'Right']
digits = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']
parts = {n: mesh.where(n) for n in ['Head','Spine','Hips','Braid']}
for prefix in sides:
    for label in ['Hand','Foot','Leg','UpLeg','Arm','ForeArm'] + ['Hand'+d for d in digits]:
        parts[prefix + label] = mesh.where(prefix + label)
    parts[prefix+'Foot'] |= mesh.where(prefix+'Toe')
    parts[prefix+'Knee'] = parts[prefix+'Leg'] | parts[prefix+'UpLeg']
parts['Body'] = parts['Spine'] | parts['Hips']
pairings = [('LeftFoot','RightFoot'),('LeftHand','RightHand'),('LeftLeg','RightLeg')]
for n in sides:
    pairings += [(n+'Hand', p) for p in ['Body','LeftKnee','RightKnee','Head']]
    pairings += [(n+'ForeArm','Head'),(n+'Foot','Body')]
deep = '--self' in sys.argv
def load(job):
    data = np.fromfile(ART/(job+'.bin'), dtype='<f4').reshape(-1,5+20*len(names)).astype(float)
    frames = data[:,5:].reshape(len(data),len(names),20)
    world = frames[:,:,:16].reshape(len(data),len(names),4,4).transpose(0,1,3,2)
    assert np.isfinite(data).all()
    return data[:,:5], world, frames[:,:,16:]

# Each vertex is a weighted sum of four bind-space points multiplied by
# the current world transforms. Precompute the constant sparse factors.
homogeneous = np.column_stack((mesh.position,np.ones(len(mesh.position))))
offsets = np.einsum('nkij,nj->nki',mesh.ibm[mesh.ji],homogeneous)*mesh.jw[...,None]
indices = mesh.ji[...,None]*4+np.arange(4)
lbs = csr_matrix((offsets.ravel(),indices.ravel(),np.arange(0,offsets.size+1,16)),
                 shape=(len(mesh.position),4*len(names)))
lbs.eliminate_zeros()

def deform(world):
    return lbs @ world.transpose(0,2,1)[:,:,:3].reshape(-1,3)

def describe(dist,p):
    return float(dist.min()),mesh.names[mesh.owner[dist.argmin()]],p[dist.argmin()].round(4).tolist()

def smooth(x):
    t = np.clip(x,0,1)
    return t*t*(3-2*t)

def metrics(job,u,t,root,p):
    x,y,z = p.T
    out = {}
    supports = []
    if job in ['hang','salmon','grapple','rope','ledge']:
        if job == 'rope':
            distance = np.hypot(x,z)-.022
        elif job == 'ledge':
            distance = np.maximum.reduce([.155-x,x-.25,y-1.72,1.676-y])
            distance = np.minimum(distance, .25-x)
        else:
            bar_z = .069*np.sin(np.pi*u) if job=='salmon' else 0
            distance = np.hypot(y-1.76,z-bar_z)-.024
        for i,n in enumerate(sides):
            if job not in ['rope','ledge'] or (u+i*.5)%1 <= .66:
                supports.append(n+'Hand')
                for d in digits if job!='ledge' else digits[:-1]:
                    holds = distance[parts[n+'Hand'+d]]
                    out['fingers'] = max(out.get('fingers',0),holds.min())
        out['body'] = distance[~(parts['LeftHand']|parts['RightHand'])].min()
    elif job == 'spider':
        distance = .5375 - np.abs(x)
        for i,n in enumerate(sides):
            if (u+i*.5)%1 <= .51: supports.append(n+'Hand')
            if (u+(1-i)*.5)%1 <= .61: supports.append(n+'Foot')
    elif job == 'wall':
        distance = .62-x
        out['handTap'] = distance[parts['RightHand']].min()
        for i,n in enumerate(sides):
            if (u+i*.5+.067)%1 <= .156: supports.append(n+'Foot')
    elif job in ['idle','slide','balance','run','jump','kick','fall','land']:
        distance = y
        if job in ['idle','slide']: supports.extend(['LeftFoot','RightFoot'])
        if job in ['balance','run']:
            stride = 4.0784 if job=='run' else 3.2996
            for i,n in enumerate(sides):
                if (u+i*.5+.293/stride)%1 <= .732/stride: supports.append(n+'Foot')
        if job=='slide':
            out['handHeight'] = y[parts['RightHand']].min()
            out['headroom'] = 1.15-y.max()
            out['seatHeight'] = y[parts['Hips']].min()
    elif job=='vault':
        slab = np.maximum(y-.73,np.abs(z)-.23)
        out['hurdle'] = slab.min()
        distance = np.minimum(y,slab)
    elif job in ['climb','mantle','buzzer']:
        s = -z
        if job=='mantle':
            wall = np.minimum(np.maximum(-s,y+.09), np.maximum(.071-s,y))
            rail = np.hypot(s+.051,y+.028)-.041
        else:
            face = np.minimum(np.maximum(3.05-s,y-4.16), np.maximum(3.121-s,y-4.25))
            wall = np.where(s<=0,y,np.where(y<3.05,3.05-np.hypot(3.05-y,s),face))
            rail = np.hypot(s-2.999,y-4.222)-.041
        distance = np.minimum(wall,rail)
        out['wall'] = wall.min()
        out['rail'] = rail.min()
        real = 1.1 + 4.1*u if job=='climb' else 2.62+2.58*u
        if job!='buzzer' and 2.672<=real<=3.81: supports.extend(['LeftHand','RightHand'])
        if job=='buzzer':
            r = np.hypot(x-.2,s-4.935)
            h = 5.275 - .035*smooth((t-.35)/.05)*(1-smooth((t-.51)/.10))
            cap = h-.058+.058*np.sqrt(np.maximum(0,1-(r/.139)**2))
            button = np.maximum(y-cap,r-.139)
            out['button'] = button.min()
            if .35-1.e-6<=t<=.48:
                out['strike'] = button[parts['RightHand']].min()
            distance = np.minimum(distance,button)
    else:
        raise ValueError(job)
    for part in supports:
        out[part] = distance[parts[part]].min()
    return distance,out

def audit(job):
    keys,world,local=load(job)
    q = local/np.maximum(np.linalg.norm(local,axis=-1,keepdims=True),1.e-8)
    steps = 2*np.rad2deg(np.arccos(np.clip(abs(np.einsum('nij,nij->ni',q[1:],q[:-1])),-1,1)))
    ii,jj=np.unravel_index(np.argmax(steps),steps.shape)
    angular = steps[ii,jj]*((len(keys)-1)/(60*keys[-1,1]))
    report = dict(samples=len(keys),seconds=round(float(keys[-1,1]),3),max_angular_speed_deg_per_60hz=round(angular,3),peak_joint=names[jj],peak_phase=round(float(keys[ii,0]),4))
    records = []
    worst = (100.,'none',0.,[])
    nearest = (100.,'none',0.)
    for k,(u,t,x,y,s) in enumerate(keys):
        p = deform(world[k])
        d,values = metrics(job,u,t,(x,y,s),p)
        if d.min()<worst[0]:
            dist,part,pos = describe(d,p)
            worst = (dist,part,u,pos)
        values['minimum'] = d.min()
        if deep and k%3==0:
            for a,b in pairings:
                first=p[parts[a]];second=p[parts[b]]
                if np.any(np.minimum(first.max(0),second.max(0))-np.maximum(first.min(0),second.min(0))<-.04): continue
                gap=cKDTree(first).query(second,distance_upper_bound=.06)[0].min()
                if gap<nearest[0]:nearest=(gap,a+' vs '+b,u)
        records.append(values)
    report['min_mm']=round(worst[0]*1000,3)
    report['part']=worst[1]
    report['phase']=round(worst[2],4)
    if deep and nearest[1]!='none':
        report['self']=dict(gap=round(nearest[0]*1000,3),pair=nearest[1],phase=round(nearest[2],4))
    for label in sorted({k for r in records for k in r}):
        rows=np.array([(u,v[label]) for (u,*_),v in zip(keys,records) if label in v])
        report[label]=[round(1000*rows[:,1].min(),3),round(1000*rows[:,1].max(),3),
                       round(rows[rows[:,1].argmax(),0],4)]
    print(job, json.dumps(report,separators=(',',':')),flush=True)
    (ART/(job+'.json')).write_text(json.dumps(report,indent=2)+'\n')
    return report

if __name__ == '__main__':
    jobs=[arg for arg in sys.argv[1:] if not arg.startswith('--')] or [f.stem for f in ART.glob('*.bin') if not f.stem.startswith('race')]
    list(ThreadPoolExecutor(min(4,os.cpu_count() or 1)).map(audit,jobs))
