# Sprint calendar

- **Duration:** 3 weeks (21 days)
- **Start day:** Wednesday
- **Naming:** sequential `S1`, `S2`, …
- **Anchor:** product CC date that defines S1 end (historically NDB-2.8 CC = 2024-10-30)
- **S1 start:** 3 weeks before that anchor (2024-10-09)

Example alignment:

| Sprint | Window |
|---|---|
| S1 | 2024-10-09 → 2024-10-30 (ends at anchor CC) |
| S2 | 2024-10-30 → 2024-11-20 |
| S3 | 2024-11-20 → 2024-12-11 |

There is **no fixed end boundary** — generate forward as needed.

Chart axis order must be numeric (`S1`, `S2`, … `S10`), never alphabetical.

Velocity excludes portfolio issue types (Feature, Initiative, Epic, X-FEAT,
Capability). See `velocity.md`.
