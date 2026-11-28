from playwright.sync_api import sync_playwright
import json

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    page.goto("http://127.0.0.1:8765/")
    page.wait_for_timeout(3500)
    comps = page.evaluate("""() => {
        const s = cc.director.getScene();
        return s.getComponentsInChildren(cc.Component).map(c => ({
            node: c.node && c.node.name,
            cls: c.constructor && c.constructor.name,
            keys: Object.keys(c).slice(0, 12),
        }));
    }""")
    print(json.dumps(comps, ensure_ascii=False, indent=2))
    b.close()
