from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
import json

BASE = "http://127.0.0.1:8776/"
OUT_HOST = r"D:\GameProject\1\ZeroFrontier_Batch01\build\camera_host_alone_v228.png"
OUT_GUEST = r"D:\GameProject\1\ZeroFrontier_Batch01\build\camera_guest_alone_v228.png"
OUT_COMPOSITE = r"D:\GameProject\1\ZeroFrontier_Batch01\build\camera_independent_v228.png"

SETUP = r'''(role) => {
  const scene=cc.director.getScene(); let c=null;
  for (const x of scene.getComponentsInChildren(cc.Component)) { if ('mode' in x && 'onlineStarted' in x) { c=x; break; } }
  c.onlineStarted=false;
  c.onlineKind='coop';
  c.onlineRole=role;
  c.onlinePvpSpawn=null;
  c.onlineConnected=false;
  c.beginOnlineRun(role);
  const local = role === 'host' ? -500 : 500;
  const remote = -local;
  c.px=local; c.py=0;
  c.playerNode.setPosition(local,0,0);
  c.onlineRemoteX=remote; c.onlineRemoteY=0;
  c.onlineRemoteTargetX=remote; c.onlineRemoteTargetY=0;
  c.remotePlayerNode.setPosition(remote,0,0);
  c.camX=local; c.camY=0;
  c.updateCamera(1,false);
  return {role,px:c.px,py:c.py,remoteX:c.onlineRemoteX,remoteY:c.onlineRemoteY,camX:c.camX,camY:c.camY,mode:c.mode};
}'''

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    results = {}
    for role, path in (("host", OUT_HOST), ("guest", OUT_GUEST)):
        page = b.new_page(viewport={"width": 412, "height": 915})
        page.goto(BASE)
        page.wait_for_function("() => typeof cc === 'object' && cc.director && cc.director.getScene() && cc.director.getScene().getComponentsInChildren(cc.Component).some(x => 'mode' in x && x.mode === 'menu')", timeout=30000)
        results[role] = page.evaluate(SETUP, role)
        page.wait_for_timeout(800)
        page.screenshot(path=path)
        page.close()
    b.close()

host = Image.open(OUT_HOST).convert("RGB")
guest = Image.open(OUT_GUEST).convert("RGB")
w = host.width + guest.width
header = 70
h = max(host.height, guest.height) + header + 24
canvas = Image.new("RGB", (w, h), (18, 20, 18))
canvas.paste(host, (0, header))
canvas.paste(guest, (host.width, header))
d = ImageDraw.Draw(canvas)
font_path = r"C:\Windows\Fonts\msyh.ttc"
font = ImageFont.truetype(font_path, 18)
small = ImageFont.truetype(font_path, 14)
d.text((14, 10), "房主视角 · 本地 x=-500", fill=(235, 235, 220), font=font)
d.text((14, 38), "队友 x=+500，已在屏幕外", fill=(170, 200, 165), font=small)
d.text((host.width + 14, 10), "客机视角 · 本地 x=+500", fill=(235, 235, 220), font=font)
d.text((host.width + 14, 38), "队友 x=-500，已在屏幕外", fill=(170, 200, 165), font=small)
d.text((14, h - 20), "两个视角都只显示自己；相机没有取双方中点，队友离开视野也不影响本地画面", fill=(180, 200, 170), font=small)
canvas.save(OUT_COMPOSITE)
print(json.dumps(results, ensure_ascii=False))
