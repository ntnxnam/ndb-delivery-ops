/**
 * @portfolio-delivery-ops/shared — public API root.
 *
 * Layer responsibilities (per ARCHITECTURE.md):
 *   - types/        — domain models, audience IDs, citation shape
 *   - connectors/   — JIRA (+ Confluence/GitHub/Slack/Email in Phase D2)
 *   - services/     — business logic (productService, statusService, ...)
 *
 * Consumers (mcp/lighthouse, mcp/loom, apps/delivery-ops/server) import from these
 * three sub-paths or from the root re-export.
 */

export * as types from './types/index.js';
export * as connectors from './connectors/index.js';
export * as services from './services/index.js';
export * as agentPack from './agentPack/index.js';
export * as agentRuntime from './agentRuntime/index.js';

// Common re-exports for convenience.
export { JiraConnector } from './connectors/jiraConnector.js';
export { ConfluenceConnector } from './connectors/confluenceConnector.js';
export { GithubConnector } from './connectors/githubConnector.js';
export { EmailConnector } from './connectors/emailConnector.js';
export { loadEnv } from './connectors/env.js';
export type { Env, LoadEnvOptions } from './connectors/env.js';
export { chatCompletion, completeChat, AiConnectorError } from './connectors/aiConnector.js';
export type {
  AiChatMessage,
  AiChatOptions,
  AiChatTurn,
  AiConnectorConfig,
  AiToolCall,
  AiToolDefinition,
} from './connectors/aiConnector.js';
export {
  extractRiskText,
  extractNarrativeRiskText,
  classifyRiskIndicator,
  evaluateTeamRiskContext,
  countSelfReportedRisk,
  computeReleaseHealthVerdict,
  bucketCounts,
} from './services/riskIndicator.js';
export type {
  RiskBucket,
  ReleaseHealthInput,
  ReleaseHealthResult,
  ReleaseHealthVerdict,
  TeamRiskContext,
  TeamRiskContextInput,
} from './services/riskIndicator.js';
export { ProductService, getProductService } from './services/productService.js';
export { StatusService } from './services/statusService.js';
export { PredictabilityService } from './services/predictabilityService.js';
export { DependencyService } from './services/dependencyService.js';
export { ChartService } from './services/chartService.js';
export {
  DateMoverService,
  GATE_DATE_FIELDS,
  GATE_DATE_FIELD_ALIASES,
  isGateDateField,
  buildAuditRow,
} from './services/dateMoverService.js';
export type { GateDateFieldId, GateDateFieldAlias } from './services/dateMoverService.js';
export {
  buildEngineeringPayloadJql,
  buildReleasePayloadJql,
  getComponentQueries,
  getWishlistQuery,
  getDeferredQuery,
  getLongTermFundedQuery,
  getExtensionQuery,
  chunkKeys,
  jqlEpicsByParentKeys,
  jqlWorkByEpicKeys,
  FETCH_STRATEGY,
  JQL_IN_CHUNK_SIZE,
  PAYLOAD_BUCKET_KEYS,
  PORTFOLIO_ROOT_TYPES,
  PORTFOLIO_CONTAINER_TYPES,
  WISHLIST_COMPONENT,
  DEFERRED_COMPONENT,
  LONG_TERM_COMPONENT,
  EXTENSION_COMPONENT,
} from './services/payloadJqlService.js';
export type {
  EngineeringPayloadOptions,
  ReleasePayloadOptions,
} from './services/payloadJqlService.js';
export type { PayloadBucketKey } from './services/payloadJqlService.js';

export {
  jqlBuilder,
  stripDoneFromBaseFilter,
  buildClosedJql,
  buildTouchedJql,
  buildWorkloggedJql,
  buildTimeWindowJql,
  buildReleaseFeatureJql,
  buildReleaseInitiativeJql,
  buildReleaseCommitJql,
  buildReleaseCommitTotalJql,
  buildKpiClosedJql,
  buildFeatureSummaryJql,
  buildFeatureCountJql,
  buildInitiativeCountJql,
  buildTeamOverallJqls,
} from './services/jqlBuilder.js';
export type { JqlBuilderParams, JqlBuildResult } from './types/reports.js';export {
  TicketFetchService,
  buildAllTicketsJql,
  buildWorkItemsJql,
  buildAllTicketsUrl,
  buildWorkItemsUrl,
  isValidProjectKey,
  WORK_ITEMS_EXCLUDED_TYPES,
} from './services/ticketFetchService.js';
export type {
  TicketBreakdown,
  TicketJqlOptions,
  TicketUrlOptions,
  FetchBreakdownOptions,
} from './services/ticketFetchService.js';
export {
  fetchReleaseData,
  fetchBucket,
  ticketFromIssue,
  RELEASE_DATASET_FIELDS,
  DEFAULT_PAGE_SIZE,
  DEFAULT_MAX_ISSUES_PER_BUCKET,
  DEFAULT_FETCH_CONCURRENCY,
  SLOW_BUCKETS,
  SLOW_BUCKET_TIMEOUT_MS,
} from './services/releaseDatasetService.js';
export type {
  ProcessedTicket,
  ProcessedTicketWithDerived,
  GateDateHistory,
  GateDateHistoryEntry,
  FetchReleaseResult,
  FetchReleaseOptions,
  FetchBucketResult,
  FetchBucketOptions,
  ProcessMasterOptions,
  LabelOptions,
  ExtractDeferredOptions,
} from './services/releaseDatasetService.js';
export {
  processMaster,
  isDeferredLabel,
  isWishlistLabel,
  extractDeferredSourceReleases,
  priorityBand,
  PROCESSED_DATASET_COLUMNS,
} from './services/releaseDatasetService.js';

// Phase 3 of #1b — cache + sync + changelog enrichment.
export {
  ReleaseDatasetCache,
  CACHE_SCHEMA,
  SYNC_LOCK_STALE_SECONDS,
  computeReleaseJqlHash,
} from './services/releaseDatasetCache.js';
export type {
  CacheOptions,
  ReleaseCacheMeta,
  BucketCacheMeta,
  BundleCacheMeta,
  BundleCachePayload,
  CachedReleaseInfo,
  LoadReleaseOptions,
} from './services/releaseDatasetCache.js';
export {
  syncReleaseDataset,
  rebuildBundleFromDisk,
  enrichClosedDates,
  enrichGateDateHistory,
  extractClosedDate,
  CHANGELOG_REQUIRED_TYPES,
  GATE_HISTORY_TYPES,
  DEFAULT_CHANGELOG_CONCURRENCY,
  syncReleaseBucket,
} from './services/releaseDatasetSync.js';
export type {
  SyncOptions,
  SyncResult,
  SyncProgressEvent,
  EnrichClosedDatesOptions,
  JiraChangelogHistory,
  SyncBucketOptions,
  SyncBucketResult,
} from './services/releaseDatasetSync.js';

export {
  parseVersion,
  classifyRelease,
  isAtLeastVersion,
  sortKey,
  compareSortKeys,
  PRE_RELEASE_SUFFIXES,
  CLASSIFICATION_COLORS,
} from './services/releaseClassificationService.js';
export type {
  ReleaseType,
  ParsedVersion,
  ClassificationOptions,
  SortKey,
} from './services/releaseClassificationService.js';

export {
  groupFor,
  workTypeFor,
  groupFilterJql,
  PROJECT_HIERARCHY,
  DEV_CODE,
  KNOWN_EVERYTHING_ELSE,
  ALL_GROUPS,
  DISPLAY_GROUPS,
} from './services/issueGroupsService.js';
export type { IssueGroup, WorkType } from './services/issueGroupsService.js';

export {
  categorizeResolution,
  categoryFilterJql,
  isDoneResolution,
  DONE_RESOLUTIONS,
  DUPE_RESOLUTIONS,
  RESOLUTION_CATEGORIES,
} from './services/resolutionCategoriesService.js';
export type { ResolutionCategory } from './services/resolutionCategoriesService.js';

export {
  sprintFor,
  sprintWindow,
  currentSprint,
  enumerateSprints,
  sprintLabel,
  NDB_SPRINT_CALENDAR,
} from './services/sprintsService.js';
export type { SprintCalendar } from './services/sprintsService.js';

export {
  computeSprintVelocity,
  computeRecentSprintVelocity,
  computeSprintVelocityFromTickets,
  computeRecentSprintVelocityFromTickets,
  QA_VERIFICATION_EFFORT_RATIO,
} from './services/velocityService.js';
export type {
  ComputeSprintVelocityOptions,
  ComputeSprintVelocityFromTicketsOptions,
  SprintVelocityStream,
  SprintVelocityResult,
} from './services/velocityService.js';

export {
  buildOutstandingJqls,
  computeOutstandingCounts,
  OUTSTANDING_TILE_KEYS,
} from './services/outstandingService.js';
export type {
  OutstandingJqlOptions,
  OutstandingTileKey,
  OutstandingTileResult,
} from './services/outstandingService.js';

export {
  computeLandingForecast,
  computeLandingForecastFromTickets,
  assembleLandingForecast,
  classifyConfidence,
  classifyVerdict,
  gapPhrase,
  buildForecastOneLiner,
  FORECAST_VERDICT_COLORS,
  FORECAST_VERDICT_LABELS,
  FORECAST_CONFIDENCE_LABELS,
} from './services/landingForecastService.js';
export type {
  ComputeLandingForecastOptions,
  ComputeLandingForecastFromTicketsOptions,
  LandingForecastResult,
  ForecastVerdict,
  ForecastConfidence,
} from './services/landingForecastService.js';

export {
  parseReleaseGateTimeline,
  gateKindLabel,
  gateKindColor,
} from './services/gateTimelineService.js';
export type {
  GateKind,
  GateStyle,
  GateEvent,
  ReleaseGateTimeline,
  ParseGateTimelineOptions,
} from './services/gateTimelineService.js';

export {
  buildRetroJqls,
  resolveGateDates,
  getRetroBootstrap,
  getRetroProjectsPage,
  getRetroProjectDetail,
  runRetroGateChecks,
  runNaughtyList,
} from './services/retroService.js';
export type {
  RetrospectiveOptions,
  RetroProjectsPageOptions,
  RetrospectiveParentProject,
  RetrospectiveDiscipline,
} from './services/retroService.js';

export {
  computePayloadMetrics,
  computeLabelAnchoredMetrics,
  computeReleaseInsights,
  filterVisiblePayload,
  filterFullRelease,
  VISIBLE_COMPONENTS,
} from './services/releaseInsightsService.js';
export type {
  PayloadMetrics,
  PayloadMetricsContext,
  LabelAnchoredMetrics,
  LabelAnchoredOptions,
  ReleaseInsights,
  ReleaseInsightsOptions,
} from './services/releaseInsightsService.js';

export {
  buildFeatureListJql,
  buildCanonicalPayloadJql,
  buildFeatIdMentionJql,
  buildFeatNumberMentionJql,
  issueFromJira,
  toFeatureListItem,
  diffByKey,
  buildFlowSeries,
  buildFeatureKpis,
  parseStatusUpdate20,
  FEATURE_DASHBOARD_FIELDS,
  FEATURE_PORTFOLIO_TYPES,
  buildStatusCategoryByName,
  extractFirstInProgressIso,
  computeFeatureTiming,
  computeFixVersionHygiene,
  isFeaturePortfolioType,
} from './services/featureDashboardService.js';
export type {
  FeatureListItem,
  FeatureOverviewGates,
  FeatureDashboardIssue,
  FeatureFlowPoint,
  FeatureKpiTile,
  StatusUpdateSection,
  FeatureTiming,
  FeatureFixVersionHygiene,
  JiraStatusDescriptor,
  IssueChangelogSlice,
} from './services/featureDashboardService.js';

export {
  buildEnrichedFlowSeries,
  aggregateFlowWeekly,
  toCumulativeFlow,
  transformFlow,
  findKickoffEpic,
  evaluateKickoff,
  inferFeatureConfidence,
  keysToJql,
  isCompanionIssue,
  isCodingWorkItem,
} from './services/featureEnrichmentService.js';
export type {
  EnrichedFlowPoint,
  FlowMode,
  KickoffState,
  InferenceDriver,
  FeatureInference,
} from './services/featureEnrichmentService.js';

export {
  loadAgentPack,
  resolveAgentPackRoot,
  listSkillsByType,
  listSkillsByToolClass,
  extractSystemPromptBody,
} from './agentPack/index.js';
export type {
  AgentPack,
  AgentPackManifest,
  CapabilityType,
  IdentityRole,
  LoadedContextDoc,
  LoadedIdentity,
  LoadedPrompt,
  LoadedRule,
  LoadedSkill,
  LoadedWorkflow,
  ToolClass,
} from './agentPack/index.js';

export { versionBelongsToProduct } from './utils/versionPattern.js';
export {
  getQuarterRange,
  quarterContaining,
  lastNQuartersWindow,
  weekBucketsInRange,
  toIsoDate,
  mondayOf,
} from './utils/nutanixQuarters.js';
export type { QuarterRange, QuarterInfo, QuarterWithLabel, QuartersWindow, WeekBucket } from './utils/nutanixQuarters.js';

export {
  wrapTeamScope,
  sprintScopeFromBaseFilter,
  requireBaseFilter,
  isUnreleasedVersion,
  toVersionSummary,
  pickNextUpcomingGaVersion,
  listFixVersionsForTeam,
  requireProjectKey,
  clearFixVersionCache,
} from './utils/teamScope.js';
export type { VersionLike, TeamScopeInput, JiraVersionClient, TeamFixVersion } from './utils/teamScope.js';

export { getSprintMetrics } from './services/sprintMetrics.js';
export type { SprintMetrics, SprintMetricsInput } from './services/sprintMetrics.js';
export {
  PHASE_ORDER,
  classifyFeature,
  buildFeatureRecord,
  assembleReleaseIntelligence,
} from './services/releaseIntelligence.js';
export type {
  FeatureBucket,
  FeatureRecord,
  FeatureSignals,
  ReleaseIntelligence,
  TicketLite,
} from './services/releaseIntelligence.js';

export {
  answerDiggingAsk,
  loadDiggingCache,
  compactTickets,
  buildDiggingSystemPrompt,
  buildDiggingUserPrompt,
} from './services/jiraDiggingAskService.js';
export type {
  DiggingManifest,
  LoadDiggingResult,
  AnswerDiggingAskOptions,
  AnswerDiggingAskResult,
} from './services/jiraDiggingAskService.js';

export {
  runAgentTurn,
  createPackTools,
  buildBootstrapPrompt,
  formatConstitutionalRules,
  createAgentRuntimeStores,
  resolveAgentRuntimeDir,
  mergeEntities,
  appendCorrection,
  emptyMemory,
  provenanceFromTurn,
  collectUnknownKeys,
  safeMemoryId,
  createContextCatalog,
  createGoalContract,
  prepareExecution,
  prepareExecutionFromPacks,
  planVerification,
  renderGoalKpiCard,
  routeContext,
  runVerificationPlan,
} from './agentRuntime/index.js';
export type {
  AgentSession,
  AgentTool,
  AgentTraceStep,
  AgentTurnInput,
  AgentTurnResult,
  AgentMemoryRecord,
  HitlApproval,
  HitlInbox,
  ProvenanceRecord,
  GleanAgentConfig,
  GleanGrounding,
  AcceptanceCriterion,
  ArtifactKind,
  ClarificationDraft,
  ClarificationRound,
  ClarifyingQuestion,
  ContextArtifact,
  ContextPack,
  ContextSelection,
  ExecutionPreparation,
  GoalContract,
  IntakeInput,
  IntakeResult,
  OmittedArtifact,
  PrepareExecutionInput,
  PrepareExecutionFromPacksInput,
  ReadyExecution,
  RiskLevel,
  RouteContextInput,
  VerificationCommand,
  VerificationCommandResult,
  VerificationInput,
  VerificationPlan,
  VerificationRunOptions,
  VerificationRunResult,
  WorkIntent,
} from './agentRuntime/index.js';
export { GLEAN_SYSTEM_INSTRUCTION, gleanEnabled } from './agentRuntime/bootstrap.js';
export { getGleanToolsForSession } from './agentRuntime/gleanTools.js';
export { GleanConnector, GleanMcpError, normalizeGleanResult, redactForLog } from './connectors/gleanConnector.js';
export type { GleanResponse, GleanSource, GleanToolDefinition } from './connectors/gleanConnector.js';
export { DiodosWatchService, scrubBodyForDrift, DIODOS_PAGE_ID, DIODOS_PAGE_URL } from './services/diodosWatchService.js';
export * from './utils/teamProjectUtils.js';
export type { TeamConfig, TeamId, TeamBoardConfig, TeamNotificationEmails, TeamTcmsConfig, TeamQaEnvConfig, TeamBrandingConfig } from './types/teamConfig.js';

// Bin-packing CSV conversion (shared service used by MCP tool + API route).
export { CsvConverterService } from './services/csvConverterService.js';
export type {
  FileType,
  ExtractResult,
  SkippedRow,
  ValidateResult,
  ConvertResult,
  ConverterReport,
  BinPackingProject,
} from './services/csvConverterService.js';
export {
  NDB_COLUMN_ALIASES,
  PRODUCT_COLUMN_ALIASES,
  CANONICAL_HEADERS,
  MANDATORY_CANONICALS,
  getColumnAliases,
  canonicalHeaderFor,
  buildHeaderIndex,
  normalizeHeaders,
} from './services/productColumnAliases.js';
export type { ColumnAliasMap } from './services/productColumnAliases.js';
export { SIZING_MONTHS, SIZING_LABELS, sizingToMonths } from './constants/binPackingSizing.js';
export {
  resolvePeriodWindow,
  jqlOpenAtEnd,
  jqlCreatedInWindow,
  jqlResolvedInWindow,
  jqlFixShipped,
  jqlLeakedByRelease,
  jqlCohortFixedIn,
  jqlCohortCreatedInMonth,
  jqlCohortResolvedInMonth,
  jqlLinkedToCohort,
  jqlCreatedOverall,
  jqlResolvedOverall,
  jqlForPeriodCreated,
  jqlForPeriodResolved,
  jqlForPeriodOpenAtEnd,
  isFutureMonth,
  monthEndDate,
} from './services/periodJql.js';
export type { PeriodKind, PeriodWindow } from './services/periodJql.js';
export { getTargetStatus, statusLabel, parseTarget } from './services/targetStatus.js';
export type { TargetStatus, TargetSpec } from './services/targetStatus.js';
export {
  buildDenseReleaseEmailHtml,
  buildSectionedDenseTables,
  getRiskBucket,
  getWhyLines,
  isDoneCategory,
  hasMissingGate,
  extractNarrativeSnippet,
  renderTicketBullet,
} from './services/denseReleaseEmailRenderer.js';
export { buildSosJql, SOS_FIELDS, SosWeeklyService } from './services/sosWeeklyService.js';
export type { SosWeeklyParams, SosWeeklyJqlSet, SosWeeklyServiceOptions, SosFeatureRow, SosHealthNarrative, SosStaleFlag } from './services/sosWeeklyService.js';
export { getSosFieldIds } from './services/sosWeeklyService.js';
export { getOrgResponsibilityChain, buildPersonAndParentMaps, buildChainForOwner } from './services/orgResponsibilityService.js';
export type { OrgChainEntry, OrgChainResult, GetOrgChainParams } from './services/orgResponsibilityService.js';
