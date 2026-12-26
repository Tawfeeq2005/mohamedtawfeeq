"""One-time: turn the JSON pulled out of the old index.html into readable markdown data files."""
import json, sys, os
d = json.load(open('assets/_extracted.json', encoding='utf-8'))
out = 'content/data'
def w(name, text):
    open(os.path.join(out, name), 'w', encoding='utf-8', newline='\n').write(text.strip() + '\n')

# ---------- equipment ----------
EQREF = d['__EQREF']; A = d['PF']['assets']
L = ['---', 'title: Equipment I have studied',
     'note: Study notes from my hospital internship and practical record. Not a record of independent maintenance or servicing. Sample readings are illustrative example values, not measurements.',
     '---', '']
for e in d['PF']['eq']:
    photos = [A['ph_' + p[3:]] for p in e.get('photos', []) if ('ph_' + p[3:]) in A] if e.get('photos') else []
    L += ['## ' + e['name'], 'category: ' + e['cat'], 'department: ' + (e.get('dept') or '')]
    if photos:
        L.append('photos: ' + ', '.join(photos)); L.append('source: My photographs from the hospital internship')
    elif e['id'] in EQREF:
        L.append('photos: ' + EQREF[e['id']]); L.append('source: Reference image, not my photograph')
    L += ['', e['purpose'], '', '### How it works', e['principle'], '', '### Main parts']
    L += ['- ' + c for c in e['components']]
    L += ['', '### Care and checks'] + ['- ' + c for c in e['maint']]
    if e.get('trouble'):
        L += ['', '### Common alarms and faults', '| Problem | What to check |', '|---|---|']
        L += ['| %s | %s |' % (a, b) for a, b in e['trouble']]
    if e.get('readings'):
        L += ['', '### Example readings', '| Reading | Example value |', '|---|---|']
        L += ['| %s | %s |' % (a, b) for a, b in e['readings']]
    if e.get('obs'):
        L += ['', '### What I observed', e['obs']]
    L.append('')
w('equipment.md', '\n'.join(L))

# ---------- other equipment (short) ----------
L = ['---', 'title: Other equipment I worked with', '---', '']
for e in d['PF']['other']:
    L += ['## ' + e['name'], 'category: ' + e['cat'], '', e['principle'], '', 'Parts: ' + e['components'], '']
w('equipment-other.md', '\n'.join(L))

# ---------- LinkedIn posters ----------
CAT = {'fyp': 'Final-year project', 'cnc': 'CNC', 'mgps': 'Medical gas', 'cad': 'CAD', 'log': 'Milestone'}
L = ['---', 'title: LinkedIn learning posters',
     'note: Posters from my LinkedIn learning series. The machine pictures in them are explanatory graphics, not photographs of the shop floor.', '---', '']
for p in d['PF2']['posters']:
    L += ['## ' + p['title'], 'image: ' + p['src'], 'topic: ' + CAT.get(p['cat'], p['cat'])]
    if p.get('day'): L.append('day: ' + p['day'].replace('Day ', ''))
    L += ['', p['text'], '']
w('posters.md', '\n'.join(L))

# ---------- design gallery ----------
L = ['---', 'title: Client design work', '---', '']
for x in d['PF2']['design']:
    L += ['## ' + x['title'], 'brand: ' + x['brand'], 'type: ' + x['type'], 'image: ' + x['src']]
    if x.get('note'): L += ['', x['note']]
    L.append('')
w('design-gallery.md', '\n'.join(L))

# ---------- department event posters ----------
L = ['---', 'title: Department event posters', 'note: Posters I designed for Biomedical Engineering department events, IEEE webinars and one-credit courses at KPRIET. Contact numbers are blurred.', '---', '']
for x in d['PF2']['events']:
    L += ['## ' + x['title'], 'event: ' + x['type'], 'image: ' + x['src'], '']
w('event-posters.md', '\n'.join(L))
print('ok')
