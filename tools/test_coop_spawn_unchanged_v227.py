from playwright.sync_api import sync_playwright
import json
BASE='http://127.0.0.1:8770/'
SCRIPT=r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.onlineManager={sendCustomMessage:()=>{}}; c.onlineConnected=true;
  c.onlineStarted=false; c.onlineKind='coop'; c.onlineRole='host';
  c.beginOnlineRun('host');
  return {px:c.px,py:c.py,rx:c.onlineRemoteX,ry:c.onlineRemoteY,aim:c.aimAngle,kind:c.onlineKind};
}'''
with sync_playwright() as p:
    b=p.chromium.launch(headless=True, executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe')
    page=b.new_page(viewport={'width':412,'height':915}); page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    print(json.dumps(page.evaluate(SCRIPT), ensure_ascii=False))
    b.close()
