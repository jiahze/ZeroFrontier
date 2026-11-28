from playwright.sync_api import sync_playwright
import json

BASE = "http://127.0.0.1:8768/"
OUT = r"D:\GameProject\1\ZeroFrontier_Batch01\build\online_guest_real_bullet.png"

HOST_JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.onlineKind='coop'; c.beginOnlineRun('host');
  c.onlineConnected=true; c.onlineRemoteHp=c.maxHp; c.onlineRemoteReady=true;
  c.setOnlineRemoteTarget(90,0,Math.PI);
  c.enemies.length=0; c.enemyBullets.length=0; c.spawnTimer=999;
  c.spawnEnemy('mech_welder', {x:320, y:0});
  for (const e of c.enemies) { e.hp=e.maxHp=9999; e.attack=0; }
  const snaps=[];
  c.onlineManager={sendCustomMessage:(arg)=>{ try { const m=JSON.parse(arg.data.msg); if (m.t==='snap') snaps.push(m); } catch(e){} }};
  for (let i=0;i<100;i++) {
    c.update(0.05);
    const eb=typeof c.buildOnlineSnapshot().eb==='string'?c.buildOnlineSnapshot().eb.split(';').filter(Boolean):[];
    // Pick a frame where a bullet is near the guest at x=90.
    for (const row of eb) {
      const a=row.split(',');
      const bx=Number(a[1]), by=Number(a[2]);
      if (Math.abs(bx-90)<80 && Math.abs(by)<90) {
        snaps.push({captured:i, snap:c.buildOnlineSnapshot()});
      }
    }
  }
  const chosen = snaps.length ? snaps[snaps.length-1].snap : (snaps.length?snaps[snaps.length-1]:null);
  return {chosen, count:snaps.length, hostBullets:c.enemyBullets.length};
}'''

GUEST_JS = r'''(snap) => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.onlineKind='coop'; c.beginOnlineRun('guest');
  c.onlineConnected=true; c.onlineRole='guest';
  c.applyOnlineSnapshot(snap);
  c.mode='playing'; c.update(0.016); c.drawWorldFx(); c.drawHud();
  return {bullets:c.enemyBullets.length, first:c.enemyBullets[0]||null, px:c.px, py:c.py, camX:c.camX};
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    host = b.new_page(viewport={"width": 412, "height": 915})
    host.goto(BASE)
    host.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    host_result = host.evaluate(HOST_JS)
    print('host', {k: host_result[k] for k in ('count','hostBullets')})
    snap = host_result.get('chosen')
    if not snap:
        raise SystemExit('no snapshot with near-guest bullet')
    guest = b.new_page(viewport={"width": 412, "height": 915})
    guest.goto(BASE)
    guest.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    print('guest', guest.evaluate(GUEST_JS, snap))
    guest.screenshot(path=OUT)
    print(OUT)
    b.close()
