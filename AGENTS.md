# AGENTS.md

<!-- handoff:learnings:begin -->
## Session Learnings (auto-updated by handoff)

### Implicit Rules
- Stack: Python stdlib build.py, no npm; three.js r149 global THREE, colour management off, convert pastel hex with convertSRGBToLinear()
- Build: PYTHONIOENCODING=utf-8 python build.py and --single; thumbs via python tools/make_thumbs.py (Pillow)
- Preview: server 'portfolio' at http://localhost:8765 serving dist
- JS files are IIFEs sharing window.PF, joined by filename order NN-*.js; CSS likewise
- Content rules: only confirmed facts, no CGPA, no salary, plain short wording; projects + internship always featured
- Private: owner account email never sent to external services; public contact email is the one in content/site.md
- Do not commit/push unless asked (folder not a git repo); do not publish artifacts; do not modify old enclosure artifact
- Do not ask again which name the enclosure lid shows (AuscultAI / NasoPulse AI / none); user passed over it

### Key Decisions
- Decision: build all 3D models in three.js r149 — Reason: Blender not installed on machine
- Decision: never publish drawing 22 or its sizes; brass model simplified from photos — Reason: proprietary company drawing, names people
- Decision: CNC sample program + M-code widget use machine plate codes (M10 declamp, M11 clamp, M65 bar feeder) — Reason: old sample had M10/M11 swapped and M71; plate is ground truth for this machine
- Decision: chuck gauge uses 31 bar = about 450 psi — Reason: poster says 440, conversion gives ~450
- Decision: generic names Arduino board / EMG sensor module, no brand marks — Reason: confirmed-facts rule
- Decision: bionic model labelled concept, EMG labelled simulated — Reason: not built, no real signal; CLAUDE.md rule only confirmed facts
- Decision: portrait relief turn capped near +/-26 deg, steep walls faded — Reason: front photo has no texture for head sides; full 360 needs 3D scan
- Decision: brass sub-page as full-screen dialog with URL hash, backdrop click disabled — Reason: user wanted it off main page but reachable; deep link + back button work
- Decision: theme toggle computes next theme inside view-transition callback — Reason: skipped/queued transitions or fast double click lost a toggle
- Decision: on <=980px bionic card uses display:contents ordering (title, cover, live demo, details) — Reason: demo above title was confusing

<!-- handoff:learnings:end -->
