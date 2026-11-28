from playwright.sync_api import sync_playwright

JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  if (!c || c.mode !== 'menu') return {error:'not ready', mode: c && c.mode};
  c.startRun(true, false, false);
  c.mode='playing';
  c.infiniteNukeTime=10; c.infiniteNukeCd=120;
  c.infiniteNukeGranted=true; c.nukeTrialRun=true; c.weaponIndex=8;
  c.infiniteNukeVolleyTimer=0; c.infiniteNukeVolleyShots=0;
  c.infiniteNukeSfxCd=0;
  c.enemies.length=0; c.bullets.length=0;
  const start={shots:c.infiniteNukeVolleyShots, bullets:c.bullets.length};
  const t0=performance.now();
  for (let i=0;i<20;i++) c.stepGame(0.14, false);
  const ms=performance.now()-t0;
  return {start, shots:c.infiniteNukeVolleyShots, bullets:c.bullets.length, enemies:c.enemies.length, ms, time:c.infiniteNukeTime, hud:c.labels.hFire ? c.labels.hFire.string : null};
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    page.goto("http://127.0.0.1:8765/")
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    print(page.evaluate(JS))
    b.close()
