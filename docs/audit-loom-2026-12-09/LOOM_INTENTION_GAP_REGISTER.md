# LOOM — Intention Gap Register (source → status → gap → correction)

**Date:** 2026-12-09
**Statuses:** VERIFIED / IMPLEMENTED_UNVERIFIED / PARTIAL / DEFINED_ONLY / NOT_IMPLEMENTED / BROKEN / BLOCKED / SUPERSEDED
**Evidence rule:** VERIFIED requires observable proof (file, commit, logged pass). No prior assistant claim accepted without evidence.

## Gap catalogue

### G-01 Slack connector missing (D3 first-class connector)
- **Requirement:** D3 Five connectors: JIRA, Confluence, GitHub, Slack, Email — each one TS module in `shared/connectors/`, no parallel implementations.
- **Source trace:** DECISIONS.md D3 (2026-05-19 locked), ARCHITECTURE.md L1 table, AGENTS.md Five connectors.
- **Current:** `shared/connectors/slackConnector.ts` absent (shell ls confirmed). tpm-specialist D18 "audit Slack for untracked dependencies" has no transport.
- **Status:** NOT_IMPLEMENTED
- **Impact:** TPM dependency-audit workflow cannot read Slack pings; team-ask pending-response detection limited to JIRA comments (D24 correct but incomplete vs original D18 "read Slack pings").
- **Correction (minimum):** Keep deferred intentionally — ARCHITECTURE.md already says "Slack deferred until a real caller exists. Do not add an unused client." Change: add `slackConnector.ts` stub throwing `NOT_IMPLEMENTED: Slack connector pending caller — see ARCHITECTURE.md L1` and link from D18 implementation note, so callers fail loudly instead of silently lacking.
- **Priority:** P3 (intentionally deferred, not blocking current weaves).

### G-02 Release Gates Checklist not data-driven (D20)
- **Requirement:** D20 Release Gates Checklist: static Confluence checklist → data-driven UI in delivery-ops writing back to JIRA (gate completion → RAG roll-up).
- **Source trace:** DECISIONS.md D20 (2026-05-19), ARCHITECTURE.md Phase F.
- **Current:** Python `apps/tpm-confluence-tools/` remains (Streamlit bulk pages, templates); no React rewrite; no JIRA write-back; consolidation tracker #12 pending.
- **Status:** NOT_IMPLEMENTED
- **Impact:** RM/TPM gates still tracked in Confluence manually; RAG roll-up disconnected.
- **Correction (minimum):** Phase F is large (new page + service + JIRA custom fields) — do NOT attempt as fix now. Record as Remediation R-Portal (target architecture) and keep tracker accurate.
- **Priority:** P2 (product debt, not Loom execution gap — Loom is the builder that will ship it, but gap is owned by product).

### G-03 Date Mover has no React form (D30 product surface)
- **Requirement:** D30 Move gate date requires reason + Confluence audit + rollback on failure; RM/TPM gated.
- **Source trace:** DECISIONS.md D30 (2026-05-19), ARCHITECTURE.md Phase G.
- **Current:** Backend wired (`dateMoverService.ts`, `confluenceConnector.appendStructuredRow`, `/api/date-mover/move-gate-date` with mandatory reason). MCP `moveJiraDates` adapter exists. **No React form** — client_form_optional deferred.
- **Status:** PARTIAL (service+mcp wired, UI not wired)
- **Impact:** RM must move dates in JIRA directly (bypassing mandatory reason + audit); audit trail incomplete.
- **Correction (minimum):** Add minimal React gate-date picker under `domains/planning/DateMover` that POSTs to existing route — 1-page weave, reuses existing service+route+connector. See Remediation backlog R03.
- **Priority:** P1 (short weave, closes D30 loop, enables audit).

### G-04 Product `mutate` always blocked (D26 not coded, D42 HITL)
- **Requirement:** D26 Action-level authorization (who may execute after HITL approval) locked 2026-10-05; D42 Wave 4 HITL inbox + provenance + memory.
- **Source trace:** DECISIONS.md D26/D42, shared/src/agentRuntime/{hitl.ts, provenance.ts, memoryStore.ts, loop.ts:executeTool returns blocked_d26}.
- **Current:** `FileHitlInbox` + `FileProvenanceLog` + `FileMemoryStore` implemented (`AGENT_RUNTIME_DIR/.cache/agent-runtime`); `loop.ts:executeTool` on mutate → enqueue → `blocked_d26` — Approve records intent but never executes (D42 banner). No role gate coded.
- **Status:** PARTIAL (inbox+provenance live, execution gate not coded)
- **Impact:** Agent-invoked `moveJiraDates`/`createConfluencePage` appear to work but always return blocked; RM Date Mover via agent is non-functional.
- **Correction (minimum):** Implement D26 role filter in `hitl.ts:decide()` (RM/TPM may execute gate-date moves per D30; Portfolio Manager/Admin may approve Confluence writes) — small TS change, not a rewrite. Until then, document "mutate is approval-only" in Lighthouse pack adapters.
- **Priority:** P1 (Lighthouse feature blocked, not Loom builder — but loom must not claim agent can move dates).

### G-05 No browser validation / rendered interface inspection (audit §7)
- **Requirement:** Loom testing must include browser-based validation, rendered interface inspected, screenshots captured (audit §7 bullet list).
- **Source trace:** `weave.mdc` QA stage, `weave-continuous-improvement.mdc` §2 (URL+screenshot+question checkpoints), audit §7 required checks.
- **Current:** Checks: `check-compile.sh`, `check-no-localhost.js`, `check-product-agnostic.js`, `check-mcp-bins-unique.js`, `check-api-data.sh`, `docs-verify.sh`, jest/node:test. No Playwright/browser harness; screenshots manual.
- **Status:** PARTIAL (non-browser validation exists, browser absent)
- **Impact:** CSS/layout regressions (dense email 480px preview placement, KPI collapse, header pills) caught by human QA, not gates.
- **Correction (minimum):** Do not mandate Playwright for every weave. Do enforce the 3 existing manual checkpoint pauses (after layout/interactions/before Merge) as REQUIRED (weave.mdc already says pause — make QA stage FAIL if checkpoint screenshots not attached to journal). Add optional `scripts/loom/checks/screenshot.sh` Playwright helper for page weaves (flag-gated).
- **Priority:** P2.

### G-06 Failed work not auto-reopened (audit §5)
- **Requirement:** Loom must decide if failed work is automatically reopened and corrected (audit §5).
- **Source trace:** `weave.mdc` Fix stage "Fix → Merge → hand back; loop until KPIs MET or explicitly waived", `EXECUTION_PROMPT.md` "Outstanding Defects to Fix (must all be closed)".
- **Current:** Pipeline has Fix loop but no auto-reopen after Merge: failed tests post-merge (e.g. NDB-3.0 timeout after merge) require user-reported feedback → new weave (feedback skill `loom/skills/feedback` just landed `b7f01b7`). No daemon.
- **Status:** PARTIAL (fix loop pre-merge works; post-merge auto-reopen does not)
- **Impact:** Regressions (NDB-3.0 31-line AI timeout) only caught if user re-pings; no autonomous correction.
- **Correction (minimum):** Keep human-in-loop for post-merge; use `tools.automation.create` (OpenCode) to schedule periodic `check-api-data.sh` + `check-compile` — on fail, open a `fix/*` branch automatically and notify user (not auto-merge). Document as optional target (not mandatory for audit close).
- **Priority:** P3 (enhancement, not breakage — current Fix loop already handles pre-merge failures).

### G-07 Context exhaustion detection absent (audit §13)
- **Requirement:** Loom must detect/anticipate context exhaustion, checkpoint, and resume via fresh session/subagent (audit §13).
- **Source trace:** Audit §13 Context management; `loom.md` promises plan file before pipeline, `weave.mdc` Stage 0 worktree isolation, audit "If context exhaustion approaches, persist progress and continue through fresh supported session or subagent."
- **Current:** Checkpoint = plan file + worktree + LEARNINGS patch + git commits. No exhaustion metric; no auto-split into subagents; resumption manual (read plan + git status). Bounded batches used in this audit (subagent pattern), but not in Loom runtime.
- **Status:** PARTIAL (checkpoint exists, auto-detect+resume does not)
- **Impact:** Very large weaves (quality-loop full UI: 20+ files) may hit model limits mid-pipeline; recovery requires user to re-invoke with plan slug.
- **Correction (minimum):** Document continuation convention: `~/.opencode/plan/weave-<slug>.md` is the resumption token — exact instruction: "If context approaches limit, commit current worktree, update plan Status, and re-invoke `weave <slug> resume` to continue from Fix stage." No code needed; add to `agent-pack/loom/context/architecture.md` + `weave.mdc` § Resumption.
- **Priority:** P2 (reliability for long weaves).

### G-08 Prompt canonical vs JS mirror sync risk (recurring mistake, LEARNINGS)
- **Requirement:** Canonical prompts live in `agent-pack/lighthouse/prompts/production/*.md` (per `ai-config-sync.mdc`, `ai-ticket-key-integrity.mdc`); `server/services/naiService.js` constants must stay in sync.
- **Source trace:** `ai-config-sync.mdc` "Files that must stay in sync" table; `ai-ticket-key-integrity.mdc` "System prompt must contain TICKET KEY INTEGRITY block"; feedback "Prompt Skew" defect in EXECUTION_PROMPT.md D2.
- **Current:** `release-health-briefing.md` canonical + `naiService.js:RELEASE_SUMMARY_SYSTEM_PROMPT` mirror hardened in feat/dense-release-email (added NEVER rule on same line, human date header, MAX_BUCKET_LINES=8). `prompt-sync.json` inSync true synthetically.
- **Status:** PARTIAL (now fixed forward, but no CI guard ensures future sync)
- **Impact:** Prompt skew caused "Every [KEY] has its summary" failure (NDB-3.0 7-Day ticket-only lines) and human-date regression.
- **Correction (minimum):** Add CI grep `check-prompt-sync.sh` (grep "NEVER output [KEY] without its summary on same line" in both files, fail if count==0; diff canonical vs JS normalized) — already proposed in EXECUTION_PROMPT §Outstanding Work follow-up.
- **Priority:** P1 (prevents recurrence of user-visible defects).

### G-09 Umbrella manifest shim overdue removal (D45)
- **Requirement:** D45 npm scope `@portfolio-delivery-ops`; `agent-pack/manifest.json` is deprecated shim proxying to lighthouse for one release then removed.
- **Source trace:** `agent-pack/manifest.json` header: "DEPRECATED: use agent-pack/lighthouse/manifest.json".
- **Current:** Shim still present; `shared/src/agentPack/loadAgentPack.ts:resolvePackPath` has backward-compat shim (`product/lighthouse/` → `lighthouse/`).
- **Status:** SUPERSEDED (shim, not functional breakage)
- **Impact:** None today; but new contributors may edit umbrella instead of per-tenancy manifest.
- **Correction (minimum):** Remove shim after one more release branch merges; update `loadAgentPack` to warn on umbrella use. Document in Remediation backlog R13.
- **Priority:** P3.

### G-10 No harness portability smoke (Harness audit §8)
- **Requirement:** Loom must preserve knowledge and execution state across harnesses; minimum common operating contract + harness adapters (audit §8, D38).
- **Source trace:** D38 "Agent pack is portable; Cursor is one adapter", `agent-pack/harness/{cursor,claude,codex,opencode}.json` + `install.sh`, `agent-pack/lighthouse/adapters/*.md`.
- **Current:** Adapters exist; loadAgentPack works on all 4; MCP bins unique; fixed ports respected. No harness-smoke test; Claude sandbox not verified; Cursor-only rules may diverge.
- **Status:** PARTIAL
- **Impact:** Switching harness mid-weave loses chat history (only git+plan survive) — by design but undocumented; automation scheduling (OpenCode `automation.create` for D14/D17 cron) not wired.
- **Correction (minimum):** Add `scripts/loom/harness/smoke-harness.sh` (loads both packs, checks mcp bins unique, verifies port contracts) + doc `agent-pack/lighthouse/adapters/future-host.md` §6 already covers HONOR toolClass mutate HITL — keep. Wire one automation example (weekly status opt-in cron) as opt-in proof.
- **Priority:** P2.

### G-11 Release Gates Checklist Phase F still Python (ARCHITECTURE phases E/F)
- **Requirement:** Streamlit → React rewrite of tpm-confluence-tools + Release Gates Checklist (D20) — Phase F.
- **Source trace:** AGENTS.md Phase plan, ARCHITECTURE.md Migration strategy, `apps/tpm-confluence-tools/` dir.
- **Current:** Python/Streamlit still present; not ported; no React equivalent; tracker #12 pending.
- **Status:** NOT_IMPLEMENTED
- **Impact:** RM/TPM gate tracking still manual; not a Loom execution failure (Loom is builder, not product operator) — but intended Loom capability to ship this is unproven at scale.
- **Correction (minimum):** None this audit — record as product backlog, not Loom remediation. Loom's capability is weaves; product feature backlog is separate (THEMES_ROADMAP.md).

### G-12 Historical sessions not auto-recovered (audit §2)
- **Requirement:** Recover all accessible historical conversations/sessions from Cursor/Claude/OpenCode using supported local mechanisms, bounded batches.
- **Source trace:** Audit §2 Discover historical ecosystems, Coverage register.
- **Current:** `docs/ai-audit/LEARNINGS.md` synthesized 590 sessions (523 main + 67 worktrees) into 36 durable entries, then deleted ephemeral journals (learn-then-delete). Raw transcripts in `~/.cursor/projects`, `~/.claude/projects`, `~/.opencode/` not in repo — inaccessible per LOOM_INTENTION.md coverage register.
- **Status:** PARTIAL (manual bounded-batch recovery completed and durably recorded; continuous auto-recovery not implemented)
- **Impact:** Feedback not auto-ingested — requires feedback skill invocation (`loom/skills/feedback/SKILL.md` b7f01b7).
- **Correction (minimum):** Keep ephemeral audit pattern — do not build transcript importer; feedback skill is the ingestion point. Document in target architecture.
- **Priority:** P3.

## Summary counts

| Status | Count |
|---|---|
| VERIFIED (no gap) | 8 (LR-02/-03/-04/-06-partial-clarified/-07/-08/-10/-12/-20) |
| PARTIAL (gap + correction prescribed) | 9 (G-03/-04/-05/-06/-07/-08/-10/-12, LR-01) |
| NOT_IMPLEMENTED (intentionally deferred, no immediate correction) | 3 (G-01/-02/-11) |
| SUPERSEDED | 1 (G-09) |

No gap is silently resolved — conflicting requirements (D38 pack portable vs .cursor builder-only rules) maintained explicitly per audit §2 instruction.
