---
name: skill-name
description: >-
  Produces <one outcome> from <inputs> and returns <output shape>. Use when
  <the user asks X, button Y is clicked, or schedule Z fires>.
# disable-model-invocation: true   # manually run skills only; drop the "Use when" triggers from description
# allowed-tools: pack-server:tool_name other-server:tool_name   # fully qualified Server:tool names
metadata:
  pack: shared            # shared | lighthouse | loom
  freedom: low            # low | medium | high
  owner: specialist-name
  version: "0.1.0"
  status: draft           # draft | active | deprecated
  audience: [tpm]
  decisions: [D1]
  context: []             # pack context the orchestrator loads before delegating, e.g. context/domain/<file>.md
---

# Skill Name

> Fill: one paragraph. What the skill produces, for whom, and its defining
> constraint (for example "never mutates without approval" or "fails closed on
> missing release"). Name the nearby skill that owns the case this one does not.

## Quick start

> Fill: the shortest path to a correct result: one tool call, one script run,
> or three lines of instruction. A reader who stops here still gets it right.

```bash
node scripts/validate.mjs output.json
```

## Workflow

> Fill: copy this checklist into the response and tick items as they complete.
> Write branches as conditional steps. Low freedom: exact steps, same order
> every run, each step names its tool or script. Medium: numbered steps with
> the judgement points marked. High: replace with principles and heuristics.

```
Progress:
- [ ] 1. Validate inputs against reference/inputs.schema.json; if a required field is missing, stop and return FAIL_CLOSED with the field name
- [ ] 2. Load data with pack-server:tool_name
- [ ] 3. If the request mutates data, propose the change and wait for human approval
- [ ] 4. Derive the output in the shape of reference/outputs.schema.json
- [ ] 5. Run the Validate loop below
- [ ] 6. Return the output with provenance (tools called, data scope)
```

## Validate

> Fill: the check, fix, re-check loop. Point at a script when one exists;
> otherwise list the checklist items to verify by hand.

1. Run `node scripts/validate.mjs <output-file>`.
2. If it reports errors, fix the output and run it again.
3. Return only when it exits 0. Never return output that failed validation.

Checks the script does not cover:

- Every ticket key, count, and date comes from a tool response.
- Every claim cites its source.

## Examples

> Fill: one or two concrete pairs. Use realistic placeholder values, not live
> product data.

**Input**

```json
{ "productId": "<product-id>", "releaseName": "<release>" }
```

**Output**

```json
{
  "verdict": "PASS",
  "items": [{ "key": "<KEY-123>", "status": "Done" }],
  "provenance": { "tools": ["pack-server:tool_name"], "dataScope": "<product-id>:<release>" }
}
```

**Input with a missing field** returns
`{ "verdict": "FAIL_CLOSED", "reason": "missing releaseName", "items": [], "provenance": { "tools": [], "dataScope": "" } }`.

## Reference

> Fill: one line per file in reference/, saying when to read it. Link only to
> files inside this folder, one level deep. Delete lines for files you do not ship.

- [reference/CONTRACT.md](reference/CONTRACT.md): read before calling any tool; lists tools, budgets, failure behaviour, and mutation rules.
- [reference/inputs.schema.json](reference/inputs.schema.json): read when checking the caller's input.
- [reference/outputs.schema.json](reference/outputs.schema.json): read when shaping or validating the output.
