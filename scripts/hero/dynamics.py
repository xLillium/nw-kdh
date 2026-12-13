"""Locate frame jumps and large changes of joint velocity in real input runs.

The skin audit checks contacts. This companion check reports continuity,
including a window of world-space trajectories around a single frame.
"""
from pathlib import Path
import json
import sys
import numpy as np

art = Path(__file__).resolve().parents[2] / 'artifacts' / 'hero'
bones = json.loads((art/'bones.json').read_text())
joints = ['Hips','Head','LeftHand','RightHand','LeftFoot','RightFoot']

def analyze(id, probe=None, span=4):
    prefix = 'race'+str(id)
    d = json.loads((art/(prefix+'-data.json')).read_text())
    dt = d['dt']
    raw = np.fromfile(art/(prefix+'.bin'),dtype='<f4').reshape(-1,5+20*len(bones)).astype('float64')
    n = len(raw)
    root = raw[:,2:5]
    frames = d['frames']
    local = raw[:,5:].reshape(n,len(bones),20)
    pos = local[:,:,12:15] * np.array([1.,1.,-1.])
    q = local[:,:,16:].copy()
    q /= np.linalg.norm(q,axis=-1,keepdims=True)
    ang = np.zeros((n,len(bones)))
    ang[1:] = 2*np.rad2deg(np.arccos(np.clip(abs(np.einsum('ijk,ijk->ij',q[1:],q[:-1])),-1,1)))/dt/60
    vel = np.diff(pos,axis=0,prepend=pos[:1])/dt
    skipped = np.linalg.norm(np.diff(root,axis=0,prepend=root[:1]),axis=1)>1
    if 'tick' in frames[0]:
        skipped[1:] |= np.diff([f['tick'] for f in frames])!=round(120*dt)
    vel[skipped]=0
    ang[skipped]=0
    acc = np.diff(vel,axis=0,prepend=vel[:1])/dt
    acc[skipped]=0
    acc[1:][skipped[:-1]]=0
    summary = {}
    if probe:
        center=root[probe,[1,2]]
        print('f','pose','u','root','hips','head','left','right','maximum per 60Hz frame')
        for f in range(max(0,probe-span),min(n,probe+span+1)):
            def fmt(pt):
                a=(pt-center)*1000
                return '%4d,%4d'%(int(round(a[0])),int(round(a[1])))
            best=np.argmax(ang[f])
            print(f,frames[f]['action'].ljust(8),str(round(frames[f]['phase'],3)).ljust(6),
                fmt(root[f,[1,2]]),*(fmt(pos[f,bones.index(b),1:]) for b in joints[:4]),
                bones[best],round(ang[f,best],2))
    for k in sorted(set(f['action'] for f in frames)):
        ids = np.asarray([i for i,f in enumerate(frames) if i>=3 and f['action']==k])
        if not len(ids):continue
        row={}
        for name in joints:
            j=bones.index(name)
            speeds=np.linalg.norm(vel[ids,j],axis=-1)
            acceleration=np.linalg.norm(acc[ids,j],axis=-1)
            row[name]={'speed':round(float(speeds.max()),2),'at':int(ids[speeds.argmax()]),
              'p98':round(float(np.percentile(speeds,98)),2),'dv':round(float(acceleration.max()/60),2),
              'change':int(ids[acceleration.argmax()])}
        step=ang[ids]
        i,j=np.unravel_index(step.argmax(),step.shape)
        row['peak']={'degrees':round(float(step.max()),2),'frame':int(ids[i]),'joint':bones[j]}
        summary[k]=row
        if not probe:
            print('%d %-9s'%(id,k), *['%5.1f/%4d'%(row[b]['speed'],row[b]['at']) for b in joints],
              '%4.1f %s'%(step.max(),bones[j]))
    return summary

if __name__=='__main__':
    if len(sys.argv)>2:
        for code in sys.argv[2:]:
            parts=[int(k) for k in code.split(':')]
            analyze(*parts)
    else:
        print('World peak m/s and frame at peak',*joints,'degrees per 60 Hz frame')
        result=[analyze(i) for i in range(3)]
        (art/('dynamics-'+sys.argv[1]+'.json')).write_text(json.dumps(result,indent=2))
