---
name: tpm-schedule
description: Manages TPM schedule CRUD, cron execution, and SchedulePage. Use when creating, editing, or troubleshooting scheduled TPM reports and phase fetches.
audience: tpm, portfolio_mgr, rm
---

# tpm-schedule

Creates, edits, tests and troubleshoots recurring runs of a TPM phase skill or `tpm-report` for one product/release scope. Schedules persist in `apps/delivery-ops/server/config/schedules.json`; a server-side runner fires them by weekly slot or cron expression in the schedule's timezone. Every create, update or delete writes that file, so it needs explicit human approval first (D26).

Sources: `apps/delivery-ops/server/routes/tpmSchedules.js`, `apps/delivery-ops/server/services/tpmScheduleRunner.js`, `apps/delivery-ops/server/utils/tpmSchedulesStore.js`, `apps/delivery-ops/client/src/components/SchedulePage.js`, `shared/src/types/tpmSchedule.ts`, `agent-pack/lighthouse/skills/tpm-contracts/contracts/tpm-schedule.json`.

## Quick start

1. Dry-run the draft: `POST /api/config/schedules/test-preview` with the payload below.
2. If `ok: true` and `warnings` is empty, show the `preview` to the user and get approval.
3. Save: `POST /api/config/schedules` with the same payload and an `x-username` header.

## Workflow

1. Collect `skill`, `tpmScope.productId`, `tpmScope.release` and either a weekly slot (`dayOfWeek`, `hour`, `minute`) or a 5-field `cron`, plus `tz`, `to`, `cc`, `deferAfterPg`.
2. If any required field is missing, ask for it. Take `productId` from the user or product config; never rely on the store's fallback default.
3. Run `test-preview` (new draft) or `POST /api/config/schedules/:id/test` (existing schedule). Neither writes `lastRun`.
4. If any `checks[].ok` is false, fix that field and re-run step 3.
5. If `preview.wouldSkip` is true, tell the user the release is past its Promotion Gate and the run will be skipped while `deferAfterPg` is on.
6. Present `preview.when`, scope, recipients and skill; wait for explicit approval.
7. Write with `POST` (create), `PUT /:id` (update) or `DELETE /:id`. The route calls `rebuildCronJobs()` after each write.
8. Confirm with `GET /api/config/schedules` and report the saved record's `when`.

## Inputs

| Field | Rule (from `validatePayload`) |
|---|---|
| `skill` | One of `tpm-execution`, `tpm-at-release`, `tpm-post-release`, `tpm-overall`, `tpm-report` |
| `tpmScope` | `{ productId, release, teamId? }`; `productId` and `release` required on create |
| `schedule` | `{ cron }` validated by `node-cron`, or `{ dayOfWeek 0–6, hour, minute }`; runner defaults `hour` 9, `minute` 0 |
| `tz` | IANA timezone; defaults to `UTC` |
| `to` / `cc` | `to` must contain `@` when set |
| `enabled`, `deferAfterPg`, `name` | Optional; `enabled` defaults to true |

Every non-GET call, including both test endpoints, needs an `Authorization` or `x-username` header (or `username` in the body); otherwise the route returns 401. `PUT` updates only `name`, `skill`, `tpmScope`, `schedule`, `tz`, `enabled`, `deferAfterPg`, `to`, `cc`.

## Outputs

- CRUD: the `TpmSchedule` record (`id`, `createdBy`, `createdAt`, `lastRun`, `nextRun`, `lastStatus`, `lastError`) plus a derived `when` string, e.g. `Mon 07:00 Asia/Kolkata` or `cron 0 7 * * 1 (UTC)`.
- Test: `{ ok, checks[{ id, label, ok, detail }], preview{ when, wouldSkip, wouldSkipReason, … }, dispatchResult, testedAt, warnings }`.
- Runner: `lastStatus` becomes `success`, `error` or `skipped` (`lastError: 'deferred after PG'`).

## Tools allowlist

- `GET /api/config/schedules` (read)
- `POST /api/config/schedules/test-preview`, `POST /api/config/schedules/:id/test` (dry-run; no store write)
- `POST /api/config/schedules`, `PUT /api/config/schedules/:id`, `DELETE /api/config/schedules/:id` (write; approval required)

## Guardrails

- Create, update, delete and enable/disable toggles change shared state: confirm with the user first (D26).
- `deferAfterPg` reads the latest `promotionGate1`–`promotionGate5` date under `releaseGateDates[release]` in `releaseVersionsEmailConfig.json`; if the release has no entry, the run is not deferred.
- `lastStatus: success` means the tick fired. A report is produced only when a dispatcher is registered on `global.__tpmSkillDispatch`; check that before telling the user a report went out.
- Skill names: the route accepts the five names above, while `TPM_SCHEDULABLE_SKILLS` in `shared/src/types/tpmSchedule.ts` lists `*-fetch` / `tpm-report-compose`. Use the route's names.
- Product, release and recipients come from the user or config (D1); no product names in schedule copy.

## Validate

1. Re-run the test endpoint after any edit; every check must be `ok` and `warnings` empty (or the skip acknowledged).
2. After saving, `GET` the list and confirm the record's `when`, `enabled` and `tz` match what the user approved.
3. To troubleshoot a run, read `lastRun`, `lastStatus` and `lastError` on the record.

## Example

Input: "Send the post-release fetch for release 2.9 every Monday 07:00 IST to tpm@example.com."

```json
{ "name": "Post-release weekly", "skill": "tpm-post-release",
  "tpmScope": { "productId": "<productId>", "release": "2.9" },
  "schedule": { "dayOfWeek": 1, "hour": 7, "minute": 0, "tz": "Asia/Kolkata" },
  "tz": "Asia/Kolkata", "enabled": true, "deferAfterPg": false, "to": "tpm@example.com" }
```

Output after approval and save: `201 { schedule: { id, …, when: "Mon 07:00 Asia/Kolkata" } }`.

UI: `SchedulePage` at `/schedules` (permission `release_versions_view`) wraps the same endpoints. Plan: `docs/tpm-agent-plan.md`.
