# Media

Drop files here with these exact names. Anything missing renders as an honest placeholder (the project name, year and role on a soft gradient in the world's colours, with a lavender "placeholder" tag), in 3D and in the DOM, so the site always builds.

At build time each screenshot becomes a WebP of at most 2048px on the long side, plus a 1280px variant for phones. The 3D panels load them per chapter (the current one and the next).

| Path | What |
|---|---|
| `work/<slug>/cover.webp` | The project screen on its 3D panel and the full-bleed case-study hero. 16:10, at least 2048px wide. A PNG or JPG with the same name also works. |
| `work/<slug>/full.webp` | Optional. A tall full-page screenshot, up to 4096px tall, 16:10 or narrower. On hover the panel scrolls down it. Its top should match `cover`. |
| `work/<slug>/01.webp`, `02.webp`, … | Gallery shots on the case study. `01` also appears on the project's twin panel in its other world. Alt text and captions are in `src/content/work/<slug>.mdx`. |
| `me/portrait.webp` | John's portrait for the About panel, 4:5, at least 1400px tall. |

BayanHealth is under NDA: add only shots that have been cleared.

Code-panel snippets live in `src/data/snippets/<slug>.json`. They are copied verbatim from each repo with file paths and line numbers. Kyna Ops' come from its repo at `C:\systemActual`. Its gallery plates 03 and 04 are built from the repo's sample-data review screenshots, with the Next.js dev badge and the dev PIN hint painted out.
