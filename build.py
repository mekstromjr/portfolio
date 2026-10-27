"""Render content/*.yaml through templates/ into dist/.

    uv run python build.py            # site -> dist/
    uv run python build.py --profile  # also render the GitHub profile README -> dist-profile/README.md
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import shutil
import sys
from pathlib import Path

import markdown
import yaml
from jinja2 import Environment, FileSystemLoader, select_autoescape

ROOT = Path(__file__).parent
DIST = ROOT / "dist"
PROFILE_DIST = ROOT / "dist-profile"

STATUS_LABEL = {"live": "Live", "in-progress": "In progress", "archived": "Archived"}
PROJECT_GROUPS = {  # projects page sections, in display order
    "platform": ("Platform and services", "The cluster itself, and the services that run on it for everyone."),
    "archival": ("Archival and digitization", "Moving decades of media off dying formats and into something searchable."),
    "apps": ("Apps", "Software for specific people and problems."),
    "experiments": ("Experiments", "Long-running side quests, mostly for the learning."),
}

# Mission Control stations on /projects/. Row and seat follow the lunar-era MOCR 2 (Smithsonian NASM diagram);
# each interactive station shows the projects whose work matches the job that console did.
STATIONS = [
    {"id": "flight", "call": "FLIGHT", "title": "Flight Director",
     "job": "Ran the room. Every console reported to FLIGHT, and FLIGHT made the final call.",
     "here": "The platform everything else runs on.", "match": lambda p: p["group"] == "platform" and p["slug"] != "scribe"},
    {"id": "retro", "call": "RETRO", "title": "Retrofire Officer",
     "job": "Planned the burns that brought a crew home safely, including every abort.",
     "here": "Bringing old media home safely, before the formats die.", "match": lambda p: p["group"] == "archival"},
    {"id": "inco", "call": "INCO", "title": "Instrumentation and Communications Officer",
     "job": "Kept the spacecraft's data, television and radio links working.",
     "here": "Apps, each built for specific people and problems.", "match": lambda p: p["group"] == "apps"},
    {"id": "guido", "call": "GUIDO", "title": "Guidance Officer",
     "job": "Watched the guidance computers and their software, including the AGC.",
     "here": "Experiments, mostly for the learning.", "match": lambda p: p["group"] == "experiments"},
    {"id": "capcom", "call": "CAPCOM", "title": "Capsule Communicator",
     "job": "The one voice that talked to the crew, usually a fellow astronaut.",
     "here": "Turning what people say and share into notes they can find.", "match": lambda p: p["slug"] == "scribe"},
]


PAGES = {
    "index.html": "index.html",
    "projects.html": "projects/index.html",
    "homelab.html": "homelab/index.html",
    "resume.html": "resume/index.html",
}


COMMIT_LEVELS = (1, 5, 15, 40)  # commits per day at which each darker copper shade starts
CELL, GAP = 11, 3


def commit_map() -> dict | None:
    """Daily commit grid (weeks as columns, Monday on top) from content/commits.json, as inline SVG."""
    path = ROOT / "content/commits.json"
    if not path.exists():
        return None
    snapshot = json.loads(path.read_text())
    counts = snapshot["days"]
    first = dt.date.fromisoformat(snapshot["first_day"])
    last = dt.date.fromisoformat(snapshot["as_of"])
    start = first - dt.timedelta(days=first.weekday())
    weeks = (last - start).days // 7 + 1
    step = CELL + GAP
    top = 18
    cells, labels = [], []
    seen_months = set()
    for week in range(weeks):
        for weekday in range(7):
            day = start + dt.timedelta(days=week * 7 + weekday)
            if day > last:
                continue
            count = counts.get(day.isoformat(), 0)
            level = sum(count >= threshold for threshold in COMMIT_LEVELS)
            noun = "commit" if count == 1 else "commits"
            cells.append(
                f'<rect class="c{level}" x="{week * step}" y="{top + weekday * step}" width="{CELL}" height="{CELL}" rx="2">'
                f"<title>{count} {noun} on {day:%b} {day.day}, {day.year}</title></rect>"
            )
            label_day = first if week == 0 else day
            if weekday == 0 and (week == 0 or day.day <= 7) and (label_day.year, label_day.month) not in seen_months:
                seen_months.add((label_day.year, label_day.month))
                labels.append(f'<text x="{week * step}" y="11">{label_day:%b}</text>')
    width, height = weeks * step - GAP, top + 7 * step - GAP
    svg = (
        f'<svg class="commit-map" viewBox="0 0 {width} {height}" width="{width}" height="{height}" role="img" '
        f'aria-label="{snapshot["total"]} commits on {snapshot["active_days"]} days since {first:%B %Y}">'
        + "".join(labels) + "".join(cells) + "</svg>"
    )
    return {"svg": svg, "total": snapshot["total"], "active_days": snapshot["active_days"], "since": f"{first:%B %Y}",
            "levels": COMMIT_LEVELS}


def timeline() -> list[dict]:
    """Homelab milestones from content/timeline.yaml, oldest first, with a readable date label."""
    path = ROOT / "content/timeline.yaml"
    if not path.exists():
        return []
    events = yaml.safe_load(path.read_text()) or []
    for event in events:
        raw = str(event["date"])
        if len(raw) == 7:
            event["date_label"] = dt.datetime.strptime(raw, "%Y-%m").strftime("%B %Y")
        else:
            day = dt.date.fromisoformat(raw)
            event["date_label"] = f"{day:%B} {day.day}, {day.year}"
    return sorted(events, key=lambda event: str(event["date"]))


def load() -> dict:
    site = yaml.safe_load((ROOT / "content/site.yaml").read_text())
    projects = yaml.safe_load((ROOT / "content/projects.yaml").read_text())
    for p in projects:
        p["status_label"] = STATUS_LABEL[p["status"]]
        p["github"] = f"{site['github']}/{p['slug']}" if p.get("public") else None
    return {
        "site": site,
        "projects": projects,
        "featured": [p for p in projects if p.get("featured")],
        "project_groups": [
            {"label": label, "blurb": blurb, "projects": [p for p in projects if p.get("group") == key]}
            for key, (label, blurb) in PROJECT_GROUPS.items()
        ],
        "stations": [
            {**{k: v for k, v in s.items() if k != "match"}, "projects": [p["slug"] for p in projects if s["match"](p)]}
            for s in STATIONS
        ],
        "commits": commit_map(),
        "timeline": timeline(),
        "year": dt.date.today().year,
        "built": dt.datetime.now(dt.UTC).strftime("%Y-%m-%d"),
    }


def asset_url(name: str) -> str:
    """URL for a file in static/ with a content hash, so a changed file never meets a stale browser cache.

    meklab.net served a different site's /static/style.css before 2026-10-26, and some browsers kept it.
    """
    digest = hashlib.sha256((ROOT / "static" / name).read_bytes()).hexdigest()[:10]
    return f"/static/{name}?v={digest}"


def env() -> Environment:
    e = Environment(
        loader=FileSystemLoader(ROOT / "templates"),
        autoescape=select_autoescape(["html"]),
        trim_blocks=True,
        lstrip_blocks=True,
    )
    e.filters["md"] = lambda s: markdown.markdown(s or "")
    e.globals["asset"] = asset_url
    return e


def build_site(ctx: dict) -> None:
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir()
    e = env()
    for tpl, out in PAGES.items():
        target = DIST / out
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(e.get_template(tpl).render(**ctx, page=out))
    shutil.copytree(ROOT / "static", DIST / "static")
    (DIST / "robots.txt").write_text("User-agent: *\nAllow: /\nSitemap: https://meklab.net/sitemap.xml\n")
    urls = "".join(f"<url><loc>https://meklab.net/{o.removesuffix('index.html')}</loc></url>" for o in PAGES.values())
    (DIST / "sitemap.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>'
    )
    # Cloudflare Pages: security headers for every response.
    (DIST / "_headers").write_text(
        "/*\n"
        "  X-Content-Type-Options: nosniff\n"
        "  X-Frame-Options: DENY\n"
        "  Referrer-Policy: strict-origin-when-cross-origin\n"
        "  Permissions-Policy: camera=(), microphone=(), geolocation=()\n"
        "  Content-Security-Policy: default-src 'self'; style-src 'self' https://fonts.googleapis.com; "
        "font-src https://fonts.gstatic.com; img-src 'self' data:; script-src 'self'; frame-ancestors 'none'\n"
    )


def build_profile(ctx: dict) -> None:
    PROFILE_DIST.mkdir(exist_ok=True)
    e = Environment(loader=FileSystemLoader(ROOT / "templates"), trim_blocks=True, lstrip_blocks=True)
    (PROFILE_DIST / "README.md").write_text(e.get_template("profile-readme.md").render(**ctx))


if __name__ == "__main__":
    ctx = load()
    build_site(ctx)
    print(f"site -> {DIST} ({sum(1 for _ in DIST.rglob('*') if _.is_file())} files)")
    if "--profile" in sys.argv:
        build_profile(ctx)
        print(f"profile -> {PROFILE_DIST / 'README.md'}")
