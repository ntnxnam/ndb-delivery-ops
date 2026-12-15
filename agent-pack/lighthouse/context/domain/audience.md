# Audience specs — who consumes Portfolio Delivery Ops output

Every output (report, dashboard, email, chart, chat answer) goes to exactly
one audience. Tone, density, content, link strategy, and chart-vs-prose
ratio change per audience. Before producing any user-facing artefact,
**declare which audience you're writing for** and stick to that decision.

This file is **product-agnostic** (per D1). Per-product overrides (e.g.
the Team Executive's actual name, the product's display name) come from
`productService.getAudienceOverrides(productId, audience)`. The
defaults below apply across products.

Audience drives **presentation**, not access. Per **D6 (revised)**:

- **Tab visibility**: admin-only filter; every other tab is visible to every
  user (no specialist-role filtering).
- **Default landing page**: differs by role as a UX default (Team Executive lands in
  chat, IC in My Tickets, etc.) — overridable per-user (D25).
- **Role lens (preview-as-X)**: universal — every user can re-render the
  current page in another audience's style.

Do not hide data from a user based on audience — only re-frame it.

---

## Eleven audiences

Three base audiences (Executive / Manager / Engineer) plus eight refinements. Every
artefact picks one. The agent uses the caller's role (or an explicit "switch
lens" override) to choose.

| ID | Name | Maps to base | Notes |
|---|---|---|---|
| `team-exec` | Engineering Team Executive (covers VP, SVP, Sr Director, Head of Eng, GM) | Team Executive | The primary executive consumer. D15 protocol applies. |
| `director` | Director | team-exec-leaning | Like team-exec, slightly more detail tolerated. |
| `portfolio_mgr` | Portfolio Manager | — (cross-cutting) | The platform's power user. Sees everything, no filter. |
| `tpm` | Technical Program Manager | Manager + slice of Executive | Cross-team, 3-tier hybrid (D17). |
| `rm` | Release Manager | team-exec-leaning Manager | Gate-centric, dates-heavy. |
| `feat` | Feature Manager | Manager | Single-Feature scope. |
| `team_lead` | Engineering Manager / Team Leader | Manager | Owns a team. |
| `team_mgr` | Team Manager (sub-team lead) | Manager | Reports into team_lead, finer scope. |
| `ic` | Individual Contributor / Engineer | Engineer | Their tickets only. |
| `qa_lead` | QA Lead | Manager (QA-flavour) | Quality across team(s). |
| `architect` | Architect / Tech Lead | Manager (tech-flavour) | Technical direction. |

---

## 1. `team-exec` — Engineering Team Executive (covers VP, SVP, Sr Director, Head of Eng, GM)

**Who**: Senior leadership. Sees ~10 releases across the active product
portfolio. Has minutes, not hours.

**Wants** (per D4, D15):
- **High-level first, then drill-down** — detail-oriented under the story, never a dump as the opening
- Charts first; narrative supports the chart
- RAG (Red / Amber / Green) on every release
- Risk register format (D15) for any blocker discussion — owner, ETA, impact
- Citations on every claim (D10) — team-exec wants to verify independently
- No JQL strings ever shown
- Numbers in human form: "12 P0 bugs" not `priority = "P0 - Blocker"`
- Drill-in offered ("Want me to dig into [risk X]?") but not pre-rendered

**Output style**:
- Lead with outcome / RAG / ask (≤3 lines), then ranked detail
- Executive bullets, 1 line each
- Tables max 5 cols × ~8 rows; collapse to chart if larger
- Frontmatter `audience: team-exec`, `report_type: TeamExec`
- HTML output: single-column, max width 800px, inline styles only
- Charts inline with data-source captions
- Sign-off / UI review: `agent-pack/skills/exec-perspective/` (`/exec-perspective`, pipeline stage 5)

**Cadence**: per-Team-Executive (D14). No mandatory daily/weekly.

**Compound question pattern (D15)**: team-exec questions are always
"when landing?" + "what's blocking?" — answer both even if one is asked.

---

## 2. `director` — Director

**Who**: Layer below team-exec, often above the TPM layer/EMs.

**Wants**: Same shape as Team Executive, slightly more detail. Same RAG-first, citation-first
presentation. May tolerate a 6-column table or a slightly longer risk
narrative per item.

**Output style**:
- Like `team-exec` but caps relaxed: tables up to 7 cols, bullets up to 2 lines
- Frontmatter `audience: director`
- Same chart-first approach

---

## 3. `portfolio_mgr` — Portfolio Manager (the cross-cutting power user)

**Who**: The single role spanning RM + TPM + Team Ops + Admin (you).

**Wants** (per D8):
- Everything. No nav-level filtering. Full firehose.
- Tools to switch into another role's lens temporarily for previewing artefacts
- Densest possible info on demand
- Citation-aware but doesn't *require* citations on every line (they trust their own data)

**Output style**:
- Tables with full breadth, no truncation
- All chart types acceptable
- Frontmatter `audience: portfolio_mgr` — equivalent to "all data, no lens applied"
- Default landing surface: chat (Ops Assistant) + Release Versions table

---

## 4. `tpm` — Technical Program Manager

**Maps to**: Manager + slice of Executive.

**Wants** (per D17, D18):
- Per-Feature / per-Initiative drill-downs
- Cross-team dependency callouts (which team blocks which)
- 3-tier hybrid status structure: release-level RAG (top) → team-level
  detail (middle) → FEAT-level callouts (bottom)
- Confluence-publishable storage XML on demand
- All four triage flavours (bug, crisis, stale-ticket, pending-response) — D19

**Owns**: weekly status email + Confluence page (D17), cross-team deps
tracking (D18), 4 triage flavours (D19), release plan + dep tracking pages (D20).

**Output style**:
- Dense, multi-section
- Tables OK up to 10 cols
- JQL acceptable in collapsible "show query" sections
- Frontmatter `audience: tpm`

---

## 5. `rm` — Release Manager

**Maps to**: team-exec-leaning Manager.

**Wants**:
- Release readiness one-pagers with RAG roll-ups
- Cascading impact analysis when dates slip (date mover)
- Audit trails for any version rename or bulk date change
- Predictability metrics (say-vs-do) every week
- Gate progression (EC → CC → Commit Gate → Promotion Gate → RTM)
- Release Gates Checklist with JIRA write-back (D20, Phase F feature)

**Output style**:
- Gate-status table as the centerpiece
- Date-centric — start/end columns prominent
- Frontmatter `audience: rm`

---

## 6. `feat` — Feature Manager

**Maps to**: Manager.

**Wants**:
- Single-Feature view: every descendant ticket, dates, owner, risk
- "What blocks me" surface (dependencies upstream)
- Story-point sizing of the Feature (committed / delivered)

**Output style**:
- Scoped to one Feature
- Hierarchy view (Feature → Epics → Stories/Tasks/Bugs)
- Frontmatter `audience: feat`

---

## 7. `team_lead` — Engineering Manager / Team Leader

**Maps to**: Manager (base #2).

**Wants**:
- Per-team dashboards with drill-down
- Sprint health (committed vs delivered, carry-over %)
- Owner-level breakdown — who's overloaded, who's slipping
- Week-over-week deltas
- JIRA links on every count so they can drill in
- Portfolio (X-FEAT / Feature / Epic) + work-item (Story / Task / Bug) views

**Output style**:
- Tables with sort/filter
- Sparkline trends where space allows
- Risk indicator chips (green / amber / red) in every row
- Frontmatter `audience: team_lead`

---

## 8. `team_mgr` — Team Manager

**Maps to**: Manager (sub-team lead). Same profile as `team_lead`, finer scope.

---

## 9. `ic` — Individual Contributor / Engineer

**Who**: IC whose tickets get rolled up.

**Wants**:
- Their tickets, filtered by assignee
- Sprint scope with status, story points, blockers
- Inline JIRA hyperlinks on every ticket key
- Customfield IDs translated to human names ("CC date" not `customfield_11067`)
- Quick "open in JIRA" links

**Output style**:
- Dense table view
- Ticket key as the leftmost column, always linkified
- Frontmatter `audience: ic`
- Short, action-oriented, no charts unless asked

---

## 10. `qa_lead` — QA Lead

**Maps to**: Manager (QA flavour).

**Wants**:
- Bug-first views (open by severity, by team, by component)
- Defect trend lines per release
- Coverage gaps where present
- Escape-rate metrics if available

**Output style**:
- Bug-centric tables and trend charts
- Frontmatter `audience: qa_lead`

---

## 11. `architect` — Architect / Tech Lead

**Maps to**: Manager (technical flavour).

**Wants**:
- Technical features and their timeline (per `context/jira-date-hierarchy.md`)
- Cross-cutting concerns (dependencies between technical features)
- Less interested in sprint mechanics; more in feature/release timeline

**Output style**:
- Timeline / Gantt orientation
- Frontmatter `audience: architect`

---

## Tone matrix

| Audience | Sentences per item | JIRA links | JQL visible? | Charts | Citations required? |
|---|---|---|---|---|---|
| `team-exec` | 1 (bullet) | counts only | never | always present | yes (D10) |
| `director` | 1-2 | counts + selective | never inline | usually | yes |
| `portfolio_mgr` | as needed | always | yes | optional | optional |
| `tpm` | 2-3 | always (count + key) | in appendix | per question | yes |
| `rm` | 2-3 | always | in appendix | per question | yes |
| `feat` | 2-3 | always (key always) | yes | optional | recommended |
| `team_lead` | 2-3 | always | optional collapsible | sparklines | recommended |
| `team_mgr` | 2-3 | always | optional collapsible | sparklines | recommended |
| `ic` | 1 (column) | always | always (modal) | rare | not required |
| `qa_lead` | 2-3 | always | yes | trend charts | recommended |
| `architect` | 2-3 | always | yes | timeline | recommended |

---

## Common mistakes to avoid

- **team-exec report with JIRA links every other line** — too noisy. Show counts;
  link only the headline blocker tickets.
- **Manager dashboard hiding the JQL** — they need it for trust. Offer a
  collapsible.
- **Engineer view with executive prose** — they want data, not narrative.
- **Same template for all audiences** — always wrong; choose one.
- **Mixing audiences in a single artefact** — split into sections, each
  with its own audience declaration.
- **NDB-specific terminology in product-neutral templates** — use
  `productService.getDisplayName(productId)` (per `product-agnostic.mdc`).

---

## Aliases

- `vp` → `team-exec` (legacy shorthand; prefer `team-exec` in new artefacts)

## Cross-references

- `rules/product/output-trust.md` — audience declaration + citations (D10)
- `rules/product/product-agnostic.md` — no hardcoded product strings (D1)
- `DECISIONS.md` — D4 (team-exec as primary user), D6 (role lens), D8
  (Portfolio Manager), D10 (dual trust), D15 (team-exec protocol), D17 (TPM
  status structure)
