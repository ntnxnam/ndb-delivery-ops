---
name: plan-mode
area: context
---

# Plan Mode — Natural-Language Goal → KPI Contract (A1)

> **See also:** `agent-pack/loom/context/goal-kpi-card.md` (authoritative shape), `agent-pack/loom/identity/loom.md` (orchestrator entry), `agent-pack/loom/rules/semantic-ambiguity.mdc` (when to ask), `agent-pack/loom/skills/plan/SKILL.md` (trigger)

Loom accepts **free-form natural language** without the user needing `/weave` or `weave <slug>` syntax. Any plain-English goal description becomes a Goal KPI Card (GOAL / SCOPE / DONE WHEN) via Plan Mode. This is the A1 workstream — natural-language Plan mode.

## 1. When Plan Mode triggers (no ceremony)

Any of these natural-language intents triggers Plan Mode (no slash command required):

- "improve the email preview" / "fix the sticky header" / "harden the send path"
- "the burndown numbers look off" / "make the VP email more readable"
- "move the PG date for NDB-2.12" / "add a filter for assignee"
- "the docs are out of date" / "clean up the worktrees"
- Any message that contains a goal-like verb (add, fix, improve, harden, ship, clean, update, move, etc.) + a noun that maps to a known surface (release, page, email, gate date, docs, worktree, etc.) — even without the word "plan" or "weave".

Loom does **not** require "plan:" prefix — it detects goal intent from natural language. If detection confidence is low (see §3), it asks one clarifying question per `semantic-ambiguity.mdc` then proceeds (one-shot rule).

## 2. Extraction contract (goal → card)

From a single natural-language message, Plan Mode extracts:

| Field | Source | Example |
|-------|--------|---------|
| **GOAL** (one sentence, user's words) | Whole message + inferred intent | "Make the Project Status dense email VP-readable with manual PNG attach fallback" |
| **SCOPE** (base branch → worktree + files in play) | Goal noun → layer map (see loom.md layer ownership) + git status detect | `feat/dense-release-email → ../ndb-delivery-ops-dense-email | files: denseReleaseEmailButton.js, denseReleaseEmailHtml.js, sendDenseReleaseVersions.js` |
| **NON-GOALS + GUARDRAILS** | Explicit exclusions + safe defaults for data, security, compatibility, and mutation | `No JIRA writes; no public skill-ID rename without alias; no UI change` |
| **DONE WHEN** (2–5 measurable outcomes, each → KPI + evidence) | Goal verb → KPI derivation | `Preview is 480px under ReleaseSummaryPanel → KPI: ux.480px-preview / evidence: check-visual.sh + fixture HTML` |
| **HELPER PROMPTS** | Decompose scope into bounded role tasks with acceptance evidence | `Runtime Scout: map loader + tests, read-only, return migration evidence` |

The sponsor is not assumed to be a developer. Plan Mode must not ask the sponsor
to choose files, architecture, libraries, or commands. Helpers investigate those
decisions and return evidence; the orchestrator chooses within the approved
scope. Ask the sponsor one material product question per round, with a
recommended option. Feed the answer back through `prepareExecution({ answers })`
so it changes the contract's scope, constraints, and acceptance criteria.

Extraction reuses existing project knowledge — do **not** invent:

- **docs/decisions-active.md (history `DECISIONS.md`) D1/D3/D34/D40** — product-agnostic values, 5 connectors, gate field IDs via productService.
- **audience.md** — recipient roles (portfolio_mgr, tpm, rm, feat, etc.) → audience for PM/UX KPIs.
- **jiraFieldsConfig.json + productService.getCustomFields()** — gate dates are per-issue customfield_11067/35863/35864 (Q1 B), not Versions API. Do not invent field IDs.
- **teamBoardConfig.json** — product registry (NDB, Prism-Infra, NCN) → product scoping.
- **agent-pack/lighthouse/context/domain/** — gates, workflows, hygiene, deferrals, velocity briefs.
- **docs/ai-audit/LEARNINGS.md + docs/handoff.md (was `SESSION_MASTER_HANDOVER.md`) §Feedback** — verbatim corrections survive sessions; read when the task needs it to prevent repeat.

SCOPE base selection follows `weave.mdc` §0.2.1 (main → feature → bug vs main → new feature). If current branch holds another GOAL, Plan Mode asks the §0.2.1 disambiguation (one question) then creates worktree.

## 3. Ambiguity handling (delegate to semantic-ambiguity.mdc)

If the natural-language goal contains business terminology with multiple valid meanings **and** context does not resolve it, Plan Mode delegates to `semantic-ambiguity.mdc`:

- Only when material to outcome (wrong interpretation changes code/design/acceptance).
- Ask one concise A/B/C/D choice, never two rounds (one-shot.mdc).
- Preserve confirmed interpretation with context (e.g. "PG = Promotion Gate date per-issue customfield_35864 via productService D34 for ERA project, not Versions API releaseDate").
- Share same confirmed interpretation across PM/UX/arch/dev/QA (single source of truth in Goal KPI Card).

Do not invent Jira field IDs — discover via authorized read-only inspection (shared/src/services/productService, teamBoardConfig.json, jiraFieldsConfig).

## 4. Card persistence and checkpoint

Plan Mode writes the Goal KPI Card to **both** mirrors per weave.mdc § Resumption:

- `~/.opencode/plan/weave-<slug>.md` (primary token, git worktree branch + Status field)
- `docs/plans/weave-<slug>.md` (in-repo fallback for harness switches)

Slug is kebab-case ≤40 chars derived from goal noun (e.g. "improve email preview" → `weave-improve-email-preview`). Plan Mode then hands off to `weave.mdc` pipeline (Mock-first if new page → Dev → ... → Merge).

## 5. What Plan Mode does NOT do

- Does not hardcode product strings (D1) — use productService/registry for any product-specific value.
- Does not hardcode gate-specific logic (e.g. PG-only framework) — generalise via productService + domain briefs.
- Does not expose secrets (JIRA_PAT, NAI_API_KEY remain `${env:*}` in harness/mcp.json).
- Does not bypass D26 — gate moves via move_jira_dates remain HITL-queued, approver matrix RM+TPM (gate) / PM/Admin/TPM/RM (Confluence).
- Does not delegate implementation decisions to a non-developer sponsor — Loom and its helpers own investigation, execution, review, and evidence.
- Does not force-push or restructure repo.
