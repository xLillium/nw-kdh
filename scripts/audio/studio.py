"""Small offline stereo desk for the game. All clocks are in seconds, all
levels in dB relative to 1.0. No external recordings, plugins, or services."""
from __future__ import annotations

import json
import re
import subprocess as sp
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'public' / 'audio'
QA = ROOT / 'artifacts' / 'audio'
SOURCE = ROOT / 'src' / 'audio'
for directory in (PUBLIC, QA, SOURCE):
    directory.mkdir(exist_ok=True, parents=True)

SR = 48000
TAU = np.pi * 2
GUARD = .192  # eight MP3 frames of real signal on each side of a loop
rng = np.random.default_rng(413)


def seed(n):
    rng.bit_generator.state = np.random.default_rng(n).bit_generator.state


def uni(a=0, b=1):
    return float(rng.uniform(a, b))


def noise(t):
    return rng.standard_normal(len(t), dtype=np.float32)


def amp(db):
    return 10 ** (db * .05)


def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def rms(x):
    return np.sqrt(np.mean(np.square(x)) + 1e-14)


def norm(x):
    return x / rms(x)


def timeline(d):
    return np.arange(round(d * SR)) / SR


def ease(t, start, end):
    q = np.clip((t-start)/(end-start), 0, 1)
    return q*q*(3-2*q)


def contour(t, a, b, c, d):
    return ease(t, a, b) * ease(t, d, c)


def env(t, rise, decay):
    return ease(t, 0, rise) * np.exp(-t/decay) * ease(t, t[-1], t[-1]-.008)


def phase(f):
    return np.cumsum(f) * (TAU/SR)


def filt(x, lo=0, hi=0, order=2):
    if lo and hi:
        mode, cut = 'bandpass', (lo, hi)
    elif lo:
        mode, cut = 'highpass', lo
    else:
        mode, cut = 'lowpass', hi
    return sosfilt(butter(order, cut, fs=SR, btype=mode, output='sos'), x, axis=0)


def air(t, lo, hi, order=2):
    return norm(filt(noise(t), lo, hi, order))


def pan2(signal, pan):
    if np.ndim(pan):
        p = np.clip(pan, -.999, .999)
        s = np.stack((1-p, 1+p), axis=1)
    else:
        s = np.array([1-pan, 1+pan])
    if signal.ndim == 1:
        signal = signal[:, None]
    return np.sqrt(s) * signal


def send(bus, at, x, db=0, pan=0, *, wrap=False):
    """Mix a one-shot, optionally wrapping at the loop edge. Negative times
    allow live-feel clap anticipation and pre-beat breath noises."""
    i = round(at * SR)
    x = pan2(x, pan) * amp(db)
    if not wrap:
        left, right = max(0, i), min(len(bus), i + len(x))
        if left < right:
            bus[left:right] += x[left-i:right-i]
        return
    i %= len(bus)
    while len(x):
        n = min(len(x), len(bus)-i)
        bus[i:i+n] += x[:n]
        x = x[n:]
        i = 0


def loop_filter(x, lo=26, hi=19400):
    pad = min(len(x), SR)
    return filt(np.concatenate((x[-pad:], x)), lo, hi)[pad:]


def room(x, wet=.12, duration=1.42, width=1, loop=False, predelay=.018):
    """Diffuse room return with discrete early reflections, high-frequency
    absorption and orthogonal channels. Circular convolution for loops."""
    t = timeline(duration)
    dry = x
    y = dry.copy()
    for ch in range(2):
        cloud = air(t, 155, 6400) * np.exp(-6.3*t/duration)
        cloud *= ease(t, predelay, predelay+.041)
        cloud /= np.linalg.norm(cloud)
        for dt, level in ((.006, .49), (.017, -.33), (.043, .28), (.092, -.18)):
            cloud[round(SR * (predelay+dt*uni(.85, 1.19)))] += level
        mid = (1-.32*width)*dry[:, ch]+.32*width*dry[:, 1-ch]
        out = fftconvolve(mid, cloud.astype(np.float32))
        y[:, ch] += wet*out[:len(y)]
        if loop:
            tail = out[len(y):]
            y[:len(tail), ch] += wet*tail
    return y


def delay(x, seconds, gain=-11, repeats=3):
    wet = np.zeros_like(x)
    filtered = loop_filter(x, 355, 5460)
    for i in range(repeats):
        filtered = np.roll(filtered[:, ::-1], round(seconds*SR), axis=0)
        wet += amp(gain-5*i)*filtered
    return wet


def bed(duration):
    return np.zeros((round(duration*SR), 2), np.float32)


def write_wav(path, x):
    wavfile.write(path, SR, np.rint(np.clip(x, -.9999, .9999)*32767).astype('<i2'))


def encode(name, x, bitrate=128, *, loop=False):
    if not np.all(np.isfinite(x)) or np.max(np.abs(x)) > 1:
        raise ValueError(f'Bad source levels for {name}')
    if loop:
        n = round(SR*GUARD)
        x = np.concatenate((x[-n:], x, x[:n]))
    path = PUBLIC / (name+'.mp3')
    cmd = ['ffmpeg', '-v', 'error', '-nostdin', '-y', '-f', 'f32le',
           '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1',
           '-c:a', 'libmp3lame', '-b:a', str(bitrate)+'k', str(path)]
    sp.run(cmd, check=True, input=np.ascontiguousarray(x, dtype='<f4').tobytes())
    return path


def decode(path):
    cmd = ['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le',
           '-ar', str(SR), '-ac', '2', '-']
    return np.frombuffer(sp.check_output(cmd), dtype='<f4').reshape(-1, 2)


def meter(path):
    cmd = ['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af',
           'ebur128=peak=true:framelog=verbose', '-f', 'null', '-']
    log = sp.run(cmd, capture_output=True, check=True).stderr.decode('utf8', 'ignore')
    summary = log.split('Summary:')[-1]
    return {key: float(re.search(key+r':\s+([-\d.]+)', summary)[1])
            for key in ('I', 'LRA', 'Peak')}


def print_metrics(path, duration, *, loop=False):
    info = meter(path)
    info['duration'] = round(duration, 7)
    info['bytes'] = path.stat().st_size
    x = decode(path)
    n = round(duration * SR)
    pad = round(GUARD * SR) if loop else 0
    assert len(x) == n + 2*pad, (len(x), n, pad)
    if loop:
        err = x[pad]-x[pad+n-1]
        local = np.diff(np.concatenate((x[pad:pad+960], x[pad+n-960:pad+n])), axis=0)
        info['boundaryDelta'] = round(float(np.max(np.abs(err))), 5)
        info['nearby99'] = round(float(np.percentile(np.abs(local), 99)), 5)
    print(path.name, json.dumps(info), flush=True)
    return info
