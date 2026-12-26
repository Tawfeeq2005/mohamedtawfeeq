# Portfolio of Mohamed Tawfeeq A

Static site. All wording lives in Markdown under `content/`, and `build.py` (Python standard library only) turns it into HTML. No framework, no npm.

## Edit, build, check
- Wording: edit the one file for that section in `content/`. Item lists (certificates, equipment, posters, design gallery) are in `content/data/`.
- Build: `python build.py` writes `dist/`, which is what gets deployed. `python build.py --single` writes `dist-single/index.html`, one offline file for sharing.
- Preview: `python -m http.server 8765 --directory dist`, then open http://localhost:8765.
- New images: add them under `assets/img/...`, then run `python tools/make_thumbs.py` (needs Pillow) to refresh the WebP thumbnails in `assets/thumbs/`.
- Deploy: `.github/workflows/pages.yml` builds and publishes `dist/` to GitHub Pages on every push to `main`.

## Content rules (from the owner)
- Only confirmed facts. No CGPA. No salary. Plain, short wording.
- Projects and the internship always stay featured (the `internship` and `projects` sections render with the featured band, right after the hero).
- `content/pending.md` is a to-do list of details still to come. It is never rendered and is git-ignored (local only). Other local-only files: `.handoff/`, `content/private/`, `src/private/`, draft notes, and the old stethoscope report, slides and dashboard image (see `.gitignore`).
- `content/resume.md` is the editable source of the two-page resume (not rendered). Make the resume PDF from it only when the owner writes "i want final pdf": `python tools/make_resume_pdf.py` (headless Edge or Chrome, A4, same layout as the 22 Dec resume) writes `assets/docs/Mohamed_Tawfeeq_A_Resume.pdf` and prints the page count; then run `python build.py`. Two pages, no CGPA, no salary, no supervisor name.
- Public contact email is the one in `content/site.md`.

## File map
- `content/site.md`: name, contacts, links, CV path, internship start date, and section order (`sections:`).
- Sections on the main page (`sections:` in `site.md`): hero, internship, projects, experience, skills, credentials, more, contact. Files: `hero.md`, `internship.md` (+ `lab.md` for the 3D lab, `learning.md`, `data/posters.md`, `report.md`), `projects.md` (+ `ideas.md`), `experience.md` (+ `career.md`, `data/equipment.md`, `data/equipment-other.md`), `skills.md`, `credentials.md` (+ `data/certificates.md`), `more.md` (cards for the design, bulletin, career and ideas pages; `design.md` + `data/design-gallery.md`, `data/event-posters.md`, and `bulletin.md` now render only on those pages), `contact.md`.
- Short main page: lower-weight content lives on sub-pages and the main page shows an arrow card for each. Internship: brass part, Day 1–80 report, learning notes (all topics, widgets and the learning log). Experience: a compact timeline, with photos, equipment and clients on `experience-details`. Credentials: a certificate rail with arrows, the full grid with filters plus leadership on `certificates`. More: `design`, `bulletin`, `career`, `ideas`.
- `src/css/NN-*.css` and `src/js/NN-*.js` are joined in filename order into `assets/site.css` and `assets/app.js`. The JS files are plain IIFEs that share `window.PF`, so the site also runs from `file://`.
- Look: minimal pastel. Colour tokens in `src/css/00-tokens.css` (porcelain #F6F7FB, slate ink #1D2433, deep mint accent #34806F, tints `--p-mint/lilac/peach/sky/butter/rose`).
- Hero photo: `assets/img/profile/portrait.webp` (background removed), `og-portrait.jpg` is the social card. Both are set in `content/site.md`. The hero shows the flat 2D photo (the owner asked for it back on 24 Dec 2026). The 3D relief code in `65-hero3d.js` only runs when the `.pt-3d` canvas has `data-depth="assets/img/profile/portrait-depth.png"` (made by `tools/make_depth.py`); `build.py` leaves that attribute out, so do not add it back unless the owner asks.
- Look, glass layer: cards use an Apple Liquid Glass style (tokens `--glass*`, `--rim-*` in `00-tokens.css`; `.spot` in `30-components.css`; extra glass in `95-glass.css`). `42-glass.js` moves the rim light toward the pointer (`--lx`/`--ly`) and gives buttons a squeeze-and-spring press. Reduced motion and reduced transparency are respected; `html.lite` drops the blur.
- LinkedIn blue (`--li` #0A66C2 in `00-tokens.css`) is used only for LinkedIn actions (`.btn-li`) and the posted days in the learning log.
- Final-year project: NasoPulse AI (renamed from Dual-Head Stethoscope, then AuscultAI, in Dec 2026). The first block of `projects.md` renders the case card: `photo:` (main picture), `drawing:` and `photos:` (thumbnail strip) from `assets/img/projects/nasopulse/`, `subtitle:`, `note:` (shown as the safety line), and `###` blocks The problem, What we built, My part, What I learned, What is next, Progress. Rules from the owner's handover (26 Dec 2026): call it a research prototype; never write that it diagnoses, predicts disease, is accurate, clinically tested or patented; mark anything simulated as simulated; credit the software to Navaneethakrishnan R (it is not Mohamed's work); use only the 9 low-risk photos from folder 1 (7 are used; 02 and 05 are left out). Monitor screens, start check, breath timing, diagrams, wiring, the new report and deck, code, 3D files and the new video stay off the site until the owner says they can be shown; recordings of people, database files and register numbers are never published. The conference paper card keeps its submitted title (the owner will update it). The old report, the 12 review slides and the dashboard image were removed.
- Projects: the enclosure card is held back (the case v1 model was made with Claude, not in SolidWorks). Its block lives in the local, git-ignored `content/private/enclosure.md` and its scene in `src/private/67-scene-encl.js`, so neither is built or pushed. Bring it back only when the owner asks: paste the block into `projects.md` after the NasoPulse AI block, drop `hidden: yes`, and move the scene back to `src/js/`. When on, it renders as its own card right after the case study: a live 3D model (`67-scene-encl.js`), a `### Sizes` table, and one numbered feature per other `###` sub-block. The feature order must match `VIEWS` in `67-scene-encl.js` (pin position and camera view per feature). The model is rebuilt by hand from the CAD ("NasoPulse AI enclosure" 3D Build: ESP32 case 40 × 68 mm and finger housing 32 × 40 mm, in mm, Z up), so change both if the CAD changes.
- 3D lab order follows `lab.md`: the first block (CNC) opens by default.
- Sub-pages: a block with `page: id`, `cta:` and `image:` (or `icon:`) renders an arrow card (`sub_card`/`block_card` in `build.py`). Renderers add dialogs with `subpage(id, crumb, title, lede, inner, back)`; `page()` places them all after `<main>` (`brass.md` still uses its own `render_brass_page`). Each is a full-screen dialog `#sub-<id>` with its own URL hash (`21-subpage.js`; back button and Esc close it; opening one from inside another swaps them; `PF.openSub(id)`; the search lists every sub-page). Styles in `57-subpages.css`. The brass part page uses `68-scene-brass.js`: raw blank, turning and drilling steps, cut in half, flip over. It is a simplified model from the owner's photos, not the drawing: the drawing (image 22) is proprietary and is never published, and none of its sizes are used.
- Internship report: `content/report.md` (front matter = header, `##` blocks = numbered sections; the block with `log: yes` gets the post table built from `data/posters.md` and `internship_start`). It renders on sub-page `#report` and as `dist/report.html`. After `python build.py`, run `python tools/make_report_pdf.py` (headless Edge or Chrome) to write `assets/docs/<pdf_name>`, then build again so the download button appears. Only facts already on the site: no daily log (never provided), no names, nothing from drawing 22.
- Posters: the LinkedIn rail on the main page has `data-auto`, so `43-autorail.js` moves it slowly in an endless loop by moving the first card to the end (no copies, so the lightbox and filters see each poster once). It pauses on hover, focus, drag, off screen and while a dialog is open, the arrows step one card, and it stays still under reduced motion.
- Learning widgets (`41-widgets.js`, `55-widgets.css`), set by keys in a `learning.md` topic: `gauge:` (`name = bar range = psi range; ...`) draws the chuck pressure gauge, `codes:` (`M10 = text @ group; ...`) plus `cycle:` (`M11 = step; ...`) draw the M-code finder and cycle player (codes are from the plate photo of our machine; M10 releases and M11 clamps the chuck on it), `caliper: yes` draws the 0.02 mm vernier caliper with a quiz.
- Bionic hand: the projects block with `kind: bionic` renders the cover photo, the prototype parts list and the live concept model (`69-scene-bionic.js`, `65-bionic.css`): forearm housing with the five servos, two 9 V batteries, board and EMG module inside, string tendons, a simulated EMG signal, hold to flex (button or Space), three grips and a practice mode. It is labelled as a concept with a simulated signal; keep it that way unless the owner confirms more. Board and module names stay generic (no brand marks).
- Shop-floor photos (the owner's own photos of the UMed CNC machine and bar feeder) are in `assets/img/shopfloor/`. A block can show a photo strip with `photos: path = caption; path = caption` and `photos_note:` (used in `learning.md` topics and under the 3D CNC model in `lab.md`). Lightbox groups for these start with `shop-`; `photos-N` is already taken by the experience section.
- Motion: `00-core.js` has the smooth-scroll engine (wheel, keys, anchor links; `PF.scrollTo`/`PF.scrollToEl`), `.reveal` and `.slide3d` (perspective slide-in from the lower-left corner, used on the days box, the 3D lab and the enclosure card), and `[data-tilt]` (tilts an element toward the cursor; nothing uses it right now).
- 3D: `src/js/60-three.js` is the runtime (lazy-loads three.js, renders only while on screen, orbit camera, pins, hover labels; `PF.three` exposes the loader). Scenes: `61-scene-mgps.js` (medical gas pipeline), `62-scene-cnc.js` (CNC lathe with bar feeder; its sample program uses the plate's M-codes, and the screen shows the chuck pressure range per material), `63-scene-steth.js` (old stethoscope scene, not on the page now), `67-scene-encl.js` (the enclosure: open lids, see inside, feature pins; parked in `src/private/` for now), `68-scene-brass.js` (the brass MGPS part, on its sub-page), `69-scene-bionic.js` (the bionic hand). `64-models.js` holds the clay models (heart, capsule, DNA, gear, chest piece, cross, monitor, chip, medal, pencil, newspaper, paper plane). `65-hero3d.js` floats six of them around the portrait (cursor lean, scroll drift, heart beats on the `pf:beat` event from `10-ecg.js`, click jumps to a section). `66-icons3d.js` draws the section-title icons with one shared renderer copied into 2D canvases; the icon per section is `ICO3D` in `build.py`. three.js is r149 at `assets/vendor/three.min.js` (global `THREE`, uses `renderer.outputEncoding`, colour management off): convert pastel hex colours with `convertSRGBToLinear()` or they render bleached. Lab viewports are pastel in light mode and dark in dark mode.
- `tools/gen_data_md.py` created `content/data/*.md` once from `assets/_extracted.json` (data pulled out of the old single-file site). Normal edits never need it.

## Markdown dialect read by build.py
- Frontmatter: `key: value` lines between `---` lines.
- `## Block title`, then lowercase `key: value` lines right under it, then the body.
- `### Sub-block` inside a block. List rows like `- a | b | c` are split on `|`.
- Task lists: `[x]` done, `[~]` in progress, `[ ]` upcoming.
- A paragraph that starts with `Short phrase: ` gets that phrase in bold.
- Tables use normal pipe syntax.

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
