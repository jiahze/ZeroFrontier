import zipfile, hashlib, os
p = r'D:\GameProject\1\ZeroFrontier_Batch01\build\ZeroFrontier_TapTap_1.2.3_game.zip'
z = zipfile.ZipFile(p)
print('size', os.path.getsize(p))
print('sha', hashlib.sha256(open(p, 'rb').read()).hexdigest().upper())
print('entries', len(z.namelist()))
print('uncompressed', sum(i.file_size for i in z.infolist()))
print(z.read('game.json').decode('utf-8'))
for sig in [b'drawWeaponModel', b'weaponBodyColor', b'gunLenFor', b'charSkin', b'getLeaderboardManager', '无限火力'.encode('utf-8')]:
    hits = []
    for n in z.namelist():
        if n.endswith('.js') and sig in z.read(n):
            hits.append(n)
    print(sig.decode('utf-8', 'ignore'), hits)
