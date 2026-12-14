# Cardiology Teaching Lab

Free, interactive cardiology teaching tools for the ward, the classroom and your phone.

**Live site:** https://savagecabbagenl.github.io/cardiology-teaching-lab/

| Tool | Path |
| --- | --- |
| Right Heart Cath Simulator | `rhc-simulator/` |
| ECG Basics (course for medical students) | `ecg-basics/` |
| ECG Rhythm Lab | `ecg-simulator/` |
| PV Loop Simulator | `pv-loop-simulator/` |
| Heart Sounds Simulator | `heart-sounds/` |
| Ticker Talks (20 case-based CCU sessions) | `ticker-talks/` |

**Since 14 Dec 2026 only ECG Basics is listed publicly.** The other tools are still online at their paths but are hidden from the home page, carry a `noindex` tag and are not precached by `sw.js`. To bring one back: move its card out of the HTML comment in `index.html`, remove the `robots` meta from its pages, add it back to `PRECACHE` and bump `VERSION`.

`ctl-profile.js` (loaded by ECG Basics) shows a required "Tell us about you" screen (role, PGY year, institution) and sends anonymous GoatCounter events (`who/`, `institution/`, `who-at/`, `chapter/`, `exam/`). It also exposes `ctlEvent(path, title)` for counting other things.

Everything is plain static HTML with no build step. The site is served by GitHub Pages from the `main` branch root. `sw.js` and `manifest.webmanifest` let people add it to their home screen and use it offline; bump `VERSION` in `sw.js` when adding new pages.

`pipeline/` holds the Python scripts used to author Ticker Talks. It is excluded from the public site (see `_config.yml`) and reads the API key from the `ANTHROPIC_API_KEY` environment variable, so no key is stored here.

`ecg-basics/ecg-engine.js` is generated from the ECG Rhythm Lab's engine: after changing the engine in `ecg-simulator/index.html`, run `tools/sync-ecg-engine.sh` so both tools stay in step. `tools/` is excluded from the site.

For education only, not for clinical decision-making. See `about/` for the disclaimer and privacy notice.

## Licence

Code: MIT (`LICENSE`). Teaching content: CC BY-NC-SA 4.0 (`LICENSE-CONTENT.md`). Fonts are self-hosted in `fonts/` under the SIL Open Font License (`fonts/OFL.txt`); no third-party requests are made.
