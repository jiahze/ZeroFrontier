from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8768/"
OUT = r"D:\GameProject\1\ZeroFrontier_Batch01\build\online_guest_bullet_check.png"

JS = r"""() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.startRun(false,false,false);
  c.onlineStarted=true; c.onlineKind='coop'; c.onlineRole='guest';
  c.mode='playing'; c.enemyBullets.length=0; c.bullets.length=0;
  c.enemyBullets.push({id:9001,x:c.px+28,y:c.py-42,vx:0,vy:0,life:3,damage:10,radius:8,boss:false});
  c.drawWorldFx(); c.drawHud();
  return {px:c.px,py:c.py,bullets:c.enemyBullets.length,worldPos:{x:c.world.position.x,y:c.world.position.y}};
}"""

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    page.goto(BASE)
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    print(page.evaluate(JS))
    page.screenshot(path=OUT)
    print(OUT)
    b.close()
