from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    page.goto("http://127.0.0.1:8765/")
    page.wait_for_timeout(3500)
    info = page.evaluate("""() => {
        const s = cc.director.getScene();
        const c = s.getComponentsInChildren(cc.Component).find(x => x.node && x.node.name === 'MilkTeaShopMain' && 'mode' in x && x.constructor.name === 'a');
        window.__zf = c;
        const proto = Object.getOwnPropertyNames(Object.getPrototypeOf(c));
        return {
            has: !!c,
            mode: c && c.mode,
            keys: c && Object.keys(c).filter(k => /boost|nuke|label|enemy|weapon|infinite|ad/i.test(k)),
            methods: proto.filter(k => /start|boost|nuke|kill|fire|step|draw|setMode|open|close|activate|revoke|beginAd|finishAd/i.test(k)),
        };
    }""")
    print(info)
    b.close()
