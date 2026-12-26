"""Print the internship report to PDF with Microsoft Edge or Google Chrome (headless).

Run after `python build.py`, which writes dist/report.html (the report sheet on its own page):
    python tools/make_report_pdf.py
The PDF goes to assets/docs/<pdf_name from content/report.md>. Run build.py again afterwards so the
report page shows its download button and the PDF is copied into dist/.
"""
import os
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BROWSERS = [
    r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
    r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
    r'C:\Program Files\Google\Chrome\Application\chrome.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]


def main():
    src = ROOT / 'dist' / 'report.html'
    if not src.exists():
        sys.exit('dist/report.html is missing: run python build.py first')
    m = re.search(r'^pdf_name: *(.+)$', (ROOT / 'content' / 'report.md').read_text(encoding='utf-8'), re.M)
    if not m:
        sys.exit('content/report.md has no pdf_name')
    out = ROOT / 'assets' / 'docs' / m.group(1).strip()
    exe = next((b for b in BROWSERS if os.path.exists(b)), None)
    if not exe:
        sys.exit('No Edge or Chrome found. Open dist/report.html in a browser and print it to PDF instead.')
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([exe, '--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--run-all-compositor-stages-before-draw',
                    '--virtual-time-budget=4000', '--print-to-pdf=' + str(out), src.as_uri()],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
    print('wrote %s (%.0f KB)' % (out.relative_to(ROOT), out.stat().st_size / 1024))


if __name__ == '__main__':
    main()
