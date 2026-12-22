import { JiraConnector, type JiraIssue } from '../../connectors/jiraConnector.js';
import { wrapTeamScope } from '../../utils/teamScope.js';
import {
  BETWEEN_SEARCH_MS,
  DEFAULT_MAX_ISSUES_PER_BUCKET,
  DEFAULT_PAGE_SIZE,
  RELEASE_DATASET_FIELDS,
  SLOW_BUCKET_TIMEOUT_MS,
  SLOW_BUCKETS,
  sleep,
} from './constants.js';
import { chunkKeys } from '../payloadJqlService.js';

// ── Bucket fetch ────────────────────────────────────────────────────────────

export interface FetchBucketResult {
  bucketName: string;
  issues: JiraIssue[];
  error: string | null;
}

export interface FetchBucketOptions {
  /**
   * Optional JIRA project key. When set, the query becomes
   * `project = {projectKey} AND ({bucketJql})` — this is the
   * "engineering payload" scoping.
   *
   * When omitted, the bucket JQL is executed as-is (Release Payload
   * mode). Features live in FEAT, docs in TECHPUBS, engineering work
   * in ERA — omitting the project filter captures all of them.
   */
  projectKey?: string;
  /**
   * Team JIRA base filter. When set, every bucket search is
   * `(${baseFilter}) AND (${bucket JQL})` — same wrap KPIs already use.
   */
  baseFilter?: string;
  pageSize?: number;
  maxIssues?: number;
  /**
   * Optional progress hook called as `(bucketName, status, detail)`.
   * Mirrors the Python `progress_cb` contract.
   */
  onProgress?: (bucketName: string, status: string, detail: string) => void;
  /**
   * Per-page HTTP timeout passed directly to jiraConnector.searchAll.
   * Defaults to jiraConnector's own default (30 s). History-scan buckets
   * (`moved_out` / `fixVersion was`) should pass a larger value.
   */
  perPageTimeoutMs?: number;
  /**
   * Comma-separated field list for /search. Defaults to RELEASE_DATASET_FIELDS.
   * Pass `'key'` for precursor key-only fetches.
   */
  fields?: string;
}

/**
 * Fetch a single bucket's issues. Optionally scopes to a project key.
 *
 * Errors are CAUGHT and returned in the result — callers fan out
 * multiple buckets in parallel and we don't want one bucket's failure
 * to nuke the whole release fetch. Mirrors Python's
 * `_fetch_component` behaviour.
 */
export async function fetchBucket(
  jira: JiraConnector,
  release: string,
  bucketName: string,
  bucketJql: string,
  options: FetchBucketOptions
): Promise<FetchBucketResult> {
  const scopedJql = options.projectKey
    ? `project = ${options.projectKey} AND (${bucketJql})`
    : bucketJql;
  const fullJql = wrapTeamScope(options.baseFilter, scopedJql);
  const fieldList = options.fields ?? RELEASE_DATASET_FIELDS.join(',');
  options.onProgress?.(bucketName, 'fetching', 'page 1');
  const searchOnce = () =>
    jira.searchAll(fullJql, fieldList, {
      pageSize: options.pageSize ?? DEFAULT_PAGE_SIZE,
      maxIssues: options.maxIssues ?? DEFAULT_MAX_ISSUES_PER_BUCKET,
      perPageTimeoutMs: options.perPageTimeoutMs,
    });
  try {
    const issues = await searchOnce();
    options.onProgress?.(bucketName, 'done', `${issues.length} fetched`);
    return { bucketName, issues, error: null };
  } catch (err) {
    if (isJiraTimeout(err)) {
      options.onProgress?.(bucketName, 'fetching', 'retry after timeout');
      try {
        const issues = await searchOnce();
        options.onProgress?.(bucketName, 'done', `${issues.length} fetched (retry)`);
        return { bucketName, issues, error: null };
      } catch (retryErr) {
        return failBucket(bucketName, release, retryErr, options.onProgress);
      }
    }
    return failBucket(bucketName, release, err, options.onProgress);
  }
}

function isJiraTimeout(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string })?.code;
  return (
    /timeout|timed out|ETIMEDOUT|ECONNABORTED/i.test(msg) ||
    code === 'ECONNABORTED' ||
    code === 'ETIMEDOUT'
  );
}

function failBucket(
  bucketName: string,
  release: string,
  err: unknown,
  onProgress: FetchBucketOptions['onProgress']
): FetchBucketResult {
  const wrapped = JiraConnector.wrapError(err);
  const msg = `[${bucketName}] ${wrapped.message} (HTTP ${wrapped.statusCode})`;
  // eslint-disable-next-line no-console
  console.error(
    `[releaseDatasetService] fetchBucket error for ${release}/${bucketName}:`,
    wrapped.message,
    wrapped.details ?? ''
  );
  onProgress?.(bucketName, 'error', msg);
  return { bucketName, issues: [], error: msg };
}

export const KEY_ONLY_FIELDS = 'key';

export function keysFromIssues(issues: JiraIssue[]): string[] {
  return issues.map((i) => i.key).filter(Boolean);
}

export function emptyBucket(bucketName: string): FetchBucketResult {
  return { bucketName, issues: [], error: null };
}

export async function runNamedFetches(
  jira: JiraConnector,
  release: string,
  plans: Array<{ name: string; jql: string; fields?: string }>,
  options: FetchBucketOptions,
  concurrencyCap: number
): Promise<FetchBucketResult[]> {
  if (plans.length === 0) return [];
  const concurrency = Math.min(Math.max(concurrencyCap, 1), plans.length);
  const results: FetchBucketResult[] = new Array(plans.length);
  let nextIdx = 0;
  async function worker(): Promise<void> {
    for (;;) {
      const i = nextIdx++;
      if (i >= plans.length) return;
      const plan = plans[i]!;
      const timeout =
        options.perPageTimeoutMs ??
        (SLOW_BUCKETS.has(plan.name) ? SLOW_BUCKET_TIMEOUT_MS : undefined);
      results[i] = await fetchBucket(jira, release, plan.name, plan.jql, {
        ...options,
        perPageTimeoutMs: timeout,
        fields: plan.fields,
      });
      if (BETWEEN_SEARCH_MS > 0 && i + 1 < plans.length) {
        await sleep(BETWEEN_SEARCH_MS);
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}

export async function fetchKeyedChunks(
  jira: JiraConnector,
  release: string,
  bucketName: string,
  keys: string[],
  buildJql: (chunk: string[]) => string,
  options: FetchBucketOptions
): Promise<FetchBucketResult> {
  if (keys.length === 0) return emptyBucket(bucketName);
  const chunks = chunkKeys(keys);
  const all: JiraIssue[] = [];
  let firstErr: string | null = null;
  for (let c = 0; c < chunks.length; c++) {
    const chunk = chunks[c]!;
    const jql = buildJql(chunk);
    if (!jql) continue;
    options.onProgress?.(
      bucketName,
      'fetching',
      `chunk ${c + 1}/${chunks.length} (${chunk.length} keys)`
    );
    const r = await fetchBucket(jira, release, bucketName, jql, options);
    all.push(...r.issues);
    if (r.error && !firstErr) firstErr = r.error;
    if (BETWEEN_SEARCH_MS > 0 && c + 1 < chunks.length) {
      await sleep(BETWEEN_SEARCH_MS);
    }
  }
  const seen = new Set<string>();
  const issues: JiraIssue[] = [];
  for (const issue of all) {
    if (seen.has(issue.key)) continue;
    seen.add(issue.key);
    issues.push(issue);
  }
  return { bucketName, issues, error: firstErr };
}

export function recordResult(
  map: Map<string, FetchBucketResult>,
  result: FetchBucketResult
): void {
  map.set(result.bucketName, result);
}
