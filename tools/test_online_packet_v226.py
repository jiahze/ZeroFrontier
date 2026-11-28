from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8769/"

JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  if (!c) return {error:'component not found'};
  c.startRun(true, false, false);
  c.onlineStarted=true; c.onlineKind='coop'; c.onlineRole='host'; c.onlineConnected=true;
  c.onlineSnapshotTimer=0; c.onlineSendTimer=0; c.onlineDroppedPackets=0;
  c.enemies=[]; c.enemyBullets=[]; c.pickups=[];
  c.onlineRemoteTargetX=0; c.onlineRemoteTargetY=0;

  // Worst-case host state: full enemy list, 32 live enemy rounds, 10 buffs.
  for (let i=0;i<24;i++) c.enemies.push({id:i+1,kind:i===0?'boss_dune':'mech_welder',x:(i-12)*40,y:(i%2?180:-180),hp:50+i,maxHp:100,radius:14,boss:i===0?1:0,used:true});
  for (let i=0;i<32;i++) c.enemyBullets.push({id:1001+i,x:(i-16)*30,y:120-(i%4)*20,vx:i%2?220:-220,vy:i%3?160:-160,life:1+(i%30)/10,damage:10+i,radius:i%5===0?7:5,boss:i%8===0});
  for (let i=0;i<10;i++) c.pickups.push({id:3001+i,x:i*20,y:-100+i*11,kind:'buff',buff:'power',life:10+i,seed:1});

  const legacy={
    t:'snap',x:0,y:0,aim:0,hp:100,ghp:100,gm:100,kills:0,el:1,
    e:c.enemies.map(e=>({i:e.id,k:e.kind,x:e.x,y:e.y,h:e.hp,m:e.maxHp,r:e.radius,b:e.boss})),
    eb:c.enemyBullets.map(b=>({i:b.id,x:b.x,y:b.y,vx:b.vx,vy:b.vy,l:b.life,d:b.damage,r:b.radius,b:b.boss?1:0})),
    p:c.pickups.map(p=>({i:p.id,x:p.x,y:p.y,b:p.buff,l:p.life})),
    end:false,
  };
  const sent=[];
  c.onlineManager={sendCustomMessage:(arg)=>{ sent.push(arg.data.msg); }};
  c.updateOnlineComms(0.2);
  const snapMsg=sent.find(m=>{ try { return JSON.parse(m).t==='snap'; } catch(e){ return false; } });
  const snap=snapMsg ? JSON.parse(snapMsg) : null;

  const host={
    legacyBytes:JSON.stringify(legacy).length,
    packetBytes:snapMsg ? snapMsg.length : 0,
    lastSnapshotBytes:c.onlineLastSnapshotBytes,
    dropped:c.onlineDroppedPackets,
    enemyRows:snap ? String(snap.e).split(';').filter(Boolean).length : 0,
    bulletRows:snap ? String(snap.eb).split(';').filter(Boolean).length : 0,
    pickupRows:snap ? String(snap.p).split(';').filter(Boolean).length : 0,
    underLimit:!!snapMsg && snapMsg.length<=1980,
    underBudget:c.onlineLastSnapshotBytes<=1900,
    firstBulletRow:snap ? String(snap.eb).split(';')[0] : null,
  };

  // Decode the exact compact payload on a guest. This is the wire path the
  // real guest uses after receiving a snap packet.
  c.onlineStarted=true; c.onlineKind='coop'; c.onlineRole='guest'; c.enemyBullets.length=0;
  c.onlineBulletHitIds.clear();
  const decodeError=[];
  try { c.syncOnlineEnemyBullets(snap ? snap.eb : ''); } catch(e) { decodeError.push(String(e)); }
  const guest={
    bullets:c.enemyBullets.length,
    first:c.enemyBullets[0] ? {id:c.enemyBullets[0].id,x:c.enemyBullets[0].x,life:c.enemyBullets[0].life,damage:c.enemyBullets[0].damage,boss:c.enemyBullets[0].boss} : null,
    bossCount:c.enemyBullets.filter(b=>b.boss).length,
    errors:decodeError,
  };

  // Compact row -> visible bullet -> damage -> repeat snapshot does not revive it.
  c.enemies.length=0; c.pickups.length=0;
  c.mode='playing'; c.playerHp=c.maxHp; c.hudHpVisual=c.maxHp; c.invuln=0;
  c.onlineHurtQueue=0; c.enemyBullets.length=0; c.onlineBulletHitIds.clear();
  const hitRow=`9001,${Math.round(c.px)+8},${Math.round(c.py)},0,0,30,10,5,0`;
  c.syncOnlineEnemyBullets(hitRow);
  c.stepGame(0.016,false);
  const firstHit={visible:c.enemyBullets.length,hp:c.playerHp,hurt:c.onlineHurtQueue,hitId:c.onlineBulletHitIds.has(9001)};
  c.syncOnlineEnemyBullets(hitRow);
  c.stepGame(0.016,false);
  const repeatHit={visible:c.enemyBullets.length,hp:c.playerHp,hurt:c.onlineHurtQueue};
  guest.hit=firstHit; guest.repeat=repeatHit;
  return {host,guest,allMessages:sent.length};
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    print(page.evaluate(JS))
    b.close()

