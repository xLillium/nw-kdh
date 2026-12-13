"""Check the skinned athlete against the moving surfaces of Hangang Express.

Run node scripts/hero/qa.mjs --race --focus=express 5:2:0:1000, then
python scripts/hero/river.py 1000. Measurements use the current transform
of each apparatus, including the roll and tilt of each suspended board.
"""
import json
import sys
import math
import numpy as np
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from course import race
from verify import ART, deform, parts, mesh, names


def box(x,y,z,w,h,d):
    ax,ay,az=abs(x)-w*.5,abs(y)-h*.5,abs(z)-d*.5
    return np.maximum(np.maximum(ax,ay),az)


def horizontal(x,y,z,half,r=.024):
    return np.sqrt(np.maximum(abs(x)-half,0)**2+y*y+z*z)-r


def analyze(num):
    info,root,world,local=race(num)
    stats=defaultdict(list)
    detail=[]
    regions=sys.argv[1:]
    def measure(label,gap,mask=None):
        if mask is None:
            v=gap.argmin()
        else:
            ids=np.flatnonzero(mask)
            v=ids[gap[ids].argmin()]
        item=[round(float(gap[v])*1000,3),i,round(time,4),mesh.names[mesh.owner[v]]]
        stats[label].append(item)
        if '--detail' in regions and item[0]<-1:
            detail.append([label,*item])
    for i,f in enumerate(info['frames']):
        a=f['action']
        t=f['tick'];time=t/120
        u,timer,rx,ry,rs=root[i]
        e=info['events'][f['n']]
        kind=e['kind']
        if kind not in ['stairs','tank','shutters','boards','turnstiles','pipe']:continue
        if '--from' in regions and time<float(regions[regions.index('--from')+1]):continue
        if '--to' in regions and time>float(regions[regions.index('--to')+1]):continue
        if '--event' in regions and kind!=regions[regions.index('--event')+1]:continue
        p=deform(world[i])
        x,y,z=p.T
        s=-z
        marks=e['targets'][:-1]
        if kind=='turnstiles':
            for j,pos in enumerate([4.5,14.6,25.6,35.8]):
                at=e['edge']+pos
                if abs(rs-at)>1.8:continue
                side=[-1,1,1,-1][j]
                high=j%2==1
                height=e['y']+(1.294 if high else .234)
                signed=s-at-(3.243-side*x)*math.tan(f['turn'][j])
                gap=np.hypot(signed*math.cos(f['turn'][j]),y-height)-.109
                measure('turn '+('slide' if high else 'jump'),gap)
            continue
        fixture=f['express']
        if kind=='tank':
            m=fixture[0]
            if abs(rs-m['s'])>1.82:continue
            d=horizontal(x,y-m['y']+.928,s-m['s'],1.194,.928)
            measure('tank '+a,d)
            if a=='barrel':measure('tank foot',d,parts['LeftFoot']|parts['RightFoot'])
        if kind=='pipe':
            m=marks[0];offset=fixture[0]
            if abs(rs-m['s']-offset)>2.17:continue
            d=horizontal(x,y-m['y']-1.76,s-m['s']-offset,1.314)
            measure('pipe '+a,d)
            if f.get('grips'):
                for hand in ['RightHand','LeftHand']: measure('pipe '+hand,d,parts[hand])
        if kind=='stairs':
            # Narrow facing strips leave a clear channel through the middle.
            # Locate the two nearest rungs per vertex, even during a transfer.
            for j,m in enumerate(marks):
                if rs<m['s']-1.45 or rs>m['s']+m['span']+1.45:continue
                sx=s-m['s']
                delta=y-m['y']-1.749
                frac=(sx*m['span']+delta*m['rise'])/(m['span']**2+m['rise']**2)
                where=np.clip(np.floor(frac*6),0,6)
                d=np.full_like(x,1e3)
                for k in (where,np.minimum(6,where+1)):
                    dy=delta-k*m['rise']/6
                    ds=sx-k*m['span']/6
                    active=(k==0)|(k==6)|((np.sign(x)==m['seed'])==(k%2==1))
                    d=np.minimum(d,np.where(active,horizontal(abs(x)-.327,dy,ds,.143),100))
                    d=np.minimum(d,box(abs(x)-.345,dy-.347,ds,.253,.114,.366))
                    d=np.minimum(d,np.where(active,box(abs(x)-.447,dy-.146,ds,.047,.373,.083),100))
                measure('stairs '+a,d)
                if f['target']==j and f.get('grips'):
                    measure('stairs grip',d,parts['LeftHand']|parts['RightHand'])
        if kind=='boards':
            for j,m in enumerate(marks):
                if rs<m['s']-1.45 or rs>m['s']+m['span']+1.45:continue
                q=fixture[j]
                u=x-q['sway'];v=y-m['y']-1.749-q['drop'];w=s-m['s']-m['span']/2
                cr,sr=math.cos(q['roll']),math.sin(q['roll'])
                cp,sp=math.cos(q['pitch']),math.sin(q['pitch'])
                across=cr*u+sr*v
                level=cr*v-sr*u
                along=cp*w+sp*level
                vertical=cp*level-sp*w
                length=m['span']+.475
                hand=horizontal(along,vertical,abs(across)-.315,length*.5)
                measure('board handle '+a,hand)
                deck=box(across,vertical-.397,along,.612,.161,length)
                measure('board surface '+a,deck)
                if f['target']==j and f.get('grips'):
                    measure('board grip',hand,parts['LeftHand']|parts['RightHand'])
        if kind=='shutters':
            if a=='lift':
                measure('lift shoes',y-e['y'],parts['LeftFoot']|parts['RightFoot'])
                for foot in ['LeftFoot','RightFoot']:measure('lift '+foot,y-e['y'],parts[foot])
            for j,m in enumerate(marks):
                if abs(m['s']-rs)>1.67:continue
                level=y-e['y']-fixture[j]
                dist=s-m['s']
                panel=box(x,level-1.196,dist,4.421,2.342,.153)
                handle=horizontal(x,level-.502,dist+.287,.781)
                measure('door '+a,panel)
                measure('handle '+a,handle)
                if f.get('grips') and f.get('brace',0)>.995 and .003<f['phase']<.932:
                    for side in ['LeftHand','RightHand']:measure('handle '+side,handle,parts[side])
    summary={name:{'low':min(v),'high':max(v),'n':len(v)} for name,v in stats.items()}
    (ART/('river'+str(num)+'.json')).write_text(json.dumps({'labels':summary,'hits':detail},indent=2))
    return summary


if __name__=='__main__':
    args=[]
    for x in sys.argv[1:]:
        if x.startswith('--'):break
        args.append(int(x))
    for n,r in zip(args,ThreadPoolExecutor(min(4,len(args))).map(analyze,args)):
        print('Capture',n)
        for k,b in r.items():
            low,high=b['low'],b['high']
            print(k.ljust(24),str(low[0]).rjust(8),str(high[0]).rjust(8),low[2],low[3],high[2] if 'grip' in k or 'Hand' in k else '')
