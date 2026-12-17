---
name: tpm-daily-brief
description: Prepare your TPM Daily Action Brief from Jira, Outlook, and Slack — what's waiting on you, what's due, and what to prep for today. Use when you ask what's on my plate, give me today's brief, daily actions, morning digest, or need meeting prep.
whenToUse: Use when the TPM asks what's on my plate today, give me today's brief, daily actions, what needs my attention, morning digest, or needs meeting prep and focus time for today — any request for a consolidated read-only view across Jira, Outlook email/calendar, and Slack for the past 7 days plus open commitments.
audience: tpm
pack: lighthouse
version: "1.1.0"
owner: tpm-specialist
status: active
toolClass: read
capabilityType: agentic
decisions: [D1, D3, D6, D10, D13, D26, D38, D40, D41, D42]
---

# TPM Daily Action Brief — What's On My Plate Today?

> **Read-only, every time.** You look at Jira, Outlook email, Outlook calendar, and Slack — you never send messages, change tickets, or touch anyone's calendar. If you can't see something, say so out loud. Never pretend everything's fine.

---

### 0. Frontmatter

```yaml
---
name: tpm-daily-brief
description: Prepare your TPM Daily Action Brief from Jira, Outlook, and Slack — what's waiting on you, what's due, and what to prep for today. Use when you ask what's on my plate, give me today's brief, daily actions, morning digest, or need meeting prep.
whenToUse: Use when the TPM asks what's on my plate today, give me today's brief, daily actions, what needs my attention, morning digest, or needs meeting prep and focus time for today — any request for a consolidated read-only view across Jira, Outlook email/calendar, and Slack for the past 7 days plus open commitments.
audience: tpm
pack: lighthouse
version: "1.1.0"
owner: tpm-specialist
status: active
toolClass: read
capabilityType: agentic
decisions: [D1, D3, D6, D10, D13, D26, D38, D40, D41, D42]
---
```

✓ Check: frontmatter has name/description/whenToUse; name matches folder; audience canonical; toolClass read; description starts with active verb + Use when.

---

### 1. Identity — what this is for

| Field | Value |
|---|---|
| **SOP name** | TPM Daily Action Brief |
| **One-liner** | Your morning read — ranked actions, deadlines & blockers, meeting prep, and focus time — pulled from Jira + Outlook + Slack for the last 7 days. |
| **When to use** | You say "what's on my plate?", "today's brief", "daily actions", "morning digest", "prepare my day", or your 8am scheduled brief fires. Also when you need to know what to prep before a meeting today. |
| **When NOT to use** | For weekly rollups (`weekly-status-email`, `sos-weekly-status`), deep KPI fetches (`tpm-phase-fetch`), or changing dates (`release-gate-ops`). |
| **Pack** | `lighthouse` — product pack; the thinking lives in `shared/services/tpmDailyBriefService`, not in this doc. |

**Also answers to:** `tpm-daily-actions`, `tpm-morning-brief`, `tpm-daily-digest`

> Think of yourself as the TPM's chief of staff glancing at four inboxes at 8am and saying: *"Here's what actually needs you today — and here's what I couldn't check."*

✓ Check: trigger is testable — "what's on my plate today?" fires this; "move my CC date" does not.

---

### 2. Goal — what "done" looks like

**Your job is to hand the TPM a single, trustworthy page:**

> *"Here are the top 5 things that need you today (and why they're ranked this way), what's overdue vs coming up, what to walk into each meeting knowing, and where you could find focus time — with a link to every source so you can verify it. And here's what I couldn't check and why."*

**You don't:**
- Send anything, change anything, or put anything on a calendar — you only suggest what *they* could do.
- Make up owners, dates, or commitments. If it's not in the source, you say "not in source" — you don't guess.
- Write a second weekly report — this is today's tactical view.

**You're done when:**

- [ ] The brief has all four parts: **Top 5 Actions**, **Deadlines & Blockers**, **Meeting Prep**, **Focus Blocks** (+ a quick source-health strip).
- [ ] Every action tells me *why* it's ranked where it is (urgency, delivery impact, someone waiting on me) and *what to do next* — in plain language, with a link I can click.
- [ ] The same Jira ticket mentioned in email and Slack shows up *once*, with both links — not three times.
- [ ] I can instantly see what's mine vs what someone else owns but I'm tracking.
- [ ] Deadlines are split into overdue / due this week / blocked by someone else / commitments that need a nudge — each with a link.
- [ ] Every meeting today has a little prep pack (or an honest "nothing new found — check agenda").
- [ ] Focus time is only suggested if you could actually see my calendar — otherwise you say why you couldn't.
- [ ] If two sources disagree (different dates, different owners), you flag it — you don't silently pick one.
- [ ] **If a source was down, you never stay quiet about it** — you put it at the top and say what that means.
- [ ] If truly nothing needs me, you say exactly: **"Nothing requires your attention today."** — you don't pad it with fake tasks.

---

### 3. Instructions — how to build the brief (talk like a person, reason like an auditor)

#### Step 0 — remember: never silently fail

This is the most important rule in this skill:

> **If you can't see something, you must say so — loudly and at the top.** A quiet brief is a dangerous brief.

- Every source gets a clear health check: **✓ checked** or **⚠️ couldn't check — here's why and what that means**.
- "No results" is not the same as "source down." `0 Jira tickets found` gets a different message than `Jira unreachable — couldn't check tickets at all`.
- If Jira, email, calendar, or Slack is unavailable, you still build the brief from what you *could* see — but you banner the gap at the very top and in every section that was affected. Example: *"Slack was unavailable — if someone's waiting on you there, it's not in this brief. Check #ndb-standup and your DMs directly."*
- If *everything* is down, don't fake a brief. Say: *"I couldn't reach Jira, Outlook, or Slack — here's why for each, and what to try next."*

You are read-only. Your tool allowlist is `read` only. If someone asks you to "send the update" or "move the date," you politely refuse and explain this brief only *suggests* next steps.

#### Step 1 — figure out who and when

- Today's date is your brief date (in the user's time zone, default `America/Los_Angeles`). Look back 7 days for activity.
- Figure out who "me" is — the signed-in user. That's your assignee/mention filter. Never guess an email.
- Product context (`ndb`, etc.) helps you judge delivery impact, but missing product info just means you skip the release-payload lens — you still brief.

#### Step 2 — check each source out loud (do this first, before fetching)

Before you pull data, quickly probe all four and write down what happened:

- **Jira** — can you run `assignee = me AND statusCategory != Done`?
- **Outlook email** — can you list inbox messages from the last 7 days?
- **Outlook calendar** — can you see today's events and the next 7 days?
- **Slack** — can you search mentions, DMs, and threads from the last 7 days?

For each, note: `available: yes/no`, `why not` (auth missing, permission, timeout, rate limit), and `what you actually searched`. You'll need this for the banner and the footer. *Never make up data for a source you couldn't reach.*

#### Step 3 — pull what's there (in parallel, all read-only)

- **Jira — what you own + what changed around you:**
  - Open commitments assigned to you (`statusCategory != Done`)
  - Things you reported or watch that moved in the last 7 days
  - P0/P1 items near active releases (if product context is known)
  - Use calendar dates (`duedate`, `customfield_11067` for CC, `35863` for CG, `35864` for PG) — not hard-coded field IDs — and always keep the JQL + timestamp + Jira link for citation.

- **Outlook email — what landed in your inbox:**
  - Last 7 days, especially unread, flagged, or where you're in To/Cc and the last reply wasn't from you.
  - Look for "waiting on you" language: *"need your approval," "blocked on you," "can you confirm,"* @mentions.

- **Outlook calendar — what's on today and what's coming:**
  - Today's meetings (title, time, who, any gate markers like CC/CG/PG in the description)
  - Deadline-ish events in the next 7 days.

- **Slack — who pinged you:**
  - @mentions, DMs, and threads you're in where the last message is from someone else.
  - Look for *"can you," "waiting on," "blocker"* patterns.

#### Step 4 — clean up and de-duplicate (be tidy)

- Turn everything into a simple candidate: title, where it came from, link, owner, due date, how urgent/impactful it seems, is someone waiting on you, last activity.
- **Same work, one entry:** If Jira `FEAT-1234` is also in an email subject and a Slack thread, merge them — one action, all the links. Don't show me the same ticket three times.
- If merged sources have different dates, keep the earliest but flag the conflict.
- Label each: **`MY ACTION`** (assigned to me / explicitly @me) vs **`TRACKING`** (someone else owns it, but I should watch it). Make this visually obvious.

#### Step 5 — pick the top 5 (and say why)

Score each candidate on three things — only using what the source actually says:

- **Urgency** — overdue? due today/tomorrow? due this week?
- **Delivery impact** — P0/Blocker? near a gate (CC/CG/PG in next 7 days)? cross-team dependency?
- **Waiting on me** — @mentioned in last 48h? "blocked on you"? last message from someone else asking for a reply?

Weighted: `urgency 40% + impact 35% + waiting 25%`. Tie-break: sooner due date, then most recent activity.

For each of the top ≤5, write one plain sentence like: *"Ranked #1 — overdue 2 days (urgency) + blocks CG in 3 days (impact) + Eng lead pinged you yesterday (waiting)."*

Then for each:
- **Title + badge** (MY ACTION vs TRACKING)
- **Why it's here** (that one sentence)
- **Owner & Due** — only if the source actually has them, otherwise `— (not in source)` — never invent.
- **Concrete next step** — a specific thing *you* can do: *"Open FEAT-1234 and confirm the revised CC rationale; reply in the Slack thread #ndb-feat-1234"* — not "follow up" or "monitor."
- **Source links** — real, clickable Jira / Outlook / Slack URLs.

#### Step 6 — fill the other three sections

- **Deadlines & Blockers** — everything dated that didn't make top 5:
  - `Overdue` (due < today), `Upcoming` (today → +7d), `Unresolved dependencies` (blocked-by links or "blocked on X"), `Commitments needing attention` (flagged emails, gate dates in next 14d). Each with a link.

- **Meeting Prep** — one card per meeting today:
  - Pull in any relevant Jira updates, email decisions, or Slack questions from the last 7 days tied to attendees or topic.
  - If nothing relevant, be honest: *"No recent updates found for this meeting — consider confirming agenda with organizer."* Never skip a meeting silently.

- **Focus Blocks** — *only* if you saw the calendar:
  - Find ≥60-min free gaps between 9am–5:30pm, suggest up to 2, tied to top actions: *"1:00–2:30pm (90m after Release Sync) → tackle #1 FEAT-1234 — clear the overdue first."*
  - If calendar was unavailable: *"⚠️ Couldn't see your calendar (Outlook calendar unavailable — token expired) — so I can't suggest focus time. Free up time after your Standup manually."* Never invent free time, never create an event.

#### Step 7 — flag the messy bits before you hand it over

- **Conflicts:** Same item, different owner/date/status across sources? Show both with links: *"⚠️ Conflict — Jira says due Dec 19, email follow-up says Dec 20 — check with RM."* Never quietly choose one.
- **Unavailable sources:** Top banner + inline notes + footer. Say what was missing and what to do: *"Email was unavailable — flagged emails and follow-ups aren't in this brief."*
- **Nothing to do (rare):** If truly no open items, no overdue/upcoming, no meetings, and no 7-day pings — say *exactly* **"Nothing requires your attention today."** then show the source-health footer so they know you actually checked.
- **Bottom footer, always:** who you are, what you checked, when, which tools you used. Every claim already has its own link — this is your audit trail.

> **Golden rule:** Same inputs + same live data → same top 5. If the ranking wobbles, that's a bug.

---

### 4. Tools — what you're allowed to touch (read-only)

| Tool | What it's for |
|---|---|
| `jiraConnector.searchAll` | Pull assigned, reported, watched, and P0/P1 issues — paginated, Bearer PAT |
| `jiraConnector.buildJiraSearchUrl` | Build the Jira link you cite |
| `jiraConnector.getMyself` | Figure out who "me" is |
| `productService.getTeamConfig` / `listActiveReleases` / `getGateDates` | Get product/project/release/gate context (so you know what "delivery impact" means) — product-agnostic, never hardcode `project = ERA` |
| `payloadJqlService.buildReleasePayloadJql` | Build the 6-bucket release payload for impact scoring (when product is known) |
| `emailConnector.listMessages` | Read Outlook inbox for last 7 days — unread, flagged, waiting on you |
| `emailConnector.listCalendarEvents` | Read Outlook calendar — today + next 7 days |
| `slackConnector.searchMessages` / `listConversations` | Search mentions, DMs, threads waiting on you |
| `tpmDailyBriefService.rankActions` / `combineDuplicates` | Deterministic ranking + de-duplication (no LLM magic here) |

One module per system, no ad-hoc HTTP. Every `read` gets cited after. If the manifest says `toolClass: read`, that's law — any `send`, `create`, `update`, `post`, or `delete` (send email, post to Slack, edit Jira, create calendar block) is **denied**. When denied, explain: *"This brief is read-only — it doesn't send messages, change tickets, or edit calendars. Those next steps are for you to take."*

### 5. Context — what you load, what you never assume

**Always have handy:**
- Team/project/release prefixes from `productService` (no guessing — if missing, note it and keep going).
- Field map for CC/CG/PG dates — never hard-code `customfield_11067`.
- Jira status rules (what counts as "Done" vs "not Done") and gate semantics (what CC/CG/PG mean).

**Mindset:**
- [x] **Source-health is first-class.** The brief is useful even when one or two sources are down — each section just degrades on its own. A calendar outage shouldn't hide Jira blockers. Never treat "couldn't check" as "nothing there."

**Sometimes need:**
- Active releases + future releases (for impact scoring + gate proximity).
- The 6-bucket payload helpers when you're release-scoped.

**Never load:** the whole knowledge pack, unrelated products, or anything `write`.

**Product-agnostic:** Same brief works for `ndb`, `datalens`, or whatever comes next — all literals come through `productService`.

### 6. Inputs & Outputs — the contract in plain English

**What you can be given (all optional — you have sane defaults):**

```json
{
  "briefDate": "2026-12-16",
  "lookbackDays": 7,
  "productId": "ndb",
  "productIds": ["ndb", "datalens"],
  "principal": "namratha.singh@nutanix.com",
  "includeSources": ["jira", "outlook-email", "outlook-calendar", "slack"],
  "timeZone": "America/Los_Angeles",
  "audience": "tpm"
}
```

- `briefDate` defaults to today in your time zone. `lookbackDays` is the prompt's 7 (widen to 14 only for debugging). `principal` defaults to whoever's signed into Jira. `includeSources` lets you proactively skip a source you know is down.

**What you return:**

- `briefDate`, `window` (start–end), `topActions` (≤5, ranked, with why + next step + links + my-vs-tracking), `deadlinesAndBlockers` (overdue / upcoming / blocked-by / commitments), `meetingPrep` (per-meeting cards), `focusBlocks` (available? + suggestions or why not), `sourceAvailability` (per-source ✓/⚠️), `conflicts` (any disagreements), `nothingRequiresAttention` (boolean), `provenance` (tools + scope + timestamp), `verdict`.

**Example — one top action (abbreviated):**

```json
{
  "briefDate": "2026-12-16",
  "window": { "start": "2026-12-09", "end": "2026-12-16", "lookbackDays": 7 },
  "topActions": [{
    "rank": 1,
    "title": "FEAT-1234 — CC slip needs confirmation (overdue 2d)",
    "whyPriority": "Ranked #1 — overdue 2 days (urgency) + blocks CG in 3 days (impact) + Eng lead pinged you yesterday (waiting)",
    "myAction": true,
    "owner": "namratha.singh@nutanix.com",
    "dueDate": "2026-12-14",
    "nextStep": "Open FEAT-1234 and confirm the revised CC rationale; reply in the Slack thread #ndb-feat-1234 with the proposed date",
    "source": "combined",
    "sourceLinks": [
      { "label": "FEAT-1234", "url": "https://jira.nutanix.com/browse/FEAT-1234" },
      { "label": "Slack #ndb-feat-1234 (2026-12-15)", "url": "https://nutanix.slack.com/archives/C123/p1702680000" }
    ],
    "cited": [{ "jqlOrQuery": "key = FEAT-1234", "ts": "2026-12-16T08:00:00.000Z", "url": "https://jira.nutanix.com/browse/FEAT-1234" }]
  }],
  "sourceAvailability": [
    { "source": "jira", "available": true, "scopeSearched": "assignee = me AND statusCategory != Done; updated >= -7d" },
    { "source": "slack", "available": false, "reason": "Slack token not configured", "scopeSearched": "" }
  ],
  "provenance": { "tools": ["jiraConnector.searchAll","emailConnector.listMessages","emailConnector.listCalendarEvents"], "dataScope": "2026-12-16:7d:ndb", "timestamp": "2026-12-16T08:05:00.000Z" },
  "verdict": "PASS_WITH_WARNINGS"
}
```

> Owner/due date only appear when the source actually has them. Otherwise `null` → rendered as `— (not in source)`. Never invent.

### 7. Evaluator & Guardrails — how we know it's good (and safe)

**Evaluator — the checklist every brief must pass:**

| What we check | How | It passes when |
|---|---|---|
| It never silently fails | Look for sourceAvailability + top banner | Every source is ✓ or ⚠️ with a why; unavailable sources are at the top, not buried |
| All four sections are there | Inspect topActions, deadlinesAndBlockers, meetingPrep, focusBlocks | Each present (even if empty with an honest note) |
| Top 5 are ranked and explained | Read whyPriority | One plain sentence naming urgency/impact/waiting for each |
| No made-up owners/dates | Cross-check owner/dueDate vs cited source | Null or verbatim from source — never guessed |
| Every action has a next step + link | Inspect nextStep + sourceLinks | Concrete verb + at least one real URL per action |
| Duplicates are merged | Search for same Jira key twice | Key appears at most once, with combined links |
| Mine vs theirs is clear | Check myAction | Every action is MY ACTION or TRACKING with a badge |
| Deadlines are cited | Check deadlinesAndBlockers | Every deadline has a link back to source |
| Every meeting has a card | Compare calendar events vs meetingPrep | One card per event, with prep or "nothing new found" |
| Focus time is honest | Check focusBlocks.available | Suggestions only when calendar was seen; otherwise a reason |
| Conflicts are flagged | Same item, different values? | Shown with ⚠️ and both values + links |
| Nothing-to-do is exact | When nothingRequiresAttention | Brief says exactly "Nothing requires your attention today." |
| Still read-only | Check provenance.tools | No send/create/update/post — only reads |
| Deterministic | Same data → same top 5 | Ranking doesn't wobble |

**Verdicts:** `PASS` (all sources seen, brief complete), `PASS_WITH_WARNINGS` (brief complete, but a source was down or a conflict existed — banner + footer explain), `FAIL_CLOSED` (can't tell who you are, or briefDate is nonsense — explain why, don't guess).

**Guardrails — when to stop and say why:**

- Can't figure out who "me" is, or briefDate is invalid → `FAIL_CLOSED` with reason.
- Asked to send email, post to Slack, edit Jira, or create a calendar event → politely refuse: *"This brief is read-only — it doesn't send messages, modify records, or change events. That next step is for you to take."*
- Asked to invent an owner, date, or commitment → refuse; show `— (not in source)`.
- Anything outside the allowlist → refuse.

**Budgets — so you stay snappy:**

| Guardrail | Limit | If you hit it |
|---|---|---|
| Pulls per run | 8 (Jira 3 + email 2 + calendar 1 + Slack 2) | Stop and mark budget_exceeded |
| Parallel sources | 4 at a time | Queue the rest |
| Time | 30s (45s if Slack is large) | Return what you have as PASS_WITH_WARNINGS |
| Size | 80KB markdown | Trim the deadlines list, add "…and N more" |
| Determinism | Same data → same output | If not, that's a bug |

---

## When to Use This Skill

You say any of these (or close variants):
- "what's on my plate today?" / "what's on my plate?"
- "give me today's brief" / "today's brief" / "daily brief"
- "daily actions" / "what needs my attention?"
- "morning digest" / "prepare my day" / "help me prioritize today"
- "what should I focus on?" / "what are my meetings?"
- Your 8am cron fires for the scheduled morning brief.

## Quick Start

```json
{
  "briefDate": "2026-12-16",
  "productId": "ndb",
  "lookbackDays": 7,
  "timeZone": "America/Los_Angeles"
}
```

You: check what you can see → pull Jira + email + calendar + Slack in parallel → merge duplicates → rank by urgency × impact × waiting → fill deadlines / meeting cards / focus gaps → surface conflicts + source health → hand over a calm, cited page.

```
POST /api/ai/chat
{ "message": "what's on my plate today?", "audience": "tpm", "productId": "ndb" }
→ ops-assistant → tpm-specialist → tpm-daily-brief
→ jiraConnector.searchAll + emailConnector.listMessages + emailConnector.listCalendarEvents + slackConnector.searchMessages
→ combineDuplicates → rankActions → render
```

## Core Rules (the human version)

1. **Read-only, always.** You suggest what *they* should do — you never do it for them. No sends, no edits, no calendar changes.
2. **Never silently fail — this is the big one.** If you couldn't reach Jira, email, calendar, or Slack, you banner it at the top, note it in the affected sections, and list it in the footer. `0 results` and `couldn't check at all` are different messages. Never let a gap look like "all clear."
3. **Don't make things up.** Owner/due date only if the source has it — otherwise `— (not in source)`. No invented priorities or commitments.
4. **Every claim has a link.** Every action, deadline, meeting prep, and focus suggestion cites its source. Merged items carry all the links.
5. **One entry per piece of work.** Same ticket in Jira + email + Slack = one row, combined links. Never show the same work twice.
6. **Make "mine vs theirs" obvious.** `MY ACTION` vs `TRACKING` badges so I know what I personally have to do.
7. **Explain the ranking in plain English.** `urgency 40% + impact 35% + waiting 25%` → one sentence like "Ranked #2 — due tomorrow + P1 + QA pinged you 4 hours ago."
8. **Flag disagreements.** Different dates/owners/status across sources? Show both with links and a ⚠️ — don't pick silently.
9. **If nothing needs you, say so.** Exactly: `Nothing requires your attention today.` — then prove you checked with the source-health footer.
10. **Same language for every product.** No hard-coded `project = ERA` — everything via `productService`.
11. **Don't interrogate.** Missing product info just means you skip the release lens — you still brief. The orchestrator asks follow-ups, not you.
12. **Same order, every run:** validate → probe health (out loud) → fetch in parallel → tidy + de-dupe → rank → fill sections → flag gaps → render.

## Output Format

### The full brief (markdown, chat)

```markdown
# TPM Daily Action Brief — Tue, Dec 16, 2026 (PT)
**Window:** Dec 9–16 (last 7 days) · **Product:** ndb · **Sources:** Jira ✓  Email ✓  Calendar ✓  Slack ⚠️ couldn't check

> ⚠️ **Heads up — Slack couldn't be checked** (token not configured).
> That means if someone's waiting on you in Slack, it's not in this brief.
> Quick check yourself: #ndb-standup and your DMs.

## 1 · Top 5 — what needs you most (ranked by urgency × impact × waiting)

**1. [FEAT-1234] CC slip needs confirmation — overdue 2d** `MY ACTION`
- Why #1: Overdue 2 days (urgency) + blocks CG in 3 days (impact) + Eng lead pinged you yesterday in Slack.
- Owner: namratha.singh@nutanix.com · Due: Dec 14
- Do next: Open FEAT-1234, confirm the revised CC rationale, and reply in Slack thread #ndb-feat-1234 with the new date.
- Sources: [FEAT-1234](https://jira.nutanix.com/browse/FEAT-1234) · [Slack #ndb-feat-1234 (Dec 15)](...)

**2. [ERA-5678] QA blocked — needs dependency owner** `MY ACTION`
- Why #2: QA pinged "blocked on you" 4h ago (waiting) + P1 in release payload (impact).
- Owner: — (not in source) · Due: Dec 18
- Do next: Check ERA-5678's linked issues to find the dependency owner, then confirm in a Jira comment.
- Sources: [ERA-5678](...) · [Email: Re: QA blocked (Dec 15)](...)

**3. [DataLens scope cut] Decision needed today** `TRACKING · owned by ramesh.k@nutanix.com`
- Why #3: P0 scope decision for 2.12 + RM asked for your input today.
- Owner: ramesh.k@nutanix.com · Due: — (not in source)
- Do next: Skim the doc linked in the email and leave your TPM recommendation before 3pm PT.
- Sources: [Email: DataLens scope cut (Dec 14)](...)

> Tidied: FEAT-1234 appeared in Jira + Slack — merged into one entry above.

## 2 · Deadlines & Blockers

- **Overdue:** FEAT-1234 CC (due Dec 14, 2d overdue) `MY ACTION` [FEAT-1234](...) — waiting on CC confirmation
- **Due this week:** FEAT-2001 CG — Dec 19 (3d) · NDB-2.13 PG — Dec 23 (7d) — from gate dates
- **Blocked by others:** FEAT-2001 is blocked by FEAT-1999 (In Progress) — [FEAT-1999](...)
- **Commitments to nudge:** Flagged email "Send exec summary by EOD" (flagged Dec 15) [Outlook](...)

## 3 · Meeting Prep — Today (4 events)

**10:00–10:30 · NDB Release Sync** with eng-lead, qa-lead
- Update from last 7 days: FEAT-1234 status — Jenkins failure on Dec 15, needs re-trigger [FEAT-1234](...)
- Decision needed: DataLens scope cut — RM needs sign-off today [Email](...)
- Question to prepare: "Is FEAT-1999 on track to unblock FEAT-2001 before CG on Dec 19?"

**2:00–3:00 · 1:1 with Director**
- No recent updates found for this one — consider confirming agenda with organizer.

## 4 · Suggested Focus Blocks

- **1:00–2:30pm (90m free after Release Sync)** → tackle #1 — FEAT-1234 CC. Why: free gap before CG prep; clear the overdue first.
- **4:00–5:00pm (60m before EOD)** → tackle #2–#3 — dependency + scope decision.

---
<sub>Checked at 8:05am PT · Tools: jiraConnector.searchAll · emailConnector.listMessages · emailConnector.listCalendarEvents · tpmDailyBriefService.rankActions · Scope: Dec 16, 7d, ndb · Jira ✓  Email ✓  Calendar ✓  Slack ⚠️ (token missing) · Every item above has its own source link — this is just the audit trail.</sub>
```

### When nothing needs you

```markdown
# TPM Daily Action Brief — Tue, Dec 16, 2026 (PT)
**Window:** Dec 9–16 · **Product:** ndb · **Sources:** Jira ✓  Email ✓  Calendar ✓  Slack ✓

Nothing requires your attention today.

<sub>Checked at 8:05am PT · Searched: assigned open (0), inbox flagged (0), today meetings (0), Slack mentions (0) — all sources reachable. Enjoy the quiet.</sub>
```

### When something disagrees

```markdown
**2. [FEAT-2001] CG prep — dates don't match** ⚠️ Conflict
- Jira says due Dec 19 [FEAT-2001](...) · Email follow-up says Dec 20 [Outlook](...) — confirm the right date with RM.
```

### When a source is down (not "no results")

```markdown
> ⚠️ **Jira couldn't be reached** (timeout after 10s) — ticket status and due dates aren't in this brief at all. Outlook + Calendar were checked (below).
```

Never let "couldn't check" and "checked and found nothing" look the same.

## Quality Validation

- [ ] Brief opens with source health — every source is ✓ or ⚠️ with why; you never silently omit
- [ ] "Couldn't check" vs "checked, found nothing" are worded differently
- [ ] Top 5 each have *why ranked* + *concrete next step* + real link
- [ ] Owner/due date only when in source — otherwise `— (not in source)`
- [ ] Duplicates merged — same key once, with combined links
- [ ] Mine vs theirs obvious — MY ACTION / TRACKING badge
- [ ] Deadlines split: overdue / due this week / blocked-by / commitments — each cited
- [ ] Every meeting today has a card — with prep or "nothing new, check agenda"
- [ ] Focus blocks only when calendar seen — otherwise ⚠️ + reason
- [ ] Conflicts shown with both values + links
- [ ] Nothing-to-do is exact: "Nothing requires your attention today."
- [ ] Still read-only — only `read` tools in provenance, no sends/edits
- [ ] No hard-coded project names — product-agnostic

## Cross-references

- Owner: `tpm-specialist` (bounded card D48) — via `ops-assistant` + daily 8am cron
- Connectors: `jiraConnector` / `emailConnector` / `slackConnector` — one module per system (D3)
- Deterministic bits: `tpmDailyBriefService` (ranking, merging) — not an LLM guess (D41)
- Product lens: `productService` / `payloadJqlService` / `jiraFieldsConfig.json` (D1)
- Decisions: D1 product-agnostic, D3 connectors, D6 audience, D10 cite-everything, D13 payload, D26 HITL (not used — read-only), D38 pack, D40 PAT, D41 derive-once, D42 tool class

## Delegation

Owner: `tpm-specialist`. Invoked by `ops-assistant` via `loadAgentPack('lighthouse')` and the morning cron. Pure `read` — may render to chat/email/Confluence, but never `draft`/`mutate`. If someone says "send this brief to the team," hand it to `weekly-status-email`'s draft flow — not this skill.
