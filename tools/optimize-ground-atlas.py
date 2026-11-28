from PIL import Image
import json
import os
import shutil

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ATLAS_DIR = os.path.join(ROOT, 'assets', 'resources', 'sprites_atlas')
SRC = os.path.join(ATLAS_DIR, 'ground_atlas.png')
DATA = os.path.join(ATLAS_DIR, 'ground_atlas_data.json')
BACKUP = os.path.join(ROOT, 'build', 'optimized-assets')
os.makedirs(BACKUP, exist_ok=True)

# Preserve the original once so the art can be restored later.
backup_png = os.path.join(BACKUP, 'ground_atlas_original.png')
backup_json = os.path.join(BACKUP, 'ground_atlas_data_original.json')
if not os.path.exists(backup_png):
    shutil.copy2(SRC, backup_png)
if not os.path.exists(backup_json):
    shutil.copy2(DATA, backup_json)

# The source atlas is 1024x4096 (three 1024x1024 ground tiles).
# Keep the three tiles but use 512x512 per tile: the game viewport is 540 wide,
# so this preserves on-screen detail while cutting texture decode to ~3 MB.
old = Image.open(SRC).convert('RGBA')
new = Image.new('RGBA', (512, 1536), (0, 0, 0, 0))
for i in range(3):
    tile = old.crop((0, i * 1024, 1024, (i + 1) * 1024)).resize((512, 512), Image.LANCZOS)
    new.paste(tile, (0, i * 512))

# Palette PNG with alpha: roughly 60 KB instead of 4.1 MB.
quant = new.quantize(colors=256, method=Image.FASTOCTREE)
quant.save(SRC, optimize=True)

with open(DATA, 'w', encoding='utf-8') as f:
    json.dump({
        'width': 512,
        'height': 1536,
        'frames': {
            'ground_industrial': {'x': 0, 'y': 0, 'w': 512, 'h': 512},
            'ground_ruins': {'x': 0, 'y': 512, 'w': 512, 'h': 512},
            'ground_wasteland': {'x': 0, 'y': 1024, 'w': 512, 'h': 512},
        },
    }, f, separators=(',', ':'))

check = Image.open(SRC).convert('RGBA')
print('ground_atlas_resized', check.size, 'bytes', os.path.getsize(SRC), 'alpha', check.getchannel('A').getextrema())
print('ground_atlas_data', os.path.getsize(DATA), 'bytes')
