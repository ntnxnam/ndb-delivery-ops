# Contract: skill-name

> Required when `metadata.freedom: low`. Optional otherwise. Replace every
> placeholder; delete rows that do not apply. `manifest.json` wins if this file
> and the manifest disagree.

## Tools

Only the tools listed here are reachable. Use fully qualified `Server:tool` names.

| Tool | Class | Purpose |
|---|---|---|
| `pack-server:tool_name` | read | <what it returns> |
| `pack-server:other_tool` | mutate | <what it changes> |

Class is `read`, `draft`, or `mutate` and matches the skill's `toolClass` in
`manifest.json`.

## Inputs

Schema: [inputs.schema.json](inputs.schema.json).

| Field | Required | Source |
|---|---|---|
| `productId` | yes | caller; product config resolves from it |
| `<field>` | no | <default when absent> |

## Outputs

Schema: [outputs.schema.json](outputs.schema.json).

- `verdict` is `PASS`, `FAIL`, or `FAIL_CLOSED`.
- Every `items[].key` appears in a tool response.
- `provenance` lists the tools called and the data scope.

## Budgets

| Limit | Value | On exceed |
|---|---|---|
| Tool calls per run | `8` | stop; `FAIL_CLOSED`, `reason: budget_exceeded` |
| Concurrent fan-out | `3` | queue the rest |
| Output items | `200` | `FAIL_CLOSED`, ask the caller to narrow scope |

## Failure behaviour

Fail closed. Return `verdict: FAIL_CLOSED` with a `reason` naming the cause when:

- a required input is missing or invalid (name the field);
- a tool returns empty or errors (name the tool);
- the request needs a tool not listed above;
- a value would have to be invented (ticket key, owner, count, date).

Never guess, and never prompt the user from inside the skill. The orchestrator
handles disambiguation.

## Mutation rules

- A `mutate` tool runs only after a human approves the proposed change (D26).
- Propose first: show the exact change, the affected items, and the reason.
- Record the approver and the change in provenance.
- Without approval, return the proposal and stop.
