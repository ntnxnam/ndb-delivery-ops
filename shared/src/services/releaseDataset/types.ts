// ── Gate date history types ────────────────────────────────────────────────

/**
 * One point in a gate-date slip timeline.
 * `value` is the date that was SET at this moment (i.e. the `toString`
 * value from the JIRA changelog item). `changedAt` is the ISO timestamp
 * of the changelog history entry — when the change was made.
 */
export interface GateDateHistoryEntry {
  value: string;     // YYYY-MM-DD
  changedAt: string; // ISO-8601 timestamp
}

/**
 * Full slip trail for a Feature/Initiative/X-FEAT/Capability ticket.
 * Each array is oldest-first; the LAST entry is the current value.
 */
export interface GateDateHistory {
  codeComplete: GateDateHistoryEntry[];   // CC date (customfield_11067) changes
  commitGate: GateDateHistoryEntry[];     // CG date (customfield_35863) changes
  promotionGate: GateDateHistoryEntry[];  // PG date (customfield_35864) changes
}

// ── The canonical row shape ────────────────────────────────────────────────

/**
 * One row of the processed dataset. Field names match the Python
 * `_ticket_from_issue` dict keys EXACTLY so downstream code that
 * consumes the dataset doesn't need any translation layer.
 *
 * `Components` is the canonical bucket tag (comma-joined when a ticket
 * lives in multiple buckets, e.g. `"top_level_projects,wishlist"`).
 * `JIRA Components` is the unrelated JIRA-system Components field
 * (preserved with the legacy name despite the collision).
 */
export interface ProcessedTicket {
  'Issue Key': string;
  Summary: string;
  'Issue Type': string;
  Status: string;
  'Status Category': string;
  Resolution: string;
  'Fix Version': string;
  'All Fix Versions': string;
  'Resolved Date': string | null;
  'Created Date': string | null;
  'Updated Date': string | null;
  'Closed Date': string | null;
  'Release Name': string;
  Labels: string;
  Components: string;
  'JIRA Components': string;
  'Primary Component': string;
  Priority: string;
  Assignee: string;
  /**
   * Story Points (customfield_10002). Non-null on any issue type that has
   * story points set — Bug, Task, Spike, Story, PoC, Blog, Sub-task, Unit Test.
   * Used by all velocity calculations (sprint-velocity-types.mdc).
   */
  'Story Points': number | null;
  /** Due Date. Non-null on Epic tickets only (per jira-date-hierarchy.mdc). */
  'Due Date': string | null;
  /** Code Complete Date from customfield_11067. Non-null on FEAT/Initiative/X-FEAT/Capability tickets only. */
  'CC Date': string | null;
  /** Commit Gate Ready Estimation Date from customfield_35863. */
  'CG Date': string | null;
  /** Promotion Gate Ready Estimation Date from customfield_35864. */
  'PG Date': string | null;
  /**
   * Immediate parent issue key (standard `parent` JIRA field).
   * Populated for sub-tasks and direct children of portfolio-tier issues.
   * Used together with `Portfolio Parent Key` to reconstruct the
   * FEAT → Epic → child hierarchy entirely from the bundle.
   */
  'Parent Key': string | null;
  /**
   * Portfolio Parent Link (customfield_20363).
   * Non-null on Epic tickets — links the Epic back to its parent FEAT/Initiative.
   */
  'Portfolio Parent Key': string | null;
  /**
   * Epic Link (customfield_10361 in Nutanix JIRA).
   * Non-null on Task, Bug, Test, Unit Test, and similar leaf issue types
   * that live under an Epic. Pair with `Portfolio Parent Key` on the Epic
   * to resolve the full chain to a FEAT without extra JIRA calls.
   */
  'Epic Link Key': string | null;
  /**
   * Last Resolved Date — the most-recent timestamp where the ticket's
   * status transitioned **to** "Resolved". Populated by the changelog
   * enrichment pass for Bug, Improvement, and Test tickets.
   * Distinct from `Resolved Date` (which is JIRA's `resolutiondate` field
   * and reflects only the first time a resolution was set).
   * Use this field for QA verification sprint assignment.
   */
  'Last Resolved Date': string | null;
  /**
   * Reopen Count — number of times the ticket transitioned FROM
   * "Resolved" or "Closed" back to an open/active state.
   * Quality signal: high reopen counts indicate poor fix quality or
   * insufficient test coverage. Populated by the changelog enrichment
   * pass for Bug, Improvement, and Test tickets.
   */
  'Reopen Count': number;

  // ── Gate date slip history (Feature / Initiative / X-FEAT / Capability) ──────
  /**
   * Chronological trail of CC / CG / PG date changes.
   * Each entry is { value: "YYYY-MM-DD", changedAt: ISO } — the date that
   * was SET at that point in time (i.e., the `toString` value from the
   * JIRA changelog item). Oldest → newest ordering.
   *
   * Populated by the `enrichGateDateHistory` pass during sync. Null for
   * all issue types that are not Feature / Initiative / X-FEAT / Capability.
   *
   * Derived fields (`CC Slip Count`, `CC Slip Days`, `Declared CC`,
   * `Final CC`) are computed in processMaster from this array.
   */
  'Gate Date History': GateDateHistory | null;

  // ── Additional date fields ───────────────────────────────────────────────
  /** Test Plan Date (customfield_11068). Non-null on FEAT/Initiative tickets. */
  'Test Plan Date': string | null;
  /** FS/DS Done Date (customfield_13861). Non-null on FEAT/Initiative tickets. */
  'FS/DS Done Date': string | null;
  /** Status Update Last Updated Date (customfield_45660). */
  'Status Update Date': string | null;

  // ── People (non-null primarily on Feature/Initiative tickets) ─────────────
  /** QA Contact (customfield_10860). */
  'QA Contact': string;
  /** TPM Owner (customfield_27764). */
  'TPM Owner': string;
  /** Test Lead (customfield_11065). */
  'Test Lead': string;
  /** GUI Lead (customfield_11861). */
  'GUI Lead': string;
  /** PM Owner (customfield_11260). */
  'PM Owner': string;

  // ── Content / indicators (Feature/Initiative level) ───────────────────────
  /** Status Update text (customfield_23073). */
  'Status Update': string;
  /** Executive Status Update plain text extracted from ADF (customfield_38460). */
  'Executive Status Update': string;
  /** Risk Indicator (customfield_23560). One of: Green | Yellow | Red | ''. */
  'Risk Indicator': string;
  /** Risk Assessment (customfield_47780). */
  'Risk Assessment': string;
  /** Path to Green (customfield_55664). */
  'Path to Green': string;

  // ── Document links (Feature/Initiative level) ──────────────────────────────
  /** Link to Requirements (customfield_14463). */
  'Requirements Link': string;
  /** TCMS Link (customfield_31460). */
  'TCMS Link': string;
  /** Link to Design Doc (customfield_14464). */
  'Design Doc Link': string;
  /** Link to Test Plan (customfield_14465). */
  'Test Plan Link': string;
  /** Link to CG checklist (customfield_55662). */
  'Link to CG checklist': string;
  /** Link to PG checklist (customfield_55663). */
  'Link to PG checklist': string;

  // ── Sprint (raw sprint name from the NDB board field) ─────────────────────
  /** Sprint name raw from customfield_10360 (NDB board). Used for display; Sprint Number is derived separately. */
  'Sprint Name': string;
}

/**
 * Result of a single-release fetch. `error` is the first bucket-fetch
 * error encountered (we keep going through the other buckets so a
 * partial dataset still lands); `bucketCounts` is per-bucket
 * (incl. sidecars) so callers can verify expected coverage.
 */
export interface FetchReleaseResult {
  release: string;
  tickets: ProcessedTicket[];
  bucketCounts: Record<string, number>;
  error: string | null;
  /** Per-bucket fetch failures. Empty when every bucket succeeded. */
  bucketErrors: Record<string, string>;
}

export interface FetchReleaseOptions {
  /**
   * Optional JIRA project key. When set, ALL bucket queries are scoped to
   * `project = X AND (...)` (engineering-only view). When omitted (default),
   * the full Release Payload is fetched across all projects (ERA, FEAT,
   * TECHPUBS, etc.).
   */
  projectKey?: string;
  /**
   * Label prefix for wishlist / deferred / extension sidecars (D1 — Python
   * hardcoded `ndb`). Required.
   */
  labelPrefix: string;
  /**
   * Unreleased JIRA versions that are NOT active releases. Used to build
   * the Group 3 (long-term funded) fetch. Obtain at sync time from
   * `jira.getProjectVersions(projectKey)` filtered to `released=false` and
   * NOT in the currently active release set.
   *
   * When empty or omitted, Group 3 is skipped entirely.
   */
  futureReleases?: string[];
  /** Page size for the per-bucket searchAll. Default 500. */
  pageSize?: number;
  /** Max issues per bucket safety cap. Default 20,000. */
  maxIssuesPerBucket?: number;
  /**
   * Ignored — fetches always run one JIRA search at a time. Parallel
   * /search trips HTTP 429. Kept on the options type so callers don't break.
   */
  concurrency?: number;
  /** Progress hook, see `FetchBucketOptions.onProgress`. */
  onProgress?: (bucketName: string, status: string, detail: string) => void;
  /**
   * Mark this release as a catch-all planning version (e.g. "master",
   * "Era Future"). When true:
   *
   *   1. `moved_out` bucket is skipped entirely — `fixVersion was master`
   *      scans all JIRA history and times out; semantically it means "every
   *      ticket ever committed to a release" which is not actionable.
   *   2. `work_toward_standalone_epic` uses a recency-bounded variant
   *      (`AND updated >= startOfYear(-1)`) to avoid the >20,000-issue limit
   *      caused by thousands of inactive epics accumulated in master.
   *   3. `direct_tickets` uses a simplified variant (`fixVersion = master`
   *      only, dropping `fixVersion was` and `affectedVersion`) for the
   *      same reason.
   */
  isCatchAllVersion?: boolean;
  /**
   * When set, only the named buckets in this list are fetched.
   * All others in the fetch plan are skipped. Used by the cell-sync
   * path (`syncReleaseBucket`) to re-fetch a single bucket without
   * triggering a full release re-fetch.
   *
   * When omitted or empty, all buckets are fetched (normal behaviour).
   */
  bucketFilter?: string[];
  /**
   * Per-request timeout override for all buckets (milliseconds).
   * When omitted the connector default (30 s) is used for cheap buckets;
   * history-scan buckets in SLOW_BUCKETS (`moved_out`) get 120 s.
   */
  perPageTimeoutMs?: number;
  /**
   * Team JIRA base filter. Wrapped onto every bucket JQL the same way
   * KPIs already wrap `(${baseFilter}) AND (${query})`.
   */
  baseFilter?: string;
}
