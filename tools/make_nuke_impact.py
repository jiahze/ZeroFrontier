"""Layer a low-frequency impact under the existing nuke explosion.

The output deliberately keeps the original sample rate, channel count and
sample count so the already-imported Cocos AudioClip metadata stays valid.
Run from the Cocos project root:
    python tools/make_nuke_impact.py
"""
from pathlib import Path
import shutil

import numpy as np
from scipy import signal
from scipy.io import wavfile

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "resources" / "audio" / "nuke_explosion.wav"
LIB = ROOT / "library" / "34" / "347c0aa4-1cf0-4b41-94ca-8dc24ba7cfef.wav"
BACKUP = ROOT / "tools" / "audio_backup" / "nuke_explosion_original.wav"

rate, data = wavfile.read(SRC)
orig_dtype = data.dtype
orig_shape = data.shape
if data.ndim == 2:
    mono = data.astype(np.float64).mean(axis=1)
else:
    mono = data.astype(np.float64)
mono /= max(1.0, np.abs(mono).max())
n = mono.shape[0]
t = np.arange(n, dtype=np.float64) / rate
rng = np.random.default_rng(20261127)

# A descending sub-bass "boom" with a fast transient, plus a slow rumble bed.
f0, f1 = 72.0, 26.0
sweep = f0 + (f1 - f0) * (t / max(t[-1], 1e-9))
phase = 2 * np.pi * np.cumsum(sweep) / rate
boom = np.sin(phase) * np.exp(-t * 1.65) * (1 - np.exp(-t * 90.0))
sub = np.sin(2 * np.pi * 27.0 * t) * np.exp(-((t - 0.55) / 0.9) ** 2) * 0.55

white = rng.normal(0.0, 1.0, n)
b_low, a_low = signal.butter(2, 120.0 / (rate / 2), btype="low")
b_mid, a_mid = signal.butter(2, 260.0 / (rate / 2), btype="low")
b_hi, a_hi = signal.butter(2, 1400.0 / (rate / 2), btype="high")
rumble = signal.lfilter(b_low, a_low, white) * np.exp(-t * 0.55)
thump = signal.lfilter(b_mid, a_mid, white) * np.exp(-t * 5.5)
crack = signal.lfilter(b_hi, a_hi, white) * np.exp(-t * 24.0) * 0.55

# Layer the original recording at reduced level so the new sub-bass is audible
# without making the whole clip clip or sound like a second explosion.
orig = mono * 0.62
synth = boom * 0.95 + sub * 0.65 + rumble * 0.45 + thump * 0.35 + crack * 0.55
mix = orig + synth
mix = np.tanh(mix * 1.18)
mix /= max(1e-9, np.abs(mix).max())
mix *= 0.96

# Short fades avoid a click at the start/end of the one-shot.
fade_n = max(1, int(rate * 0.004))
mix[:fade_n] *= np.linspace(0, 1, fade_n)
mix[-fade_n:] *= np.linspace(1, 0, fade_n)

BACKUP.parent.mkdir(parents=True, exist_ok=True)
if not BACKUP.exists():
    shutil.copy2(SRC, BACKUP)

out = (mix * 32767.0).astype(np.int16)
if data.ndim == 2:
    out = np.repeat(out[:, None], data.shape[1], axis=1)

wavfile.write(SRC, rate, out)
# The Cocos build reads the imported library copy as well; keep both in sync.
if LIB.exists():
    shutil.copy2(SRC, LIB)

rms = float(np.sqrt(np.mean(mix ** 2)))
print(f"wrote {SRC} bytes={SRC.stat().st_size} rate={rate} channels={orig_shape[1] if len(orig_shape) > 1 else 1} samples={n} rms={rms:.4f} peak={float(np.abs(mix).max()):.4f}")
