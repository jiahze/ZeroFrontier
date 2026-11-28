import os
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8766/"
OUT = r"D:\GameProject\1\ZeroFrontier_Batch01\build\promo-v223"
os.makedirs(OUT, exist_ok=True)

MAP_SHOTS = [
    ("04_wasteland", "wasteland", "dust_walker", "dust_brute", "裂口暴君"),
    ("05_industrial", "industrial", "mech_welder", "mech_hydra", "熔炉镇压者"),
    ("06_ruins", "ruins", "ember_walker", "ember_bomber", "焚城巨像"),
    ("07_metro", "metro", "metro_crawler", "metro_stalker", "深渊巢母"),
    ("08_core", "core", "core_spore", "core_hulk", "熔核吞噬者"),
]

PREP = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  if (!c) return {error:'component not found'};
  window.__zf=c;
  c.save.wins=3; c.save.coins=8888; c.save.bestTime=420; c.save.runs=6; c.save.totalKills=1280;
  c.save.onlineCoopBest=382; c.save.onlinePvpBest=126; c.save.onlineRuns=8;
  c.save.ownedChars=['ranger','medic','scout','heavy','engineer','ghost'];
  c.save.ownedMaps=['wasteland','industrial','ruins','metro','core'];
  c.save.ownedWeapons=['pistol','rifle','shotgun','sniper','rocket','smg','rail','grenade','nuke'];
  c.save.character='ranger'; c.save.map='wasteland'; c.save.weapon='rifle';
  c.save.endlessTimes={'wasteland':[{t:382,name:'幸存者',id:'ZF-0001'}]};
  c.charId='ranger'; c.mapId='wasteland'; c.weaponIndex=1;
  c.refreshMenu();
  return {mode:c.mode};
}'''

MENU_TAP = r'''() => {
  const c=window.__zf;
  c.toMenu();
  c.refreshMenu();
  c.setMode('menu');
  c.playBgm('bgm_menu');
  return {mode:c.mode};
}'''

ONLINE_TAP = r'''() => {
  const c=window.__zf;
  c.onlineToast=''; c.onlineStatus='双人合作 · 创建房间或加入好友';
  c.coopLbStatus='ready';
  c.coopLbRows=[
    {rank:1,name:'夜行者',score:512},
    {rank:2,name:'铁壁阿岚',score:498},
    {rank:3,name:'拾荒者K',score:463},
    {rank:4,name:'小灯',score:447},
    {rank:5,name:'幸存者',score:382},
  ];
  c.coopLbMessage='TapTap 双人合作榜 · 已同步';
  c.setMode('onlineMenu');
  c.refreshOnlineBoard();
  return {mode:c.mode, title:(c.labels.oTitle ? c.labels.oTitle.string : null)};
}'''

FRIEND_TAP = r'''() => {
  const c=window.__zf;
  c.friendRoomKind='coop'; c.friendRoomCode='482731'; c.friendWaiting=true;
  c.friendCreatePending=false; c.friendJoinPending=false; c.onlineRole='host';
  c.onlineStatus='好友房已创建 · 房号 482731'; c.toastTimer=0;
  c.setMode('friendRoom');
  return {mode:c.mode};
}'''

ENDLESS_TAP = r'''() => {
  const c=window.__zf;
  c.endlessChar='ranger'; c.endlessMap='wasteland';
  c.openEndless(true);
  c.lbStatus='ready'; c.lbRowsMap='wasteland';
  c.lbRows=[
    {rank:1,name:'夜行者',score:642},
    {rank:2,name:'铁壁阿岚',score:598},
    {rank:3,name:'拾荒者K',score:561},
    {rank:4,name:'小灯',score:447},
    {rank:5,name:'幸存者',score:382},
  ];
  c.lbMessage='TapTap 联网榜 · 已同步 · 每张地图独立榜';
  c.renderOnlineBoard(c.lbRows);
  c.updateOnlineLabels();
  return {mode:c.mode, rows:c.lbRows.length};
}'''

UPGRADE_SHOT = r'''() => {
  const c=window.__zf;
  c.onlineStarted=true; c.onlineKind='coop'; c.onlineRole='guest';
  c.mode='playing'; c.pendingLevels=0; c.invuln=999;
  c.openUpgrade();
  c.manualFiring=true; c.shotTimer=0; c.aimAngle=Math.PI;
  c.stepGame(0.016,false);
  c.stepGame(0.016,false);
  return {mode:c.mode, bullets:c.bullets.length, side:c.onlineStarted, choices:c.upgradeChoices.length};
}'''

START_MAP = r'''(data) => {
  const c=window.__zf;
  const mapId=data.mapId, minionKind=data.minionKind, eliteKind=data.eliteKind, bossName=data.bossName;
  c.mapId=mapId; c.runEndless=true; c.elapsed=0;
  c.startRun(true, false, false);
  c.clearEnemiesOnly();
  c.enemyBullets.length=0;
  c.mode='playing';
  c.controlMode='auto';
  c.weaponIndex=1;
  c.spawnTimer=999;
  c.nextWave=5;
  c.nextCrate=999;
  c.nextBuffAt=999;
  c.bossNext=2;
  c.elapsed=126;
  c.kills=37;
  c.level=8;
  c.xp=76; c.xpNext=100;
  c.playerHp=c.maxHp; c.hudHpVisual=c.maxHp;
  c.invuln=999;
  c.bannerTimer=0; c.bossName='';
  c.camX=0; c.camY=0; c.world.setPosition(0,0,0);
  c.clearEnemiesOnly();

  const mark=(e, hp, elite, r)=>{
    e.hp=hp; e.maxHp=hp; e.elite=elite; e.speed=0; e.attack=99; e.chargeCd=999; e.flip=-1;
    if (r) e.radius=r;
    return e;
  };
  const spawn=(kind,x,y,hp,elite,r)=>{
    c.spawnEnemy(kind,{x,y});
    const e=c.enemies[c.enemies.length-1];
    return e ? mark(e,hp,elite,r) : null;
  };
  spawn(minionKind,-180,-70,999999,false,16);
  spawn(minionKind,165,-85,999999,false,16);
  spawn(minionKind,-95,-160,999999,false,14);
  spawn(eliteKind,155,45,999999,true,30);
  spawn(eliteKind,-185,30,999999,true,28);

  c.spawnBoss(false);
  const boss=c.enemies[c.enemies.length-1];
  if (boss) {
    boss.boss=1; boss.hp=boss.maxHp=4200; boss.speed=0; boss.attack=999; boss.chargeCd=999;
    boss.x=c.px; boss.y=c.py+255; boss.phase=1; boss.flip=1;
    c.bossActive=boss; c.bossName=bossName;
  }
  // A few boss orbs for readable ranged danger without moving the boss.
  for (let i=0;i<5;i++) c.spawnEnemyOrb(c.px-30+i*15, c.py+220, -20+i*10, -70, 15, i%2===0);

  // Muzzle flashes and player rounds so the still reads as live combat.
  c.shotTimer=0; c.aimAngle=Math.PI/2;
  for (let i=0;i<3;i++) c.fireAt(Math.PI/2 + (i-1)*0.12);
  c.stepGame(0.016, false);
  c.bannerTimer=0;
  return {mode:c.mode, map:c.mapId, kills:c.kills, enemies:c.enemies.length, boss:c.bossName, bullets:c.bullets.length, ebullets:c.enemyBullets.length};
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
    page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    print(page.evaluate(PREP))
    page.wait_for_timeout(800)
    page.screenshot(path=os.path.join(OUT, "01_main_menu.png"), scale="device")

    print(page.evaluate(ONLINE_TAP))
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, "02_online_menu.png"), scale="device")

    print(page.evaluate(FRIEND_TAP))
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, "02b_friend_room.png"), scale="device")

    print(page.evaluate(ENDLESS_TAP))
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, "03_endless_menu.png"), scale="device")

    for name, map_id, minion, elite, boss_name in MAP_SHOTS:
        print(name, page.evaluate(START_MAP, {"mapId":map_id, "minionKind":minion, "eliteKind":elite, "bossName":boss_name}))
        page.wait_for_timeout(450)
        page.screenshot(path=os.path.join(OUT, f"{name}.png"), scale="device")

    print("upgrade", page.evaluate(UPGRADE_SHOT))
    page.wait_for_timeout(450)
    page.screenshot(path=os.path.join(OUT, "09_upgrade_sidepanel.png"), scale="device")
    b.close()
print("PROMO_DONE", OUT)
