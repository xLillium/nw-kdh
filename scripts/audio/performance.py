"""A stadium assembled from individual, nonverbal vocal contours, shuffled
applause, seats and hand whistles. No voices, samples or recordings imported."""
import numpy as np
from studio import (TAU, SR, air, amp, bed, contour, ease, env, filt, hz, loop_filter,
                    noise, norm, phase, rng, room, send, timeline, uni)


def call(bus, at, length, level, pan, loud, loop):
    t = timeline(length)
    u = t / length
    # Sparse harmonic banks through a moving mouth cavity. Larger crowd
    # gestures sweep a vowel from "oh" to an open, high "ah".
    form = rng.choice((.77, .9, 1., 1.08, 1.2))
    f = uni(122, 247)*form
    rise, vibrato = uni(.1, .34), uni(3.2, 6.7)
    contour_f = 1 + uni(.11, .33+(.5 if loud else .29))*contour(u, 0, rise, .4, 1.2)
    contour_f += uni(-.2, .14)*u + .016*np.sin(TAU*vibrato*t)
    contour_f += .0031*air(t, 12, 35)
    phi = phase(f * contour_f)
    q = ease(u, .01, .53)
    # A compact resonator model shapes an asymmetric glottal source. A few
    # breath pulses make the vowels read as a crowd instead of a synth pad.
    src = np.sin(phi) + .53*np.sin(2*phi+.43) + .34*np.sin(3*phi+.17)
    src += .26*np.sin(4*phi+.27)+.2*np.sin(5*phi+.119)+.14*np.sin(6*phi+.2)
    src += .15*np.sin(7*phi)+.14*np.sin(8*phi+.26)+.08*np.sin(10*phi+.3)
    src += .06*noise(t)
    throat = filt(src, 345*form, 598*form, 1)*(1-q)
    mouth = filt(src, 519*form, 831*form, 1)*q
    a = throat+mouth + .65*filt(src, 874*form, 1410*form, 1)
    a += .36*filt(src, 2160*form, 3600*form, 1)
    motion = .82 + .18*np.sin(TAU*uni(1.13, 4.78)*t+uni(0, TAU))
    window = contour(u, .0, uni(.08, .27), uni(.39, .76), 1)
    send(bus, at, a*motion*window, level, pan, wrap=loop)


def whoop(bus, at, length, level, pan, f0, top, loop, open_mouth):
    """Individual close seat in front of the diffuse stands. A glottal
    pulse moves through three formants while the crowd rises to its feet."""
    t = timeline(length)
    u = t/length
    attack = uni(.14, .29)
    slope = contour(u, .0, attack, uni(.41, .61), 1.21)
    vibrato = .014*np.sin(TAU*uni(4.5, 6.7)*t) + .008*air(t, 11, 37)
    f = (f0+(top-f0)*slope)*(1+vibrato+uni(-.09, .09)*u)
    phi = phase(f)
    x = np.zeros_like(t)
    formant = ((720, 1, 180), (1370, .56, 240), (2760, .21, 290)) if open_mouth else (
               (470, 1, 158), (925, .37, 207), (2200, .133, 312))
    for k in range(1, 9):
        a = .12/k
        for centre, gain, width in formant:
            a += gain*np.exp(-.5*((k*f-centre)/width)**2)
        x += np.sin(phi*k+uni(-.17, .17)) * a/np.sqrt(k)
    x += .071*air(t, 1020, 5110)
    x *= (1+.025*air(t, 6, 34))*contour(u, 0, attack, .53, 1)
    send(bus, at, x, level, pan, wrap=loop)


def cheer(duration=8, *, loop=False):
    x = bed(duration)
    t = timeline(duration)
    u = t/duration
    surge = .78+.11*np.sin(u*TAU) + .05*np.cos(u*TAU*3)
    if not loop:
        surge = contour(t, 0, .35, 1., duration)**.78 * (1+.16*np.sin(t*4.4))
    for ch in range(2):
        breath = .29*air(t, 160, 410) + .79*air(t, 385, 1160)
        breath += .46*air(t, 1420, 2590) + .31*air(t, 2550, 7250)
        x[:, ch] += breath*amp(-29)*surge
    count = int((31 if loop else 83)*duration)
    for _ in range(count):
        at = uni(0, duration) if loop else float(rng.exponential(.68))
        if not loop and at >= duration:
            continue
        call(x, at, uni(.4, 1.64), uni(-39, -28), uni(-.97, .97), not loop, loop)
    for i in range(24 if loop else 47):
        at = uni(0, duration) if loop else .04+float(rng.exponential(.64))
        whoop(x, at, uni(.53, 1.66), uni(-32, -25) if loop else uni(-30, -22),
              uni(-.92, .92), uni(157, 326), uni(339, 732), loop, bool(i % 3))
    if not loop:
        for at, pitch, peak, duration0, pan in [(.138, 241, 622, 1.143, -.67),
                (.287, 155, 387, 1.336, .24), (.771, 289, 699, .578, .82),
                (1.16, 215, 511, .919, -.31), (1.43, 268, 481, 1.12, .64)]:
            whoop(x, at, duration0, -16.3, pan, pitch, peak, False, False)
    for i in range(round(duration*(34 if loop else 87))):
        at = uni(0, duration) if loop else .36+float(rng.exponential(1.81))
        if at >= duration:
            continue
        t0 = timeline(uni(.057, .12))
        ring = uni(740, 1280)
        clap = (.4*air(t0, ring*.52, ring*2)+air(t0, 1360, 5790))
        clap *= env(t0, uni(.0003, .003), uni(.006, .02))
        send(x, at, clap, uni(-35, -20), uni(-.97, .97), wrap=loop)
    for at in ([1.81, 5.94, 8.19] if loop else [.44, .634, 1.47, 2.81]):
        w = timeline(uni(.31, .75))
        hz0 = uni(1230, 1980)
        whistle = np.sin(phase(hz0*(1+.18*np.sin(np.pi*w/w[-1]) + .02*np.sin(TAU*10*w))))
        send(x, at, whistle*contour(w/w[-1], 0, .24, .6, 1), uni(-29, -23),
             uni(-.96, .96), wrap=loop)
    if not loop:
        x *= contour(t, 0, .111, 1.3, duration-.16)[:, None]
    x = room(x, .54, 2.2, loop=loop)
    x = loop_filter(x, 120, 12400) if loop else filt(x, 120, 13400)
    return norm(x)


def breeze(duration=5):
    """Stereo jet of air in the player's ears. The moving notches give
    motion even at steady velocity. Its pitch and gain follow run speed."""
    t = timeline(duration)
    x = bed(duration)
    for ch in (0, 1):
        wobble = np.sin(TAU*(ch+2)*t/duration + ch*.8)
        x[:, ch] = (.39*air(t, 65, 171)+.78*air(t, 147, 612)
                    + .42*air(t, 632, 1600)+.16*air(t, 2240, 6180))
        x[:, ch] += air(t, 302, 405)*.27*wobble
        x[:, ch] *= .86+.10*wobble+.04*np.sin(9*TAU*t/duration)
    return norm(loop_filter(x, 60, 11000))


def modal(t, modes, f=1, twist=0, decay=1, attack=.001):
    x = np.zeros_like(t)
    for key, amount, damp in modes:
        x += amount*np.sin(TAU*key*f*t+twist*(1-np.exp(-65*t))) * env(t, attack, damp*decay)
    return x


def contact(kind):
    t = timeline({'step': .295, 'rung': .72, 'wall': .46, 'grip': .43,
                  'release': .34, 'kick': .47, 'land': .56, 'vault': .43}[kind])
    pitch = uni(.925, 1.08)
    skin = kind in ('grip', 'release', 'rung', 'vault')
    metal = kind in ('grip', 'rung', 'release')
    heavy = kind in ('land', 'kick')
    x = bed(t[-1]+1/SR)
    # Two distinct attack masses and the slight delay from heel to toe.
    shoe = [(96, 1, .049), (144, .56, .046), (278, .21, .03), (654, .11, .014)]
    palm = [(212, .63, .057), (337, .46, .027), (584, .33, .023), (901, .22, .017)]
    thump = modal(t, palm if skin else shoe, pitch, 1.52, .78 if skin else 1)
    edge = air(t, 1600 if skin else 970, 8300)*env(t, .00055, uni(.0085, .012))
    grit = air(t, 232, 1270)*env(t, .0011, uni(.027, .046))
    slap = thump + .5*grit + (.61 if skin else .29)*edge
    if heavy:
        slap += modal(t, [(52, .91, .109), (111, .36, .12)], pitch, 4)
    if kind == 'release':
        slap *= .21
    send(x, 0, slap)
    send(x, uni(.012, .032), .33*slap+.28*air(t, 1050, 3060)*env(t, .002, .023),
         -3, uni(-.3, .3))
    if metal:
        rail = [(337, .69, .14), (694, .33, .12), (1199, .18, .088),
                (2094, .11, .084), (3132, .119, .061), (4681, .112, .046)]
        clank = modal(t, rail, pitch, .18, 1.24 if kind == 'rung' else .61)
        send(x, .0032, clank, -.5 if kind == 'rung' else -11)
        send(x, .021, clank, -9 if kind == 'rung' else -19, -.19)
        if kind == 'rung':
            # The athlete lifts at +75 ms and seats the bar at +335 ms
            # on the .44 s Salmon Ladder cadence. Preserve the immediate
            # grip tap while locating the loudest ring at the catch.
            x *= .61
            send(x, .073, air(t, 1230, 6160)*env(t, .027, .036), -9, -.31)
            send(x, .32, slap, -3.4, .27)
            send(x, .324, clank, 0, .24)
            send(x, .337, clank, -6.21, -.18)
    if kind == 'wall':
        send(x, .006, modal(t, [(73, 1, .1), (144, .53, .085), (253, .31, .059)]))
    if kind in ('grip', 'wall', 'step', 'land'):
        # Short rubber movement against textured vinyl.
        friction = air(t, 2110, 6440) * (.44+.22*np.sin(TAU*uni(85, 130)*t))
        chirp = np.sin(phase(uni(820, 1120)*(1+.31*np.sin(t*57))))
        send(x, .017, (friction+uni(.14, .39)*chirp)*env(t, .026, .035), -8, .26)
    if kind == 'step':
        # A trace of the shoe's cloth and tread arrives before heel lift.
        send(x, .056, air(t, 590, 2190)*env(t, .022, uni(.027, .048)), -15, uni(-.43, .43))
    if kind in ('vault', 'release', 'kick'):
        send(x, .01, swish(.31, .24, 1, .86), -5 if kind == 'release' else -10)
    if kind == 'land':
        send(x, .084, slap, -6.7, .33)
        send(x, .051, air(t, 113, 616)*env(t, .017, .085), -10)
    return room(x, .23 if metal else .158, .49)


def swish(duration, apex=.28, direction=1, color=1):
    t = timeline(duration)
    u = t/duration
    v = contour(u, 0, apex, apex+.024, 1)
    drift = np.linspace(-.75, .75, len(t))*direction
    x = air(t, 120*color, 675*color)+.29*air(t, 830*color, 3440*color)
    x += .34*air(t, 86, 235)+.22*air(t, 3580, 8420)
    x *= .65+.36*v
    x += .33*np.sin(phase(240*color*(1+.4*v-.36*u)))
    out = bed(duration)
    send(out, 0, x*v**1.65, 0, drift)
    return out


def splash():
    t = timeline(1.37)
    x = bed(1.37)
    send(x, 0, air(t, 68, 382)*env(t, .003, .112), -1)
    send(x, 0, np.sin(TAU*(49*t+2.12*(1-np.exp(-39*t))))*env(t, .004, .137), 1.6)
    for s in (-1, 1):
        send(x, uni(.002, .023), air(t, 172, 1420)*env(t, .043, .234), -1, s*.78)
        send(x, uni(.02, .057), air(t, 1510, 8370)*env(t, .076, .28), -5.7, s*.87)
    for _ in range(280):
        u = timeline(uni(.022, .082))
        f = uni(390, 3200)
        drop = np.sin(TAU*f*(u+.62*u*u/u[-1])) * env(u, .0009, .0069)
        drop += .38*air(u, 700, 7250)*env(u, .0008, .004)
        send(x, uni(.025, 1.08), drop, uni(-29, -7), uni(-.94, .94))
    return room(x, .18, .91)


def bell(note, seconds=.76, offset=0):
    t = timeline(seconds)
    return modal(t, [(1, 1, .282), (2.002, .3, .241), (3.006, .18, .142),
                     (4.013, .21, .089), (6.003, .07, .049)],
                 hz(note+offset), .05, min(1.6, seconds/.85), .0018)


def buzzer():
    x = bed(1.44)
    t = timeline(1.27)
    # Mechanical click coincides with the physical button, followed by
    # two voices of a resonant stadium horn. The trailing bell is the logo.
    send(x, 0, contact('vault'), -1)
    send(x, .012, air(t, 1230, 8650)*env(t, .0007, .013), -1)
    for s in (-1, 1):
        phi = TAU*hz(54+s*.066)*t + 1.34*(1-np.exp(-80*t))
        tone = sum(np.sin(phi*i+uni(-.1, .1))*w for i, w in
                   enumerate((0, .85, .72, .46, .19, .25, .055, .129, .043, .09)))
        tone = np.tanh(tone*1.83)*contour(t, 0, .009, .254, .423)
        send(x, .021+s*.0016, tone, -6.9, s*.53)
    send(x, .279, contact('release'), -9, .23)
    send(x, .263, bell(78), -3.1)
    send(x, .358, bell(85), -6.1, .35)
    return room(x, .28, 1.35)
