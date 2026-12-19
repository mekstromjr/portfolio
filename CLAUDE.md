# CLAUDE.md

## This repository is public

`meklab/portfolio` is developed on a private GitLab instance and push-mirrored, with full history, to
https://github.com/mekstromjr/portfolio as a read-only mirror. Every commit on a protected branch lands on GitHub
within minutes and is cached and indexed from then on. The site it builds, meklab.net, is public too.

Treat all of the following as publicly visible: code, content, docs, comments, merge request titles and
descriptions, and commit messages.

- No secrets, tokens, or credentials, including revoked ones. `gitleaks git .` must stay clean.
- No LAN or tailnet IPs. Use hostnames (`*.meklab.net` names are fine) or `<placeholders>`.
- No family names, relatives' emails, or other third-party identities. Use role words: a grandfather, a family
  member. The maintainer's own name and public email are fine.
- Commits are authored by the maintainer only.
- Private operational detail (node names, Immich asset ids, incident narrative, internal ticket dumps) belongs in the
  private infra repos. Link to them by name; do not reproduce their content here.
- `VOICE.md` (the writing-voice guide for the site copy) is local only and gitignored. Never commit it.

History was rewritten once to enforce this (2026-12-19). Check before pushing, not after.

## Workflow

Never commit directly to `main`. Branch, open a merge request, let the pipeline run, then merge. GitHub is never
pushed to directly.
