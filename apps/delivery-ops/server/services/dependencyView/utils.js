const {
  SPRINT_FIELD_IDS, CODE_COMPLETE_FIELD, getFieldValue,
} = require('./constants');

function isoDay(value) {
  if (value == null || value === '') return null;
  const s = typeof value === 'string' ? value : String(value);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function addDaysIso(iso, days) {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function issueTypeFlags(issueType) {
  const upper = String(issueType || '').toUpperCase();
  const isPortfolio =
    upper.includes('X-FEAT') ||
    upper.includes('CAPABILITY') ||
    upper.includes('FEATURE') ||
    upper.includes('INITIATIVE');
  const isEpic = !isPortfolio && upper.includes('EPIC');
  return { upper, isPortfolio, isEpic };
}

/**
 * Parse sprint id / name / endDate from raw JIRA sprint custom fields.
 * GreenHopper strings often embed endDate=… so we can avoid an API round-trip.
 */
function parseSprintFromRaw(raw) {
  let bestId = null;
  let bestName = null;
  let bestEnd = null;

  const consider = (item) => {
    if (item == null) return;
    if (typeof item === 'number' && !Number.isNaN(item)) {
      bestId = item;
      return;
    }
    if (typeof item === 'object') {
      if (item.id != null) bestId = Number(item.id);
      if (item.name) bestName = String(item.name);
      const end = isoDay(item.endDate || item.enddate);
      if (end) bestEnd = end;
      return;
    }
    if (typeof item === 'string') {
      const idMatches = [...item.matchAll(/id=(\d+)/g)];
      if (idMatches.length) bestId = Number(idMatches[idMatches.length - 1][1]);
      const nameM = item.match(/name=([^,\]]+)/);
      if (nameM) bestName = nameM[1].trim();
      const endM = item.match(/endDate=([^,\]]+)/);
      if (endM && endM[1] && !/<null>/i.test(endM[1])) {
        const end = isoDay(endM[1]);
        if (end) bestEnd = end;
      }
      if (/^\d+$/.test(item.trim())) bestId = Number(item.trim());
    }
  };

  for (const fid of SPRINT_FIELD_IDS) {
    const v = raw[fid];
    if (v == null) continue;
    if (Array.isArray(v)) v.forEach(consider);
    else consider(v);
  }

  return {
    sprintId: bestId != null && !Number.isNaN(bestId) ? bestId : null,
    sprintName: bestName || null,
    sprintEndDate: bestEnd || null,
  };
}

/**
 * Tile target date per Nutanix hierarchy:
 * - Feature / Initiative / X-FEAT / Capability → Code Complete
 * - Epic → Due Date
 * - Task / Bug / etc → Due Date, else sprint end (inferred)
 */
function resolveTargetDate(raw, issueType, sprintHint = {}) {
  const { isPortfolio, isEpic } = issueTypeFlags(issueType);
  const due = isoDay(raw.duedate);
  const cc = isoDay(raw[CODE_COMPLETE_FIELD]);
  const sprintEnd = sprintHint.sprintEndDate || null;
  const sprintName = sprintHint.sprintName || null;
  const sprintId = sprintHint.sprintId || null;

  if (isPortfolio) {
    return {
      targetDate: cc,
      targetDateSource: cc ? 'code_complete' : null,
      targetDateLabel: 'Code Complete',
      sprintId,
      sprintName,
      sprintEndDate: sprintEnd,
    };
  }
  if (isEpic) {
    return {
      targetDate: due,
      targetDateSource: due ? 'due_date' : null,
      targetDateLabel: 'Due date',
      sprintId,
      sprintName,
      sprintEndDate: sprintEnd,
    };
  }
  if (due) {
    return {
      targetDate: due,
      targetDateSource: 'due_date',
      targetDateLabel: 'Due date',
      sprintId,
      sprintName,
      sprintEndDate: sprintEnd,
    };
  }
  if (sprintEnd) {
    return {
      targetDate: sprintEnd,
      targetDateSource: 'sprint_end',
      targetDateLabel: 'Sprint end',
      sprintId,
      sprintName,
      sprintEndDate: sprintEnd,
    };
  }
  return {
    targetDate: null,
    targetDateSource: null,
    targetDateLabel: null,
    sprintId,
    sprintName,
    sprintEndDate: null,
  };
}

/**
 * Nutanix hierarchy-aware start/end for Gantt bars.
 * Start: ticket start if present, else release EC (NOT created — created pins ancient FEATs to the left).
 * End: gate dates / due date by issue type. No fabricated created+14 bars.
 *
 * @param {object} raw
 * @param {string} issueType
 * @param {{ ecDate?: string|null, gaDate?: string|null }} [releaseCtx]
 * @param {{ sprintEndDate?: string|null }} [sprintHint]
 */
function resolveIssueTimeline(raw, issueType, releaseCtx = {}, sprintHint = {}) {
  const { isPortfolio, isEpic } = issueTypeFlags(issueType);
  const created = isoDay(raw.created);
  const updated = isoDay(raw.updated);
  const due = isoDay(raw.duedate);
  const cc = isoDay(raw[CODE_COMPLETE_FIELD]);
  const cg = isoDay(raw[COMMIT_GATE_FIELD]);
  const pg = isoDay(raw[PROMOTION_GATE_FIELD]);
  const releaseEc = isoDay(releaseCtx.ecDate);
  const releaseGa = isoDay(releaseCtx.gaDate);
  const sprintEnd = isoDay(sprintHint.sprintEndDate);

  let endDate = null;
  if (isPortfolio) {
    // Display hierarchy prefers Code Complete; timeline still allows CG/PG as fallthrough
    endDate = cc || pg || cg || due;
  } else if (isEpic) {
    endDate = due || cc || pg;
  } else {
    endDate = due || sprintEnd;
  }

  // Hierarchy: prefer release EC as start fallback — never invent from created alone
  let startDate = releaseEc || null;
  let barKind = 'range';

  if (isPortfolio || isEpic) {
    if (endDate && startDate && startDate > endDate) {
      startDate = addDaysIso(endDate, -14);
      barKind = 'estimated';
    } else if (endDate && !startDate) {
      startDate = addDaysIso(endDate, -14);
      barKind = 'estimated';
    } else if (!endDate && startDate && releaseGa) {
      endDate = releaseGa;
      barKind = 'estimated';
    } else if (!endDate && !startDate) {
      barKind = 'undated';
    } else if (!endDate && startDate) {
      // Have EC but no gate/due — do not draw a fake 14-day stub from EC
      barKind = 'undated';
      startDate = null;
    }
  } else {
    // Stories/tasks/bugs: due date, else sprint end (inferred)
    if (endDate && !due && sprintEnd && endDate === sprintEnd) {
      barKind = 'sprint_inferred';
    }
    if (endDate && startDate && startDate > endDate) {
      startDate = addDaysIso(endDate, -7);
      if (barKind !== 'sprint_inferred') barKind = 'estimated';
    } else if (endDate && !startDate) {
      startDate = addDaysIso(endDate, -7);
      if (barKind !== 'sprint_inferred') barKind = 'estimated';
    } else if (!endDate) {
      barKind = 'undated';
      startDate = null;
    }
  }

  const isMilestone = startDate && endDate && startDate === endDate;
  if (isMilestone && barKind !== 'sprint_inferred') barKind = 'milestone';

  return {
    startDate,
    endDate,
    barKind,
    dateFields: {
      created,
      updated,
      due,
      codeComplete: cc,
      commitGate: cg,
      promotionGate: pg,
      releaseEc,
      sprintEnd,
      releaseGa,
    },
  };
}


module.exports = {
  isoDay, addDaysIso, issueTypeFlags, parseSprintFromRaw, resolveTargetDate, resolveIssueTimeline,
};
