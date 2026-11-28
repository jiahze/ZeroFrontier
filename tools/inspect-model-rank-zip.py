import zipfile, hashlib, os
p = r'D:\GameProject\1\ZeroFrontier_Batch01\ZeroFrontier_Cocos\build\TapBuildModelRank\game.zip'
z = zipfile.ZipFile(p)
print('size', os.path.getsize(p))
print('sha', hashlib.sha256(open(p, 'rb').read()).hexdigest().upper())
print('entries', len(z.namelist()))
print('uncompressed', sum(i.file_size for i in z.infolist()))
print(z.read('game.json').decode('utf-8'))
hits = []
for n in z.namelist():
    if n.endswith('.js'):
        t = z.read(n)
        if b'getLeaderboardManager' in t or 'TapTap 联网榜'.encode('utf-8') in t or b'charSkin' in t:
            hits.append(n)
print('code_files', hits)
