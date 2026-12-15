# NDB-Ops glossary

Every acronym, role, or in-house term used across the tooling. If you encounter something not in this list while working on an NDB-Ops project, add it.

## Release gates (in chronological order within a release)

| Term | Full name | Meaning |
|---|---|---|
| **EC** | Early Commitment | The first commitment date for a release. Engineering "signs up" for what they'll ship. Used as the timeline-start fallback if a ticket has no Start Date. |
| **CC** | Code Complete | All feature code is merged. After CC, only bug fixes go in. |
| **CG** | Commit Gate | Release branch is cut and feature scope is frozen. Anything not in by CG is deferred. |
| **PG** | Promotion Gate | Release is validated and approved for general availability. Most signoffs happen here. |
| **GA** | General Availability | Release ships to customers. |
| **Concept Commit** (CC1 / CC2 — distinct from Code Complete) | Concept Commit | Optional very-early planning checkpoint used by NDB-2.12 onwards. Comes before EC. Two stages (Concept Commit 1, Concept Commit 2). |

A release moves: `(optional Concept Commit) → EC → Code Complete → Commit Gate → Promotion Gate → GA`.

**Dual-gate convention**: each of Code Complete, Commit Gate, Promotion Gate, and GA has a "1" (early/internal, dotted in visualizations) and a "2" (final/external, solid) milestone. When a release slips, a "3" milestone can be added (e.g. NDB-2.10 ran to PG3). When referring to the spec date in conversation, default to the "2" (final) milestone unless context says otherwise.

See `~/.cursor/context/ndb-ops/releases.md` for concrete dates per release.

### Naming collision warning

"CC" is used in two different senses:

- **Code Complete** — the engineering gate after EC where code stops merging
- **Concept Commit** — the very-early planning checkpoint before EC (NDB-2.12 onwards)

Disambiguate by context. The config calls them `ccm1Gate` / `ccm2Gate` (for Code Complete) vs `conceptCommit1` / `conceptCommit2` (for Concept Commit).

## JIRA issue types (NDB hierarchy)

| Issue type | Level | Date fields |
|---|---|---|
| **X-FEAT** | Top (portfolio) | Code Complete, Commit Gate, Promotion Gate (all customfields) |
| **Capability** | Top (portfolio) | Same as X-FEAT |
| **Feature** | Mid (portfolio) | Same as X-FEAT |
| **Initiative** | Mid (portfolio) | Same as X-FEAT |
| **Epic** | Low (portfolio) | `duedate` |
| **Story / Task / Bug / Sub-task** | Work item | Sprint end date (lookup via JIRA Sprint API) |

The five date-bearing types (X-FEAT, Capability, Feature, Initiative, Epic) form the "portfolio" tier. Everything else is a "work item." See `nutanix-jira-date-hierarchy.mdc`.

## Sprint vocabulary

| Term | Meaning |
|---|---|
| **Sprint** | 3-week iteration starting on Wednesday. Named `S1`, `S2`, ... within a release. |
| **Velocity** | Throughput per sprint. NDB tracks three streams independently: Dev, QA Verification, QA Test Tasks. Never sum them. |
| **Burn-up** | Cumulative completion curve toward a target scope. |
| **Carry-over** | Work item that was in a previous sprint but did not close; moves into the next sprint with the same fix version. |

## Audiences / consumer roles

| Role | Who they are | What they consume |
|---|---|---|
| **Engineering VP** | Senior leadership; responsible for whole-product delivery | 1-page exec summary, RAG status, top risks |
| **Engineering Manager** | Owns a team or component | Per-team dashboards, sprint health, owner-level drill-down |
| **Engineer** | IC writing code or test | Their tickets, blockers, JIRA links to source data |

See [audience.md](audience.md) for full content/tone/density specs.

## Risk and status indicators

| Term | Color | Meaning |
|---|---|---|
| **Green / On Track** | 🟢 | No intervention needed |
| **Amber / At Risk** | 🟠 | Needs attention but recoverable |
| **Red / Off Track** | 🔴 | Will slip without active mitigation |

The JIRA field is `customfield_23560` (Risk Indicator). NDB Engineering uses these colors in stand-ups, status emails, and exec summaries.

## Acronyms by frequency

| Acronym | Expansion |
|---|---|
| **NDB** | Nutanix Database (the product NDB Engineering ships) |
| **NDB-Ops** | The operational/tooling work *around* NDB. Not the product. |
| **JQL** | JIRA Query Language |
| **TCMS** | Test Case Management System (Nutanix internal); link field is `customfield_31460` |
| **FS / DS** | Functional Spec / Design Spec; date field is `customfield_13861` |
| **TPM** | Technical Program Manager (field `customfield_27764`) |
| **PM** | Product Manager (field `customfield_11260`) |
| **QA** | Quality Assurance; QA Contact is `customfield_10860` |
| **RAG** | Red / Amber / Green status |
| **RCA** | Root Cause Analysis (see `ndb-rca-agent`) |
| **VP** | Vice President (audience role) |
| **VooDoo** | Internal Nutanix tool integrated by some NDB-Ops projects |
| **ADF** | Atlassian Document Format (JIRA description rich-text format) |

## Project codenames (in this user's repo set)

| Repo | Purpose |
|---|---|
| `ndb-status-sender` | Sends release-version status emails; biggest tool, owns most of the JIRA infra |
| `ndb-weekly-status` | Weekly automated status email |
| `ndb-release-sprint-analysis-with-chatbot` | Streamlit dashboard for release+sprint analysis with an AI chatbot |
| `NDB-SDLC-Playbook` | Documentation/playbook for NDB software development lifecycle |
| `NDB-SWOT` | SWOT analysis tooling |
| `Release-Timelines-Visualizer` | Visual timeline of release gates |
| `ndb-capacity-planner` | Capacity planning calculator |
| `ndb-date-mover` | Bulk move ticket dates (when a release slips) |
| `ndb-projects-bin-packing` | Bin-packing algorithm for fitting work into a release |
| `ndb-say-vs-do` | Tracks committed vs delivered scope |
| `ndb-story-point-calculator` | Story-point math helper |
| `ndb-status-update-app` | Predecessor to ndb-status-sender |
| `NDB-Outstanding-Work-Realistic-Timelines` | Outstanding-work realism analysis |
