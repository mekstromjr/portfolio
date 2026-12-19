# meklab.net

The source of [meklab.net](https://meklab.net), my portfolio. It's a model of Mission Operations Control Room 2
(MOCR 2) at NASA's Manned Spacecraft Center in Houston, the room that ran the Apollo missions, drawn in the browser.
My projects sit on its consoles, and the front wall carries the about page, the homelab and the résumé.

![The room in the Personal set](static/shots/portfolio-room.webp)

The room has two screen sets, switched in the corner:

- **Personal:** a lit console for each project, at the position whose real job it most resembles. FLIGHT ran the
  room, so it holds the homelab most of the other projects run on.
- **Apollo:** the room as it stood during Apollo 13's fourth TV broadcast, 55 hours into the mission. It ended eight
  minutes before the oxygen tank exploded. Every position opens, and every screen, clock and console tube shows what
  the record says it showed, or a plausible page when the record is silent, with the difference stated and the
  sources linked.

![The center screen in the Apollo set](static/shots/portfolio-apollo.webp)

## How it's built

There's no framework. A small Python generator renders YAML content through Jinja2 templates into static pages, and
one JavaScript module draws the room with [Three.js](https://threejs.org).

| Path | What it is |
|---|---|
| `build.py` | The generator. Also holds the room's data: which project sits at which position, the Apollo consoles' displays, and the front screens' texts. |
| `content/` | The site's text: projects, the about page, the résumé timeline, and a daily commit count for the homelab page. |
| `templates/` | Jinja2 templates. `_mocr_room.html` is the room's HTML: the panels, the console views and the screen texts. |
| `static/mocr.js` | The room: geometry, screen textures, the camera, picking, the guided tour. |
| `static/dsky.js` | The DSKY on the GUIDO desk, which answers a few real verbs. |
| `static/apollo/` | What the Apollo set shows, and `SOURCES.md`, which says where each piece comes from. |

A few things in `mocr.js` that took some working out:

- **It renders on demand.** Nothing is drawn unless the camera moves, a video plays or something changes, so an idle
  tab costs nothing.
- **The screens' text is real HTML.** Each panel is laid over its 3D screen with a CSS `matrix3d` transform, so it
  stays selectable, clickable and readable by a screen reader. Each frame, rays from the camera work out how much of
  a screen the consoles leave in view, and the panel is clipped to match with a `clip-path`.
- **The hover halo is a stencil outline.** The console's shape is drawn invisibly into the stencil buffer, then three
  slightly larger copies are drawn only where it's still clear, so the glow follows the outline from any angle.
- **Picking respects what's in front.** A console or screen only counts if nothing solid stands between it and the
  camera, so you can't click through your own desk.

## Running it

You need [uv](https://docs.astral.sh/uv/).

```bash
uv sync
uv run python build.py                      # renders the site into dist/
uv run python -m http.server -d dist 8000   # then open http://localhost:8000
```

`scripts/shot.sh <image> <name>` turns a screenshot into the two sizes the site uses (it needs ImageMagick and
`cwebp`). `scripts/commit_map.py` refreshes the commit counts from local clones of my repos.

GitLab CI builds every branch and deploys it to Cloudflare Pages, as a preview for a branch and to meklab.net for
`main`. The same build renders my GitHub profile README from `content/projects.yaml`.

This repository is developed on a private GitLab instance and mirrored here read-only, so issues and merge requests
here won't be seen.

## Sources

The Apollo set is researched, not remembered. `static/apollo/SOURCES.md` lists the documents and photographs behind
the screens, the clocks and the consoles, and the room links each screen's sources next to its text. The main ones:
NASA's photo S70-35139 (taken during this broadcast), the Historic American Engineering Record survey of Mission
Control (HAER TX-109-C), NASA technical notes on the control center, the Apollo 13 Flight Journal and Mission
Report, and the Apollo 13 Review Board report.

## Licence

The code (Python, templates, JavaScript and CSS) is under the [MIT licence](LICENSE).

These are mine and not covered by it, all rights reserved: the site's text in `content/` and `VOICE.md`, my photo
and résumé (`static/michael.jpg`, `static/Michael-Ekstrom-Resume.pdf`), the project screenshots in `static/shots/`
and the 3D-printing timelapses in `static/feed/`.

NASA's photographs, video and documents in `static/apollo/` are in the public domain, as is the Natural Earth map
data. Three.js is MIT-licensed; its licence is in `static/vendor/`.
