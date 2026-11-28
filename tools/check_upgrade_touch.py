from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8766/"
JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  if (!c) return {error:'not found'};
  c.startRun(true, false, false);
  c.mode='playing'; c.onlineStarted=true; c.onlineKind='coop'; c.onlineRole='guest';
  c.controlMode='manual'; c.weaponIndex=1; c.manualFiring=false; c.manualFireId=-1;
  c.bullets.length=0; c.enemyBullets.length=0; c.enemies.length=0; c.shotTimer=0;
  c.invuln=999; c.pendingLevels=0;
  c.openUpgrade();
  const w=c.rootUt.contentSize.width, h=c.rootUt.contentSize.height;
  const ui={x:w/2+172, y:h/2-300};
  c.onTouchStart({getUILocation:()=>ui, getID:()=>7});
  const firing=c.manualFiring, id=c.manualFireId;
  c.stepGame(0.016,false); c.stepGame(0.016,false);
  return {mode:c.mode, firing, id, bullets:c.bullets.length, ui, world:{w,h}, local:{x:ui.x-w/2,y:ui.y-h/2}};
}'''
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 1080, "height": 1920})
    page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    print(page.evaluate(JS))
    b.close()
