#!/usr/bin/env node
/**
 * Validate a skill output file against reference/outputs.schema.json.
 *
 * Usage: node scripts/validate.example.mjs <output.json> [schema.json]
 * Exit:  0 valid, 1 invalid (one line per error), 2 usage or unreadable file.
 *
 * Supports the JSON Schema subset the template uses: type, required, enum,
 * const, properties, items, additionalProperties: false, and a top-level
 * if/then on const. No external dependencies.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [outputPath, schemaArg] = process.argv.slice(2);

if (!outputPath) {
  console.error('usage: node scripts/validate.example.mjs <output.json> [schema.json]');
  process.exit(2);
}

function readJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    console.error(`cannot read ${label} ${path}: ${err.message}`);
    process.exit(2);
  }
}

const schema = readJson(schemaArg ?? resolve(here, '../reference/outputs.schema.json'), 'schema');
const output = readJson(outputPath, 'output');

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (Number.isInteger(value)) return 'integer';
  return typeof value;
}

function matchesType(value, expected) {
  const actual = typeOf(value);
  return actual === expected || (expected === 'number' && actual === 'integer');
}

function matchesConst(value, s) {
  return Object.entries(s.properties ?? {}).every(
    ([key, sub]) => !('const' in sub) || value?.[key] === sub.const,
  );
}

function check(value, s, path, errors) {
  if (s.type && !matchesType(value, s.type)) {
    errors.push(`${path}: expected ${s.type}, got ${typeOf(value)}`);
    return;
  }
  if (s.enum && !s.enum.includes(value)) {
    errors.push(`${path}: ${JSON.stringify(value)} is not one of ${s.enum.join(', ')}`);
  }
  if ('const' in s && value !== s.const) {
    errors.push(`${path}: expected ${JSON.stringify(s.const)}`);
  }
  if (typeOf(value) === 'object') {
    const required = [...(s.required ?? [])];
    if (s.if && s.then && matchesConst(value, s.if)) required.push(...(s.then.required ?? []));
    for (const key of required) {
      if (!(key in value)) errors.push(`${path}: missing required field "${key}"`);
    }
    for (const [key, child] of Object.entries(value)) {
      const sub = s.properties?.[key];
      if (sub) check(child, sub, `${path}.${key}`, errors);
      else if (s.additionalProperties === false) errors.push(`${path}: unexpected field "${key}"`);
    }
  }
  if (typeOf(value) === 'array' && s.items) {
    value.forEach((item, i) => check(item, s.items, `${path}[${i}]`, errors));
  }
}

const errors = [];
check(output, schema, '$', errors);

if (errors.length) {
  console.error(`${outputPath}: ${errors.length} error(s)`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`${outputPath}: valid`);
