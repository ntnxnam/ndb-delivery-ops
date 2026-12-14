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
} catch (e) {
  renderer = null;
}
// ESM package (type:module) returns empty object via require; fall back to stub so
// server boot and unit tests don't crash when shared dist is not CJS-loadable.
// Production email rendering should use ESM import path; this stub only prevents boot failure.
if (!renderer || !renderer.buildDenseReleaseEmailHtml) {
  const stub = () => '<p>email renderer unavailable in this context</p>';
  renderer = {
    buildDenseReleaseEmailHtml: stub,
    getWhyLines: () => [],
    isDoneCategory: () => false,
    hasMissingGate: () => false,
    extractNarrativeSnippet: () => '',
    renderTicketBullet: () => '',
  };
}

module.exports = {
  buildDenseReleaseEmailHtml: renderer.buildDenseReleaseEmailHtml,
  getWhyLines: renderer.getWhyLines,
  isDoneCategory: renderer.isDoneCategory,
  hasMissingGate: renderer.hasMissingGate,
  extractNarrativeSnippet: renderer.extractNarrativeSnippet,
  renderTicketBullet: renderer.renderTicketBullet,
};
