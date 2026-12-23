/**
 * Product config — the per-product registry.
 *
 * Per D1 (product-agnostic by design) and D5 (product-aware config, not
 * full multi-tenancy), each product (NDB, DataLens, NCM, …) has a config
 * entry. Services consult productService to resolve product-specific
 * values; no NDB-specific strings live in code.
 *
 * The on-disk file is `apps/delivery-ops/server/config/teamBoardConfig.json`
 * (legacy name). Each "team" entry in that file IS a product in the new
 * model.
 */

import type { AudienceId } from './audience.js';

/**
 * Custom-field overrides per product. If a key is absent, the global
 * default from `JiraGlobalConfig` is used (e.g. `sprintFieldId`,
 * `storyPointsFieldId` at the top of `teamBoardConfig.json`).
 *
 * Per `minimal-architecture.mdc` hard line #3, customfield IDs only
 * appear in this config — never inline in services.
 */
export interface ProductCustomFields {
  sprintFieldId?: string;
  storyPointsFieldId?: string;
  /** Code Complete date (Nutanix-wide default: customfield_11067) */
  codeCompleteDateFieldId?: string;
  /** Commit Gate Ready Estimation Date (default: customfield_35863) */
  commitGateDateFieldId?: string;
  /** Promotion Gate Ready Estimation Date (default: customfield_35864) */
  promotionGateDateFieldId?: string;
  /** Status Update text (default: customfield_23073) */
  statusUpdateFieldId?: string;
  /** Status Update Date (default: customfield_45660) */
  statusUpdateDateFieldId?: string;
  /** Risk Indicator (default: customfield_23560) */
  riskIndicatorFieldId?: string;
  /** Risk Assessment (default: customfield_47780) */
  riskAssessmentFieldId?: string;
  /** Path to Green (default: customfield_55664) */
  pathToGreenFieldId?: string;
  /** Executive Status Update (default: customfield_38460) */
  executiveStatusUpdateFieldId?: string;
  /** Generic extension point for per-product field overrides */
  extras?: Record<string, string>;
}

/**
 * Per-audience overrides per product. e.g. NDB's Team Executive has a different
 * name than DataLens's Team Executive; the renderer reads display names from here.
 */
export interface AudienceOverrides {
  /** Display name of the recipient ("Hi <recipientName>,") */
  recipientName?: string;
  /** Email address for digests (if differs from default routing) */
  recipientEmail?: string;
  /** Override for the audience's preferred chart style */
  chartStyle?: 'compact' | 'detailed';
}

export interface ProductConfig {
  /** Stable lowercase id used throughout the platform (e.g. 'ndb') */
  id: string;
  /** Display name for UI/reports (e.g. 'NDB', 'DataLens', 'NCM') */
  name: string;
  /** JIRA Agile board ID, or null if the product has no dedicated board */
  boardId: number | null;
  /**
   * Main JIRA project of the base-filter tickets (e.g. 'ERA'). Release
   * versions are listed from this project.
   */
  projectKey: string;
  /** Optional feature-root project key (e.g. FEAT for NDB feature roots). */
  featureProjectKey?: string;
  /**
   * Base JQL filter for product-scoped queries. Already excludes Done
   * (statusCategory != Done) for active-work queries. The sprint scope is
   * derived from it (see `sprintScopeFromBaseFilter`).
   */
  baseFilter: string;
  /** Saved-filter for SoS roll-up (subset of team work), e.g. `filter = "NDB-All-SoS"` — canonical per jira-sos-and-base-filters.md — required at team setup (was optional before 2026-12-15) */
  sosBaseFilter?: string;
  /** Confluence base pageId where weekly status base pages are created (numeric string, e.g. "577849390") — required at team setup (new 2026-12-15) — accepts page URL or pageId, stored as pageId */
  confluenceWeeklyBasePageId?: string;
  /** Auto-generated base JQL (new) — mirrors baseFilter for downstream compat */
  base_jql?: string;
  /** Whether team lives in shared project only (true) or has private custom project(s) */
  is_shared_project?: boolean;
  /** Comma-separated private project keys (e.g. "ERA,NDBECO") when is_shared_project==false */
  custom_project_key?: string | null;
  /** Flat component list used for JQL (ENG+horizontal filtered) */
  components?: string[];
  /** Outlook DL emails for leadership notifications */
  leader_outlook_dls?: string[];
  /** Per-row contacts: Team/Serv/Doc/Security/Legal/Documentation/Trade Compliance/Others */
  contacts?: Record<string, { entries: string[]; isDL: boolean; dotted?: boolean }>;
  /**
   * Components in the feature project, keyed by component name, each
   * listing its Primary Component children.
   */
  featureComponents?: Record<string, string[]>;
  /** Per-product custom-field overrides; falls back to global defaults */
  customFields?: ProductCustomFields;
  /** Per-product, per-audience overrides */
  audienceOverrides?: Partial<Record<AudienceId, AudienceOverrides>>;
  /** Confluence space key for product-scoped page operations */
  confluenceSpaceKey?: string;
  /** Per-team release base filters + default version (A16: moved from releaseVersionsColumnsConfig.json) */
  releaseColumns?: {
    releaseBaseFilters?: Record<string, string>;
    defaultReleaseVersion?: string;
  };
  /** GitHub org/repo names for the githubConnector (Phase D2+) */
  githubOrgs?: string[];
  githubRepos?: string[];
  /**
   * Lowercase label-prefix used in JIRA labels to anchor product payload
   * (e.g. `ndb-2.11-must-have`, `datalens-x-wishlist`). Consumed by
   * `payloadJqlService` and `releaseDatasetService` wishlist/deferred
   * sidecars. Defaults to `id` when absent.
   */
  labelPrefix?: string;
  /**
   * Uppercase release-name prefix used by `releaseClassificationService`
   * to parse `NDB-2.11`, `DataLens-X`, etc. Defaults to `name` when
   * absent (NDB → "NDB", DataLens → "DataLens").
   */
  releasePrefix?: string;
  /**
   * Exact JIRA version names that are always included in the sync,
   * regardless of whether they match `releasePrefix`. Used for special
   * planning versions such as `"master"` or `"Era Future"` that don't
   * carry the product prefix but belong to the product's dataset.
   */
  activeVersionNames?: string[];
  /**
   * Sprint calendar (S1 anchor + sprint length in days). Required by
   * `sprintsService` and `releaseDatasetService` derived columns. No
   * default — must be explicitly configured per product because cadence
   * varies and there's no safe fallback.
   */
  sprintCalendar?: {
    s1StartIso: string;
    sprintDays: number;
  };
  /**
   * Non-engineering companion projects shown in retrospective readiness views.
   * These are checkpointed at PG and hard-gated at GA by default.
   */
  companionDisciplines?: Array<{
    projectKey: string;
    label: string;
    hardGate?: 'PG' | 'GA';
  }>;
  /**
   * JIRA project keys used to validate that selected FEAT components also
   * exist (same name) as companion/dependent project components.
   */
  companionComponentProjects?: string[];
  /** Leadership tree for director/exec attribution (dev leadership chain) */
  leadership?: {
    depth: number;
    root: LeadershipNode;
  };
  /**
   * TCMS (test-case management) per-product config. Both fields required
   * for TCMS enrichment; when absent the UI hides TCMS links and the
   * server short-circuits fetches (returns null tables).
   */
  tcms?: {
    baseUrl?: string;
    projectSegment?: string;
    releasePrefixes?: string[];
  };
  /**
   * Per-component ownership override: component name or regex pattern → {owner, ownerDisplayName}.
   * Keys may be literal names ("NDB"), regex strings ("DB.*"), or /regex/ literals. Matched via
   * shared/src/domain/componentReportDerive matchComponentOwnership (exact → regex → case-insensitive).
   * @example {"NDB":{"owner":"akshay","ownerDisplayName":"Akshay"}}
   */
  componentOwnership?: Record<string, { owner: string; ownerDisplayName: string }>;
  /**
   * Release project registry — primary + companion JIRA projects for
   * fixVersion/filter chains. Per-product; no NDB fallback.
   * NDB: primary ERA + 6 companions (FEAT,SDL,LBDR,TECHPUBS,LEG,SR).
   */
  releaseProjects?: {
    primary: string;
    companions: string[];
  };
  /** JIRA project-key prefixes that indicate an NDB-family linked fix (e.g. NDB, NDB-, ERA). Per-product. */
  gapProjectPrefixes?: string[];
  /**
   * Home JIRA projects for dependency-view ownership — e.g. NDB ["NDB","ERA","FEAT"].
   * Per-product; never falls back to hardcoded NDB literals.
   */
  homeProjects?: string[];
  /** Per-team dependency view (A17) — ndbProjects, releases, alignedTrains, projectSpanHints; missing→ [] hide */
  dependencyView?: DependencyViewConfig;
  /** Per-team CFD/CFI config (A20) — teams map; org-wide thresholds/customFields/jiraBaseUrl stay global */
  cfdcfi?: { teams?: Record<string, Record<string, unknown>> };
  /**
   * Suggested component values for TeamForm autocomplete (replaces
   * client/src/config/teamComponentsConfig DEFAULT_KNOWN_COMPONENTS).
   * Per-product; no NDB fallback. NDB has 23, others may be [] (new product onboarded via config page has none yet).
   * Returns [] when absent/empty — never throws.
   */
  suggestedComponents?: string[];
  /**
   * Dedicated-project component inventory for private-project teams
   * (replaces DEFAULT_ERA_DEDICATED_COMPONENTS, 39 entries for NDB's ERA).
   * Per-product; only NDB has this (empty list = no dedicated inventory).
   */
  dedicatedComponents?: string[];
  /**
   * Capacity planning config (Inc 3, spec §6). Optional per-team, edited in
   * TeamForm Admin, read via productService/teamConfig loader. Missing fields
   * → defaults or [], never throw, never fall back to any product's values.
   */
  capacity?: CapacityConfig;
  /**
   * Release gate dates — per-team A15. Key = release version (e.g. NDB-3.0),
   * value = gate map { ecDate, ccm1Gate, commitGate1, promotionGate1, ga1, … }
   * plus optional devDRIs/qaDRIs/released metadata. Global checkpointDates
   * (customfield IDs) stays org-wide in releaseVersionsEmailConfig.json.
   * Missing → {} (banner), never throw.
   */
  releaseGateDates?: Record<string, Record<string, unknown>>;
  /** Release email CC — per-team A18: defaultCC, mustFixLeadershipCC, versionDRIs. Missing → banner. */
  releaseEmailCC?: ReleaseEmailCC;
  /** Email Sender CC — per-team A24: defaultCC; projectTeamFields org-wide stays global. */
  emailSenderCC?: { defaultCC?: string[] };
  /** Generic Emailer CC — per-team A25: defaultCC, optionalCCRecipients; projectTeamFields org-wide stays global. */
  genericEmailerCC?: { defaultCC?: string[]; optionalCCRecipients?: string[] };
  /** OnCall per-team (A19) — onCallProject + reportDefaults; customfield ids + jiraBaseUrl stay global in oncallConfig.json */
  oncall?: { onCallProject?: string; reportDefaults?: { to?: string[]; cc?: string[] } };
  /** Quality Loop per-team (A21) — products.* {jiraProjectsForVersions/releasePrefix/labelPrefix}; stages thresholds org-wide stay global */
  qualityLoop?: QualityLoopConfig;
  /** System-Test scale per-team (A22) — releases, carryPairs, stPulse.labels, teamCode; anyRegressionJql stays global */
  systemTest?: { releases?: string[]; carryPairs?: string[][]; teamCode?: string; stPulse?: { labels?: string[] }; defaultCurrentRelease?: string; defaultCompareRelease?: string; componentReleases?: string[] };
  /** Leader org tree per-team (A26) — root/rootChain/leaders with managers→reports for SoS-by-Leader; leadership stays separate for hierarchy gating */
  leaderOrg?: { root?: string; rootChain?: unknown[]; leaders?: unknown[] };
  /** Companion ticket templates per-team (A28) — each with {{version}} interpolation; empty → no companion tickets, never throw */
  companionTemplates?: CompanionTemplate[];
}

export interface CompanionTemplate {
  id: string;
  projectKey: string;
  summaryTpl: string;
  descriptionTpl?: string;
  issuetype?: string;
  fixVersionFromRelease?: boolean;
  labels?: string[];
  priority?: string;
}

export interface QualityLoopConfig {
  products?: Record<string, { jiraProjectsForVersions?: string[]; releasePrefix?: string; labelPrefix?: string; displayName?: string }>;
}

export interface ReleaseEmailCC {
  defaultCC?: string[];
  mustFixLeadershipCC?: string[];
  versionDRIs?: Record<string, string[]>;
}

export interface CapacityRole {
  key: string;
  label: string;
  pct: number;
  kind: 'dev' | 'qa' | 'lead';
}

export interface CapacityTshirt {
  size: string;
  minWeeks: number;
  maxWeeks: number;
}

export interface CapacityGate {
  key: string;
  label: string;
}

export interface CapacityConfig {
  enabled?: boolean;
  fyStartMonth?: number;
  roles?: CapacityRole[];
  tshirt?: CapacityTshirt[];
  gates?: CapacityGate[];
  reservePct?: number;
  demandJql?: string;
  fields?: Record<string, string>;
  ktloJql?: string;
  ktloAvgEffortDays?: number;
  doneRules?: { dev?: Array<{ types?: string[]; statuses?: string[] }>; qa?: Array<{ types?: string[]; statuses?: string[] }> };
  workstreams?: string[];
}

export interface DependencyViewConfig {
  ndbProjects?: string[];
  releases?: string[];
  alignedTrains?: Record<string, { train?: string; trainSlug?: string; displayName?: string; status?: string; statusLabel?: string; notes?: string; partnerVersions?: string[]; confluenceUrl?: string | null }>;
  projectSpanHints?: { ndb?: string[]; nutanix?: string[]; global?: string[]; notes?: string };
}

export interface LeadershipNode {
  displayName: string;
  handle: string;
  orgGroup: string;
  responsibility?: string;
  /** Soft-line report (display / escalation); root is never dotted */
  dotted?: boolean;
  children?: LeadershipNode[];
}

/**
 * Global config shared across all products (top of teamBoardConfig.json).
 * Used as defaults when ProductCustomFields omits a key.
 */
export interface JiraGlobalConfig {
  sprintFieldId: string;
  storyPointsFieldId: string;
  /** Status name that means "Done / Closed / Completed" */
  completedStatusName: string;
  /** Status name for tickets in QA / Resolved waiting for verification */
  pendingQAStatusName: string;
}

/**
 * The top-level shape of teamBoardConfig.json.
 */
export interface ProductRegistry extends JiraGlobalConfig {
  _schema_version?: string;
  _description?: string;
  teams: ProductConfig[];
  defaultTeamId: string;
}

/**
 * The session-scoped active-product set (per D5). A user picks one or
 * more products in the top-bar product picker; every service call
 * receives this set.
 */
export interface ActiveProductSet {
  productIds: string[];
  /** Optional default: the user's primary product for unscoped queries */
  primary?: string;
}
