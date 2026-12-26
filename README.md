# Mohamed Tawfeeq A, biomedical engineer

Source for my portfolio site: https://tawfeeq2005.github.io/mohamedtawfeeq/

## How it works
- Every word on the site is in `content/*.md`. To change something, edit the Markdown file for that section.
- `python build.py` builds the site into `dist/`. The first page load is about 300 KB over the network (compressed HTML, CSS, JS, fonts and the portrait). Other images and PDFs load when they scroll into view, and the 3D library loads once the page has finished loading.
- `python build.py --single` builds one self-contained `dist-single/index.html` (about 18 MB) for sharing offline.

## Run it locally
```
python build.py
python -m http.server 8765 --directory dist
```
Then open http://localhost:8765.

## Publish
Pushing to `main` runs `.github/workflows/pages.yml`, which builds the site and publishes `dist/` to GitHub Pages. In the repository settings, set Pages > Source to "GitHub Actions" once.

## What's on the site
1. Hero: cut-out portrait in a pastel arch, clay 3D models that link to each section, a live heart-rate chip and an internship day counter
2. Internship at UMed Technologies (featured): role, live day counter, 3D lab (medical gas pipeline, CNC lathe with bar feeder), learning notes, learning log, LinkedIn posters
3. Projects (featured): AuscultAI with a 3D stethoscope and demo heart/lung waveform, dashboard, research paper, report, review slides, other projects, ideas
4. Experience: timeline, hospital equipment notes, career path
5. Skills, 6. Credentials, 7. Design work, 8. Biomedical Bulletin, 9. Contact

Every section title has a small clay 3D icon that turns toward the cursor.
