### Michael Ekstrom

Platform engineer in training. I build infrastructure the way a real platform team would, then ship software on top of it for people who will never open a terminal.

Computer science at the University of Utah, class of 2028. Salt Lake City. More at [meklab.net](https://meklab.net).

Everything here is a **read-only mirror** of a self-hosted GitLab instance. Issues and pull requests are not accepted on GitHub; the mirrors are overwritten on every push.

#### Projects

| Project | Status | What it is | Stack |
|---|---|---|---|
| meklab | Live | A three-node Kubernetes cluster at home, operated like production. | k3s, Flux, Vault, Longhorn, Traefik, Prometheus, Loki, Authentik, Proxmox, Tailscale |
| [OpenClef](https://github.com/mekstromjr/openclef) | In progress | An open-source, self-hosted sheet music library for performers. | Python, FastAPI, PostgreSQL, SQLAlchemy |
| DVD ripping appliance | Live | A 2009 MacBook Pro turned into a one-button DVD archiver for a grandfather. | Python, FastAPI, htmx, SQLite, ffmpeg, mkvmerge |
| [vinyl](https://github.com/mekstromjr/vinyl) | In progress | Digitizing an inherited record collection: inventory, capture, QC, and library import. | Python, FastAPI, ffmpeg, Chromaprint, MusicBrainz, ReportLab |
| [recipe-pipeline](https://github.com/mekstromjr/recipe-pipeline) | Live | Handwritten family recipe cards, scanned, OCR'd, structured, and served from Mealie. | Python, FastAPI, Ollama, Mealie, S3 |
| [scribe](https://github.com/mekstromjr/scribe) | Live | Send a link, PDF, or image to Slack; get a summary in thread and a full note in Obsidian. | Python, Slack API, Ollama, Kokoro TTS, Obsidian |
| [YardWise](https://github.com/mekstromjr/yardwise) | Live | A garden journal built for one family, handed over with an AI-readable maintainer manual. | Python, Django, htmx, PostgreSQL, Flux |
| [mekchess](https://github.com/mekstromjr/mekchess) | In progress | Chess engines, neural nets, and Lichess bots in Rust, self-hosted. | Rust |
| [pocket-agc](https://github.com/mekstromjr/pocket-agc) | In progress | A jailbroken smartphone as a faithful drop-in replacement for the Apollo Guidance Computer. | Research |
| Archival audio cleanup | Archived | Hours-long tape and CD transfers, split into tracks, identified, and sorted. | ffmpeg, beets, AcoustID, faster-whisper, Python |
| Wits and Wagers | Live | A multiplayer party game with a large tabletop question pack, deployed to the cluster. | TypeScript, Next.js |

Projects without a link are described on [meklab.net/projects](https://meklab.net/projects/); their source stays private.

#### Working with AI tools

- Author a personal library of Claude Code skills, scoped subagents, and project context files so an agent produces correct work on the first pass.
- Built and operate an MCP server exposing internal infrastructure to agents over an authenticated endpoint, plus an LLM gateway centralizing routing and key custody.
- Run scheduled autonomous agents against real systems, including a weekly security-advisory review that diffs a service inventory against upstream advisories.
- Apply AI where it is the right tool: fingerprint failure as a classifier, speech-to-text for unlabeled archival audio, handwriting OCR for scanned cards. Each chosen after a written evaluation of alternatives.

<sub>Generated from `content/` in the site repo, built 2026-09-09.</sub>