"""Audit actual simulated runs at the rendered animation cadence (60 Hz by default).

Run `node scripts/hero/qa.mjs --race` to capture. Profiles the athlete against
analytical local support surfaces and records per-transition motion spikes.
"""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import json
import sys
import numpy as np
from verify import ART, deform, digits, load, mesh, names, parts, sides


def race(n):
    label = 'race'+str(n)
    data = json.loads((ART/(label+'-data.json')).read_text())
    root, world, local = load(label)
    return data,root,world,local


def clearance(points,rope):
    # Distance to a polyline of fixed-length segments. The curve has a
    # descending Y coordinate, so only adjacent intervals can touch.
    xs,ys=np.array(rope['x']),np.array(rope['y'])
    x,y,z=points.T
    q=np.searchsorted(-ys,-y)-1
    gap=np.full(len(x),1e5)
    for j in (-1,0,1):
        i=np.clip(q+j,0,len(xs)-2)
        dx=xs[i+1]-xs[i]
        dy=ys[i+1]-ys[i]
        u=np.clip(((x-xs[i])*dx+(y-ys[i])*dy)/(dx*dx+dy*dy),0.,1.)
        gap=np.minimum(gap,(x-xs[i]-dx*u)**2+(y-ys[i]-dy*u)**2)
    return np.sqrt(gap+(z+rope['s'])**2)-.022


def audit(n):
    data,root,world,local=race(n)
    frames=data['frames']
    dt=data['dt']
    states=defaultdict(list)
    angular=defaultdict(list)
    q=local/np.linalg.norm(local,axis=-1,keepdims=True)
    steps=2*np.rad2deg(np.arccos(np.clip(abs(np.einsum('nij,nij->ni',q[1:],q[:-1])),-1,1)))
    # Focus captures omit the middle of long jumps between fixtures. Never
    # label those cuts as a single display frame, even on a short transfer.
    contiguous=(np.diff([f['tick'] for f in frames])==round(120*dt) if 'tick' in frames[0]
                else np.linalg.norm(np.diff(root[:,2:],axis=0),axis=-1)<=1.)
    for i,ang in enumerate(steps,1):
        a,b=frames[i-1],frames[i]
        if '--focus' in sys.argv and not contiguous[i-1]:continue
        key=a['action']+'->'+b['action'] if a['action']!=b['action'] else b['action']
        angular[key].append((ang.max(),i,names[ang.argmax()]))
    for i,f in enumerate(frames):
        u,t,x,y,s=root[i]
        a=f['action']
        e=data['events'][f['n']]
        p=deform(world[i])
        dx,dy,dz=(p-np.array([x,y,-s])).T
        def save(key,dist,mask=None):
            indices=parts[mask] if mask else slice(None)
            j=dist[indices].argmin()
            states[a+' '+key].append((dist[indices][j],i,mesh.names[mesh.owner[indices][j]]))
        if f.get('tether'):
            harness=f['tether']
            line=np.array(harness['line'])
            # The first 22 mm sit in the clasp. Check all remaining
            # segments against each deformed vertex near the guide.
            low=line[0,1]+.022
            mask=(p[:,1]>low)&(p[:,2]>line[:,2].min()-.055)&(p[:,0]>line[:,0].min()-.055)
            if mask.any():
                approx=p[mask]
                dist=np.hypot(approx[:,0]-np.interp(approx[:,1],line[:,1],line[:,0]),
                              approx[:,2]-np.interp(approx[:,1],line[:,1],line[:,2]))
                near=np.flatnonzero(mask)[dist<.061]
                if len(near):
                    pts=p[near]
                    candidate=np.clip(np.searchsorted(line[:,1],pts[:,1])-1,0,len(line)-2)
                    best=np.full(len(pts),np.inf)
                    for j in [-1,0,1]:
                        start=np.clip(candidate+j,0,len(line)-2)
                        v=line[start,:3]
                        d=line[start+1,:3]-v
                        offs=pts-v
                        h=np.clip((offs*d).sum(axis=1)/np.maximum((d*d).sum(axis=1),1.e-10),0,1)
                        gap=np.linalg.norm(offs-h[:,None]*d,axis=1)-line[start,3]
                        best=np.minimum(best,gap)
                    m=best.argmin()
                    states[a+' tether'].append((best[m],i,mesh.names[mesh.owner[near[m]]]))
            if low<harness['y']+.065:
                # Sample the closed bar and the two independently sliding
                # sleeves at a one millimetre pitch across their thickness.
                ys=np.arange(-.065,.066,.001)+harness['y']
                ys=ys[ys>=line[0,1]]
                xs=np.interp(ys,line[:,1],line[:,0])
                zs=np.interp(ys,line[:,1],line[:,2])+harness['s']
                lateral=np.maximum(harness['opening']-abs(xs),abs(xs)-.925)
                gap=np.maximum(lateral,np.hypot(zs,ys-harness['y'])-.0245)-np.interp(ys,line[:,1],line[:,3])
                states[a+' cable-bar'].append((gap.min(),i,'belay'))
        if f.get('bridgeBodies'):
            for idx,ball in enumerate(f['bridgeBodies']):
                if abs(ball['s']-s)>2.43:continue
                gap=np.sqrt(p[:,0]**2+(p[:,1]-ball['y'])**2+(p[:,2]+ball['s'])**2)-ball['r']
                save('globe '+str(idx),gap)
                # Both moving cables, tension sleeves and the axle supports.
                for d in (-1,1):
                    up=np.clip((p[:,1]-ball['y'])/(e['y']+4.333-ball['y']),0.,1.)
                    ds=(e['edge']+1.388+1.928*idx-ball['s'])*up
                    wire=np.hypot(p[:,0]-d*(1.004+.646*up),p[:,2]+ball['s']+ds)-np.where(up<.13,.056,.025)
                    save('sling',wire)
        if a in ['idle','run','slide','balance','land','poise']:
            height=dy+dz*f['slope']-dx*f.get('bank',0)
            if f.get('rollers') is not None:
                d=f['rollers']-dz
                k=np.floor(d/1.1)
                center=(k+.5)*1.1
                level=np.minimum(2.15,np.maximum(0,np.minimum(center,17.6-center)*.355))
                top=np.where((k<0)|(k>=16),0,level-.55+np.sqrt(.553**2-(d-center)**2))
                height=p[:,1]-e['y']-top
                save('drums',height)
            if not f.get('bridgeBodies') or s<e['edge']:save('floor',height)
            if a=='slide':
                save('glide',height,'Hips')
                save('hand',height,'RightHand')
            if a=='land' and t<.025:
                save('initial',height)
            if a=='run' and f['slope']:
                save('incline',height)
            if f.get('bank'):
                save('bank',height)
        if e['kind']=='rush':
            for gate in [9.6,24.8]:
                if abs(e['edge']+gate-s)<1.9:
                    plane=p[:,2]+e['edge']+gate
                    body=np.maximum(1.205-p[:,1],abs(plane)-.3)
                    light=np.hypot(p[:,1]-1.243,plane-.255)-.093
                    sign=np.maximum(1.22-p[:,1],abs(plane-.43)-.059)
                    save('gate',np.minimum.reduce([body,light,sign]))
            for pad in [2.4,17.4]:
                if abs(e['edge']+pad-s)<2.41:
                    save('pad',np.maximum(p[:,1]-.73,abs(p[:,2]+e['edge']+pad)-.23))
        for rail in f.get('ledges',[]):
            ds=np.maximum(rail['l']+p[:,2],-rail['h']-p[:,2])
            nx=(p[:,0]-rail['x'])*rail['axis']
            ny=p[:,1]-rail['y']
            finger=np.maximum.reduce([.155-nx,nx-.25,ny,-.044-ny])
            wall=np.maximum.reduce([.25-nx,nx-.75,ny-.54,(-.044 if rail['overhead'] else -2.189)-ny])
            distance=np.maximum(ds,np.minimum(finger,wall))
            key='rail '+('exit' if f['target']==rail['i'] else 'entry')
            save(key,distance)
            save('head '+key,distance,'Head')
        for arm in f.get('arms',[]):
            sn,cs=np.sin(arm['angle']),np.cos(arm['angle'])
            height=p[:,1]-arm['height']
            travel=np.clip(p[:,0]*sn-height*cs,-arm['length'],arm['length'])
            distance=np.sqrt((p[:,0]-sn*travel)**2+(height+cs*travel)**2+(p[:,2]+arm['plane'])**2)-arm['radius']
            save('rotor',distance)
            save('rotor head',distance,'Head')
        if f.get('spent'):
            bar=f['spent']
            dist=np.hypot(p[:,1]-bar['gripY'],p[:,2]+bar['gripS'])-.024
            save('released bar',dist)
            save('head clearance',dist,'Head')
        if f.get('fixture'):
            bar=f['fixture']
            key=bar['type']+' '+bar['phase']
            bx=p[:,0]-bar['gripX']
            by=p[:,1]-bar['gripY']
            bz=p[:,2]+bar['gripS']
            if bar['type'] in ('ring','lamp'):
                angle=bar['a']
                ny=by*np.cos(angle)+bz*np.sin(angle)
                nz=bz*np.cos(angle)-by*np.sin(angle)
                # Flattened forging at the base, two rolled quarters and
                # the upper half-hoop. The hands load the straight sleeve.
                u0=abs(abs(bx)-.265)
                ring=np.where(ny>=.199,np.hypot(u0,ny-.199)-.199,
                    np.where(ny>=.074,u0-.199,np.hypot(np.maximum(u0-.125,0),ny-.074)-.074))
                dist=np.hypot(ring,nz)-.024
            elif bar['type']=='rope':
                dist=clearance(p,f['rope']) if f.get('rope') else np.hypot(bx,bz)-.022
            else:
                dist=np.hypot(by,bz)-(.024 if bar['type']=='wing' else .0245)
                if bar['type']=='wing':
                    def pad(cx,cy,hx,hy,hz,r,angle=0):
                        rx=(abs(bx)-cx)*np.cos(angle)+(by-cy)*np.sin(angle)
                        ry=(by-cy)*np.cos(angle)-(abs(bx)-cx)*np.sin(angle)
                        delta=np.stack((abs(rx)-hx,abs(ry)-hy,abs(bz)-hz),axis=-1)+r
                        return np.linalg.norm(np.maximum(delta,0),axis=-1)+np.minimum(np.max(delta,axis=-1),0)-r
                    upper=pad(0,.305,.64,.0765,.077,.055)
                    end=pad(.637,.139,.1185,.187,.0965,.054,-.106)
                    save(key+' elbow pad',np.minimum(upper,end))
            save(key+' handle',dist)
            save(key+' head',dist,'Head')
        if f.get('bed') is not None and e['edge']-4.1<s<e['edge']+1.2:
            ds=-p[:,2]-e['edge']
            in_bed=np.maximum.reduce([ds+.015,.015-3.15-ds,abs(p[:,0])-1.515])
            save('spring',np.maximum(in_bed,p[:,1]-e['y']-f['bed']))
            save('apron',np.maximum(ds+3.15,p[:,1]-e['y']))
        if a in ['spider','wall']:
            dist=.5375-abs(dx) if a=='spider' else .62-f['side']*dx
            save('surface',dist)
            if t>.082:save('settled',dist)
        if data['events'][0]['kind']=='chimney':
            m=data['events'][0]['targets'][0]
            if y<9.5 and abs(s-m['s'])<2.1:
                # The pads have an open top and a short gap to the first
                # bar. Check the entry, release and bar catch as well.
                wall=.5375-abs(p[:,0])
                pane=np.maximum(np.maximum(wall,abs(p[:,2]+m['s'])-.743),p[:,1]-9.381)
                save('shaft',pane)
                if a=='chimney':
                    for j,side in enumerate(sides):
                        if (u+.5*j)%1<=.574:save('palm planted',pane,side+'Hand')
                        if (u+.5*(1-j))%1<=.617:save('boot planted',pane,side+'Foot')
            rack=data['events'][1]['targets'][0]
            if y>7.5 and y<17.45 and abs(s-rack['s'])<1.6:
                # All 16 pairs of cradle lips. Conservatively bound the
                # occupied rail and the 16 tilted rubber hooks.
                h=p[:,1]-rack['y']-1.76
                z=-p[:,2]-rack['s']
                lateral=abs(abs(p[:,0])-.69)-.07
                peg=h-.47*np.clip(np.rint(h/.47),0,15)
                save('racks',np.maximum.reduce([lateral,abs(peg)-.112,abs(z+.06)-.162]))
        if a=='fall' and f.get('reach') in ['bar','rope','ledge','spider','wall']:
            j=i+1
            while j<len(frames) and frames[j]['action']=='fall':j+=1
            g=frames[j].get('grips',{}).get('left')
            _,_,x2,y2,s2=root[j]
            hold=f['reach']
            if hold=='bar' and g:
                # Until the catch the handle is in its resting cradle. At
                # 30 Hz the first loaded pose may be 25 ms into its swing.
                # Measure the approach against the *current* handle, not
                # the lower, already-loaded position of that future frame.
                mark=e['targets'][f['target']+1]
                height=mark['y']+(1.76 if mark['hold'] in ('ladder','pipe') else 1.77)
                save('bar',np.hypot(p[:,1]-height,p[:,2]+mark['s'])-.024)
            if hold=='rope' and g:
                save('rope',np.hypot(p[:,0]-g['x'],p[:,2]-g['z'])-.022)
            if hold=='ledge' and g and 'ledges' not in f:
                lateral=p[:,0]-x2
                hh=g['y']
                dist=np.maximum.reduce([.155-lateral,lateral-.25,p[:,1]-hh,hh-.044-p[:,1]])
                save('ledge',np.maximum(np.minimum(dist,.25-lateral),s2-.36+p[:,2]))
            if hold=='wall':
                save('wall',np.maximum(.62-frames[j]['side']*(p[:,0]-x2),s2-.35+p[:,2]))
            if hold=='spider':
                save('spider',np.maximum(.5375-abs(p[:,0]-x2),s2-.4+p[:,2]))
        if a in ['hang','grapple','salmon','rope','ledge']:
            g=f['grips']['left']
            if a=='rope':
                dist=np.hypot(p[:,0]-g['x'],p[:,2]-g['z'])-.022
            elif a=='ledge':
                hh=g['y']
                nx=dx*(-1 if f.get('side',0)<0 else 1)
                dist=np.maximum.reduce([.155-nx,nx-.25,p[:,1]-hh,hh-.044-p[:,1]])
                dist=np.minimum(dist,.25-nx)
            else:
                dist=np.hypot(p[:,1]-g['y'],p[:,2]-g['z'])-.024
            save('surface',dist)
            if t>.082:save('settled',dist)
            for k,side in enumerate(sides):
                offset=1-k if a=='ledge' and f.get('side',0)<0 else k
                if a in ['rope','ledge'] and (u+.5*offset)%1>(.563 if a=='rope' else .66):continue
                for d in digits[:-1] if a=='ledge' else digits:
                    save('grip',dist,side+'Hand'+d)
                    if t>.082:save('hold',dist,side+'Hand'+d)
        if a=='mantle' or f.get('reach')=='mantle':
            ds=-p[:,2]-e['end']
            h=p[:,1]-e['top']
            wall=np.minimum(np.maximum(-ds,h+.09), np.maximum(.071-ds,h))
            rail=np.hypot(ds+.051,h+.028)-.041
            save('mantle',np.minimum(wall,rail))
        if a=='climb' or f.get('wallRebound') is not None:
            ds=-p[:,2]-e['edge']
            h=p[:,1]-e['y']
            level=f.get('mega',4.25)
            face=np.minimum(np.maximum(3.05-ds,h-level+.09), np.maximum(3.121-ds,h-level))
            wall=np.where(ds<=0,h,np.where(h<3.05,3.05-np.hypot(3.05-h,ds),face))
            rail=np.hypot(ds-2.999,h-level+.028)-.041
            save('ramp',np.minimum(wall,rail))
            if a=='climb' and .39<=u<=.61:save('lip',rail)
        if a=='buzzer':
            save('floor',dy)
    report=dict(count=len(frames),hz=round(1/dt),avg_update_ms=round(data['ms'],4),bounds={},rotations={},motion={})
    for joint in ['Hips','Head','LeftHand','RightHand','LeftFoot','RightFoot']:
        relative=world[:,names.index(joint),:3,3] - root[:,2:]*np.array([1.,1.,-1.])
        speed=np.linalg.norm(np.diff(relative,axis=0),axis=-1)/dt
        if '--focus' in sys.argv:speed[~contiguous]=0
        report['motion'][joint]=dict(peak_mps=round(speed.max(),3),frame=int(speed.argmax()+1))
    for k,arr in sorted(states.items()):
        minimum=min(arr)
        maximum=max(arr)
        report['bounds'][k]=dict(low_mm=round(minimum[0]*1000,3),high_mm=round(maximum[0]*1000,3),
            lowest=minimum[1:],highest=maximum[1:])
    for k,arr in sorted(angular.items()):
        peak=max(arr)
        report['rotations'][k]=dict(max_deg=round(peak[0],3),deg_per_60hz=round(peak[0]/dt/60,3),
                                    frame=peak[1],joint=peak[2])
    (ART/('race'+str(n)+'.json')).write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    return report


def check(n,r):
    failures=[]
    for label,b in r['bounds'].items():
        if b['low_mm']<-.05:
            failures.append((label,'penetration',b['low_mm'],b['lowest']))
        if label.endswith((' grip','palm planted','boot planted')) and b['high_mm']>1.0:
            failures.append((label,'lost contact',b['high_mm'],b['highest']))
    for label,b in r['rotations'].items():
        if b['deg_per_60hz']>76:
            failures.append((label,'rotation spike',b['deg_per_60hz'],b['joint'],b['frame']))
    if failures: raise AssertionError(('Course',n,failures))


if __name__=='__main__':
    jobs=[int(n) for n in sys.argv[1:] if not n.startswith('--')] or [0,1,2]
    reports=list(ThreadPoolExecutor(len(jobs)).map(audit,jobs))
    if jobs==[0,1,2,3]:
        name='support-'+str(reports[0]['hz'])+'hz.json'
        (ART/name).write_text(json.dumps(reports,indent=2)+'\n')
    for n,r in zip(jobs,reports):
        print('Course',n,r['count'],'poses',r['hz'],'Hz',r['avg_update_ms'],'ms/pose')
        for k,b in r['bounds'].items():
            print(k,b['low_mm'],b['high_mm'],b['lowest'],b['highest'])
        print('Peaks',[(k,float(v['deg_per_60hz']),v['frame'],v['joint']) for k,v in r['rotations'].items() if v['deg_per_60hz']>36])
        if '--check' in sys.argv:check(n,r)
