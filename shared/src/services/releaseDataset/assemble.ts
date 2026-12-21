import {
  DEFERRED_COMPONENT,
  EXTENSION_COMPONENT,
  LONG_TERM_COMPONENT,
  LONG_TERM_EPICS_COMPONENT,
  LONG_TERM_PROJECTS_COMPONENT,
  LONG_TERM_WORK_COMPONENT,
  MOVED_OUT_COMPONENT,
  PAYLOAD_BUCKET_KEYS,
  WISHLIST_COMPONENT,
} from '../payloadJqlService.js';
import type { FetchReleaseResult, ProcessedTicket } from './types.js';
import type { FetchBucketResult } from './bucketFetch.js';
import { ticketFromIssue } from './ticketMapping.js';

export function assembleReleaseResult(
  release: string,
  resultMap: Map<string, FetchBucketResult>
): FetchReleaseResult {
  const fetchOrder = [
    ...PAYLOAD_BUCKET_KEYS,
    MOVED_OUT_COMPONENT,
    LONG_TERM_PROJECTS_COMPONENT,
    LONG_TERM_EPICS_COMPONENT,
    LONG_TERM_WORK_COMPONENT,
    WISHLIST_COMPONENT,
    DEFERRED_COMPONENT,
    LONG_TERM_COMPONENT,
    EXTENSION_COMPONENT,
  ];

  let firstErr: string | null = null;
  const bucketCounts: Record<string, number> = {};
  const bucketErrors: Record<string, string> = {};
  const byKey = new Map<string, ProcessedTicket>();
  for (const bucketName of fetchOrder) {
    const bucketResult = resultMap.get(bucketName);
    if (!bucketResult) continue;
    bucketCounts[bucketName] = bucketResult.issues.length;
    if (bucketResult.error) {
      bucketErrors[bucketName] = bucketResult.error;
      if (!firstErr) firstErr = bucketResult.error;
    }
    for (const issue of bucketResult.issues) {
      const existing = byKey.get(issue.key);
      if (existing) {
        const tags = existing.Components.split(',');
        if (!tags.includes(bucketName)) {
          existing.Components = [...tags, bucketName].join(',');
        }
        continue;
      }
      byKey.set(issue.key, ticketFromIssue(issue, release, bucketName, null));
    }
  }

  return {
    release,
    tickets: Array.from(byKey.values()),
    bucketCounts,
    error: firstErr,
    bucketErrors,
  };
}
