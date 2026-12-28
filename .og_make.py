from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance, ImageChops
import sys
import os

W, H = 1200, 630
base = Image.open(sys.argv[1]).convert('RGB')
bw, bh = base.size
scale = max(W / bw, H / bh)
nw, nh = int(bw * scale + 0.5), int(bh * scale + 0.5)
base = base.resize((nw, nh), Image.LANCZOS)
left = (nw - W) // 2
top = (nh - H) // 2
bg = base.crop((left, top, left + W, top + H))

bg = ImageEnhance.Brightness(bg).enhance(0.62)
bg = ImageEnhance.Color(bg).enhance(0.9)

grad = Image.new('L', (1, H), 0)
gp = grad.load()
for y in range(H):
    t = y / (H - 1)
    if t < 0.45:
        v = int(235 - (t / 0.45) * 105)
    elif t < 0.70:
        v = int(130 - ((t - 0.45) / 0.25) * 35)
    else:
        v = int(95 + ((t - 0.70) / 0.30) * 125)
    gp[0, y] = max(0, min(255, v))
grad = grad.resize((W, H))
black = Image.new('RGB', (W, H), (3, 9, 8))
bg = Image.composite(black, bg, grad.point(lambda p: int(p * 0.82)))

def glow(cx, cy, rx, ry, color, strength):
    layer = Image.new('RGB', (W, H), (0, 0, 0))
    d = ImageDraw.Draw(layer)
    steps = 40
    for i in range(steps, 0, -1):
        a = strength * (1 - i / steps) ** 2
        x0 = cx - rx * i / steps
        y0 = cy - ry * i / steps
        x1 = cx + rx * i / steps
        y1 = cy + ry * i / steps
        d.ellipse([x0, y0, x1, y1], fill=tuple(int(c * a) for c in color))
    return layer

gl = glow(40, -30, 520, 300, (32, 190, 150), 0.55)
gr = glow(1170, -20, 520, 320, (245, 180, 60), 0.50)
for layer, k in ((gl, 0.75), (gr, 0.75)):
    layer = ImageEnhance.Brightness(layer).enhance(k)
    bg = ImageChops.screen(bg, layer)
bg = bg.filter(ImageFilter.GaussianBlur(0.4))

img = bg.convert('RGBA')
draw = ImageDraw.Draw(img)

FONT = sys.argv[2]
def font(size, weight):
    f = ImageFont.truetype(FONT, size)
    try:
        f.set_variation_by_axes([weight])
    except Exception as e:
        print('var err', e)
    return f

GOLD = (247, 194, 65, 255)
WHITE = (245, 248, 246, 255)
SUB = (176, 192, 186, 255)
GREEN = (22, 205, 142, 255)

def text_spaced(draw, xy_center, text, f, fill, tracking=0, shadow=True):
    widths = [draw.textlength(ch, font=f) for ch in text]
    total = sum(widths) + tracking * (len(text) - 1)
    x = xy_center[0] - total / 2
    y = xy_center[1]
    for ch, w in zip(text, widths):
        if shadow:
            draw.text((x + 3, y + 4), ch, font=f, fill=(0, 0, 0, 150))
        draw.text((x, y), ch, font=f, fill=fill)
        x += w + tracking
    return total

title_f = font(118, 800)
text_spaced(draw, (W / 2, 148), 'MILICA GELUK', title_f, GOLD, tracking=3)

uw, uh = 120, 7
uy = 300
draw.rectangle([W / 2 - uw / 2, uy, W / 2 + uw / 2, uy + uh], fill=GREEN)

sub_f = font(54, 800)
text_spaced(draw, (W / 2, 336), 'FOOTBALL TIPS', sub_f, WHITE, tracking=6)

tag_f = font(31, 500)
parts = ['Besplatni dnevni tipovi', '  \u2022  ', 'Analize', '  \u2022  ', 'VIP klub']
widths = [(p, draw.textlength(p, font=tag_f), SUB) for p in parts]
total = sum(w for _, w, _ in widths)
x = W / 2 - total / 2
y = 432
for p, w, col in widths:
    draw.text((x + 2, y + 2), p, font=tag_f, fill=(0, 0, 0, 130))
    draw.text((x, y), p, font=tag_f, fill=col)
    x += w

vig = Image.new('L', (W, H), 0)
vd = ImageDraw.Draw(vig)
vd.ellipse([-W * 0.25, -H * 0.3, W * 1.25, H * 1.3], fill=140)
vig = vig.filter(ImageFilter.GaussianBlur(120))
edge = Image.eval(vig, lambda p: 255 - p).point(lambda p: int(p * 0.45))
img = Image.composite(Image.new('RGBA', (W, H), (0, 0, 0, 255)), img, edge)

out = img.convert('RGB')
out.save(sys.argv[3], 'JPEG', quality=66, optimize=True, progressive=True, subsampling=1)
print('saved', os.path.getsize(sys.argv[3]), out.size)
