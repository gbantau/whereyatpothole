# Where Y'at Pothole?

A free community website that shows New Orleans pothole reports street by street, and tracks how many the city marks Resolved.

Independent. Not affiliated with the City of New Orleans.

**Status:** built and in private testing. What's left before launch is in [docs/build-plan.md](docs/build-plan.md).

## What's here

| File | What it answers |
| --- | --- |
| [CLAUDE.md](CLAUDE.md) | Rules Claude Code reads every session |
| [docs/spec.md](docs/spec.md) | What we're building, for whom, and what happens when things go wrong |
| [docs/architecture.md](docs/architecture.md) | How the parts fit together, and why |
| [docs/security.md](docs/security.md) | Risks, setup, monitoring, and what to do if something goes wrong |
| [docs/qa-plan.md](docs/qa-plan.md) | What must pass, who tests it, and the launch check |
| [docs/data.md](docs/data.md) | The city data: fields, statuses, cleaning rules, known traps |
| [docs/agents.md](docs/agents.md) | Which jobs and agents run the project, and who decides |
| [docs/content.md](docs/content.md) | The words on the site |
| [docs/morning-task.md](docs/morning-task.md) | The morning run: list what came in, fix what broke, and build at most one approved issue |
| [docs/decisions.md](docs/decisions.md) | Choices made, so nobody asks twice |
| [docs/build-plan.md](docs/build-plan.md) | Build steps, each with "done when" checks |
| [data/city-counts.json](data/city-counts.json) | The city's weekly goal, entered by hand |

## Run it

You need Node 26 or newer. This starts the site with made-up reports:

```
npm ci --ignore-scripts
npm run dev
```

`npm run check` runs the tests. The other commands are in [CLAUDE.md](CLAUDE.md).

## Suggest something

[Open an issue](https://github.com/gbantau/whereyatpothole/issues/new/choose) to suggest a change or report a mistake. We don't take pull requests, so nobody's work goes to waste. To report a security problem, see [SECURITY.md](SECURITY.md). To report a pothole, use the city's 311.

## License

The code is [MIT](LICENSE). The fonts have their own license, in `design/fonts/`. Photo credits and licenses are in [docs/content.md](docs/content.md).

## Sources

Reports come from the City of New Orleans [311 dataset](https://data.nola.gov/resource/2jgv-pqrq) (public domain, CC0). The city's goal and its source are in `data/city-counts.json`.
