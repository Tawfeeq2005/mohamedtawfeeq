"""Make the two-page resume PDF from content/resume.md with Microsoft Edge or Google Chrome (headless).

    python tools/make_resume_pdf.py            # writes assets/docs/Mohamed_Tawfeeq_A_Resume.pdf
    python tools/make_resume_pdf.py --html X   # also keeps the generated HTML at X (to check the layout)

Run python build.py afterwards so dist/ gets the new PDF. Only make it when the owner asks for the final PDF.
Layout follows the 22 Dec 2026 resume: A4, Helvetica/Arial, centred header, ruled section titles,
bold role lines with the date on the right. Standard library only.
"""
import html
import os
import pathlib
import re
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'content' / 'resume.md'
OUT = ROOT / 'assets' / 'docs' / 'Mohamed_Tawfeeq_A_Resume.pdf'
BROWSERS = [
    r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
    r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
    r'C:\Program Files\Google\Chrome\Application\chrome.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]

CSS = '''
@page { size: A4; margin: 13mm 16mm 12mm;
  @bottom-center { content: counter(page); font: 8pt Arial, Helvetica, sans-serif; color: #333; } }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 9.6pt/1.3 Arial, Helvetica, sans-serif; color: #111; }
a { color: inherit; text-decoration: none; }
header { text-align: center; margin-bottom: 2pt; }
h1 { font-size: 21pt; line-height: 1.1; margin: 0 0 3pt; letter-spacing: .2pt; }
header p { margin: 0; line-height: 1.32; }
h2 { font-size: 10.8pt; text-transform: uppercase; letter-spacing: .3pt; margin: 9pt 0 4pt; padding-bottom: 2pt;
     border-bottom: .8pt solid #222; break-after: avoid; }
.item { margin: 0 0 5pt; break-inside: avoid; }
.head { display: flex; justify-content: space-between; gap: 12pt; font-weight: bold; }
.head .when { white-space: nowrap; }
.head .note { font-weight: normal; }
.sub { font-style: italic; }
ul { margin: 1pt 0 0; padding-left: 11pt; }
li { margin: 0 0 .5pt; padding-left: 1pt; }
p { margin: 0 0 3pt; }
.skills p { margin: 0 0 1.5pt; }
'''


def esc(s):
    s = s.replace("'", '\u2019')
    return html.escape(s, quote=False)


def inline(s):
    s = esc(s)
    s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
    s = re.sub(r'(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])', r'<i>\1</i>', s)
    return s


def link_line(s):
    """Header contact line: make the email, website and LinkedIn clickable."""
    out = []
    for part in s.split(' | '):
        p = part.strip()
        if re.fullmatch(r'[\w.+-]+@[\w-]+(\.[\w-]+)+', p):
            out.append('<a href="mailto:%s">%s</a>' % (p, esc(p)))
        elif re.fullmatch(r'\+?[\d ]{8,}', p):
            out.append('<a href="tel:%s">%s</a>' % (p.replace(' ', ''), esc(p)))
        elif re.fullmatch(r'[\w.-]+\.[a-z]{2,}(/[\w./-]*)?', p):
            out.append('<a href="https://%s">%s</a>' % (p, esc(p)))
        else:
            out.append(esc(p))
    return ' | '.join(out)


def head_line(t):
    """'Title (note) | Date' -> bold title, normal-weight note, date on the right."""
    title, when = (t.rsplit(' | ', 1) + [''])[:2] if ' | ' in t else (t, '')
    m = re.match(r'^(.*?)\s*(\([^()]*\))$', title)
    if m:
        title_html = '%s <span class="note">%s</span>' % (inline(m.group(1)), esc(m.group(2)))
    else:
        title_html = inline(title)
    return '<div class="head"><span>%s</span><span class="when">%s</span></div>' % (title_html, esc(when))


def render(md):
    md = re.sub(r'\A---\n.*?\n---\n', '', md, flags=re.S)
    lines = md.split('\n')
    out, i = [], 0
    # header: '# Name' then one centred line per line until the first '##'
    while i < len(lines) and not lines[i].startswith('# '):
        i += 1
    name = lines[i][2:].strip()
    i += 1
    hdr = []
    while i < len(lines) and not lines[i].startswith('## '):
        if lines[i].strip():
            hdr.append(lines[i].strip())
        i += 1
    out.append('<header><h1>%s</h1>%s</header>' % (esc(name), ''.join(
        '<p>%s</p>' % (esc(h) if n == 0 else link_line(h)) for n, h in enumerate(hdr))))
    # sections
    section, item, bullets, para = None, None, [], []

    def flush_list():
        if bullets:
            item_or_out().append('<ul>%s</ul>' % ''.join('<li>%s</li>' % inline(b) for b in bullets))
            bullets.clear()

    def flush_para():
        if para:
            text = ' '.join(para)
            if section == 'skills' and ': ' in text:
                k, v = text.split(': ', 1)
                item_or_out().append('<p><b>%s:</b> %s</p>' % (esc(k), inline(v)))
            elif text.startswith('*') and text.endswith('*'):
                item_or_out().append('<div class="sub">%s</div>' % inline(text.strip('*')))
            else:
                item_or_out().append('<p>%s</p>' % inline(text))
            para.clear()

    def item_or_out():
        return item if item is not None else body

    def close_item():
        nonlocal item
        flush_para(); flush_list()
        if item is not None:
            body.append('<div class="item">%s</div>' % ''.join(item))
            item = None

    body = []
    for ln in lines[i:]:
        s = ln.rstrip()
        if s.startswith('## '):
            close_item()
            title = s[3:].strip()
            section = title.lower()
            body.append('</section><section class="%s"><h2>%s</h2>' % (re.sub(r'\W+', '-', section), esc(title)))
        elif s.startswith('### '):
            close_item()
            item = [head_line(s[4:].strip())]
        elif s.startswith('- '):
            flush_para()
            bullets.append(s[2:].strip())
        elif not s.strip():
            flush_para(); flush_list()
        elif re.fullmatch(r'\*[^*].*[^*]\*', s.strip()):
            flush_para(); flush_list()
            item_or_out().append('<div class="sub">%s</div>' % inline(s.strip()[1:-1]))
        else:
            flush_list()
            para.append(s.strip())
    close_item()
    doc = ''.join(body)
    doc = doc.replace('</section>', '', 1) + '</section>'
    return ('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>%s - Resume</title><style>%s</style></head>'
            '<body>%s%s</body></html>' % (esc(name.title()), CSS, ''.join(out), doc))


def main():
    keep = sys.argv[sys.argv.index('--html') + 1] if '--html' in sys.argv else None
    page = render(SRC.read_text(encoding='utf-8'))
    exe = next((b for b in BROWSERS if os.path.exists(b)), None)
    if not exe:
        sys.exit('No Edge or Chrome found.')
    with tempfile.TemporaryDirectory() as tmp:
        src = pathlib.Path(tmp) / 'resume.html'
        src.write_text(page, encoding='utf-8')
        if keep:
            pathlib.Path(keep).write_text(page, encoding='utf-8')
        OUT.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([exe, '--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--run-all-compositor-stages-before-draw',
                        '--virtual-time-budget=3000', '--user-data-dir=' + str(pathlib.Path(tmp) / 'profile'),
                        '--print-to-pdf=' + str(OUT), src.as_uri()],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
    data = OUT.read_bytes()
    pages = len(re.findall(rb'/Type\s*/Page(?![s\w])', data))
    print('wrote %s (%.0f KB, %d pages)' % (OUT.relative_to(ROOT), len(data) / 1024, pages))
    if pages != 2:
        print('WARNING: the resume should be exactly 2 pages')


if __name__ == '__main__':
    main()
