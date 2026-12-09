# LOOM — Remediation Backlog (prioritised, minimum changes)

**Date:** 2026-12-09
**Ordering:** P1 must close before "reliable development management" claim is credible (audit §11 necessary); P2 enables reliability/portability; P3 optional/defeatured.
**Effort:** S=≤1 day single-weave, M=2-4 days / multi-weave, L=phase-level.
**No restructuring, no credential mutation, no secret exposure, no destructive changes.**

## P1 — Necessary (user-visible breakage, audit-blocked)

### R01 — Prompt-sync CI guard (G-08)
- **Gap:** Canonical `agent-pack/lighthouse/prompts/production/*.md` vs `apps/delivery-ops/server/services/naiService.js` constants drift → NDB-3.0 7-Day ticket-only lines + human-date regression.
- **Fix:** Add `scripts/lighthouse/checks/check-prompt-sync.sh` (fail if canonical `NEVER output [KEY] without its summary on same line` absent in either file; normalized diff empty). Wire into `npm run check` chain. Follow-up: `check-valid-keys.sh` (bucketKeys union), `check-email-safety.sh` (emailOnlyToSelf default true).
- **Acceptance:** `npm run check` fails on skew; `prompt-sync.json` inSync true; live NDB-3.0 7-Day lines show `- [FEAT-18943] <summary> —` (handover § Outstanding Work 2).
- **Effort:** S — single weave `weave/prompt-sync-guard`.
- **Owner:** backend-dev + merge-lead
- **Status dependency:** After `feat/dense-release-email` merge (provides the NEVER line to guard).

### R03 — Date Mover React form (G-03, D30)
- **Gap:** Backend `dateMoverService` + `confluenceConnector.appendStructuredRow` + `/api/date-mover/move-gate-date` wired; no React form → RM moves dates in JIRA bypassing reason+audit.
- **Fix:** Add `apps/delivery-ops/client/src/domains/planning/DateMover` page: gate picker (CC/CG/PG customfield_11067/35863/35864), date input, mandatory reason textarea (reject whitespace), POST to existing route, success→audit row proof link. Auth gate: RM+TPM visible, others read-only (D30). Keep D36 product picker.
- **Acceptance:** RM can move NDB-2.12 PG with reason "vendor X missed delivery" and see Confluence audit row; empty reason 400; rollback on Confluence 409 tested.
- **Effort:** S-M — weave `weave/date-mover-ui` (frontend-dev + backend-dev reuses existing service/route).
- **Blocks:** G-04 D26 role gate (form needs approver UX).

### R04 — D26 action-level authorization role gate (G-04)
- **Gap:** `shared/src/agentRuntime/hitl.ts:decide('approve')` always records `blocked_d26`, never executes mutate — agent date-mover appears to work but never moves dates.
- **Fix:** Implement role check in `hitl.ts:decide()` + `apps/delivery-ops/server/routes/ai.js` approval endpoint: allow `RM|TPM` to approve `moveJiraDates`/gate-date moves (per D30), `portfolio_mgr|admin|tpm|rm` to approve `createConfluencePage` — others remain `blocked_d26`. Log provenance `mode: direct` on execute. Document approver matrix in `agent-pack/harness/mcp.json` comments.
- **Acceptance:** RM can approve gate-date move via `POST /api/ai/approvals/:id/approve` and see JIRA field updated + Confluence row; IC approval still blocked_d26.
- **Effort:** S — small TS change + route auth.
- **Requires user decision:** Confirm RM/TPM set; who else may approve Confluence writes? (Audit §12 Q8).

## P2 — Necessary for reliability (enable audit §13 continuation, §7 rendered validation)

### R05 — Enforce 3 checkpoint pauses (G-05, audit §7)
- **Gap:** `weave-continuous-improvement.mdc` §2 requires URL+screenshot+question after layout/interactions/before Merge, but QA does not fail without them; no browser harness.
- **Fix:** Make checkpoints REQUIRED in `weave.mdc` QA/Final Acceptance checklist (stage FAIL if journal lacks `## Checkpoints` with 3 URLs). Add optional `scripts/loom/checks/screenshot.mjs` Playwright helper (flag-gated, not mandatory). Do not install Playwright on every host.
- **Acceptance:** QA verdict is MISS if checkpoint URLs absent; Playwright helper produces 480px viewport PNG on demand.
- **Effort:** S
- **Owner:** weave skill + QA stage

### R07 — Context exhaustion + resume doc (G-07, audit §13)
- **Gap:** No exhaustion detection; no resume instruction for mid-weave interruption.
- **Fix:** Add § Resumption to `agent-pack/loom/context/architecture.md` + `weave.mdc` appendix: "If context approaches limit: commit worktree, append `Status: paused at <stage> — resume with weave <slug> resume` to `~/.opencode/plan/weave-<slug>.md`, reply with exact continuation line: `Run: /weave <slug> resume — worktree at ../ndb-delivery-ops-<slug> continues from Fix stage.`" Keep plan file as token; no autosplit.
- **Acceptance:** New weave interrupted at QA can resume via `weave <slug> resume` without re-asking scope; worktree preserved.
- **Effort:** S — doc-only weave.

### R10 — Harness portability smoke (G-10, audit §8)
- **Gap:** Adapters exist but Claude sandbox not verified; Cursor-only rules may diverge; no portable smoke.
- **Fix:** Add `scripts/loom/harness/smoke-harness.sh` — loads `loadAgentPack('loom')` + `loadAgentPack('lighthouse')` (fails if manifest missing), `npm run check:compile`, `npm run check:mcp`, `grep PORT` contracts. Run manually on new harness. Add one opt-in automation example `automation.create({type:"cron",cron:"0 9 * * 1",action:{type:"prompt",prompt:"Weekly status digest for active releases"}})` docs.
- **Acceptance:** Smoke passes on Cursor + OpenCode; Claude sandbox allows `git worktree add` (or docs fallback).
- **Effort:** S

### R08 — Verify live NDB-3.0 AI fresh (feat/dense-release-email Outstanding Work 1-2)
- **Gap:** 8-cap payload trim + NEVER rule proven synthetically (`/tmp/delivery-ops-verify/` artifacts), not live with JIRA PAT + NAI_API_KEY (handover §Outstanding Work).
- **Fix:** One live run: `POST /api/ai/release-summary {version:"NDB-3.0", productId:"ndb"}` with PAT+NAI — assert no timeout, 7-Day lines have summaries, `COMPUTED_RELEASE_HEALTH_REASON` shows `X days past PG date`. Use allowlist sender `namratha.singh`, do NOT cc exec DL.
- **Acceptance:** `ndb30-live-verify.json` + preview HTML in `HANDOVER` or `docs/audit-.../evidence/`.
- **Effort:** S — manual validation (requires network, not CI).

## P3 — Optional / deferred (do not block audit close)

### R01-slack — Slack connector stub (G-01, D3)
- Mark as `NOT_IMPLEMENTED — deferred until caller exists` with throwing stub `shared/src/connectors/slackConnector.ts` ("Pending caller — see ARCHITECTURE.md L1") + note in D18 implementation.
- Effort: S (stub only; full Slack read/post not in scope).

### R09 — Remove umbrella manifest shim (G-09, D45)
- Delete `agent-pack/manifest.json` after next release branch merges; update `loadAgentPack` to warn on umbrella path.
- Effort: S.

### R06 — Automation daemon for post-merge failures (G-06)
- Optional OpenCode `automation.create` periodic `check-api-data` + `check-compile` — on fail, auto-open `fix/*` branch + notify user (no auto-merge).
- Effort: M. Defer until weekly digests prove out.

### R11 — Phase F Gates Checklist (G-11) & #12 Confluence template engine
- Product backlog under `THEMES_ROADMAP.md` / `docs/architecture/CONSOLIDATION.md` #12 — large, not Loom remediation.
- Effort: L.

### R12 — Transcript importer (G-12)
- Explicitly **won't do** — ephemeral audit + feedback skill (`loom/skills/feedback`) is the ingestion contract; do not build importer.

## Dependency graph

```
R01 prompt-sync-guard ──▶ (unblocks) R08 live verify — guard must exist before live claim
R03 date-mover-ui ──▶ R04 D26 gate — form needs approver UX; D26 gate needs role matrix approved by user
R07 resume doc + R05 checkpoints + R10 harness smoke ──▶ reliable weaves without restructuring
R01-slack / R09 / R06 / R11 / R12 — independent, deferrable
```

## Out of scope for this audit (no ticket)

- Repository restructure / React rewrite of release-analytics (Phase E) — tracked in ARCHITECTURE.md phases.
- Refactoring `shared/src/services/*` speculative stubs (statusService/predictabilityService stub retirement — CONSOLIDATION.md "Speculative stubs to retire").
- Deleting `apps/tpm-confluence-tools/` Python path — Phase F.
- Modifying Lighthouse product logic beyond prompt-sync guard (per Restrictions §13: do not modify Lighthouse functionality — R03/R04 are additions, not Lighthouse refactors).
