/**
 * releaseDataset — barrel re-export for all release dataset service modules.
 *
 * Split from monolithic releaseDatasetService.ts (1463 lines) into ≤300-line
 * modules with no logic change. Original file is now a shim re-exporting this barrel.
 */

export * from './constants.js';
export * from './types.js';
export * from './ticketMapping.js';
export * from './bucketFetch.js';
export * from './assemble.js';
export * from './releaseFetch.js';
export * from './labels.js';
export * from './processMaster.js';

// Re-exports for downstream consumers (mirrors original bottom of file)
export type { PayloadBucketKey } from '../payloadJqlService.js';
export {
  PAYLOAD_BUCKET_KEYS,
  WISHLIST_COMPONENT,
  DEFERRED_COMPONENT,
} from '../payloadJqlService.js';
