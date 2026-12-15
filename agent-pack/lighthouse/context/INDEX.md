# Context index — load order for any host

**Audience**: agent runtime / human onboarding a new host  
**Start here** when leaving Cursor or bootstrapping web/Slack.

## 1. Bootstrap (always)

1. `../identity/ops-assistant.md` — orchestrator
2. `../manifest.json` — skills, prompts, context registry, and routing metadata
3. `prepareExecution()` / `createContextCatalog()` — select only the rules,
   context, skills, and specialists relevant to the request
4. This file + `domain/app-surface-map.md` when a host needs the full map

## 2. Domain primers (read on demand)

| File | Use when |
|---|---|
| `domain/app-surface-map.md` | Need route → job → prompt map |
| `domain/release-gates.md` | Gate dates, RAG floors, phase language |
| `domain/program-management-pov.md` | Portfolio patterns, capacity math, RAG elevation, cross-team health |
| `domain/jira-workflows-and-resolutions.md` | Status / resolution authenticity |
| `domain/jira-hygiene-and-collaterals.md` | Hygiene, links, stale status |
| `domain/deferral-tracking.md` | fixVersion kicks, chronic deferral |
| `domain/velocity-and-sprints.md` | Dev / QA verification / Test streams |
| `domain/leader-org.md` | SoS-by-leader rollup (Anil/Naveen/Jovan/Ashish) |
| `domain/ai-prompt-inventory.md` | Which production prompt lives where |
| `domain/dependency_rule.md` | **SoT** — 3-axis matrix, Modes, labels, hygiene (no Companionship) |
| `domain/cross-team-dependencies.md` | Dependency View JQL Q1–Q7; defers naming to dependency_rule.md |
| `domain/oncall-outcome-taxonomy.md` | OnCall outcomes: env / docs / knowledge(SR) / eng miss + test-gap ask |
| `domain/audience.md` | Audience specs — 11 roles, density and link policy (`vp` → `team-exec`) |
| `domain/glossary.md` | Terms and acronyms |
| `domain/customfields.md` | JIRA customfield IDs |
| `domain/issue-type-groups.md` | Issue type groups for breakdowns |
| `domain/jira-date-hierarchy.md` | Which date field applies per issue type |
| `domain/jql-recipes.md` | Reusable JQL patterns |
| `domain/release-payload-jql.md` | Release payload — five components |
| `domain/release-types.md` | Release types |
| `domain/releases.md` | Release calendar |
| `domain/sprint-calendar.md` | Sprint calendar |
| `domain/status-update-format.md` | Status update format and risk indicator |
| `domain/teams.md` | Teams → JIRA project mapping |
| `domain/velocity.md` | Velocity math (see also `velocity-and-sprints.md`) |

## 3. Page briefs (one per surface)

| File | Route |
|---|---|
| `pages/email-sender.md` | `/` |
| `pages/project-status.md` | `/project-status` |
| `pages/feature-dashboard.md` | `/feature-dashboard` |
| `pages/retrospective.md` | `/release/retrospective` |
| `pages/release-setup.md` | `/release-setup` |
| `pages/jira-emailer.md` | `/generic-emailer` |
| `pages/email-history.md` | `/email-history` |
| `pages/sprint-report.md` | `/sprint-report` |
| `pages/sprint-performance.md` | `/sprint-performance` |
| `pages/portfolio.md` | `/portfolio/*` (bunch: component-health + my-work) |
| `pages/component-report.md` | `/portfolio/component-health` (legacy `/component-report` → 301) |
| `pages/chatbot.md` | `/chatbot` |
| `pages/kpis.md` | `/kpis` |
| `pages/system-test-scale.md` | `/system-test-scale` |
| `pages/oncalls.md` | `/oncalls` |
| `pages/cfdcfi.md` | `/cfdcfi` |
| `pages/sos-summary.md` | `/sos-summary` |
| `pages/sos-leader.md` | `/sos-leader-summary` |
| `pages/release-brief.md` | `/release/brief` |
| `pages/release-config.md` | `/release-config` |
| `pages/admin.md` | `/team-management` |
| `pages/dependency-view.md` | `/dependency-view` (Post EC dependency view) |

## 4. Prompts

See `../prompts/INDEX.md`.

## 5. Engineering contracts (not duplicated here)

- Page requirements / data layer: `docs/pages/`
- API contracts: `docs/api/`
- AI LLD: `docs/technical/LLD-ai-layer.md`
- Architecture: repo root `ARCHITECTURE.md`, `DECISIONS.md`, `FEATURE_CATALOG.md`
