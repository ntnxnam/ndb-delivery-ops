---
name: weave
description: Weave orchestrator — invoked by Loom thinker with a locked Goal Contract; executes full stack weave (scaffold → review → QA → UX → Final Acceptance → merge). QA owns UX acceptance at the end. Includes link integrity gate (no broken/DOA links).
aliases: [multi-agent-delivery-pipeline]
---

# Weave — Orchestrator (invoked by Loom)

Invoked by **Loom** (thinker) with a locked Goal Contract + Decomposition Memo. Produce/confirm plan file in `/Users/namratha.singh/.opencode/plan/weave-<slug>.md`, then execute the delivery pipeline via `agent-pack/loom/rules/weave.mdc` (Mock-first gate for new pages → Dev → Impact Scout → Compile Gate → Review → QA → UX → PM → Exec → JIRA → Fix → Doc → Final Acceptance → API Data Gate → Weave Retro → Merge), where **Mock-first (0.5)** requires a clickable mock + user approval before Dev for new pages and **Final Acceptance (8.6) is QA owning UX acceptance at the end** to catch post-Fix regressions. New flow pages follow the **story-loop pattern** (`agent-pack/loom/context/story-loop-pattern.md`) and **entity drill-down contract** (`agent-pack/loom/context/entity-drilldown-contract.md`).

## Compile gate — zero compile-time errors (stage 1.7, re-checked at 8.6 and before Merge)

Every weave that touches code **must** pass a compile gate before Merge — no broken types or syntax ship:

- **Developer must run** `bash scripts/loom/checks/check-compile.sh` (aka `npm run check:compile`) locally before requesting review. This runs `tsc --noEmit` for `shared`, `mcp/lighthouse`, `mcp/loom` plus a `node --check` canary for `server/index.js`.
- **QA must verify** the gate output — `check:compile PASS` is required for the `compile-gate` KPI to be MET. Any `TSxxxx` error is a **Blocking MISS**.
- **Fix must re-run** the gate when it touches any `.ts`/`.js` file; **Final Acceptance (8.6)** re-runs it to catch post-Fix regressions.
- **Merge is blocked** until the gate is green on the final commit. `compile-gate` is never waivable — fix the type.
- Client is JS/JSX today (no `tsconfig.json`); heavy `react-scripts build` is only run when client bundling is in scope (QA decides). If a client `tsconfig.json` appears, the gate typechecks it too.

## Link integrity gate (applies to Loom and Lighthouse — including lighthouse docs)

Every weave must pass a broken-link check before Merge — no dead-on-arrival hyperlinks reach the user (Loom app code, Lighthouse app code, and `docs/` are all in scope):

- **QA must run** `bash scripts/lighthouse/docs/docs-verify.sh` (stale paths + hub + required guides) and `node scripts/lighthouse/docs/docs-build.js` when any `docs/`, `client/src`, `apps/delivery-ops/client/src`, `apps/delivery-ops/server/`, or `agent-pack/lighthouse/` link is added/changed. Broken internal links (`href` to non-existent file, markdown `[text](path)` to missing doc, `/docs/` routes not served by `server/index.js:docsRoot` or `client/src/setupProxy.js`) block the stage — this includes Lighthouse user/admin/tech guides, API/page specs, and release-notes/known-issues docs.
- **Dev must** use relative `/docs/` links (never `http://localhost:8001`), and add new docs pages to `docs/index.html` nav when creating them.
- **User should not find broken links** — QA verdict is `MISS` if `docs-verify` warns on a link introduced by this weave (Loom or Lighthouse).

## AI Audit gate (stage 8.5 — Doc sign-off) — ephemeral: learn → incorporate → delete

Every weave that touches a page **must** create a temporary audit note, then delete it after incorporation (per `ai-audit-docs.mdc` §7):

- Look up affected page(s) in `apps/delivery-ops/server/config/aiAudit.config.json` → `pages.<Page>.auditPath`
- Scaffold one journal file via `scripts/loom/ai-audit/new-entry.sh --page <Page> --slug <kebab> --weave <slug>` — naming `YYYY-MM-DD__kebab-slug__weave-<slug>.md` per `ai-audit-docs.mdc`
- Fill all required sections: Prompt verbatim, GOAL/DONE WHEN, AI Config Snapshot, Changes, Decisions, **Mistakes & Corrections**, Verification, Links, Config Delta
- **Learn → Incorporate:** extract mistakes/decisions not yet codified → patch relevant `agent-pack/loom/rules/*.mdc` / `skills/*/SKILL.md` / `context/*.md` / `scripts/loom/checks/*` with durable lesson; if cross-page also append to `docs/ai-audit/LEARNINGS.md`
- **Delete:** `git rm` the journal file(s) created in this weave, then regenerate per-folder `INDEX.md` + `docs/ai-audit/timeline.md` via `node scripts/loom/ai-audit/rebuild-indexes.js` (or `npm run docs:build`)
- Infra/config-only weaves (no page touched) mark AI Audit as N/A with reason — no journal needed

Doc gate MISS if: audit folder missing for a touched page, journal not scaffolded before incorporation, durable lesson not patched when a mistake was identified, per-folder `INDEX.md`/timeline stale, or `LEARNINGS.md` not updated when cross-page. Keeping the journal to `main` is also a MISS — journals are ephemeral.

Before starting a weave, read `docs/ai-audit/LEARNINGS.md` for anti-patterns relevant to the pages in scope (per-page journals may already be deleted).

## Mock-first gate (new pages — stage 0.5)

Before Stage 1 Dev for any **new page** (new route in `routeConfig.js`), produce a **clickable mock** (canvas / static HTML prototype) and get **user approval** (`go`/`approve`/`lgtm`). See `agent-pack/loom/rules/weave-continuous-improvement.mdc` §1. Waiver: `WAIVED: mock-first — "<user quote>"`.

## User UI checkpoints

Pause at three milestones and send URL + screenshot + question — see `weave-continuous-improvement.mdc` §2: after layout, after interactions, before Merge.

## Weave Retro (stage 8.9)

After Final Acceptance + API Data Gate, write **what slowed us** (one paragraph in weave plan) and ship **≥1 concrete improvement** (rule/context/check/doc) or `none — <reason>`. Empty retro blocks Merge. See `weave-continuous-improvement.mdc` §3. Cross-page learnings → `docs/ai-audit/LEARNINGS.md`, not new sections in `weave.mdc`.

## Story-loop pattern and drill-down contract

New flow/quality pages use `agent-pack/loom/context/story-loop-pattern.md` (header pills → story → loop hero → inline drill → trend+cohorts → scorecard) and `agent-pack/loom/context/entity-drilldown-contract.md` (three ways in one URL param, re-scope rule). UX stage checks these.

## Embed fallback

Any third-party iframe (Salesforce etc.) ships with fallback link + manual-entry path; QA tests blocked case. See `weave-continuous-improvement.mdc` §4.

Use `agent-pack/loom/skills/review` for stage 2 and `agent-pack/loom/skills/exec` for stage 6.
