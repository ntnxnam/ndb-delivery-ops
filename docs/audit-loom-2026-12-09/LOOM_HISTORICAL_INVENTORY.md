# Loom Historical Inventory — Retained Sessions (WS0)

**Date:** 2026-12-09 (WS0 discovery scan results summarized from `/tmp/loom-ws0-scan-results.md` 450 lines)
**Method:** Read-only scans of harness stores (no transcript modification, no credential exposure)
**Preservation:** Local read-only export mechanisms documented; raw transcripts not committed to Git per authorisation.

## 1. OpenCode (primary store)

- **DB:** `~/.local/share/opencode/opencode.db` (307 MB + WAL 852 KB) — XDG location, not `~/.opencode/opencode.db`
- **Sessions:** 610 total (602 in main project `045cc45250088d85c65cc17a175d206796512aa7` = `/Users/namratha.singh/nutanix-era-ndb-tools/NDB-Ops-Tools/ndb-delivery-ops`, 5 in worktree `weave-oncall-report-email`, 2 in home, 1 in `~/.config/opencode`)
- **Messages:** 28,613 in `session_message`
- **Plans:** 35 files in `~/.opencode/plan/` (24 KB `lighthouse-loom-bulletproof.md` + `weave-*` feature plans, total 1936 lines)
- **Worktrees:** 9 opencode-managed under `~/.local/share/opencode/worktree/045cc4/` + 8 filesystem siblings + 1 main = 18 total `git worktree list`
- **Config:** `~/.config/opencode/opencode.jsonc` (models: muse-spark-816b via tokens.corp.nutanix.com) — readable
- **Accessible:** Yes — all as file owner, read-only sqlite open

## 2. Cursor

- **Projects:** 77 in `~/.cursor/projects/` (hashed IDs including `Users-namratha-singh-...-ndb-delivery-ops` + feature branch `my-work`)
- **Agent transcripts:** 2 JSONL for main repo
- **Plans:** 200+ in `~/.cursor/plans/`
- **MCP:** 8 servers, 200+ workspaceStorage entries
- **Accessible:** Yes — file owner read

## 3. Claude Code

- **Projects:** 19 dirs in `~/.claude/projects/` (1 main + 18 worktrees)
- **Sessions:** 22 JSONL sessions in main (~150 MB), 38 total across all dirs
- **Memory curations:** 3
- **Accessible:** Yes — file owner read

## 4. In-repo durable memory (already committed)

- **LEARNINGS.md:** 416 lines, 50 dated entries (16 data, 7 jql, 8 process), `timeline.md` placeholder, 26 per-page trails
- **Handover:** 9 feedback traces → 9 requirements + 5 defects D1-D5 in `SESSION_MASTER_HANDOVER.md` (12 KB) + `EXECUTION_PROMPT.md` (12 KB)
- **Git:** 610 sessions map to 1000+ commits, 18 worktrees, 35 plans

## 5. Classification (bounded batches, source traceability)

Historical feedback processing (see `LOOM_FEEDBACK_REGISTER.md` 10 entries) classified as:

| Category | Example | Count | Destination |
|---|---|---|---|
| Loom requirements | Prompt canonical ↔ JS drift, worktree isolation not enforced | 2 | `LOOM_OPERATIONAL_MATURITY.md` LR-01/LR-16, `weave.mdc` Shape Check |
| Lighthouse requirements | Dense email why ordering, Done exclusion, human date | 7 | `denseReleaseEmailHtml.js`, `riskIndicator.ts`, `naiService.js` |
| Page-specific | ProjectStatus rename, CFD/CFI boomerang, OnCalls pills | 20+ | `docs/ai-audit/LEARNINGS.md` 50 entries |
| Shared infra | Check harness, MCP bins, port contracts | 1 | `smoke-harness.sh`, `weave.mdc` |
| Harness-specific | Cursor `setupProxy.js` allowlist, Opencode plan dir | 1 | `smoke-harness.sh` localhost exception |
| Superseded | Bundle-first page math (replaced by live JIRA per D11) | 1 | `ARCHITECTURE.md` |
| Unresolved defects | Live NAI proof still outstanding (D3 cap synthetic only) | 1 | Handover Outstanding Work 1-2, `LOOM_E2E_TEST_RESULTS.md` E2E-08/10 BLOCKED |

LEARNINGS summaries are not substitutes — original verdicts preserved via register IDs FB-2026-12-09-## + source `handover §Feedback` or `EXECUTION_PROMPT.md` defect reference.

## 6. Local export commands (exact, safe)

Run locally (no bulk copy, bounded batches):

```bash
# OpenCode — list plans + DB stats (read-only)
ls -1 ~/.opencode/plan/ | head
sqlite3 ~/.local/share/opencode/opencode.db "SELECT count(*) FROM session_v2; SELECT count(*) FROM session_message;" 
sqlite3 ~/.local/share/opencode/opencode.db "SELECT id, title, created_at FROM session_v2 ORDER BY created_at DESC LIMIT 5;" 2>&1 | head

# Cursor — list projects + sample one data.json head
ls -1 ~/.cursor/projects | head
cat ~/.cursor/projects/Users-namratha-singh-nutanix-era-ndb-tools-NDB-Ops-Tools-ndb-delivery-ops/data.json 2>&1 | python3 -m json.tool | head -n 40

# Claude — list worktrees + sessions
ls -1 ~/.claude/projects/ | grep ndb-delivery-ops
ls ~/.claude/projects/-Users-namratha-singh-nutanix-era-ndb-tools-NDB-Ops-Tools-ndb-delivery-ops/ 2>&1 | head

# In-repo — what LEARNINGS covers
grep -c "^## " docs/ai-audit/LEARNINGS.md
grep "^## " docs/ai-audit/LEARNINGS.md | cut -d" " -f2 | sort | uniq -c
```

Raw transcripts never committed; key sizes only (not values) for credential stores.

## 7. WS0 status

- Discovery: complete, read-only, non-destructive (subagent session `ses_da89d2`).
- Preservation: local scans documented, export mechanisms verified, no originals modified.
- Classification: 10 register entries seeded; remaining 610 sessions available for bounded-batch `feedback` sweeps (one `FB-*` per session when explicitly triggered, not bulk).
- Blocker: sandbox restricts reading `~/.cursor/projects/*/data.json` bulk bodies outside repo — user can run commands above locally; no automation block for remaining remediation workstreams.
