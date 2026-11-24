"""Push dist-profile/README.md to the GitHub profile repo, only when its contents changed.

Runs in CI on main (job publish:profile). Needs GITHUB_PROFILE_TOKEN: a fine-grained PAT limited to
mekstromjr/mekstromjr with Contents read/write. Standard library only, so it runs in the build image.
The token goes in a request header, never on a command line or in the log.
"""

import base64
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

REPO = "mekstromjr/mekstromjr"
PATH = "README.md"
API = f"https://api.github.com/repos/{REPO}/contents/{PATH}"
SOURCE = Path(__file__).resolve().parent.parent / "dist-profile" / "README.md"


def request(method: str, body: dict | None = None) -> dict | None:
    headers = {
        "Authorization": f"Bearer {os.environ['GITHUB_PROFILE_TOKEN']}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "meklab-portfolio-ci",
    }
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(API, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        if method == "GET" and error.code == 404:
            return None   # the repo is empty: the first push creates the file
        sys.exit(f"GitHub {method} {PATH} failed: HTTP {error.code} {error.reason}")


def main() -> None:
    new_content = SOURCE.read_bytes()
    current = request("GET")
    if current and base64.b64decode(current["content"]) == new_content:
        print("Profile README unchanged; nothing to push.")
        return
    commit_title = os.environ.get("CI_COMMIT_TITLE", "update from the site repo")
    body = {
        "message": f"Update profile README\n\nFrom the site repo: {commit_title}",
        "content": base64.b64encode(new_content).decode(),
    }
    if current:
        body["sha"] = current["sha"]
    request("PUT", body)
    print(f"Pushed {PATH} to {REPO}.")


if __name__ == "__main__":
    main()
