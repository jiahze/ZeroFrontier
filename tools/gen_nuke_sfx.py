"""Generate the nuke launcher / detonation SFX used by the TapTap build."""
import os
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "resources", "audio")
os.makedirs(OUT, exist_ok=True)


def fade(x, atk=0.01, rel=0.2):
    n = len(x)
    a = max(1, int(atk * SR))
    r = max(1, int(rel * SR))
    env = np.ones(n)
    env[:a] = np.linspace(0, 1, a)
    env[-r:] = np.linspace(1, 0, r)
    return x * env


def norm(x, peak=0.94):
    m = np.max(np.abs(x)) or 1.0
    return (x / m) * peak


def lowpass(x, cutoff):
    b, a = signal.butter(4, cutoff / (SR / 2), btype="low")
    return signal.lfilter(b, a, x)


def highpass(x, cutoff):
    b, a = signal.butter(4, cutoff / (SR / 2), btype="high")
    return signal.lfilter(b, a, x)


def launch():
    dur = 2.4
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # reactor spin-up: rising sine cluster and metallic overtones
    sweep = 38 + 52 * (t / dur) ** 1.4
    phase = 2 * np.pi * np.cumsum(sweep) / SR
    body = 0.55 * np.sin(phase) + 0.22 * np.sin(phase * 2.01 + 0.5) + 0.12 * np.sin(phase * 3.03)
    body *= np.clip(t / 0.55, 0, 1) * np.clip((dur - t) / 1.1, 0, 1)
    # steam / pressure noise
    rng = np.random.default_rng(42)
    noise = rng.normal(0, 1, len(t))
    hiss = highpass(noise, 900) * 0.12 * np.clip(t / 0.4, 0, 1) * np.clip((dur - t) / 1.6, 0, 1)
    # launch thump and metal clank at 0.72 s
    thump = signal.windows.hann(int(SR * 0.45)) * np.sin(2 * np.pi * (46 * np.linspace(0, 1, int(SR * 0.45))))
    thump = np.pad(thump, (int(0.72 * SR), len(t) - int(0.72 * SR) - len(thump)))
    clank = np.zeros(len(t))
    for f, d, g in [(1180, 0.22, 0.18), (1760, 0.16, 0.12), (2640, 0.1, 0.07)]:
        n = int(SR * d)
        clank[int(0.72 * SR):int(0.72 * SR) + n] += g * np.sin(2 * np.pi * f * np.arange(n) / SR) * np.exp(-np.arange(n) / (SR * d * 0.25))
    mix = body + hiss + thump * 0.75 + clank
    mix = fade(norm(mix), 0.02, 0.4)
    wavfile.write(os.path.join(OUT, "nuke_launch.wav"), SR, (mix * 32767).astype(np.int16))


def explosion():
    dur = 4.6
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    rng = np.random.default_rng(7)
    # sub bass pressure wave with pitch drop
    f0 = 58 * np.exp(-t / 0.8) + 26
    phase = 2 * np.pi * np.cumsum(f0) / SR
    sub = 0.75 * np.sin(phase) * np.exp(-t / 1.6)
    sub += 0.18 * np.sin(phase * 0.5 + 0.3) * np.exp(-t / 2.2)
    # brown-ish rumble, long tail
    raw = rng.normal(0, 1, len(t))
    rumble = lowpass(raw, 320) * 0.55
    rumble *= np.exp(-t / 2.4) * np.clip(t / 0.03, 0, 1)
    # initial crack / debris transient
    crack = highpass(rng.normal(0, 1, len(t)), 1800) * 0.28
    crack *= np.exp(-t / 0.07)
    # midrange fireball
    fire = lowpass(rng.normal(0, 1, len(t)), 1800) * 0.35
    fire *= np.exp(-t / 0.55) * np.clip(t / 0.02, 0, 1)
    # delayed echo tails
    echo = np.zeros(len(t))
    for delay, gain in [(0.42, 0.22), (0.86, 0.14), (1.5, 0.08)]:
        d = int(delay * SR)
        echo[d:] += rumble[:-d] * gain
    mix = sub + rumble + crack + fire + echo
    # gentle saturation for weight, then normalize
    mix = np.tanh(mix * 1.25)
    mix = fade(norm(mix), 0.005, 0.6)
    wavfile.write(os.path.join(OUT, "nuke_explosion.wav"), SR, (mix * 32767).astype(np.int16))


if __name__ == "__main__":
    launch()
    explosion()
    print("nuke sfx written to", OUT)
