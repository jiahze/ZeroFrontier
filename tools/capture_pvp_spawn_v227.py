from playwright.sync_api import sync_playwright
import json
BASE='http://127.0.0.1:8770/'
HOST=r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  const sent=[]; c.onlineManager={sendCustomMessage:(arg)=>sent.push(arg.data.msg)}; c.onlineConnected=true;
  c.mapId='wasteland'; c.onlineStarted=false; c.onlineKind='pvp'; c.onlineRole='host'; c.onlinePvpSpawn=null;
  c.beginOnlineRun('host');
  return JSON.parse(sent[sent.length-1]);
}'''
GUEST=r'''async (msg) => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.onlineManager={sendCustomMessage:()=>{}}; c.onlineConnected=true;
  c.mapId='wasteland'; c.onlineStarted=false; c.onlineKind=''; c.onlineRole='guest'; c.onlinePvpSpawn=null;
  c.onOnlineMessage({message:JSON.stringify(msg), playerId:'host'});
  await new Promise(r=>setTimeout(r,250));
  return {px:c.px,py:c.py,rx:c.onlineRemoteX,ry:c.onlineRemoteY};
}'''
with sync_playwright() as p:
    b=p.chromium.launch(headless=True, executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe')
    host=b.new_page(viewport={'width':412,'height':915}); host.goto(BASE)
    host.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    msg=host.evaluate(HOST); host.wait_for_timeout(700)
    host.screenshot(path=r'D:\GameProject\1\ZeroFrontier_Batch01\build\pvp_spawn_host_v227.png')
    guest=b.new_page(viewport={'width':412,'height':915}); guest.goto(BASE)
    guest.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    g=guest.evaluate(GUEST, msg); guest.wait_for_timeout(700)
    guest.screenshot(path=r'D:\GameProject\1\ZeroFrontier_Batch01\build\pvp_spawn_guest_v227.png')
    print(json.dumps({'host':msg,'guest':g}, ensure_ascii=False))
    b.close()
