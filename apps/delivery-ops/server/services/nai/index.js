/**
 * NAI service barrel — re-exports all sub-modules.
 * Each sub-module is ≤300 lines; this file aggregates for backwards compat.
 */

const chat = require('./chat');
const execSummary = require('./execSummary');
const releaseSummary = require('./releaseSummary');
const projectAssessment = require('./projectAssessment');
const releaseAnnouncement = require('./releaseAnnouncement');
const sosTier = require('./sosTier');
const sprintLeadership = require('./sprintLeadership');
const sosOverall = require('./sosOverall');
const oncallSummary = require('./oncallSummary');
const pageBriefing = require('./pageBriefing');
const oncallV2 = require('./oncallV2');
const cfdcfi = require('./cfdcfi');

module.exports = {
  // chat
  chatCompletion: chat.chatCompletion,
  NAI_MAX_TOKENS: chat.NAI_MAX_TOKENS,
  MAX_STATUS_TEXT_CHARS: chat.MAX_STATUS_TEXT_CHARS,

  // exec summary
  generateExecSummary: execSummary.generateExecSummary,
  buildUserPrompt: execSummary.buildUserPrompt,
  buildTicketContext: execSummary.buildTicketContext,
  buildGateGapsLine: execSummary.buildGateGapsLine,
  buildReleaseContextBlock: execSummary.buildReleaseContextBlock,
  EXEC_SUMMARY_SYSTEM_PROMPT: execSummary.EXEC_SUMMARY_SYSTEM_PROMPT,

  // release summary
  generateReleaseSummary: releaseSummary.generateReleaseSummary,
  buildReleaseSummaryPrompt: releaseSummary.buildReleaseSummaryPrompt,
  buildSchedulePressureBlock: releaseSummary.buildSchedulePressureBlock,
  RELEASE_SUMMARY_SYSTEM_PROMPT: releaseSummary.RELEASE_SUMMARY_SYSTEM_PROMPT,

  // project assessment
  generateProjectAssessments: projectAssessment.generateProjectAssessments,
  buildProjectAssessmentPrompt: projectAssessment.buildProjectAssessmentPrompt,
  parseProjectAssessments: projectAssessment.parseProjectAssessments,
  formatGateLine: projectAssessment.formatGateLine,
  PROJECT_ASSESSMENT_SYSTEM_PROMPT: projectAssessment.PROJECT_ASSESSMENT_SYSTEM_PROMPT,

  // release announcement
  generateReleaseAnnouncement: releaseAnnouncement.generateReleaseAnnouncement,
  buildReleaseAnnouncementPrompt: releaseAnnouncement.buildReleaseAnnouncementPrompt,
  RELEASE_ANNOUNCEMENT_SYSTEM_PROMPT: releaseAnnouncement.RELEASE_ANNOUNCEMENT_SYSTEM_PROMPT,

  // sos tier
  generateSosTierSummary: sosTier.generateSosTierSummary,
  buildSosTierPrompt: sosTier.buildSosTierPrompt,
  extractKeysFromItems: sosTier.extractKeysFromItems,
  collectCalloutKeys: sosTier.collectCalloutKeys,
  formatCalloutsBlock: sosTier.formatCalloutsBlock,
  TIER_LABELS: sosTier.TIER_LABELS,
  SOS_TIER_SYSTEM_PROMPT: sosTier.SOS_TIER_SYSTEM_PROMPT,

  // sprint leadership
  generateSprintLeadershipAsks: sprintLeadership.generateSprintLeadershipAsks,
  buildSprintLeadershipAsksPrompt: sprintLeadership.buildSprintLeadershipAsksPrompt,
  parseSprintLeadershipAsks: sprintLeadership.parseSprintLeadershipAsks,
  SPRINT_LEADERSHIP_ASKS_SYSTEM_PROMPT: sprintLeadership.SPRINT_LEADERSHIP_ASKS_SYSTEM_PROMPT,

  // sos overall
  generateSosOverallSummary: sosOverall.generateSosOverallSummary,
  generateSosLeaderReleaseSummary: sosOverall.generateSosLeaderReleaseSummary,
  buildSosOverallPrompt: sosOverall.buildSosOverallPrompt,
  buildSosLeaderReleasePrompt: sosOverall.buildSosLeaderReleasePrompt,
  SOS_OVERALL_SYSTEM_PROMPT: sosOverall.SOS_OVERALL_SYSTEM_PROMPT,
  SOS_LEADER_RELEASE_SYSTEM_PROMPT: sosOverall.SOS_LEADER_RELEASE_SYSTEM_PROMPT,

  // oncall summary
  generateOncallSummary: oncallSummary.generateOncallSummary,
  buildOncallSummaryPrompt: oncallSummary.buildOncallSummaryPrompt,
  ONCALL_SUMMARY_SYSTEM_PROMPT: oncallSummary.ONCALL_SUMMARY_SYSTEM_PROMPT,

  // page briefing
  generatePageFacetBrief: pageBriefing.generatePageFacetBrief,
  generatePageStitchBrief: pageBriefing.generatePageStitchBrief,
  generatePageCompressBrief: pageBriefing.generatePageCompressBrief,
  buildPageFacetPrompt: pageBriefing.buildPageFacetPrompt,
  buildPageStitchPrompt: pageBriefing.buildPageStitchPrompt,
  formatValidKeysBlock: pageBriefing.formatValidKeysBlock,
  PAGE_BRIEFING_FACET_SYSTEM_PROMPT: pageBriefing.PAGE_BRIEFING_FACET_SYSTEM_PROMPT,
  PAGE_BRIEFING_STITCH_SYSTEM_PROMPT: pageBriefing.PAGE_BRIEFING_STITCH_SYSTEM_PROMPT,
  PAGE_BRIEFING_COMPRESS_SYSTEM_PROMPT: pageBriefing.PAGE_BRIEFING_COMPRESS_SYSTEM_PROMPT,

  // oncall v2
  generateOncallConcern: oncallV2.generateOncallConcern,
  generateOncallSlice: oncallV2.generateOncallSlice,
  buildOncallConcernPrompt: oncallV2.buildOncallConcernPrompt,
  buildOncallSlicePrompt: oncallV2.buildOncallSlicePrompt,
  ONCALL_CONCERN_SYSTEM_PROMPT: oncallV2.ONCALL_CONCERN_SYSTEM_PROMPT,
  ONCALL_SLICE_SYSTEM_PROMPT: oncallV2.ONCALL_SLICE_SYSTEM_PROMPT,

  // cfdcfi
  generateCfdcfiConcern: cfdcfi.generateCfdcfiConcern,
  generateCfdcfiSlice: cfdcfi.generateCfdcfiSlice,
  buildCfdcfiConcernPrompt: cfdcfi.buildCfdcfiConcernPrompt,
  buildCfdcfiSlicePrompt: cfdcfi.buildCfdcfiSlicePrompt,
  CFDCFI_CONCERN_SYSTEM_PROMPT: cfdcfi.CFDCFI_CONCERN_SYSTEM_PROMPT,
  CFDCFI_SLICE_SYSTEM_PROMPT: cfdcfi.CFDCFI_SLICE_SYSTEM_PROMPT,

  // Exposed for testing
  _internals: {
    buildUserPrompt: execSummary.buildUserPrompt,
    buildTicketContext: execSummary.buildTicketContext,
    buildGateGapsLine: execSummary.buildGateGapsLine,
    buildReleaseContextBlock: execSummary.buildReleaseContextBlock,
    buildReleaseSummaryPrompt: releaseSummary.buildReleaseSummaryPrompt,
    buildSchedulePressureBlock: releaseSummary.buildSchedulePressureBlock,
    buildProjectAssessmentPrompt: projectAssessment.buildProjectAssessmentPrompt,
    parseProjectAssessments: projectAssessment.parseProjectAssessments,
    buildSosTierPrompt: sosTier.buildSosTierPrompt,
    buildSosOverallPrompt: sosOverall.buildSosOverallPrompt,
    buildSosLeaderReleasePrompt: sosOverall.buildSosLeaderReleasePrompt,
    buildSprintLeadershipAsksPrompt: sprintLeadership.buildSprintLeadershipAsksPrompt,
    buildOncallSummaryPrompt: oncallSummary.buildOncallSummaryPrompt,
    buildReleaseAnnouncementPrompt: releaseAnnouncement.buildReleaseAnnouncementPrompt,
    parseSprintLeadershipAsks: sprintLeadership.parseSprintLeadershipAsks,
    extractKeysFromItems: sosTier.extractKeysFromItems,
    collectCalloutKeys: sosTier.collectCalloutKeys,
    formatCalloutsBlock: sosTier.formatCalloutsBlock,
    TIER_LABELS: sosTier.TIER_LABELS,
    buildOncallConcernPrompt: oncallV2.buildOncallConcernPrompt,
    buildOncallSlicePrompt: oncallV2.buildOncallSlicePrompt,
    buildCfdcfiConcernPrompt: cfdcfi.buildCfdcfiConcernPrompt,
    buildCfdcfiSlicePrompt: cfdcfi.buildCfdcfiSlicePrompt,
  },
};
