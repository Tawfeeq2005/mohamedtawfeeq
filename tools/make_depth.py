# Depth map for the 3D portrait: silhouette inflation for the body, a flattened ellipsoid for the head,
# and soft bumps for the facial features. Coordinates are in the full 890x1024 image; the map is built at half size.
import math, sys
from PIL import Image, ImageFilter, ImageChops
SRC, OUT = sys.argv[1], sys.argv[2]
im = Image.open(SRC).convert('RGBA')
W, H = im.size; S = 2; w, h = W // S, H // S
a = im.getchannel('A').resize((w, h), Image.BILINEAR).point(lambda v: 255 if v > 110 else 0)
# the body runs past the bottom edge: extend the mask down so the edge is not a silhouette
pad = 160
m = Image.new('L', (w, h + pad), 0); m.paste(a, (0, 0))
last = a.crop((0, h - 1, w, h)).resize((w, pad)); m.paste(last, (0, h))
acc = Image.new('L', m.size, 0); cur = m
for k in range(90):
    cur = cur.filter(ImageFilter.MinFilter(3))
    acc = ImageChops.add(acc, cur.point(lambda v: 1 if v else 0))
acc = acc.crop((0, 0, w, h)).filter(ImageFilter.GaussianBlur(2))
dist = acc.load(); al = a.load()
def sm(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t)
def g(x, y, cx, cy, sx, sy): return math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2))
def smax(p, q, k=14.0):
    m_ = max(p, q); return m_ + k * math.log(math.exp((p - m_) / k) + math.exp((q - m_) / k))
out = Image.new('L', (w, h), 0); o = out.load(); MAXD = 220.0
for j in range(h):
    y = j * S + 1
    for i in range(w):
        if not al[i, j]: continue
        x = i * S + 1
        din = dist[i, j] * S           # px to the silhouette (full scale)
        body = 120.0 * math.sqrt(min(din, 170.0) / 170.0)
        body += 62.0 * sm(840, 935, y) * sm(0, 60, din)          # crossed arms in front
        body += 14.0 * g(x, y, 720, 905, 70, 40)                  # hand
        body += 9.0 * g(x, y, 452, 585, 30, 28)                   # tie knot
        q = ((x - 446) / 150.0) ** 2 + ((y - 255) / 228.0) ** 2   # head and hair
        head = 152.0 * (1.0 - q ** 1.4) if q < 1 else 0.0   # rounded dome: no vertical sides, so turning does not stretch the ears
        nq = ((x - 446) / 108.0) ** 2
        neck = 104.0 * (1 - nq) * sm(420, 455, y) * (1 - sm(560, 620, y)) if nq < 1 else 0.0
        d = smax(smax(body, neck), head)
        # facial features, faded out toward the edge of the face
        fq = ((x - 448) / 122.0) ** 2 + ((y - 300) / 165.0) ** 2
        if fq < 1:
            f = 1 - fq
            t = max(0.0, min(1.0, (y - 228) / 70.0))
            nose = (8 + 28 * t ** 1.5) * math.exp(-((x - 450) / (12 + 9 * t)) ** 2) * (1 if y <= 298 else math.exp(-((y - 298) / 9.0) ** 2)) * sm(222, 236, y)
            nose += 7.0 * g(x, y, 428, 298, 11, 8) + 7.0 * g(x, y, 472, 298, 11, 8)       # nostril wings
            eyes = -15.0 * (g(x, y, 395, 236, 30, 15) + g(x, y, 505, 234, 30, 15)) + 6.0 * (g(x, y, 395, 238, 13, 8) + g(x, y, 505, 236, 13, 8))
            brow = 9.0 * math.exp(-((y - 212) / 11.0) ** 2) * sm(330, 370, x) * (1 - sm(530, 570, x))
            cheek = 9.0 * (g(x, y, 372, 292, 32, 30) + g(x, y, 526, 290, 32, 30))
            lips = 10.0 * g(x, y, 450, 352, 52, 17) - 4.0 * (g(x, y, 396, 352, 9, 9) + g(x, y, 504, 350, 9, 9))
            chin = 11.0 * g(x, y, 448, 428, 30, 22)
            d += (nose + eyes + brow + cheek + lips + chin) * min(1.0, f * 3.0)
        d *= sm(0, 34, din)            # round the silhouette edge
        o[i, j] = max(0, min(255, int(d / MAXD * 255 + 0.5)))
out = out.filter(ImageFilter.GaussianBlur(2.0))
out.save(OUT, optimize=True)
print(out.size, 'max', out.getextrema(), 'maxd', MAXD)
