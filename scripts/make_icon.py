from PIL import Image, ImageDraw, ImageFilter
import math, os, random

root = r'D:\dsh\workplace\petit-prince-starlight'
os.makedirs(os.path.join(root, 'desktop', 'resources'), exist_ok=True)
os.makedirs(os.path.join(root, 'public'), exist_ok=True)

S = 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
draw = ImageDraw.Draw(img)
# deep blue-green sky
for y in range(S):
    t = y / (S - 1)
    r = int(9 + 14 * t)
    g = int(18 + 23 * t)
    b = int(31 + 30 * t)
    draw.line([(0, y), (S, y)], fill=(r, g, b, 255))

random.seed(612)
for i in range(90):
    x = random.randrange(S)
    y = random.randrange(S)
    rr = random.choice([1, 1, 1, 2, 3])
    a = random.randint(80, 225)
    draw.ellipse((x - rr, y - rr, x + rr, y + rr), fill=(245, 230, 198, a))

# soft galaxy glow
glow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse((90, 130, 870, 790), fill=(215, 171, 130, 34))
gd.ellipse((260, 290, 780, 690), fill=(238, 205, 158, 48))
glow = glow.filter(ImageFilter.GaussianBlur(100))
img.alpha_composite(glow)

# tiny ringed planet (back)
ring = Image.new('RGBA', (S, S), (0, 0, 0, 0))
rd = ImageDraw.Draw(ring)
rd.ellipse((640, 160, 910, 430), outline=(232, 210, 178, 120), width=12)
ring = ring.filter(ImageFilter.GaussianBlur(2))
img.alpha_composite(ring)
draw.ellipse((700, 210, 860, 370), fill=(188, 166, 203, 255))
# small highlight
draw.ellipse((718, 226, 784, 288), fill=(220, 203, 226, 70))

# main planet: a soft sage sphere
cx, cy, R = 330, 590, 232
planet = Image.new('RGBA', (S, S), (0, 0, 0, 0))
pd = ImageDraw.Draw(planet)
for r in range(R, 0, -1):
    t = 1 - r / R
    rr = int(121 + 53 * t)
    gg = int(145 + 45 * t)
    bb = int(105 + 38 * t)
    pd.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(rr, gg, bb, 255))
# darker underside
pd.ellipse((cx - R, cy + 10, cx + R, cy + R + 20), fill=(65, 88, 68, 80))
# abstract path
pd.arc((cx - R * 0.7, cy - R * 0.55, cx + R * 0.7, cy + R * 0.55), 300, 510, fill=(208, 185, 145, 245), width=18)
pd.arc((cx - R * 0.9, cy - R * 0.6, cx + R * 0.9, cy + R * 0.6), 120, 250, fill=(208, 185, 145, 190), width=10)
# pond
pd.ellipse((cx + 40, cy - 100, cx + 118, cy - 42), fill=(111, 157, 152, 255))
# rose and star
pd.line((cx - 80, cy - 40, cx - 80, cy - 120), fill=(88, 118, 82, 255), width=13)
for a in range(7):
    ang = a / 7 * math.pi * 2
    px = cx - 80 + math.cos(ang) * 30
    py = cy - 130 + math.sin(ang) * 18
    pd.ellipse((px - 26, py - 24, px + 26, py + 24), fill=(223, 137, 142, 255))
pd.ellipse((cx - 95, cy - 152, cx - 65, cy - 122), fill=(240, 193, 139, 255))

planet = planet.filter(ImageFilter.GaussianBlur(1.2))
img.alpha_composite(planet)
# planet rim
draw.arc((cx - R, cy - R, cx + R, cy + R), 188, 330, fill=(248, 224, 179, 185), width=6)

# guiding star above
star = Image.new('RGBA', (S, S), (0, 0, 0, 0))
sd = ImageDraw.Draw(star)
sx, sy = 700, 650
for i, size in enumerate([96, 52, 20]):
    sd.polygon(
        [(sx, sy - size), (sx + size * 0.24, sy - size * 0.24), (sx + size, sy),
         (sx + size * 0.24, sy + size * 0.24), (sx, sy + size),
         (sx - size * 0.24, sy + size * 0.24), (sx - size, sy),
         (sx - size * 0.24, sy - size * 0.24)],
        fill=(248, 221, 163, 255 if i == 0 else 180),
    )
glow2 = star.filter(ImageFilter.GaussianBlur(22))
img.alpha_composite(glow2)
img.alpha_composite(star)

# subtle vignette
vign = Image.new('L', (S, S), 0)
vd = ImageDraw.Draw(vign)
vd.ellipse((-180, -180, S + 180, S + 180), fill=255)
vign = vign.filter(ImageFilter.GaussianBlur(160))
black = Image.new('RGBA', (S, S), (4, 8, 14, 160))
img = Image.composite(img, Image.alpha_composite(img, black), vign)

icon = img.resize((512, 512), Image.LANCZOS)
icon.save(os.path.join(root, 'desktop', 'resources', 'icon.png'))
icon.save(os.path.join(root, 'public', 'icon-512.png'))
icon.resize((192, 192), Image.LANCZOS).save(os.path.join(root, 'public', 'icon-192.png'))
icon.resize((64, 64), Image.LANCZOS).save(os.path.join(root, 'public', 'favicon.png'))
icon.save(
    os.path.join(root, 'desktop', 'resources', 'icon.ico'),
    sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
)
print('icon generated', os.path.getsize(os.path.join(root, 'desktop', 'resources', 'icon.ico')))
