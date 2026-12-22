import type { JiraIssue } from '../../connectors/jiraConnector.js';
import type { ProcessedTicket } from './types.js';

// ── Helpers — pure transforms ──────────────────────────────────────────────

/**
 * Extract plain text from an Atlassian Document Format (ADF) field value.
 * JIRA returns ADF as a nested JSON object for rich-text fields like
 * customfield_38460 (Executive Status Update).
 */
function extractPlainField(raw: unknown): string {
  if (raw == null || raw === '') return '';
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.value === 'string') return obj.value;
    if (typeof obj.url === 'string') return obj.url;
    if (obj.type === 'doc') return extractAdfText(raw);
  }
  return '';
}

function extractAdfText(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return '';
  const parts: string[] = [];
  function walk(node: Record<string, unknown>): void {
    if (node.type === 'text' && typeof node.text === 'string') {
      parts.push(node.text);
    }
    const children = node.content as Record<string, unknown>[] | undefined;
    if (Array.isArray(children)) {
      children.forEach(walk);
    }
  }
  walk(raw as Record<string, unknown>);
  return parts.join(' ').trim();
}

/**
 * Extract the sprint name string from the raw JIRA sprint field value.
 * customfield_10360 can return an array of sprint objects or a single string.
 */
function extractSprintName(raw: unknown): string {
  if (!raw) return '';
  const arr = Array.isArray(raw) ? raw : [raw];
  const last = arr[arr.length - 1];
  if (!last) return '';
  if (typeof last === 'string') {
    // Sprint name is embedded as name=... in the serialized string
    const match = /name=([^,\]]+)/.exec(last);
    return match ? match[1].trim() : last.trim();
  }
  if (typeof last === 'object') {
    return (last as Record<string, unknown>).name as string ?? '';
  }
  return '';
}

/**
 * Map a raw JIRA issue into a ProcessedTicket row, tagged with the
 * release name and (initial) bucket. Mirrors Python's
 * `_ticket_from_issue` field-for-field.
 *
 * `closedDate` is left null in Phase 1 — Phase 2 (changelog pass) will
 * fill it for Bug/Improvement-Done tickets.
 */
export function ticketFromIssue(
  issue: JiraIssue,
  release: string,
  componentTag: string,
  closedDate: string | null = null
): ProcessedTicket {
  const f = (issue.fields ?? {}) as Record<string, unknown>;
  const issueType = (f.issuetype as { name?: string } | undefined)?.name ?? '';
  const status = f.status as
    | { name?: string; statusCategory?: { name?: string } }
    | undefined;
  const resolution = (f.resolution as { name?: string } | undefined)?.name;
  const fixVersions = (f.fixVersions as { name?: string }[] | undefined) ?? [];
  const labels = (f.labels as string[] | undefined) ?? [];
  const jiraComponents = (f.components as { name?: string }[] | undefined) ?? [];
  const jiraCompNames = jiraComponents
    .map((c) => c.name ?? '')
    .filter((n) => n.length > 0);
  const priority = (f.priority as { name?: string } | undefined)?.name ?? '';
  const assigneeRaw = f.assignee as
    | { name?: string; key?: string }
    | undefined;
  const assignee = assigneeRaw?.name ?? assigneeRaw?.key ?? '';

  const toIsoDate = (raw: unknown): string | null => {
    if (!raw || typeof raw !== 'string') return null;
    const d = raw.split('T')[0];
    return d.length === 10 ? d : null;
  };

  const userDisplay = (raw: unknown): string => {
    if (!raw) return '';
    if (Array.isArray(raw)) {
      const names = (raw as Array<{ displayName?: string; name?: string; key?: string }>)
        .map((u) => u?.displayName || u?.name || u?.key || '')
        .filter(Boolean);
      return names.join(', ');
    }
    const u = raw as { displayName?: string; name?: string; key?: string };
    return u.displayName || u.name || u.key || '';
  };

  // Story Points — applies to ALL work item types (Bug, Spike, Story, PoC, etc.).
  const rawSp = f.customfield_10002;
  const storyPoints: number | null =
    typeof rawSp === 'number' ? rawSp : rawSp != null ? parseFloat(String(rawSp)) || null : null;

  // Parent key from the standard `parent` field (direct children, sub-tasks).
  const parentRaw = f.parent as { key?: string } | undefined;
  const parentKey = parentRaw?.key ?? null;

  // Portfolio Parent Link (customfield_20363 — JPO) — links Epics to their parent FEAT.
  const portfolioParentRaw = f.customfield_20363 as { key?: string } | undefined;
  const portfolioParentKey = portfolioParentRaw?.key ?? null;

  // Epic Link (customfield_10361 in Nutanix JIRA) — links Task/Bug/Test/UnitTest to their Epic.
  // Can come back as a plain string key or as an object with a `key` property.
  const epicLinkRaw = f.customfield_10361;
  const epicLinkKey: string | null =
    typeof epicLinkRaw === 'string'
      ? epicLinkRaw || null
      : epicLinkRaw != null && typeof (epicLinkRaw as Record<string, unknown>).key === 'string'
        ? ((epicLinkRaw as Record<string, unknown>).key as string) || null
        : null;

  return {
    'Issue Key': issue.key,
    Summary: (f.summary as string | undefined) ?? '',
    'Issue Type': issueType,
    Status: status?.name ?? 'Unknown',
    'Status Category': status?.statusCategory?.name ?? '',
    Resolution: resolution ?? 'Unresolved',
    'Fix Version': fixVersions[0]?.name ?? '',
    'All Fix Versions': fixVersions
      .map((v) => v.name ?? '')
      .filter((n) => n.length > 0)
      .join(', '),
    'Resolved Date': (f.resolutiondate as string | null | undefined) ?? null,
    'Created Date': (f.created as string | null | undefined) ?? null,
    'Updated Date': (f.updated as string | null | undefined) ?? null,
    'Closed Date': closedDate,
    'Release Name': release,
    Labels: labels.join(','),
    Components: componentTag,
    'JIRA Components': jiraCompNames.join(', '),
    'Primary Component': jiraCompNames[0] ?? '',
    Priority: priority,
    Assignee: assignee,
    // Effort / velocity — present on all work item types.
    'Story Points': storyPoints,
    // Per jira-date-hierarchy.mdc: Epics use Due Date.
    'Due Date': toIsoDate(f.duedate as string | undefined),
    // Gate dates — non-null on FEAT/Initiative/X-FEAT/Capability tickets only.
    'CC Date': toIsoDate(f.customfield_11067),
    'CG Date': toIsoDate(f.customfield_35863),
    'PG Date': toIsoDate(f.customfield_35864),
    // Parent-link chain for FEAT→Epic→Spike/Story/Bug/Task hierarchy reconstruction.
    'Parent Key': parentKey,
    'Portfolio Parent Key': portfolioParentKey,
    'Epic Link Key': epicLinkKey,
    // Changelog-enriched fields — filled in Phase 2 (enrichClosedDates pass).
    'Last Resolved Date': null,
    'Reopen Count': 0,
    // Gate date history — filled in Phase 3 (enrichGateDateHistory pass).
    'Gate Date History': null,

    // Additional date fields.
    'Test Plan Date': toIsoDate(f.customfield_11068),
    'FS/DS Done Date': toIsoDate(f.customfield_13861),
    'Status Update Date': toIsoDate(f.customfield_45660),

    // People fields — extracting display name or username (multiuserpicker may return array).
    'QA Contact': userDisplay(f.customfield_10860),
    'TPM Owner': userDisplay(f.customfield_27764),
    'Test Lead': userDisplay(f.customfield_11065),
    'GUI Lead': userDisplay(f.customfield_11861),
    'PM Owner': userDisplay(f.customfield_11260),

    // Content / indicators.
    'Status Update': typeof f.customfield_23073 === 'string' ? f.customfield_23073 : '',
    // ADF field — strip to plain text by extracting text nodes from the document structure.
    'Executive Status Update': extractAdfText(f.customfield_38460),
    'Risk Indicator': typeof f.customfield_23560 === 'string'
      ? f.customfield_23560
      : (f.customfield_23560 as { value?: string } | null)?.value ?? '',
    'Risk Assessment': extractPlainField(f.customfield_47780),
    'Path to Green': extractPlainField(f.customfield_55664),

    // Document links — these come back as plain string URLs.
    'Requirements Link': typeof f.customfield_14463 === 'string' ? f.customfield_14463 : '',
    'TCMS Link': typeof f.customfield_31460 === 'string' ? f.customfield_31460 : '',
    'Design Doc Link': typeof f.customfield_14464 === 'string' ? f.customfield_14464 : '',
    'Test Plan Link': typeof f.customfield_14465 === 'string' ? f.customfield_14465 : '',
    'Link to CG checklist': extractPlainField(f.customfield_55662),
    'Link to PG checklist': extractPlainField(f.customfield_55663),

    // Sprint name from the raw NDB board sprint field.
    'Sprint Name': extractSprintName(f.customfield_10360),
  };
}
