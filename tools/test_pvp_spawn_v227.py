from playwright.sync_api import sync_playwright
import json

BASE = "http://127.0.0.1:8770/"

HOST = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.mapId='wasteland';
  const sent=[];
  c.onlineManager={sendCustomMessage:(arg)=>sent.push(arg.data.msg)};
  c.onlineConnected=true;
  const runs=[];
  for (let i=0;i<8;i++) {
    c.onlineStarted=false;
    c.onlineKind='pvp';
    c.onlineRole='host';
    c.onlinePvpSpawn=null;
    c.beginOnlineRun('host');
    const msg=JSON.parse(sent[sent.length-1]);
    runs.push({
      px:+c.px.toFixed(2), py:+c.py.toFixed(2),
      rx:+c.onlineRemoteX.toFixed(2), ry:+c.onlineRemoteY.toFixed(2),
      aim:+c.aimAngle.toFixed(3),
      clearSelf:c.pvpSpawnClear(c.px,c.py),
      clearRemote:c.pvpSpawnClear(c.onlineRemoteX,c.onlineRemoteY),
      packetBytes:sent[sent.length-1].length,
      msg
    });
  }
  return {runs, obstacleCount:c.obstacles.length};
}'''

GUEST = r'''async (startMsg) => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.mapId='wasteland';
  c.onlineManager={sendCustomMessage:()=>{}};
  c.onlineConnected=true;
  c.onlineStarted=false;
  c.onlineRole='guest';
  c.onlineKind='';
  c.onlinePvpSpawn=null;
  c.onOnlineMessage({message:JSON.stringify(startMsg), playerId:'host'});
  await new Promise(r=>setTimeout(r,250));
  return {
    px:+c.px.toFixed(2), py:+c.py.toFixed(2),
    rx:+c.onlineRemoteX.toFixed(2), ry:+c.onlineRemoteY.toFixed(2),
    aim:+c.aimAngle.toFixed(3),
    clearSelf:c.pvpSpawnClear(c.px,c.py),
    clearRemote:c.pvpSpawnClear(c.onlineRemoteX,c.onlineRemoteY),
    obstacleCount:c.obstacles.length,
    started:c.onlineStarted,
    kind:c.onlineKind,
    role:c.onlineRole
  };
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    host = b.new_page(viewport={"width": 412, "height": 915})
    host.goto(BASE)
    host.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    h = host.evaluate(HOST)

    runs = h["runs"]
    unique = len({(r["px"], r["py"], r["rx"], r["ry"]) for r in runs})
    print(json.dumps({
        "hostObstacleCount": h["obstacleCount"],
        "runs": runs,
        "uniqueSpawnPairs": unique,
        "allClear": all(r["clearSelf"] and r["clearRemote"] for r in runs),
        "maxPacketBytes": max(r["packetBytes"] for r in runs),
    }, ensure_ascii=False, indent=2))

    guest = b.new_page(viewport={"width": 412, "height": 915})
    guest.goto(BASE)
    guest.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    g = guest.evaluate(GUEST, runs[0]["msg"])
    print(json.dumps({"guest": g, "expected": {
        "px": runs[0]["msg"]["gx"], "py": runs[0]["msg"]["gy"],
        "rx": runs[0]["msg"]["hx"], "ry": runs[0]["msg"]["hy"],
    }}, ensure_ascii=False, indent=2))
    b.close()
