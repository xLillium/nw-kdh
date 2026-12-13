"""Build a stereo cue atlas with deterministic round-robin alternatives.
Usage from the project root: python scripts/audio/effects.py"""
import json

import numpy as np
from scipy.ndimage import uniform_filter1d

from performance import bell, breeze, buzzer, cheer, contact, modal, splash, swish
from studio import (GUARD, QA, SOURCE, SR, TAU, air, amp, bed, contour, ease, rng,
                    encode, env, filt, hz, phase, print_metrics, room, seed,
                    send, timeline, uni, write_wav)


def transition(event):
    sec, notes, gap = {
        'hover': (.146, [81], .03),
        'select': (.47, [73, 78], .064),
        'back': (.35, [78, 73], .057),
        'start': (1.22, [54, 61, 69, 73, 78], .099),
        'countdown': (.374, [66], 0),
        'go': (1.04, [78, 85], .126),
        'danger': (.46, [68, 68], .147),
        'pickup': (.473, [78, 85], .051),
        'rank': (.969, [73, 76, 78, 85], .091),
        'checkpoint': (1.2, [66, 73, 81, 85], .12),
        'golden': (2.43, [66, 69, 73, 78, 81, 85, 90], .142),
        'fail': (.732, [61, 59, 54], .103),
        'respawn': (.597, [66, 73], .078),
        'seal': (1.62, [57, 61, 66, 69, 73, 78], .12),
    }[event]
    x = bed(sec)
    t = timeline(sec)
    warning = event in ('countdown', 'go', 'danger')
    ui = event in ('hover', 'select', 'back')
    if not warning:
        f = 1260 if ui else (170 if event in ('fail', 'start', 'seal') else 365)
        send(x, 0, modal(t, [(f, 1, .019), (f*1.39, .33, .009)], twist=.78), -3)
        send(x, 0, air(t, 1370, 9600)*env(t, .00055, .007), -4)
    if event in ('start', 'seal', 'checkpoint', 'respawn', 'fail', 'go', 'golden'):
        d = min(sec*.92, .62)
        # Broadcast risers alternate with the falling failure sting.
        send(x, 0, swish(d, .41 if event != 'fail' else .17, -1 if event == 'fail' else 1), -5)
        send(x, 0, np.sin(TAU*(hz(30)*t+2.42*(1-np.exp(-58*t))))*env(t, .0017, .116), 0)
    for i, key in enumerate(notes):
        at = i*gap
        p = .211*(-1)**i if len(notes) > 1 else 0
        if warning:
            length = .27 if event == 'go' else .099
            tone = np.sin(TAU*hz(key)*t)+.19*np.sin(TAU*hz(key)*2*t)
            tone += .14*np.sin(TAU*hz(key)*3*t)
            send(x, at, tone*contour(t, 0, .003, length, length+.025), -.8, p)
            send(x, at, air(t, 2410, 5300)*env(t, .0006, .015), -12.1, p)
        else:
            d = min(1.63 if not ui else .33, sec-at)
            send(x, at, bell(key, d), -1.5-i*.45, p)
            if event in ('golden', 'seal', 'start', 'fail'):
                q = TAU*hz(key-12)*t
                core = np.sin(q)+.3*np.sin(q*2.005)+.16*np.sin(q*3.00)
                send(x, at, core*env(t, .007, .312), -2.7, -.94*p)
    if event in ('golden', 'seal', 'checkpoint', 'rank', 'start'):
        for i in range(13):
            send(x, uni(.043, sec*.57), bell([88, 85, 90, 93][i % 4], .37),
                 uni(-30, -19), uni(-.93, .93))
    return room(x, .12 if ui else .24, min(1.59, max(sec, .31)))


def movement(event):
    d = {'jump': .46, 'dash': .48, 'slide': .83, 'grapple': .77}[event]
    x = bed(d)
    t = timeline(d)
    if event == 'jump':
        send(x, 0, contact('step'))
        send(x, .009, swish(d, .266, uni(-.6, .6), 1.24), -6.2)
        send(x, .046, air(t, 4300, 10200)*env(t, .016, .054), -12)
    elif event == 'slide':
        send(x, 0, contact('wall'))
        scrape = (air(t, 105, 510)+.71*air(t, 1010, 3820)+.29*air(t, 4100, 9140))
        scrape *= .88+.13*np.sin(290*t)+.18*air(t, 13, 39)
        send(x, .016, scrape*contour(t, 0, .028, .34, .78), -7.3, .46*np.sin(t*7))
        for _ in range(23):
            send(x, uni(.013, .57), air(t, 2600, 9230)*env(t, .00013, .006),
                 uni(-18, -9), uni(-.93, .93))
    elif event == 'grapple':
        # Two palms hit in sequence. A springy cable loads, then travel
        # through the low point sends a soft rush past the listener.
        send(x, 0, contact('grip'), 0, -.206)
        send(x, .041, contact('grip'), -3.14, .22)
        metal = modal(t, [(284, .63, .119), (642, .31, .144),
                          (1732, .21, .078), (3217, .109, .096)], uni(.94, 1.06))
        send(x, .068, metal, -3.83)
        for i in range(5):
            send(x, uni(.072, .181), air(t, 1690, 6800)*env(t, .001, .013),
                 uni(-19, -12), uni(-.76, .76))
        f = 297+114*np.sin(t*np.pi/.62)
        spring = np.sin(phase(f))+.23*np.sin(phase(f*2.016))
        send(x, .07, spring*env(t, .098, .183), -10.47, -.11)
        send(x, .134, swish(.63, .54, -1, .77), -10.99)
    elif event == 'dash':
        send(x, 0, swish(d, .184, uni(-1, 1), .91))
        send(x, 0, np.sin(TAU*(74*t+2.31*(1-np.exp(-54*t))))*env(t, .001, .084), 2)
        send(x, .021, air(t, 2700, 8900)*env(t, .009, .043), -4)
    return room(x, .148, .56)


def rail_joint():
    """A pair of bearing races crossing a track joint.

    The judge places the impulses in space. Their rhythm speeds up as the
    athlete reaches the trough and the individual whirs blend together.
    """
    x=bed(.243)
    t=timeline(.243)
    for sign in (-1,1):
        pitch=uni(.93,1.08)
        edge=modal(t, [(202,1,.028),(413,.22,.059),(1331,.13,.021),
                       (2705,.062,.032)],pitch,twist=.12)
        send(x,.005+.004*sign,edge,-2.4,.51*sign)
        ring=air(t,860,5250)*env(t,.00044,.012)
        send(x,.006+.003*sign,ring,-6.2,.46*sign)
        whir=air(t,79,320)+.32*air(t,830,1230)+.16*air(t,2600,3630)
        whir*=contour(t,0,.015,.083,.237)*(.81+.19*np.sin(t*640))
        send(x,.003,whir,-7.7,.45*sign)
    return room(x,.092,.23)


def springboard():
    """Cloth impact, rebound and the short metallic chatter at the corners."""
    x=bed(.561)
    t=timeline(.561)
    f=74+64*np.exp(-25*t)+51*ease(t,.062,.178)
    membrane=np.sin(phase(f))+.38*np.sin(phase(1.544*f))
    send(x,0,membrane*env(t,.002,.112),1)
    send(x,.002,air(t,140,1260)*env(t,.001,.042),-2.7)
    for i in range(10):
        tone=modal(t, [(811,.47,.067),(1193,.31,.053),(2742,.21,.03)],uni(.77,1.31))
        send(x,uni(.016,.147),tone,uni(-16,-11),uni(-.83,.83))
    send(x,.047,air(t,440,5660)*env(t,.026,.097),-10)
    return room(x,.14,.42)


def drive_past(side):
    """Stereo pass of a padded rotor, with bearings leading the air."""
    x=bed(.446)
    t=timeline(.446)
    fast=uni(.962,1.04)
    send(x,0,modal(t, [(148,.57,.046),(598,.33,.041),(1231,.155,.037)],fast),-9.2,-.39*side)
    send(x,0,swish(.351,.392,side,.664*fast),-.8)
    motor=np.sin(phase((197-44*ease(t,.091,.249))*fast))
    send(x,.002,motor*contour(t,0,.066,.132,.366),-13.6,side*(ease(t,.025,.291)-.5))
    send(x,.124,air(t,2400,7510)*env(t,.006,.094),-13,.26*side)
    return room(x,.063,.17)


def belay():
    """Rapid ratchet, take-up of webbing, then a short glassy tail."""
    x=bed(.788)
    t=timeline(.788)
    for i,offset in enumerate([0,.021,.036,.047,.054]):
        click=modal(t, [(773,.76,.018),(1933,.4,.022),(3650,.18,.01)],1+i*.014)
        send(x,offset,click,-6+i*.6,.19-.08*i)
    stop=modal(t,[(81,1,.118),(157,.69,.067),(344,.3,.103),(1265,.17,.078)],1)
    send(x,.061,stop,2.1)
    line=phase(144+185*ease(t,.002,.078)-45*ease(t,.081,.271))
    send(x,.008,np.sin(line)*env(t,.029,.153),-8.91,-.19)
    send(x,.037,(air(t,240,2780)+.16*air(t,3710,7100))*env(t,.005,.111),-7,.17)
    send(x,.128,modal(t,[(740,.42,.18),(1109,.34,.23),(1479,.24,.14)],1),-13)
    return room(x,.174,.47)


def ball_step():
    """Air-filled vinyl. The cable clinks after the boot has loaded it."""
    x=bed(.475)
    t=timeline(.475)
    f=(127-53*ease(t,.003,.069)+19*ease(t,.063,.149))*uni(.95,1.05)
    shell=np.sin(phase(f))+.33*np.sin(phase(f*2.347))+.21*np.sin(phase(f*4.44))
    send(x,0,shell*env(t,.0021,.083),.43)
    send(x,.004,air(t,178,2150)*env(t,.001,.031),-3.7)
    for s in (-1,1):
        lugs=modal(t,[(573,.39,.037),(316,.74,.042),(1824,.27,.059)],uni(.87,1.11))
        send(x,uni(.064,.091),lugs,-12.1,.42*s)
    return room(x,.12,.19)


def pane(power):
    """Alternating bare palm and rubber sole against the acrylic shaft."""
    x=bed(.386)
    t=timeline(.386)
    plate=modal(t,[(169,1,.092),(314,.48,.06),(869,.14,.132),(1552,.074,.14)],uni(.97,1.05))
    send(x,0,plate,-2 if power else -3.2)
    send(x,0,air(t,197,2580)*env(t,.0009,.025),-3.6)
    if power:
        chirp=phase(940+314*np.sin(38*t+uni(0,.82))+55*np.sin(339*t))
        send(x,.006,(np.sin(chirp)+.28*np.sin(chirp*2))*env(t,.008,.024),-13)
        send(x,.025,air(t,310,3700)*env(t,.035,.057),-6.2)
    else:
        send(x,.004,contact('grip'),-1.6)
    return room(x,.098,.22)


def silk():
    """Rope coils rasp and flex. Short, muted sound under a hand change."""
    x=bed(.365)
    t=timeline(.365)
    send(x,0,contact('grip'),-.39)
    tow=air(t,180,1670)+.29*air(t,2010,6800)
    tow*=env(t,.008,.064)*(.83+.17*np.sin(phase(580-390*ease(t,.01,.126))))
    send(x,.007,tow,-5.7,.095)
    send(x,.031,modal(t,[(113,.78,.073),(373,.176,.058)],uni(.88,1.04)),-6.7)
    return room(x,.082,.148)


def palm_catch():
    """Skin and chalk, followed by the lower clunk of a loaded rail."""
    x=bed(.557)
    t=timeline(.557)
    send(x,0,contact('grip'),0,-.17)
    send(x,.023,contact('grip'),-3,.17)
    send(x,.036,modal(t,[(123,1,.072),(218,.49,.108),(754,.11,.21),(2048,.098,.125)],uni(.95,1.05)),-1.7)
    send(x,.003,air(t,4270,12300)*env(t,.007,.063),-7.5)
    return room(x,.162,.26)


def turn_leap():
    """Sharp release and a high silk accent rolling around the shoulders."""
    x=bed(.649)
    t=timeline(.649)
    send(x,0,contact('release'),0,.11)
    send(x,.015,swish(.595,.468,-.84,1.62),-4.1)
    for i,side in enumerate((-.38,.34)):
        cloth=air(t,1360,8540)*env(t,.043,.071)
        send(x,.031+i*.277,cloth,-11,side)
    send(x,.124,modal(t,[(1046,.4,.165),(1568,.19,.125),(2093,.29,.198)],1),-13.6,-.36)
    return room(x,.133,.28)


def pad_hit():
    """Compressed foam and a short vinyl squeak over the splash."""
    x=bed(.39)
    t=timeline(.39)
    send(x,0,modal(t,[(71,.89,.06),(134,.62,.082),(326,.59,.049)],uni(.87,1.13),1.85),-.6)
    send(x,.002,air(t,630,2780)*env(t,.0013,.047),-6.8)
    send(x,.017,np.sin(phase(257*ease(t,.11,0)+279))*env(t,.017,.041),-9.5)
    return room(x,.11,.21)


def victory():
    """Three-beat call, held response and a final bright add-nine chord."""
    x = bed(4.49)
    for i, chord in enumerate(([54, 61, 66, 69], [52, 59, 64, 68], [50, 57, 61, 66],
                               [52, 59, 64, 68, 71], [54, 61, 68, 69, 73, 78])):
        at = [.0, .383, .763, 1.147, 1.533][i]
        length = .322 if i < 4 else 1.11
        t = timeline(length+.14)
        w = contour(t, 0, .018, length, length+.13) * (.44+.65*np.exp(-3.2*t))
        for j, key in enumerate(chord):
            for side in (-1, 1):
                q = TAU*hz(key)*t*(1+side*.0033)+.86*(1-np.exp(-22*t))
                y = sum(np.sin(q*k+uni(-.5, .5))/k**1.18 for k in range(1, 12))
                send(x, at+.003*j, np.tanh(y)*w, -15.2, side*.81)
        sub = np.sin(TAU*hz(chord[0]-24)*t)
        send(x, at, sub*w, -3.1)
        send(x, at, contact('land'), -3.6 if i in (0, 4) else -8)
        send(x, at, bell(chord[-1]+12, .91), -6.31)
    for i, key in enumerate([73, 78, 81, 85, 88, 90]):
        send(x, 1.535+i*.093, bell(key, 1.75), -6-i*.91, .55*(-1)**i)
    send(x, 1.08, swish(1.15, .41), -8)
    return room(x, .46, 2.64)


# Each target is the loudest 80 ms RMS in the dry bank. This keeps the clicks
# intelligible on small speakers without forcing every event to hit full scale.
MATRIX = {
    # Event     variants   RMS    minimum interval   pitch variation (cents)
    'hover':       (1, -28, .051,  0),
    'select':      (1, -21, .075,  0),
    'back':        (1, -22, .074,  0),
    'start':       (1, -16, .40,   0),
    'countdown':   (1, -19, .23,   0),
    'go':          (1, -15, .45,   0),
    'step':        (6, -24, .068, 82),
    'jump':        (3, -19, .082, 55),
    'land':        (4, -16, .093, 61),
    'vault':       (2, -18, .086, 59),
    'slide':       (2, -19, .24,  49),
    'wall':        (3, -18, .083, 66),
    'kick':        (2, -16, .084, 62),
    'grapple':     (2, -17, .11,  32),
    'dash':        (2, -17, .12,  52),
    'grip':        (4, -18, .034, 63),
    'release':     (2, -20, .048, 86),
    'rung':        (3, -17, .072, 48),
    'splash':      (2, -14, .50,  58),
    'buzzer':      (1, -13, .81,   0),
    'crowd':       (1, -17, 1.8,  76),
    'danger':      (1, -20, .24,   0),
    'pickup':      (1, -21, .046,  0),
    'rank':        (1, -19, .24,   0),
    'golden':      (1, -16, .73,   0),
    'checkpoint':  (1, -18, .40,   0),
    'fail':        (1, -17, .20,   0),
    'respawn':     (1, -19, .15,   0),
    'seal':        (1, -16, .50,   0),
    'clear':       (1, -15, .85,   0),
    'rail':        (4, -26, .059,  95),
    'spring':      (2, -19, .23,   29),
    'sweepLeft':   (2, -26, .146,  31),
    'sweepRight':  (2, -26, .146,  31),
    'padHit':      (2, -21, .289,  55),
    'turn':        (2, -18, .19,   16),
    'palm':        (3, -18, .16,   42),
    'belay':       (1, -18, .45,   10),
    'sphere':      (3, -22, .084,  65),
    'glass':       (3, -21, .149,  50),
    'push':        (3, -21, .143,  46),
    'cord':        (3, -21, .125,  57),
}


def sample(name):
    if name == 'belay':
        return belay()
    if name == 'sphere':
        return ball_step()
    if name in ('push','glass'):
        return pane(name=='push')
    if name == 'cord':
        return silk()
    if name in ('sweepLeft','sweepRight'):
        return drive_past(1 if name=='sweepRight' else -1)
    if name == 'padHit':
        return pad_hit()
    if name == 'turn':
        return turn_leap()
    if name == 'palm':
        return palm_catch()
    if name == 'rail':
        return rail_joint()
    if name == 'spring':
        return springboard()
    if name in ('step', 'land', 'wall', 'kick', 'vault', 'grip', 'release', 'rung'):
        return contact(name)
    if name in ('jump', 'slide', 'dash', 'grapple'):
        return movement(name)
    if name == 'splash':
        return splash()
    if name == 'buzzer':
        return buzzer()
    if name == 'crowd':
        return cheer(4.34)
    if name == 'clear':
        return victory()
    return transition(name)


def build():
    seed(260401)
    indexes = {}
    chunks = [bed(GUARD)]
    cursor = len(chunks[0])
    mix = bed(10.27)
    hits = {'countdown': .1, 'go': 1.1, 'step': 1.608, 'jump': 2.12, 'grip': 2.58,
            'rung': 3.04, 'release': 3.73, 'land': 4.12, 'buzzer': 4.79,
            'crowd': 4.91, 'clear': 5.38}
    for name, (count, level, interval, cents) in MATRIX.items():
        if name == 'rail':
            # Adding a new prop should not reshuffle the existing stadium.
            atmosphere_state = rng.bit_generator.state
            seed(260714)
        indexes[name] = dict(start=round(cursor/SR, 6), count=count,
                             interval=interval, cents=cents)
        for variant in range(count):
            x = sample(name)
            n = len(x)
            x = filt(x, 31, 18800)
            x *= ease(timeline(n/SR), n/SR-.003, n/SR-min(n/SR*.27, .142))[:, None]
            peak_rms = np.sqrt(uniform_filter1d((x*x).mean(axis=1), round(.08*SR),
                                                mode='constant').max())
            x = .9*np.tanh(x*amp(level)/(.9*peak_rms))
            if variant == 0:
                indexes[name]['length'] = round(n/SR, 6)
                if name in hits:
                    send(mix, hits[name], x)
            else:
                assert round(n/SR, 6) == indexes[name]['length']
            chunks += [x, bed(.048)]
            cursor += n + len(chunks[-1])
    chunks.append(bed(GUARD))
    bank = np.concatenate(chunks)
    record = {}
    # A single compressed atlas lets the runtime play variants via sample
    # offsets, with no decode or network cost when a new event first occurs.
    path = encode('contacts', bank, 128)
    record[path.name] = print_metrics(path, len(bank)/SR)
    write_wav(QA/'cue-preview.wav', .82*np.tanh(mix))
    rng.bit_generator.state = atmosphere_state
    atmosphere = [(cheer(9.6, loop=True), 'stands', -29.4),
                  (breeze(4.8), 'slipstream', -22)]
    for x, name, level in atmosphere:
        path = encode(name, x*amp(level), 112, loop=True)
        record[path.name] = print_metrics(path, len(x)/SR, loop=True)
    (QA/'effects.json').write_text(json.dumps(record, indent=2)+'\n')
    data = ['// Generated from scripts/audio/effects.py. All offsets are seconds.',
            f'export const BANK_DURATION = {len(bank)/SR:g}', 'export const CUES = {']
    for name, d in indexes.items():
        values = ', '.join(f'{key}: {value}' for key, value in d.items())
        data.append(f'  {name}: {{ {values} }},')
    data += ['} as const', '']
    (SOURCE/'cues.ts').write_text('\n'.join(data), encoding='utf8')
    print(f'{len(indexes)} cues, {sum(k["count"] for k in indexes.values())} cuts')


if __name__ == '__main__':
    build()
