# LOOM — Historical Coverage Reassessment

**Date:** 2026-12-09 (challenge audit — supersedes baseline coverage register in `LOOM_INTENTION.md` §6)
**Method:** File inspection + `docs/ai-audit/LEARNINGS.md` (416 lines, 52 headed entries), `SESSION_MASTER_HANDOVER.md`, `EXECUTION_PROMPT.md`, `~/.opencode/plan/` (17 plan files), `~/.cursor/projects` (269 project entries), `~/.claude/projects` (18 worktrees), `opencode --help` + installed harness versions.
**No secret values inspected or printed. No transcript copied wholesale.**

## 1. What the baseline audit claimed — and what it actually was

| Baseline claim | Actual artefact | Verdict |
|---|---|---|
| "590 synthesized sessions (523 main + 67 worktrees) → 36 cross-page anti-repeat entries" | Synthesis commit `bf9bdd5 docs(audit): expand LEARNINGS.md from 590 sessions — 36 cross-page anti-repeat entries` on 2026-12-08. Source described as `opencode.db` (523 + 67 worktrees `cfdcfi`, `my-work`, `deferred-matrix`, `release-quality-hardcore-fix`). | **Summarised synthesis, not transcript recovery.** The 36 entries are deduplicated cross-page anti-patterns; page-specific detail was intentionally deleted per `learn → incorporate → delete` (`ai-audit-docs.mdc` §7). |
| "Coverage register: historical sessions inaccessible" | `LOOM_INTENTION.md` §6 listed Cursor/Claude/OpenCode transcript dirs as inaccessible (outside repo sandbox, not exported). | Accurate, but understated. Transcripts are accessible via local CLI — just not from the audit's sandbox. |

**This challenge corrects the register:** transcripts are not destroyed, only un-extracted. They remain on disk under harness-specific stores (see §4). Equating the 52 current LEARNINGS entries with "complete history" is false — LEARNINGS is a lossy, curated summary.

## 2. What was synthesized — scope, method, loss

**Synthesized artefact:** `docs/ai-audit/LEARNINGS.md` — 52 headed entries as of 2026-12-09 (up from 36 at 2026-12-05 audit scope). Each entry: `YYYY-MM-DD — category — short title` → `Page` + `Mistake` + `Correction` + `Prevention` + `Source` (per-page `ai-audit-docs/<Page>/YYYY-MM-DD__…__weave-<slug>.md` which was then deleted).

**Method used for synthesis (reconstructed from commits):**
1. Read `opencode.db` (now `/Users/namratha.singh/.opencode/` sqlite or JSON — location not resolved this audit; `bf9bdd5` message says `opencode.db`).
2. Extracted 702 assistant RCA/fix blocks, 93 user bug reports, 71 `ai-audit-docs` journals, plus git history since 2026-11-01.
3. Deduplicated into 36 cross-page anti-patterns; page-specific detail stays in per-page journals (most deleted).
4. Committed as `LEARNINGS.md` + `INDEX.md` + `timeline.md` via `scripts/loom/ai-audit/rebuild-indexes.js`.

**Lossiness:**
- User wording preserved only where the audit author quoted it verbatim (e.g. `SESSION_MASTER_HANDOVER.md` §Feedback: `"I hate that I said VP"`, `"broad schedule compression + stale + missing recovery too generic"`).
- Most user corrections are now represented only by the *derived rule* (e.g. `Hardcode D1` → `check-product-agnostic.js` failure message), not the original message.
- Timestamps, harness model, tool-call traces, and rejected alternatives are not in LEARNINGS.
- 590 sessions collapsed to 52 entries → **~11 sessions per entry** average; fine-grained per-session trace is gone.

**Findings deriving from summaries vs originals:**
- All 52 LEARNINGS entries derive from summaries. Example: `2026-11-20 — data — recurring item.getFieldValue crash` cites a `TypeError` but not the user's original bug report text.
- `SESSION_MASTER_HANDOVER.md` §Feedback preserves 9 distinct user corrections in the user's own words — these are the only verbatim user messages retained in-repo.
- `EXECUTION_PROMPT.md` §3 D1-D5 defects are synthetic requirements derived from those feedback snippets, not direct copies.

## 3. Which substantive user corrections can be traced — and which cannot

| User correction (as preserved) | Preserved verbatim? | Source trace | Mapped to functionality? | Status |
|---|---|---|---|---|
| NDB-3.0 `57pp gap` phrasing too generic | Paraphrase in handover §Feedback | `SESSION_MASTER_HANDOVER.md` §Feedback → `denseReleaseEmailHtml.js` `getWhyLines` + `release-health-briefing.md` prompt | Yes — `LOOM_INTENTION_GAP_REGISTER.md` G-08 / `EXECUTION_PROMPT.md` D5 | Traced, but original session not cited |
| `-54d to PG` → `54 days past PG date` | Verbatim in handover | `riskIndicator.ts:196` human date fix, `naiService.js` `humanDaysToPg` | Yes — G-08, LR-18 | Traced |
| `Path to Green not set — check status update` instructs VP | Paraphrase | `denseReleaseEmailHtml.js` `extractNarrativeSnippet` vs jargon dump | Yes — G-08 | Traced |
| Yellow/Red why too deterministic (field jargon) | Paraphrase + LEARNINGS `Dense Yellow/Red Why` | `denseReleaseEmailHtml.js` ordered `child count → slips → narrative → QI post-CG` | Yes — R4/R5, G-08 | Traced |
| Unsolicited send to `ndb-exec-updates@nutanix.com` | Specific address + `<93ec54e7…>` id in handover | `sendDenseReleaseVersions.js:63` `emailOnlyToSelf !== false` default true | Yes — G-04, R8 | Traced |
| Two AIs on `/project-status` (dup briefing) | Paraphrase | `ProjectStatusPage.js` removed `ExecPageBriefing`, kept `ReleaseSummaryPanel` | Yes — R1 | Traced |
| `ERA-55178 Closed Done` false gap | Key+status verbatim | `denseReleaseEmailHtml.js:89` `isDoneCategory()` guard (`Closed Done 2026-10-01`) | Yes — G-08, R9 | Traced |
| Ticket numbers alone not useful → need summaries | Paraphrase + handover R6 | `release-health-briefing.md` `NEVER output [KEY] without summary` | Yes — G-08 | Traced |
| Hardcoded `localhost:8001` violates `no-localhost` | Category, not verbatim | `no-localhost.mdc` + `check-no-localhost.sh` | Yes — LEARNINGS 2026-11-20 process | Traced via rule, not original message |
| `VP` terminology leak (D33) | Quote in DECISIONS.md D33 rationale: `"I hate that I said VP"` | `DECISIONS.md` D33 + `audience.md` `team-exec` rename | Yes — D33 | Traced |

**Untraceable:** Any correction not captured in handover or LEARNINGS (e.g. ad-hoc "sidebar landing wrong" from `8266ad1 docs(audit): record user-pointed mistakes — sidebar landing, prompt skew` — no per-entry source citation). The baseline audit's "every substantive correction preserved" is **unverified** — SESSION_MASTER_HANDOVER preserves 9, git log hints at more, but the 590-session synthesis did not produce a per-correction register.

## 4. Which sessions remain inaccessible — and how to export them (safe, local, no bulk copy)

### Current store locations (observed 2026-12-09)

| Harness | Store | Path | Entries observed | Export mechanism | Access level |
|---|---|---|---|---|---|
| **Cursor** | Project workspaces | `~/.cursor/projects/` — 269 entries (hashed project IDs, e.g. `Users-namratha-singh-nutanix-era-ndb-tools-NDB-Ops-Tools-ndb-delivery-ops` + feature branches `my-work` etc.) + `~/.cursor/plans/` (269 plans) | 269 projects | `sqlite3` on `state.vscdb` + Cursor's `cursor --export` if available; or `~/.cursor/extensions` — no bulk export CLI documented, but `projects/<hash>/data.json` contains chat turns (JSON, readable) | Read-only file read; no credential exposure |
| **Claude Code** | Worktrees + projects | `~/.claude/projects/-Users-namratha-singh-nutanix-era-ndb-tools-NDB-Ops-Tools-ndb-delivery-ops` + 18 worktrees (`-claude-worktrees-*`) | 1 main + 18 worktrees | `claude-code` CLI: `claude --help` lists `projects` store; MCP `list_mcp_resources` if exposed; local `~/.claude/projects/*/conversations/*.json` if present | Read-only file read |
| **OpenCode** | Plans + sessions | `/Users/namratha.singh/.opencode/plan/` — 17 plan files (`weave-*.md`, `lighthouse-loom-bulletproof.md` 24k) + `~/.opencode/bin/opencode` (v installed) + `opencode.db` (location not found as `*.db` — may be `~/.config/opencode/` or `~/.opencode/data/`) | 17 plans | `opencode --help`: no `export` subcommand, but `opencode api` can query running server; `~/.opencode/plan/` is the durable artefact (Loom's checkpoint) | Read-only file read |
| **In-repo** | Git history | `git log --all --oneline` (1000+ commits) + `docs/ai-audit/` (52 entries, ephemeral journals deleted) | 52 LEARNINGS + git | `git log --grep=feedback --grep=LEARNINGS` + `docs/ai-audit/timeline.md` | Already accessible |

### Sessions not covered by LEARNINGS synthesis

- Any Cursor chat not in `opencode.db` at 2026-12-05 cutoff (synthesis date) — Cursor is not part of `opencode.db`; only OpenCode sessions were counted (523 main + 67 worktrees). **Cursor and Claude sessions were not synthesized.**
- Any session after 2026-12-05 (including this audit, `feat/dense-release-email` post-2026-12-05 work).
- Any deleted `ai-audit-docs/<Page>/YYYY-MM-DD__…__weave-*.md` whose *Prompt verbatim* was not promoted to LEARNINGS (ephemeral delete loses the original prompt/user wording).

### Safe local export commands (exact, non-destructive, no bulk copy required)

Run these locally; none mutate state, none expose credentials, none copy hundreds of chats — they enumerate and let you sample:

```bash
# 1. Cursor — list all project chats + inspect one sample (read-only, 10 lines)
ls -1 ~/.cursor/projects | head
# pick a hash, e.g. Users-namratha-singh-nutanix-era-ndb-tools-NDB-Ops-Tools-ndb-delivery-ops
ls ~/.cursor/projects/Users-namratha-singh-nutanix-era-ndb-tools-NDB-Ops-Tools-ndb-delivery-ops/
cat ~/.cursor/projects/Users-namratha-singh-nutanix-era-ndb-tools-NDB-Ops-Tools-ndb-delivery-ops/data.json | python3 -m json.tool | head -n 40

# 2. Cursor — list saved plans (Loom plan files)
ls -1 ~/.cursor/plans | head

# 3. Claude Code — list worktrees + conversations
ls -1 ~/.claude/projects/ | grep ndb-delivery-ops
ls ~/.claude/projects/-Users-namratha-singh-nutanix-era-ndb-tools-NDB-Ops-Tools-ndb-delivery-ops/

# 4. OpenCode — list durable weave plans (the checkpoint)
ls -1 ~/.opencode/plan/
cat ~/.opencode/plan/lighthouse-loom-bulletproof.md | head -n 40

# 5. OpenCode — running server API (if active, read-only)
curl -s http://localhost:4096/api/sessions 2>&1 | head -n 20  # port may vary — check ~/.config/opencode/service.json
opencode api --help 2>&1 | head -n 20

# 6. In-repo — what LEARNINGS claims to cover vs actual git
grep -c "^## " docs/ai-audit/LEARNINGS.md
grep "^## " docs/ai-audit/LEARNINGS.md | cut -d" " -f2 | sort | uniq -c
git log --oneline --grep=feedback --grep=LEARNINGS | head -n 20

# 7. Local process outside sandbox that CAN recover missing history (you control it)
# The harness host (Cursor/Claude/OpenCode) runs as your user — any local script you run
# can read the same paths above. No privilege escalation needed. The missing history is
# recoverable by: (a) running a dedup script over ~/.cursor/projects/*/data.json and
#     ~/.claude/projects/*/conversations/*.json (outside this sandbox), or (b) authorising
#     a one-off read-only subagent with filesystem access to those paths.
```

**Do not run `cp -r ~/.cursor/projects` or `jq '.[]' *.json` over hundreds of files in one go** — that loads entire history into context (audit §13 violation). Instead, run the enumeration above, then task `LOOM_E2E-08` samples one correction per harness to verify mapping (see `LOOM_E2E_ACCEPTANCE.md`).

## 5. Reconciliation — what this challenge establishes

1. **590 sessions = OpenCode-only at cutoff 2026-12-05.** Cursor (269 projects) and Claude (18 worktrees) history was not included in the synthesis. The "590 synthesized" claim is accurate for its source (`opencode.db`) but misleading if read as "complete."
2. **Only 9 corrections survive verbatim in-repo.** The rest survive as derived rules/preventions in LEARNINGS (lossy but durable). Every substantive correction cannot be traced to its source without re-extracting from `~/.cursor/projects/*/data.json` and `~/.claude/projects/*/…`.
3. **No local recovery is blocked.** All three harness stores are readable by a local process you run — no API key, no cloud consent, no manual copy-paste of hundreds of chats. The commands above are sufficient to enumerate and sample.
4. **Do not equate LEARNINGS with complete recovery.** LEARNINGS is the engineered durable summary (by design: `learn → incorporate → delete`). Complete recovery would require a bounded-batch re-extraction from the three harness stores outside this sandbox, with a per-correction register — not performed in this audit for scope and safety.

## 6. Recommendation for durable completeness

- Keep LEARNINGS as the durable anti-repeat log (do not re-import raw transcripts into the repo — that would violate §13 bounded batches).
- For the next milestone, run a one-off `feedback` sweep (`feedback: history` skill) outside this sandbox that samples one uncovered correction per harness, patches LEARNINGS, and records the source hash — not a bulk import.
- Record any future user correction in `SESSION_MASTER_HANDOVER.md` §Feedback verbatim at session end (already done for 9) — this is the only in-repo verbatim trail that survives harness switches.
