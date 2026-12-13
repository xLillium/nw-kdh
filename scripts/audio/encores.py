"""Original pieces for the two invitational courses. One clock per venue.
Each written bar has 16 subdivisions. Tracks can enter at any downbeat.
"""
from __future__ import annotations

import numpy as np

from instruments import (bow, buk, choir, chop, chord, clap, crystal, cymbal,
                         flute, gong, hat, kick, lift, pluck, snare, sub)
from studio import TAU, air, contour, ease, env, hz, phase, timeline, uni


def encore(section, role, bar):
    if section.stage == 'moonrise':
        tower(section, role, bar)
    else:
        river(section, role, bar)


# The first figure climbs a fifth over three hand plants. The answered notes
# hang in the air until the drums resume on the other side of the chimney.
TOWER = (
    ((0, 66, 1.78), (3, 69, 1.43), (6, 71, 2.77), (10, 74, 3.42), (14, 73, 1.47)),
    ((0, 69, 2.41), (4, 66, 1.5), (6, 69, 4.68), (12, 73, 1.5), (14, 74, 1.4)),
    ((0, 66, 1.68), (3, 69, 1.43), (6, 73, 2.79), (10, 76, 2.63), (13, 78, 2.57)),
    ((0, 76, 4.41), (5, 71, 1.89), (8, 68, 3.26), (12, 66, 1.68), (14, 64, 1.31)),
    ((0, 66, 1.84), (3, 71, 1.86), (6, 74, 2.78), (10, 78, 4.71)),
    ((0, 80, 2.48), (3, 76, 1.88), (6, 73, 2.64), (10, 71, 2.76), (14, 73, 1.66)),
    ((0, 74, 2.78), (4, 73, 1.26), (6, 69, 2.92), (9, 73, 1.72), (12, 78, 3.88)),
    ((0, 76, 4.77), (6, 71, 1.61), (8, 68, 2.67), (12, 64, 1.53), (14, 66, 1.53)),
)

# A quick pickup under the door chime and a two-bar hook over the river.
# The falling interval returns inverted when the higher part arrives.
RIVER = (
    ((0, 76, 2.72), (3, 73, 1.42), (5, 71, 1.48), (7, 69, 2.64), (11, 73, 1.6), (14, 76, 1.44)),
    ((0, 80, 2.67), (3, 76, 2.22), (6, 73, 3.9), (11, 71, 1.32), (13, 68, 2.48)),
    ((0, 69, 2.72), (3, 66, 1.38), (5, 69, 1.48), (7, 73, 2.66), (11, 74, 2.61), (14, 76, 1.38)),
    ((0, 71, 4.05), (5, 68, 1.44), (7, 71, 3.55), (12, 73, 1.57), (14, 76, 1.43)),
    ((0, 78, 2.71), (3, 76, 1.46), (5, 73, 1.43), (7, 69, 2.67), (11, 73, 1.7), (14, 76, 1.43)),
    ((0, 80, 2.45), (3, 76, 1.31), (5, 73, 1.72), (8, 71, 3.5), (12, 73, 2.78)),
    ((0, 74, 2.75), (3, 73, 1.74), (6, 71, 2.62), (9, 69, 1.48), (11, 66, 2.39), (14, 69, 1.47)),
    ((0, 68, 2.84), (4, 71, 1.66), (7, 76, 4.61), (13, 73, 1.29), (15, 71, .72)),
)


def epiano(key, seconds, hard=False):
    """Two detuned tines and a soft, short hammer. The FM index decays
    before the note, leaving a smooth fundamental between kick attacks."""
    t = timeline(seconds+.22)
    q = TAU*hz(key)*t
    index = (2.18 if hard else 1.13)*np.exp(-8*t)+.21*np.exp(-2*t)
    tine = np.sin(q + index*np.sin(q*2.002))
    tine += .29*np.sin(q*.9983+.34*np.sin(q*3.009))
    tine += .105*np.sin(q*5.012)*np.exp(-16*t)
    tine += .048*air(t, 1380, 4700)*np.exp(-64*t)
    return .66*tine*contour(t, 0, .0031, seconds, t[-1])*np.exp(-1.3*t)


def rail_tick(key, damped):
    """A pair of short wheel transients on a pitched steel rail."""
    t = timeline(.27)
    q = TAU*hz(key)*t
    tone = np.sin(q*1.003) + .43*np.sin(2.764*q) + .21*np.sin(4.115*q)
    snap = air(t, 1650, 7620)
    return (tone*env(t, .0006, .034 if damped else .066)*.53 +
            snap*env(t, .00029, .017)*.32)


def wind_key(key, seconds):
    """A narrow breath above a long reed note. Pitch rises into the catch."""
    t = timeline(seconds+.23)
    q = phase(hz(key)*2**((-.28*np.exp(-24*t)+.061*np.sin(t*31)*ease(t,.1,.4))/12))
    body = np.sin(q)+.26*np.sin(2*q)+.118*np.sin(4.008*q)
    noise = air(t, 1560, 6600)
    return (.74*body+.074*noise)*contour(t, 0, .052, seconds, t[-1])


def tower(section, role, bar):
    s = section
    part, n = divmod(bar, 8)
    a, dt = 16*bar, s.step
    h = s.changes[n]
    # The first 9.6 s are a chimney. Two bars of repeated drum fills
    # announce the ladder, then high bowed strings take the lead at 16 s.
    if role == 'pulse':
        ladder = 6 <= bar < 10
        late = part == 2 or (part == 3 and n < 4)
        kicks = (0, 4, 8, 12) if ladder or part == 1 else (0, 3, 8, 11)
        if late:
            kicks = (0, 6, 10)
        if n == 7:
            kicks = (0, 4, 8, 11)
        for k in kicks:
            s.impulses.append(a+k)
            s.put(s.drums, a+k, kick(1.13), -5.33 if k % 4 == 0 else -6.68)
        for k in ((4, 12) if part == 1 or ladder else (8,)):
            s.put(s.drums, a+k-.18, clap(), -13.94, .03)
            s.put(s.drums, a+k+.021, snare(), -10.42)
        for i,k in enumerate((0,3,6,9,12,14) if not ladder else (0,4,8,12,14)):
            if n==7 and k>=12:
                continue
            key = (42,49,54,49,42,49)[i]
            s.put(s.drums, a+k+uni(-.041,.035), buk(key,k%4!=0), -11.8 if i<3 else -15, (-1)**i*.26)
            if ladder and k%4==0:
                s.put(s.drums, a+k+.29, rail_tick(h.steps[0]-12,True),-19.87, .39*(-1)**i)
        for k in range(0,16,2):
            s.put(s.drums, a+k+uni(-.02,.04), hat(k%4==2 and part==1), -22.91 if k%4==2 else -26.3,.28)
        if n in (3,7):
            for i,k in enumerate((12,13.33,14.67) if n==3 else (11,12,13,13.5,14,14.5,15,15.5)):
                s.put(s.drums,a+k,snare(True),-22.6+.74*i,-.37+.1*i)
        for k,d,shift in ((0,2.52,0),(3,2.43,0),(6,1.43,12),(8,4.7,0),(14,1.64,12)):
            if k>=12 and n==7:
                continue
            s.put(s.bass,a+k,sub(h.low+shift,dt*d,growl=.67),-10.43 if shift==0 else -14.41)
        s.put(s.chords,a,chord(h.chord,dt*(10 if n==7 else 15.43),pad=True,slow=True),-18.55)
        accents = (0, 6, 10) if not ladder else (0, 4, 8, 12)
        for k in accents:
            s.put(s.chords, a+k, chord(h.chord[:3],dt*1.9,brass=True),-14.44 if ladder else -16.28)
        if n==0:
            s.put(s.halo,a,gong(h.low+24),-19.7)
            s.put(s.halo,a,cymbal(1.48),-21)
        if n==7 or bar==5:
            s.put(s.halo,a+8,lift(dt*8,66),-16.76)
        if bar in (9,13,25,29):
            s.put(s.halo,a+12,cymbal(dt*4,True),-21.87)
        last=TOWER[n][0][1]
        for j,(k,key,d) in enumerate(TOWER[n]):
            at=a+k
            length=dt*d
            glide = float(np.clip((last-key)*.16,-1.23,1.23))
            if late:
                s.put(s.lead,at,pluck(key-12,length,bend=.28),-12.31,.2*(-1)**j)
                if j%2==0:
                    s.put(s.lead,at,crystal(key,length*.77),-17.45,-.22)
            else:
                s.put(s.lead,at,bow(key-12,length,glide=glide),-13.44,-.12)
                if part==1:
                    s.put(s.lead,at,flute(key,length,glide=glide,reed=True),-12.87,.11)
                elif j%2==0 or k==6:
                    s.put(s.lead,at,chop(key,length,1+j%2,glide),-14.14,.11)
                if j in (0,2):
                    s.put(s.halo,at-.33,pluck(key-2,.033,grace=True),-20.34,-.32)
                if d>=3:
                    s.put(s.lead,at,wind_key(key,length),-16.4,.15)
            last=key
    elif role=='drive':
        for k,key in ((0,54),(3,61),(7,54),(10,59),(12,61)):
            s.put(s.drums,a+k,buk(key,True),-15.06,(-1)**k*.48)
        keys=h.chord[0:3]+(h.steps[1],)
        for i,k in enumerate((0,2,4,6,8,10,12,14)):
            if n==7 and k>9:
                continue
            note=keys[(i+2*part)%len(keys)]
            s.put(s.lead,a+k,pluck(note,.118,bend=.116),-15.33,.33*(-1)**i)
            s.put(s.drums,a+k+.048,hat(shaker=True),-23.9,-.54)
        for k in (3,7,11,15):
            s.put(s.chords,a+k,chord(h.chord,1.11*dt),-17.31,.08)
        if n in (3,7):
            s.put(s.halo,a+10,cymbal(dt*6,True),-20.4)
    else:
        s.put(s.chords,a,choir([h.chord[1],h.chord[2],h.steps[1]],dt*14,airy=n%2==1),-13.11)
        for j,k in enumerate((0,4,8,12)):
            s.put(s.drums,a+k,buk(42 if j%2==0 else 49),-14.22,.19*(-1)**j)
            s.put(s.chords,a+k,chord(h.chord,dt*2,brass=True),-16.43)
        for j,k in enumerate((1,5,9,13)):
            s.put(s.halo,a+k,crystal(h.steps[j]+12,.22,bright=.47),-17.64,-.34*(-1)**j)
        if n in (0,4):
            s.put(s.halo,a,cymbal(1.71),-20.3)
        if n==7:
            s.put(s.halo,a+8,lift(dt*8,54),-14.41)


def river(section, role, bar):
    s = section
    part, n = divmod(bar, 8)
    a, dt = 16*bar, s.step
    h = s.changes[n]
    # Sixteenth notes land 125 ms apart. Paired rail knocks sit off the
    # kick. The two high notes in the opening return as a station signal.
    if role == 'pulse':
        bridge = part == 1
        hook = part == 2 or (part == 3 and n >= 4)
        kicks = (0, 4, 8, 12) if hook else (0, 6, 8, 11) if n%2==0 else (0, 3, 7, 10, 14)
        if bridge:
            kicks = (0, 7, 10) if n%2==0 else (0, 6, 11)
        if n==7:
            kicks = (0, 4, 8, 11)
        for k in kicks:
            s.impulses.append(a+k)
            s.put(s.drums, a+k, kick(.98), -5.37 if k%4==0 else -6.82)
        for k in ((8,) if bridge else (4, 12)):
            s.put(s.drums, a+k-.155, clap(), -13.1,-.04)
            s.put(s.drums, a+k+.021, snare(), -11.77)
        for j,k in enumerate((2,6,10,14)):
            if n==7 and k==14:
                continue
            s.put(s.drums, a+k, hat(not bridge and j%2==1), -22.3+uni(-1.3,1.1),-.25)
            if j in (1,3):
                s.put(s.drums, a+k+1.062, hat(shaker=True), -24.57, .41)
        for i,k in enumerate((0, 1.49, 8, 9.49)):
            mute = i%2==1
            s.put(s.drums,a+k,rail_tick(h.chord[i%2],mute),-21.06 if mute else -18.47,.34*(-1)**i)
        if n in (3,7):
            for i,k in enumerate((12,13,14.04,14.71,15.37)):
                s.put(s.drums,a+k,snare(True),-24.76+i*1.71,.29-.16*i)
        # A clipped octave bass line leaves room for the sharper rim hits.
        walk = ((0,3.54,0),(5,1.46,12),(7,2.52,0),(10,1.58,7),(12,2.78,0),(15,.75,12))
        if bridge:
            walk = ((0,5.55,0),(7,2.51,12),(10,4.62,0))
        for k,d,shift in walk:
            if n==7 and k>10:
                continue
            bend = s.changes[(n+1)%8].low-h.low if k==12 and n%2==1 else 0
            s.put(s.bass,a+k,sub(h.low+shift,dt*d,growl=.14,jump=bend),-10.95 if not shift else -14.46)
        stamps = ((0,6.43),(7,2.56),(11,4.1)) if bridge else ((0,3.7),(5,1.62),(7,3.18),(12,2.52))
        for k,d in stamps:
            if n==7 and k>10:
                continue
            for idx,key in enumerate(h.chord):
                # Slightly rolled four-note attacks keep each voicing legible.
                note = key+12 if k==7 and idx==0 else key
                s.put(s.chords,a+k+.048*idx,epiano(note,dt*d,hard=k==7), -17.48-idx*.79,(-.29+.17*idx))
            if hook:
                s.put(s.chords,a+k,chord(h.chord,dt*d),-18.1)
        if bridge or hook:
            s.put(s.chords,a,chord(h.chord,dt*14,pad=True,slow=True),-19.32)
        if bar in (0, 21, 24):
            for j,(k,key) in enumerate(((0,81),(3,85),(6,88))):
                s.put(s.halo,a+k,epiano(key,.39,hard=j==0),-16.73 if bar==0 else -20.6,.19*(-1)**j)
        if n==0:
            s.put(s.halo,a,cymbal(2.35),-22.1)
        if n==7:
            s.put(s.halo,a+8,lift(8*dt,69),-16.65)
            s.put(s.halo,a+12,cymbal(4*dt,True),-24.37)
        last=RIVER[n][0][1]
        for j,(k,key,d) in enumerate(RIVER[n]):
            length=dt*d
            at=a+k
            glide=float(np.clip((last-key)*.16,-.77,.71))
            if bridge:
                if j%2==0:
                    s.put(s.lead,at,wind_key(key-12,length+.15),-11.21,-.19)
                s.put(s.lead,at,pluck(key-12,length,bend=.24),-14.11,.22)
            else:
                s.put(s.lead,at,chop(key,length,(0,1,1,0,2,1)[j%6],glide),-13.25,.04)
                s.put(s.lead,at,epiano(key,length,hard=n%2==1),-13.66,.25*(-1)**j)
                if hook:
                    s.put(s.lead,at,flute(key-12,length,glide=glide),-13.44,-.31)
                    if d>2:
                        s.put(s.halo,at+.049,crystal(key+12,length*.7,bright=.36),-21.55,.29)
            last=key
    elif role=='drive':
        # The pendants in the fan deck and a faster guiro around the snare.
        for j,k in enumerate((1,2.5,4,5.5,7,9,10.5,12,13.5,15)):
            if k>11 and n==7:
                continue
            key=h.steps[(0,1,2,3,1,0,4,1,2,1)[j]]
            if bar>=8 and j%3==0:
                key+=12
            s.put(s.lead,a+k,pluck(key,.081,bend=.16,grace=j%2==1),-18.67 if j%2==0 else -21.14,.55*(-1)**j)
        for k in (0,3,6,8,11,14):
            s.put(s.drums,a+k+.05,hat(shaker=True),-20.57 if k%2 else -22.11,(-1)**k*.44)
        for j,k in enumerate((3.,7.,11.,15.)):
            if n==7 and k>10:
                continue
            s.put(s.drums,a+k,rail_tick(h.low+24+(j%2)*7,True),-16.3,-.43)
            s.put(s.chords,a+k,chord([m+12 for m in h.chord[:3]],dt*1.17),-16.04,.27)
        if n in (3,7):
            for i in range(7):
                s.put(s.drums,a+12+i*.5,snare(True),-25.43+i*.73,.13*i-.37)
    else:
        keys = [k+12 if k<61 else k for k in h.chord]
        s.put(s.chords,a,chord(keys,dt*14,pad=True),-13.76)
        s.put(s.chords,a,choir([h.chord[0],h.chord[2],h.steps[1]],dt*13,airy=True),-15.31)
        for j,k in enumerate((0, 3, 7, 10, 12)):
            s.put(s.chords,a+k,chord(h.chord,dt*1.93,brass=True),-16.82)
            s.put(s.drums,a+k,buk(42 if j==0 else 54,j>0),-14.82,.21*(-1)**j)
        if n%2==1:
            for j,k in enumerate((7,10,12,14)):
                note=h.steps[(3,2,1,0)[j]]
                s.put(s.halo,a+k,crystal(note+12,.169,bright=.49),-17.76,.52*(-1)**j)
        if n in (0,4):
            s.put(s.halo,a,cymbal(2.07),-19.33)
        if n==7:
            s.put(s.halo,a+8,lift(8*dt,66),-13.3)
