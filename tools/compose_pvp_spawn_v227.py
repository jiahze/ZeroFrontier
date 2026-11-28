from PIL import Image, ImageDraw, ImageFont
host = Image.open(r'D:\GameProject\1\ZeroFrontier_Batch01\build\pvp_spawn_host_v227.png').convert('RGB')
guest = Image.open(r'D:\GameProject\1\ZeroFrontier_Batch01\build\pvp_spawn_guest_v227.png').convert('RGB')
gap = 16
header = 54
w = host.width + gap + guest.width
h = header + host.height
canvas = Image.new('RGB', (w, h), (12, 14, 14))
canvas.paste(host, (0, header))
canvas.paste(guest, (host.width + gap, header))
d = ImageDraw.Draw(canvas)
font_path = r'C:\Windows\Fonts\msyh.ttc'
font = ImageFont.truetype(font_path, 18)
small = ImageFont.truetype(font_path, 14)
d.text((10, 8), '1v1 随机出生点 · 2.2.7', font=font, fill=(255, 214, 110))
d.text((10, 32), '房主 (-504.6, 105.9)', font=small, fill=(200, 210, 205))
d.text((host.width + gap + 10, 32), '客机 (504.6, -105.9)', font=small, fill=(200, 210, 205))
canvas.save(r'D:\GameProject\1\ZeroFrontier_Batch01\build\pvp_spawn_host_guest_v227.png')
print(canvas.size)
