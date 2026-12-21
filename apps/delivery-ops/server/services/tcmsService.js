/**
 * TCMS Service - Fetches Quality Index (QI) and test metrics for Jira features.
 *
 * Uses GET /api/v1/quality_index with milestone and feats parameters
 * to get per-feature QI data with team and component breakdowns.
 *
 * API base: https://tcms.eng.nutanix.com
 * Concurrency: max 5 parallel TCMS calls to avoid rate-limiting.
 */

const axios = require('axios');
const { tcmsCache } = require('../utils/simpleCache');

const TCMS_QI_PATH = '/api/v1/quality_index';
const TCMS_MILESTONE_AGG = '/api-readonly/v1/milestone_all_test_cases/aggregate';
const TCMS_MILESTONE_TOTAL = '/api-readonly/v1/milestone_all_test_cases/aggregate/total';

function getTcmsBaseUrl(tcmsConfig) {
  if (tcmsConfig?.baseUrl) return String(tcmsConfig.baseUrl).trim().replace(/\/+$/, '') || null;
  try { const g = require('../config/tcmsConfig.json'); if (g?.baseUrl) return String(g.baseUrl).trim().replace(/\/+$/, '') || null; } catch {}
  return null;
}
function getTcmsSegment(tcmsConfig) {
  if (tcmsConfig?.projectSegment) return String(tcmsConfig.projectSegment).trim() || null;
  try { const g = require('../config/tcmsConfig.json'); if (g?.projectSegment) return String(g.projectSegment).trim() || null; } catch {}
  return null;
}
const CONCURRENCY_LIMIT = 5;
const TCMS_TIMEOUT_MS = 15000; // Reduced from 30s to 15s

function getTestSetsMilestone(milestone) {
  if (!milestone) return milestone;
  if (milestone === 'master') return 'master';
  if (milestone.endsWith('-master')) return 'master';
  return milestone;
}

async function fetchMilestoneMetrics(featKey, milestone, timeFilter = 'all', category = 'all', tcmsConfig) {
  const baseUrl = getTcmsBaseUrl(tcmsConfig);
  if (!baseUrl) return null;
  try {
    const baseAnd = [{ 'test_case.metadata.requirements': featKey }, { 'test_case.deprecated': false }];
    if (category === 'system' || category === 'functional') {
      const tsMilestone = getTestSetsMilestone(milestone);
      const sysRegex = `^test_sets/milestones/${tsMilestone}/[^/]+/SystemTest/`;
      const catFilter = category === 'system'
        ? { 'test_case.test_sets': { $regex: sysRegex } }
        : { 'test_case.test_sets': { $not: { $regex: sysRegex } } };
      baseAnd.push(catFilter);
    }
    const filters = JSON.stringify({ $and: baseAnd });
    const LEGACY_TIME_FILTERS = { 'Last 4 Week': 'four_weeks', 'Last 4 Weeks': 'four_weeks' };
    const VALID_TIME_FILTERS = ['all', 'four_weeks'];
    const tcmsTimeFilter = LEGACY_TIME_FILTERS[timeFilter] || (VALID_TIME_FILTERS.includes(timeFilter) ? timeFilter : 'all');
    const resp = await axios.get(`${baseUrl}/api/v1/all_test_cases/aggregate/metrics`, {
      params: { aggregation_field: 'test_case.metadata.requirements', time_filter: tcmsTimeFilter, target: `${milestone}-qcow2`, feat_type: 'all', filters },
      timeout: TCMS_TIMEOUT_MS,
    });
    const row = resp.data?.data?.[0];
    if (!row) return null;
    return {
      qi: row.average_total_op_success_percentage ?? row.average_run_op_success_percentage ?? null,
      total: row.total ?? null,
      run: row.run ?? null,
      passed: row.passed ?? null,
      failed: row.failed ?? null,
      manual: { qi: row.average_manual_op_success_percentage ?? null, run: row.manual_run ?? null, passed: row.manual_passed ?? null, failed: row.manual_failed ?? null, rate: row.manual_passed_percentage ?? null },
      automation: { qi: row.average_automation_op_success_percentage ?? null, run: row.automation_run ?? null, passed: row.automation_passed ?? null, failed: row.automation_failed ?? null, rate: row.automation_passed_percentage ?? null },
      raw: row,
    };
  } catch (e) {
    const isTimeout = e.code === 'ECONNABORTED' || (e.message || '').includes('timeout');
    console.warn(`[tcmsService] fetchMilestoneMetrics failed for ${featKey}@${milestone} (${timeFilter}):`, isTimeout ? 'timeout' : (e?.response?.data || e.message));
    return null;
  }
}

async function fetchMilestoneCount(featKey, milestone, tcmsConfig) {
  const baseUrl = getTcmsBaseUrl(tcmsConfig);
  if (!baseUrl) return null;
  try {
    const body = [{ $match: { $and: [{ target_milestone: milestone }, { 'test_case.metadata.requirements': featKey }, { 'test_case.deprecated': false }] } }];
    const resp = await axios.post(`${baseUrl}${TCMS_MILESTONE_TOTAL}`, body, { timeout: TCMS_TIMEOUT_MS, headers: { 'Content-Type': 'application/json' } });
    if (resp.data && typeof resp.data.total === 'number') {
      return { total: resp.data.total, qi: null };
    }
    return null;
  } catch (e) {
    return null;
  }
}

/**
 * Build the TCMS UI link for a given feature key and release version.
 * Example: https://tcms.eng.nutanix.com/#/testcases/NDB/2.11/qcow2?search=[{"field":"Requirements","op":"$eq","value":["FEAT-16363"]}]
 *
 * @param {string} featKey    - e.g. "FEAT-16363"
 * @param {string} fixVersion - e.g. "NDB-2.11"
 */
function stripReleasePrefix(version, tcmsConfig) { if (!version) return ''; const prefixes = tcmsConfig?.releasePrefixes || []; for (const p of prefixes) { if (!p) continue; if (version.startsWith(p)) return version.slice(p.length); if (version.toLowerCase().startsWith(p.toLowerCase())) return version.slice(p.length); } const m = version.match(/^[A-Za-z]+\s*[- ]\s*(.*)/); if (m) return m[1]; return version; }
function buildTcmsQueryUrl(featKey, fixVersion, tcmsConfig) {
  const baseUrl = getTcmsBaseUrl(tcmsConfig);
  const segment = getTcmsSegment(tcmsConfig);
  if (!baseUrl || !segment) return null;
  const versionNum = stripReleasePrefix(fixVersion, tcmsConfig);
  const search = encodeURIComponent(JSON.stringify([
    { field: 'Requirements', op: '$eq', value: [featKey] }
  ]));
  return `${baseUrl}/#/testcases/${segment}/${versionNum}/qcow2?search=${search}&tab=package_type&type=All`;
}

/**
 * Call TCMS quality_index API for a feature key on a given milestone.
 * Returns { qi, teams, feats } or null on error.
 *
 * Response format:
 * {
 *   "date": "2026-05-06",
 *   "QI": 78,
 *   "teams": [{"name": "ndb-2.11/FUNCTIONAL", "QI": 82}],
 *   "feats": [{"name": "FEAT-30989", "QI": 93}]
 * }
 *
 * @param {string} featKey  - Jira feature key, e.g. "FEAT-16363"
 * @param {string} milestone - TCMS milestone name, e.g. "master" or "NDB-2.11"
 */
async function fetchFeatureMetrics(featKey, milestone, tcmsConfig) {
  const baseUrl = tcmsConfig ? getTcmsBaseUrl(tcmsConfig) : null;
  if (tcmsConfig && !baseUrl) return null;
  const effectiveBase = baseUrl || null;
  const cacheKey = `${featKey}:${milestone}`;
  
  // Check cache first
  const cached = tcmsCache.get(cacheKey);
  if (cached) {
    console.log(`[tcmsService] Cache hit for ${cacheKey}`);
    return cached;
  }

  try {
    console.log(`[tcmsService] Fetching TCMS data for ${cacheKey}`);
    // If no tcmsConfig supplied, this is legacy direct call — require baseUrl
    if (!effectiveBase) return null;
    const response = await axios.get(`${effectiveBase}${TCMS_QI_PATH}`, {
      params: {
        milestone: milestone,
        feats: featKey
      },
      timeout: TCMS_TIMEOUT_MS
    });

    const data = response.data;
    if (!data) {
      console.warn(`[tcmsService] No data returned for ${featKey}@${milestone}`);
      return null;
    }

    // Extract feature-specific QI from feats array
    let featureQI = null;
    if (data.feats && Array.isArray(data.feats)) {
      const feat = data.feats.find(f => f.name === featKey);
      featureQI = feat ? feat.QI : null;
    }

    // Use feature-specific QI if available, otherwise fall back to overall QI
    const qi = featureQI !== null ? featureQI : data.QI;
    if (qi != null || (data.teams && data.teams.length)) {
      const result = {
        qi: qi,
        total: data.total ?? null,
        passed: null,
        failed: null,
        components: data.teams || [],
        date: data.date,
        overallQI: data.QI,
        featureQI: featureQI
      };
      tcmsCache.set(cacheKey, result);
      return result;
    }
    // quality_index has no entry -> fallback to milestone+requirements metrics (all_test_cases/aggregate/metrics)
    const m = await fetchMilestoneMetrics(featKey, milestone, 'all', undefined, tcmsConfig);
    if (m) {
      const result = { qi: m.qi, total: m.total, run: m.run, passed: m.passed, failed: m.failed, manual: m.manual, automation: m.automation, raw: m.raw, date: data.date || null, overallQI: null, featureQI: null };
      tcmsCache.set(cacheKey, result);
      return result;
    }
    const fallback = await fetchMilestoneCount(featKey, milestone, tcmsConfig);
    if (fallback && fallback.total != null) {
      const result = { qi: null, total: fallback.total, passed: null, failed: null, components: [], date: data.date || null, overallQI: null, featureQI: null };
      tcmsCache.set(cacheKey, result);
      return result;
    }
    tcmsCache.set(cacheKey, null, 60000);
    return null;
  } catch (err) {
    const m = await fetchMilestoneMetrics(featKey, milestone, 'all', undefined, tcmsConfig);
    if (m) {
      const result = { qi: m.qi, total: m.total, run: m.run, passed: m.passed, failed: m.failed, manual: m.manual, automation: m.automation, raw: m.raw, date: null, overallQI: null, featureQI: null };
      tcmsCache.set(cacheKey, result);
      return result;
    }
    const fallback = await fetchMilestoneCount(featKey, milestone, tcmsConfig);
    if (fallback && fallback.total != null) {
      const result = { qi: null, total: fallback.total, passed: null, failed: null, components: [], date: null, overallQI: null, featureQI: null };
      tcmsCache.set(cacheKey, result);
      return result;
    }
    const isTimeout = err.code === 'ECONNABORTED' || err.message.includes('timeout');
    const errorMsg = isTimeout ? 'Request timeout' : (err?.response?.data || err.message);
    console.warn(`[tcmsService] fetchFeatureMetrics failed for ${featKey}@${milestone}:`, errorMsg);
    tcmsCache.set(cacheKey, null, 60000);
    return null;
  }
}

/**
 * Release-level QI for a TCMS milestone (milestone = release name, e.g. "NDB-2.11").
 * Returns { qi, date } or null when TCMS has no quality_index for the milestone.
 */
async function fetchReleaseQI(milestone, tcmsConfig) {
  if (!milestone) return null;
  const baseUrl = tcmsConfig ? getTcmsBaseUrl(tcmsConfig) : null;
  if (tcmsConfig && !baseUrl) return null;
  const effectiveBase = baseUrl;
  if (!effectiveBase) return null;
  const cacheKey = `release-qi:${milestone}`;
  const cached = tcmsCache.get(cacheKey);
  if (cached) return cached.none ? null : cached;
  try {
    const response = await axios.get(`${effectiveBase}${TCMS_QI_PATH}`, {
      params: { milestone },
      timeout: TCMS_TIMEOUT_MS,
    });
    const data = response.data;
    const qi = data && !Array.isArray(data) && data.QI != null ? Number(data.QI) : null;
    if (qi == null || Number.isNaN(qi)) {
      tcmsCache.set(cacheKey, { none: true });
      return null;
    }
    const result = { qi, date: data.date || null };
    tcmsCache.set(cacheKey, result);
    return result;
  } catch (err) {
    console.warn(`[tcmsService] fetchReleaseQI failed for ${milestone}:`, err.message);
    return null;
  }
}

/**
 * Enrich a single item with TCMS data.
 * - Attaches item.tcmsQueryUrl (constructed URL)
 * - Attaches item.tcmsQI = { master, branch? }
 *
 * @param {object}  item       - Jira item with at least { key }
 * @param {string}  fixVersion - e.g. "NDB-2.11"
 * @param {boolean} isLongTerm - if true, only fetch master (branch doesn't exist for long-term)
 */
async function fetchMergedMetrics(featKey, milestone, timeFilter = 'all', category = 'all', tcmsConfig) {
  const [qiRes, mRes] = await Promise.allSettled([fetchFeatureMetrics(featKey, milestone, tcmsConfig), fetchMilestoneMetrics(featKey, milestone, timeFilter, category, tcmsConfig)]);
  const qi = qiRes.status === 'fulfilled' ? qiRes.value : null;
  const m = mRes.status === 'fulfilled' ? mRes.value : null;
  if (!qi && !m) return null;
  // For time-filtered windows (e.g. Last 4 weeks) don't fall back to overall QI — show empty if no recent runs
  if (timeFilter !== 'all' && !m) return null;
  const isWindow = timeFilter !== 'all';
  // Merge: prefer metrics manual/automation/run; for windowed calls never fall back to qi (avoids echoing Overall)
  return {
    qi: isWindow ? (m?.qi ?? null) : (m?.qi ?? qi?.qi ?? null),
    total: isWindow ? (m?.total ?? null) : (m?.total ?? qi?.total ?? null),
    run: m?.run ?? null,
    passed: m?.passed ?? null,
    failed: m?.failed ?? null,
    manual: isWindow ? (m?.manual ?? null) : (m?.manual ?? (qi ? { qi: qi.qi, run: null, passed: null, failed: null, rate: qi.qi } : null)),
    automation: isWindow ? (m?.automation ?? null) : (m?.automation ?? (qi ? { qi: qi.qi, run: null, passed: null, failed: null, rate: qi.qi } : null)),
    date: qi?.date ?? null,
    overallQI: qi?.overallQI ?? null,
    featureQI: qi?.featureQI ?? null,
  };
}

async function enrichItemWithQuality(item, fixVersion, isLongTerm = false, tcmsConfig) {
  try {
    item.tcmsQueryUrl = buildTcmsQueryUrl(item.key, fixVersion, tcmsConfig);
    const segment = getTcmsSegment(tcmsConfig);
    if (!segment) {
      // No TCMS segment configured — hide TCMS data, keep URL as null
      item.tcmsQuality = null;
      item.tcmsQI = null;
      return item;
    }
    const masterMilestone = `${segment}-master`;
    const branchMilestone = fixVersion;
    // Fetch functional / system separately per window (distinct TCMS filters via test_case.test_sets regex)
    const [
      masterAllFunc, masterAllSys,
      masterLastFunc, masterLastSys,
      branchAllFunc, branchAllSys,
      branchLastFunc, branchLastSys,
    ] = await Promise.all([
      fetchMergedMetrics(item.key, masterMilestone, 'all', 'functional', tcmsConfig),
      fetchMergedMetrics(item.key, masterMilestone, 'all', 'system', tcmsConfig),
      fetchMergedMetrics(item.key, masterMilestone, 'four_weeks', 'functional', tcmsConfig),
      fetchMergedMetrics(item.key, masterMilestone, 'four_weeks', 'system', tcmsConfig),
      isLongTerm ? null : fetchMergedMetrics(item.key, branchMilestone, 'all', 'functional', tcmsConfig),
      isLongTerm ? null : fetchMergedMetrics(item.key, branchMilestone, 'all', 'system', tcmsConfig),
      isLongTerm ? null : fetchMergedMetrics(item.key, branchMilestone, 'four_weeks', 'functional', tcmsConfig),
      isLongTerm ? null : fetchMergedMetrics(item.key, branchMilestone, 'four_weeks', 'system', tcmsConfig),
    ]);
    const toTable = (funcM, sysM) => {
      if (!funcM && !sysM) return null;
      return {
        functional: funcM ? { manual: funcM.manual, automation: funcM.automation } : null,
        system: sysM ? { manual: sysM.manual, automation: sysM.automation } : null,
      };
    };
    const toTableLegacy = (m) => m ? { functional: { manual: m.manual, automation: m.automation }, system: { manual: m.manual, automation: m.automation } } : null;
    // Fallback: if one category failed but the other succeeded, keep distinct; if both null, null
    const buildTable = (f, s) => {
      if (!f && !s) return null;
      // If API returns identical for both (e.g. TCMS not yet splitting), data will naturally be identical — no clone
      return toTable(f, s);
    };
    const masterAll = buildTable(masterAllFunc, masterAllSys);
    const masterLast = buildTable(masterLastFunc, masterLastSys);
    const branchAll = isLongTerm ? null : buildTable(branchAllFunc, branchAllSys);
    const branchLast = isLongTerm ? null : buildTable(branchLastFunc, branchLastSys);
    // Back-compat: if distinct fetch returns all-null due to transient error, try legacy single-fetch fallback (not cloned)
    // We already have distinct; no clone path — keep as-is so failures show as Not Set rather than echoed Overall
    item.tcmsQuality = {
      releaseOverall: branchAll,
      releaseLast4Weeks: branchLast,
      releaseLast3Weeks: branchLast, // deprecated alias, remove after 2 sprints
      masterOverall: masterAll,
      masterLast4Weeks: masterLast,
      masterLast3Weeks: masterLast, // deprecated alias, remove after 2 sprints
    };
    // tcmsQI kept for back-compat (branch/master overall combined); use functional as representative
    item.tcmsQI = { master: masterAllFunc || masterAllSys, branch: branchAllFunc || branchAllSys };
  } catch (err) {
    console.warn(`[tcmsService] enrichItemWithQuality failed for ${item.key}:`, err.message);
    item.tcmsQueryUrl = buildTcmsQueryUrl(item.key, fixVersion, tcmsConfig);
    item.tcmsQuality = null;
    item.tcmsQI = null;
  }
  return item;
}

async function enrichItemWithTCMS(item, fixVersion, isLongTerm = false, tcmsConfig) {
  return enrichItemWithQuality(item, fixVersion, isLongTerm, tcmsConfig);
}

/**
 * Process an array of items with concurrency control.
 */
async function enrichWithConcurrency(items, enrichFn, limit = CONCURRENCY_LIMIT) {
  const results = [];
  for (let i = 0; i < items.length; i += limit) {
    const batch = items.slice(i, i + limit);
    const settled = await Promise.allSettled(batch.map(item => enrichFn(item)));
    settled.forEach((result, idx) => {
      if (result.status === 'rejected') {
        console.warn(`[tcmsService] Batch item ${batch[idx]?.key} failed:`, result.reason?.message);
      } else {
        results.push(result.value);
      }
    });
  }
  return results;
}

/**
 * Enrich commit items (master + branch QI).
 * @param {object[]} items
 * @param {string}   fixVersion
 */
async function enrichCommitItemsWithQI(items, fixVersion, tcmsConfig) {
  return enrichWithConcurrency(items, item => enrichItemWithTCMS(item, fixVersion, false, tcmsConfig));
}

/**
 * Enrich long-term funded items (master QI only).
 * @param {object[]} items
 * @param {string}   fixVersion
 */
async function enrichLongTermItemsWithQI(items, fixVersion, tcmsConfig) {
  return enrichWithConcurrency(items, item => enrichItemWithTCMS(item, fixVersion, true, tcmsConfig));
}

module.exports = {
  buildTcmsQueryUrl,
  fetchFeatureMetrics,
  fetchReleaseQI,
  fetchMilestoneMetrics,
  fetchMergedMetrics,
  enrichItemWithTCMS,
  enrichItemWithQuality,
  enrichCommitItemsWithQI,
  enrichLongTermItemsWithQI
};
