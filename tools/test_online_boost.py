from playwright.sync_api import sync_playwright

JS = r'''
() => {
  const scene = cc.director.getScene();
  const comps = scene.getComponentsInChildren(cc.Component);
  let c = null;
  for (const x of comps) { if ('mode' in x && 'onlineStarted' in x) { c = x; break; } }
  if (!c) return {error:'component not found'};
  window.__zf = c;
  c.startRun(true, false, false);
  c.onlineStarted = true;
  c.mode = 'playing';
  c.drawHud(0);
  const label = c.hBoostBtn && c.hBoostBtn.getComponent(cc.Label);
  const before = { text: label ? label.string : null, active: c.hBoostBtn ? c.hBoostBtn.active : null, open: c.boostMenuOpen };
  c.openBoostMenu();
  const afterOpen = { open: c.boostMenuOpen };
  c.beginAd('infiniteNuke');
  c.activateInfiniteNuke();
  const afterAd = { adTimer: c.adTimer, time: c.infiniteNukeTime, granted: c.infiniteNukeGranted };
  c.infiniteNukeTime = 9.5;
  const slot = c.weaponSlotText();
  c.infiniteNukeTime = 0;
  return { before, afterOpen, afterAd, slot };
}
'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    page.goto("http://127.0.0.1:8765/")
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x)", timeout=30000)
    r = page.evaluate(JS)
    print(r)
    b.close()
