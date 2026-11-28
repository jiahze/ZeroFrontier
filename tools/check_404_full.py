from playwright.sync_api import sync_playwright

JS = r'''() => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.startRun(true,false,false); c.mode='playing'; c.detonateNuke();
  return c.audioMissing;
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    bad = []
    failed = []
    page.on("response", lambda r: bad.append((r.status, r.url)) if r.status >= 400 else None)
    page.on("requestfailed", lambda r: failed.append((r.url, r.failure)))
    page.goto("http://127.0.0.1:8765/")
    page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
    page.evaluate(JS)
    page.wait_for_timeout(1200)
    print("http>=400", bad)
    print("requestfailed", failed)
    print("console_errors", [m.text for m in page.console_messages if m.type == "error"])
    b.close()
