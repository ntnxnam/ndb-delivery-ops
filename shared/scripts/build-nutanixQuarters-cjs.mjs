#!/usr/bin/env node
// Generate shared/dist/utils/nutanixQuarters.cjs from the ESM build.
// Single source of truth remains shared/src/utils/nutanixQuarters.ts;
// this script is a deterministic build artifact — no hand-edited CJS.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const esmPath = join(root, 'dist/utils/nutanixQuarters.js');
const cjsPath = join(root, 'dist/utils/nutanixQuarters.cjs');

let src;
try {
  src = readFileSync(esmPath, 'utf8');
} catch (e) {
  console.error(`build-nutanixQuarters-cjs: missing ${esmPath} — run tsc first`);
  process.exit(1);
}

// Strip ESM export keywords; keep logic verbatim.
let cjs = src
  // Remove sourceMappingURL comment (will add CJS version below)
  .replace(/\/\/# sourceMappingURL=.*\n?/, '')
  // export function foo -> function foo
  .replace(/^export function /gm, 'function ')
  // export interface/type -> remove (types not needed at runtime)
  .replace(/^export (interface|type) .*\n(\s+.*\n)*?^\}\n?/gm, '')
  // export const X: ... = -> const X =
  // (none in this file, but handle generically)
  .replace(/^export const /gm, 'const ')
  // Remove remaining 'export ' prefixes on type-only exports
  .replace(/^export \{[^}]*\}\s*from.*\n/gm, '')
  .replace(/^export type \{[^}]*\}.*\n/gm, '');

// Header
const header = `/**
 * Nutanix fiscal quarters — Q1 starts 01-Aug.
 * GENERATED from shared/src/utils/nutanixQuarters.ts via shared/scripts/build-nutanixQuarters-cjs.mjs
 * Do not edit by hand. Single source: shared/src/utils/nutanixQuarters.ts
 */
`;

const footer = `
module.exports = {
  getQuarterRange,
  quarterContaining,
  lastNQuartersWindow,
  weekBucketsInRange,
  toIsoDate,
  mondayOf,
};
`;

mkdirSync(dirname(cjsPath), { recursive: true });
writeFileSync(cjsPath, header + cjs.trim() + '\n' + footer, 'utf8');
console.log(`build-nutanixQuarters-cjs: wrote ${cjsPath}`);
