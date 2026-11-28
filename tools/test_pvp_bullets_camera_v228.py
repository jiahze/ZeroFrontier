from playwright.sync_api import sync_playwright
import json

BASE = "http://127.0.0.1:8776/"

FIND = """() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  return c;
}"""

CAMERA = """() => {
  const c = (%s)();
  c.onlineStarted=true;
  c.onlineKind='coop';
  c.onlineRole='host';
  c.onlineRemoteHp=100;
  c.px=-600; c.py=-800;
  c.onlineRemoteTargetX=600; c.onlineRemoteTargetY=800;
  c.camX=0; c.camY=0;
  c.updateCamera(1,false);
  const host={camX:+c.camX.toFixed(2),camY:+c.camY.toFixed(2),px:c.px,py:c.py,remoteX:c.onlineRemoteTargetX,remoteY:c.onlineRemoteTargetY};
  c.onlineRole='guest';
  c.px=600; c.py=800;
  c.onlineRemoteTargetX=-600; c.onlineRemoteTargetY=-800;
  c.camX=0; c.camY=0;
  c.updateCamera(1,false);
  const guest={camX:+c.camX.toFixed(2),camY:+c.camY.toFixed(2),px:c.px,py:c.py,remoteX:c.onlineRemoteTargetX,remoteY:c.onlineRemoteTargetY};
  return {host,guest};
}""" % FIND

HOST_SNAP = """() => {
  const c = (%s)();
  c.onlineStarted=true;
  c.onlineKind='pvp';
  c.onlineRole='host';
  c.onlineConnected=true;
  c.onlineRemoteTargetX=100; c.onlineRemoteTargetY=0;
  c.onlineRemoteX=100; c.onlineRemoteY=0;
  c.px=0; c.py=0; c.playerHp=100; c.onlineRemoteHp=100; c.maxHp=100;
  c.bullets=[
    {id:9001,x:40,y:0,px:34,py:0,vx:600,vy:0,life:0.8,dmg:20,damage:20,kind:'rifle',crit:true,explosive:false,pierce:0,hit:[]},
    {id:9002,x:60,y:20,px:52,py:20,vx:0,vy:600,life:0.7,dmg:20,damage:20,kind:'smg',crit:false,explosive:false,pierce:0,hit:[]},
  ];
  const snap=c.buildOnlineSnapshot();
  return {snap, pb:snap.pb, bytes:JSON.stringify(snap).length};
}""" % FIND

GUEST_APPLY = """(snap) => {
  const c = (%s)();
  c.onlineStarted=true;
  c.onlineKind='pvp';
  c.onlineRole='guest';
  c.onlineConnected=true;
  c.mode='playing';
  c.playerHp=100; c.onlineRemoteHp=100; c.onlineRemoteMaxHp=100; c.maxHp=100;
  c.onlineRemoteBullets=[];
  c.applyOnlineSnapshot(snap);
  return {
    count:c.onlineRemoteBullets.length,
    bullets:c.onlineRemoteBullets.map(b=>({id:b.id,x:+b.x.toFixed(2),y:+b.y.toFixed(2),vx:b.vx,vy:b.vy,life:+b.life.toFixed(2),kind:b.kind,crit:b.crit,netStamp:+((b.netStamp||0).toFixed(2))})),
  };
}""" % FIND

REAL_FIRE = """() => {
  const c = (%s)();
  c.onlineStarted=true;
  c.onlineKind='pvp';
  c.onlineRole='host';
  c.onlineRemoteTargetX=300; c.onlineRemoteTargetY=0;
  c.onlineRemoteX=300; c.onlineRemoteY=0;
  c.px=0; c.py=0; c.playerHp=180; c.onlineRemoteHp=180; c.maxHp=180;
  c.controlMode='manual'; c.weaponIndex=0; c.aimAngle=0; c.shotTimer=0;
  c.bullets=[];
  c.fireAt(0);
  const fired=c.bullets[0];
  const snap=c.buildOnlineSnapshot();
  return {
    fired: fired ? {id:fired.id,x:+fired.x.toFixed(1),y:+fired.y.toFixed(1),vx:+fired.vx.toFixed(1),vy:+fired.vy.toFixed(1),kind:fired.kind,life:+fired.life.toFixed(2)} : null,
    pb: snap.pb,
    bytes: JSON.stringify(snap).length
  };
}""" % FIND

COOP_NO_PB = """() => {
  const c = (%s)();
  c.onlineStarted=true;
  c.onlineKind='coop';
  c.onlineRole='host';
  c.bullets=[];
  const snap=c.buildOnlineSnapshot();
  return {hasPb:Object.prototype.hasOwnProperty.call(snap,'pb'), bytes:JSON.stringify(snap).length};
}""" % FIND

GUEST_INPUT = """() => {
  const c = (%s)();
  c.onlineStarted=true;
  c.onlineKind='pvp';
  c.onlineRole='guest';
  c.onlineConnected=true;
  c.onlineRemoteX=0; c.onlineRemoteY=0;
  c.px=100; c.py=0;
  c.bullets=[
    {id:9101,x:90,y:0,px:84,py:0,vx:600,vy:0,life:0.8,dmg:20,damage:20,kind:'rifle',crit:true,explosive:false,pierce:0,hit:[]},
  ];
  const sent=[];
  c.onlineManager={sendCustomMessage:(arg)=>sent.push(arg.data.msg)};
  c.onlineSendTimer=0;
  c.updateOnlineComms(0.2);
  const input=JSON.parse(sent.find(s=>JSON.parse(s).t==='input'));
  return {input, inputBytes:JSON.stringify(input).length, all:sent.map(s=>{const j=JSON.parse(s); return {t:j.t,bytes:s.length};})};
}""" % FIND

HOST_INPUT = """(input) => {
  const c = (%s)();
  c.onlineStarted=true;
  c.onlineKind='pvp';
  c.onlineRole='host';
  c.onlinePlayerId='host';
  c.onlineRemoteBullets=[];
  c.onOnlineMessage({message:JSON.stringify(input), playerId:'guest'});
  return {count:c.onlineRemoteBullets.length, bullets:c.onlineRemoteBullets.map(b=>({id:b.id,x:b.x,y:b.y,kind:b.kind,crit:b.crit}))};
}""" % FIND

NO_DAMAGE = """() => {
  const c = (%s)();
  c.onlineStarted=true;
  c.onlineKind='pvp';
  c.onlineRole='guest';
  c.px=0; c.py=0; c.playerHp=100;
  c.onlineRemoteBullets=[{id:9201,x:0,y:0,px:0,py:0,vx:600,vy:0,life:0.8,dmg:99,damage:99,kind:'rifle',crit:false,explosive:false,pierce:0,hit:[],netStamp:c.uiTime}];
  c.onlineDmgQueue=0;
  c.updateBullets(0.05);
  return {hp:c.playerHp, dmgQueue:c.onlineDmgQueue, remoteCount:c.onlineRemoteBullets.length};
}""" % FIND

SHOT = """() => {
  const c = (%s)();
  c.onlineStarted=false;
  c.onlineKind='pvp';
  c.onlineRole='guest';
  c.onlineConnected=false;
  c.onlinePvpSpawn={hx:80,hy:0,gx:0,gy:0};
  c.beginOnlineRun('guest');
  c.px=0; c.py=0;
  c.onlineRemoteX=80; c.onlineRemoteY=0;
  c.playerHp=100;
  c.onlineRemoteBullets=[{id:9301,x:40,y:80,px:-20,py:80,vx:0,vy:0,life:5,dmg:20,damage:20,kind:'rifle',crit:true,explosive:false,pierce:0,hit:[],netStamp:c.uiTime+5}];
  c.updateCamera(1,false);
  return {mode:c.mode, camX:c.camX, camY:c.camY, remoteBullets:c.onlineRemoteBullets.length};
}""" % FIND

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)

    camera = page.evaluate(CAMERA)
    print("CAMERA", json.dumps(camera, ensure_ascii=False))

    host = page.evaluate(HOST_SNAP)
    print("HOST", json.dumps({"pb":host["pb"], "bytes":host["bytes"], "snapKeys":list(host["snap"].keys())}, ensure_ascii=False))

    guest = page.evaluate(GUEST_APPLY, host["snap"])
    print("GUEST_APPLY", json.dumps(guest, ensure_ascii=False))

    rf = page.evaluate(REAL_FIRE)
    print("REAL_FIRE", json.dumps(rf, ensure_ascii=False))
    print("REAL_FIRE_GUEST", json.dumps(page.evaluate(GUEST_APPLY, {"t":"snap","x":0,"y":0,"aim":0,"hp":180,"ghp":180,"gm":180,"kills":0,"el":0,"e":"","eb":"","p":"","pb":rf["pb"],"end":False}), ensure_ascii=False))

    print("COOP_NO_PB", json.dumps(page.evaluate(COOP_NO_PB), ensure_ascii=False))

    gi = page.evaluate(GUEST_INPUT)
    print("GUEST_INPUT", json.dumps(gi, ensure_ascii=False))

    hi = page.evaluate(HOST_INPUT, gi["input"])
    print("HOST_INPUT", json.dumps(hi, ensure_ascii=False))

    nd = page.evaluate(NO_DAMAGE)
    print("NO_DAMAGE", json.dumps(nd, ensure_ascii=False))

    shot = page.evaluate(SHOT)
    print("SHOT", json.dumps(shot, ensure_ascii=False))
    page.wait_for_timeout(700)
    page.screenshot(path=r"D:\GameProject\1\ZeroFrontier_Batch01\build\pvp_remote_bullet_v228.png")
    b.close()
