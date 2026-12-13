"""Ninja Rush concert arrangements. Each score shares an eight-bar harmony
across a 32-bar performance, 16-bar drive counterline and 8-bar gold lift.
All three start on the same downbeat. Times in this file are sixteenths.
Run python scripts/audio/music.py [overture|gangnam|namsan|honmoon|moonrise|hangang]."""
from __future__ import annotations

import json
import sys
from dataclasses import dataclass

import numpy as np

from encores import encore
from instruments import (bow, buk, choir, chord, chop, clap, crystal, cymbal, flute, gong, hat,
                         kick, lift, pluck, snare, sub)
from studio import (QA, SR, amp, bed, delay, ease, encode, loop_filter, meter,
                    print_metrics, room, seed, send, timeline, uni, write_wav)


@dataclass(frozen=True)
class Harmony:
    low: int
    chord: tuple
    steps: tuple


F = Harmony(30, (54, 57, 61, 68), (66, 73, 69, 76, 78, 81))   # F#m9
D = Harmony(26, (57, 61, 64, 66), (66, 73, 69, 74, 76, 81))   # Dmaj9
A = Harmony(33, (52, 57, 61, 68), (69, 73, 71, 76, 80, 81))   # Amaj7
E = Harmony(28, (52, 56, 59, 66), (68, 71, 66, 76, 78, 83))   # Eadd9
B = Harmony(35, (54, 59, 62, 69), (66, 71, 69, 74, 78, 81))   # Bm7
C = Harmony(37, (52, 56, 61, 71), (68, 73, 71, 76, 80, 83))   # C#m7
G = Harmony(32, (56, 59, 64, 68), (68, 71, 66, 76, 80, 83))   # E/G#

STAGES = {
    'gangnam': (128, (F, D, A, E, B, D, F, E)),
    'namsan': (125, (B, E, C, F, B, D, E, F)),
    'honmoon': (144, (F, E, D, B, F, A, G, D)),
    'moonrise': (150, (B, D, F, E, B, C, D, E)),
    'hangang': (120, (A, C, D, E, F, C, B, E)),
    'overture': (96, (F, D, A, E, B, D, F, E)),
}

# Attack, key, gate. Small gaps articulate the answers like a pop vocal.
HOOKS = {
    'gangnam': [
        [(0, 73, 2.45), (3, 71, .86), (4, 69, 2.55), (7, 66, .8), (9, 69, 1.4), (12, 73, 2.2)],
        [(0, 73, 1.57), (2, 71, 1.21), (4, 69, 2.72), (8, 66, 3.45), (13, 69, .74), (14, 71, 1.41)],
        [(0, 73, 2.16), (3, 71, .84), (4, 69, 2.73), (7, 76, 2.5), (11, 73, .81), (12, 71, 2.57)],
        [(0, 68, 4.46), (6, 66, 1.41), (8, 64, 3.67), (14, 68, .68), (15, 69, .76)],
        [(0, 71, 2.4), (3, 73, .75), (4, 74, 3.23), (8, 73, 1.45), (10, 71, 1.56), (12, 69, 2.68)],
        [(0, 69, 1.35), (2, 71, 1.2), (4, 73, 2.47), (7, 69, 2.53), (12, 66, 2.7)],
        [(0, 69, 2.18), (3, 73, .88), (4, 76, 2.61), (7, 78, 3.61), (12, 76, 2.82)],
        [(0, 73, 1.4), (2, 71, 1.3), (4, 68, 2.93), (8, 66, 3.1), (12, 64, 1.44), (14, 66, 1.55)],
    ],
    'namsan': [
        [(0, 71, 4.83), (6, 69, 1.45), (8, 66, 3.86), (13, 69, .71), (14, 71, 1.4)],
        [(0, 76, 3.88), (5, 73, 1.86), (8, 71, 4.35), (14, 68, 1.45)],
        [(0, 73, 2.49), (3, 76, 4.46), (9, 73, 1.54), (12, 71, 3.43)],
        [(0, 69, 2.74), (3, 68, .79), (4, 66, 6.46), (13, 66, .87), (14, 69, 1.61)],
        [(0, 71, 1.67), (2, 73, 1.65), (4, 74, 3.64), (9, 71, 2.46), (12, 69, 3.34)],
        [(0, 73, 2.68), (3, 74, .82), (4, 78, 4.46), (10, 76, 1.59), (12, 73, 2.96)],
        [(0, 71, 2.56), (3, 73, .74), (4, 76, 2.59), (8, 73, 2.33), (12, 68, 2.74)],
        [(0, 69, 2.23), (3, 68, .79), (4, 66, 7.47), (14, 66, .72), (15, 69, .83)],
    ],
    'honmoon': [
        [(0, 78, 1.78), (2, 76, 1.48), (4, 73, 2.86), (7, 69, 2.89), (12, 66, 3.41)],
        [(0, 68, 2.78), (3, 71, 1.91), (6, 73, 1.67), (8, 76, 3.47), (13, 73, 2.61)],
        [(0, 78, 1.9), (2, 76, 1.45), (4, 73, 2.76), (7, 69, 2.6), (11, 66, 1.25), (13, 69, 1.56)],
        [(0, 71, 4.61), (6, 69, 1.28), (8, 66, 3.24), (12, 62, 1.56), (14, 66, 1.43)],
        [(0, 69, 2.51), (3, 73, 2.45), (6, 76, 1.39), (8, 78, 3.58), (12, 76, 3.27)],
        [(0, 73, 1.42), (2, 71, 1.61), (4, 69, 2.7), (7, 73, 3.5), (12, 76, 2.53)],
        [(0, 71, 2.84), (3, 73, 1.63), (6, 76, 1.61), (8, 80, 3.09), (12, 76, 2.66)],
        [(0, 78, 5.41), (6, 76, 1.29), (8, 73, 2.6), (11, 69, 1.46), (13, 66, 2.33)],
    ],
}


class Section:
    def __init__(self, stage, bars):
        self.bpm, self.changes = STAGES[stage]
        self.stage, self.bars = stage, bars
        self.step = 15/self.bpm
        self.duration = self.step*16*bars
        self.drums, self.bass, self.chords, self.lead, self.halo = [bed(self.duration) for _ in range(5)]
        self.impulses = []
        self.east = stage == 'namsan'
        self.finale = stage == 'honmoon'

    def put(self, bus, step, sound, db, pan=0):
        send(bus, step*self.step, sound, db, pan, wrap=True)

    def kit(self, bar):
        section, n = divmod(bar, 8)
        a = bar*16
        last = n in (3, 7)
        down = section == 1 or (section == 3 and n < 4)
        if self.east:
            kicks = [[0, 6, 10], [0, 3, 8, 14]][n % 2] if down else [[0, 6, 8, 12], [0, 4, 8, 14]][n % 2]
        elif self.finale:
            kicks = [[0, 3, 10], [0, 6, 9, 14]][n % 2] if down else [[0, 6, 8, 11], [0, 2.96, 7, 10, 14]][n % 2]
            if section == 2 or (section == 3 and n >= 4):
                kicks = [0, 4, 8, 12]
        else:
            kicks = [[0, 3, 10], [0, 6, 9, 14]][n % 2] if down else [0, 4, 8, 12]
        if n == 7:
            kicks = [0, 4, 8, 11] if section != 1 else [0, 3, 6, 8]
        if section == 3 and n in (0, 1):
            kicks = [0, 10] if n == 0 else [0, 6, 11]
        for k in kicks:
            self.impulses.append(a+k)
            self.put(self.drums, a+k, kick(1.11 if self.finale else 1), -5.6 if k % 4 == 0 else -6.31)
        for k in ([8] if down else [4, 12]):
            self.put(self.drums, a+k-.19, clap(), -15.1 if self.east else -12.53)
            self.put(self.drums, a+k+.023, snare(), -11.85 if self.east else -10.31)
        if last:
            if n == 7:
                cracks = [11, 12, 13, 13.5, 14, 14.5, 15, 15.5]
            else:
                cracks = [13.5, 15]
            for i, k in enumerate(cracks):
                self.put(self.drums, a+k, snare(True), -22+i*.68, .27*(-1)**i)
        if self.east:
            # Alternating drum heads, with an answering triplet on each fourth bar.
            for k, key in [(0, 42), (3, 57), (6, 49), (9, 59), (11, 57), (14, 49)]:
                self.put(self.drums, a+k+uni(-.055, .065), buk(key, k != 0), -10.09 if k in (3, 9) else -12.92, .41*(-1)**k)
            if last:
                for j, k in enumerate([12., 13.333, 14.667]):
                    self.put(self.drums, a+k, buk([50, 54, 57][j], True), -12.61+j*.77, j*.31-.32)
        elif self.finale:
            for k in ([0, 3, 8, 11] if not down else [0, 6]):
                self.put(self.drums, a+k, buk(42 if k % 2 == 0 else 49, k != 0), -14.6, .26*(-1)**k)
        hats = range(0, 16, 1 if down else 2)
        for i in hats:
            if (i % 2 and down and (i+n) % 3 == 2) or (n == 7 and i > 11):
                continue
            opened = i % 4 == 2 and not down
            gain = -21.6 if opened else -27.7 if i % 2 else -24.9
            self.put(self.drums, a+i+(0 if i % 2 == 0 else .094),
                     hat(opened), gain+uni(-1.7, .61), (.39 if opened else -.33)+uni(-.08, .08))
        if n in (1, 5) or (n == 3 and down):
            for i in range(3):
                self.put(self.drums, a+14+i*.6667, hat(), -27+i, -.61+i*.38)
        if n == 0:
            self.put(self.halo, a, cymbal(2), -22.6)
            if self.east or self.finale:
                self.put(self.halo, a, gong(54), -19.9)
        if n == 7:
            self.put(self.halo, a, lift(16*self.step, 54 if section != 1 else 66), -15.48)
            self.put(self.halo, a+8, cymbal(8*self.step, reverse=True), -19.9)
        if n == 3:
            self.put(self.halo, a+12, cymbal(4*self.step, reverse=True), -24)

    def backing(self, bar):
        a = bar*16
        section, n = divmod(bar, 8)
        h = self.changes[n]
        next_key = self.changes[(n+1) % 8].low
        if section == 1 or (section == 3 and n < 4):
            bassline = [(0, 4.72, 0), (6, 1.33, 12), (9, 2.77, 0), (12, 3.61, 0)]
            chordline = [(0, 5.7), (7, 2.72), (12, 2.47)]
        elif self.east:
            bassline = [(0, 2.36, 0), (3, 2.27, 0), (6, 1.32, 12),
                        (8, 2.71, 0), (11, 2.28, 0), (14, 1.58, 12)]
            chordline = [(0, 4.94), (6, 2.76), (12, 2.7)]
        elif self.finale:
            bassline = [(0, 2.63, 0), (3, 2.58, 0), (6, 1.67, 12),
                        (8, 2.23, 0), (11, 2.57, 0), (14, 1.56, 12)]
            chordline = [(0, 2.26), (3, 1.97), (6, 2.23), (10, 1.37), (12, 2.76)]
        else:
            bassline = [(0, 1.37, 0), (2, 1.38, 0), (4, 2.54, 0),
                        (7, 1.38, 12), (9, 2.4, 0), (12, 1.37, 0), (14, 1.36, 12)]
            chordline = [(0, 1.94), (3, 1.56), (6, 1.47), (9, 2.0), (12, 2.7)]
        for k, d, octave in bassline:
            if n == 7 and k >= 11:
                continue
            pitch = h.low+octave
            jump = next_key-pitch if (n % 2 and k+d >= 15) else 0
            x = sub(pitch, d*self.step, jump=jump, growl=.94 if self.finale else .31)
            self.put(self.bass, a+k, x, -10.6 if octave == 0 else -13.3)
        for k, d in chordline:
            if n == 7 and k >= 10:
                continue
            keys = list(h.chord)
            if section in (1, 3):
                keys[0] += 12
            x = chord(keys, d*self.step, brass=self.finale)
            self.put(self.chords, a+k, x, -18.4 if self.east else -15.11 if self.finale else -14.24)
        if section in (2, 3) or self.east:
            x = chord(h.chord, self.step*(10.66 if n == 7 else 15.06), pad=True, slow=True)
            self.put(self.chords, a, x, -18.5 if section == 2 else -20.76)
        if self.east:
            for j, i in enumerate([0, 3, 6, 9, 12, 14]):
                key = h.steps[[0, 1, 3, 1, 2, 1][j]]-12
                self.put(self.chords, a+i, pluck(key, .29, bend=.15), -14.45, .34*(-1)**j)
            if n in (1, 3, 5, 7):
                length = self.step*(5.72 if n == 7 else 9.91)
                self.put(self.halo, a+5, bow(h.steps[1]-12, length, glide=-1.9), -17.51, -.321)
        if self.finale:
            # A different scale of venue for the summit, with a diffuse
            # choir extending into the gaps of the clipped lead.
            keys = [h.chord[0], h.chord[2], h.steps[1]]
            wide = choir(keys, self.step*(10.11 if n == 7 else 14.9), airy=section != 2)
            self.put(self.chords, a, wide, -13.1 if section in (0, 2) else -14.8)
            if n % 2:
                for j, k in enumerate([8, 10, 11, 12, 14]):
                    note = h.steps[[4, 3, 2, 1, 0][j]]
                    self.put(self.halo, a+k, crystal(note+12, .133, bright=.49),
                             -19.72+j*.63, .56*(-1)**j)

    def melody(self, bar):
        section, n = divmod(bar, 8)
        a, h = bar*16, self.changes[n]
        notes = HOOKS[self.stage][n]
        if section == 1:
            # Lower register answer, then the familiar pickup into the hook.
            for j, k in enumerate([0, 3, 6, 7, 10, 12, 14]):
                if (n == 7 and k >= 10) or (n % 2 == 1 and j in (3, 5)):
                    continue
                key = h.steps[[1, 0, 3, 4, 3, 2, 0][j]]-12
                x = pluck(key, .18 if j == 3 else .367, bend=.33 if j in (2, 5) else .0)
                self.put(self.lead, a+k, x, -11.28 if j in (0, 2, 4) else -14.16, .21*(-1)**j)
            if n in (1, 3, 5, 6):
                for i, key, dur in notes[-2:]:
                    x = chop(key, dur*self.step, n % 3, glide=.31)
                    self.put(self.lead, a+i, x, -13.36, -.23)
            return
        if section == 3 and n < 4:
            for j, (i, key, dur) in enumerate(notes):
                if j % 2:
                    continue
                self.put(self.lead, a+i, crystal(key+12, (dur+1.6)*self.step), -13.9, .25*(-1)**n)
                self.put(self.lead, a+i, flute(key-12, (dur+1.33)*self.step, glide=-.53), -14.68)
            return
        last = notes[0][1]
        for j, (i, key, units) in enumerate(notes):
            if n == 7 and i >= 12 and section != 2:
                continue
            at = a+i
            dur = units*self.step
            glide = np.clip((last-key)*.25, -1.3, 1.3) if j else -.21
            if self.east:
                if i > 0 and units > 3.1:
                    self.put(self.lead, at-.46, pluck(key-2, .039, grace=True), -16.38, -.2)
                self.put(self.lead, at, flute(key, dur, glide=glide), -12.18)
                self.put(self.lead, at, pluck(key, dur, bend=.27), -15.35, .28)
                if units >= 2.55 and n in (0, 4, 6):
                    self.put(self.halo, at+units-.24, pluck(key+2, .049, grace=True), -21.4, .44)
            elif self.finale:
                if units > 1 and (n % 2 == 0 or section == 2):
                    self.put(self.lead, at, chop(key, dur, 2 if n % 2 else 0, glide), -15.81)
                self.put(self.lead, at, crystal(key, dur, bend=.07), -12.61, -.141)
                self.put(self.lead, at, bow(key-12, dur, glide=glide), -13.26, .21)
            else:
                self.put(self.lead, at, chop(key, dur, [0, 2, 1, 0, 2, 1][j % 6], glide), -12.58)
                self.put(self.lead, at, crystal(key, dur, bright=.61), -17.46, .205*(-1)**j)
                if units > 1.44 and n in (0, 2, 4, 6):
                    self.put(self.halo, at+.062, chop(key+.083, dur*.91, 2, glide=-.56), -21.18, -.61)
                if n in (1, 5) and i == 4:
                    self.put(self.halo, at+2.35, chop(key+12, .052, 1), -22.42, .62)
            if section == 2:
                self.put(self.lead, at, flute(key-12, dur, glide=glide, reed=True), -16.91, -.32)
                if i % 4 == 0:
                    self.put(self.halo, at+.05, crystal(key+12, dur, bright=.53), -21.1, .41)
            last = key

    def drive(self, bar):
        n = bar % 8
        a, h = bar*16, self.changes[n]
        indexes = [0, 1, 2, 3, 1, 4, 3, 1]
        for j, k in enumerate([0, 2, 4, 6, 8, 10, 12, 14]):
            if n == 7 and k >= 10:
                continue
            if (j+n) % 4 == 2:
                continue
            idx = indexes[(j+(2 if bar >= 8 else 0)) % 8]
            key = h.steps[idx]
            if j in (1, 5):
                key += 12 if not self.east else 0
            x = pluck(key, .142, bend=.26) if self.east else crystal(key, .123, bright=1.38)
            self.put(self.lead, a+k+.016, x, -17.75 if j % 2 else -20.14, .57*(-1)**j)
            if j in (1, 4, 6):
                self.put(self.lead, a+k+1, pluck(key-12, .078, grace=True), -17.62, -.49)
        for i in (0, 3, 6, 8, 11, 14):
            if n == 7 and i >= 11:
                continue
            x = hat(shaker=True)
            self.put(self.drums, a+i+.037, x, -21.84 if i % 2 == 0 else -20.27, .61*(-1)**i)
        for k in ([0, 5.333, 10.666] if self.east else [3, 7, 12]):
            self.put(self.drums, a+k, buk(49 if self.east else 54, True),
                     -14.51 if self.east else -16.66, -.43)
        for k, l in [(2, 1.58), (6, 1.32), (10, 1.53), (14, 1.34)]:
            if n == 7 and k >= 11:
                continue
            keys = [m+12 for m in h.chord[:3]]
            self.put(self.chords, a+k, chord(keys, l*self.step), -15.61)
        if n in (3, 7):
            for k in range(8):
                self.put(self.drums, a+12+k/2, snare(True), -28+k*.926, -.46+.107*k)
            self.put(self.halo, a+8, cymbal(self.step*8, True), -19.69)

    def gold(self, bar):
        n = bar % 8
        a, h = bar*16, self.changes[n]
        keys = [m+12 if m < 61 else m for m in h.chord] + [h.steps[4]]
        self.put(self.chords, a, chord(keys, (10 if n == 7 else 15.27)*self.step, pad=True),
                 -13.74 if self.finale else -11.85)
        if self.finale:
            self.put(self.chords, a, choir([h.steps[0], h.steps[3], h.steps[4]],
                     self.step*(10 if n == 7 else 14)), -11.2)
        if self.east:
            for j, k in enumerate((0, 1.333, 2.667, 8, 9.333, 10.667)):
                key = h.steps[[3, 1, 2, 4, 3, 2][j]]
                self.put(self.halo, a+k, pluck(key, .21, bend=.227), -17+j*.24, .64*(-1)**j)
        for i, d in [(0, 2.63), (3, 2.51), (6, 1.59), (9, 3.1), (13, 2.19)]:
            if n == 7 and i >= 9:
                continue
            self.put(self.chords, a+i, chord(h.chord, d*self.step, brass=True), -15.42)
        for j, k in enumerate([0, 4, 8, 12]):
            self.put(self.drums, a+k, buk(42 if j % 2 == 0 else 49), -14.42, .24*(-1)**j)
            if j % 2:
                self.put(self.drums, a+k-.22, clap(), -14.91)
        if n in (0, 4):
            self.put(self.halo, a, cymbal(2.42), -18.87)
        if n == 7:
            self.put(self.halo, a+8, lift(self.step*8, 66), -11.39)
        if n % 2:
            for j, k in enumerate((7, 10, 12, 14)):
                key = h.steps[[1, 2, 1, 0][j]]
                x = flute(key, .127, glide=-.38, reed=self.finale)
                self.put(self.lead, a+k, x, -16.77, -.33)

    def overture(self, bar):
        a = bar*16
        h = self.changes[bar]
        self.put(self.chords, a, chord(h.chord, self.step*15.51, pad=True, slow=True), -14.7)
        self.put(self.bass, a, sub(h.low, self.step*12.7, release=.36), -16.86)
        if bar in (0, 4):
            self.put(self.drums, a, gong(54), -14.47)
        for i in ([0, 6, 8, 14] if bar > 2 else [0, 8]):
            self.put(self.drums, a+i, buk(42, i != 0), -14.14 if i % 8 == 0 else -19.72)
        for j, i in enumerate([0, 3, 6, 8, 11, 14]):
            x = pluck(h.steps[[1, 0, 2, 3, 2, 1][j]]-12, .36, bend=.22)
            self.put(self.chords, a+i, x, -15.83, .4*(-1)**j)
        for j, (i, key, units) in enumerate(HOOKS['gangnam'][bar]):
            if bar < 3 and j % 2:
                continue
            d = (units+(1.33 if bar < 3 else 0))*self.step
            self.put(self.lead, a+i, crystal(key, d, bright=.61), -14.76, .27*(-1)**j)
            if bar >= 3:
                self.put(self.lead, a+i, flute(key-12, d, glide=-.27), -12.24)
            if bar >= 4 and j % 2 == 0:
                self.put(self.lead, a+i, crystal(key+12, d*.54, bright=.37), -23, -.46)
        if bar in (3, 7):
            self.put(self.halo, a+8, cymbal(self.step*8, True), -22.3)

    def mix(self, role):
        lead = loop_filter(self.lead, 165, 11700)
        lead += delay(lead, self.step*3, -9 if role == 'overture' else -13)
        lead = room(lead, .32 if role == 'overture' else .236, 1.91, loop=True)
        chords = room(loop_filter(self.chords, 129, 12800), .192, 1.64, loop=True)
        drums = room(self.drums, .092, .83, loop=True)
        key = self.impulses if role == 'pulse' else list(range(0, self.bars*16, 4))
        duck = np.zeros(len(drums), dtype=np.float32)
        t = timeline(.306)
        pulse = ease(t, 0, .009)*ease(t, .306, .045)**2
        for k in key:
            i = round((k*self.step-.005)*SR)
            indices = (np.arange(len(pulse))+i) % len(duck)
            duck[indices] = np.maximum(duck[indices], pulse)
        if role == 'overture':
            duck *= .17
        duck = duck[:, None]
        x = np.tanh(drums*1.12) + self.bass*(1-.82*duck)
        x += chords*(1-.51*duck)+lead*(1-.16*duck)+self.halo
        x = loop_filter(x, 29, 18200)
        # Match the perception of quiet trebles and warm low mids before
        # bus saturation. The game duck bus remains fully dynamic at runtime.
        x += .071*loop_filter(x, 3700, 12500)
        return x


def master(section, stage, role):
    name = stage if role == 'overture' else f'{stage}-{role}'
    x = section.mix(role)
    target = {'pulse': -15.91, 'drive': -22.22, 'gold': -19.83, 'overture': -17.7}[role]
    gain = 1.28
    temp = QA / (name+'-level.wav')
    for _ in range(3):
        y = .794*np.tanh(x*gain/.794)
        write_wav(temp, y)
        m = meter(temp)
        gain *= amp((target-m['I'])*1.055)
        if abs(m['I']-target) < .23:
            break
    temp.unlink(missing_ok=True)
    file = encode(name, y, 128 if role in ('pulse', 'overture') else 112, loop=True)
    report = print_metrics(file, section.duration, loop=True)
    report['bpm'] = section.bpm
    report['bars'] = section.bars
    return report


def arrange(stage, role, bars):
    """Make the same deterministic performance for game loops and the album."""
    seed(20261212+bars*100+STAGES[stage][0])
    section = Section(stage, bars)
    for bar in range(bars):
        if stage in ('moonrise', 'hangang'):
            encore(section, role, bar)
        elif role == 'pulse':
            section.kit(bar)
            section.backing(bar)
            section.melody(bar)
        elif role == 'drive':
            section.drive(bar)
        elif role == 'gold':
            section.gold(bar)
        else:
            section.overture(bar)
    return section


def render(stage, roles):
    metrics = {}
    for role, bars in [('overture', 8)] if stage == 'overture' else [('pulse', 32), ('drive', 16), ('gold', 8)]:
        if roles and role not in roles:
            continue
        metrics[role] = master(arrange(stage, role, bars), stage, role)
    path = QA / (stage+'.json')
    if roles and path.exists():
        metrics = {**json.loads(path.read_text()), **metrics}
    path.write_text(json.dumps(metrics, indent=2)+'\n')


if __name__ == '__main__':
    if len(sys.argv) > 1:
        render(sys.argv[1], sys.argv[2:])
    else:
        for name in ('overture', 'gangnam', 'namsan', 'honmoon', 'moonrise', 'hangang'):
            render(name, [])
