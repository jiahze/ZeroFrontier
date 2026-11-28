import json
import os
import shutil

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
CFG = os.path.join(ROOT, 'settings', 'v2', 'packages', 'engine.json')
BACKUP = os.path.join(ROOT, 'build', 'optimized-assets')
os.makedirs(BACKUP, exist_ok=True)

# These modules are not referenced by the game: it draws with Graphics and Label,
# uses no Spine/DragonBones/TiledMap/Video/WebView/Particle/Box2D content.
DROP = {
    'animation', 'tween', 'rich-text', 'mask', 'physics-2d-box2d', 'particle-2d', 'tiled-map',
    'spine', 'spine-3.8', 'dragon-bones', 'video', 'webview',
}

backup = os.path.join(BACKUP, 'engine_original.json')
if not os.path.exists(backup):
    shutil.copy2(CFG, backup)

with open(CFG, 'r', encoding='utf-8') as f:
    cfg = json.load(f)

config = cfg['modules']['configs']['defaultConfig']
for key in DROP:
    if key in config.get('cache', {}):
        config['cache'][key]['_value'] = False
config['includeModules'] = [m for m in config.get('includeModules', []) if m not in DROP]

with open(CFG, 'w', encoding='utf-8') as f:
    json.dump(cfg, f, indent=2, ensure_ascii=False)
print('engine_modules', config['includeModules'])
print('dropped', sorted(DROP))
