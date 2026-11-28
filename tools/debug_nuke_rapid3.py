from playwright.sync_api import sync_playwright

JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  window.__zf=c; c.startRun(true,false,false); c.mode='playing';
  c.weaponIndex=8; c.infiniteNukeTime=10; c.infiniteNukeCd=120; c.nukeAmmo=1; c.nukeReload=0;
  c.enemies.length=0; c.bullets.length=0;
  c.spawnEnemy('dust_walker',{x:c.px+70,y:c.py});
  for (const e of c.enemies) { e.hp=e.maxHp=999999; }
  const e0={n:c.enemies.length, nearest:!!c.nearestEnemy(9999), mode:c.mode, weapon:c.weaponIndex, amp:c.nukeAmmo, reload:c.nukeReload};
  c.fireNukeNow();
  const a={n:c.enemies.length,b:c.bullets.length,nearest:!!c.nearestEnemy(9999),mode:c.mode,weapon:c.weaponIndex,amp:c.nukeAmmo,reload:c.nukeReload,time:c.infiniteNukeTime};
  c.fireNukeNow();
  const b={n:c.enemies.length,b:c.bullets.length,nearest:!!c.nearestEnemy(9999),mode:c.mode,weapon:c.weaponIndex,amp:c.nukeAmmo,reload:c.nukeReload,time:c.infiniteNukeTime};
  return {e0,a,b};
}'''

with sync_playwright() as p:
    b=p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page=b.new_page(viewport={"width":412,"height":915}); page.goto("http://127.0.0.1:8765/")
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene()", timeout=30000)
    for i in range(2): print(i, page.evaluate(JS))
    b.close()
