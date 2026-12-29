# AI Audio Asset Bench

AI-first authoring and offline production of game-ready sound effects, ambience and music from reusable
structured sources, with technical validation and optional human listening review.

```powershell
bun install --frozen-lockfile
bun run bench tools provision
```

```powershell
bun run bench produce
```

Start with [operating the bench](docs/OPERATIONS.md). Project authority: [specifications](docs/SPECS.md),
[engineering](docs/ENGINEERING.md), [terminology](docs/TERMINOLOGY.md),
[audio authoring guidance](docs/AUDIO-AUTHORING.md), [milestones](docs/MILESTONES.md).

The M0002 representative assets and their listening package are in
[listening/m0002](listening/m0002/index.html).

M0001 research (`experiments/`, `ts/`, `evidence/m0001/`, `listening/m0001*`) is historical reference:
[findings](docs/research/2026-12-25-m0001-findings.md), [reproduction](experiments/README.md),
[CPU perception](docs/research/2026-12-28-m0001-perception.md),
[CLAP-assisted authoring](docs/research/2026-12-28-m0001-clap-authoring.md),
[accepted A4 sounds](listening/m0001-a4/ACCEPTANCE.md).
