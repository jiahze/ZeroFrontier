import os
import shutil
import subprocess

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
AUDIO = os.path.join(ROOT, 'assets', 'resources', 'audio')
BACKUP = os.path.join(ROOT, 'build', 'optimized-assets', 'audio_original')
TMP = os.path.join(ROOT, 'build', 'audio-tmp')
LAME = r'D:\MinGW\bin\lame.exe'
os.makedirs(BACKUP, exist_ok=True)
os.makedirs(TMP, exist_ok=True)

for name in ('bgm_explore.mp3', 'bgm_boss.mp3'):
    src = os.path.join(AUDIO, name)
    backup = os.path.join(BACKUP, name)
    if not os.path.exists(backup):
        shutil.copy2(src, backup)
    wav = os.path.join(TMP, name + '.wav')
    subprocess.run([LAME, '--decode', src, wav], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    subprocess.run([LAME, '-b', '48', '-m', 'm', '--quiet', wav, src], check=True)
    os.remove(wav)
    print(name, 'bytes', os.path.getsize(src))
