/**
 * dependencyViewService — read-only Dependency View overview (Q1–Q7).
 * No JIRA mutates. JQL builders match agent-pack/context/domain/cross-team-dependencies.md.
 */
const fs = require('fs');
const { getJiraBaseUrl } = require('../../utils/getJiraBaseUrl');
const path = require('path');
const { runSearchByJql } = require('../../utils/jiraSearchByJql');
const { getJira } = require('../../utils/jiraClient');
const { getTeamById, loadTeamBoardConfig, normalizeTeamId } = require('../../utils/teamConfig');
const { fetchPreviouslyLinked } = require('../../utils/previouslyLinkedDeps');
const jiraFieldsConfig = require('../../config/jiraFieldsConfig.json');
const { getFieldId, getFieldValue } = require('../../utils/jiraFieldsConfig');

const { DEPENDENCY_VIEW_CONFIG_PATH: CONFIG_PATH, RELEASE_VERSIONS_EMAIL_CONFIG_PATH: RELEASE_CFG_PATH } = require('../../utils/teamConfig');
const RELEASE_COMMIT_FIELD =
  jiraFieldsConfig?.fields?.indicators?.releaseCommit?.id || getFieldId('releaseCommit');
const CODE_COMPLETE_FIELD =
  jiraFieldsConfig?.fields?.checkpointDates?.codeComplete?.id || getFieldId('codeComplete');
const COMMIT_GATE_FIELD =
  jiraFieldsConfig?.fields?.checkpointDates?.commitGate?.id || getFieldId('commitGate');
const PROMOTION_GATE_FIELD =
  jiraFieldsConfig?.fields?.checkpointDates?.promotionGate?.id || getFieldId('promotionGate');
const EPIC_LINK_FIELD =
  jiraFieldsConfig?.fields?.relationships?.epicLink?.id || getFieldId('epicLink');
const PARENT_LINK_FIELD =
  jiraFieldsConfig?.fields?.relationships?.parentLink?.id || getFieldId('parentLink');
/** Sprint custom fields — 10020/10021 from config; 10360 is Nutanix board sprint. */
const SPRINT_FIELD_IDS = [
  jiraFieldsConfig?.fields?.agile?.sprint?.id || getFieldId('sprint'),
  jiraFieldsConfig?.fields?.agile?.sprints?.id || getFieldId('sprints'),
  getFieldId('sprintNdb'),
];
/** Extra search fields so sprint/CC are always present even if config drifts. */
const DEPENDENCY_EXTRA_FIELDS = [
  'issuelinks',
  'components',
  ...SPRINT_FIELD_IDS,
  CODE_COMPLETE_FIELD,
  'duedate',
];

/** Wider project type wins when merging inferred signals. */
const EW_SPAN_RANK = { global_ew: 3, nutanix_ew: 2, ndb_ew: 1, team_internal: 0 };

module.exports = {
  fs, getJiraBaseUrl, path, runSearchByJql, getJira, getTeamById, loadTeamBoardConfig, normalizeTeamId,
  fetchPreviouslyLinked, jiraFieldsConfig, getFieldId, getFieldValue,
  CONFIG_PATH, RELEASE_CFG_PATH,
  RELEASE_COMMIT_FIELD, CODE_COMPLETE_FIELD, COMMIT_GATE_FIELD, PROMOTION_GATE_FIELD,
  EPIC_LINK_FIELD, PARENT_LINK_FIELD, SPRINT_FIELD_IDS, DEPENDENCY_EXTRA_FIELDS, EW_SPAN_RANK,
};
