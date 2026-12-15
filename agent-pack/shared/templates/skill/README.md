# Skill template

One template for every skill in `agent-pack/`, following Anthropic's
[Agent Skills](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview)
spec and [authoring best practices](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/best-practices).
The degree of freedom decides which parts you keep.

## Contents

- [Folder layout](#folder-layout)
- [Create a skill](#create-a-skill)
- [Frontmatter](#frontmatter)
- [Degrees of freedom](#degrees-of-freedom)
- [Links and context](#links-and-context)
- [Shared and pack skills](#shared-and-pack-skills)
- [Evaluations](#evaluations)
- [Migrating from the 7-slot card](#migrating-from-the-7-slot-card)

## Folder layout

```
<name>/
  SKILL.md                  frontmatter (always loaded) + body (loaded on trigger, under 500 lines)
  reference/                read on demand; linked directly from SKILL.md, one level deep
    CONTRACT.md             tools, inputs/outputs, budgets, failure and mutation rules
    inputs.schema.json      JSON Schema (draft 2020-12)
    outputs.schema.json
  scripts/                  executed; only their output enters context
    validate.mjs
  assets/                   output templates copied into the result, never read as instructions
  evals/evals.json          at least 3 scenarios; never linked from SKILL.md
```

A reference file over 100 lines starts with a table of contents.

## Create a skill

1. Pick the home: `agent-pack/<pack>/skills/<name>/` for one pack, or
   `agent-pack/shared/skills/<name>/` when both packs use it.
2. Copy this folder there, leaving out `README.md`.
3. Rename `scripts/validate.example.mjs` to `scripts/validate.mjs` and adapt it,
   or delete `scripts/` if the skill has nothing deterministic to check.
4. Set `name` to the folder name and fill every `> Fill:` block in `SKILL.md`,
   deleting each block once filled.
5. Keep or delete `reference/` files according to the degree of freedom below.
6. Write at least 3 scenarios in `evals/evals.json`.
7. Register the skill in the using pack's `manifest.json` (`skills[]`, with
   `capabilityType`, `toolClass`, `owner`, `path`).

## Frontmatter

| Key | Rule |
|---|---|
| `name` | Required. Up to 64 characters: lowercase letters, numbers, hyphens. Matches the folder name. Contains no XML tags and neither "anthropic" nor "claude". |
| `description` | Required. Up to 1,024 characters, third person, says what the skill does and when to use it ("Use when ..."). |
| `disable-model-invocation` | Optional. `true` for skills a person runs by hand; their `description` has no trigger list. |
| `allowed-tools` | Optional. Fully qualified MCP tools, `Server:tool`. |
| `metadata` | Everything custom: `pack`, `freedom`, `owner`, `version`, `status`, `audience`, `decisions`, `context`. |

Hosts also recognise `when_to_use`, `user-invocable`, `model`, `context`,
`license`, and `compatibility`. Top-level `context` is a host execution
setting; pack context paths go in `metadata.context`. Hosts ignore any other
top-level key, so custom data always goes under `metadata`. `manifest.json` stays the registry; when it
disagrees with `metadata`, the manifest wins.

## Degrees of freedom

Set `metadata.freedom` to how much latitude the model gets. All three use the
same six body sections (purpose, Quick start, Workflow, Validate, Examples,
Reference); they differ in how strictly those are filled.

| Freedom | Fits | Workflow | Required files |
|---|---|---|---|
| **low** | Deterministic procedures and mutations | Exact steps in a fixed order, each naming its tool or script. Fails closed on missing input. | `reference/CONTRACT.md`, `reference/inputs.schema.json`, `reference/outputs.schema.json`, `scripts/validate.mjs` |
| **medium** | Agentic drafting: briefings, triage, status emails | Numbered steps with the judgement points marked | An `assets/` template for the output and a checklist in Validate |
| **high** | Building, review, and executive judgement | Heuristics and principles instead of rigid steps | Examples that show good output; `reference/` optional |

Low-freedom skills also describe their script steps in prose, because the web
chat reads `reference/` files but does not run `scripts/`.

## Links and context

- A skill links only to files inside its own folder.
- Pack context the skill needs (domain docs, page docs) is listed in
  `metadata.context` as paths relative to the pack root. The orchestrator loads
  it before delegating, so the skill still runs when shipped alone.
- Always-on constraints such as product-agnostic and citation-first stay in host
  rules. Where a skill must restate one, use a single sentence.
- One skill calls another by name ("use the X skill"), never by path.
- Name MCP tools as `Server:tool`.
- Keep text timeless: no dates, merge notes, or phase references.

## Shared and pack skills

- **Pack skills** live in `agent-pack/<pack>/skills/<name>/` and are registered
  in that pack's `manifest.json` with `path: skills/<name>/SKILL.md`.
- **Shared skills** live in `agent-pack/shared/skills/<name>/`. There is no
  shared manifest: each pack that uses the skill registers it with
  `path: ../shared/skills/<name>/SKILL.md` (relative to `agent-pack/<pack>/`).
- The manifest is the registry and wins on any conflict with a skill's
  frontmatter. A skill folder that no manifest lists is not loaded.
- A pack's `skills/` folder holds only real skill folders. Aliases live in the
  manifest's `aliases` field, not as symlinks or copies.

## Evaluations

`evals/evals.json` is a JSON array with at least 3 entries:

```json
{
  "id": "kebab-id",
  "skills": ["skill-name"],
  "query": "user request",
  "files": [],
  "expected_behavior": ["observable behaviour", "..."]
}
```

Cover the main path, a failure path (missing input, empty data), and the
boundary with the nearest other skill or a mutation approval. Write each
expected behaviour so an observer can check it from the transcript. Run the
scenarios on Haiku, Sonnet, and Opus: what works on Opus may need more detail
for Haiku.

## Migrating from the 7-slot card

Where each part of `agent-pack/shared/BOUNDED_SKILL_CARD_TEMPLATE.md` goes:

| Card slot | New location |
|---|---|
| 0. Frontmatter | Standard keys stay top-level. `whenToUse` merges into `description` as "Use when ...". `audience`, `pack`, `version`, `owner`, `status`, `decisions` move under `metadata`. |
| 1. Identity | Title and purpose paragraph in `SKILL.md`. Triggers go in `description`. "When not to use" becomes one sentence naming the other skill. |
| 2. Goal | Purpose paragraph (the outcome) and the Validate section (done-when checks). Acceptance criteria also become `expected_behavior` in `evals/evals.json`. |
| 3. Instructions | Workflow checklist in `SKILL.md`. Fail-closed rules move to `reference/CONTRACT.md` under Failure behaviour. |
| 4. Tools | `allowed-tools` in frontmatter and the Tools table in `reference/CONTRACT.md`. Tool class stays `toolClass` in `manifest.json`. |
| 5. Context | `metadata.context` for pack docs; the data slice and product resolution go under Inputs in `reference/CONTRACT.md`. |
| 6. Inputs/Outputs | `reference/inputs.schema.json` and `reference/outputs.schema.json`; the worked example goes to the Examples section. |
| 7. Evaluator + Guardrails | `scripts/validate.mjs` and the Validate section (evaluator); Budgets, Failure behaviour, and Mutation rules in `reference/CONTRACT.md` (guardrails); scenarios in `evals/evals.json`. |
