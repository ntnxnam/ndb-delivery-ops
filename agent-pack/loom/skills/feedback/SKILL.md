---
name: feedback
description: Explicit session feedback loop — user triggers learning extraction from any chat (even read-only Q&A) into durable weave improvement (LEARNINGS.md + rules/skills/context). Ensures every session feeds back.
aliases: [learn, feedback-weave, learn-from-session, session-feedback]
---

# Feedback — Explicit Session → Weave Learning

> **Trigger:** user explicitly says `feedback` / `/feedback` / `learn` / `feedback weave` / `learn from this session` (any phrasing with `feedback`/`learn` + `weave`/`session`). No auto-trigger — user owns it. Loom never silently learns without `go`.

## When to use

- Pure Q&A / read-only investigation with no code change — `weave.mdc` stage 8.5/8.9 never ran, but chat contains a decision, correction, or anti-pattern worth keeping.
- Any session where user says "that was wrong, don't repeat it" / "remember this" — even mid-weave.
- Retro supplement: weave already shipped, but extra chat after merge surfaced a lesson.

Do **not** use to replace `weave.mdc` §8.5/§8.9 — weaves already `learn → incorporate → delete` mandatorily. This skill is the escape hatch for non-weave sessions.

## Inputs

- Full session transcript (this chat) — no file scaffold needed via `new-entry.sh`.
- Optional hint: user may add scope e.g. `feedback: jql` — focus extraction on that category.

## Procedure (5 steps, runs in current worktree)

### 1. Collect
Copy the session's key turns: user asks, agent decisions, corrections, user re-steers. Keep verbatim quotes for `Prompt` field; do not invent.

### 2. Extract
Produce two buckets (same as `ai-audit-docs.mdc` §3:5/6):

| Bucket | What to capture | Example |
|--------|-----------------|---------|
| **Decisions & Alternatives Considered** | `why this approach, what was rejected` — one line per decision | `Chose ephemeral journals over permanent — rejected centralized bundle (violates D1)` |
| **Mistakes & Corrections** | `what went wrong, how fixed, prevention` — cross-page if applicable | `ChipInput only on Enter — missed blur — fix onBlur auto-add + helper text` |

If `No mistakes this session` — still log one decision `none — why` (per `ai-audit-docs.mdc` §7 invariant `always create decision logs`).

### 3. Classify → patch target
For each extracted bullet, pick the durable home (do not duplicate across pack):

| Lesson type | Home | Check before patching |
|-------------|------|-----------------------|
| Cross-page anti-pattern (repeats across pages/weaves) | `docs/ai-audit/LEARNINGS.md` + enforcing `agent-pack/loom/rules/*.mdc` | `grep -c` shows not already there |
| Process / pipeline gap | `agent-pack/loom/rules/weave.mdc` or `weave-continuous-improvement.mdc` | `weave.mdc` Learnings history frozen at 2026-11-25 — new goes to this skill's doc or `weave-continuous-improvement.mdc` |
| Pattern / contract (UI, drill-down, story-loop) | `agent-pack/loom/context/*.md` | Check `story-loop-pattern.md` / `entity-drilldown-contract.md` |
| Check / guard that can be linted | `scripts/loom/checks/*.sh` / `check-*.js` | Add `grep`/`tsc` gate |
| Skill mandate (when to invoke `review`/`exec`/`feedback`) | `agent-pack/loom/skills/*/SKILL.md` | This file for feedback flow |

### 4. Incorporate (R-E02 durable feedback — every substantive correction survives session/harness)
- Patch the target file(s) with one concrete bullet/guard/example — no essay, no defensive copy.
- Keep patches product-agnostic per `product-agnostic.mdc` D1.
- **Handover append (mandatory for every user correction, irrespective of this skill's explicit-trigger):** For each substantive user correction (bug report, re-steer, "don't do X again"), append one verbatim line to `SESSION_MASTER_HANDOVER.md` §Feedback and to `docs/audit-loom-2026-12-09/LOOM_FEEDBACK_REGISTER.md` (create if missing) with unique ID `FB-YYYY-MM-DD-##`, original wording or faithful source reference, applicable page/component or Loom capability, required change, acceptance, implementation/validation status, evidence path, and supersession link where applicable. The orchestrator (weave.mdc Retro) does this even when this skill is not triggered — every session's corrections must be durable via handover + register, not only via LEARNINGS. Handover survives session closure, context compaction, and harness changes (R-E02).
- Run `node scripts/loom/ai-audit/rebuild-indexes.js` if `LEARNINGS.md` touched (regenerates `docs/ai-audit/INDEX.md` + `timeline.md`); run `bash scripts/lighthouse/docs/docs-verify.sh` — must `PASS`.

### 5. Commit & report
- Commit as `docs(feedback): <one-line lesson> — from session <date> feedback`.
- Never `git rm` anything — this skill has no ephemeral journal; it only adds durable learning.
- Report back: `LEARNINGS.md +<n>` or `rules/<file>.mdc +<n> bullet` — one line per patch, no stage dump. Ask `ok to push` if not already on `main`.

## Output contract

Every invocation returns:

```
FEEDBACK VERDICT:
  - [LEARNED|NONE] decisions: <n> patched to <file>:<line>
  - [LEARNED|NONE] mistakes: <n> patched to LEARNINGS.md#<anchor>
  - [NONE] already-codified: <n> skipped (already in pack)
  SCORE: <learned+skipped>/<extracted>
  PATCHES: <file list + one-line why>
```

`LEARNED` = net new durable bullet added. `NONE` with `SCORE 0/0` is valid — reply `No new durable lesson this session — already codified in <file>`.

## Hard rules

- Never learn without explicit user trigger containing `feedback` or `learn` — no silent auto-learn.
- Never duplicate a bullet already in `LEARNINGS.md` / `weave.mdc` frozen history / `rules/*.mdc` — dedupe via `grep`.
- Never invent a lesson before verifying `docs-verify PASS` — broken link = `MISS`.
- Never treat per-page `ai-audit-docs/` as home — those are ephemeral per `ai-audit-docs.mdc` §7; feedback always goes to pack durable files.

## See also

- `agent-pack/loom/rules/ai-audit-docs.mdc` §7 `Learn → Incorporate → Delete — Decision Log + Weave Improvement`
- `agent-pack/loom/rules/weave-continuous-improvement.mdc` §3 `Stage 8.9 — Weave Retro + Decision Log` (invariant `always create decision logs and keep improving weave`)
- `agent-pack/loom/rules/weave.mdc` §8.5/§8.9 — mandatory weave path; this skill is the explicit non-weave path
