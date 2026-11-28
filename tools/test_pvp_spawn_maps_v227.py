from playwright.sync_api import sync_playwright
import json

BASE = "http://127.0.0.1:8770/"
MAPS = ["wasteland", "industrial", "ruins", "metro", "core"]

SCRIPT = r'''(maps) => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  const sent=[];
  c.onlineManager={sendCustomMessage:(arg)=>sent.push(arg.data.msg)};
  c.onlineConnected=true;
  const result={};
  for (const map of maps) {
    c.mapId=map;
    const runs=[];
    for (let i=0;i<6;i++) {
      c.onlineStarted=false; c.onlineKind='pvp'; c.onlineRole='host'; c.onlinePvpSpawn=null;
      c.beginOnlineRun('host');
      runs.push({
        px:+c.px.toFixed(2), py:+c.py.toFixed(2),
        rx:+c.onlineRemoteX.toFixed(2), ry:+c.onlineRemoteY.toFixed(2),
        clearSelf:c.pvpSpawnClear(c.px,c.py),
        clearRemote:c.pvpSpawnClear(c.onlineRemoteX,c.onlineRemoteY),
      });
    }
    result[map]={
      obstacleCount:c.obstacles.length,
      runs,
      unique:new Set(runs.map(r=>`${r.px},${r.py},${r.rx},${r.ry}`)).size,
      allClear:runs.every(r=>r.clearSelf&&r.clearRemote),
    };
  }
  return result;
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    data = page.evaluate(SCRIPT, MAPS)
    print(json.dumps(data, ensure_ascii=False, indent=2))
    b.close()
