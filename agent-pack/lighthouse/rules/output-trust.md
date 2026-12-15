---
id: output-trust
scope: product
apply: agent
description: Citations, ticket-key integrity, declare audience — use for reports, briefings, and agent answers
---

# Output trust

## Declare an audience
Every artefact declares one audience from `agent-pack/lighthouse/context/domain/audience.md`
(11 roles; `vp` is an alias for `team-exec`).

| Surface | How |
|---|---|
| Markdown report | `audience:` in frontmatter |
| Chat | session lens (default `tpm`) |
| HTML email | `<!-- audience: … -->` metadata |
| Confluence | page label `audience-<id>` |

Audience drives density and link policy, not access (D6). Do not mix
audiences in one artefact. Do not show JQL inline for `team-exec` /
`director` / `team_lead` / `team_mgr` / `ic`. Cap `team-exec` tables at
~5 columns.

## Citations (D10)
Every concrete claim cites a source:

- Ticket key: `[ERA-12345]`
- Query: `[query: …]`
- Service: `[source: statusService.releaseRag(…) @ <iso>]`
- Snapshot: `[snapshot: …]`

If you cannot cite it, mark it inferred or omit it. Predictions carry a
confidence (high / medium / low). Charts include a data-source caption.
`team-exec` / `director` risk-register entries cite blockers, owner
activity, and dependency chain (D15).

## Ticket-key integrity
Hallucinated keys destroy trust. Missing is better than fabricated.

1. Every prompt that may emit keys must list `VALID TICKET KEYS` first.
2. System prompts include: copy keys character-for-character; never invent
   or pattern-complete; if unsure, omit.
3. Close user prompts with: cite only keys from VALID TICKET KEYS.

Applies to `naiService` exec/release summaries and any future key-emitting
prompt. Never count P0s without fetching their keys/summaries.

## Never do
- Output without an audience declaration
- State a count or status without a citation
- Invent or pattern-complete ticket keys
