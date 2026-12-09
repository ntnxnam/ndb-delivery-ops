/**
 * Dense Release Status Email HTML — Express wrapper.
 * Canonical implementation is @portfolio-delivery-ops/shared (shared/src/services/denseReleaseEmailRenderer.ts)
 * per D41 minimal-architecture / one-feature-one-place. This file re-exports it for Node CJS consumers.
 * Lighthouse MCP imports the same renderer via @portfolio-delivery-ops/shared/services/denseReleaseEmailRenderer.js
 * Wires checkpointHistory + breakdownDataMap + gateDates through to shared renderer for parity detail.
 */

let renderer;
try {
  renderer = require('@portfolio-delivery-ops/shared');
  if (!renderer.buildDenseReleaseEmailHtml) throw new Error('shared missing buildDenseReleaseEmailHtml');
} catch (e) {
  throw new Error('denseReleaseEmailRenderer: shared dist not built or missing export. Run `npm run build` in shared/. ' + (e.message || ''), { cause: e });
}

module.exports = {
  buildDenseReleaseEmailHtml: renderer.buildDenseReleaseEmailHtml,
  getWhyLines: renderer.getWhyLines,
  isDoneCategory: renderer.isDoneCategory,
  hasMissingGate: renderer.hasMissingGate,
  extractNarrativeSnippet: renderer.extractNarrativeSnippet,
  renderTicketBullet: renderer.renderTicketBullet,
};
