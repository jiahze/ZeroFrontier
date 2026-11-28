from playwright.sync_api import sync_playwright

JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  window.__zf=c; c.startRun(true,false,false); c.mode='playing';
  c.infiniteNukeTime=10; c.infiniteNukeCd=120; c.infiniteNukeGranted=true;
  c.nukeTrialRun=true; c.weaponIndex=8; c.nukeAmmo=1; c.nukeReload=0; c.bullets.length=0;
  c.spawnEnemy('dust_walker',{x:c.px+70,y:c.py});
  const e0=c.enemies.length;
  c.fireNukeNow();
  const a={enemies:c.enemies.length,bullets:c.bullets.length,ammo:c.nukeAmmo,reload:c.nukeReload,mode:c.mode,weapon:c.weaponIndex,nearest:!!c.nearestEnemy(9999)};
  c.fireNukeNow();
  const b={enemies:c.enemies.length,bullets:c.bullets.length,ammo:c.nukeAmmo,reload:c.nukeReload,mode:c.mode,weapon:c.weaponIndex,nearest:!!c.nearestEnemy(9999)};
  return {e0,a,b};
}'''

with sync_playwright() as p:
    b=p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page=b.new_page(viewport={"width":412,"height":915}); page.goto("http://127.0.0.1:8765/")
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene()", timeout=30000)
    for i in range(3):
        print(i, page.evaluate(JS))
    b.close()
