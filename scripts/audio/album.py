"""Print the six soundtrack arrangements directly from the virtual instruments.
Run python scripts/audio/album.py after making the cover with scripts/press.mjs.
The game MP3s are never read or overwritten.
"""
import json
import subprocess as sp
import sys
import zipfile

import numpy as np
from instruments import bow, chord, choir, crystal, cymbal, gong, kick, pluck, sub
from music import STAGES, arrange
from studio import QA, ROOT, SR, amp, bed, ease, meter, room, seed, send, write_wav

OUT = QA / 'soundtrack'
OUT.mkdir(parents=True, exist_ok=True)
COVER = ROOT / 'docs/media/soundtrack.jpg'
TRACKS = [
    ('overture', 'Opening Night'),
    ('gangnam', 'Gangnam Skyline'),
    ('namsan', 'Namsan Spire'),
    ('honmoon', 'Honmoon Summit'),
    ('moonrise', 'Moonrise Tower'),
    ('hangang', 'Hangang Express'),
]
TITLE = 'Ninja Rush (Original Game Soundtrack)'


def layer(stage, role, bars, target):
    """Match the perceived stem levels before arranging, with no lossy round trip."""
    samples = arrange(stage, role, bars).mix(role)
    scratch = OUT / (stage+'-'+role+'.wav')
    gain = 1.28
    for _ in range(3):
        y = .794 * np.tanh(samples * gain / .794)
        write_wav(scratch, y)
        error = target - meter(scratch)['I']
        if abs(error) < .23:
            break
        gain *= amp(error * 1.055)
    scratch.unlink()
    return y


def resolve(stage, seconds):
    """Land on the opening harmony with the featured instrument of each venue."""
    seed(8261 + STAGES[stage][0])
    harmony = STAGES[stage][1][0]
    beat = seconds / 4
    tail = bed(seconds * 2)
    root = harmony.low
    send(tail, 0, kick(.92), -10)
    send(tail, .006, sub(root, beat*2.7, release=.21), -12)
    send(tail, 0, chord(harmony.chord, beat*2.4, pad=True), -10)
    send(tail, 0, cymbal(beat*3.1), -22, .21)
    if stage == 'honmoon':
        send(tail, .002, choir(harmony.chord, seconds*1.03, airy=True), -12)
    if stage == 'namsan':
        send(tail, .004, gong(root+12), -19, -.22)
    if stage == 'moonrise':
        send(tail, .04, bow(root+36, beat*3.2, glide=-2), -15, .16)
    notes = [root+36, harmony.chord[2]+12, root+48]
    if stage == 'hangang':
        notes = [76, 73, 81]
    for i, key in enumerate(notes):
        sound = pluck(key, .61, bend=.36) if stage == 'namsan' else crystal(key, .72, bright=.61)
        send(tail, i*beat*.5+.021, sound, -14.5-i*.84, (i-1)*.38)
    return room(tail, .27, 2.71)


def performance(stage):
    sec = 240/STAGES[stage][0]
    intro = stage == 'overture'
    bars = 8 if intro else 40
    n = round(bars*sec*SR)
    result = bed((bars+2)*sec)
    if intro:
        result[:n] = layer(stage, 'overture', 8, -17.7)
    else:
        # Eight bars for each of the opening, build, chorus, breakdown and
        # last refrain. The common eight-bar chord cycle keeps phase locked.
        base = layer(stage, 'pulse', 32, -15.91)
        drive = layer(stage, 'drive', 16, -22.22)
        gold = layer(stage, 'gold', 8, -19.83)
        for i in range(5):
            a, b = [round(j*sec*8*SR) for j in (i, i+1)]
            size = b-a
            t = np.arange(a, b) / (SR*sec)
            def curve(nodes):
                return np.interp(t, *zip(*nodes)).astype('f')[:, None]
            drum = curve([(0,0), (6,.12), (8,.81), (15,.91), (16,1), (23.93,1),
                          (24,.12), (27,.06), (31,.94), (31.7,0), (32,1), (40,1)])
            lift = curve([(0,0), (14,0), (15.95,.36), (16,1), (23.7,1), (24,.06),
                          (26,0), (31,.13), (31.98,.6), (32,1), (40,1)])
            backing = curve([(0,.98), (23,.98), (24,.8), (31,.96), (31.82,.33), (32,.95), (40,.97)])
            for stem, cell, level in [(base, i if i<4 else 2, backing), (drive, i%2, drum), (gold, 0, lift)]:
                offset = round(cell*sec*8*SR)
                result[a:b] += stem[offset:offset+size]*level
        send(result, 31.5*sec, cymbal(sec*.5, True), -21)
    result[:480] *= ease(np.arange(480), 0, 445)[:, None]
    result[n-960:n] *= ease(np.arange(960), 959, 0)[:, None]
    ending = resolve(stage, sec)
    end = min(len(ending), len(result)-n)
    result[n:n+end] = ending[:end]
    result[-SR:] *= ease(np.arange(SR), SR-1, 0)[:, None]
    assert np.isfinite(result).all()
    return result


def print_track(index, stage, title):
    file = OUT / f'{index:02} - {title}.mp3'
    source = OUT / (stage+'.wav')
    audio = performance(stage)
    gain = 1.26
    for _ in range(3):
        master = .79*np.tanh(audio*gain/.79)
        write_wav(source, master)
        error = (-16.4 if index == 1 else -14.7) - meter(source)['I']
        if abs(error) < .24:
            break
        gain *= amp(error * 1.13)
    # The listening copy includes a proper front cover and consistent track tags.
    tags = {'artist': 'Ninja Rush', 'album_artist': 'Ninja Rush', 'album': TITLE, 'title': title,
            'track': f'{index}/{len(TRACKS)}', 'genre': 'Soundtrack', 'TBPM': str(STAGES[stage][0])}
    metadata = [v for k, value in tags.items() for v in ['-metadata', f'{k}={value}']]
    cmd = ['ffmpeg', '-v', 'error', '-nostdin', '-y', '-i', str(source), '-i', str(COVER),
           '-map', '0:a:0', '-map', '1:v:0', '-map_metadata', '-1', '-codec:a', 'libmp3lame',
           '-b:a', '320k', '-codec:v', 'copy', '-id3v2_version', '3', *metadata,
           '-metadata:s:v', 'title=Album cover', '-metadata:s:v', 'comment=Cover (front)', str(file)]
    sp.run(cmd, check=True)
    stats = meter(file)
    stats.update(title=title, seconds=round(len(audio)/SR, 5), bpm=STAGES[stage][0])
    print(file.name, stats, flush=True)
    assert -18 < stats['I'] < -13 and stats['Peak'] < -.65
    return stats


def album():
    folder = 'Ninja Rush - Original Game Soundtrack/'
    release = ROOT / 'artifacts/release'
    release.mkdir(exist_ok=True, parents=True)
    playlist = ['#EXTM3U']
    with zipfile.ZipFile(release/'Ninja-Rush-Soundtrack.zip', 'w') as archive:
        # ZipInfo uses the ZIP epoch. Leave the local build time out of the digest.
        def put(name, data):
            entry = zipfile.ZipInfo(folder+name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data)
        put('Cover.jpg', COVER.read_bytes())
        for index, (_, title) in enumerate(TRACKS, 1):
            audio = OUT / f'{index:02} - {title}.mp3'
            put(audio.name, audio.read_bytes())
            playlist.append(audio.name)
        put('Play album.m3u8', '\n'.join(playlist)+'\n')


if __name__ == '__main__':
    if not COVER.is_file():
        raise FileNotFoundError('Missing album cover at '+str(COVER))
    if sys.argv[1:] == ['--pack']:
        album()
    else:
        report = [print_track(i, key, title) for i, (key, title) in enumerate(TRACKS, 1)
                  if not sys.argv[1:] or key in sys.argv[1:]]
        if len(report) == len(TRACKS):
            (OUT/'master.json').write_text(json.dumps(report, indent=2)+'\n')
            album()
