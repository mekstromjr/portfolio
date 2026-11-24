### {{ site.name }}

{{ site.tagline }}

Computer science at the University of Utah, class of 2028. Salt Lake City. More at [meklab.net]({{ site.site }}).

Everything here is a **read-only mirror** of a self-hosted GitLab instance. Issues and pull requests are not accepted on GitHub; the mirrors are overwritten on every push.

#### Projects

| Project | Status | What it is | Stack |
|---|---|---|---|
{% for p in projects %}
| [{{ p.name }}]({{ p.github or site.site ~ '/projects/#' ~ p.slug }}) | {{ p.status_label }} | {{ p.pitch }} | {{ p.stack[:4]|join(', ') if p.stack else 'Planned' }} |
{% endfor %}

Projects that link to meklab.net keep their source private.

<sub>Generated from `content/` in the site repo.</sub>
