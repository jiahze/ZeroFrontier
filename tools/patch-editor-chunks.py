"""Repair Cocos 3.8.8 editor cache chunks that were generated as CommonJS
inside System.register wrappers. This is a local editor-cache workaround; it
does not touch the game source or the built package.
"""
import glob
import os
import re
import shutil

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
CHUNKS = os.path.join(ROOT, 'temp', 'programming', 'packer-driver', 'targets', 'editor', 'chunks')
TAIL = re.compile(r'\n    \}\n  \};\n\}\);(\n//# sourceMappingURL=.*)?\Z', re.S)


def patch(path: str) -> bool:
    with open(path, 'r', encoding='utf-8') as f:
        src = f.read()
    if 'Object.defineProperty(exports' not in src or '_export(__cjsExports)' in src:
        return False
    backup = path + '.zfbackup'
    if not os.path.exists(backup):
        shutil.copy2(path, backup)
    src = re.sub(r'\bexports\b', '__cjsExports', src)
    anchor = 'execute: function () {'
    if anchor not in src:
        return False
    src = src.replace(anchor, anchor + '\n      var __cjsExports = {};', 1)
    match = TAIL.search(src)
    if not match:
        return False
    src = src[:match.start()] + '\n      _export(__cjsExports);' + src[match.start():]
    with open(path, 'w', encoding='utf-8') as f:
        f.write(src)
    return True


count = 0
for path in glob.glob(os.path.join(CHUNKS, '**', '*.js'), recursive=True):
    if patch(path):
        count += 1
        print('PATCHED', path)
print('TOTAL', count)
