from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8769/"
OUT = r"D:\GameProject\1\ZeroFrontier_Batch01\build\online_guest_v226_visible.png"
OUT2 = r"D:\GameProject\1\ZeroFrontier_Batch01\build\online_coop_shared_camera.png"

HOST_JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.onlineKind='coop'; c.beginOnlineRun('host');
  c.onlineConnected=true; c.onlineRemoteHp=c.maxHp; c.onlineRemoteReady=true;
  c.setOnlineRemoteTarget(90,0,Math.PI);
  c.enemies.length=0; c.enemyBullets.length=0; c.spawnTimer=999;
  c.spawnEnemy('mech_welder', {x:320, y:0});
  for (const e of c.enemies) { e.hp=e.maxHp=9999; e.attack=0; }
  const snaps=[]; const candidates=[];
  c.onlineManager={sendCustomMessage:(arg)=>{ try { const m=JSON.parse(arg.data.msg); if (m.t==='snap') snaps.push(m); } catch(e){} }};
  for (let i=0;i<100;i++) {
    c.update(0.05);
    const snap=c.buildOnlineSnapshot();
    const eb=typeof snap.eb==='string'?snap.eb.split(';').filter(Boolean):[];
    for (const row of eb) {
      const a=row.split(','); const bx=Number(a[1]), by=Number(a[2]);
      if (Math.abs(bx-90)<95 && Math.abs(by)<90) candidates.push(snap);
    }
  }
  // Advance host camera long enough to settle at the shared co-op midpoint.
  for (let i=0;i<20;i++) c.update(0.05);
  return {chosen: candidates.length?candidates[candidates.length-1]:null, count:candidates.length, hostCamX:c.camX, hostCamY:c.camY};
}'''

GUEST_JS = r'''(payload) => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.onlineKind='coop'; c.beginOnlineRun('guest');
  c.onlineConnected=true; c.onlineRole='guest';
  c.applyOnlineSnapshot(payload.snap);
  c.mode='playing';
  for (let i=0;i<12;i++) c.update(0.05);
  c.drawWorldFx(); c.drawHud();
  return {bullets:c.enemyBullets.length, first:c.enemyBullets[0]||null, px:c.px, py:c.py, camX:c.camX, camY:c.camY, remoteX:c.onlineRemoteTargetX, remoteY:c.onlineRemoteTargetY};
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    host = b.new_page(viewport={"width": 412, "height": 915})
    host.goto(BASE)
    host.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    hr = host.evaluate(HOST_JS)
    print('host', {k:hr[k] for k in ('count','hostCamX','hostCamY')})
    if not hr.get('chosen'):
        raise SystemExit('no near-guest bullet snapshot')
    guest = b.new_page(viewport={"width": 412, "height": 915})
    guest.goto(BASE)
    guest.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    gr = guest.evaluate(GUEST_JS, {'snap': hr['chosen']})
    print('guest', gr)
    guest.screenshot(path=OUT)
    print(OUT)
    b.close()
