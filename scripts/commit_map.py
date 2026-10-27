"""Count commits per day across local clones of the meklab GitLab repos.

Writes content/commits.json, which build.py renders as the homelab commit map.
Run by hand from a machine that has the clones; CI only reads the snapshot.

    uv run python scripts/commit_map.py ~/Dev/meklab

Only daily totals are written: no repo names, paths, or messages.
"""

import json
import subprocess
import sys
from collections import Counter
from datetime import date
from pathlib import Path

OUTPUT = Path(__file__).resolve().parent.parent / "content" / "commits.json"
GITLAB_MARKER = "meklab/"   # remote URLs on the self-hosted GitLab look like .../meklab/<repo>.git
BOT_MARKERS = ("bot@", "[bot]", "noreply@gitlab")


def git(repo: Path, *args: str) -> str:
    return subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, check=False).stdout


def meklab_clones(root: Path) -> list[Path]:
    candidates = [root, *sorted(path for path in root.iterdir() if path.is_dir())]
    clones = []
    for candidate in candidates:
        if not (candidate / ".git").exists():
            continue
        remote = git(candidate, "remote", "get-url", "origin").strip()
        if "gitlab" in remote and GITLAB_MARKER in remote:
            clones.append(candidate)
    return clones


def main() -> None:
    root = Path(sys.argv[1] if len(sys.argv) > 1 else ".").expanduser().resolve()
    seen_hashes: set[str] = set()
    per_day: Counter[str] = Counter()
    for clone in meklab_clones(root):
        # worktrees and duplicate clones share hashes, so dedupe across all of them
        for line in git(clone, "log", "--all", "--format=%H %ae %ad", "--date=short").splitlines():
            commit_hash, author_email, day = line.split(" ", 2)
            if commit_hash in seen_hashes or any(marker in author_email for marker in BOT_MARKERS):
                continue
            seen_hashes.add(commit_hash)
            per_day[day] += 1
    days = dict(sorted(per_day.items()))
    snapshot = {
        "as_of": date.today().isoformat(),
        "first_day": next(iter(days), None),
        "total": sum(days.values()),
        "active_days": len(days),
        "days": days,
    }
    OUTPUT.write_text(json.dumps(snapshot, indent=1) + "\n")
    print(f"{snapshot['total']} commits on {snapshot['active_days']} days since {snapshot['first_day']} -> {OUTPUT}")


if __name__ == "__main__":
    main()
