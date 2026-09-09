# portfolio

The public site at [meklab.net](https://meklab.net). A small Python generator renders
`content/*.yaml` through Jinja2 templates into `dist/`, and GitLab CI deploys `dist/` to
Cloudflare Pages. The same `content/projects.yaml` also renders the GitHub profile README.

```bash
uv sync
uv run python build.py            # -> dist/
uv run python -m http.server -d dist 8000
```

Content rules: this site is public. No LAN or tailnet addresses, no family names, no
phone numbers. Career facts come from the resume dossier; anything unverified is left out,
never approximated.
