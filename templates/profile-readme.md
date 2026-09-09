### {{ site.name }}

{{ site.tagline }}

Computer science at the University of Utah, class of 2028. Salt Lake City. More at [meklab.net]({{ site.site }}).

Everything here is a **read-only mirror** of a self-hosted GitLab instance. Issues and pull requests are not accepted on GitHub; the mirrors are overwritten on every push.

#### Projects

| Project | Status | What it is | Stack |
|---|---|---|---|
{% for p in projects %}
| {% if p.github %}[{{ p.name }}]({{ p.github }}){% else %}{{ p.name }}{% endif %} | {{ p.status_label }} | {{ p.pitch }} | {{ p.stack|join(', ') }} |
{% endfor %}

Projects without a link are described on [meklab.net/projects]({{ site.site }}/projects/); their source stays private.

#### Working with AI tools

{% for item in site.ai_practice %}
- {{ item }}
{% endfor %}

<sub>Generated from `content/` in the site repo, built {{ built }}.</sub>
