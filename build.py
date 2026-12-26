#!/usr/bin/env python3
"""
Build the portfolio.

    python build.py            -> dist/  (index.html + assets/, upload this folder to GitHub Pages)
    python build.py --single   -> dist-single/index.html (one self-contained file, for sharing offline)

Wording lives in content/*.md. Layout lives in the render_* functions below and in src/css.
Behaviour lives in src/js. Images and PDFs live in assets/. No third-party Python packages needed.
"""
import base64, datetime, html, json, os, re, shutil, struct, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SINGLE = '--single' in sys.argv
OUT = os.path.join(ROOT, 'dist-single' if SINGLE else 'dist')
USED = set()          # asset paths the page references
WARN = []


# --------------------------------------------------------------------------- markdown files
KV = re.compile(r'^([a-z][a-z0-9_]*):(?:[ \t]+(.*))?$')


class Block:
    def __init__(self, title, kv, body):
        self.title, self.kv, self.body = title, kv, body

    def get(self, k, d=''):
        return self.kv.get(k, d)


class Doc:
    def __init__(self, front, intro, blocks):
        self.front, self.intro, self.blocks = front, intro, blocks

    def get(self, k, d=''):
        return self.front.get(k, d)

    def block(self, title):
        for b in self.blocks:
            if b.title.lower() == title.lower():
                return b
        return None


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read().replace('\r\n', '\n')


def take_kv(body):
    lines = body.strip('\n').split('\n')
    kv, i = {}, 0
    while i < len(lines):
        m = KV.match(lines[i])
        if not m:
            break
        kv[m.group(1)] = (m.group(2) or '').strip()
        i += 1
    return kv, '\n'.join(lines[i:]).strip()


def parse(name):
    text = read(os.path.join(ROOT, 'content', name))
    front = {}
    if text.startswith('---\n'):
        end = text.index('\n---', 4)
        front, _ = take_kv(text[4:end])
        text = text[end + 4:]
    parts = re.split(r'^## +(.+)$', text, flags=re.M)
    blocks = []
    for i in range(1, len(parts), 2):
        kv, body = take_kv(parts[i + 1])
        blocks.append(Block(parts[i].strip(), kv, body))
    return Doc(front, parts[0].strip(), blocks)


def subs(body):
    """Split a block body on ### headings -> (text before, [Block])."""
    parts = re.split(r'^### +(.+)$', body, flags=re.M)
    out = []
    for i in range(1, len(parts), 2):
        kv, b = take_kv(parts[i + 1])
        out.append(Block(parts[i].strip(), kv, b))
    return parts[0].strip(), out


def items(text):
    return [l[2:].strip() for l in text.split('\n') if l.startswith('- ')]


def pipes(s):
    return [x.strip() for x in s.split('|')]


def csv(s):
    return [x.strip() for x in s.split(',') if x.strip()]


def pairs(s):
    """'a | caption, b | caption' -> [(a, caption)]"""
    out = []
    for part in re.split(r',\s*(?=img/)', s):
        p = pipes(part)
        out.append((p[0], p[1] if len(p) > 1 else ''))
    return [x for x in out if x[0]]


def split_colon(s):
    if ': ' in s:
        a, b = s.split(': ', 1)
        return a.strip(), b.strip()
    return s, ''


# --------------------------------------------------------------------------- tiny markdown -> html
def e(s):
    return html.escape(str(s), quote=True)


def link(text, url):
    ext = url.startswith('http')
    return '<a href="%s"%s>%s</a>' % (e(url), ' target="_blank" rel="noopener"' if ext else '', text)


def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r'`([^`]+)`', r'<code>\1</code>', s)
    s = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', s)
    s = re.sub(r'(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])', r'<em>\1</em>', s)
    s = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', lambda m: link(m.group(1), m.group(2)), s)
    return s


def leadin(s):
    m = re.match(r'^([A-Z][^:.<]{0,38}): (.+)$', s)
    if m and len(m.group(1).split()) <= 5:
        return '<strong>%s:</strong> %s' % (m.group(1), m.group(2))
    return s


def table(rows):
    cells = [[c.strip() for c in r.strip().strip('|').split('|')] for r in rows]
    head, body = cells[0], [r for r in cells[1:] if not re.match(r'^:?-{2,}:?$', r[0])]
    h = ''.join('<th scope="col">%s</th>' % inline(c) for c in head)
    b = ''.join('<tr>%s</tr>' % ''.join('<td>%s</td>' % inline(c) for c in r) for r in body)
    return '<div class="table-wrap" tabindex="0"><table><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>' % (h, b)


def ul(its, cls=''):
    out = []
    for x in its:
        m = re.match(r'^\[([ x~])\] (.+)', x)
        if m:
            state = {'x': 'done', '~': 'doing', ' ': 'todo'}[m.group(1)]
            label = {'done': 'Done', 'doing': 'In progress', 'todo': 'Upcoming'}[state]
            out.append('<li class="task task-%s"><span class="task-dot" aria-hidden="true"></span><span>%s</span><em>%s</em></li>' % (state, inline(m.group(2)), label))
        else:
            out.append('<li>%s</li>' % inline(x))
    tasks = any(x.startswith('[') for x in its)
    return '<ul class="%s">%s</ul>' % ((cls + ' tasks').strip() if tasks else cls, ''.join(out))


def md(text):
    out, lines, i = [], text.strip().split('\n'), 0
    while i < len(lines):
        l = lines[i]
        if not l.strip():
            i += 1
            continue
        m = re.match(r'^(#{3,4}) +(.+)', l)
        if m:
            lvl = len(m.group(1)) + 1
            out.append('<h%d>%s</h%d>' % (lvl, inline(m.group(2)), lvl))
            i += 1
            continue
        if l.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].startswith('|'):
                rows.append(lines[i]); i += 1
            out.append(table(rows))
            continue
        if l.startswith('- '):
            its = []
            while i < len(lines) and lines[i].startswith('- '):
                its.append(lines[i][2:]); i += 1
            out.append(ul(its))
            continue
        if re.match(r'^\d+\. ', l):
            its = []
            while i < len(lines) and re.match(r'^\d+\. ', lines[i]):
                its.append(re.sub(r'^\d+\. ', '', lines[i])); i += 1
            out.append('<ol>%s</ol>' % ''.join('<li>%s</li>' % leadin(inline(x)) for x in its))
            continue
        para = []
        while i < len(lines) and lines[i].strip() and not re.match(r'^(#{3,4} |\||- |\d+\. )', lines[i]):
            para.append(lines[i].strip()); i += 1
        out.append('<p>%s</p>' % leadin(inline(' '.join(para))))
    return '\n'.join(out)


def strip_md(s):
    return re.sub(r'[*`]', '', s)


# --------------------------------------------------------------------------- assets
def apath(p):
    return os.path.join(ROOT, 'assets', p)


def asset(p):
    if not p:
        return ''
    if not os.path.exists(apath(p)):
        WARN.append('missing asset: ' + p)
    USED.add(p)
    return 'assets/' + p


def thumb(p):
    t = 'thumbs/' + os.path.splitext(p)[0] + '.webp'
    if os.path.exists(apath(t)):
        USED.add(t)
        return 'assets/' + t
    return asset(p)


def img_size(p):
    try:
        with open(apath(p), 'rb') as f:
            head = f.read(64 * 1024)
        if head[:8] == b'\x89PNG\r\n\x1a\n':
            return struct.unpack('>II', head[16:24])
        if head[:4] == b'RIFF' and head[8:12] == b'WEBP':
            if head[12:16] == b'VP8X':
                w = int.from_bytes(head[24:27], 'little') + 1
                h = int.from_bytes(head[27:30], 'little') + 1
                return w, h
            if head[12:16] == b'VP8 ':
                w, h = struct.unpack('<HH', head[26:30])
                return w & 0x3fff, h & 0x3fff
        if head[:2] == b'\xff\xd8':
            i = 2
            while i < len(head) - 9:
                if head[i] != 0xFF:
                    i += 1
                    continue
                marker = head[i + 1]
                if marker in (0xC0, 0xC1, 0xC2):
                    h, w = struct.unpack('>HH', head[i + 5:i + 9])
                    return w, h
                seg = struct.unpack('>H', head[i + 2:i + 4])[0]
                i += 2 + seg
    except Exception:
        pass
    return None


def img(p, alt, cls='', lazy=True, use_thumb=False, attrs=''):
    src = thumb(p) if use_thumb else asset(p)
    size = img_size(src[len('assets/'):]) if src else None
    wh = ' width="%d" height="%d"' % size if size else ''
    load = ' loading="lazy" decoding="async"' if lazy else ' fetchpriority="high"'
    c = ' class="%s"' % cls if cls else ''
    return '<img src="%s" alt="%s"%s%s%s %s>' % (src, e(alt), wh, load, c, attrs)


# --------------------------------------------------------------------------- icons
ICONS = {
    'download': '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    'mail': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    'phone': '<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    'up': '<path d="M12 19V5M5 12l7-7 7 7"/>',
    'right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
    'close': '<path d="M6 6l12 12M18 6 6 18"/>',
    'prev': '<path d="m15 5-7 7 7 7"/>',
    'next': '<path d="m9 5 7 7-7 7"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    'moon': '<path d="M20.5 13.5A8.5 8.5 0 1 1 10.5 3.5a6.6 6.6 0 0 0 10 10z"/>',
    'search': '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    'copy': '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
    'check': '<path d="m5 12 5 5 9-10"/>',
    'external': '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    'play': '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
    'pause': '<path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" stroke="none"/>',
    'pin': '<path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    'doc': '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
    'gauge': '<path d="M3.5 17a9 9 0 1 1 17 0"/><path d="m12 13 4-4"/><circle cx="12" cy="13" r="1.4"/>',
    'chip': '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    'code': '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
    'pulse': '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
    'pen': '<path d="M4 20l4.5-1L19 8.5 15.5 5 5 15.5z"/><path d="m13.5 7 3.5 3.5"/>',
    'expand': '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    'sound': '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
    'mute': '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9 5 6M22 9l-5 6"/>',
    'menu': '<path d="M4 7h16M4 12h16M4 17h16"/>',
    'cube': '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
    'camera': '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    'layers': '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    'chip': '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    'award': '<circle cx="12" cy="9" r="5.5"/><path d="m8.5 13.5-1.5 7 5-2.5 5 2.5-1.5-7"/>',
    'book': '<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 2h13v-4"/>',
    'briefcase': '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 12h18"/>',
    'spark': '<path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>',
    'heart': '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
    'slides': '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8 20h8"/>',
    'linkedin': '<path fill="currentColor" stroke="none" d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/>',
    'cut': '<circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="M8.6 8.6 20 18M8.6 15.4 20 6"/>',
    'hand': '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5V4.5a1.5 1.5 0 0 1 3 0V11V5.5a1.5 1.5 0 0 1 3 0V12V8.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.4a6 6 0 0 1-4.9-2.6L4.9 14.6a1.6 1.6 0 0 1 2.6-1.9z"/>',
    'target': '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
    'bell': '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    'chart': '<path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/>',
    'list': '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    'alert': '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4M12 17h.01"/>',
    'reset': '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9"/>',
    'whatsapp': '<path fill="currentColor" stroke="none" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.41-.08-.13-.27-.2-.57-.35m-5.42 7.4h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89a11.82 11.82 0 0 0-3.48-8.41z"/>',
}


def icon(name, cls='ic'):
    return '<svg class="%s" aria-hidden="true"><use href="#i-%s"/></svg>' % (cls, name)


def sprite():
    return ('<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>%s</defs></svg>' %
            ''.join('<symbol id="i-%s" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" '
                    'stroke-linecap="round" stroke-linejoin="round">%s</symbol>' % (k, v) for k, v in ICONS.items()))


# --------------------------------------------------------------------------- shared bits
SITE = parse('site.md').front


def mailto(subject=None):
    s = subject or SITE['email_subject']
    return 'mailto:%s?subject=%s' % (SITE['email'], s.replace(' ', '%20').replace(':', '%3A').replace('&', '%26'))


def wa_link():
    from urllib.parse import quote
    return 'https://wa.me/%s?text=%s' % (SITE['whatsapp'], quote(SITE['whatsapp_text']))


# clay 3D icon beside each section heading (models in src/js/64-models.js)
ICO3D = {'internship': 'gear', 'projects': 'heart', 'experience': 'monitor', 'skills': 'chip',
         'credentials': 'medal', 'design': 'pencil', 'bulletin': 'paper', 'more': 'pencil', 'contact': 'plane'}


def sec_head(doc, extra=''):
    f = doc.front
    tag = ('<p class="featured-tag">%s<span>Featured</span>%s</p>' % (icon('spark'), e(f['featured']))) if f.get('featured') else ''
    ico = ('<span class="sec-ico" data-ico3d="%s" aria-hidden="true"></span>' % ICO3D[f['id']]) if f['id'] in ICO3D else ''
    return ('<header class="sec-head reveal">%s<h2 id="%s-title">%s%s</h2><p class="lede">%s</p>%s</header>'
            % (tag, f['id'], ico, inline(f['title']), inline(f['lede']), extra))


def section(doc, inner, cls=''):
    f = doc.front
    return ('<section id="%s" class="sec sec-%s %s" aria-labelledby="%s-title" data-nav="%s">'
            '<div class="wrap">%s%s</div></section>' % (f['id'], f['id'], cls, f['id'], e(f.get('nav', '')), sec_head(doc), inner))


def chips(labels, cls='chip'):
    return ''.join('<li class="%s">%s</li>' % (cls, inline(x)) for x in labels)


def photo_list(spec):
    """'path = caption; path = caption' -> [(path, caption)]"""
    out = []
    for part in (spec or '').split(';'):
        if '=' in part:
            p, c = part.split('=', 1)
            out.append((p.strip(), c.strip()))
        elif part.strip():
            out.append((part.strip(), ''))
    return out


def photo_grid(spec, group, note='', where='', cls='shots'):
    shots = ''.join('<button type="button" class="shot"%s>%s</button>'
                    % (lb_attrs(group, p, c, (where + '. ' if where else '') + (note or '')), img(p, c, use_thumb=True))
                    for p, c in photo_list(spec))
    cap = '<figcaption>%s%s</figcaption>' % (icon('camera'), inline(note)) if note else ''
    return '<figure class="%s">%s<div class="shots-grid">%s</div></figure>' % (cls, cap, shots)


def lb_attrs(group, full, title, meta='', download=''):
    a = ' data-lb="%s" data-full="%s" data-title="%s"' % (e(group), asset(full), e(title))
    if meta:
        a += ' data-meta="%s"' % e(meta)
    if download:
        a += ' data-download="%s"' % asset(download)
    return a


# --------------------------------------------------------------------------- sections
SUBPAGES = []   # sub-page dialogs collected while sections render; page() places them after <main>


def subpage(pid, crumb, title, lede, inner, back):
    SUBPAGES.append('''
<dialog class="subpage" id="sub-%s" data-sub-id="%s" aria-labelledby="sub-%s-title">
  <div class="sub-bar"><button type="button" class="btn btn-sm sub-back" data-close>%s<span>%s</span></button><p class="sub-crumb">%s <span aria-hidden="true">/</span> %s</p></div>
  <div class="sub-in">
    <header class="sub-head"><h2 id="sub-%s-title">%s</h2><p class="lede">%s</p></header>
    %s
  </div>
</dialog>''' % (e(pid), e(pid), e(pid), icon('prev'), e(back), e(crumb), e(title), e(pid), e(title), inline(lede), inner))


def sub_card(pid, title, text, cta, image=None, ic='right'):
    """A link card with an arrow that opens a sub-page."""
    media = img(image, '', use_thumb=True) if image else '<span class="sub-link-ic">%s</span>' % icon(ic)
    return ('<a class="sub-link spot" href="#%s" data-sub="%s"><span class="sub-link-img%s">%s</span>'
            '<span class="sub-link-text"><b>%s</b><span>%s</span></span>'
            '<span class="btn btn-sm btn-primary sub-link-go"><span>%s</span>%s</span></a>'
            % (e(pid), e(pid), '' if image else ' is-ic', media, e(title), inline(text), e(cta), icon('right')))


def block_card(b):
    return sub_card(b.get('page'), b.title, b.body, b.get('cta'), b.get('image') or None, b.get('icon') or 'right')


def cards_row(cards, cls=''):
    return '<div class="sub-cards %s">%s</div>' % (cls, ''.join(cards))


def render_hero():
    d = parse('hero.md')
    f = d.front
    stats = []
    for it in items(d.block('Stats').body):
        num, label, sub = pipes(it)
        if num == 'live-days':
            val = '<b class="stat-num" data-live-days>77</b>'
        else:
            val = '<b class="stat-num" data-count="%s">%s</b>' % (e(num), e(num))
        stats.append('<li class="stat">%s<span class="stat-label">%s</span><span class="stat-sub">%s</span></li>' % (val, e(label), e(sub)))
    roles = items(d.block('Roles I want').body)
    first, last = SITE['name'].rsplit(' ', 1)[0], SITE['name'].rsplit(' ', 1)[1]
    first_parts = SITE['name'].split(' ')
    name_html = '<span class="hn-line">%s</span><span class="hn-line">%s</span>' % (e(first_parts[0]), e(' '.join(first_parts[1:])))
    monitor = '''
<figure class="portrait" data-portrait>
  <div class="pt-arch" aria-hidden="true"><span class="pt-ring"></span></div>
  %s
  <canvas class="pt-3d" data-hero3d aria-hidden="true"></canvas>
  <p class="pt-chip pt-live"><span class="pulse-dot" aria-hidden="true"></span><span>Production Intern at UMed, day <b data-live-days>77</b></span></p>
  <div class="pt-chip pt-vitals" data-ecg role="img" aria-label="Live simulated heart rate trace, generated in the browser">
    <span class="pv-k">%s<span>HR</span></span><b data-hr>72</b><small>bpm</small>
    <span class="pv-trace"><canvas data-trace="ecg"></canvas></span>
  </div>
  <p class="pt-tip" role="status" hidden></p>
  <figcaption class="pt-cap">Hover a 3D model to see where it leads.</figcaption>
</figure>''' % (img(SITE['portrait'], 'Portrait of ' + SITE['name'], 'pt-img', lazy=False), icon('heart'))
    cta = ('<div class="hero-cta">'
           '<a class="btn btn-primary" href="%s" download>%s<span>Download CV</span></a>'
           '<a class="btn btn-brand btn-mail" href="%s">%s<span>Email me</span></a>'
           '<a class="btn btn-icon btn-li" href="%s" target="_blank" rel="noopener" aria-label="LinkedIn profile">%s</a>'
           '<a class="btn btn-icon btn-brand btn-wa" href="%s" target="_blank" rel="noopener" aria-label="Message on WhatsApp">%s</a></div>'
           % (asset(SITE['resume']), icon('download'), mailto(), icon('mail'), SITE['linkedin'], icon('linkedin'), wa_link(), icon('whatsapp')))
    return '''
<section id="home" class="hero" aria-labelledby="home-title" data-nav="Home">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <p class="status-pill"><span class="pulse-dot" aria-hidden="true"></span>%s</p>
      <h1 id="home-title" class="hero-name">%s<span class="sr-only">, %s</span></h1>
      <p class="hero-headline">%s</p>
      <p class="hero-intro">%s</p>
      %s
      <ul class="hero-roles" aria-label="Roles I want">%s</ul>
      <p class="hero-meta">%s<span>%s. %s</span></p>
    </div>
    <div class="hero-visual">%s</div>
  </div>
  <div class="wrap"><ul class="stats" aria-label="At a glance">%s</ul></div>
  <svg class="hero-trace" viewBox="0 0 1600 120" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M0 70 H260 l14 -8 l14 8 H340 l10 16 l16 -74 l16 92 l12 -34 H470 l18 -12 l20 12 H760 l14 -8 l14 8 H840 l10 16 l16 -74 l16 92 l12 -34 H970 l18 -12 l20 12 H1260 l14 -8 l14 8 H1340 l10 16 l16 -74 l16 92 l12 -34 H1470 l18 -12 l20 12 H1600"/></svg>
</section>''' % (e(f['status']), name_html, e(SITE['role']), inline(f['headline']), inline(d.intro), cta,
                  chips(roles), icon('pin'), e(SITE['city']), e(SITE['relocation'].replace('Open to work', 'Open to work')), monitor, ''.join(stats))


def render_lab():
    d = parse('lab.md')
    tabs, panels = [], []
    for n, b in enumerate(d.blocks):
        key = b.get('key')
        pre, steps = subs(b.body)
        tabs.append('<button type="button" role="tab" id="tab-%s" aria-controls="panel-%s" aria-selected="%s" data-tab="%s">%s<span>%s</span></button>'
                    % (key, key, 'true' if n == 0 else 'false', key, icon('cube'), e(b.title)))
        step_html = ''.join('<li class="lab-step%s" data-step="%d"><button type="button"><span class="ls-n">%d</span><span class="ls-t">%s</span></button><p>%s</p></li>'
                            % (' on' if i == 0 else '', i, i + 1, e(s.title), inline(s.body)) for i, s in enumerate(steps))
        if key == 'mgps':
            opts = ['All lines'] + csv(b.get('gases'))
            ctrl = ('<div class="scene-chips" role="group" aria-label="Follow one gas">%s</div>' %
                    ''.join('<button type="button" class="sc-chip%s" data-gas="%d" aria-pressed="%s"><i class="gas-dot g%d"></i>%s</button>'
                            % (' on' if i == 0 else '', i - 1, 'true' if i == 0 else 'false', i, e(o)) for i, o in enumerate(opts)))
            hud = ('<div class="hud hud-tl"><span class="live-dot"></span><span data-mgps-status>All zones supplied</span></div>'
                   '<button type="button" class="hud hud-btn hud-tr" data-zone-valve aria-pressed="false">%s<span>Close zone valve</span></button>'
                   '<div class="hud hud-bl hint">Drag to look around</div>' % icon('gauge'))
            stage_label = '3D model of a hospital medical gas pipeline: cylinder manifold, copper pipelines, zone valve box, area alarm and bedside wall outlets.'
        else:
            opts = csv(b.get('materials'))
            ctrl = ('<div class="scene-chips" role="group" aria-label="Choose the bar material">%s</div>' %
                    ''.join('<button type="button" class="sc-chip%s" data-mat="%d" aria-pressed="%s"><i class="mat-dot m%d"></i>%s</button>'
                            % (' on' if i == 0 else '', i, 'true' if i == 0 else 'false', i, e(o)) for i, o in enumerate(opts)))
            hud = ('<div class="hud hud-tl"><span class="live-dot"></span><span>Simulated cycle</span><b data-cnc-parts>0 parts</b></div>'
                   '<button type="button" class="hud hud-btn hud-tr" data-cnc-pause aria-pressed="false">%s<span>Pause</span></button>'
                   '<div class="hud gcode" aria-hidden="true"><div class="gc-head">O1001 · MGPS fitting</div><ol data-gcode></ol></div>'
                   '<div class="hud dro" aria-hidden="true"><span>X<b data-dro="x">0.000</b></span><span>Z<b data-dro="z">0.000</b></span><span>S<b data-dro="s">0</b></span><span>T<b data-dro="t">00</b></span></div>'
                   % icon('pause'))
            stage_label = '3D model of a CNC lathe fed by a bar feeder. The feeder pushes a bar into the chuck, the turret turns, drills and parts off each piece, and finished parts drop into a tray.'
        panels.append('''
<div class="lab-panel lab-%s" id="panel-%s" role="tabpanel" aria-labelledby="tab-%s"%s>
  <div class="lab-grid">
    <div class="lab-stage-wrap slide3d s1">
      <div class="lab-stage" data-scene="%s" role="img" aria-label="%s"><canvas></canvas><div class="scene-pins"></div><div class="scene-tip" hidden></div>%s<div class="scene-loading">Loading 3D model</div></div>
      %s
    </div>
    <div class="lab-side slide3d s2">
      <p class="lab-intro">%s</p>
      <ol class="lab-steps" data-steps="%s">%s</ol>
      <p class="fine">%s</p>
    </div>
  </div>
</div>''' % (key, key, key, '' if n == 0 else ' hidden', key, e(stage_label), hud,
             ctrl + (photo_grid(b.get('photos'), 'shop-lab-' + key, b.get('photos_note'), b.title, 'shots lab-shots') if b.get('photos') else ''),
             inline(pre), key, step_html, inline(b.get('note'))))
    return '''
<div class="lab" id="lab">
  <div class="lab-head slide3d"><div><h3 class="sub-title">%s</h3><p>%s</p></div><div class="tabs" role="tablist" aria-label="3D models">%s</div></div>
  %s
</div>''' % (e(d.get('title')), inline(d.get('lede')), ''.join(tabs), ''.join(panels))


def kv_list(spec, sep='='):  # 'a = b; c = d' -> [(a, b), (c, d)]
    out = []
    for part in (spec or '').split(';'):
        if sep in part:
            k, v = part.split(sep, 1)
            out.append((k.strip(), v.strip()))
    return out


def gauge_widget(spec):
    mats = []
    for name, rng in kv_list(spec):
        bar, psi = [x.strip() for x in rng.split('=')]
        lo, hi = [float(x) for x in bar.split('-')]
        mats.append({'n': name, 'lo': lo, 'hi': hi, 'psi': psi.replace('-', '–')})
    btns = ''.join('<button type="button" class="filter%s" data-g-mat="%d" aria-pressed="%s">%s</button>'
                   % (' on' if i == 1 else '', i, 'true' if i == 1 else 'false', e(m['n'])) for i, m in enumerate(mats))
    return '''<div class="tw gauge-w" data-gauge='%s'>
  <div class="tw-head"><h4>%sTry it: chuck pressure by material</h4><p>Pick a material. The band shows the approximate range from my poster.</p></div>
  <div class="gauge-body">
    <svg class="gauge-svg" viewBox="0 0 240 150" role="img" aria-label="Chuck pressure gauge"></svg>
    <div class="gauge-side">
      <p class="gauge-read"><b data-g-bar></b><span>bar</span><b data-g-psi></b><span>psi</span></p>
      <div class="filters" role="group" aria-label="Material">%s</div>
      <p class="fine">Approximate only. Follow the machine's own chart.</p>
    </div>
  </div>
</div>''' % (e(json.dumps(mats)), icon('gauge'), btns)


def mcode_widget(spec, cycle):
    codes = []
    for code, rest in kv_list(spec):
        name, grp = [x.strip() for x in rest.split('@', 1)]
        codes.append((code, name, grp))
    groups = []
    for c in codes:
        if c[2] not in groups:
            groups.append(c[2])
    filt = ('<button type="button" class="filter on" data-mc-g="*" aria-pressed="true">All</button>' +
            ''.join('<button type="button" class="filter" data-mc-g="%s" aria-pressed="false">%s</button>' % (e(g), e(g)) for g in groups))
    grid = ''.join('<li data-g="%s" data-k="%s"><b>%s</b><span>%s</span></li>' % (e(g), e((c + ' ' + n + ' ' + g).lower()), e(c), e(n)) for c, n, g in codes)
    steps = ''.join('<li%s><b>%s</b><span>%s</span></li>' % (' class="mc-g"' if c.lower().startswith('g') else '', e(c), e(n)) for c, n in kv_list(cycle))
    return '''<div class="tw mc-w" data-mcodes>
  <div class="tw-head"><h4>%sFind a code from our machine's plate</h4><label class="mc-search">%s<input type="search" placeholder="Try chuck, coolant or M65" data-mc-q aria-label="Search the M-codes"></label></div>
  <div class="filters" role="group" aria-label="Code groups">%s</div>
  <ul class="mc-grid" data-mc-grid>%s</ul>
  <p class="mc-none" data-mc-none hidden>No code matches. Try another word.</p>
  <div class="mc-cycle">
    <div class="tw-head"><h4>One cycle, in order</h4><button type="button" class="btn btn-sm" data-mc-play>%s<span>Play the cycle</span></button></div>
    <ol class="mc-steps" data-mc-steps>%s</ol>
    <p class="fine">A simplified example, read left to right.</p>
  </div>
</div>''' % (icon('code'), icon('search'), filt, grid, icon('play'), steps)


def caliper_widget():
    return '''<div class="tw cal-w" data-caliper>
  <div class="tw-head"><h4>%sTry it: read a vernier caliper</h4><p>Drag the sliding jaw or use the slider. This caliper reads to 0.02 mm.</p></div>
  <div class="cal-box"><svg class="cal-svg" viewBox="0 0 680 190" role="img" aria-label="Vernier caliper scale"></svg></div>
  <input type="range" class="cal-range" min="0" max="40" step="0.02" value="18.42" data-cal-in aria-label="Jaw opening in millimetres">
  <div class="cal-read" data-cal-read>
    <div><span>Main scale, before the zero</span><b data-cal-main></b></div>
    <div><span>Vernier line that lines up</span><b data-cal-v></b></div>
    <div class="cal-total"><span>Reading</span><b data-cal-total></b></div>
  </div>
  <div class="cal-quiz">
    <button type="button" class="btn btn-sm" data-cal-new>%s<span>Test me</span></button>
    <form class="cal-ans" data-cal-form hidden><label>Your reading <input type="text" inputmode="decimal" autocomplete="off" data-cal-guess placeholder="0.00"> mm</label><button type="submit" class="btn btn-sm btn-primary">Check</button><output data-cal-out></output></form>
  </div>
</div>''' % (icon('target'), icon('reset'))


def render_learning(head=True):
    d = parse('learning.md')
    cards = []
    for i, b in enumerate(d.blocks):
        pre, parts = subs(b.body)
        body = md(pre) + ''.join('<h4>%s</h4>%s' % (inline(s.title), md(s.body)) for s in parts)
        media = ''
        if b.get('image'):
            media += '<figure class="topic-fig">%s<figcaption>%s</figcaption></figure>' % (img(b.get('image'), b.get('image_caption')), inline(b.get('image_caption')))
        shots = photo_grid(b.get('photos'), 'shop-%d' % i, b.get('photos_note'), b.title) if b.get('photos') else ''
        if b.get('gauge'):
            shots = gauge_widget(b.get('gauge')) + shots
        if b.get('codes'):
            shots = mcode_widget(b.get('codes'), b.get('cycle')) + shots
        if b.get('caliper'):
            shots = caliper_widget() + shots
        poster = ''
        if b.get('poster'):
            poster = ('<button type="button" class="topic-poster"%s>%s<span>%s View my LinkedIn poster</span></button>'
                      % (lb_attrs('topic-posters', b.get('poster'), b.title + ': LinkedIn poster'), img(b.get('poster'), '', use_thumb=True), icon('expand')))
        cards.append('''
<details class="topic spot"%s>
  <summary><span class="topic-n">%02d</span><span class="topic-t"><b>%s</b><span>%s</span></span><span class="topic-x" aria-hidden="true"></span></summary>
  <div class="topic-body"><div class="topic-text prose">%s</div><aside class="topic-aside">%s%s</aside>%s</div>
</details>''' % ('', i + 1, e(b.title), e(b.get('summary')), body, poster, media, shots))
    hd = '<div class="block-head"><h3 class="sub-title">%s</h3><p>%s</p></div>' % (e(d.get('title')), inline(d.get('lede'))) if head else ''
    return '<div class="learning">%s<div class="topics">%s</div></div>' % (hd, ''.join(cards))


def render_posters(auto=False):
    d = parse('data/posters.md')
    topics = []
    for b in d.blocks:
        if b.get('topic') not in topics:
            topics.append(b.get('topic'))
    filt = '<div class="filters" role="group" aria-label="Filter posters" data-filter-for="posters">%s</div>' % (
        '<button type="button" class="filter on" data-filter="*" aria-pressed="true">All</button>' +
        ''.join('<button type="button" class="filter" data-filter="%s" aria-pressed="false">%s</button>' % (e(t), e(t)) for t in topics))
    cards = []
    for b in d.blocks:
        day = b.get('day')
        meta = ('Day %s · ' % day if day else '') + b.get('topic')
        cards.append('<li class="poster" data-tags="%s"><button type="button"%s>%s<span class="poster-cap">%s<b>%s</b></span></button></li>'
                     % (e(b.get('topic')), lb_attrs('posters', b.get('image'), b.title, meta + '. ' + strip_md(b.body)),
                        img(b.get('image'), b.title, use_thumb=True), ('<em>Day %s</em>' % e(day)) if day else '', e(b.title)))
    return ('<div class="rail-wrap"><div class="rail-head">%s<div class="rail-nav"><button type="button" class="icon-btn" data-rail-prev aria-label="Scroll posters left">%s</button>'
            '<button type="button" class="icon-btn" data-rail-next aria-label="Scroll posters right">%s</button></div></div>'
            '<ul class="rail" id="posters" data-rail%s>%s</ul><p class="fine">%s</p></div>'
            % (filt, icon('prev'), icon('next'), ' data-auto' if auto else '', ''.join(cards), inline(d.get('note'))))


INTERN = {}
REPORT = {}


def render_internship():
    d = parse('internship.md')
    f = d.front
    INTERN.update(f)
    do = d.block('What I do')
    flow = items(d.block('How a part moves through my day').body)
    now = items(d.block("What I'm learning now").body)
    log = d.block('Learning log')
    post = d.block('LinkedIn posters')
    links = cards_row([block_card(d.block(t)) for t in ('Brass part in 3D', 'Day 1 to Day 80 report', 'Learning notes')], 'slide3d')
    role = '''
<div class="intern-top">
  <article class="role-card spot">
    <div class="role-id">%s<div><h3>%s</h3><p>%s</p></div></div>
    <dl class="role-meta"><div><dt>Role</dt><dd>%s</dd></div><div><dt>Since</dt><dd>%s</dd></div><div><dt>Where</dt><dd>%s</dd></div></dl>
    <div class="day-meter slide3d" aria-live="off">
      <svg viewBox="0 0 120 120" class="ring" aria-hidden="true"><circle cx="60" cy="60" r="52" class="ring-bg"/><circle cx="60" cy="60" r="52" class="ring-fg" pathLength="100" data-day-ring/></svg>
      <div class="day-num"><b data-live-days>77</b><span>days completed</span></div>
      <p class="day-note">Counted live from Day 1 on 7 Oct 2026. The ring fills one week at a time.</p>
    </div>
    <h4>What I do</h4>%s
  </article>
  <div class="intern-side">
    <figure class="intern-photo">%s<figcaption>%s</figcaption></figure>
    <div class="now-card spot"><h4>What I'm learning now</h4>%s</div>
  </div>
</div>''' % (img(f['logo'], f['company'] + ' logo', 'role-logo'), e(f['company']), e(f['place']), e(f['role']), e(f['period']), e(f['place']),
             ul(items(do.body), 'checks'), img(f['photo'], f['photo_caption']), e(f['photo_caption']), ul(now, 'dots'))
    process = '<div class="process"><h3 class="sub-title">How a part moves through my day</h3><ol class="flow">%s</ol></div>' % ''.join(
        '<li class="flow-step"><span class="flow-n">%d</span><b>%s</b><span>%s</span></li>' % ((i + 1,) + tuple(map(e, split_colon(x)))) for i, x in enumerate(flow))
    logs = '''
<div class="log-wrap log-solo">
  <div class="log spot" data-log data-start="%s" data-posted="%s">
    <div class="log-head"><h3 class="sub-title">%s</h3><p class="log-count"><b data-live-days>77</b> days, <b data-log-posts>5</b> posts</p></div>
    <p>%s</p>
    <div class="log-grid" role="img" aria-label="Learning log: one square per internship day, posted days highlighted"></div>
    <p class="log-legend"><span><i class="lg-day"></i>Day at UMed</span><span><i class="lg-post"></i>Posted on LinkedIn</span><span><i class="lg-today"></i>Today</span></p>
    <a class="btn btn-sm btn-li" href="%s" target="_blank" rel="noopener">%s<span>Follow my daily updates</span></a>
  </div>
</div>''' % (e(SITE['internship_start']), e(f['log_posted']), e(log.title), inline(log.body), SITE['linkedin'], icon('linkedin'))
    posters = '''
<div class="posters-main">
  <div class="block-head"><h3 class="sub-title">%s</h3><p>%s</p></div>%s
  <a class="btn btn-sm btn-li" href="%s" target="_blank" rel="noopener">%s<span>Follow my daily updates</span></a>
</div>''' % (e(post.title), inline(post.body), render_posters(auto=True), SITE['linkedin'], icon('linkedin'))
    ld = parse('learning.md')
    subpage('learning', 'Internship', ld.get('title'), ld.get('lede'), render_learning(head=False) + logs, 'Back to my internship')
    render_report()
    return section(d, role + render_lab() + links + process + posters, 'featured')


def render_report():
    d = parse('report.md')
    f = d.front
    start = datetime.date(*map(int, SITE['internship_start'].split('-')))
    posters = parse('data/posters.md')
    days = {}
    for b in posters.blocks:
        if b.get('day'):
            days.setdefault(int(b.get('day')), []).append(b)
    rows = ['| Day | Date | What I posted about |', '|---|---|---|', '| 1 | %s | Started as Production Intern at UMed Technologies |' % start.strftime('%d %b %Y').lstrip('0')]
    for n in sorted(days):
        dt = start + datetime.timedelta(days=n - 1)
        rows.append('| %d | %s | %s |' % (n, dt.strftime('%d %b %Y').lstrip('0'), '; '.join(b.title for b in days[n])))
    rows.append('| 80 | %s | This report |' % (start + datetime.timedelta(days=79)).strftime('%d %b %Y').lstrip('0'))
    secs = []
    for i, b in enumerate(d.blocks):
        body = md(b.body)
        if b.get('log') == 'yes':
            body += '<div class="rp-log">%s</div>' % table(rows)
        secs.append('<section class="rp-sec"><h3><span class="rp-n">%d</span>%s</h3>%s</section>' % (i + 1, e(b.title), body))
    meta = ''.join('<div><dt>%s</dt><dd>%s</dd></div>' % (k, e(f[v])) for k, v in (('To', 'to'), ('From', 'from'), ('Course', 'college'), ('Period', 'period'), ('Date', 'date')))
    sheet = '''
<article class="report-sheet" aria-label="%s">
  <header class="rp-head">%s<div><p class="rp-kicker">%s</p><h3 class="rp-title">%s</h3><p class="rp-sub">%s, %s</p></div></header>
  <dl class="rp-meta">%s</dl>
  %s
  <footer class="rp-sign">
    <div><p>Submitted by</p><b>%s</b><span>%s</span><i>Signature and date</i></div>
    <div><p>Reviewed by</p><b>&nbsp;</b><span>Manager, %s</span><i>Signature and date</i></div>
  </footer>
</article>''' % (e(f['title']), img(INTERN['logo'], INTERN['company'] + ' logo', 'rp-logo', lazy=False), e(f['title']), e(f['subtitle']),
                 e(INTERN['role']), e(INTERN['company']), meta, ''.join(secs), e(SITE['name']), e(INTERN['role']), e(INTERN['company']))
    pdf = 'docs/' + f['pdf_name']
    dl = ('<a class="btn btn-primary" href="%s" download>%s<span>Download the PDF</span></a>' % (asset(pdf), icon('download'))) if os.path.exists(apath(pdf)) else ''
    actions = '<div class="rp-actions">%s<p class="fine">%s</p></div>' % (dl, inline(f['note']))
    REPORT['sheet'] = sheet
    subpage('report', 'Internship', '%s: %s' % (f['title'], f['subtitle']), f['lede'], actions + sheet, f['back'])


def render_brass_page():
    d = parse('brass.md')
    f = d.front
    steps = ''.join('<li class="lab-step" data-step="%d"><button type="button" aria-pressed="false"><span class="ls-n">%d</span><span class="ls-t">%s</span></button><p>%s</p></li>'
                    % (i, i + 1, e(b.title), inline(b.body)) for i, b in enumerate(d.blocks))
    return '''
<dialog class="subpage" id="sub-%s" data-sub-id="%s" aria-labelledby="sub-%s-title">
  <div class="sub-bar"><button type="button" class="btn btn-sm sub-back" data-close>%s<span>%s</span></button><p class="sub-crumb">Internship <span aria-hidden="true">/</span> Brass part</p></div>
  <div class="sub-in">
    <header class="sub-head"><h2 id="sub-%s-title">%s</h2><p class="lede">%s</p></header>
    <div class="brass spot">
      <div class="brass-stage-wrap"><div class="case-stage brass-stage" data-scene="brass" role="img" aria-label="Live 3D model of the brass part"><canvas></canvas><div class="scene-pins"></div><div class="scene-tip" hidden></div><div class="hud hud-tl"><span class="live-dot"></span><span>Live 3D model</span></div><div class="encl-ctrl"><button type="button" class="hud hud-btn" data-brass-cut aria-pressed="false">%s<span>Cut in half</span></button><button type="button" class="hud hud-btn" data-brass-flip aria-pressed="false">%s<span>Flip over</span></button></div><div class="hud hud-bl hint">Drag to turn. Pick a step to machine it.</div><div class="scene-loading">Loading 3D model</div></div></div>
      <div class="brass-side">
        <ol class="lab-steps brass-steps" data-brass-steps>%s</ol>
        <p class="fine">%s</p>
      </div>
    </div>
    %s
  </div>
</dialog>''' % (e(f['id']), e(f['id']), e(f['id']), icon('prev'), e(f['back']), e(f['id']), e(f['title']), inline(f['lede']), icon('cut'), icon('reset'),
                 steps, inline(f['note']), photo_grid(f.get('photos'), 'shop-brass', f.get('photos_note'), f['title'], 'shots brass-shots'))


def render_bionic(b):
    pre, parts = subs(b.body)
    P = {p.title: p for p in parts}
    rows = ''
    for x in items(P['In our prototype'].body):
        k, v = [y.strip() for y in x.split('|', 1)]
        rows += '<div><dt>%s</dt><dd>%s</dd></div>' % (e(k), e(v))
    grips = ''.join('<button type="button" class="filter%s" data-bh-grip="%s" aria-pressed="%s">%s</button>' % (' on' if k == 'power' else '', k, 'true' if k == 'power' else 'false', n)
                    for k, n in (('power', 'Power grip'), ('pinch', 'Pinch'), ('point', 'Point')))
    servo = ''.join('<span><i data-bh-s="%d"></i><em>%s</em></span>' % (i, n) for i, n in enumerate(['T', 'I', 'M', 'R', 'L']))
    return '''
<article class="bionic spot slide3d" id="bionic-hand">
  <div class="bh-info">
    <p class="case-status"><span class="status s-lab">%s</span></p>
    <h3 class="bh-title">%s</h3>
    <button type="button" class="bh-cover"%s>%s<span class="bh-cover-tag">%s<span>Our prototype</span></span></button>
    <p class="bh-cap">%s</p>
    <div class="prose">%s</div>
    <h4>In our prototype</h4><dl class="bh-parts">%s</dl>
    <ul class="tags">%s</ul>
  </div>
  <div class="bh-live">
    <div class="bh-stage-wrap"><div class="case-stage bh-stage" data-scene="bionic" role="img" aria-label="Live 3D concept model of the bionic hand in a forearm housing"><canvas></canvas><div class="scene-pins"></div><div class="scene-tip" hidden></div>
      <div class="hud hud-tl"><span class="live-dot"></span><span>Live concept model</span></div>
      <div class="encl-ctrl"><button type="button" class="hud hud-btn" data-bh-xray aria-pressed="false">%s<span>See inside</span></button></div>
      <div class="hud bh-emg"><p><span>EMG signal, simulated</span><b data-bh-level>0%%</b></p><canvas data-bh-trace></canvas></div>
      <div class="hud bh-servo" aria-hidden="true">%s</div>
      <p class="hud bh-coach" data-bh-coach hidden></p>
      <div class="scene-loading">Loading 3D model</div></div></div>
    <div class="bh-ctrl">
      <button type="button" class="btn btn-primary bh-flex" data-bh-flex aria-pressed="false">%s<span>Hold to flex</span></button>
      <div class="filters bh-grips" role="group" aria-label="Grip">%s</div>
      <button type="button" class="btn bh-practice" data-bh-practice aria-pressed="false">%s<span>Practice</span></button>
    </div>
    <p class="bh-demo">%s</p>
    <p class="fine">%s</p>
  </div>
</article>''' % (e(b.get('status')), e(b.title), lb_attrs('bionic', b.get('cover'), b.title + ': our prototype', b.get('cover_caption')), img(b.get('cover'), 'Our EMG-controlled bionic hand prototype'), icon('expand'),
                 e(b.get('cover_caption')), md(pre), rows, chips(csv(b.get('tags')), 'tag'), icon('chip'), servo, icon('hand'), grips, icon('target'),
                 inline(P['Try the live demo'].body), inline(b.get('model_note')))


def project_art(kind):
    arts = {
        'gait': '<svg viewBox="0 0 200 110" aria-hidden="true"><path class="a1" d="M10 90h180"/><g class="a2"><circle cx="58" cy="22" r="8"/><path d="M58 30v28l-14 30M58 58l16 30M58 40l-16 12M58 40l18 8"/></g><path class="a3" d="M110 80c10-30 22-30 32 0s22 30 32 0" /><circle class="a4" cx="142" cy="50" r="3"/></svg>',
        'monitor': '<svg viewBox="0 0 200 110" aria-hidden="true"><rect class="a1" x="30" y="14" width="140" height="74" rx="8"/><path class="a3" d="M40 56h24l6-18 10 36 8-26 6 8h56"/><path class="a2" d="M86 98h28M100 88v10"/><path class="a4" d="M150 26c6 4 6 12 0 16M156 22c10 7 10 17 0 24"/></svg>',
        'hand': '<svg viewBox="0 0 200 110" aria-hidden="true"><path class="a2" d="M78 100V58l-10-22a6 6 0 0 1 11-5l9 18V20a6 6 0 0 1 12 0v26-32a6 6 0 0 1 12 0v32-26a6 6 0 0 1 12 0v30-20a6 6 0 0 1 12 0v40c0 18-10 32-28 32z"/><path class="a3" d="M20 70h12l4-10 6 20 4-12 5 6h10"/><path class="a1" d="M150 70h10l4-8 5 16 4-10 4 4h8"/></svg>',
    }
    return arts.get(kind, '')


def render_app_card(b):
    """MediTrack on the main page: cover, short text and the ways in (project page, live demo, live app)."""
    m = parse('meditrack.md').front
    cov_p, cov_c = photo_list(b.get('cover'))[0]
    pre = re.sub(r'^- .*$', '', b.body, flags=re.M).strip()
    shots = ''.join('<li><button type="button" class="case-thumb"%s>%s</button></li>' % (lb_attrs('meditrack-card', p, c, 'MediTrack, prototype. The real app with invented data.'), img(p, c, use_thumb=True))
                    for p, c in photo_list(b.get('photos')))
    return """
<article class="appc spot" id="meditrack-card" aria-labelledby="meditrack-title">
  <div class="appc-visual">
    <a class="appc-cover" href="#meditrack" data-sub="meditrack" aria-label="Open the MediTrack project page">%s</a>
    <ul class="appc-thumbs" aria-label="Screens of the app">%s</ul>
  </div>
  <div class="appc-body">
    <p class="case-status"><span class="status s-doing">%s</span><span>%s</span></p>
    <h3 id="meditrack-title" class="appc-title">%s</h3>
    <p class="case-sub">%s</p>
    <div class="appc-text">%s%s</div>
    <ul class="tags">%s</ul>
    <div class="btn-row">
      <a class="btn btn-primary" href="#meditrack" data-sub="meditrack"><span>See the whole project</span>%s</a>
      <a class="btn" href="#demos" data-sub="demos" data-demo="meditrack">%s<span>Try the simulation</span></a>
      <a class="btn" href="%s" target="_blank" rel="noopener">%s<span>Open the live app</span></a>
    </div>
    <div class="safety">%s<p>%s</p></div>
  </div>
</article>""" % (img(cov_p, cov_c, 'appc-img'), shots, e(b.get('status')), e(b.get('period')), e(b.title), e(b.get('subtitle')), md(pre), ul(items(b.body), 'checks'),
                 chips(csv(b.get('tags')), 'tag'), icon('right'), icon('play'), e(m['live']), icon('external'), icon('alert'), inline(b.get('note')))


def video_fig(path, poster, caption):
    return ('<figure class="mt-video"><video controls muted playsinline preload="none" poster="%s"><source src="%s" type="video/mp4">Your browser cannot play this video.</video><figcaption>%s</figcaption></figure>'
            % (asset(poster), asset(path), inline(caption)))


def render_meditrack_page():
    """The whole MediTrack project on its own sub-page (#meditrack), from content/meditrack.md."""
    d = parse('meditrack.md')
    f = d.front
    meta = 'MediTrack, prototype. The real app with invented data.'
    facts = ''.join('<li><b>%s</b><span>%s</span></li>' % tuple(map(e, pipes(x)[:2])) for x in items(d.block('In numbers').body))
    def group(name, cls):
        return '<div class="%s">%s</div>' % (cls, ''.join('<article class="mt-card spot"><h3>%s</h3><div class="prose">%s</div></article>' % (e(b.title), md(b.body))
                                                          for b in d.blocks if b.get('group') == name))
    keyed = [b for b in d.blocks if b.get('key')]
    jump = ''.join('<li><button type="button" class="filter" data-jump="%s">%s</button></li>' % (e(b.get('key')), e(b.get('nav') or b.title)) for b in keyed)
    jump += ''.join('<li><button type="button" class="filter" data-jump="%s">%s</button></li>' % x for x in (('mt-screens', 'Screens'), ('mt-docs', 'Documents')))
    secs = {}
    for b in keyed:
        pics = ''.join('<button type="button" class="mt-draw"%s>%s<span class="zoom-pill">%s Enlarge</span></button>'
                       % (lb_attrs('meditrack-drawings', p, c, 'MediTrack, prototype.'), img(p, c), icon('expand')) for p, c in photo_list(b.get('images')))
        secs[b.get('key')] = ('<section class="mt-sec" id="%s" tabindex="-1"><h3>%s</h3><div class="prose">%s</div>%s</section>'
                              % (e(b.get('key')), e(b.title), md(b.body), '<div class="mt-draws">%s</div>' % pics if pics else ''))
    def rail(title, cls):
        b = d.block(title)
        shots = ''.join('<li><button type="button" class="mt-shot"%s>%s</button><p>%s</p></li>' % (lb_attrs('meditrack-screens', p, c, meta), img(p, c, use_thumb=True), e(c))
                        for p, c in photo_list(b.get('photos')))
        return '<h4>%s</h4><ul class="mt-shots %s" tabindex="0" aria-label="%s">%s</ul>' % (e(title), cls, e(title), shots)
    docs = ''
    for x in items(d.block('Documents').body):
        p, t, s = pipes(x)
        docs += ('<li><a class="mt-doc spot" href="%s" target="_blank" rel="noopener">%s<span><b>%s</b><span>%s</span></span></a></li>' % (asset(p), icon('doc'), e(t), e(s)))
    order = ''.join(secs[k] for k in ('mt-deadline', 'mt-roles', 'mt-hood', 'mt-story', 'mt-tests', 'mt-problems', 'mt-why'))
    inner = """
<div class="mt-top">
  %s
  <div class="mt-side">
    <ul class="mt-facts">%s</ul>
    <div class="btn-row">
      <a class="btn btn-primary" href="#demos" data-sub="demos" data-demo="meditrack">%s<span>Try the simulation</span></a>
      <a class="btn" href="%s" target="_blank" rel="noopener">%s<span>Open the live app</span></a>
    </div>
    <p class="fine">%s</p>
  </div>
</div>
%s
<nav class="mt-jump" aria-label="On this page"><ul>%s</ul></nav>
%s
%s
%s
<section class="mt-sec" id="mt-screens" tabindex="-1"><h3>Every screen</h3>%s%s%s</section>
<section class="mt-sec" id="mt-docs" tabindex="-1"><h3>Documents</h3><ul class="mt-docs">%s</ul></section>
<div class="safety">%s<p>%s</p></div>""" % (
        video_fig(f['video'], f['video_poster'], f['video_caption']), facts, icon('play'), e(f['live']), icon('external'), inline(f['live_note']),
        group('idea', 'mt-cards'), jump, order, group('limits', 'mt-cards'), group('mine', 'mt-cards mt-three'),
        rail('Screens on a computer', 'wide'), rail('Screens on a phone', 'tall'), video_fig(f['tour'], f['tour_poster'], f['tour_caption']),
        docs, icon('alert'), inline(f['note']))
    subpage(f['id'], f['crumb'], f['title'], f['lede'], inner, 'Projects')


def render_demos_page():
    """Second page: a live simulation with a dashboard for each project (#demos). The logic is in 44- and 45-*.js."""
    d = parse('demos.md')
    f = d.front
    tabs, panels = '', ''
    for i, b in enumerate(d.blocks):
        k = b.get('key')
        pre, parts = subs(b.body)
        P = {p.title: p for p in parts}
        tabs += ('<button type="button" role="tab" id="tab-demo-%s" aria-controls="panel-demo-%s" aria-selected="%s" data-tab="demo-%s">%s<span>%s</span></button>'
                 % (k, k, 'true' if i == 0 else 'false', k, icon('list' if k == 'meditrack' else 'pulse'), e(b.get('tab'))))
        if k == 'meditrack':
            stage = ('<div class="mtd" data-mt-demo data-icon="%s"><noscript>This simulation needs JavaScript.</noscript></div>' % asset('img/projects/meditrack/12_app_icon_512.png'))
            tips = '<div class="demo-tips"><h4>Try this</h4><ol>%s</ol></div>' % ''.join('<li>%s</li>' % inline(x) for x in items(P['Try this'].body))
        else:
            presets = ''.join('<button type="button" class="filter%s" data-np-set="%s" aria-pressed="%s">%s</button>' % (' on' if n == 0 else '', v, 'true' if n == 0 else 'false', t)
                              for n, (v, t) in enumerate((('72,14', 'Resting'), ('104,22', 'After a walk'), ('64,8', 'Slow breathing'))))
            stage = """<div class="npd" data-np-demo>
  <div class="npd-screen">
    <div class="npd-head"><span class="npd-tag">Simulated signals</span><button type="button" class="npd-btn" data-np-play aria-pressed="true">%s<span>Pause</span></button></div>
    <div class="npd-lane"><div class="npd-plot"><p>Pulse, fingertip</p><canvas data-np-pulse role="img" aria-label="Simulated pulse wave, moving"></canvas></div><div class="npd-num np-a"><b data-np-hr>72</b><span>beats per minute</span></div></div>
    <div class="npd-lane"><div class="npd-plot"><p>Breath, face mask</p><canvas data-np-breath role="img" aria-label="Simulated breathing wave, moving"></canvas></div><div class="npd-num np-b"><b data-np-br>14</b><span>breaths per minute</span></div></div>
    <div class="npd-trends">
      <figure><figcaption><span>Pulse rate, last 60 seconds</span><b data-np-hr-at></b></figcaption><canvas data-np-hr-trend role="img" aria-label="Simulated pulse rate over the last 60 seconds"></canvas></figure>
      <figure><figcaption><span>Breathing rate, last 60 seconds</span><b data-np-br-at></b></figcaption><canvas data-np-br-trend role="img" aria-label="Simulated breathing rate over the last 60 seconds"></canvas></figure>
    </div>
  </div>
  <div class="npd-ctrl">
    <div class="filters" role="group" aria-label="Example">%s</div>
    <label class="npd-range"><span>Pulse <b data-np-hr-out>72</b> per minute</span><input type="range" min="50" max="140" value="72" data-np-hr-in></label>
    <label class="npd-range"><span>Breaths <b data-np-br-out>14</b> per minute</span><input type="range" min="6" max="30" value="14" data-np-br-in></label>
  </div>
</div>""" % (icon('pause'), presets)
            tips = '<div class="demo-tips"><h4>How to read it</h4><ul>%s</ul></div>' % ''.join('<li>%s</li>' % leadin(inline(x)) for x in items(P['How to read it'].body))
        panels += ('<section class="demo-panel" role="tabpanel" id="panel-demo-%s" aria-labelledby="tab-demo-%s"%s><header class="demo-head"><h3>%s</h3><p>%s</p></header>%s%s<div class="safety">%s<p>%s</p></div>%s</section>'
                   % (k, k, '' if i == 0 else ' hidden', e(b.get('headline')), inline(pre), stage, tips, icon('alert'), inline(P['Note'].body),
                      '<div class="btn-row"><a class="btn" href="#meditrack" data-sub="meditrack"><span>See the whole project</span>%s</a></div>' % icon('right') if k == 'meditrack'
                      else '<div class="btn-row"><a class="btn" href="#projects"><span>Back to the project</span>%s</a></div>' % icon('right')))
    subpage(f['id'], f['crumb'], f['title'], f['lede'], '<div class="tabs demo-tabs" role="tablist" aria-label="Projects">%s</div>%s' % (tabs, panels), 'Projects')
    return cards_row([sub_card(f['id'], f['title'], f['card'], 'Open the demos', f['image'])])


def render_projects():
    d = parse('projects.md')
    ideas = parse('ideas.md')
    a = d.blocks[0]
    pre, parts = subs(a.body)
    P = {p.title: p for p in parts}
    prog = items(P['Progress'].body)
    done = sum(1 for x in prog if x.startswith('[x]'))
    doing = sum(1 for x in prog if x.startswith('[~]'))
    pct = round((done + doing * 0.5) / len(prog) * 100)
    # pictures: one main photo, the system drawing, then a strip of close-ups; all open in one lightbox group
    meta = a.title + '. ' + a.get('note')
    main_p, main_c = photo_list(a.get('photo'))[0]
    draw_p, draw_c = photo_list(a.get('drawing'))[0]
    thumbs = ''.join('<li><button type="button" class="case-thumb"%s>%s</button></li>' % (lb_attrs('nasopulse', p, c, meta), img(p, c, use_thumb=True))
                     for p, c in photo_list(a.get('photos')))
    def col(title):
        return '<div><h4>%s</h4>%s</div>' % (e(title), md(P[title].body))
    case = '''
<article class="case" aria-labelledby="case-title">
  <div class="case-visual">
    <figure class="case-photo">
      <button type="button" class="case-shot"%s>%s<span class="zoom-pill">%s Enlarge</span></button>
      <figcaption>%s</figcaption>
    </figure>
    <figure class="case-photo case-drawing">
      <button type="button" class="case-shot"%s>%s</button>
      <figcaption>%s</figcaption>
    </figure>
    <ul class="case-thumbs" aria-label="More photos of the prototype">%s</ul>
  </div>
  <div class="case-body">
    <p class="case-status"><span class="status s-doing">%s</span><span>%s</span></p>
    <h3 id="case-title">%s</h3>
    <p class="case-sub">%s</p>
    <div class="case-lede">%s</div>
    <ul class="tags">%s</ul>
    <div class="case-cols">%s%s</div>
    <div class="case-cols">%s%s</div>
    <div class="case-next">%s</div>
    <div class="btn-row case-demo"><a class="btn btn-primary" href="#demos" data-sub="demos" data-demo="nasopulse">%s<span>Try the simulation</span></a></div>
    <div class="progress-block">
      <div class="progress-head"><h4>Progress</h4><span><b>%d%%</b> complete</span></div>
      <div class="progress-bar" role="progressbar" aria-valuenow="%d" aria-valuemin="0" aria-valuemax="100" aria-label="Project progress"><span style="--p:%d%%"></span></div>
      %s
    </div>
    <dl class="case-team"><div><dt>Team</dt><dd>%s</dd></div><div><dt>Supervisor</dt><dd>%s</dd></div></dl>
    <div class="safety">%s<p>%s</p></div>
  </div>
</article>''' % (lb_attrs('nasopulse', main_p, main_c, meta), img(main_p, main_c, 'case-img', lazy=False), icon('expand'), e(main_c),
                 lb_attrs('nasopulse', draw_p, draw_c, meta), img(draw_p, draw_c, 'case-img'), e(draw_c), thumbs,
                 e(a.get('status')), e(a.get('period')), e(a.title), e(a.get('subtitle')), md(pre), chips(csv(a.get('tags')), 'tag'),
                 col('The problem'), col('What we built'), col('My part'), col('What I learned'), col('What is next'), icon('play'),
                 pct, pct, pct, ul(prog), e(a.get('team')), e(a.get('supervisor')), icon('award'), inline(a.get('note')))
    en = d.block('Enclosure design')
    encl = ''
    if en is not None and en.get('hidden') != 'yes':
        en_pre, en_parts = subs(en.body)
        en_sizes = next((x for x in en_parts if x.title == 'Sizes'), None)
        en_feats = [x for x in en_parts if x.title != 'Sizes']
        sizes = ''.join('<div><dt>%s</dt><dd>%s</dd></div>' % (e(r.split('|')[0].strip()), e(r.split('|')[1].strip()))
                        for r in items(en_sizes.body if en_sizes else '') if '|' in r)
        feats = ''.join('<li class="lab-step" data-step="%d"><button type="button" aria-pressed="false"><span class="ls-n">%d</span><span class="ls-t">%s</span></button><p>%s</p></li>'
                        % (i, i + 1, e(f.title), inline(f.body)) for i, f in enumerate(en_feats))
        encl = '''
<article class="encl spot slide3d" aria-labelledby="encl-title">
  <div class="encl-body">
    <p class="case-status"><span class="status s-doing">%s</span><span>%s</span></p>
    <h3 id="encl-title" class="encl-title">%s</h3>
    <p>%s</p>
    <dl class="encl-sizes">%s</dl>
    <ol class="lab-steps encl-steps" data-encl-steps aria-label="Design features">%s</ol>
    <p class="fine">%s</p>
  </div>
  <div class="encl-stage-wrap">
    <div class="case-stage encl-stage" data-scene="encl" role="img" aria-label="%s"><canvas></canvas><div class="scene-pins"></div><div class="scene-tip" hidden></div>
      <div class="hud hud-tl"><span class="live-dot"></span><span>Live 3D CAD model</span></div>
      <div class="encl-ctrl"><button type="button" class="hud hud-btn" data-encl-open aria-pressed="false">%s<span>Open lids</span></button><button type="button" class="hud hud-btn" data-encl-xray aria-pressed="false">%s<span>See inside</span></button></div>
      <div class="hud hud-bl hint">Drag to turn. Tap a lid to open it.</div>
      <div class="scene-loading">Loading 3D model</div>
    </div>
  </div>
</article>''' % (e(en.get('status')), e(en.get('stage')), e(en.title), inline(en_pre), sizes, feats, inline(en.get('note')),
                     e('3D model of the enclosure: a cream ESP32 case with a teal snap-fit lid, and a finger housing with a teal top and a finger tunnel. A cable runs from the back of the case to the finger housing.'),
                     icon('layers'), icon('chip'))
    research = d.block('Research paper')
    rpre = re.sub(r'^- .*$', '', research.body, flags=re.M).strip()
    paper = '''
<div class="paper-row">
  <div class="paper-card spot"><div><p class="case-status"><span class="status s-review">%s</span></p><h4>%s</h4><p>%s</p></div><div><h5>Research interests</h5><ul class="chips-row">%s</ul></div></div>
</div>''' % (e(research.get('status')), e('Conference paper: dual-head stethoscope'), inline(rpre), chips(items(research.body)))
    others = ''.join('''
<article class="proj spot"><div class="proj-art">%s</div><div class="proj-body"><p class="case-status"><span class="status %s">%s</span></p><h4>%s</h4><p>%s</p><ul class="tags">%s</ul></div></article>'''
                     % (project_art(b.get('art')), 's-done' if b.get('status') == 'Completed' else 's-lab', e(b.get('status')), e(b.title), inline(b.body), chips(csv(b.get('tags')), 'tag'))
                     for b in d.blocks if b.get('kind') == 'other')
    idea_cards = ''.join('<article class="idea spot"><p class="idea-stage">%s</p><h4>%s</h4><p>%s</p></article>' % (e(b.get('stage')), e(b.title), inline(b.body))
                         for b in ideas.blocks if b.get('kind') != 'panel')
    wwm = [b for b in ideas.blocks if b.get('kind') == 'panel'][0]
    ideas_html = '''
<div class="ideas">
  <div class="ideas-grid">%s</div>
  <div class="wwm-band"><div><h4>%s</h4><p>%s</p></div><div class="btn-row"><button type="button" class="btn btn-primary" data-open="wwm">%s<span>See how we can work together</span></button><a class="btn" href="%s">%s<span>Email me your idea</span></a></div></div>
</div>''' % (idea_cards, e(wwm.title), inline(wwm.get('headline')), icon('briefcase'), mailto('Collaboration idea'), icon('mail'))
    IDEAS['html'] = ideas_html
    bion = ''.join(render_bionic(b) for b in d.blocks if b.get('kind') == 'bionic')
    app = ''.join(render_app_card(b) for b in d.blocks if b.get('kind') == 'app')
    render_meditrack_page()
    demos = render_demos_page()
    return section(d, case + paper + encl + app + demos + bion + '<div class="block-head"><h3 class="sub-title">Other projects</h3></div><div class="proj-grid">%s</div>' % others, 'featured')


IDEAS = {}


def render_equipment():
    d = parse('data/equipment.md')
    other = parse('data/equipment-other.md')
    cards, tpls = [], []
    for i, b in enumerate(d.blocks):
        photos = csv(b.get('photos'))
        pre, parts = subs(b.body)
        mine = 'My photographs' in b.get('source')
        cards.append('<li><button type="button" class="eq spot" data-eq="%d">%s<span class="eq-t"><b>%s</b><span>%s</span></span><span class="eq-src%s">%s</span></button></li>'
                     % (i, img(photos[0], '', use_thumb=True) if photos else '', e(b.title), e(b.get('category')), ' mine' if mine else '', 'My photo' if mine else 'Reference'))
        gallery = ''.join('<button type="button" class="eq-ph"%s>%s</button>' % (lb_attrs('eq-%d' % i, p, b.title, b.get('source')), img(p, b.title + ' photo', use_thumb=True)) for p in photos)
        tpls.append('<template id="eq-%d"><header class="dr-head"><p class="dr-k">%s · %s</p><h3>%s</h3><p class="dr-lede">%s</p></header><div class="dr-gallery">%s</div><p class="fine">%s</p><div class="prose">%s</div></template>'
                    % (i, e(b.get('category')), e(b.get('department')), e(b.title), inline(pre), gallery, e(b.get('source')),
                       ''.join('<h4>%s</h4>%s' % (inline(s.title), md(s.body)) for s in parts)))
    oth = ''.join('<li><b>%s</b><span>%s</span></li>' % (e(b.title), inline(re.sub(r'\n+', ' ', b.body))) for b in other.blocks)
    return ('<div class="equip"><div class="block-head"><h4>%s</h4><p class="fine">%s</p></div><ul class="eq-grid">%s</ul>'
            '<details class="eq-more"><summary>%s</summary><ul class="eq-other">%s</ul></details></div>%s'
            % (e(d.get('title')) + ' <span class="count">%d</span>' % len(d.blocks), inline(d.get('note')), ''.join(cards), e(other.get('title')), oth, ''.join(tpls)))


def render_career():
    d = parse('career.md')
    path = items(d.block('Path').body)
    steps = []
    for i, x in enumerate(path):
        when, what, where = pipes(x)
        state = 'past' if i < len(path) - 3 else ('now' if i == len(path) - 3 else 'next')
        steps.append('<li class="cp %s"><span class="cp-when">%s</span><b>%s</b><span>%s</span></li>' % (state, e(when), e(what), e(where)))
    cols = ''.join('<div class="grow-col spot"><h4>%s</h4>%s</div>' % (e(t), ul(items(d.block(t).body), 'dots')) for t in ('I have today', 'Learning now', 'Next to study'))
    comp = ''.join('<li><b>%s</b><span>%s</span></li>' % tuple(map(e, pipes(x))) for x in items(d.block('Companies I am preparing for').body))
    return '''
<div class="career">
  <ol class="career-path" data-career>%s</ol>
  <div class="grow-cols">%s</div>
  <div class="goal spot"><p>%s</p><div><h5>Companies I am preparing for</h5><ul class="companies">%s</ul></div></div>
</div>''' % (''.join(steps), cols, inline(d.get('goal')), comp)


def render_experience():
    d = parse('experience.md')
    full = experience_list(d, False)
    subpage('experience-details', 'Experience', d.get('details_title'), d.get('details_text'), full, 'Back to the main page')
    card = sub_card('experience-details', d.get('details_title'), d.get('details_text'), d.get('details_cta'), d.get('details_image'))
    return section(d, experience_list(d, True) + cards_row([card]))


def experience_list(d, compact):
    out = []
    for i, b in enumerate(d.blocks):
        lines = b.body.strip().split('\n')
        first_li = next((n for n, l in enumerate(lines) if l.startswith('- ')), len(lines))
        lead_text = '\n'.join(lines[:first_li]).strip()
        after_text = '\n'.join(l for l in lines[first_li:] if not l.startswith('- ')).strip()
        extra = ''
        if compact:
            pass
        elif b.get('photos'):
            extra += '<ul class="photo-strip">%s</ul>' % ''.join(
                '<li><button type="button"%s>%s</button></li>' % (lb_attrs('photos-%d' % i, p, cap, b.get('org') + ', ' + b.get('period')), img(p, cap, use_thumb=True))
                for p, cap in pairs(b.get('photos')))
        if b.get('departments') and not compact:
            extra += '<div class="depts"><h5>Departments I saw</h5><ul class="chips-row">%s</ul></div>' % chips(csv(b.get('departments')))
        if b.get('clients') and not compact:
            rows = []
            vals = []
            for c in csv(b.get('clients')):
                m = re.match(r'^(.*?)\s+(\d[\d,]*)(\+?)$', c)
                if m:
                    vals.append((m.group(1), int(m.group(2).replace(',', '')), m.group(3)))
            mx = max(v for _, v, _ in vals)
            rows = ''.join('<li><span class="cb-name">%s</span><span class="cb-bar"><i style="--w:%.1f%%"></i></span><b>%d%s</b></li>' % (e(n), max(v / mx * 100, 1.5), v, plus) for n, v, plus in vals)
            extra += '<div class="clients"><h5>Delivered per client</h5><ul class="client-bars">%s</ul><p class="fine">Plus political party digital accounts. Counts are approximate.</p></div>' % rows
        if b.get('equipment') == 'yes' and not compact:
            extra += render_equipment()
        btns = ''
        if b.get('certificate'):
            btns += '<button type="button" class="btn btn-sm"%s>%s<span>View certificate</span></button>' % (
                lb_attrs(('cert-xpc-%d' if compact else 'cert-exp-%d') % i, b.get('certificate'), b.get('certificate_title'), b.get('certificate_meta'), b.get('certificate')), icon('award'))
        if b.get('link'):
            to = b.get('link')
            sub = '' if to == '#internship' else ' data-sub="%s"' % e(to[1:])
            btns += '<a class="btn btn-sm" href="%s"%s>%s<span>%s</span></a>' % (e(to), sub, icon('right'), 'See the featured section' if to == '#internship' else 'See the design work')
        logo = img(b.get('logo'), b.get('org') + ' logo', 'xp-logo') if b.get('logo') else '<span class="xp-logo xp-mono">%s</span>' % e(b.get('org')[:2])
        out.append('''
<li class="xp%s">
  <span class="xp-node" aria-hidden="true"></span>
  <article class="xp-card spot">
    <header class="xp-head">%s<div><h3>%s</h3><p class="xp-org">%s<span>%s</span></p></div><p class="xp-when"><span class="xp-type">%s</span>%s</p></header>
    %s%s%s%s
    <div class="btn-row">%s</div>
  </article>
</li>''' % (' current' if b.get('current') else '', logo, e(b.title), e(b.get('org')), e(b.get('place')), e(b.get('type')), e(b.get('period')),
            ('<p>%s</p>' % inline(lead_text)) if lead_text else '',
            ul(items(b.body)[:1] if compact and not lead_text else ([] if compact else items(b.body)), 'dots') if items(b.body) and not (compact and lead_text) else '',
            ('<p class="fine">%s</p>' % inline(after_text)) if after_text and not compact else '', extra, btns))
    return '<ol class="timeline%s" data-timeline>%s</ol>' % (' timeline-compact' if compact else '', ''.join(out))


def render_skills():
    d = parse('skills.md')
    groups = [b for b in d.blocks if b.get('icon')]
    bento = ''.join('<article class="skill-card spot s%d"><div class="sk-head"><span class="sk-ic">%s</span><h3>%s</h3><span class="count">%d</span></div><ul class="chips-row">%s</ul></article>'
                    % (i, icon(b.get('icon')), e(b.title), len(items(b.body)), chips(items(b.body))) for i, b in enumerate(groups))
    tools = items(d.block('Tools').body)
    tl = ''.join('<li>%s<span>%s</span></li>' % (img(pipes(t)[1], ''), e(pipes(t)[0])) for t in tools)
    how = d.block('How I work with equipment')
    steps = ''.join('<li class="flow-step"><span class="flow-n">%d</span><b>%s</b><span>%s</span></li>' % ((i + 1,) + tuple(map(e, split_colon(x)))) for i, x in enumerate(items(how.body)))
    inner = ('<div class="bento">%s</div>'
             '<div class="tools"><h3 class="sub-title">Tools I use</h3><div class="marquee" data-marquee><ul class="marquee-track">%s</ul><ul class="marquee-track" aria-hidden="true">%s</ul></div></div>'
             '<div class="process"><h3 class="sub-title">%s</h3><ol class="flow">%s</ol><p class="fine">%s</p></div>'
             % (bento, tl, tl, e(how.title), steps, inline(how.get('note'))))
    return section(d, inner)


def render_credentials():
    d = parse('credentials.md')
    ed = d.block('B.E. Biomedical Engineering')
    about = d.block('About KPRIET')
    edu = '''
<article class="edu spot">
  <figure class="edu-photo">%s<figcaption>%s</figcaption></figure>
  <div class="edu-body">
    <div class="edu-id">%s<p class="edu-now">%s · Expected %s</p></div>
    <h3>%s</h3>
    <p class="edu-school">%s<span>%s · %s</span></p>
    <p class="edu-when">%s</p>
    <p>%s</p>
    <h5>Current coursework</h5><ul class="chips-row">%s</ul>
    <details class="edu-more"><summary>%s</summary><div class="prose">%s</div></details>
  </div>
</article>''' % (img(ed.get('photo'), ed.get('photo_caption')), e(ed.get('photo_caption')), img(ed.get('logo'), 'KPRIET logo', 'edu-logo'), e(ed.get('now')), e(SITE['graduation']),
                 e(ed.title), e(ed.get('school')), e(ed.get('place')), e(ed.get('university')), e(ed.get('period')), inline(ed.body), chips(csv(ed.get('coursework'))),
                 e(about.title), md(about.body))
    certs = parse('data/certificates.md')
    groups = []
    for b in certs.blocks:
        if b.get('group') not in groups:
            groups.append(b.get('group'))
    filt = '<div class="filters" role="group" aria-label="Filter certificates" data-filter-for="certs">%s</div>' % (
        '<button type="button" class="filter on" data-filter="*" aria-pressed="true">All <span>%d</span></button>' % len(certs.blocks) +
        ''.join('<button type="button" class="filter" data-filter="%s" aria-pressed="false">%s <span>%d</span></button>' % (e(g), e(g), sum(1 for b in certs.blocks if b.get('group') == g)) for g in groups))
    cards, rcards = [], []
    for b in certs.blocks:
        meta = b.get('issuer') + ('. ' + b.get('date') if b.get('date') else '')
        if b.get('image'):
            rcards.append('<li class="cert-r"><button type="button" class="cert spot"%s>%s<span class="cert-t"><em>%s</em><b>%s</b><span>%s</span></span></button></li>'
                          % (lb_attrs('certs-rail', b.get('image'), b.title, meta, b.get('image')), img(b.get('image'), '', use_thumb=True), e(b.get('short')), e(b.title), e(meta)))
        if b.get('image'):
            cards.append('<li data-tags="%s"><button type="button" class="cert spot"%s>%s<span class="cert-t"><em>%s</em><b>%s</b><span>%s</span></span></button></li>'
                         % (e(b.get('group')), lb_attrs('certs', b.get('image'), b.title, meta, b.get('image')), img(b.get('image'), '', use_thumb=True),
                            e(b.get('short')), e(b.title), e(meta)))
        else:
            cards.append('<li data-tags="%s"><div class="cert cert-empty spot"><span class="cert-ph">%s</span><span class="cert-t"><em>%s</em><b>%s</b><span>%s</span></span></div></li>'
                         % (e(b.get('group')), icon('award'), e(b.get('short')), e(b.title), e(meta)))
    cert_html = ('<div class="certs"><div class="block-head"><h3 class="sub-title">%s <span class="count">%d</span></h3><p>%s</p></div>%s<ul class="cert-grid" id="certs">%s</ul></div>'
                 % (e(certs.get('title')), len(certs.blocks), inline(certs.get('note')), filt, ''.join(cards)))
    rail = ('<div class="rail-wrap certs-rail-wrap"><div class="rail-head"><h3 class="sub-title">%s <span class="count">%d</span></h3>'
            '<div class="rail-nav"><button type="button" class="icon-btn" data-rail-prev aria-label="Scroll certificates left">%s</button>'
            '<button type="button" class="icon-btn" data-rail-next aria-label="Scroll certificates right">%s</button></div></div>'
            '<ul class="rail cert-rail" data-rail>%s</ul></div>' % (e(certs.get('title')), len(certs.blocks), icon('prev'), icon('next'), ''.join(rcards)))
    lead = ''.join('<li class="lead-item spot"><span class="lead-k">%s</span><b>%s</b><p>%s</p></li>' % tuple(map(e, pipes(x))) for x in items(d.block('Leadership and activities').body))
    lead_html = '<div class="leadership"><div class="block-head"><h3 class="sub-title">Leadership and activities</h3></div><ul class="lead-grid">%s</ul></div>' % lead
    subpage('certificates', 'Credentials', d.get('certs_title'), d.get('certs_text'), cert_html + lead_html, 'Back to the main page')
    return section(d, edu + rail + cards_row([sub_card('certificates', d.get('certs_title'), d.get('certs_text'), d.get('certs_cta'), None, 'award')]))


def render_design(inner_only=False):
    d = parse('design.md')
    cw, ev = d.block('Client work'), d.block('Department event posters')
    stats = ''.join('<li><b data-count="%s">%s</b><span>%s</span></li>' % (e(pipes(x)[0]), e(pipes(x)[0]), e(pipes(x)[1])) for x in items(cw.body))
    gal = parse(cw.get('source'))
    brands = []
    for b in gal.blocks:
        if b.get('brand') not in brands:
            brands.append(b.get('brand'))
    filt = '<div class="filters" role="group" aria-label="Filter by client" data-filter-for="design-grid">%s</div>' % (
        '<button type="button" class="filter on" data-filter="*" aria-pressed="true">All <span>%d</span></button>' % len(gal.blocks) +
        ''.join('<button type="button" class="filter" data-filter="%s" aria-pressed="false">%s <span>%d</span></button>' % (e(br), e(br), sum(1 for b in gal.blocks if b.get('brand') == br)) for br in brands))
    tiles = ''.join('<li data-tags="%s"><button type="button" class="tile"%s>%s<span class="tile-cap"><em>%s</em>%s</span></button></li>'
                    % (e(b.get('brand')), lb_attrs('design', b.get('image'), b.title, b.get('brand') + ', ' + b.get('type') + ('. ' + strip_md(b.body) if b.body else '')),
                       img(b.get('image'), b.get('brand') + ': ' + b.title, use_thumb=True), e(b.get('brand')), e(b.title)) for b in gal.blocks)
    evd = parse(ev.get('source'))
    etiles = ''.join('<li><button type="button" class="tile"%s>%s<span class="tile-cap"><em>%s</em>%s</span></button></li>'
                     % (lb_attrs('events', b.get('image'), b.title, b.get('event')), img(b.get('image'), b.title, use_thumb=True), e(b.get('event')), e(b.title)) for b in evd.blocks)
    inner = '''
<ul class="design-stats">%s</ul>
<div class="tabs tabs-line" role="tablist" aria-label="Design work">
  <button type="button" role="tab" id="tab-client" aria-controls="panel-client" aria-selected="true" data-tab="client">%s <span class="count">%d</span></button>
  <button type="button" role="tab" id="tab-events" aria-controls="panel-events" aria-selected="false" data-tab="events">%s <span class="count">%d</span></button>
</div>
<div class="tab-panel" id="panel-client" role="tabpanel" aria-labelledby="tab-client">%s<ul class="masonry" id="design-grid" data-more="12">%s</ul><button type="button" class="btn more-btn" data-more-btn="design-grid">Show all %d designs</button></div>
<div class="tab-panel" id="panel-events" role="tabpanel" aria-labelledby="tab-events" hidden><p class="fine">%s</p><ul class="masonry">%s</ul></div>''' % (
        stats, e(cw.title), len(gal.blocks), e(ev.title), len(evd.blocks), filt, tiles, len(gal.blocks), inline(evd.get('note')), etiles)
    return inner if inner_only else section(d, inner)


def render_bulletin(inner_only=False):
    d = parse('bulletin.md')
    f = d.front

    def story(b, lead):
        return '''<article class="np-story%s"><p class="np-tag">%s<span>%s</span></p><h4>%s</h4><p>%s</p><p class="np-why"><b>Why it matters to me</b>%s</p><a class="np-src" href="%s" target="_blank" rel="noopener">Read the full story in %s</a></article>''' % (
            ' lead' if lead else '', e(b.get('tag')), e(b.get('date')), e(b.title), inline(b.body), inline(b.get('why')), e(b.get('url')), e(b.get('source')))

    pages = []
    for n in ('1', '2'):
        bs = [b for b in d.blocks if b.get('page') == n]
        head = ('<div class="np-mast"><p class="np-row"><span>%s</span><span>Medical devices, India and the world</span><span>%s</span></p><h3 class="np-title">%s</h3><p class="np-row np-sub"><span>%s</span><span>Price: free</span></p></div>'
                % (e(f['volume']), e(f['edition']), e(f['paper']), e(f['byline']))) if n == '1' else (
            '<div class="np-run"><span>Page 2</span><b>%s</b><span>%s</span></div><p class="np-section">%s</p>' % (e(f['paper']), e(f['edition']), e(f['page2_heading'])))
        art = ('<figure class="np-art"><svg viewBox="0 0 520 200" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M10 190h500"/><path d="M30 70l40-30v30l40-30v30l40-30v30h40V20h24v50"/><rect x="30" y="70" width="190" height="120"/><path d="M60 110h30v30H60zM120 110h30v30h-30z"/><rect x="240" y="140" width="260" height="18" rx="9"/><circle cx="254" cy="149" r="5"/><circle cx="486" cy="149" r="5"/><rect x="262" y="94" width="54" height="46" rx="4"/><path d="M270 118h10l4-10 6 18 5-12h14"/><rect x="338" y="84" width="48" height="56" rx="5"/><circle cx="362" cy="104" r="10"/><rect x="408" y="100" width="70" height="40" rx="4"/><path d="M418 120h50"/></g></svg><figcaption>Illustration: India\'s push to make more medical device components at home.</figcaption></figure>'
               if n == '1' else
               '<figure class="np-art"><svg viewBox="0 0 520 200" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M10 190h500"/><circle cx="170" cy="100" r="78"/><circle cx="170" cy="100" r="44"/><path d="M110 178v12M230 178v12"/><rect x="150" y="92" width="300" height="16" rx="8"/><path d="M300 108v56M420 108v56M285 164h150"/><path d="M380 30h110v50H380z"/><path d="M392 60h12l5-12 7 20 6-14h20"/></g></svg><figcaption>Illustration: CT, MRI and PET-CT systems are planned for smaller cities.</figcaption></figure>')
        pages.append('<div class="np-page%s" data-page="%s">%s<div class="np-grid"><div class="np-main">%s%s</div><div class="np-side">%s</div></div><p class="np-foot">%s</p></div>'
                     % (' on' if n == '1' else '', n, head, story(bs[0], True), art, ''.join(story(b, False) for b in bs[1:]),
                        'Continued on page 2. Drag or tap the folded corner to turn the page.' if n == '1' else 'Back to the front page: tap the folded corner.'))
    inner = '''
<div class="paper" data-paper>
  <div class="paper-stack">%s</div>
  <button type="button" class="paper-corner" data-paper-turn aria-label="Turn to page 2"><span>Page 2</span></button>
  <div class="paper-tools"><button type="button" class="mon-btn" data-paper-sound aria-pressed="true">%s<span>Paper sound on</span></button><span class="fine">Stories are summaries. Each links to its source.</span></div>
</div>''' % (''.join(pages), icon('sound'))
    return inner if inner_only else section(d, inner)


def render_more():
    d = parse('more.md')
    des, bul, car, ide = parse('design.md'), parse('bulletin.md'), parse('career.md'), parse('ideas.md')
    subpage('design', 'More', des.get('title'), des.get('lede'), render_design(True), 'Back to the main page')
    subpage('bulletin', 'More', bul.get('title'), bul.get('lede'), render_bulletin(True), 'Back to the main page')
    subpage('career', 'More', car.get('title'), car.get('lede'), render_career(), 'Back to the main page')
    subpage('ideas', 'More', ide.get('title'), ide.get('lede'), IDEAS.get('html', ''), 'Back to the main page')
    return section(d, cards_row([block_card(b) for b in d.blocks], 'more-cards'))


def render_contact():
    d = parse('contact.md')
    form = d.block('Write to me')
    cards = '''
<div class="contact-grid">
  <div class="contact-cards">
    <div class="cc spot"><span class="cc-ic">%s</span><div><span class="cc-k">Email</span><a href="%s" class="cc-v">%s</a></div><div class="cc-act"><button type="button" class="icon-btn" data-copy="%s" aria-label="Copy email address">%s</button><a class="icon-btn" href="https://mail.google.com/mail/?view=cm&amp;fs=1&amp;to=%s&amp;su=%s" target="_blank" rel="noopener" aria-label="Open in Gmail">%s</a></div></div>
    <div class="cc spot"><span class="cc-ic">%s</span><div><span class="cc-k">Mobile</span><a href="tel:%s" class="cc-v">%s</a></div><div class="cc-act"><button type="button" class="icon-btn" data-copy="%s" aria-label="Copy phone number">%s</button></div></div>
    <div class="cc spot"><span class="cc-ic wa">%s</span><div><span class="cc-k">WhatsApp</span><a href="%s" target="_blank" rel="noopener" class="cc-v">Message me</a></div></div>
    <div class="cc spot"><span class="cc-ic li">%s</span><div><span class="cc-k">LinkedIn</span><a href="%s" target="_blank" rel="noopener" class="cc-v">%s</a></div></div>
    <div class="cv-card spot"><div><span class="cc-k">Resume</span><b>Mohamed Tawfeeq A, CV</b><span class="fine">PDF, 2 pages</span></div><div class="btn-row"><a class="btn btn-sm btn-primary" href="%s" download>%s<span>Download</span></a><a class="btn btn-sm" href="%s" target="_blank" rel="noopener">%s<span>Open</span></a></div></div>
    <p class="contact-loc">%s<span>Based in %s. %s</span></p>
  </div>
  <form class="compose spot" data-compose novalidate>
    <h3>%s</h3><p class="fine">%s</p>
    <label>Your name<input name="name" autocomplete="name" required></label>
    <label>Your email<input name="email" type="email" autocomplete="email" required></label>
    <label>Subject<input name="subject" value="%s"></label>
    <label>Message<textarea name="message" rows="5" required placeholder="Tell me about the role or the project."></textarea></label>
    <p class="form-err" role="alert" hidden></p>
    <button class="btn btn-primary" type="submit">%s<span>Compose email</span></button>
  </form>
</div>''' % (icon('mail'), mailto(), e(SITE['email']), e(SITE['email']), icon('copy'), e(SITE['email']), SITE['email_subject'].replace(' ', '%20'), icon('external'),
             icon('phone'), e(SITE['phone_raw']), e(SITE['phone']), e(SITE['phone']), icon('copy'),
             icon('whatsapp'), wa_link(), icon('linkedin'), SITE['linkedin'], e(SITE['linkedin_handle']),
             asset(SITE['resume']), icon('download'), asset(SITE['resume']), icon('external'),
             icon('pin'), e(SITE['city']), e(SITE['relocation']),
             e(form.title), inline(form.body), e(SITE['email_subject']), icon('mail'))
    return section(d, cards)


# --------------------------------------------------------------------------- page chrome
def render_wwm_dialog():
    ideas = parse('ideas.md')
    w = [b for b in ideas.blocks if b.get('kind') == 'panel'][0]
    pre, parts = subs(w.body)
    cards = ''.join('<article class="wwm-card"><h4>%s</h4><p>%s</p><a class="btn btn-sm" href="%s">%s<span>Email about this</span></a></article>'
                    % (e(p.title), inline(p.body), mailto(p.get('subject')), icon('mail')) for p in parts)
    return '''
<dialog class="drawer" id="wwm" aria-labelledby="wwm-title">
  <div class="dr-inner">
    <button type="button" class="icon-btn dr-close" data-close aria-label="Close">%s</button>
    <header class="dr-head"><p class="dr-k">%s</p><h3 id="wwm-title">%s</h3><p class="dr-lede">%s</p></header>
    <div class="wwm-grid">%s</div>
    <div class="btn-row"><a class="btn btn-primary" href="%s">%s<span>Email me</span></a><a class="btn" href="%s" target="_blank" rel="noopener">%s<span>WhatsApp</span></a><a class="btn" href="%s" target="_blank" rel="noopener">%s<span>LinkedIn</span></a></div>
  </div>
</dialog>''' % (icon('close'), e(w.title), inline(w.get('headline')), inline(pre), cards, mailto('Working together'), icon('mail'), wa_link(), icon('whatsapp'), SITE['linkedin'], icon('linkedin'))


def page():
    order = csv(SITE['sections'])
    renderers = {'hero': render_hero, 'internship': render_internship, 'projects': render_projects, 'experience': render_experience,
                 'skills': render_skills, 'credentials': render_credentials, 'design': render_design, 'bulletin': render_bulletin,
                 'more': render_more, 'contact': render_contact}
    del SUBPAGES[:]
    body = ''.join(renderers[s]() for s in order)
    navs = [(parse(s + '.md').get('id'), parse(s + '.md').get('nav')) for s in order if s != 'hero']
    nav_links = ''.join('<a href="#%s">%s</a>' % (i, e(n)) for i, n in navs)
    built = datetime.date.today()
    css = bundle('css')
    js = bundle('js')
    photo_abs = SITE['site_url'] + 'assets/' + SITE.get('og_image', SITE['photo'])
    asset(SITE.get('og_image', SITE['photo']))
    person = {
        '@context': 'https://schema.org', '@type': 'Person', 'name': SITE['name'],
        'jobTitle': 'Biomedical Engineer', 'description': SITE['description'],
        'url': SITE['site_url'], 'image': photo_abs, 'email': 'mailto:' + SITE['email'], 'telephone': SITE['phone_raw'],
        'sameAs': [SITE['linkedin']],
        'address': {'@type': 'PostalAddress', 'addressLocality': 'Chennai', 'addressRegion': 'Tamil Nadu', 'addressCountry': 'IN'},
        'alumniOf': {'@type': 'CollegeOrUniversity', 'name': 'KPR Institute of Engineering and Technology'},
        'worksFor': {'@type': 'Organization', 'name': 'UMed Technologies LLP'},
        'knowsAbout': ['Medical gas pipeline systems', 'Pressure and leak testing', 'CNC machining', 'Indian Medical Device Rules 2017',
                       'Good Documentation Practices', 'Arduino', 'ESP32', 'KiCad', 'MATLAB', 'Biosignal processing'],
    }
    fonts = ''.join('<link rel="preload" href="%s" as="font" type="font/woff2" crossorigin>' % asset('fonts/' + f) for f in ('inter.woff2', 'plus-jakarta-sans.woff2'))
    asset('fonts/jetbrains-mono.woff2')
    config = {'start': SITE['internship_start'], 'three': 'assets/vendor/three.min.js', 'built': built.isoformat()}
    USED.add('vendor/three.min.js')
    head = '''<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>%s</title>
<meta name="description" content="%s">
<meta name="author" content="%s">
<meta name="theme-color" content="#F6F7FB" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#12151C" media="(prefers-color-scheme: dark)">
<link rel="canonical" href="%s">
<meta property="og:type" content="profile">
<meta property="og:title" content="%s">
<meta property="og:description" content="%s">
<meta property="og:url" content="%s">
<meta property="og:image" content="%s">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="%s">
%s
<script>(function(){try{var t=localStorage.getItem('theme');if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='light'}document.documentElement.classList.add('js')})();</script>
<link rel="stylesheet" href="assets/site.css">
<script type="application/ld+json">%s</script>
</head>''' % (e(SITE['title_tag']), e(SITE['description']), e(SITE['name']), SITE['site_url'], e(SITE['title_tag']), e(SITE['description']), SITE['site_url'],
              photo_abs, asset(SITE['favicon']), fonts, json.dumps(person, ensure_ascii=False))
    chrome = '''
<body>
<a class="skip" href="#internship">Skip to content</a>
%s
<header class="nav" data-nav-bar>
  <div class="nav-in">
    <a class="brand" href="#home" aria-label="%s, back to top"><span class="brand-mark">%s</span><span class="brand-name">%s</span></a>
    <nav class="nav-links" aria-label="Sections">%s</nav>
    <div class="nav-tools">
      <button type="button" class="nav-search" data-open-cmdk aria-label="Search the site">%s<span>Search</span><kbd>Ctrl K</kbd></button>
      <button type="button" class="icon-btn" data-theme-toggle aria-label="Switch theme">%s%s</button>
      <a class="btn btn-primary btn-sm nav-cta" href="#contact">Hire me</a>
      <button type="button" class="icon-btn menu-btn" data-menu aria-expanded="false" aria-controls="mobile-menu" aria-label="Open menu">%s</button>
    </div>
  </div>
  <div class="progress" aria-hidden="true"><span data-progress></span></div>
  <nav class="mobile-menu" id="mobile-menu" aria-label="Sections" hidden>%s<a class="btn btn-primary" href="%s" download>%s<span>Download CV</span></a></nav>
</header>
<main id="main">%s</main>
<footer class="footer">
  <div class="wrap foot-in">
    <div><p class="brand"><span class="brand-mark">%s</span><span class="brand-name">%s</span></p><p class="fine">Biomedical engineer. Designed and built by me. Last updated %s.</p></div>
    <nav class="foot-links" aria-label="Footer">%s</nav>
    <div class="foot-social"><a class="icon-btn" href="%s" aria-label="Email">%s</a><a class="icon-btn" href="%s" target="_blank" rel="noopener" aria-label="LinkedIn">%s</a><a class="icon-btn" href="%s" target="_blank" rel="noopener" aria-label="WhatsApp">%s</a></div>
  </div>
</footer>
<div class="fabs">
  <button type="button" class="fab fab-top" data-top aria-label="Back to top">%s</button>
  <div class="fab-dial" data-dial>
    <div class="dial-items" id="dial-items" hidden>
      <a class="fab fab-s" href="%s" aria-label="Email me">%s<span>Email me</span></a>
      <a class="fab fab-s" href="%s" target="_blank" rel="noopener" aria-label="Message me on WhatsApp">%s<span>Message me</span></a>
      <button type="button" class="fab fab-s" data-open="wwm" aria-label="Work with me">%s<span>Work with me</span></button>
    </div>
    <button type="button" class="fab fab-main" data-dial-btn aria-expanded="false" aria-controls="dial-items" aria-label="Contact options">%s<span class="fab-label">Contact me</span></button>
  </div>
</div>
<dialog class="lb" id="lightbox" aria-label="Image viewer">
  <div class="lb-top"><p class="lb-count" data-lb-count></p><div class="lb-actions"><a class="icon-btn" data-lb-dl download aria-label="Download" hidden>%s</a><button type="button" class="icon-btn" data-close aria-label="Close viewer">%s</button></div></div>
  <div class="lb-stage"><button type="button" class="lb-nav lb-prev" data-lb-prev aria-label="Previous">%s</button><figure class="lb-fig"><img data-lb-img alt=""><figcaption><b data-lb-title></b><span data-lb-meta></span></figcaption></figure><button type="button" class="lb-nav lb-next" data-lb-next aria-label="Next">%s</button></div>
  <ul class="lb-thumbs" data-lb-thumbs></ul>
</dialog>
<dialog class="drawer" id="eq-drawer" aria-label="Equipment notes"><div class="dr-inner"><button type="button" class="icon-btn dr-close" data-close aria-label="Close">%s</button><div data-eq-body></div></div></dialog>
%s%s
<dialog class="cmdk" id="cmdk" aria-label="Search the site">
  <div class="cmdk-in"><div class="cmdk-input">%s<input type="text" placeholder="Jump to a section or action" aria-label="Search" data-cmdk-input autocomplete="off"><kbd>Esc</kbd></div><ul class="cmdk-list" role="listbox" data-cmdk-list></ul></div>
</dialog>
<div class="toast" role="status" aria-live="polite" data-toast></div>
<script id="site-config" type="application/json">%s</script>
<script src="assets/app.js" defer></script>
</body>
</html>''' % (sprite(), e(SITE['name']), e(SITE['initials']), e(SITE['name']), nav_links, icon('search'), icon('moon', 'ic ic-moon'), icon('sun', 'ic ic-sun'), icon('menu'),
              nav_links, asset(SITE['resume']), icon('download'), body,
              e(SITE['initials']), e(SITE['name']), built.strftime('%d %B %Y').lstrip('0'), nav_links,
              mailto(), icon('mail'), SITE['linkedin'], icon('linkedin'), wa_link(), icon('whatsapp'),
              icon('up'), mailto(), icon('mail'), wa_link(), icon('whatsapp'), icon('briefcase'), icon('mail'),
              icon('download'), icon('close'), icon('prev'), icon('next'), icon('close'), render_wwm_dialog(), render_brass_page() + ''.join(SUBPAGES), icon('search'), json.dumps(config))
    return head + chrome, css, js


def bundle(kind):
    folder = os.path.join(ROOT, 'src', kind)
    files = sorted(f for f in os.listdir(folder) if f.endswith('.' + kind))
    parts = []
    for f in files:
        parts.append('/* ---- %s ---- */\n%s' % (f, read(os.path.join(folder, f))))
    return '\n'.join(parts)


# --------------------------------------------------------------------------- output
def data_uri(p):
    ext = os.path.splitext(p)[1].lower()
    mime = {'.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf',
            '.woff2': 'font/woff2', '.svg': 'image/svg+xml'}.get(ext, 'application/octet-stream')
    with open(apath(p), 'rb') as f:
        return 'data:%s;base64,%s' % (mime, base64.b64encode(f.read()).decode())


def main():
    html_out, css, js = page()
    os.makedirs(OUT, exist_ok=True)
    keep = {'index.html'}
    if SINGLE:
        # inline everything: css, js, three.js and every referenced file as data URIs
        # each file is embedded once: <img src> gets an inline data URI (thumbnails where they exist),
        # links and lightbox images point into one JSON map that app.js resolves at load
        amap = {}
        def key(p):
            if p not in amap:
                amap[p] = data_uri(p)
            return p
        def sub_assets(text):
            text = re.sub(r'data-(full|download)="assets/([^"]+)"', lambda m: 'data-%s-ref="%s"' % (m.group(1), key(m.group(2))), text)
            text = re.sub(r'(<a\b[^>]*?)href="assets/((?:img|docs)/[^"]+)"', lambda m: '%shref="#" data-href-ref="%s"' % (m.group(1), key(m.group(2))), text)
            # a thumbnail whose full image is already in the map is not embedded twice: app.js fills it from the map
            full_of = {'thumbs/' + os.path.splitext(k)[0] + '.webp': k for k in amap}
            text = re.sub(r'src="assets/(thumbs/[^"]+)"', lambda m: ('src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" data-src-ref="%s"' % full_of[m.group(1)]) if m.group(1) in full_of else m.group(0), text)
            return re.sub(r'(?<![/\w])assets/((?:img|docs|fonts|thumbs)/[^"\')\s]+)', lambda m: data_uri(m.group(1)) if os.path.exists(apath(m.group(1))) else m.group(0), text)
        css_in = re.sub(r'url\((?:\.\./)?(fonts/[^)]+)\)', lambda m: 'url(%s)' % data_uri(m.group(1)), css)
        three = read(apath('vendor/three.min.js')).replace('</script', '<\\/script')
        html_out = re.sub(r'<link rel="preload"[^>]+>', '', html_out)
        html_out = html_out.replace('<link rel="stylesheet" href="assets/site.css">', '<style>%s</style>' % css_in)
        html_out = html_out.replace('<script src="assets/app.js" defer></script>',
                                    '<script type="text/plain" id="three-src">%s</script><script>%s</script>' % (three, js.replace('</script', '<\\/script')))
        html_out = html_out.replace('src="assets/video/', 'src="%sassets/video/' % SITE['site_url'])
        html_out = sub_assets(html_out)
        html_out = html_out.replace('<script type="text/plain" id="three-src">',
                                    '<script type="application/json" id="asset-map">%s</script><script type="text/plain" id="three-src">' % json.dumps(amap), 1)
        with open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8', newline='\n') as f:
            f.write(html_out)
    else:
        os.makedirs(os.path.join(OUT, 'assets'), exist_ok=True)
        keep |= {'assets/site.css', 'assets/app.js', '.nojekyll', 'robots.txt', 'sitemap.xml'}
        with open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8', newline='\n') as f:
            f.write(html_out)
        with open(os.path.join(OUT, 'assets', 'site.css'), 'w', encoding='utf-8', newline='\n') as f:
            f.write(css)
        with open(os.path.join(OUT, 'assets', 'app.js'), 'w', encoding='utf-8', newline='\n') as f:
            f.write(js)
        # print-ready copy of the internship report (tools/make_report_pdf.py turns it into the PDF)
        keep.add('report.html')
        with open(os.path.join(OUT, 'report.html'), 'w', encoding='utf-8', newline='\n') as f:
            f.write('<!doctype html><html lang="en-IN" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
                    '<title>%s</title><meta name="robots" content="noindex"><link rel="stylesheet" href="assets/site.css"></head><body class="report-print">%s</body></html>'
                    % (e('Internship report, Day 1 to Day 80, ' + SITE['name']), REPORT.get('sheet', '')))
        for p in sorted(USED):
            src, dst = apath(p), os.path.join(OUT, 'assets', p)
            if os.path.exists(src):
                keep.add('assets/' + p)
                st = os.stat(src)
                if os.path.exists(dst) and os.path.getsize(dst) == st.st_size and os.path.getmtime(dst) >= st.st_mtime:
                    continue
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy2(src, dst)
        open(os.path.join(OUT, '.nojekyll'), 'w').close()
        with open(os.path.join(OUT, 'robots.txt'), 'w') as f:
            f.write('User-agent: *\nAllow: /\nSitemap: %ssitemap.xml\n' % SITE['site_url'])
        with open(os.path.join(OUT, 'sitemap.xml'), 'w') as f:
            f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>%s</loc><lastmod>%s</lastmod></url></urlset>\n'
                    % (SITE['site_url'], datetime.date.today().isoformat()))
    # remove files left over from earlier builds (no full wipe, so a running preview server keeps working)
    for dp, ds, fs in os.walk(OUT, topdown=False):
        for f in fs:
            rel = os.path.relpath(os.path.join(dp, f), OUT).replace(os.sep, '/')
            if rel not in keep:
                os.remove(os.path.join(dp, f))
        if dp != OUT and not os.listdir(dp):
            try:
                os.rmdir(dp)
            except OSError:
                pass
    total = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs)
    first = os.path.getsize(os.path.join(OUT, 'index.html'))
    print('built %s  (index.html %.0f KB, total %.1f MB, %d assets)' % (os.path.relpath(OUT, ROOT), first / 1024, total / 1048576, len(USED)))
    for w in WARN:
        print('  warning:', w)


if __name__ == '__main__':
    main()
