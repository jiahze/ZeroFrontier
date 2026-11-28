from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    page = b.new_page(viewport={"width": 412, "height": 915})
    logs = []
    page.on("console", lambda m: logs.append((m.type, m.text, m.location)) if m.type == "error" else None)
    page.goto("http://127.0.0.1:8765/")
    page.wait_for_timeout(6000)
    print(logs)
    b.close()
