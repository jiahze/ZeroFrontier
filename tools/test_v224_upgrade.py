from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8767/"
JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  if (!c) return {error:'not found'};
  c.startRun(false, false, false);
  c.onlineStarted=true; c.onlineKind='coop'; c.onlineRole='host'; c.onlinePaused=false;
  c.mode='upgrade';
  c.joystickActive=true; c.joyX=1; c.joyY=0; c.joyKnobX=60; c.joyKnobY=0;
  const x0=c.px, y0=c.py;
  for (let i=0;i<12;i++) c.update(0.05);
  return {dx:c.px-x0, dy:c.py-y0, joy:c.joystickActive, mode:c.mode};
}'''
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 1080, "height": 1920})
    page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && 'onlineStarted' in x)", timeout=30000)
    print(page.evaluate(JS))
    b.close()
