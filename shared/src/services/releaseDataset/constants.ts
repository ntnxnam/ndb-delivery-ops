import { MOVED_OUT_COMPONENT } from '../payloadJqlService.js';

// ── Constants (port of data_layer.py constants) ────────────────────────────

/**
 * JIRA fields requested on the main fetch. Kept identical to the Python
 * FIELDS constant so the row shape lines up.
 */
/**
 * Fields fetched for every ticket in the release dataset — applies to ALL issue
 * types (Bug, Task, Spike, Story, Blog, PoC, Sub-task, Epic, FEAT, etc.).
 *
 * Rule of thumb: if any downstream consumer (retrospective, velocity chart,
 * gantt, naughty list) needs a field, it belongs here.
 *
 * Custom field IDs per jiraFieldsConfig.json / teamBoardConfig.json.
 * TODO(D1): move IDs to productService so non-NDB tenants can override.
 */
export const RELEASE_DATASET_FIELDS = [
  // ── Core identity ──────────────────────────────────────────────────────────
  'summary',      // ticket title — all types need this for display
  'issuetype',
  'status',
  'statusCategory',
  'resolution',
  'resolutiondate',
  'created',
  'updated',
  'fixVersions',
  'labels',
  'components',   // JIRA system Components field (team/area tagging)
  'priority',
  'assignee',

  // ── Effort / velocity ──────────────────────────────────────────────────────
  // Applies to Bug, Task, Spike, Story, PoC, Blog, Sub-task, Unit Test, etc.
  'customfield_10002', // Story Points (teamBoardConfig.json: storyPointsFieldId)

  // ── Date fields by issue type (per jira-date-hierarchy.mdc) ───────────────
  'duedate',           // Epic → Due Date is the Epic's timeline end point

  // Gate dates — non-null on FEAT/Initiative/X-FEAT/Capability tickets only.
  'customfield_11067', // Code Complete Date        (jiraFieldsConfig: checkpointDates.codeComplete)
  'customfield_35863', // Commit Gate Estimation     (jiraFieldsConfig: checkpointDates.commitGate)
  'customfield_35864', // Promotion Gate Estimation  (jiraFieldsConfig: checkpointDates.promotionGate)
  'customfield_11068', // Test Plan Date             (jiraFieldsConfig: checkpointDates.testPlan)
  'customfield_13861', // FS/DS Done Date            (jiraFieldsConfig: checkpointDates.fsdsDone)
  'customfield_45660', // Status Update Last Updated Date (jiraFieldsConfig: checkpointDates.statusUpdateDate)

  // ── Parent / hierarchy links ───────────────────────────────────────────────
  // Together these reconstruct FEAT → Epic → Spike/Story/Bug/Task chains from
  // the flat dataset without extra JIRA calls.
  // If these return null after a fresh fetch, verify IDs via:
  //   GET /rest/api/2/field  →  search for "Epic Link" and "Parent Link"
  //   GET /rest/api/2/issue/{key}?expand=names  →  spot-check a known Epic
  'parent',            // Immediate parent (standard JIRA field; populated for
                       //   sub-tasks and portfolio-direct children)
  'customfield_20363', // Portfolio Parent Link (JPO) — links Epics → FEAT/Initiative
                       //   (jiraFieldsConfig: relationships.parentLink)
  'customfield_10361', // Epic Link — links Task/Bug/Test/UnitTest → their Epic
                       //   Nutanix JIRA field ID (NOT customfield_10017 Atlassian default)
                       //   (jiraFieldsConfig: relationships.epicLink)

  // ── People (non-null primarily on Feature/Initiative tickets) ──────────────
  'customfield_10860', // QA Contact     (jiraFieldsConfig: people.qaContact)
  'customfield_27764', // TPM Owner      (jiraFieldsConfig: people.tpmOwner)
  'customfield_11065', // Test Lead      (jiraFieldsConfig: people.testLead)
  'customfield_11861', // GUI Lead       (jiraFieldsConfig: people.guiLead)
  'customfield_51460', // Team Members   (jiraFieldsConfig: people.teamMembers)
  'customfield_11260', // PM Owner       (jiraFieldsConfig: people.pmOwner)

  // ── Content / indicators (Feature/Initiative level) ────────────────────────
  'customfield_23073', // Status Update           (jiraFieldsConfig: content.statusUpdate)
  'customfield_38460', // Executive Status Update (jiraFieldsConfig: content.executiveStatusUpdate)
                       //   ADF field — use extractTextFieldValue() to get plain text
  'customfield_23560', // Risk Indicator          (jiraFieldsConfig: indicators.riskIndicator)
                       //   Values: Green / Yellow / Red

  // ── Document links (Feature/Initiative level) ──────────────────────────────
  'customfield_14463', // Link to Requirements (jiraFieldsConfig: links.requirementsLink)
  'customfield_31460', // TCMS Link            (jiraFieldsConfig: links.tcmsLink)
  'customfield_14464', // Link to Design Doc   (jiraFieldsConfig: links.designDocLink)
  'customfield_14465', // Link to Test Plan    (jiraFieldsConfig: links.testPlanLink)
  'customfield_55662', // Link to CG checklist (jiraFieldsConfig: links.cgChecklistLink)
  'customfield_55663', // Link to PG checklist (jiraFieldsConfig: links.pgChecklistLink)
  'customfield_47780', // Risk Assessment      (jiraFieldsConfig: indicators.riskAssessment)
  'customfield_55664', // Path to Green        (jiraFieldsConfig: indicators.pathToGreen)

  // ── Sprint (NDB board uses non-standard field ID) ──────────────────────────
  'customfield_10360', // Sprint (NDB board — teamBoardConfig: sprintFieldId)
                       //   NOT customfield_10020 (Atlassian default) or
                       //   customfield_10021 (multi-sprint boards)
] as const;

/** Default page size — matches Python's PAGE_SIZE. */
export const DEFAULT_PAGE_SIZE = 500;

/** Default per-component max issue cap. */
export const DEFAULT_MAX_ISSUES_PER_BUCKET = 20_000;

/** Concurrency for the bucket fetch. Always 1 — parallel /search trips JIRA 429. */
export const DEFAULT_FETCH_CONCURRENCY = 1;

/** Pause between sequential JIRA searches so a wave does not burst the rate limit. */
export const BETWEEN_SEARCH_MS = 250;

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * History-scan buckets whose first /search page routinely exceeds the
 * connector default of 30s. Used by fetchReleaseData unless the caller
 * passes an explicit perPageTimeoutMs.
 */
export const SLOW_BUCKETS = new Set<string>([
  MOVED_OUT_COMPONENT,
]);

/** Per-page timeout for SLOW_BUCKETS. Still under nginx's 300s proxy window. */
export const SLOW_BUCKET_TIMEOUT_MS = 120_000;
