# ניגון חסידי מקורי (סולם "פריגי", D freygish), מסונתז בקוד: לחן, בס, קצב וקול מצמצם.
# הלחן מולחן כאן במיוחד, ולכן אין בו שום זכויות יוצרים של אף אחד.
# שימוש: python3 scripts/ad-music.py out.wav
import sys
import wave

import numpy as np

SR = 44100
BPM = 112
BEAT = 60.0 / BPM


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def adsr(n, a=0.012, r=0.14, sustain=0.75):
    env = np.ones(n) * sustain
    a_n = min(n, int(a * SR))
    r_n = min(n, int(r * SR))
    env[:a_n] = np.linspace(0, 1, a_n)
    if a_n < n:
        env[a_n:a_n + int(0.06 * SR)] = np.linspace(1, sustain, min(n - a_n, int(0.06 * SR)))
    env[-r_n:] *= np.linspace(1, 0, r_n)
    return env


def lead(freq, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t * 4)
    ph = 2 * np.pi * freq * np.cumsum(vib) / SR
    sig = sum(np.sin(h * ph) / (h ** 1.15) * (1 if h % 2 else 0.8) for h in range(1, 9))
    return sig * adsr(n) * 0.20


def bass(freq, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * 2 * freq * t)
    return sig * adsr(n, a=0.008, r=0.08, sustain=0.6) * 0.34


def stab(notes, dur=0.16):
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = sum(np.sin(2 * np.pi * midi(m) * t) + 0.3 * np.sin(4 * np.pi * midi(m) * t) for m in notes)
    return sig * np.exp(-t * 14) * 0.07


def kick():
    n = int(0.18 * SR)
    t = np.arange(n) / SR
    f = 50 + 90 * np.exp(-t * 35)
    env = np.exp(-t * 18) * np.minimum(1, t * 400) * np.minimum(1, (n - np.arange(n)) / (0.02 * SR))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env * 0.42


def clap(rng):
    n = int(0.11 * SR)
    t = np.arange(n) / SR
    noise = np.diff(rng.standard_normal(n + 1))  # הדגשת תדרים גבוהים
    return noise * np.exp(-t * 45) * 0.035


# D freygish: D Eb F# G A Bb C D
A = [(69, .5), (70, .5), (69, .5), (67, .5), (66, 1), (67, .5), (69, .5),
     (66, .5), (63, .5), (62, 1), (63, .5), (66, .5), (67, 1)]
B = [(74, 1), (72, .5), (70, .5), (69, 1), (70, .5), (72, .5),
     (70, .5), (69, .5), (67, .5), (66, .5), (63, 1), (62, 1)]
MELODY = A + B + A + B
BARS = 8
CHORDS = [[62, 66, 69], [63, 67, 70], [67, 70, 74], [69, 73, 76]] * 2
BASS = [(38, 0), (39, 0), (43, 0), (45, 0)] * 2


def main(out):
    total = BARS * 4 * BEAT + 2.2
    buf = np.zeros(int(total * SR) + SR)
    rng = np.random.default_rng(7)

    def put(sig, start):
        i = int(start * SR)
        buf[i:i + len(sig)] += sig[: len(buf) - i]

    pos = 0.0
    for m, b in MELODY:
        put(lead(midi(m), b * BEAT * 0.97), pos)
        pos += b * BEAT
    # סיום: D ארוך
    put(lead(midi(62), 2.0), pos)

    for bar in range(BARS):
        t0 = bar * 4 * BEAT
        root = BASS[bar][0]
        put(bass(midi(root), BEAT * 0.9), t0)
        put(bass(midi(root + (7 if bar % 2 else 0)), BEAT * 0.9), t0 + 2 * BEAT)
        for beat in (0, 2):
            put(kick(), t0 + beat * BEAT)
        for beat in (1, 3):
            put(clap(rng), t0 + beat * BEAT)
            put(stab(CHORDS[bar]), t0 + beat * BEAT + BEAT * 0.5)
    put(bass(midi(38), 2.0), BARS * 4 * BEAT)
    put(kick(), BARS * 4 * BEAT)

    # הדהוד פשוט
    wet = np.zeros_like(buf)
    for delay, gain in ((0.17, 0.28), (0.29, 0.20), (0.43, 0.13)):
        d = int(delay * SR)
        wet[d:] += buf[:-d] * gain
    buf = buf + wet

    # מסנן מעביר-נמוכים עדין (~5kHz) שמרכך חריקות
    a = 0.45
    for i in range(1, len(buf)):
        buf[i] = a * buf[i] + (1 - a) * buf[i - 1]
    fade = int(0.15 * SR)
    buf[:fade] *= np.linspace(0, 1, fade)
    tail = int(1.2 * SR)
    end = int(total * SR)
    buf = buf[:end]
    buf[-tail:] *= np.linspace(1, 0, tail)
    peak = np.max(np.abs(buf))
    buf = buf / peak * 0.85
    pcm = (buf * 32767).astype(np.int16)
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(f"{out}: {len(pcm) / SR:.2f}s peak={np.max(np.abs(pcm)) / 32767:.2f}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "music.wav")
