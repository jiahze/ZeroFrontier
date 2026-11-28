from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8769/"

HOST = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.startRun(true,false,false);
  c.onlineStarted=true; c.onlineKind='coop'; c.onlineRole='host'; c.onlineConnected=true;
  c.onlineSnapshotTimer=0; c.onlineSendTimer=0; c.onlineDroppedPackets=0;
  c.enemies=[]; c.enemyBullets=[]; c.pickups=[];
  for (let i=0;i<24;i++) c.enemies.push({id:i+1,kind:i===0?'boss_dune':'mech_welder',x:(i-12)*40,y:(i%2?180:-180),hp:50+i,maxHp:100,radius:14,boss:i===0?1:0,used:true});
  for (let i=0;i<32;i++) c.enemyBullets.push({id:1001+i,x:(i-16)*30,y:120-(i%4)*20,vx:i%2?220:-220,vy:i%3?160:-160,life:1+(i%30)/10,damage:10+i,radius:i%5===0?7:5,boss:i%8===0});
  for (let i=0;i<10;i++) c.pickups.push({id:3001+i,x:i*20,y:-100+i*11,kind:'buff',buff:'power',life:10+i,seed:1});
  const sent=[]; c.onlineManager={sendCustomMessage:(arg)=>sent.push(arg.data.msg)};
  c.updateOnlineComms(0.2);
  const msg=sent.find(m=>{try{return JSON.parse(m).t==='snap'}catch(e){return false}});
  return {msg, bytes:msg.length, dropped:c.onlineDroppedPackets};
}'''

GUEST = r'''(hostMsg) => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.startRun(false,false,false);
  c.onlineStarted=true; c.onlineKind='coop'; c.onlineRole='guest';
  c.mode='playing'; c.enemies.length=0; c.enemyBullets.length=0; c.pickups.length=0;
  c.onlineBulletHitIds.clear();
  const errors=[];
  let snap=null;
  try { snap=JSON.parse(hostMsg); c.applyOnlineSnapshot(snap); } catch(e) { errors.push(String(e)); }
  return {
    bytes:hostMsg.length,
    bullets:c.enemyBullets.length,
    enemies:c.enemies.length,
    firstEnemy:c.enemies[0] ? {kind:c.enemies[0].kind,boss:c.enemies[0].boss,hp:c.enemies[0].hp} : null,
    bossCount:c.enemies.filter(e=>e.boss).length,
    firstBullet:c.enemyBullets[0] ? {id:c.enemyBullets[0].id,life:c.enemyBullets[0].life} : null,
    errors
  };
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    host = b.new_page(viewport={"width": 412, "height": 915})
    host.goto(BASE)
    host.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    h = host.evaluate(HOST)
    guest = b.new_page(viewport={"width": 412, "height": 915})
    guest.goto(BASE)
    guest.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    g = guest.evaluate(GUEST, h["msg"])
    print({"host": {"bytes": h["bytes"], "dropped": h["dropped"]}, "guest": g})
    b.close()

