import { groupFor, workTypeFor, type IssueGroup, type WorkType } from '../issueGroupsService.js';
import { categorizeResolution, isDoneResolution, type ResolutionCategory } from '../resolutionCategoriesService.js';
import { classifyRelease, type ReleaseType } from '../releaseClassificationService.js';
import { sprintFor, type SprintCalendar } from '../sprintsService.js';
import type { ProcessedTicket } from './types.js';
import { isDeferredLabel, isWishlistLabel, priorityBand } from './labels.js';

/**
 * The fully-derived row — extends `ProcessedTicket` with the columns
 * `processMaster` adds. Mirrors the Python processed_df schema.
 */
export interface ProcessedTicketWithDerived extends ProcessedTicket {
  'Priority Band': string;
  'Sprint Number': number | null;
  'Closed Sprint Number': number | null;
  'Issue Group': IssueGroup;
  'Work Type': WorkType;
  'Resolution Category': ResolutionCategory;
  'Is Done': boolean;
  'Is Deferred': boolean;
  'Is Wishlist': boolean;
  'Is QA Verification': boolean;
  'Release Type': ReleaseType;
}

/** All output column names in canonical order (matches Python). */
export const PROCESSED_DATASET_COLUMNS = [
  'Issue Key',
  'Summary',
  'Issue Type',
  'Status',
  'Status Category',
  'Resolution',
  'Fix Version',
  'All Fix Versions',
  'Resolved Date',
  'Created Date',
  'Updated Date',
  'Closed Date',
  'Release Name',
  'Labels',
  'Components',
  'JIRA Components',
  'Primary Component',
  'Priority',
  'Priority Band',
  'Assignee',
  'Sprint Number',
  'Closed Sprint Number',
  'Issue Group',
  'Work Type',
  'Resolution Category',
  'Is Done',
  'Is Deferred',
  'Is Wishlist',
  'Is QA Verification',
  'Release Type',
  'Story Points',
  'Due Date',
  'CC Date',
  'CG Date',
  'PG Date',
  'Parent Key',
  'Portfolio Parent Key',
  'Epic Link Key',
  'Last Resolved Date',
  'Reopen Count',
  'Gate Date History',
  // Additional dates
  'Test Plan Date',
  'FS/DS Done Date',
  'Status Update Date',
  // People
  'QA Contact',
  'TPM Owner',
  'Test Lead',
  'GUI Lead',
  'PM Owner',
  // Content / indicators
  'Status Update',
  'Executive Status Update',
  'Risk Indicator',
  'Risk Assessment',
  'Path to Green',
  // Document links
  'Requirements Link',
  'TCMS Link',
  'Design Doc Link',
  'Test Plan Link',
  'Link to CG checklist',
  'Link to PG checklist',
  // Sprint raw name
  'Sprint Name',
] as const;

export interface ProcessMasterOptions {
  /** D1: label prefix for is-deferred / is-wishlist checks. Required. */
  labelPrefix: string;
  /** D1: product release prefix for release-type classification. Required. */
  productPrefix: string;
  /**
   * Sprint calendar for Sprint Number derivation. Defaults to
   * NDB_SPRINT_CALENDAR; supply your own for other tenants.
   */
  sprintCalendar?: SprintCalendar;
}

/**
 * Build the master processed dataset from per-release ticket lists.
 * Mirrors Python `process_master(per_release_tickets)`.
 *
 * Concatenates the per-release lists in input-map insertion order
 * (matters: `Object.entries` preserves insertion order in modern JS).
 * Each ticket gets the derived columns described in
 * `ProcessedTicketWithDerived`.
 *
 * Returns an empty array when the input is empty (matches the Python
 * "empty DataFrame with all columns" shape — but in TS we just return
 * `[]` and rely on `PROCESSED_DATASET_COLUMNS` for the schema).
 */
export function processMaster(
  perReleaseTickets: Record<string, ProcessedTicket[]>,
  options: ProcessMasterOptions
): ProcessedTicketWithDerived[] {
  if (!options?.labelPrefix) {
    throw new Error('processMaster: options.labelPrefix is required (D1)');
  }
  if (!options?.productPrefix) {
    throw new Error('processMaster: options.productPrefix is required (D1)');
  }
  const cal = options.sprintCalendar;
  const out: ProcessedTicketWithDerived[] = [];
  for (const tickets of Object.values(perReleaseTickets)) {
    for (const t of tickets) {
      const issueGroup = groupFor(t['Issue Type']);
      const workType = workTypeFor(t['Issue Type']);
      const resCat = categorizeResolution(t.Resolution);
      const isDone = isDoneResolution(t.Resolution);
      const isQaVerification =
        (t['Issue Type'] === 'Bug' || t['Issue Type'] === 'Improvement') &&
        t['Closed Date'] !== null &&
        isDone;
      out.push({
        ...t,
        'Priority Band': priorityBand(t.Priority),
        'Sprint Number': sprintFor(t['Resolved Date'], cal),
        'Closed Sprint Number': sprintFor(t['Closed Date'], cal),
        'Issue Group': issueGroup,
        'Work Type': workType,
        'Resolution Category': resCat,
        'Is Done': isDone,
        'Is Deferred': isDeferredLabel(t.Labels, t['Release Name'], {
          labelPrefix: options.labelPrefix,
        }),
        'Is Wishlist': isWishlistLabel(t.Labels, t['Release Name'], {
          labelPrefix: options.labelPrefix,
        }),
        'Is QA Verification': isQaVerification,
        'Release Type': classifyRelease(t['Release Name'], {
          productPrefix: options.productPrefix,
        }),
      });
    }
  }
  return out;
}
