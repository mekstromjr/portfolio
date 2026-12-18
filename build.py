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
    "platform": ("Platform and services", "The cluster itself, and the services the family uses on it."),
    "archival": ("Archival and digitization", "Getting decades of family media off formats that won't last much longer."),
    "apps": ("Apps", "Software built for specific people and the problems they actually have."),
    "experiments": ("Experiments", "Long-running side quests, mostly for the learning."),
}

# Mission Control on /projects/: one project per lit console, at the position whose real job it most resembles.
# Positions and their numbers follow NASA's MOCR 2 diagram and its key (Honeysuckle Creek); the other consoles stay dark.
# Listed front row first, left to right, which is also the keyboard order of the tags.
STATIONS = [
    {"id": "retro", "call": "RETRO", "title": "Retrofire Officer", "project": "ripper",
     "job": "Planned the burns that brought a crew home safely, including every abort.",
     "why": "It brings a family's movies home before the discs give out."},
    {"id": "fdo", "call": "FDO", "title": "Flight Dynamics Officer", "project": "mekchess",
     "job": "Planned the trajectory and every maneuver, working out where the spacecraft would be long before it got there.",
     "why": "Chess engines plan many moves ahead too, just with less fuel at stake."},
    {"id": "guido", "call": "GUIDO", "title": "Guidance Officer", "project": "pocket-agc",
     "job": "Watched the spacecraft's guidance computers and their software, including the Apollo Guidance Computer.",
     "why": "It runs the computer GUIDO watched. When Apollo 11's computer threw 1202 alarms during the landing, GUIDO Steve Bales was the one who called go."},
    {"id": "surgeon", "call": "SURGEON", "title": "Flight Surgeon", "project": "unlisted",
     "job": "Watched the crew's health through their biomedical telemetry, and talked with them on a private loop when it was a medical matter.",
     "why": "SURGEON kept the crew's medical details private. Unlisted keeps a family's personal details off broker sites."},
    {"id": "capcom", "call": "CAPCOM", "title": "Capsule Communicator", "project": "scribe",
     "job": "The one voice that talked to the crew, usually a fellow astronaut. When Apollo 11 landed, it was Charlie Duke telling them, \"You got a bunch of guys about to turn blue.\"",
     "why": "The crew talked only to CAPCOM. People send Scribe everything through one Slack channel."},
    {"id": "eecom", "call": "EECOM", "title": "Electrical, Environmental and Consumables Manager", "project": "yardwise",
     "job": "Watched the spacecraft's power, life support and consumables: the oxygen, water and air the crew lived on. On Apollo 13, EECOM Sy Liebergot was on console when the oxygen tank exploded.",
     "why": "EECOM kept the crew's environment alive. YardWise keeps track of a garden's."},
    {"id": "inco", "call": "INCO", "title": "Instrumentation and Communications Officer", "project": "vinyl",
     "job": "Kept the spacecraft's data, television and radio links working, and commanded playback of its onboard tape recorders.",
     "why": "INCO played back the spacecraft's tapes. The Vinyl Digitizer plays back records."},
    {"id": "op", "call": "O&P", "title": "Operations and Procedures Officer", "project": "openclef",
     "job": "Kept the control center's procedures and the mission rules the whole room worked from.",
     "why": "O&P kept the book the room worked from. OpenClef keeps the music a performer works from."},
    {"id": "flight", "call": "FLIGHT", "title": "Flight Director", "project": "meklab",
     "job": "Ran the room. Every console reported to FLIGHT, and FLIGHT made the final call. Gene Kranz was FLIGHT for Apollo 11's landing, and again when Apollo 13's tank exploded.",
     "why": "Most of the other projects here run on it."},
    {"id": "fao", "call": "FAO", "title": "Flight Activities Officer", "project": "recipe-pipeline",
     "job": "Kept the flight plan and the crew's checklists: the step-by-step procedure for every task.",
     "why": "FAO kept the crew's step-by-step checklists. Recipe cards are a family's."},
    {"id": "network", "call": "NETWORK", "title": "Network Controller", "project": "meknote",
     "job": "Ran the worldwide tracking stations and the voice and data circuits that brought their signals to Houston.",
     "why": "NETWORK brought every signal home to Houston. MekNote brings each lecture home to the cluster."},
    {"id": "pao", "call": "PAO", "title": "Public Affairs Officer", "project": "long-odds",
     "job": "The voice of Mission Control for the public, giving live commentary to the press and television.",
     "why": "PAO spoke to the public. Long Odds is played by a room full of them."},
]


# What each position's two CRTs typically showed in the Apollo screen set: real display format titles, read from an
# Apollo 13 format list (via earlyspaceflight.nl; OCR, so wording is approximate). "TV GUIDE" was channel 40, the
# list of what was on every channel, and anyone could tune to it; "TV" is the spacecraft television.
CONSOLE_DISPLAYS = {
    "BOOSTER": ["SLV BSE NO 1", "SLV DUMPED DATA"],
    "RETRO": ["ENTRY TRIM AERODYNAMICS", "MODE 1 ABORT PHASE"],
    "FDO": ["MISSION PLAN TABLE", "MANEUVER MONITOR TABLE"],
    "GUIDO": ["GUIDANCE DESCENT DIGITALS", "OPTICS SUPPORT TABLE"],
    "SURGEON": ["CDR BIOLOGICAL/ENVIRONMENTAL", "LMP BIOLOGICAL/ENVIRONMENTAL"],
    "CAPCOM": ["TV GUIDE", "TV"],
    "EECOM": ["CSM EPS", "CSM CRYO SUPPLY TAB"],
    "GNC": ["CSM GNC PRIMARY TAB", "CSM SM RCS CONSUMABLES"],
    "TELMU": ["LM EECOM R/T DIGITALS", "EMU/EVA R/T"],
    "CONTROL": ["LM GNC SUMMARY", "LM DESCENT/ASCENT"],
    "INCO": ["TV GUIDE", "TV"],
    "O&P": ["TV GUIDE", "MISSION PLAN TABLE"],
    "AFLIGHT": ["MISSION PLAN TABLE", "TV"],
    "FLIGHT": ["MISSION PLAN TABLE", "TV"],
    "FAO": ["MISSION PLAN TABLE", "TV GUIDE"],
    "NETWORK": ["GND NETWORK GMTLO UPDATE", "TV GUIDE"],
    "PAO": ["TV", "TV GUIDE"],
    "DFO": ["TV GUIDE", "TV"],
    "HQ": ["TV", "TV GUIDE"],
    "DOD": ["TV GUIDE", "TV"],
}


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
        p.setdefault("short", p["name"])
        # Screenshots: static/shots/<file>.webp (1200x750) and <file>-thumb.webp (480x300), made by scripts/shot.sh.
        # The first is the project's main image; a second goes on the console's other screen in the 3D room.
        for shot in p.setdefault("shots", []):
            for suffix, key in (("", "src"), ("-thumb", "thumb")):
                name = f"shots/{shot['file']}{suffix}.webp"
                if not (ROOT / "static" / name).exists():
                    raise SystemExit(f"{p['slug']}: missing static/{name} (run scripts/shot.sh)")
                shot[key] = asset_url(name)
    seated = [s["project"] for s in STATIONS]
    unseated = sorted({p["slug"] for p in projects} - set(seated))
    if unseated or len(seated) != len(set(seated)) or set(seated) - {p["slug"] for p in projects}:
        raise SystemExit(f"Mission Control needs exactly one console per project; check STATIONS (unseated: {unseated})")
    return {
        "site": site,
        "projects": projects,
        "featured": [p for p in projects if p.get("featured")],
        "project_groups": [
            {"label": label, "blurb": blurb, "projects": [p for p in projects if p.get("group") == key]}
            for key, (label, blurb) in PROJECT_GROUPS.items()
        ],
        "stations": STATIONS,
        "console_displays": CONSOLE_DISPLAYS,
        "commits": commit_map(),
        "timeline": timeline(),
        "year": dt.date.today().year,
        "built": dt.datetime.now(dt.UTC).strftime("%Y-%m-%d"),
        "built_at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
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
