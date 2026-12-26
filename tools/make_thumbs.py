"""Make small WebP thumbnails for gallery images (needs Pillow: python -m pip install Pillow).
Run again after adding images. build.py uses a thumbnail when it exists and the original otherwise."""
import os
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
FOLDERS = ['img/certs', 'img/design', 'img/events', 'img/posters', 'img/hospital', 'img/xpertautomatix', 'img/slides', 'img/equipment', 'img/shopfloor', 'img/brass', 'img/projects']
MAXW = 640
n = 0
for folder in FOLDERS:
    for dp, _, fs in os.walk(os.path.join(ROOT, folder)):
        for f in fs:
            if not f.lower().endswith(('.jpg', '.jpeg', '.png')):
                continue
            src = os.path.join(dp, f)
            rel = os.path.relpath(src, ROOT)
            dst = os.path.join(ROOT, 'thumbs', os.path.splitext(rel)[0] + '.webp')
            if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
                continue
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            im = Image.open(src).convert('RGB')
            if im.width > MAXW:
                im = im.resize((MAXW, round(im.height * MAXW / im.width)), Image.LANCZOS)
            im.save(dst, 'WEBP', quality=78, method=6)
            n += 1
print('thumbnails made:', n)
