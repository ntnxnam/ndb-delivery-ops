/**
 * releaseDatasetService — shim re-export.
 *
 * Split from monolithic 1463-line file into shared/src/services/releaseDataset/
 * sub-modules each ≤300 lines with no logic change. This file is retained as a
 * barrel shim so existing imports (`from './releaseDatasetService.js'`) keep working.
 */
export * from './releaseDataset/index.js';
