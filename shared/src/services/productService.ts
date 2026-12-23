/**
 * productService — the foundation of product-agnostic operation.
 *
 * Per D1 (product-agnostic by design) and `agent-pack/rules/product/product-agnostic.md`, every
 * service that touches external systems resolves product-specific values
 * through this service. No NDB-specific strings live outside the config
 * file `teamBoardConfig.json` and this service.
 *
 * Responsibilities:
 *   - Load the on-disk product registry once at startup, cache in memory
 *   - Resolve product config by id
 *   - Return JIRA project key(s) for a product
 *   - Return custom-field IDs (with per-product overrides on top of globals)
 *   - Return audience overrides (per-product Team Executive name, etc.)
 *   - Resolve JQL filter prefixes
 */

import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  ProductConfig,
  ProductCustomFields,
  ProductRegistry,
  JiraGlobalConfig,
  AudienceOverrides,
} from '../types/product.js';
import type { AudienceId } from '../types/audience.js';
import { sprintScopeFromBaseFilter } from '../utils/teamScope.js';

/**
 * Nutanix-wide defaults for JIRA custom fields. These come from the legacy
 * `teamBoardConfig.json` top-level fields. Per-product overrides win.
 *
 * Per agent-pack/context/jira-date-hierarchy.md, the gate dates are:
 *   - codeCompleteDateFieldId   → customfield_11067
 *   - commitGateDateFieldId     → customfield_35863
 *   - promotionGateDateFieldId  → customfield_35864
 */
const DEFAULT_CUSTOM_FIELDS: Required<Omit<ProductCustomFields, 'extras'>> = {
  sprintFieldId: 'customfield_10360',
  storyPointsFieldId: 'customfield_10002',
  codeCompleteDateFieldId: 'customfield_11067',
  commitGateDateFieldId: 'customfield_35863',
  promotionGateDateFieldId: 'customfield_35864',
  statusUpdateFieldId: 'customfield_23073',
  statusUpdateDateFieldId: 'customfield_45660',
  riskIndicatorFieldId: 'customfield_23560',
  riskAssessmentFieldId: 'customfield_47780',
  pathToGreenFieldId: 'customfield_55664',
  executiveStatusUpdateFieldId: 'customfield_38460',
};

const DEFAULT_GLOBAL: JiraGlobalConfig = {
  sprintFieldId: 'customfield_10360',
  storyPointsFieldId: 'customfield_10002',
  completedStatusName: 'Closed',
  pendingQAStatusName: 'Resolved',
};

const DEFAULT_CAPACITY_CONFIG = {
  enabled: false,
  fyStartMonth: 8,
  roles: [
    { key: 'SWE', label: 'SWE', pct: 0.8, kind: 'dev' as const },
    { key: 'TL', label: 'TL', pct: 0.4, kind: 'dev' as const },
    { key: 'QA', label: 'QA', pct: 0.8, kind: 'qa' as const },
  ],
  tshirt: [
    { size: 'XS', minWeeks: 0, maxWeeks: 1 },
    { size: 'S', minWeeks: 1, maxWeeks: 3 },
    { size: 'M', minWeeks: 3, maxWeeks: 5 },
    { size: 'L', minWeeks: 5, maxWeeks: 8 },
    { size: 'XL', minWeeks: 8, maxWeeks: 13 },
    { size: 'XXL', minWeeks: 13, maxWeeks: 26 },
    { size: 'XXXL', minWeeks: 26, maxWeeks: 52 },
  ],
  gates: [
    { key: 'allocationStart', label: 'EC' },
    { key: 'commitGate', label: 'CG' },
    { key: 'codeComplete', label: 'CC' },
    { key: 'ship', label: 'PG' },
  ],
  reservePct: 20,
  demandJql: '',
  fields: {} as Record<string, string>,
  ktloJql: '',
  ktloAvgEffortDays: 0,
  doneRules: { dev: [{ statuses: ['Closed'] }, { types: ['Bug', 'Improvement'], statuses: ['Resolved'] }], qa: [{ types: ['Bug', 'Improvement', 'Test', 'Test Plan'], statuses: ['Closed'] }] },
  workstreams: [] as string[],
};

function normalizeCapacityConfig(raw: Record<string, unknown>) {
  const def = JSON.parse(JSON.stringify(DEFAULT_CAPACITY_CONFIG));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return def;
  return {
    enabled: (raw as { enabled?: unknown }).enabled === true,
    fyStartMonth:
      Number.isFinite((raw as { fyStartMonth?: unknown }).fyStartMonth as number) &&
      (raw as { fyStartMonth: number }).fyStartMonth >= 1 &&
      (raw as { fyStartMonth: number }).fyStartMonth <= 12
        ? (raw as { fyStartMonth: number }).fyStartMonth
        : def.fyStartMonth,
    roles: Array.isArray((raw as { roles?: unknown }).roles) && (raw as { roles: unknown[] }).roles.length ? (raw as { roles: typeof def.roles }).roles : def.roles,
    tshirt: Array.isArray((raw as { tshirt?: unknown }).tshirt) && (raw as { tshirt: unknown[] }).tshirt.length ? (raw as { tshirt: typeof def.tshirt }).tshirt : def.tshirt,
    gates: Array.isArray((raw as { gates?: unknown }).gates) && (raw as { gates: unknown[] }).gates.length ? (raw as { gates: typeof def.gates }).gates : def.gates,
    reservePct:
      Number.isFinite((raw as { reservePct?: unknown }).reservePct as number) &&
      (raw as { reservePct: number }).reservePct >= 0 &&
      (raw as { reservePct: number }).reservePct <= 100
        ? (raw as { reservePct: number }).reservePct
        : def.reservePct,
    demandJql: typeof (raw as { demandJql?: unknown }).demandJql === 'string' ? (raw as { demandJql: string }).demandJql : def.demandJql,
    fields: (raw as { fields?: unknown }).fields && typeof (raw as { fields: Record<string, string> }).fields === 'object' && !Array.isArray((raw as { fields: unknown }).fields) ? (raw as { fields: Record<string, string> }).fields : def.fields,
    ktloJql: typeof (raw as { ktloJql?: unknown }).ktloJql === 'string' ? (raw as { ktloJql: string }).ktloJql : def.ktloJql,
    ktloAvgEffortDays: Number.isFinite((raw as { ktloAvgEffortDays?: unknown }).ktloAvgEffortDays as number) && (raw as { ktloAvgEffortDays: number }).ktloAvgEffortDays >= 0 ? (raw as { ktloAvgEffortDays: number }).ktloAvgEffortDays : def.ktloAvgEffortDays,
    doneRules: (raw as { doneRules?: unknown }).doneRules && typeof (raw as { doneRules: unknown }).doneRules === 'object' ? (raw as { doneRules: typeof def.doneRules }).doneRules : def.doneRules,
    workstreams: Array.isArray((raw as { workstreams?: unknown }).workstreams) ? (raw as { workstreams: string[] }).workstreams : def.workstreams,
  };
}

export class ProductService {
  private registry: ProductRegistry;
  private byId: Map<string, ProductConfig>;

  /**
   * @param configPath Path to `teamBoardConfig.json`. Defaults to the
   *   legacy location under `apps/delivery-ops/server/config/`.
   */
  constructor(configPath?: string) {
    const path = configPath ?? defaultConfigPath();
    if (!existsSync(path)) {
      throw new Error(
        `ProductService: config file not found at ${path}. ` +
          `Set the path explicitly or place teamBoardConfig.json there.`
      );
    }
    const raw = readFileSync(path, 'utf8');
    const parsed = JSON.parse(raw) as ProductRegistry;
    this.registry = this.normalise(parsed);
    this.byId = new Map(this.registry.teams.map((p) => [p.id, p]));
  }

  /**
   * Return all configured products.
   */
  listProducts(): ProductConfig[] {
    return this.registry.teams;
  }

  /**
   * Resolve a product by id. Throws if not found — never silently
   * defaults (this would leak NDB-isms back in).
   */
  getProduct(productId: string): ProductConfig {
    const p = this.byId.get(productId);
    if (!p) {
      throw new Error(
        `ProductService: unknown productId '${productId}'. ` +
          `Known: ${[...this.byId.keys()].join(', ')}.`
      );
    }
    return p;
  }

  /**
   * The "default" product id when caller omits one. Reads
   * `registry.defaultTeamId` (legacy name).
   */
  getDefaultProductId(): string {
    return this.registry.defaultTeamId;
  }

  /**
   * Display name (e.g. "NDB", "DataLens").
   */
  getDisplayName(productId: string): string {
    return this.getProduct(productId).name;
  }

  /**
   * Returns the JIRA project key(s) a product's tickets live in — the main
   * project detected from the base filter.
   */
  getJiraProjects(productId: string): string[] {
    const p = this.getProduct(productId);
    return [p.projectKey];
  }

  /**
   * Optional feature-root project key used by retrospective and feature-level
   * analysis (NDB uses FEAT for Feature roots). Falls back to FEAT.
   */
  getFeatureProjectKey(productId: string): string {
    const p = this.getProduct(productId);
    return p.featureProjectKey ?? 'FEAT';
  }

  /**
   * Non-engineering companion disciplines to show as a separate readiness
   * stream in retrospective views (e.g. TECHPUBS, SDL, LEG, SR, NDBQUAL).
   * A30 universal: per-team empty [] means inherited from global deliveryDefaults.json (SoT).
   * Server GET /api/config/delivery-defaults is source; client fallback mirrors it.
   */
  getCompanionDisciplines(
    productId: string
  ): Array<{ projectKey: string; label: string; hardGate: 'PG' | 'GA' }> {
    const p = this.getProduct(productId);
    // Universal fallback is handled via deliveryDefaults loader (teamConfig.getStandardDisciplines); per-team [] = inherited.
    return (p.companionDisciplines ?? []).map((row) => ({
      projectKey: row.projectKey,
      label: row.label,
      hardGate: row.hardGate ?? 'GA',
    }));
  }

  /**
   * Project keys used to warn when a selected FEAT component is missing
   * from companion/dependent projects (same component name).
   * A30 universal: empty = inherited from deliveryDefaults global SoT.
   */
  getCompanionComponentProjects(productId: string): string[] {
    const p = this.getProduct(productId);
    return (p.companionComponentProjects ?? []).map((k) => String(k).trim().toUpperCase()).filter(Boolean);
  }

  /**
   * Returns the JQL fragment for "tickets belonging to this product":
   * `project = <main project>` plus any extra clauses.
   */
  buildJqlForProduct(productId: string, extraClauses: string[] = []): string {
    const p = this.getProduct(productId);
    return [`project = ${p.projectKey}`, ...extraClauses].join(' AND ');
  }

  /**
   * Returns the base filter clause for active-work queries (already
   * excludes Done).
   */
  getBaseFilter(productId: string): string {
    return this.getProduct(productId).baseFilter;
  }

  /** SoS roll-up filter for SoS weekly status — required at team setup (e.g. filter = "NDB-All-SoS"). */
  getSosBaseFilter(productId: string): string {
    const f = this.getProduct(productId).sosBaseFilter;
    if (!f) throw new Error(`ProductService: sosBaseFilter missing for '${productId}' — set filter = "Team-All-SoS" during team setup`);
    return f;
  }

  /** Main Confluence pageId where weekly status base pages are created — required at team setup (accepts URL or pageId, stored as pageId). */
  getConfluenceWeeklyBasePageId(productId: string): string {
    const id = this.getProduct(productId).confluenceWeeklyBasePageId;
    if (!id) throw new Error(`ProductService: confluenceWeeklyBasePageId missing for '${productId}' — set during team setup`);
    return id;
  }

  /** Confluence space key for product-scoped page operations — e.g. ED for NDB */
  getConfluenceSpaceKey(productId: string): string | null {
    return this.getProduct(productId).confluenceSpaceKey ?? null;
  }

  /** Base filter without its trailing `statusCategory != Done` clause. */
  getSprintBaseFilter(productId: string): string {
    return sprintScopeFromBaseFilter(this.getProduct(productId).baseFilter);
  }

  /** Feature-project components → Primary Component children. */
  getFeatureComponents(productId: string): Record<string, string[]> {
    return this.getProduct(productId).featureComponents ?? {};
  }

  /**
   * Returns the JIRA board id for a product, or null if the product has
   * no dedicated board (parent products typically don't).
   */
  getBoardId(productId: string): number | null {
    return this.getProduct(productId).boardId;
  }

  /**
   * Returns the merged custom-field map for a product (global defaults +
   * per-product overrides). Per `agent-pack/rules/builder/architecture.md` hard line #3,
   * this is THE single source of truth for customfield_NNNNN values.
   */
  getCustomFields(productId: string): Required<Omit<ProductCustomFields, 'extras'>> & {
    extras: Record<string, string>;
  } {
    const p = this.getProduct(productId);
    const cf = p.customFields ?? {};
    return {
      sprintFieldId: cf.sprintFieldId ?? this.registry.sprintFieldId ?? DEFAULT_CUSTOM_FIELDS.sprintFieldId,
      storyPointsFieldId:
        cf.storyPointsFieldId ?? this.registry.storyPointsFieldId ?? DEFAULT_CUSTOM_FIELDS.storyPointsFieldId,
      codeCompleteDateFieldId:
        cf.codeCompleteDateFieldId ?? DEFAULT_CUSTOM_FIELDS.codeCompleteDateFieldId,
      commitGateDateFieldId:
        cf.commitGateDateFieldId ?? DEFAULT_CUSTOM_FIELDS.commitGateDateFieldId,
      promotionGateDateFieldId:
        cf.promotionGateDateFieldId ?? DEFAULT_CUSTOM_FIELDS.promotionGateDateFieldId,
      statusUpdateFieldId:
        cf.statusUpdateFieldId ?? DEFAULT_CUSTOM_FIELDS.statusUpdateFieldId,
      statusUpdateDateFieldId:
        cf.statusUpdateDateFieldId ?? DEFAULT_CUSTOM_FIELDS.statusUpdateDateFieldId,
      riskIndicatorFieldId:
        cf.riskIndicatorFieldId ?? DEFAULT_CUSTOM_FIELDS.riskIndicatorFieldId,
      riskAssessmentFieldId:
        cf.riskAssessmentFieldId ?? DEFAULT_CUSTOM_FIELDS.riskAssessmentFieldId,
      pathToGreenFieldId: cf.pathToGreenFieldId ?? DEFAULT_CUSTOM_FIELDS.pathToGreenFieldId,
      executiveStatusUpdateFieldId:
        cf.executiveStatusUpdateFieldId ?? DEFAULT_CUSTOM_FIELDS.executiveStatusUpdateFieldId,
      extras: cf.extras ?? {},
    };
  }

  /**
   * Returns global JIRA config (status names, etc.).
   */
  getGlobalConfig(): JiraGlobalConfig {
    return {
      sprintFieldId: this.registry.sprintFieldId ?? DEFAULT_GLOBAL.sprintFieldId,
      storyPointsFieldId: this.registry.storyPointsFieldId ?? DEFAULT_GLOBAL.storyPointsFieldId,
      completedStatusName: this.registry.completedStatusName ?? DEFAULT_GLOBAL.completedStatusName,
      pendingQAStatusName: this.registry.pendingQAStatusName ?? DEFAULT_GLOBAL.pendingQAStatusName,
    };
  }

  /**
   * Per-audience overrides for a product (e.g. Team Executive recipient name).
   * Returns an empty object if no override is configured.
   */
  getAudienceOverrides(productId: string, audience: AudienceId): AudienceOverrides {
    return this.getProduct(productId).audienceOverrides?.[audience] ?? {};
  }

  /**
   * Lowercase label-prefix used to anchor product payload in JIRA labels
   * (e.g. `ndb-2.11-must-have`). Consumed by `payloadJqlService` and
   * `releaseDatasetService` wishlist/deferred sidecars.
   *
   * Defaults to the product `id` when not explicitly configured — safe
   * because `id` is already lowercase and stable.
   */
  getLabelPrefix(productId: string): string {
    const p = this.getProduct(productId);
    return p.labelPrefix ?? p.id;
  }

  /**
   * Release-name prefix used by `releaseClassificationService` to strip
   * the product token off a version string (e.g. `'NDB-'` stripped from
   * `'NDB-2.11'` leaves `'2.11'`). MUST include the trailing separator
   * if one is used in the version-naming convention.
   *
   * Defaults to `${name}-` (e.g. NDB → `'NDB-'`, DataLens → `'DataLens-'`).
   */
  getReleasePrefix(productId: string): string {
    const p = this.getProduct(productId);
    return p.releasePrefix ?? `${p.name}-`;
  }

  /**
   * Returns the list of exact JIRA version names that are always included
   * in the sync alongside any `releasePrefix`-matched versions. Typical
   * examples: `"master"`, `"Era Future"`. Returns an empty array when
   * none are configured.
   */
  getActiveVersionNames(productId: string): string[] {
    return this.getProduct(productId).activeVersionNames ?? [];
  }

  /**
   * Sprint calendar (S1 anchor + sprint length). Required by
   * `sprintsService` and `releaseDatasetService` derived columns.
   *
   * No default: throws if not configured. Sprint cadence varies per
   * team and there is no safe fallback — silently using NDB's calendar
   * for another product would corrupt every sprint-derived metric.
   */
  getSprintCalendar(productId: string): { s1StartIso: string; sprintDays: number } {
    const p = this.getProduct(productId);
    if (!p.sprintCalendar) {
      throw new Error(
        `ProductService: product '${productId}' has no sprintCalendar configured. ` +
          `Edit the team in Admin, set the JIRA sprint board ID, and detect S1 start + sprint length from the board.`
      );
    }
    return p.sprintCalendar;
  }

  /**
   * Release projects for a product — primary + companions.
   * A30 universal: companions [] = inherited from deliveryDefaults global SoT (release companions universal).
   * Throws if releaseProjects is absent or primary is empty (no NDB fallback).
   * Returns [] for companions when not configured.
   */
  getReleaseProjects(productId: string): string[] {
    const p = this.getProduct(productId);
    if (!p.releaseProjects || !p.releaseProjects.primary) {
      throw new Error(
        `ProductService: product '${productId}' has no releaseProjects.primary configured. ` +
          `Add teams[].releaseProjects = { primary, companions } in teamBoardConfig.json.`
      );
    }
    const primary = String(p.releaseProjects.primary).trim().toUpperCase();
    const companions = Array.isArray(p.releaseProjects.companions)
      ? p.releaseProjects.companions.map((c) => String(c).trim().toUpperCase()).filter(Boolean)
      : [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const k of [primary, ...companions]) {
      if (!seen.has(k)) {
        seen.add(k);
        out.push(k);
      }
    }
    return out;
  }

  getDefaultReleaseProject(productId: string): string {
    return this.getReleaseProjects(productId)[0]!;
  }

  getCompanionReleaseProjects(productId: string): string[] {
    const all = this.getReleaseProjects(productId);
    return all.slice(1);
  }

  /**
   * Projects for a team-aware release cascade — primary first, then companions
   * (deduped). Identical to getReleaseProjects but kept as semantic alias
   * for releaseProjectsForTeam call sites.
   */
  releaseProjectsForTeam(productId: string): string[] {
    return this.getReleaseProjects(productId);
  }


  /**
   * Gap project prefixes for OnCall gap taxonomy — e.g. NDB's ["NDB","NDB-","ERA"].
   * A30 universal: empty [] = inherited from deliveryDefaults global SoT (no per-team override).
   * Never falls back to hardcoded NDB literals.
   */
  getGapProjectPrefixes(productId: string): string[] {
    const p = this.getProduct(productId);
    if (!Array.isArray(p.gapProjectPrefixes)) return [];
    return p.gapProjectPrefixes.map((v) => String(v).trim()).filter(Boolean);
  }

  /**
   * Home JIRA projects for dependency-view ownership — e.g. NDB ["NDB","ERA","FEAT"].
   * Returns [] when not configured — never throws, never falls back to NDB literals.
   * Caller should show "Home projects not configured — set them in Admin" when empty.
   */
  getHomeProjects(productId: string): string[] {
    const p = this.getProduct(productId);
    if (!Array.isArray(p.homeProjects) || p.homeProjects.length === 0) return [];
    return p.homeProjects.map((v) => String(v).trim().toUpperCase()).filter(Boolean);
  }

  /**
   * Suggested component values for TeamForm autocomplete — per-product
   * replacement for client/src/config/teamComponentsConfig DEFAULT_KNOWN_COMPONENTS.
   * Returns [] when absent/empty (new product onboarded via config page has none yet) — never throws.
   */
  getSuggestedComponents(productId: string): string[] {
    const p = this.getProduct(productId);
    if (!Array.isArray(p.suggestedComponents)) return [];
    return p.suggestedComponents.map((v) => String(v).trim()).filter(Boolean);
  }

  /**
   * Dedicated-project component inventory for private-project teams —
   * per-product replacement for DEFAULT_ERA_DEDICATED_COMPONENTS (39 for NDB).
   * Returns [] when not configured (shared-project teams legitimately have none).
   */
  getDedicatedComponents(productId: string): string[] {
    const p = this.getProduct(productId);
    if (!Array.isArray(p.dedicatedComponents)) return [];
    return p.dedicatedComponents.map((v) => String(v).trim()).filter(Boolean);
  }

  /** Per-team dependencyView — ndbProjects/releases/alignedTrains/projectSpanHints; missing→ []/{} hide */
  getDependencyView(productId: string): { ndbProjects: string[]; releases: string[]; alignedTrains: Record<string, any>; projectSpanHints: Record<string, any> } {
    const p = this.getProduct(productId) as any;
    const dv = p.dependencyView && typeof p.dependencyView === 'object' && !Array.isArray(p.dependencyView) ? p.dependencyView : {};
    const ndbProjects = Array.isArray(dv.ndbProjects) ? dv.ndbProjects.map((v: string) => String(v).trim().toUpperCase()).filter(Boolean) : [];
    const resolvedNdb = ndbProjects.length ? ndbProjects : this.getHomeProjects(productId);
    const releases = Array.isArray(dv.releases) ? dv.releases.map((v: string) => String(v).trim()).filter(Boolean) : [];
    const alignedTrains = dv.alignedTrains && typeof dv.alignedTrains === 'object' && !Array.isArray(dv.alignedTrains) ? dv.alignedTrains : {};
    const projectSpanHints = dv.projectSpanHints && typeof dv.projectSpanHints === 'object' && !Array.isArray(dv.projectSpanHints) ? dv.projectSpanHints : {};
    return { ndbProjects: resolvedNdb, releases, alignedTrains, projectSpanHints };
  }
  getNdbProjects(productId: string): string[] { return this.getDependencyView(productId).ndbProjects; }
  getDependencyReleases(productId: string): string[] { return this.getDependencyView(productId).releases; }
  getAlignedTrains(productId: string): Record<string, any> { return this.getDependencyView(productId).alignedTrains; }
  getProjectSpanHints(productId: string): Record<string, any> { return this.getDependencyView(productId).projectSpanHints; }

  /**
   * TCMS config for a product — per-team only. Returns null when the
   * product has no TCMS integration (missing tcms.baseUrl or
   * projectSegment). Caller should hide TCMS UI when null.
   */
  getTcmsConfig(productId: string): { baseUrl: string; projectSegment: string } | null {
    const p = this.getProduct(productId);
    const t = (p as any).tcms as { baseUrl?: string; projectSegment?: string } | undefined;
    const baseUrl = t?.baseUrl ? String(t.baseUrl).trim().replace(/\/+$/, '') : '';
    const projectSegment = t?.projectSegment ? String(t.projectSegment).trim() : '';
    if (!baseUrl || !projectSegment) return null;
    return { baseUrl, projectSegment };
  }

  // ── A15: Release gate dates per-team (banner when missing) ───────────────
  getReleaseGateDates(productId: string): Record<string, Record<string, unknown>> {
    const p = this.getProduct(productId);
    const raw = (p as unknown as { releaseGateDates?: unknown }).releaseGateDates;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return raw as Record<string, Record<string, unknown>>;
  }
  getCheckpointDates(): Record<string, { label: string; customField: string; include: boolean; order: number; isCheckpoint: boolean }> {
    try {
      const cfgPath = defaultConfigPath().replace('teamBoardConfig.json', 'releaseVersionsEmailConfig.json');
      const raw = JSON.parse(readFileSync(cfgPath, 'utf8'));
      return raw.checkpointDates || {};
    } catch { return {}; }
  }

  // ── Release columns (A16: per-team releaseBaseFilters + defaultReleaseVersion) ──
  getReleaseColumns(productId: string): { releaseBaseFilters: Record<string, string>; defaultReleaseVersion: string } {
    const p = this.getProduct(productId);
    const rc = (p as unknown as { releaseColumns?: { releaseBaseFilters?: Record<string, string>; defaultReleaseVersion?: string } }).releaseColumns;
    if (!rc || typeof rc !== 'object') return { releaseBaseFilters: {}, defaultReleaseVersion: '' };
    const filters = rc.releaseBaseFilters && typeof rc.releaseBaseFilters === 'object' && !Array.isArray(rc.releaseBaseFilters) ? rc.releaseBaseFilters : {};
    const def = typeof rc.defaultReleaseVersion === 'string' ? rc.defaultReleaseVersion.trim() : '';
    return { releaseBaseFilters: { ...filters }, defaultReleaseVersion: def };
  }
  getReleaseBaseFilters(productId: string): Record<string, string> { return this.getReleaseColumns(productId).releaseBaseFilters; }
  getDefaultReleaseVersion(productId: string): string { return this.getReleaseColumns(productId).defaultReleaseVersion; }

  // ── Release email CC (A18: per-team releaseEmailCC) ───────────────────────
  getReleaseEmailCC(productId: string): { defaultCC: string[]; mustFixLeadershipCC: string[]; versionDRIs: Record<string, string[]> } {
    const p = this.getProduct(productId) as unknown as { releaseEmailCC?: { defaultCC?: unknown; mustFixLeadershipCC?: unknown; versionDRIs?: unknown } };
    const raw = p.releaseEmailCC;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { defaultCC: [], mustFixLeadershipCC: [], versionDRIs: {} };
    const defaultCC = Array.isArray(raw.defaultCC) ? (raw.defaultCC as string[]).map((s) => String(s).trim()).filter(Boolean) : [];
    const mustFixLeadershipCC = Array.isArray(raw.mustFixLeadershipCC) ? (raw.mustFixLeadershipCC as string[]).map((s) => String(s).trim()).filter(Boolean) : [];
    const vdr = raw.versionDRIs && typeof raw.versionDRIs === 'object' && !Array.isArray(raw.versionDRIs) ? raw.versionDRIs as Record<string, unknown> : {};
    const versionDRIs: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(vdr)) { const kk = String(k).trim(); if (!kk || !Array.isArray(v)) continue; versionDRIs[kk] = (v as unknown[]).map((s) => String(s).trim()).filter(Boolean); }
    return { defaultCC, mustFixLeadershipCC, versionDRIs };
  }
  getDefaultCC(productId: string): string[] { return this.getReleaseEmailCC(productId).defaultCC; }
  getMustFixLeadershipCC(productId: string): string[] { return this.getReleaseEmailCC(productId).mustFixLeadershipCC; }
  getVersionDRIs(productId: string): Record<string, string[]> { return this.getReleaseEmailCC(productId).versionDRIs; }

  // ── Email Sender CC per-team (A24) — defaultCC; projectTeamFields org-wide stays global ──
  getEmailSenderCC(productId: string): { defaultCC: string[] } {
    const p = this.getProduct(productId) as unknown as { emailSenderCC?: { defaultCC?: unknown } };
    const raw = p.emailSenderCC;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { defaultCC: [] };
    const defaultCC = Array.isArray(raw.defaultCC) ? (raw.defaultCC as string[]).map((s) => String(s).trim()).filter(Boolean) : [];
    return { defaultCC };
  }
  getEmailSenderDefaultCC(productId: string): string[] { return this.getEmailSenderCC(productId).defaultCC; }

  // ── OnCall per-team (A19) — onCallProject + reportDefaults; missing→defaults, never throw ──
  getOncallConfig(productId: string): { onCallProject: string; reportDefaults: { to: string[]; cc: string[] } } {
    const p = this.getProduct(productId) as unknown as { oncall?: { onCallProject?: unknown; reportDefaults?: unknown } };
    const raw = p.oncall;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { onCallProject: 'OnCall', reportDefaults: { to: [], cc: [] } };
    const onCallProject = typeof raw.onCallProject === 'string' && raw.onCallProject.trim() ? String(raw.onCallProject).trim() : 'OnCall';
    const rd = raw.reportDefaults && typeof raw.reportDefaults === 'object' && !Array.isArray(raw.reportDefaults) ? raw.reportDefaults as { to?: unknown; cc?: unknown } : {};
    const to = Array.isArray(rd.to) ? (rd.to as unknown[]).map((s) => String(s).trim()).filter(Boolean) : [];
    const cc = Array.isArray(rd.cc) ? (rd.cc as unknown[]).map((s) => String(s).trim()).filter(Boolean) : [];
    return { onCallProject, reportDefaults: { to, cc } };
  }
  getOnCallProject(productId: string): string { return this.getOncallConfig(productId).onCallProject; }
  getReportDefaults(productId: string): { to: string[]; cc: string[] } { return this.getOncallConfig(productId).reportDefaults; }

  // ── CFD/CFI per-team (A20) — teams map; thresholds/customfields/jiraBaseUrl org-wide stays global; missing→{}
  getCfdcfiConfig(productId: string): { teams: Record<string, Record<string, unknown>> } {
    const p = this.getProduct(productId) as unknown as { cfdcfi?: unknown };
    const raw = p.cfdcfi;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { teams: {} };
    const teams = (raw as { teams?: unknown }).teams;
    if (!teams || typeof teams !== 'object' || Array.isArray(teams)) return { teams: {} };
    return { teams: { ...(teams as Record<string, Record<string, unknown>>) } };
  }
  getCfdcfiTeams(productId: string): Record<string, Record<string, unknown>> { return this.getCfdcfiConfig(productId).teams; }

  // ── System-Test scale per-team (A22) — releases, carryPairs, stPulse.labels, teamCode; missing→defaults never throw ──
  getSystemTestConfig(productId: string): { releases: string[]; carryPairs: string[][]; teamCode: string; stPulse: { labels: string[] }; defaultCurrentRelease: string; defaultCompareRelease: string; componentReleases: string[] } {
    const p = this.getProduct(productId) as unknown as { systemTest?: Record<string, unknown> };
    const raw = p.systemTest;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { releases: [], carryPairs: [], teamCode: '', stPulse: { labels: [] }, defaultCurrentRelease: '', defaultCompareRelease: '', componentReleases: [] };
    const releases = Array.isArray((raw as { releases?: unknown }).releases) ? (raw as { releases: unknown[] }).releases.map(s=>String(s).trim()).filter(Boolean) : [];
    const carryPairs = Array.isArray((raw as { carryPairs?: unknown }).carryPairs) ? (raw as { carryPairs: unknown[] }).carryPairs.filter(a=>Array.isArray(a)&&a.length>=2).map(a=> (a as unknown[]).map(s=>String(s).trim()).filter(Boolean).slice(0,2) as string[]).filter(a=>a.length===2) : [];
    const teamCode = typeof (raw as { teamCode?: unknown }).teamCode === 'string' ? String((raw as { teamCode: string }).teamCode).trim() : '';
    const stRaw = (raw as { stPulse?: unknown }).stPulse;
    const labels = stRaw && typeof stRaw === 'object' && !Array.isArray(stRaw) && Array.isArray((stRaw as { labels?: unknown }).labels) ? (stRaw as { labels: unknown[] }).labels.map(s=>String(s).trim()).filter(Boolean) : [];
    const defaultCurrentRelease = typeof (raw as { defaultCurrentRelease?: unknown }).defaultCurrentRelease === 'string' ? String((raw as { defaultCurrentRelease: string }).defaultCurrentRelease).trim() : '';
    const defaultCompareRelease = typeof (raw as { defaultCompareRelease?: unknown }).defaultCompareRelease === 'string' ? String((raw as { defaultCompareRelease: string }).defaultCompareRelease).trim() : '';
    const componentReleases = Array.isArray((raw as { componentReleases?: unknown }).componentReleases) ? (raw as { componentReleases: unknown[] }).componentReleases.map(s=>String(s).trim()).filter(Boolean) : [];
    return { releases, carryPairs, teamCode, stPulse: { labels }, defaultCurrentRelease, defaultCompareRelease, componentReleases };
  }
  getSystemTestReleases(productId: string): string[] { return this.getSystemTestConfig(productId).releases; }
  getSystemTestCarryPairs(productId: string): string[][] { return this.getSystemTestConfig(productId).carryPairs; }
  getSystemTestStPulseLabels(productId: string): string[] { return this.getSystemTestConfig(productId).stPulse.labels; }
  getSystemTestTeamCode(productId: string): string { return this.getSystemTestConfig(productId).teamCode; }

  // ── Quality Loop per-team (A21) — products.* {jiraProjectsForVersions/releasePrefix/labelPrefix}; stages org-wide stays global; missing→{}
  getQualityLoopConfig(productId: string): { products: Record<string, { jiraProjectsForVersions: string[]; releasePrefix: string; labelPrefix: string; displayName?: string }> } {
    const p = this.getProduct(productId) as unknown as { qualityLoop?: unknown };
    const raw = p.qualityLoop;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { products: {} };
    const productsRaw = (raw as { products?: unknown }).products;
    if (!productsRaw || typeof productsRaw !== 'object' || Array.isArray(productsRaw)) return { products: {} };
    const out: Record<string, { jiraProjectsForVersions: string[]; releasePrefix: string; labelPrefix: string; displayName?: string }> = {};
    for (const [k, v] of Object.entries(productsRaw as Record<string, unknown>)) {
      const kk = String(k).trim().toLowerCase(); if (!kk) continue;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const e = v as Record<string, unknown>;
      out[kk] = { jiraProjectsForVersions: Array.isArray(e.jiraProjectsForVersions) ? (e.jiraProjectsForVersions as unknown[]).map(s=>String(s).trim().toUpperCase()).filter(Boolean) : [], releasePrefix: typeof e.releasePrefix === 'string' ? String(e.releasePrefix).trim() : '', labelPrefix: typeof e.labelPrefix === 'string' ? String(e.labelPrefix).trim().toLowerCase() : '', ...(typeof e.displayName === 'string' && e.displayName.trim() ? { displayName: String(e.displayName).trim() } : {}) };
    }
    return { products: out };
  }
  getQualityLoopProducts(productId: string): Record<string, { jiraProjectsForVersions: string[]; releasePrefix: string; labelPrefix: string; displayName?: string }> { return this.getQualityLoopConfig(productId).products; }
  getJiraProjectsForVersions(productId: string, loopProductId?: string): string[] { const pid = loopProductId ? String(loopProductId).trim().toLowerCase() : String(productId).trim().toLowerCase(); const m = this.getQualityLoopProducts(productId); return (m[pid]?.jiraProjectsForVersions || []); }
  getQualityLoopReleasePrefix(productId: string, loopProductId?: string): string { const pid = loopProductId ? String(loopProductId).trim().toLowerCase() : String(productId).trim().toLowerCase(); const m = this.getQualityLoopProducts(productId); return m[pid]?.releasePrefix || ''; }
  getQualityLoopLabelPrefix(productId: string, loopProductId?: string): string { const pid = loopProductId ? String(loopProductId).trim().toLowerCase() : String(productId).trim().toLowerCase(); const m = this.getQualityLoopProducts(productId); return m[pid]?.labelPrefix || ''; }

  // ── A26 leaderOrg per-team (banner when missing) ──────────────────────────
  getLeaderOrg(productId: string): { root?: string; rootChain?: unknown[]; leaders?: unknown[] } | null {
    const p = this.getProduct(productId) as unknown as { leaderOrg?: unknown };
    const v = p.leaderOrg;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    return v as { root?: string; rootChain?: unknown[]; leaders?: unknown[] };
  }

  // ── Companion templates per-team (A28) — {{version}} interpolation; missing → [] never throw ──
  getCompanionTemplates(productId: string): import('../types/product.js').CompanionTemplate[] {
    const p = this.getProduct(productId) as unknown as { companionTemplates?: unknown };
    const raw = p.companionTemplates;
    if (!Array.isArray(raw)) return [];
    return raw.filter((t) => t && typeof t === 'object' && (t as { projectKey?: unknown }).projectKey && (t as { summaryTpl?: unknown }).summaryTpl) as import('../types/product.js').CompanionTemplate[];
  }
  getCompanionTemplatesRendered(productId: string, version: string): Array<import('../types/product.js').CompanionTemplate & { summary: string; description: string }> {
    const v = String(version || '').trim();
    return this.getCompanionTemplates(productId).map((t) => ({ ...t, summary: String(t.summaryTpl).replace(/\{\{version\}\}/g, v), description: String(t.descriptionTpl || '').replace(/\{\{version\}\}/g, v) }));
  }

  // ── Generic Emailer CC per-team (A25) — defaultCC/optionalCCRecipients; projectTeamFields org-wide stays global ──
  getGenericEmailerCC(productId: string): { defaultCC: string[]; optionalCCRecipients: string[] } {
    const p = this.getProduct(productId) as unknown as { genericEmailerCC?: { defaultCC?: unknown; optionalCCRecipients?: unknown } };
    const raw = p.genericEmailerCC;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { defaultCC: [], optionalCCRecipients: [] };
    const defaultCC = Array.isArray(raw.defaultCC) ? (raw.defaultCC as string[]).map(s=>String(s).trim()).filter(Boolean) : [];
    const optionalCCRecipients = Array.isArray(raw.optionalCCRecipients) ? (raw.optionalCCRecipients as string[]).map(s=>String(s).trim()).filter(Boolean) : [];
    return { defaultCC, optionalCCRecipients };
  }
  getGenericEmailerDefaultCC(productId: string): string[] { return this.getGenericEmailerCC(productId).defaultCC; }
  getGenericEmailerOptionalCC(productId: string): string[] { return this.getGenericEmailerCC(productId).optionalCCRecipients; }

  // ── Capacity Planning (§6, Inc 3) ─────────────────────────────────────────
  getCapacityConfig(productId: string): import('../types/product.js').CapacityConfig {
    const p = this.getProduct(productId);
    // Missing → defaults via central loader (never throw, never fallback to another product)
    const raw = (p as unknown as { capacity?: unknown }).capacity;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ...DEFAULT_CAPACITY_CONFIG };
    }
    return normalizeCapacityConfig(raw as Record<string, unknown>);
  }

  getDefaultCapacityConfig(): import('../types/product.js').CapacityConfig {
    return { ...DEFAULT_CAPACITY_CONFIG };
  }

  // ── internals ─────────────────────────────────────────────────────────────

  private normalise(parsed: ProductRegistry): ProductRegistry {
    // Minimal validation — allow skeleton with empty teams (R guard: prod data outside repo via TEAM_BOARD_CONFIG_PATH).
    // Server must start with empty teams and show "Home projects not configured" banners; Admin UI creates first team.
    if (!Array.isArray(parsed.teams)) {
      throw new Error('ProductService: registry teams must be an array.');
    }
    if (parsed.teams.length === 0) {
      if (!parsed.defaultTeamId) parsed.defaultTeamId = '';
      return parsed;
    }
    if (!parsed.defaultTeamId) {
      parsed.defaultTeamId = parsed.teams[0]!.id;
    }
    return parsed;
  }
}

function defaultConfigPath(): string {
  // Walk up from this compiled file's own location to find the monorepo
  // root, then descend into apps/delivery-ops/server/config. This is
  // robust regardless of which directory the caller's process is started
  // from — using process.cwd() doubled the path when callers invoked
  // from inside apps/delivery-ops/server (the most common server cwd).
  //
  // At runtime this file is at:
  //   <monorepo>/shared/dist/services/productService.js
  // so three dirname() calls give us <monorepo>/shared, and one more
  // gives us the monorepo root.
  const here = dirname(fileURLToPath(import.meta.url));
  const sharedRoot = resolve(here, '..', '..'); // shared/dist/services → shared
  const monorepoRoot = resolve(sharedRoot, '..'); // shared → monorepo
  const fromHere = join(
    monorepoRoot,
    'apps',
    'delivery-ops',
    'server',
    'config',
    'teamBoardConfig.json'
  );
  if (existsSync(fromHere)) return fromHere;
  // Fallback: if the file system layout changes, also try cwd resolution
  // so explicit non-monorepo deployments still work.
  return join(
    resolve(process.cwd()),
    'apps',
    'delivery-ops',
    'server',
    'config',
    'teamBoardConfig.json'
  );
}

/**
 * Process-global singleton. Reloads when teamBoardConfig.json changes
 * (admin-created or edited teams) so pages pick up the new team
 * without a process restart.
 */
let _singleton: ProductService | null = null;
let _singletonPath: string | undefined;
let _singletonMtime = -1;

export function getProductService(configPath?: string): ProductService {
  const resolvedPath = configPath ?? defaultConfigPath();
  let mtime = -1;
  try {
    mtime = statSync(resolvedPath).mtimeMs;
  } catch {
    mtime = -1;
  }
  if (!_singleton || _singletonPath !== resolvedPath || mtime !== _singletonMtime) {
    _singleton = new ProductService(resolvedPath);
    _singletonPath = resolvedPath;
    _singletonMtime = mtime;
  }
  return _singleton;
}

/** Test-only: reset the singleton. */
export function _resetProductService(): void {
  _singleton = null;
  _singletonPath = undefined;
  _singletonMtime = -1;
}
