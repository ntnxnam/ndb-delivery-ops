const { getFieldValue } = require('./constants');
const { spanInfoFromRow, widerSpanInfo, spanFromProjectKey, isHomeProject, spanCatalog, spanRow } = require('./spanCatalog');
const { issueKeyToProject } = require('./linkedHelpers');

function buildEpicProjectClusters(issues) {
  const clusters = new Map(); // epicKey → Set(projectKey)

  const add = (epicKey, projectKey) => {
    if (!epicKey) return;
    const ek = String(epicKey);
    if (!clusters.has(ek)) clusters.set(ek, new Set());
    const pk = String(projectKey || '').trim().toUpperCase() || issueKeyToProject(ek);
    if (pk) clusters.get(ek).add(pk);
  };

  (issues || []).forEach((iss) => {
    if (!iss?.key) return;
    const type = String(iss.issueType || '').toLowerCase();
    const epicKey =
      iss.epicKey ||
      (type === 'epic' ? iss.key : null) ||
      (iss.parentKey && String(iss.parentKey));

    if (iss.epicKey) {
      add(iss.epicKey, iss.project);
      add(iss.epicKey, issueKeyToProject(iss.epicKey));
      add(iss.epicKey, issueKeyToProject(iss.key));
    }
    if (type === 'epic') {
      add(iss.key, iss.project);
      add(iss.key, issueKeyToProject(iss.key));
    }
    // Children often only have parentKey pointing at the Epic
    if (iss.parentKey) {
      add(iss.parentKey, iss.project);
      add(iss.parentKey, issueKeyToProject(iss.parentKey));
      add(iss.parentKey, issueKeyToProject(iss.key));
    }
    // Linked tickets under the same epic key in the payload
    (iss.links || []).forEach((link) => {
      if (!link?.key) return;
      if (iss.epicKey) add(iss.epicKey, link.project || issueKeyToProject(link.key));
      if (type === 'epic') add(iss.key, link.project || issueKeyToProject(link.key));
    });
  });

  return clusters;
}

/** True if epic (or any child in payload) involves ENG/NCN/anything other than ERA home. */
function epicClusterImpliesNutanix(epicKey, clusters, cfg) {
  if (!epicKey) return false;
  const projects = clusters.get(String(epicKey));
  if (!projects || !projects.size) {
    const pk = issueKeyToProject(epicKey);
    return pk ? !isHomeProject(pk, cfg) : false;
  }
  for (const pk of projects) {
    if (!isHomeProject(pk, cfg)) return true;
  }
  return false;
}

function tagIssuesEw(issues, cfg) {
  (issues || []).forEach((iss) => {
    iss.operationMode = resolveOperationMode(iss.source);
    iss.spanInfo = classifyEwSpan(iss.labels, cfg);
    iss.span = iss.spanInfo.id;
  });
  return issues;
}

function tagSectionEw(section, cfg) {
  if (!section?.issues?.length) return section;
  tagIssuesEw(section.issues, cfg);
  return section;
}

function collectSectionIssues(sections) {
  const out = [];
  const push = (sec) => {
    if (Array.isArray(sec?.issues)) out.push(...sec.issues);
  };
  push(sections.partnershipBlockedBy);
  push(sections.partnershipBlocks);
  push(sections.trainLabels);
  push(sections.wishlist);
  push(sections.wishlistLinked);
  push(sections.wishlistUnlinked);
  push(sections.partnerOrphans);
  push(sections.waitRoots);
  push(sections.blockerHops);
  (sections.companions || []).forEach((c) => {
    push(c.hierarchy);
    push(c.external);
  });
  (sections.earlyCalls || []).forEach((bundle) => {
    const s = bundle?.sections || {};
    push(s.trainLabels);
    push(s.wishlist);
    push(s.wishlistLinked);
    push(s.wishlistUnlinked);
    push(s.partnerOrphans);
  });
  return out;
}

/**
 * When a ticket has no *-ew label, park it using:
 * 1) Own JIRA project — ERA/FEAT/NDB* always Peer NDB (never “upgraded” to nutanix
 *    just because the same FEAT is also blocked by ENG/NCN).
 * 2) For non-home tickets only: EW labels on links, epic/children mix (ENG/NCN → nutanix),
 *    parent project keys, then own project.
 *
 * Bug example: FEAT-19454 is blocked by ENG-* and ERA-67814. ERA/FEAT must stay Peer NDB;
 * only the ENG blockers park as Nutanix EW.
 */
function enrichSpansFromLinksAndProjects(sections, cfg) {
  const issues = collectSectionIssues(sections);
  if (!issues.length) return;

  tagIssuesEw(issues, cfg);

  const byKey = new Map();
  issues.forEach((iss) => {
    if (iss?.key) byKey.set(String(iss.key), iss);
  });

  const epicClusters = buildEpicProjectClusters(issues);
  const nutanixSpan = () => spanInfoFromRow(spanRow(cfg, 'nutanix_ew'), 'inferred_epic_non_era');
  const ndbSpan = () => spanInfoFromRow(spanRow(cfg, 'ndb_ew'), 'inferred_project');

  for (let round = 0; round < 3; round += 1) {
    let changed = false;
    issues.forEach((iss) => {
      if (!iss || iss.span !== 'team_internal') return;

      // Hard rule: ticket lives in ERA/FEAT/NDB* → Peer NDB. Sibling ENG blockers
      // on the same FEAT must not recolor this ticket as Nutanix EW.
      const ownProject = String(iss.project || issueKeyToProject(iss.key) || '').toUpperCase();
      if (isHomeProject(ownProject, cfg)) {
        const home = ndbSpan();
        iss.spanInfo = home;
        iss.span = home.id;
        changed = true;
        return;
      }

      let best = null;
      let inferSource = null;

      (iss.links || []).forEach((link) => {
        const linkProject = link.project || issueKeyToProject(link.key);
        // Only inherit EW *labels* from linked tickets — never inherit a sibling's
        // nutanix park just because ENG is also linked on the same parent.
        if (Array.isArray(link.labels) && link.labels.length) {
          const fromLabels = classifyEwSpan(link.labels, cfg, 'inferred_link');
          if (fromLabels.id !== 'team_internal') {
            best = widerSpanInfo(best, fromLabels);
            inferSource = 'inferred_link';
            return;
          }
        }
        const linked = byKey.get(link.key);
        if (linked && linked.spanInfo?.source === 'jira_label' && linked.span !== 'team_internal') {
          best = widerSpanInfo(best, { ...linked.spanInfo, source: 'inferred_link' });
          inferSource = 'inferred_link';
          return;
        }
        // Non-home ticket linked only to ENG/NCN with no labels → nutanix hint
        if (linkProject && !isHomeProject(linkProject, cfg)) {
          best = widerSpanInfo(best, nutanixSpan());
          inferSource = inferSource || 'inferred_link_project';
        }
      });

      // Epic / children mix: ENG/NCN involved → nutanix (for non-home tickets only)
      const epicRefs = [];
      if (iss.epicKey) epicRefs.push(iss.epicKey);
      if (String(iss.issueType || '').toLowerCase() === 'epic') epicRefs.push(iss.key);
      if (iss.parentKey) epicRefs.push(iss.parentKey);
      epicRefs.forEach((ref) => {
        if (epicClusterImpliesNutanix(ref, epicClusters, cfg)) {
          best = widerSpanInfo(best, nutanixSpan());
          inferSource = 'inferred_epic_non_era';
        }
      });

      [iss.parentKey, iss.epicKey, iss.parentLinkKey].filter(Boolean).forEach((refKey) => {
        const refProject = issueKeyToProject(refKey);
        // Parent in ERA/FEAT does not force nutanix; parent in ENG does.
        if (refProject && !isHomeProject(refProject, cfg)) {
          best = widerSpanInfo(best, nutanixSpan());
          inferSource = inferSource || 'inferred_parent_project';
          return;
        }
        const parent = byKey.get(refKey);
        if (
          parent &&
          parent.spanInfo?.source === 'jira_label' &&
          parent.span &&
          parent.span !== 'team_internal'
        ) {
          best = widerSpanInfo(best, { ...parent.spanInfo, source: 'inferred_parent' });
          inferSource = inferSource || 'inferred_parent';
        }
      });

      if (!best || best.id === 'team_internal') {
        const fromOwn = spanFromProjectKey(ownProject, cfg);
        if (fromOwn) {
          best = fromOwn;
          inferSource = 'inferred_project';
        }
      }

      if (best && best.id !== 'team_internal') {
        iss.spanInfo = {
          ...best,
          source: inferSource || best.source || 'inferred',
        };
        iss.span = iss.spanInfo.id;
        changed = true;
      }
    });
    if (!changed) break;
  }
}

module.exports = {
  buildEpicProjectClusters, epicClusterImpliesNutanix, tagIssuesEw, tagSectionEw,
  collectSectionIssues, enrichSpansFromLinksAndProjects,
};
