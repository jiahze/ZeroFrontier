import json
import os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SRC = os.path.join(ROOT, 'assets', 'art_source', 'sprites')
OUT = os.path.join(ROOT, 'assets', 'resources', 'sprites_atlas')
PAD = 2

files = sorted([f for f in os.listdir(SRC) if f.lower().endswith('.png')])
all_images = []
for f in files:
    all_images.append((os.path.splitext(f)[0], Image.open(os.path.join(SRC, f)).convert('RGBA')))

grounds = [(n, im) for n, im in all_images if n.startswith('ground_')]
smalls = [(n, im) for n, im in all_images if not n.startswith('ground_')]

def pack(items, max_w, max_h, pad):
    items = sorted(items, key=lambda kv: (-kv[1].height, -kv[1].width, kv[0]))
    x = y = 0
    row_h = 0
    placements = {}
    for name, im in items:
        w, h = im.size
        if w + pad * 2 > max_w:
            return None
        if x + w + pad > max_w:
            x = 0
            y += row_h + pad
            row_h = 0
        if y + h + pad > max_h:
            return None
        placements[name] = (x + pad, y + pad, w, h)
        x += w + pad * 2
        row_h = max(row_h, h)
    return placements, y + row_h + pad

def write_atlas(name, items, pad=PAD, max_sizes=None):
    packed = None
    for mw, mh in (max_sizes or ((1024, 1024), (1024, 4096), (2048, 1024), (2048, 2048), (2048, 4096))):
        packed = pack(items, mw, mh, pad)
        if packed:
            max_w, max_h = mw, mh
            break
    if not packed:
        raise SystemExit(name + ' does not fit')
    placements, used_h = packed
    atlas_h = 64
    while atlas_h < used_h:
        atlas_h *= 2
    atlas_h = min(max_h, atlas_h)
    atlas = Image.new('RGBA', (max_w, atlas_h), (0, 0, 0, 0))
    for n, im in items:
        x, y, w, h = placements[n]
        atlas.paste(im, (x, y))
    atlas.save(os.path.join(OUT, name + '.png'), optimize=True)
    data = {
        'width': max_w,
        'height': atlas_h,
        'frames': {n: {'x': x, 'y': y, 'w': w, 'h': h} for n, (x, y, w, h) in placements.items()},
    }
    with open(os.path.join(OUT, name + '_data.json'), 'w', encoding='utf-8') as fp:
        json.dump(data, fp, ensure_ascii=False, separators=(',', ':'))
    print(name, max_w, atlas_h, 'frames', len(placements), 'bytes', os.path.getsize(os.path.join(OUT, name + '.png')))

os.makedirs(OUT, exist_ok=True)
write_atlas('atlas', smalls)
write_atlas('ground_atlas', grounds, pad=0, max_sizes=((512, 4096), (1024, 4096)))
