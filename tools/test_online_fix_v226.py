from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8769/"

JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  if (!c) return {error:'component not found'};
  c.startRun(true, false, false);
  c.enemyBullets.length=0; c.enemies.length=0; c.bullets.length=0; c.onlineBulletHitIds.clear();
  c.onlineStarted=true; c.onlineKind='coop'; c.onlineRole='guest';
  c.controlMode='manual'; c.weaponIndex=0; c.mode='playing';
  c.playerHp=c.maxHp; c.hudHpVisual=c.maxHp; c.invuln=0; c.onlineHurtQueue=0; c.spawnTimer=999;
  c.applyOnlineSnapshot({x:0,y:0,aim:0,hp:c.maxHp,ghp:c.maxHp,gm:c.maxHp,kills:0,el:0,e:[],eb:[
    {i:77,x:c.px+8,y:c.py,vx:0,vy:0,l:3,d:10,r:5,b:0}
  ],p:[],end:false});
  const visible=c.enemyBullets.length;
  c.stepGame(0.016, false);
  const afterFirst={hp:c.playerHp, eb:c.enemyBullets.length, hurt:c.onlineHurtQueue, hitId:c.onlineBulletHitIds.has(77)};
  c.applyOnlineSnapshot({x:0,y:0,aim:0,hp:c.maxHp,ghp:c.maxHp,gm:c.maxHp,kills:0,el:0,e:[],eb:[
    {i:77,x:c.px+8,y:c.py,vx:0,vy:0,l:3,d:10,r:5,b:0}
  ],p:[],end:false});
  c.stepGame(0.016, false);
  const afterRepeat={hp:c.playerHp, eb:c.enemyBullets.length, hurt:c.onlineHurtQueue};

  // Upgrade overlay must not suppress firing.
  c.mode='upgrade'; c.manualFiring=true; c.manualFireId=1; c.shotTimer=0;
  c.bullets.length=0; c.playerHp=c.maxHp; c.enemyBullets.length=0; c.enemyBullets.length=0;
  c.stepGame(0.016, false);
  const upgradeFire={bullets:c.bullets.length, mode:c.mode, firing:c.manualFiring};

  // Host snapshot must carry the visible projectile list.
  c.mode='playing'; c.onlineRole='host'; c.onlineStarted=true; c.onlineKind='coop'; c.onlineConnected=true;
  c.onlineSnapshotTimer=0; c.enemyBullets.length=0;
  c.enemyBullets.push({id:99,x:1,y:2,vx:3,vy:4,life:2,damage:10,radius:5,boss:false});
  const sent=[]; c.sendOnline=(m)=>{sent.push(m)};
  c.updateOnlineComms(0.2);
  const snap=sent.find(m=>m.t==='snap');

  // Co-op pause wording.
  c.onlineStarted=true; c.onlineKind='coop'; c.openPauseOverlay(false);
  const coopQuit=c.labels.pQuit ? c.labels.pQuit.string : null;
  c.mode='playing'; c.onlineKind='pvp'; c.openPauseOverlay(false);
  const pvpQuit=c.labels.pQuit ? c.labels.pQuit.string : null;
  const ebRows = snap && typeof snap.eb === 'string' ? snap.eb.split(';').filter(Boolean) : [];
  return {visible, afterFirst, afterRepeat, upgradeFire, hostSnap: snap ? {eb: ebRows.length, id: ebRows[0] ? Number(ebRows[0].split(',')[0]) : 0, bytes: JSON.stringify(snap).length} : null, coopQuit, pvpQuit};
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    print(page.evaluate(JS))
    b.close()

