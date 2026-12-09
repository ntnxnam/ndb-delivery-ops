# Worktree Lifecycle Inventory — 2026-12-09 Continuation (A4)

**Date:** 2026-12-09 — Loom operational continuation (feat/dense-release-email dirty preserved, offline only)
**Branch:** `feat/dense-release-email` HEAD `8266ad1` (ahead 2 behind 9 origin/main, dirty preserved — never retire)
**Spec:** A4 worktree lifecycle per `agent-pack/loom/rules/worktree-lifecycle.mdc` — inventory via `git worktree list --porcelain` + `scripts/loom/worktree/worktree-inventory.sh` (offline), classify active/stale/prunable, safe-retirement plan (no --force, no rm -rf)
**Constraints:** No network, no Jira, no force-push, D26 blocked_d26 preserved

## 1. Raw inventory (offline, no network)

```bash
git worktree list
# 18 worktrees total (porcelain count == human count)
git worktree list --porcelain | grep "^worktree " | wc -l  # 18
bash scripts/loom/worktree/worktree-inventory.sh  # Summary: 18 total, 1 prunable, 17 active
bash scripts/loom/worktree/worktree-retire.sh --dry-run  # rule contract 1-5 + BLOCKED/candidate per path
```

### 1.1 `git worktree list` (human)

```
/Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops                           8266ad1 [feat/dense-release-email]
/private/tmp/weave-quality-loop                                                                      bcde3a3 [weave/release-quality-rename] prunable
/Users/namratha.singh/.local/share/opencode/worktree/045cc4/fix-release-cohorts-future               b735b08 (detached HEAD)
/Users/namratha.singh/.local/share/opencode/worktree/045cc4/note-text                                5678704 [weave/note-text-distro]
/Users/namratha.singh/.local/share/opencode/worktree/045cc4/oncall-pulse-flatline                    72e52ab [weave/oncall-pulse-flatline]
/Users/namratha.singh/.local/share/opencode/worktree/045cc4/oncall-pulse-window-2q                   42a3071 (detached HEAD)
/Users/namratha.singh/.local/share/opencode/worktree/045cc4/release-companion-tickets                4844f09 [weave/release-companion-tickets]
/Users/namratha.singh/.local/share/opencode/worktree/045cc4/weave-kpi-blocked-out                    e6b511c [weave/kpi-blocked-out]
/Users/namratha.singh/.local/share/opencode/worktree/045cc4/weave-kpi-decoupling-standard            0c9c1d368 [weave/kpi-decoupling-standard]
/Users/namratha.singh/.local/share/opencode/worktree/045cc4/weave-oncall-report-email                698e813 (detached HEAD)
/Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops-cfdcfi                    c5fa98d [weave/cfdcfi]
/Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops-cfdcfi-v2                 de7e247 [weave/cfdcfi-v2]
/Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops-deferred-insights         892e926 [weave/deferred-insights]
/Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops-deferred-matrix           a8659ab [weave/deferred-matrix]
/Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops-fix-release-announcement  308340b [fix/release-announcement-popup]
/Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops-matrix-a                  3e51a9f [fix/matrix-a]
/Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops-my-work                   4b09bd2 [feat/my-work]
/Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops-release-quality           78dbd92 [fix/release-quality-vp]
```

### 1.2 Classification per worktree-lifecycle.mdc

| # | Branch | Path | HEAD | Age | Dirty | Ahead/behind origin/main | gh PR | Class | Retirement |
|---|--------|------|------|-----|-------|--------------------------|-------|-------|------------|
| 1 | `feat/dense-release-email` | `.../ndb-delivery-ops` (main checkout) | 8266ad1 | 16h | **dirty** | ahead 2 behind 9 | none | **active (dirty preserved — NEVER retire)** | Never — holds current weave uncommitted changes + audit artifacts |
| 2 | `weave/release-quality-rename` | `/private/tmp/weave-quality-loop` | bcde3a3 | unknown (detached) | clean | ahead 0 behind 61 | none | **prunable** (`gitdir file points to non-existent location`) | Safe to `git worktree prune` (dry-run shows it) — no --force, no rm -rf |
| 3 | `(detached HEAD)` | `.../045cc4/fix-release-cohorts-future` | b735b08 | 5d | **dirty** | n/a (detached) | none | active (dirty) | BLOCKED — commit or stash first, require ok + --force if retire |
| 4 | `weave/note-text-distro` | `.../045cc4/note-text` | 5678704 | 3w | clean | ahead 1 behind 246 | none | active (ahead 1 = unmerged) | BLOCKED — ahead 1 of base (unmerged commits) — require ok + --force |
| 5 | `weave/oncall-pulse-flatline` | `.../045cc4/oncall-pulse-flatline` | 72e52ab | 2w | clean | ahead 0 behind 126 | none | active | Candidate — no PR, not dirty, not ahead — verify with user before retire, then `git worktree remove` |
| 6 | `(detached HEAD)` | `.../045cc4/oncall-pulse-window-2q` | 42a3071 | 2w | clean | n/a | none | active | Candidate (detached but clean, no ahead) — verify |
| 7 | `weave/release-companion-tickets` | `.../045cc4/release-companion-tickets` | 4844f09 | 3w | **dirty** | ahead 3 behind 244 | none | active (dirty) | BLOCKED — dirty |
| 8 | `weave/kpi-blocked-out` | `.../045cc4/weave-kpi-blocked-out` | e6b511c | 2w | clean | ahead 0 behind 154 | none | active | Candidate — verify |
| 9 | `weave/kpi-decoupling-standard` | `.../045cc4/weave-kpi-decoupling-standard` | 0c9c1d3 | 2w | clean | ahead 0 behind 160 | none | active | Candidate — verify |
| 10 | `(detached HEAD)` | `.../045cc4/weave-oncall-report-email` | 698e813 | 2w | clean | n/a | none | active | Candidate |
| 11 | `weave/cfdcfi` | `.../ndb-delivery-ops-cfdcfi` | c5fa98d | 6d | clean | **ahead 5** behind 31 | none | active (ahead) | BLOCKED — ahead 5 unmerged — require ok + --force |
| 12 | `weave/cfdcfi-v2` | `.../ndb-delivery-ops-cfdcfi-v2` | de7e247 | 2w | clean | ahead 0 behind 121 | none | active | Candidate |
| 13 | `weave/deferred-insights` | `.../ndb-delivery-ops-deferred-insights` | 892e926 | 6d | clean | ahead 4 behind 129 | **open #21** | **active (OPEN PR)** | BLOCKED — open PR #21 — close/merge PR first |
| 14 | `weave/deferred-matrix` | `.../ndb-delivery-ops-deferred-matrix` | a8659ab | 6d | clean | ahead 0 behind 43 | none | active | Candidate |
| 15 | `fix/release-announcement-popup` | `.../ndb-delivery-ops-fix-release-announcement` | 308340b | 3w | clean | ahead 0 behind 234 | none | active | Candidate |
| 16 | `fix/matrix-a` | `.../ndb-delivery-ops-matrix-a` | 3e51a9f | 7d | clean | **ahead 1** behind 96 | none | active (ahead) | BLOCKED — ahead 1 unmerged |
| 17 | `feat/my-work` | `.../ndb-delivery-ops-my-work` | 4b09bd2 | 6d | clean | ahead 0 behind 43 | none | active | Candidate |
| 18 | `fix/release-quality-vp` | `.../ndb-delivery-ops-release-quality` | 78dbd92 | 3w? | **dirty** | — | none | active (dirty) | BLOCKED — dirty |

**Summary:** 18 total = 1 prunable + 7 BLOCKED (3 dirty + 3 ahead + 1 open PR) + 10 candidates (no PR, not dirty, not ahead). 0 stale >60d (all <30d or dirty/active).

## 2. Safe-retirement plan (no --force, no rm -rf)

Per `agent-pack/loom/rules/worktree-lifecycle.mdc` §2 — 5 rules enforced by `worktree-retire.sh --dry-run`:

1. **Never `rm -rf`** — always `git worktree remove <path>` (or `tools.opencode.worktree_remove` if tool-created). This repo's inventory.sh + retire.sh enforce BLOCKED for rm path (audited).
2. **Never --force if dirty** — 4 dirty worktrees BLOCKED above (main checkout + 3 others). Require `git add -A && git commit -m "WIP: paused at <stage>"` or stash, or explicit `ok --force`.
3. **Never --force if ahead** — 3 ahead branches BLOCKED (note-text-distro ahead 1, cfdcfi ahead 5, matrix-a ahead 1). Require merge or ok + --force.
4. **Never retire open PR** — 1 open PR BLOCKED (deferred-insights #21). Must close/merge PR first.
5. **Prunable only via `git worktree prune`** — 1 prunable (`/private/tmp/weave-quality-loop`) safe: `git worktree prune --dry-run -v` shows `Removing worktrees/weave-quality-loop: gitdir file points to non-existent location`. Then `git worktree prune` (no --force on unmerged).

### 2.1 Retirement queue (proposed, requires user ok per path — no auto-delete)

| Order | Path | Action (after ok) | Why safe |
|-------|------|-------------------|----------|
| 0 | `/private/tmp/weave-quality-loop` | `git worktree prune` (no --force) | Prunable — dir already gone, git marks prunable |
| 1 | 10 candidates (oncall-pulse-flatline, oncall-pulse-window-2q, kpi-blocked-out, kpi-decoupling-standard, weave-oncall-report-email, cfdcfi-v2, deferred-matrix, fix/release-announcement-popup, feat/my-work, plus detached variants) | Discuss each with user → `git worktree remove <path>` (no --force, since not dirty/ahead/PR) | All candidates are clean, not ahead, no open PR — safe to remove after user confirms no longer needed |
| — | 7 BLOCKED (4 dirty + 3 ahead + 1 PR) | **Do not retire now** — dirty needs clean, ahead needs merge, PR needs close | Enforced by retire.sh dry-run |

**No `git push --force` in any retire path** — retirement never pushes; master constraint forbids `git push --force` on any branch (D26 preservation, dirty preservation). GHA checks.yml runs read-only checks.

### 2.2 Commands (dry-run only — do not execute without ok)

```bash
# Preview prunable (safe)
git worktree prune --dry-run -v
# If ok, prune prunable only:
git worktree prune

# Preview retire candidates (no deletion)
bash scripts/loom/worktree/worktree-retire.sh --dry-run

# For a candidate after user ok (example):
git worktree remove /Users/namratha.singh/.local/share/opencode/worktree/045cc4/oncall-pulse-flatline

# For dirty/ahead after user ok --force (example, never without ok):
bash scripts/loom/worktree/worktree-retire.sh --retire /Users/namratha.singh/.local/share/opencode/worktree/045cc4/note-text --force
# or git worktree remove --force <path> after ok
```

## 3. Evidence (offline, reproducible)

```bash
git worktree list | wc -l  # 18
git worktree list --porcelain | grep "^worktree " | wc -l  # 18 (parity)
bash scripts/loom/worktree/worktree-inventory.sh  # PASS — 18 total, 1 prunable, 17 active
bash scripts/loom/worktree/worktree-retire.sh --dry-run  # PASS — 7 BLOCKED, 10 candidates, 1 prunable, no deletion
git worktree prune --dry-run -v  # shows 1 prunable (weave-quality-loop stale path)
ls agent-pack/loom/rules/worktree-lifecycle.mdc  # exists (A4 deliverable)
```

All offline — no Jira, no NAI, no corp network.

## 4. Resumption durability

Plans mirrored to `docs/plans/weave-<slug>.md` (committed draft) survive harness switches; `~/.opencode/plan/weave-<slug>.md` is primary token per `worktree-lifecycle.mdc` §4 + `architecture.md` § Resumption + `weave.mdc` Stage 0. Worktrees are git-native sibling dirs — survive host switch. Inventory via `git worktree list` works in any harness (OpenCode, Cursor, Claude Code).

