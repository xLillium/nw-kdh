"""Evaluate a tracking camera against the actual arm rotations and skinned
poses of one or more Fish Bone runs exported with --focus=wheel[Skip].
The final test is the actual game camera against the triangle BVH in Chrome.
"""
import json
import sys
import numpy as np
from verify import ART, names, load

def rays(n):
    label='race'+str(n)
    data=json.loads((ART/(label+'-data.json')).read_text())
    root,world,_=load(label)
    event=next(e for e in data['events'] if e['kind']=='fishbone')
    posts=event['targets']
    planes=[(a['s']+b['s'])/2 for a,b in zip(posts,posts[1:])]
    f0,arm=next((i,f['arms'][0]) for i,f in enumerate(data['frames']) if f.get('arms'))
    first=posts[planes.index(arm['plane'])]
    t0=(arm['angle']*np.sign(first['rise'])/np.pi-first['seed'])*abs(first['rise'])-f0*data['dt']
    dots=world[:,:,:3,3][:,[names.index(a) for a in ('Hips','Spine2','Head')]].copy()
    dots[:,2,1]+=.094
    dots[:,:,2]*=-1
    _,_,x,y,s=root.T
    bank=np.clip((s-planes[2])/(planes[3]-planes[2]),0,1)
    bank=1-2*bank**2*(3-2*bank)
    for plane,mark in zip(planes,posts):
        good=np.flatnonzero((s>plane-3.85)&(s<plane+4.38))
        theta=np.pi*((t0+good*data['dt'])/abs(mark['rise'])+mark['seed'])*np.sign(mark['rise'])
        flat=dots[good].reshape(-1,3)
        px,py,ps=(flat-np.array([0,arm['height'],plane])).T
        a=np.sin(theta).repeat(3)
        b=-np.cos(theta).repeat(3)
        cx=(x[good]*.42).repeat(3)-flat[:,0]
        cy=(event['y']+.20163+(y[good]-event['y'])*.389).repeat(3)-flat[:,1]
        cs=s[good].repeat(3)-flat[:,2]
        yield np.array([a,b,px,py,ps,cx,cy,cs,bank[good].repeat(3),
            np.full(len(a),n),good.repeat(3),np.arange(len(a))%3])

def test(a,b,px,py,ps,cx,cy,cs,bank,n,frame,bone):
    d2=px**2+py**2+ps**2
    pr=a*px+b*py
    def distances(x,h,d,turn=False):
        dx=cx+x*(bank if turn==1 else 1)
        dy=cy+h
        ds=cs-d*(bank if turn==2 else 1)
        dot=px*dx+py*dy+ps*ds
        ray2=dx**2+dy**2+ds**2
        slide=dx*a+dy*b
        u=np.clip((pr*slide-dot)/np.maximum(ray2-slide*slide,.000001),0,1)
        v=np.clip(pr+u*slide,-2.739,2.739)
        u=np.clip((slide*v-dot)/ray2,0,1)
        dist=d2+u*(2*dot+u*ray2)+v*(v-2*(pr+slide*u))
        low=dist.argmin()
        return (int((dist<.17**2).sum()),int((dist<.266**2).sum()),
            -round(float(np.sqrt(dist[low])),3),round(x,3),h,d,int(n[low]),int(frame[low]),int(bone[low]))
    return distances

if __name__=='__main__':
    jobs=[int(n) for n in sys.argv[1:] if not n.startswith('--')]
    samples=np.hstack([data for job in jobs for data in rays(job)])
    score=test(*samples)
    print(samples.shape)
    if '--turn' in sys.argv:
        for h in (-.18,.08,.23,.43,.65,.82,1.,1.24,1.56):
            options=[score(x,h,d,2) for x in np.arange(2.15,4.52,.144) for d in np.arange(.12,1.49,.12)]
            print('by direction',sorted(options)[0],'wide',sorted(o for o in options if o[3]>3.15)[0])
        sys.exit()
    for turn in (False,True):
        for band in ((.1,.6,1.15,1.7),(1.85,2.3,2.9),(3.1,3.8,4.2)):
            options=[score(x*sign,h,d,turn) for x in band for sign in (-1,1)
                for h in (.28,.62,1.,1.43,1.85,2.25)
                for d in (-1.6,-.65,0,.65,1.5,1.93,2.27,2.67,3.04,3.58) if np.hypot(x,d)>=2.08]
            print('change bank',turn,'shoulder',band,'best',sorted(options)[:2])
            print('from behind',sorted(o for o in options if o[5]>0 and o[4]>.7)[:2])
