# Active Decisions — Portfolio Delivery Ops

> One line per locked decision still in force. Full history: `DECISIONS.md`. Superseded IDs at bottom.

| ID | Decision | Why (≤20 words) |
|---|---|---|
| D1 | Platform product-agnostic; NDB is one tenant | Avoid NDB lock-in, support DataLens/etc via config |
| D2 | Repo renamed `portfolio-delivery-ops` | Reflect product-agnostic scope, keep `apps/delivery-ops` |
| D3 | 5 connectors: Jira/Confluence/GitHub/Slack/Email | Single source per system, no duplicate clients |
| D4 | Team Executive is direct agentic user | Execs ask plain English, get 3–5 chart dashboard |
| D5 | Product-aware config, not full SaaS tenancy | Multi-product via config filter, simpler than org isolation |
| D6 | Role lens + tab visibility + default landing separated | Personalization without auth confusion |
| D7 | Web chat panel inside delivery-ops is agent surface | Non-IDE users get same orchestrator via UI |
| D8 | Optimize for reactive-load reduction | Save PM/TPM hours on repetitive queries |
| D9 | Team-Exec Report is top pain to automate | Highest-value workflow, daily exec signal |
| D10 | Citation-first + dual trust model | Every claim sourced, trust via evidence |
| D11 | Pages fetch live; no Sync Hub surface | Avoid stale snapshots, always fresh |
| D12 | Team-Exec landing = all active releases | Portfolio view across products |
| D13 | Active release = explicit tag by PM | Explicit control, not inferred status |
| D14 | Cadence per-exec, not platform-wide | Opt-in Slack/email per leader |
| D15 | Compound question + risk-register + clarify | Answer shape matches exec needs |
| D16 | Orchestrator-workers (Anthropic pattern) | One router, specialists own protocols |
| D17 | Weekly status = 3-tier hybrid email | Leadership + directors + team in one send |
| D18 | Cross-team deps canonicalised to Jira links | Single graph, visible blockers |
| D19 | 4 triage flavours incl pending-response | Covers bug/crisis/stale/awaiting-reply |
| D20 | Confluence pages incl gate checklist data-driven | TPM docs rendered from live data |
| D25 | Default landing = user preference | Per-role default, overridable |
| D33 | Use `team-exec` term, not Team Executive | Consistent shorthand across code/docs |
| D30 | Date mover needs reason, audited to Confluence | Traceability for schedule changes |
| D34 | `productService` sole source for keys/prefixes | No hardcoding, config-driven per product |
| D36 | Split Payload: Engineering vs Release | Clear ownership, separate queries |
| D37 | Bin-packing static mount, not React port | Keep vanilla perf, mount at /bin-packing |
| D38 | Agent pack portable; Cursor is adapter | Host-agnostic packs, harness syncs |
| D39 | Web chat = agent runtime (perceive/memory/tools) | Not mailbox; provenance + tool loop |
| D40 | One Jira connector, PAT Bearer only | Single auth pattern, no dup logic |
| D41 | Domain derives in `shared/`, not routes | Reuse across pages, testable pure fns |
| D42 | Memory + provenance + HITL queue | Safe mutate, auditable turns |
| D43 | Multi-team registry post-stabilization | Many teams, one `teamBoardConfig.json` |
| D24 | Pending-response = unreplied Jira comments | Detect stuck threads automatically |
| D26 | Action-level authorization (not tab hide) | Gate `mutate` via allowlist |
| D44 | Lighthouse (product) vs Loom (builder) tenancy | Separate MCPs, shared libs only |
| D45 | npm scope `@portfolio-delivery-ops`; app package `ndb-status-sender` | Scoped libs, app name stable |
| D46 | Script tenancy follows served pack | Lighthouse scripts vs Loom checks |
| D47 | Control plane prepares non-trivial requests | Intent→plan→verify before code |
| D48 | Rules/context split by intent, invariants shared | No duplication, routed by manifest |
| D49 | Verification executable, risk-tiered, fail-closed | `pre-check-in` vs `pre-prod` gates |
| D50 | Past Releases on /release-quality, period-filtered | History alongside quality KPIs |
| D51 | Component Report = component-as-company, 3 buckets, KPI per component | Ownership via Jira lead + overrides |

| D52 | Per-product config via `productService` + `teamBoardConfig.json:teams[]` | Sole source; `getX()` throws (required) or `[]` (optional+UI banner); `deliveryDefaults.json` universal fallback |
| D53 | Runtime config storage outside repo (21 paths via env) | 10 configs + 11 data/transient excluded from deploy; `TEAM_BOARD_CONFIG_PATH` env; backup/zip/rsync honour |
| D54 | Hardcoding + team-config guards wired into `check:compile` | `check-hardcoding` (190 allowlisted, 109 exempt, 136 pending→A15-A28) + `check-team-config` (no direct reads + skeleton guard) |
| D55 | Skeleton `teamBoardConfig.json` in repo (prod migrated) | Real data via `TEAM_BOARD_CONFIG_PATH` outside repo; skeleton {`defaultTeamId:""`, `teams:[]`} + `teamBoardConfig.example.json` for local dev; guard fails if teams return |

Superseded/retired: D27, D28, D29. Open (not yet decided): D31, D32, D35. Pending per-product: A14-A29 (D52/D54 guard pending shrink) — R done via D55 skeleton (prod migrated).
