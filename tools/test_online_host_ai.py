from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8768/"

JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.mapId='industrial'; c.startRun(false,false,false);
  c.onlineStarted=true; c.onlineKind='coop'; c.onlineRole='host'; c.onlineConnected=true;
  c.onlineSnapshotTimer=0; c.onlineSendTimer=0;
  c.mode='playing'; c.spawnTimer=999; c.enemies.length=0; c.enemyBullets.length=0;
  c.onlineManager={sendCustomMessage:(arg)=>{ try { const m=JSON.parse(arg.data.msg); if (m.t==='snap') { c.__snaps=c.__snaps||[]; c.__snaps.push(m); c.__lastSnap=m; } } catch(e){} }};
  c.spawnEnemy('mech_welder', {x:c.px+220, y:c.py+80});
  for (const e of c.enemies) { e.hp=e.maxHp=9999; e.attack=0; }
  let shots=[];
  for (let i=0;i<80;i++) {
    c.update(0.05);
    if (c.enemyBullets.length) shots.push(c.enemyBullets.length);
  }
  const snaps=c.__snaps||[];
  const snapEbs=snaps.map(s=>typeof s.eb==='string'?s.eb.split(';').filter(Boolean).length:0);
  const snap=c.__lastSnap;
  const ebRows=snap && typeof snap.eb==='string' ? snap.eb.split(';').filter(Boolean) : [];
  return {
    hostBullets:c.enemyBullets.length,
    maxHostBullets:shots.length?Math.max(...shots):0,
    snapBytes:snap?JSON.stringify(snap).length:0,
    snapEb:ebRows.length,
    firstEb:ebRows[0]||null,
    snapEnemies:snap&&snap.e?String(snap.e).split(';').length:0,
    snapCount:snaps.length,
    snapEbMax:snapEbs.length?Math.max(...snapEbs):0,
    snapEbs:snapEbs,
  };
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    print(page.evaluate(JS))
    b.close()
