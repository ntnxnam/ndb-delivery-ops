# Goal KPI Card — Shape Contract

Every Loom weave produces a Goal KPI Card before Dev. This template is authoritative.

```markdown
GOAL: <one sentence in user's words — what "done" means>
SCOPE: <base branch → worktree dir> e.g. `feat/dense-release-email → ../ndb-delivery-ops-dense-email | files: X, Y, Z`
NON-GOALS: <what must not change; protects scope without requiring sponsor technical knowledge>
GUARDRAILS: <data/security/mutation/compatibility/rollback constraints>
DONE WHEN (pipeline exit, 2–5 measurable outcomes):
  - [ ] <outcome 1> → KPI: <stage.kpi-id> / evidence: <file:line or command>
  - [ ] <outcome 2> → KPI: <stage.kpi-id> / evidence: <rendered fixture or live JQL + total + timestamp>

VERIFICATION:
  pre-check-in: <focused test + type/lint/smoke commands>
  pre-production: <system/regression/build commands>
  missingTestTarget: <true|false>  # true blocks check-in until a test is named
  runner: runVerificationPlan(plan, { stage }) → ok must be true
  - ...

AGENT KPIs:
  Developer:        [impl.kpi — e.g. `dense-email-rendered` — evidence: `denseReleaseEmailHtml.js:buildDenseReleaseEmailHtml` + fixture diff]
  Impact Scout:     [impact.kpi — e.g. `impact-covered` — evidence: grep consumer map]
  Code Review:      [review.kpi — e.g. `no-hardcoding`]
  QA:               [qa.kpi — e.g. `human-date fixture PASS` — evidence: `human-date.json`]
  UX:               [ux.kpi — e.g. `480px preview` — evidence: checkpoint 1 screenshot URL + fixture HTML] (omit only if no UI)
  PM:               [pm.kpi — e.g. `goal fit` — evidence: DONE WHEN coverage]
  Exec:             [exec.kpi — e.g. `VP phrasing` — evidence: release-health-briefing.md NEVER rule present] (omit only if no exec surface)
  JIRA Query Check: [jira.kpi — e.g. `count=14 matches live JQL total=14` — evidence: JQL + total + timestamp] (omit only if no metrics)
  Doc:              [doc.kpi — e.g. `AI Audit journal` — evidence: `ai-audit-docs/<Page>/YYYY-MM-DD__...md` + LEARNINGS patch]
  Compile Gate:     [compile-gate — never omit when code ships — evidence: `check:compile PASS`]
  API Data Gate:    [api-data-gate — when API/AI/config touched — evidence: `check:api-data PASS`]
  Merge:            [merge.kpi — evidence: merged to <parent> @ <sha>]

HELPER PROMPTS:
  <role>: <bounded task + files/scope + do/don't + acceptance evidence>

HANDOFF:
  <plain-English outcome, evidence, remaining risk, and next action — no code dump>
```

## Sponsor-facing operating contract

For every non-trivial feature, the sponsor supplies the desired outcome and
constraints, not implementation decisions. Loom must create the Goal KPI Card
and bounded helper prompts before Dev starts.

- Do not ask the sponsor to choose filenames, architecture, libraries, or test
  commands. Helpers investigate and recommend; the orchestrator decides within
  the approved scope.
- Ask the sponsor only about material product choices, destructive actions, or
  scope changes. Present a recommended option and plain-English trade-offs.
- Give each helper one bounded task, explicit do/don't guardrails, acceptance
  criteria, and a required evidence format.
- Use independent review and QA before calling work done. The handoff reports
  outcomes, evidence, and remaining risks in plain English.
- Trivial Q&A and one-line fixes may skip this ceremony. Low-risk single-layer
  changes may combine stages but still need the contract, tests, and independent
  review/QA. Production, high-risk, metrics, data, and substantial UI changes
  use the full stage pipeline.

## Rules

- Every DONE WHEN bullet maps to one stage KPI; `weave.mdc` Stage 0 Shape Check fails if any DONE WHEN lacks a KPI.
- `N/A` only when that stage was omitted from the card for this ask — not a waiver.
- `WAIVED: <kpi-id> — "<user quote>"` only with explicit user consent; `none — reason` cannot waive a KPI that was MET=0.
- Handover `UNVERIFIED` must list any synthetic-only evidence (e.g. live NAI outstanding) — never empty on first synthetic PASS.
- Persist card at `~/.opencode/plan/weave-<slug>.md` and mirror to `docs/plans/weave-<slug>.md` per `weave.mdc` § Resumption.
