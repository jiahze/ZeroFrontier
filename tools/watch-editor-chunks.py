"""Watch the Cocos editor script cache while a build regenerates it, and
repair CommonJS-in-SystemJS chunks as soon as they appear.
"""
import glob
import os
import re
import shutil
import time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
CHUNKS = os.path.join(ROOT, 'temp', 'programming', 'packer-driver', 'targets', 'editor', 'chunks')
TAIL = re.compile(r'\n    \}\n  \};\n\}\);(\n//# sourceMappingURL=.*)?\Z', re.S)


def patch(path: str) -> bool:
    try:
        with open(path, 'r', encoding='utf-8') as f:
            src = f.read()
    except OSError:
        return False
    # The editor-only `cce:/internal/x/cc` aggregate is generated as CommonJS
    # and cannot execute inside the build worker's SystemJS bridge. Re-export
    # the real preloaded `cc` module instead of its cc-fu aggregate.
    if os.path.basename(path).startswith('93ba276e'):
        if "var cc = require('cc')" in src:
            return False
        bridge = ('"use strict";\n'
                  'System.register([], function (_export, _context) {\n'
                  '  "use strict";\n'
                  '  return {\n'
                  '    setters: [],\n'
                  '    execute: function () {\n'
                  '      var cc = require(\'cc\');\n'
                  '      Object.keys(cc).forEach(function (key) {\n'
                  '        if (key !== "default" && key !== "__esModule") _export(key, cc[key]);\n'
                  '      });\n'
                  '    }\n'
                  '  };\n'
                  '});\n')
        try:
            with open(path, 'w', encoding='utf-8') as f:
                f.write(bridge)
            return True
        except OSError:
            return False
    if 'Object.defineProperty(exports' not in src or '_export(__cjsExports)' in src:
        return False
    backup = path + '.zfbackup'
    if not os.path.exists(backup):
        try:
            shutil.copy2(path, backup)
        except OSError:
            pass
    src = re.sub(r'\bexports\b', '__cjsExports', src)
    anchor = 'execute: function () {'
    if anchor not in src:
        return False
    src = src.replace(anchor, anchor + '\n      var __cjsExports = {};', 1)
    match = TAIL.search(src)
    if not match:
        return False
    src = src[:match.start()] + '\n      _export(__cjsExports);' + src[match.start():]
    try:
        with open(path, 'w', encoding='utf-8') as f:
            f.write(src)
    except OSError:
        return False
    return True


deadline = time.time() + 120
seen = {}
while time.time() < deadline:
    for path in glob.glob(os.path.join(CHUNKS, '**', '*.js'), recursive=True):
        try:
            mtime = os.path.getmtime(path)
        except OSError:
            continue
        if seen.get(path) == mtime:
            continue
        seen[path] = mtime
        if patch(path):
            print('PATCHED', path, flush=True)
    time.sleep(0.15)
print('WATCH_DONE', flush=True)
