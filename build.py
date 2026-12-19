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
    {"id": "aflight", "call": "AFLIGHT", "title": "Assistant Flight Director", "project": "portfolio",
     "job": "Backed up FLIGHT, keeping the room's paperwork and coordination moving so the Flight Director could stay on the decisions.",
     "why": "AFLIGHT sat beside FLIGHT and kept the room's paperwork straight. This site is the paperwork for the whole room, the room included."},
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


# The positions that hold no project: in the Personal set their consoles stay dark, in the Apollo set every
# position in the room can be opened. Titles and jobs as for STATIONS; crew and monitors are in CONSOLE_DISPLAYS.
APOLLO_ONLY = [
    {"id": "booster", "call": "BOOSTER", "title": "Booster Systems Engineer",
     "job": "Watched the Saturn V's three stages from liftoff until the S-IVB had sent the spacecraft toward the Moon."},
    {"id": "gnc", "call": "GNC", "title": "Guidance, Navigation and Control Systems Engineer",
     "job": "Watched the command and service module's guidance and control hardware: its gyros, its thrusters and the big service propulsion engine."},
    {"id": "telmu", "call": "TELMU", "title": "Telemetry, Electrical and EVA Mobility Unit Officer",
     "job": "Watched the lunar module's electrical and environmental systems, and the spacesuits and backpacks for the Moonwalks."},
    {"id": "control", "call": "CONTROL", "title": "Lunar Module Control Officer",
     "job": "Watched the lunar module's guidance, navigation, control and propulsion systems: the engines that would land it and lift it off again."},
    {"id": "dfo", "call": "DFO", "title": "Director of Flight Operations",
     "job": "The seat for the head of flight operations at the Manned Spacecraft Center, above the flight directors."},
    {"id": "hq", "call": "HQ", "title": "NASA Headquarters",
     "job": "A seat for senior management from NASA Headquarters in Washington, who followed the mission from the back row."},
    {"id": "dod", "call": "DOD", "title": "Department of Defense Representative",
     "job": "Coordinated the military's support for the mission: tracking help, aircraft, and the recovery ships at splashdown."},
]
# The room's positions in order, front row first, left to right, as on the floor plan (static/mocr.js ROWS). In the
# Apollo set a console's Next goes to the next position here, not the next project.
ROOM_ORDER = ["BOOSTER", "RETRO", "FDO", "GUIDO", "SURGEON", "CAPCOM", "EECOM", "GNC", "TELMU", "CONTROL",
              "INCO", "O&P", "AFLIGHT", "FLIGHT", "FAO", "NETWORK", "PAO", "DFO", "HQ", "DOD"]


# Where the Apollo screens' texts come from: label and link, shown under each text (static/apollo/SOURCES.md has more).
SOURCE_LINKS = {
    "haer": ("HAER TX-109-C, Apollo Mission Control, pp. 16-17", "https://www.nasa.gov/wp-content/uploads/2025/09/apollomc-habshaer.pdf"),
    "hoover": ("Hoover, NASA TN D-7685", "https://ntrs.nasa.gov/citations/19740015284"),
    "coan": ("Coan, NASA TN D-7476", "https://ntrs.nasa.gov/citations/19740002701"),
    "wood": ("Wood, Apollo Television", "https://apollojournals.org/alsj/ApolloTV-Acrobat7.pdf"),
    "afj13": ("Apollo 13 Flight Journal, day 3", "https://www.nasa.gov/history/afj/ap13fj/07day3-before-the-storm.html"),
    "sp4029": ("NASA SP-4029, Apollo 13 timeline", "https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_13h_Timeline.htm"),
    "s70": ("NASA photo S70-35139", "https://images.nasa.gov/details/S70-35139"),
    "restoration": ("NASA, Apollo Mission Control restoration", "https://www.nasa.gov/johnson/history/apollo-mcc-restoration/"),
    "mannedspaceops": ("mannedspaceops.org, Mission Control's support rooms", "https://www.mannedspaceops.org/history/other-support-rooms/"),
    "goodman": ("Goodman, Apollo 13 Guidance, Navigation, and Control Challenges (AIAA 2009-6455)", "https://ntrs.nasa.gov/citations/20090026451"),
    "mission_report": ("Apollo 13 Mission Report, MSC-02680", "https://ntrs.nasa.gov/citations/19710003598"),
    "earlyspaceflight": ("earlyspaceflight.nl, MOCR group displays (citing Philco documentation)", "https://www.earlyspaceflight.nl/Mission_Management/JSC/MCC/MOCR/MOCR-page2.html"),
}

# The front wall in the Apollo set: what each screen shows during the broadcast, for its "About this screen" view.
# Facts and sources: static/apollo/SOURCES.md.
APOLLO_SCREENS = [
    {"id": "wingL1", "kicker": "Left wing", "title": "Mission events",
     "body": ["Apollo 13's events so far, in ground elapsed time and GMT: liftoff, translunar injection, docking with the lunar module, and the midcourse correction onto a hybrid trajectory.",
              "The photograph taken during this broadcast doesn't reach the left wing, so what these two screens showed that evening isn't recorded; this page is a plausible one. A group display could carry a computer page, a flight-plan page from an opaque televiewer camera, a reference slide or a TV picture, all through the Display/Control System's video switching matrix."],
     "sources": ["hoover", "sp4029"]},
    {"id": "wingL2", "kicker": "Left wing", "title": "Crew and spacecraft",
     "body": ["The crew and the spacecraft for this flight: Lovell, Swigert and Haise, the command module Odyssey, the lunar module Aquarius, and the Fra Mauro landing site.",
              "Like the screen beside it, out of frame in the photograph from this evening, so a plausible page rather than a recorded one. By one account, only the Assistant Flight Director and the Operations and Procedures officer could change what the group displays showed."],
     "sources": ["earlyspaceflight"]},
    {"id": "main", "kicker": "Center", "title": "The plotting display",
     "body": ["Seven projectors in the 'Bat Cave' behind the wall drew this screen from the rear. One projected a glass slide carrying both maps; two spotting projectors moved the spacecraft symbols; four scribing projectors drew the tracks live, a diamond stylus cutting through the coating of a glass slide in front of a xenon lamp, steered by the Real Time Computer Complex.",
              "During the coast to the Moon it showed the mission's progress: the Earth Moon transit plot above, in thousands of nautical miles, and the world map with the ground tracks below. The photograph from this evening shows both. The circles around the tracking stations are this model's addition; they aren't legible in the photograph."],
     "sources": ["haer", "hoover", "s70"]},
    {"id": "side", "kicker": "Right wing", "title": "Dark this evening",
     "body": ["Dark in the photograph taken during the broadcast. Every screen could take a picture from either projection system, the plotters or the video projectors; which one this was assigned to that evening, and why it was blank, isn't recorded."],
     "sources": ["s70", "mannedspaceops"]},
    {"id": "wingA", "kicker": "Right wing", "title": "The television broadcast",
     "body": ["The crew's fourth broadcast, as NASA counts them, from inside the lunar module with the command module's color camera, on the room's big screen in color. The photograph from this evening caught Fred Haise on it, about 055:36.",
              "Goldstone's 210-foot dish took the signal, and it came to Houston by microwave. The camera sent its colors one after another; in Houston, tape machines and disk recorders put the red, green and blue fields back together into ordinary color television, as on the missions before. Video projectors, by NASA's account Eidophors, put it on the screen, while the consoles' own monitors showed it in black and white."],
     "sources": ["coan", "wood", "afj13", "restoration"]},
]


def updated_label(as_of: str) -> str:
    """"December 2026" -> "12-26": when the site's figures were last counted, for the footer."""
    when = dt.datetime.strptime(as_of, "%B %Y")
    return f"{when.month:02d}-{when.year % 100:02d}"


def apollo_next() -> dict:
    """Station id -> the next position in the room, {id, call}."""
    by_call = {s["call"]: s for s in STATIONS + APOLLO_ONLY}
    order = [by_call[call] for call in ROOM_ORDER]
    return {s["id"]: {"id": order[(i + 1) % len(order)]["id"], "call": order[(i + 1) % len(order)]["call"]}
            for i, s in enumerate(order)}


# The Apollo set is Apollo 13's fourth TV transmission (as NASA catalogs it), GET 055:14 to 055:46:30. What each position's two console
# monitors showed, from two research passes (portfolio review section 17; static/apollo/SOURCES.md). Console tubes
# were monochrome, light on dark (photo S70-35139, taken during this broadcast).
#   kind  "format": a computer display by number and title (Apollo 13 display format list, earlyspaceflight.nl);
#         "image": a reproduction of the actual display; "table": a data table whose title the record doesn't give;
#         "tv": the spacecraft television (channel 60 that evening, per the number under the wall screen);
#         "guide": the TV GUIDE, display 1 on channel 40; "idle": a tube on no picture; "sites": NETWORK's site
#         status; "range": PAO's range readout.
#   About a third of the consoles carry the feed, as in S69-26301 and S70-35139, and never two side by side in a bank:
#   no photo shows neighbours both on it.
#   basis "documented": a source shows it at this moment; "named": a source names this display at this position
#         on Apollo 13 but not at this moment; "typical": the record is silent, so a display that fits the job then.
#   dead  the lunar module was powered down, so its pages carried no live data.
#   crew  who was on console (Apollo 13 Review Board, Appendix B: the White Team), only where the record is clear.
CONSOLE_DISPLAYS = {
    "BOOSTER": {"crew": None, "note": "After translunar injection the console went to experiment support staff; the record names no one for this shift.",
                "monitors": [{"kind": "guide", "basis": "typical"}, {"kind": "tv", "basis": "typical"}]},
    "RETRO": {"crew": "B. T. Spencer", "monitors": [
        {"kind": "format", "number": "0363", "title": "RETURN-TO-EARTH DIGITALS", "basis": "typical"},
        {"kind": "format", "number": "0362", "title": "ABORT SCAN TABLE", "basis": "typical"}]},
    "FDO": {"crew": "W. M. Stoval", "monitors": [
        {"kind": "format", "number": "0047", "title": "MISSION PLAN TABLE", "basis": "typical"},
        {"kind": "format", "number": "1598", "title": "TRANSLUNAR MIDCOURSE", "basis": "typical"}]},
    "GUIDO": {"crew": "W. E. Fenner", "monitors": [
        {"kind": "format", "number": "0267", "title": "CSM DSKY AND STATE BUFFER MONITOR", "basis": "typical"},
        {"kind": "tv", "basis": "typical"}]},
    "SURGEON": {"crew": "W. R. Hawkins", "note": "Heart traces were on the console's own cardioscope, not on these monitors.", "monitors": [
        {"kind": "format", "number": "1700", "title": "CDR BIOLOGICAL/ENVIRONMENTAL 1", "basis": "typical"},
        {"kind": "format", "number": "1706", "title": "LMP BIOLOGICAL/ENVIRONMENTAL 1", "basis": "typical"}]},
    "CAPCOM": {"crew": "Jack Lousma", "note": "Lousma talked the crew through the camera settings during the broadcast.", "monitors": [
        {"kind": "tv", "basis": "typical"}, {"kind": "idle", "basis": "typical"}]},
    "EECOM": {"crew": "Sy Liebergot", "note": "Both displays are from the Apollo 13 Review Board report, as they stood at GET 055:46:53, the moment the broadcast ended. Eight minutes later the oxygen tank readings on the right-hand one went wrong.", "monitors": [
        {"kind": "image", "number": "0518", "title": "CSM EPS HIGH DENSITY", "src": "apollo/eecom-0518.webp", "basis": "documented"},
        {"kind": "image", "number": "0613", "title": "CSM ECS-CRYO TAB", "src": "apollo/eecom-0613.webp", "basis": "documented"}]},
    "GNC": {"crew": "B. N. Willoughby", "note": "At 055:14 Houston asked the crew to switch off two of the four thruster quads.", "monitors": [
        {"kind": "format", "number": "0864", "title": "CSM SM RCS CONSUMABLES QD A-C1", "basis": "typical"},
        {"kind": "format", "number": "0683", "title": "CSM GNC PRIMARY TAB", "basis": "typical"}]},
    "TELMU": {"crew": "R. H. Heselmeyer", "note": "The lunar module was powered down, so its pages carried no live data; the broadcast itself came from inside it.", "monitors": [
        {"kind": "format", "number": "1001", "title": "LM EECOM R/T DIGITALS", "basis": "typical", "dead": True},
        {"kind": "tv", "basis": "typical"}]},
    "CONTROL": {"crew": "L. W. Strimple", "note": "The lunar module was powered down, so its pages carried no live data.", "monitors": [
        {"kind": "format", "number": "1139", "title": "LM GNC SUMMARY 1 PAGE 1", "basis": "typical", "dead": True},
        {"kind": "idle", "basis": "typical"}]},
    "INCO": {"crew": None, "note": "INCO ran the high-gain antenna and the TV link; Goldstone's 210-foot dish received this broadcast.", "monitors": [
        {"kind": "format", "number": "1475", "title": "LM LOOK ANGLE DISPLAY", "basis": "named"},
        {"kind": "tv", "basis": "typical"}]},
    "O&P": {"crew": None, "note": "O&P chose what went on the big screens, from the channels on the TV GUIDE.", "monitors": [
        {"kind": "guide", "basis": "typical"}, {"kind": "idle", "basis": "typical"}]},
    "AFLIGHT": {"crew": None, "monitors": [
        {"kind": "format", "number": "0047", "title": "MISSION PLAN TABLE", "basis": "typical"}, {"kind": "idle", "basis": "typical"}]},
    "FLIGHT": {"crew": "Gene Kranz", "note": "In photo S70-35139, taken during this broadcast, Kranz watches the big screen; his own left tube carries a dense table and the right one is idle.", "monitors": [
        {"kind": "table", "basis": "documented"}, {"kind": "idle", "basis": "documented"}]},
    "FAO": {"crew": None, "note": "FAO had just read the pre-sleep checklist changes to the crew.", "monitors": [
        {"kind": "format", "number": "1597", "title": "SKELETON FLIGHT PLAN TABLE", "basis": "typical"}, {"kind": "idle", "basis": "typical"}]},
    "NETWORK": {"crew": None, "note": "Site status from Goddard was kept on a display piped to the room by TV.", "monitors": [
        {"kind": "sites", "basis": "named"}, {"kind": "tv", "basis": "typical"}]},
    "PAO": {"crew": None, "note": "The Apollo Control commentary read range and velocity off a digital display: 175,000 nautical miles at 055:21.", "monitors": [
        {"kind": "range", "basis": "named"}, {"kind": "tv", "basis": "typical"}]},
    "DFO": {"crew": None, "note": "Photos of the management seats show desks and phones; whether they had monitors isn't clear.", "monitors": [
        {"kind": "idle", "basis": "typical"}, {"kind": "idle", "basis": "typical"}]},
    "HQ": {"crew": None, "note": "Photos of the management seats show desks and phones; whether they had monitors isn't clear.", "monitors": [
        {"kind": "idle", "basis": "typical"}, {"kind": "tv", "basis": "typical"}]},
    "DOD": {"crew": None, "note": "The DOD seat coordinated the recovery forces; its red phone called the Navy at splashdown.", "monitors": [
        {"kind": "idle", "basis": "typical"}, {"kind": "idle", "basis": "typical"}]},
}

BASIS_TEXT = {"documented": "documented at this moment", "named": "named for this position on Apollo 13", "typical": "typical; the record is silent"}


def display_label(monitor: dict) -> str:
    """How one monitor is described on an open console's screen."""
    names = {"tv": "Spacecraft television, channel 60", "guide": "TV GUIDE, display 1 on channel 40",
             "idle": "No picture", "table": "A data table (title not legible in the photo)",
             "sites": "Ground network site status", "range": "Range and velocity readout"}
    name = names.get(monitor["kind"]) or f"{monitor['number']}  {monitor['title']}"
    return f"{name} ({BASIS_TEXT[monitor['basis']]})"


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
            "levels": COMMIT_LEVELS, "calendar": commit_calendar(snapshot, first, last)}


def commit_calendar(snapshot: dict, first: dt.date, last: dt.date, per_row: int = 6) -> str:
    """The same days as small month calendars (Monday first), six months to a row: a shape that fills the square
    homelab screen in the 3D room, where the year-long strip would be a sliver."""
    counts = snapshot["days"]
    step = CELL + GAP
    month_width = 7 * step - GAP
    month_height = 16 + 6 * step - GAP
    spacing = 16
    months = []
    month = first.replace(day=1)
    while month <= last:
        months.append(month)
        month = (month + dt.timedelta(days=32)).replace(day=1)
    parts = []
    for index, start in enumerate(months):
        left = (index % per_row) * (month_width + spacing)
        top = (index // per_row) * (month_height + spacing)
        parts.append(f'<text x="{left}" y="{top + 10}">{start:%b}</text>')
        offset = start.weekday()
        day = start
        while day.month == start.month and day <= last:
            slot = offset + day.day - 1
            count = counts.get(day.isoformat(), 0) if day >= first else 0
            level = sum(count >= threshold for threshold in COMMIT_LEVELS)
            noun = "commit" if count == 1 else "commits"
            parts.append(
                f'<rect class="c{level}" x="{left + (slot % 7) * step}" y="{top + 16 + (slot // 7) * step}" '
                f'width="{CELL}" height="{CELL}" rx="2"><title>{count} {noun} on {day:%b} {day.day}, {day.year}</title></rect>'
            )
            day += dt.timedelta(days=1)
    rows = (len(months) + per_row - 1) // per_row
    width = min(len(months), per_row) * (month_width + spacing) - spacing
    height = rows * (month_height + spacing) - spacing
    return (
        f'<svg class="commit-calendar" viewBox="0 0 {width} {height}" role="img" '
        f'aria-label="{snapshot["total"]} commits on {snapshot["active_days"]} days since {first:%B %Y}, by month">'
        + "".join(parts) + "</svg>"
    )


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
        "apollo_only": APOLLO_ONLY,
        "apollo_next": apollo_next(),
        "apollo_screens": APOLLO_SCREENS,
        "source_links": SOURCE_LINKS,
        "updated": updated_label(site["scale"]["as_of"]),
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
    e.filters["display_label"] = display_label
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
    # Not in PAGES, so it stays out of the sitemap. Cloudflare Pages serves it, with a 404, for any unknown path.
    (DIST / "404.html").write_text(e.get_template("404.html").render(**ctx, page="404.html"))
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
