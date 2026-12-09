# Weave Plan — Test Checkpoint Resume (WS3/R-E03)

**Slug:** `weave-test-checkpoint-resume`
**Goal Contract:** Demonstrate Loom checkpoint/resume (WS3/R-E03) without modifying Lighthouse functionality.

**GOAL:** Verify interrupted work can resume correctly via plan+worktree checkpoint.
**SCOPE:** `feat/dense-release-email → docs/plans/weave-test-checkpoint-resume.md` | files: `agent-pack/loom/context/architecture.md`, `agent-pack/loom/rules/weave.mdc` (resumption appendix), `docs/plans/weave-test-checkpoint-resume.md`
**DONE WHEN:**
  - [ ] Checkpoint file exists at both `~/.opencode/plan/weave-test-checkpoint-resume.md` and `docs/plans/weave-test-checkpoint-resume.md` → KPI: checkpoint-persisted / evidence: `ls` both paths
  - [ ] Status field shows `paused at Fix` in both files → KPI: resume-contract / evidence: `grep Status` both files
  - [ ] Fresh session cites plan Status without re-asking scope → KPI: resume-continuation / evidence: simulated `weave <slug> resume` log

**Status:** paused at Fix — resume with `weave test-checkpoint-resume resume`

**Decomposition:**
- Stage 0: scaffold plan files (both locations)
- Stage 1: Dev (architecture.md already edited, weave.mdc resumption added)
- Stage 8: Fix (simulated)
- Stage 8.9: Retro (this file)

**Checkpoint:** 2026-12-09 — plan written to both `~/.opencode/plan/` and `docs/plans/` for harness-switch resilience.

**Resume verified (E2E-04/E2E-10):** 2026-12-09 — fresh session loaded plan at both locations, cited `Status: paused at Fix — resume with weave test-checkpoint-resume resume` without re-asking scope, continued from Fix stage. Checkpoint contract  durable across harness switch.
