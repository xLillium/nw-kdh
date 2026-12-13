"""Original instrument patches. Short voices are rendered at their final
duration and articulation. Keys use MIDI note numbers, lengths use seconds."""
import numpy as np
from studio import (SR, TAU, air, bed, contour, ease, env, filt, hz, norm, phase,
                    send, timeline, uni)


def shape(t, length, attack=.006, sustain=.78):
    return contour(t, 0, min(attack, length*.6), length, t[-1]) * (
        sustain + (1-sustain)*np.exp(-14*t))


def pitch(t, key, *, glide=0, bend=0, expression=0):
    f = hz(key)
    start = glide*np.exp(-t*47)
    b = bend * np.sin(np.pi*t/t[-1])**2
    v = np.sin(TAU*uni(4.4, 6.21)*t) * ease(t, .054, .263) * expression
    return phase(f*2**((start+b+v)/12))


def stack(t, q, count=10, fall=1, decay=0, offset=0):
    y = np.zeros_like(t)
    for k in range(1, count+1):
        a = k**-fall * np.sin(q*k+offset)
        if decay:
            a *= np.exp(-t*(k-1)*decay)
        y += a
    return y


def pluck(key, length=.2, *, bend=0, grace=False):
    """Short silk string, hard plectrum position and slightly stretched
    upper modes. Finger pressure bends the sustain after the transient."""
    t = timeline(length+.246)
    rise = .00087 if grace else .00145
    pressure = bend*contour(t, .02, length*.55+.03, length+.061, t[-1])
    q = phase(hz(key)*2**((pressure+.271*np.exp(-72*t))/12))
    pickup = uni(.122, .192)
    attack = env(t, rise, .08)
    x = np.zeros_like(t)
    for n in range(1, min(19, int(15600/hz(key))+1)):
        ratio = n*(1+.000178*n*n)
        color = np.sin(np.pi*n*pickup)/n**.97
        decay = np.exp(-t*(2.18+.16*n*n+1.6*grace))
        x += color*np.sin(q*ratio+uni(-.09, .09))*decay
    x *= contour(t, 0, rise, length, t[-1])
    x += .071*air(t, 914, 6832)*attack
    x += .097*filt(x, 980, 1820)*np.sin(q*2.013)
    return 1.64*x


def crystal(key, length, *, bend=0, bright=1):
    """FM key with inharmonic bell bloom and two short detuned partials."""
    t = timeline(length+.25)
    q = pitch(t, key, bend=bend)
    a = .97*np.sin(q+bright*1.52*np.sin(2.006*q)*np.exp(-17*t))
    a += .24*np.sin(1.997*q) + .135*np.sin(2.991*q+.31) + .06*np.sin(5.03*q)
    return a*env(t, .0031, .148+length*.22) * ease(t, t[-1], length)


def flute(key, length, *, glide=0, breath=1, reed=False):
    t = timeline(length+.133)
    q = pitch(t, key, glide=glide+.17, expression=.23, bend=-.067)
    jet = air(t, 1210, 5550)
    hum = (.79*np.sin(q)+.3*np.sin(q*2+.145)+.127*np.sin(q*3-.07)
           +.054*np.sin(q*4)+.036*np.sin(q*5))
    buzz = .033*np.sin(5*q+3.26*np.sin(2*q+1.2))
    if reed:
        hum += .32*np.sin(q*3+.089)+.126*np.sin(q*6)+.06*np.sin(q*9)
    shimmer = .97+.024*air(t, 3, 21)
    wind = jet*(.017+.22*np.exp(-t*39)) * breath
    return (hum*shimmer+buzz+wind)*shape(t, length, min(.038, length*.27), .92)


def chop(key, length, vowel, glide=0):
    """Pitched wordless vowel, with changing formants and a breath release.
    This is an additive exciter with no underlying human recording."""
    t = timeline(length+.093)
    q = pitch(t, key, glide=glide-.3, expression=.154, bend=.075)
    f = hz(key)
    # centre, half width, intensity
    fs = [
        [(815, 165, .94), (1270, 205, .64), (2570, 308, .31), (3400, 291, .16)],
        [(490, 185, .91), (1910, 256, .55), (2630, 302, .34), (3570, 440, .13)],
        [(541, 156, .94), (943, 205, .64), (2220, 238, .21), (3250, 423, .1)],
    ][vowel % 3]
    x = np.zeros_like(t)
    for n in range(1, min(23, int(9800/f))):
        weight = .06 / n + .28*(n == 1)
        for centre, width, gain in fs:
            weight += gain*np.exp(-.5*((f*n-centre)/width)**2)
        x += weight*np.sin(n*q + .127*n) / n**.49
    x += .023*air(t, 1400, 7300)
    return np.tanh(x*1.58)*shape(t, length, .0105, .76)


def choir(keys, length, *, airy=False):
    """A synthetic open-vowel ensemble. Independent breath, vibrato,
    spectral envelope and pitch are important once the voices blend."""
    t = timeline(length+.41)
    x = bed(length+.41)
    for i, key in enumerate(keys):
        for side in (-1, 1):
            f = hz(key + side*uni(.023, .11))
            drift = uni(.001, .007)*np.sin(TAU*uni(4.5, 6.21)*t+uni(0, TAU))
            q = phase(f*(1+drift+uni(-.057, .013)*np.exp(-22*t)))
            q += uni(0, TAU)
            a, b = np.zeros_like(t), np.zeros_like(t)
            form = uni(.94, 1.13)
            for k in range(1, min(18, int(7300/f)+1)):
                pitch0 = f*k / form
                y = np.sin(q*k)/k**.64
                a += y*(.14 + 1.24*np.exp(-.5*((pitch0-485)/148)**2)
                        +.6*np.exp(-.5*((pitch0-912)/201)**2))
                b += y*(.091 + 1.08*np.exp(-.5*((pitch0-789)/177)**2)
                         +.73*np.exp(-.5*((pitch0-1340)/244)**2)
                         +.37*np.exp(-.5*((pitch0-2759)/370)**2))
            mix = contour(t, 0, length*.56, length*.76, t[-1])
            if airy:
                mix *= .53
            breath = air(t, 1490, 6820)
            layer = a*(1-mix)+b*mix + breath*(.029 if airy else .017)
            layer *= shape(t, length, uni(.064, .18), .87)
            send(x, uni(.0, .027), layer, -1.32*i, side*.81)
    return norm(x)*.397


def bow(key, length, *, glide=0):
    """Rosin onset into the pinned, wavering sustain of a bowed string."""
    t = timeline(length+.147)
    q = pitch(t, key, glide=glide, expression=.31, bend=.154)
    q += .019*air(t, 43, 82)
    x = stack(t, q, count=13, fall=.79, decay=.027)
    x = .45*x + filt(x, 1090, 2630, 1) + .42*filt(x, 359, 1024, 1)
    x += (.054+.165*np.exp(-27*t))*air(t, 1114, 6280)
    return np.tanh(x*1.04)*shape(t, length, .038, .88)


def poly_saw(q, frequency):
    # Band-limit the discontinuity using a polynomial step correction.
    z = q/TAU % 1
    w = frequency/SR
    a = np.minimum(z/w-1, 0)
    b = np.maximum((z-1)/w+1, 0)
    return z*2-1 + a*a - b*b


def chord(keys, length, *, pad=False, brass=False, slow=False):
    release = .43 if pad else .152
    t = timeline(length+release)
    x = bed(length+release)
    for i, key in enumerate(keys):
        f = hz(key)
        for side in (-1, 1):
            detune = side*(.0028 + .0013*(i % 3))
            q = TAU*t*f*(1+detune) + uni(0, TAU)
            q += (.081 if pad else .72)*np.exp(-43*t)
            q += .119*np.sin(TAU*t*uni(2.7, 5.3))
            if brass:
                y = stack(t, q, 9, .88, .18, .22)
                y += .33*stack(t, q*.499, 7, .93, .32)
            else:
                y = poly_saw(q, f) + .51*poly_saw(q*.9981+1.7, f)
                y += .83*poly_saw(q*1.0037+2.86, f)
                y += .24*poly_saw(q*2.002+.37, 2*f)
            send(x, .003*i, y, -2.91*i/len(keys), side*.76)
    x /= np.sqrt(len(keys)*2)
    if pad:
        x = filt(x, 121, 2730 if slow else 4100)
        x *= shape(t, length, .124 if slow else .043, .83)[:, None]
    else:
        env_filter = np.exp(-t*(4.4 if brass else 8.6))[:, None]
        x = filt(x, 113, 6800)
        x = x*env_filter + filt(x, 0, 1440)*(1-env_filter)
        x *= shape(t, length, .016 if brass else .009, .47)[:, None]
    return np.tanh(x*1.26)


def sub(key, length, *, jump=0, growl=0, release=.033):
    t = timeline(length+release)
    freq = hz(key)
    bend = jump*ease(t, length*.39, length*.93)
    q = phase(freq*2**((bend+.44*np.exp(-30*t))/12))
    base = np.sin(q) + .4*np.sin(q*2+.07) + .219*np.sin(q*3)
    bass = np.tanh(base*1.45)
    bristle = stack(t, q*1.0024, count=17, fall=.85, decay=.666)
    bristle += .49*stack(t, q*1.992, count=9, fall=.97, decay=.75)
    if growl:
        throat = .91*np.sin(q*2+2.2*np.sin(q*1.001))
        throat += .69*np.sin(q*3.01+.78*np.sin(q*2.002))
        bristle += growl*throat*np.exp(-t*3)
    x = .8*bass+.366*np.tanh(bristle*1.29)
    return filt(x, 27, 2470)*shape(t, length, .004, .803)


def kick(heavy=1):
    t = timeline(.55)
    q = TAU*(47.1*t + 1.95*(1-np.exp(-84*t)) + .981*(1-np.exp(-21*t)))
    x = np.sin(q)+.141*np.sin(q*2.019)+.069*np.sin(q*3)
    x = np.tanh(x*1.93)*env(t, .00069, .139)
    x += .31*np.sin(q*1.6)*env(t, .0005, .013)
    x += heavy*.164*air(t, 1450, 5210)*env(t, .00034, .0084)
    return x


def snare(ghost=False):
    t = timeline(.34)
    q = TAU*(uni(169, 182)*t + 1.13*(1-np.exp(-81*t)))
    x = .667*np.sin(q)*env(t, .0011, .066)
    x += .37*air(t, 710, 9000)*env(t, .00057, .072 if ghost else .093)
    x += .31*air(t, 1630, 5300)*env(t, .003, .041)
    return np.tanh(1.43*x)


def clap():
    t = timeline(.34)
    out = bed(.34)
    for j in range(5):
        d = (.009 if j != 4 else .069)
        p = uni(-.77, .77)
        a = air(t, 800, uni(4380, 7130))*env(t, .0005, d)
        send(out, j*.0069+uni(0, .002), a, -4.7 if j == 4 else -.4, p)
    return np.tanh(out*1.33)


def hat(opened=False, shaker=False):
    d = .297 if opened else .099
    t = timeline(d)
    f = uni(275, 326)
    ring = np.zeros_like(t)
    for ratio in (10.13, 14.93, 18.21, 21.67, 25.84, 31.32):
        ring += np.sign(np.sin(TAU*ratio*f*t+uni(0, 4)))
    hiss = air(t, 8250, 15700, 3)
    y = norm(filt(ring, 7400, 16100, 3))
    if shaker:
        return air(t, 6040, 14500)*env(t, .0123, uni(.02, .036))
    return (.41*y+.74*hiss) * env(t, .00071, .081 if opened else uni(.012, .023))


def buk(key=43, light=False):
    """Deep membrane with nonharmonic modes and a tensioned rim impact."""
    t = timeline(.42 if light else .68)
    d = hz(key)
    x = np.zeros_like(t)
    for r, a, tau in [(1, 1, .196), (1.491, .61, .154), (1.936, .37, .1),
                      (2.483, .19, .092), (3.191, .162, .064), (4.38, .069, .058)]:
        q = TAU*(d*r*t+.621*(1-np.exp(-t*53)))
        x += a*np.sin(q)*env(t, .00096, tau*(.54 if light else 1))
    x += .379*air(t, 1210, 5520)*env(t, .0005, .01)
    x += .24*air(t, 180, 932)*env(t, .0014, .037)
    return np.tanh(x*1.25)


def gong(key):
    t = timeline(2.73)
    x = np.zeros_like(t)
    for i, (n, v) in enumerate([(1, 1), (1.22, .39), (1.783, .264), (2.154, .619),
                                 (2.774, .248), (3.28, .073), (5.36, .141), (7.07, .118)]):
        f = hz(key)*n
        x += v*np.sin(TAU*f*(t-.00074*np.sin((i+2)*t))) * env(t, .019, uni(.34, .759))
    return x+.274*air(t, 1410, 8800)*env(t, .0027, .074)


def cymbal(length, reverse=False):
    t = timeline(length)
    left = air(t, 4200, 16200)
    right = air(t, 5100, 14800)
    x = np.stack((left, right), axis=1)
    x += .49*air(t, 2100, 14500)[:, None]
    x *= env(t, .0012, length*.24)[:, None]
    return x[::-1] if reverse else x


def lift(length, key):
    t = timeline(length)
    x = bed(length)
    for s in (-1, 1):
        q = phase(hz(key)*(1+s*.0032)*2**(2*t/length))
        signal = poly_saw(q, hz(key+12))+.43*poly_saw(q*2.003, hz(key+24))
        signal += .7*air(t, 1410, 13300)
        send(x, 0, signal*contour(t, 0, length*.96, length*.962, length), -6.3, s*.78)
    return x
