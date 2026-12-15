#!/usr/bin/env node
/**
 * Skill anatomy lint: checks every skill folder under agent-pack/{shared,lighthouse,loom}/skills/
 * and every manifest-registered skill against the Agent Skills layout (frontmatter keys, name,
 * description, body size, self-contained links, reference/, evals/, metadata vs manifest).
 *
 * Report mode by default (exit 0). `--strict` exits 1 on any error.
 *
 * Run: node shared/scripts/lint-skill-anatomy.mjs [--strict] [--json]
 *        [--pack shared|lighthouse|loom] [--skill <name>]... [--pack-root <agent-pack dir>]
 */
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const PACKS = ['shared', 'lighthouse', 'loom'];
export const MANIFEST_PACKS = ['lighthouse', 'loom'];

export const RULES = [
  'frontmatter-parse',
  'frontmatter-keys',
  'name',
  'description',
  'body-length',
  'links',
  'reference-depth',
  'reference-toc',
  'contract',
  'evals',
  'skills-dir',
  'metadata-manifest',
  'time-sensitive',
];

const ALLOWED_KEYS = new Set([
  'name',
  'description',
  'when_to_use',
  'disable-model-invocation',
  'user-invocable',
  'allowed-tools',
  'model',
  'context',
  'metadata',
  'license',
  'compatibility',
]);

const FREEDOM = new Set(['low', 'medium', 'high']);
const STATUS = new Set(['draft', 'active', 'deprecated']);
const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const XML_TAG_RE = /<\/?[a-zA-Z][\w:-]*(\s[^<>]*)?\/?>/;
const FIRST_SECOND_PERSON = [
  /^(I|You|We)\b/,
  /\bI (can|will|help|am)\b/,
  /\bI'(m|ll)\b/,
  /\byou can\b/i,
  /\byou'll\b/i,
  /\bhelp you\b/i,
];
const BODY_MAX_LINES = 500;
const BODY_MAX_TOKENS = 5000;
const REFERENCE_TOC_LINES = 100;
const TOC_WINDOW = 50;
const MIN_EVALS = 3;

const PACK_DOC_RE = new RegExp(
  '(?<![\\w./-])(?:\\./)?(?:agent-pack|context|rules|workflows|docs|identity|prompts|' +
    '(?:shared|lighthouse|loom)/(?:context|rules|workflows|docs|identity|prompts|skills|templates))/' +
    '[\\w.@*{}<>-][\\w./@*{}<>-]*',
  'g'
);
const PARENT_RE = /(?<![\w./-])(?:\.\.\/)+[\w.@*{}-][\w./@*{}-]*/g;
const ABSOLUTE_FS_RE = /(?<![\w./:-])(?:~\/|\/(?:Users|home|etc|tmp|var|opt|private)\/)[\w./@*{}-]+/g;
const SOURCE_CITE_RE = /(?<![\w./-])(?:shared\/src|apps|mcp|scripts|server)\/[\w./@*{}-]+/g;
const URL_RE = /\b[a-z][a-z0-9+.-]*:\/\/[^\s)>\]`'"]+/gi;
const MD_LINK_RE = /!?\[(?:[^\]\\]|\\.)*\]\(\s*<?([^)\s>]+)>?(?:\s+["'(][^)]*)?\)/g;
const REF_DEF_RE = /^\s{0,3}\[[^\]]+\]:\s*<?([^\s>]+)>?/;
const INLINE_CODE_RE = /`+([^`]+)`+/g;

const MONTHS =
  'January|February|March|April|May|June|July|August|September|October|November|December|' +
  'Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec';
const TIME_SENSITIVE = [
  { re: /\b\d{4}-\d{2}-\d{2}\b/, label: 'ISO date' },
  { re: /\bMerged\b/, label: '"Merged" note' },
  { re: new RegExp(`\\bas of (${MONTHS})\\.? \\d{4}\\b`, 'i'), label: '"as of <Month YYYY>"' },
  { re: /\bPhase\s+\d+[a-z]?\b/i, label: 'phase reference' },
];

function isInside(root, target) {
  const rel = relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function safeRealpath(path) {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

function toPosix(path) {
  return path.split(sep).join('/');
}

function trimToken(token) {
  return token.replace(/[.,;:!?)\]}'"*]+$/, '');
}

export function splitFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return null;
  const body = match[2];
  const bodyLineOffset = raw.slice(0, raw.length - body.length).split('\n').length - 1;
  return { yamlText: match[1], body, bodyLineOffset };
}

function blankFencedCode(lines) {
  let fence = null;
  return lines.map((line) => {
    const open = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (open && open[1][0] === fence[0] && open[1].length >= fence.length && !line.trim().slice(open[1].length).trim()) {
        fence = null;
      }
      return '';
    }
    if (open) {
      fence = open[1];
      return '';
    }
    return line;
  });
}

function keyLine(yamlText, key) {
  const lines = yamlText.split(/\r?\n/);
  const escaped = key.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
  const index = lines.findIndex((line) => new RegExp(`^["']?${escaped}["']?\\s*:`).test(line));
  return index === -1 ? 1 : index + 2;
}

function readManifest(packRoot, packName) {
  const manifestPath = join(packRoot, packName, 'manifest.json');
  if (!existsSync(manifestPath)) return null;
  try {
    return JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return null;
  }
}

function listFilesRecursive(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFilesRecursive(full));
    else if (entry.isFile()) out.push(full);
  }
  return out.sort();
}

function packForDir(packRoot, dir) {
  const rel = toPosix(relative(safeRealpath(packRoot), dir)).split('/');
  if (rel.length === 3 && PACKS.includes(rel[0]) && rel[1] === 'skills') return rel[0];
  return null;
}

/**
 * Discover skill folders on disk and in manifests. Returns the skills to lint plus
 * skills-dir findings (symlinks, folders without SKILL.md, stray files).
 */
export function discoverSkills(packRoot) {
  const skills = new Map();
  const dirFindings = [];
  const manifests = {};

  for (const pack of PACKS) {
    const skillsDir = join(packRoot, pack, 'skills');
    if (!existsSync(skillsDir)) continue;
    for (const entry of readdirSync(skillsDir).sort()) {
      if (entry.startsWith('.')) continue;
      const full = join(skillsDir, entry);
      const stat = lstatSync(full);
      if (stat.isSymbolicLink()) {
        dirFindings.push({ pack, skill: entry, message: `skills/${entry} is a symlink; aliases belong in manifest.json`, file: full });
        continue;
      }
      if (!stat.isDirectory()) {
        dirFindings.push({ pack, skill: entry, message: `skills/${entry} is a file, not a skill folder`, file: full });
        continue;
      }
      if (!existsSync(join(full, 'SKILL.md'))) {
        dirFindings.push({ pack, skill: entry, message: `skills/${entry}/ has no SKILL.md`, file: full });
        continue;
      }
      const dir = safeRealpath(full);
      skills.set(dir, { pack, skill: entry, dir, registrations: [] });
    }
  }

  for (const pack of MANIFEST_PACKS) {
    const manifest = readManifest(packRoot, pack);
    if (!manifest) continue;
    manifests[pack] = manifest;
    const root = join(packRoot, pack);
    for (const entry of manifest.skills || []) {
      if (!entry?.path) continue;
      const skillFile = resolve(root, entry.path);
      const dir = safeRealpath(dirname(skillFile));
      if (!skills.has(dir)) {
        const folderPack = packForDir(packRoot, dir) || pack;
        skills.set(dir, { pack: folderPack, skill: dirname(skillFile).split(sep).pop(), dir, registrations: [] });
      }
      skills.get(dir).registrations.push({ pack, root, entry });
    }
  }

  return { skills: [...skills.values()], dirFindings, manifests };
}

function lineRefs(lines, lineOffset) {
  const links = [];
  const texts = [];
  const citations = [];
  lines.forEach((original, index) => {
    if (!original) return;
    const line = lineOffset + index + 1;
    let rest = original;
    const def = rest.match(REF_DEF_RE);
    if (def) {
      links.push({ target: def[1], line });
      rest = '';
    }
    rest = rest.replace(MD_LINK_RE, (_, target) => {
      links.push({ target, line });
      return ' ';
    });
    rest = rest.replace(URL_RE, ' ');
    for (const match of rest.matchAll(INLINE_CODE_RE)) {
      for (const cite of match[1].matchAll(SOURCE_CITE_RE)) citations.push({ token: trimToken(cite[0]), line });
    }
    const plain = rest.replace(/`/g, ' ');
    for (const [re, kind] of [[PARENT_RE, 'parent'], [ABSOLUTE_FS_RE, 'absolute'], [PACK_DOC_RE, 'pack-doc']]) {
      for (const match of plain.matchAll(re)) texts.push({ token: trimToken(match[0]), kind, line });
    }
  });
  return { links, texts, citations };
}

function classifyLink(target, fileDir, skillDir) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) return null;
  const clean = decodeURIComponentSafe(target.replace(/[#?].*$/, ''));
  if (!clean) return null;
  if (clean.startsWith('/') || clean.startsWith('~')) return 'absolute path';
  const resolved = resolve(fileDir, clean);
  if (!isInside(skillDir, resolved)) return 'leaves the skill folder';
  if (existsSync(resolved)) return null;
  const packDoc = new RegExp(PACK_DOC_RE.source).exec(toPosix(relative(skillDir, resolved)));
  return packDoc?.index === 0 ? 'pack document' : null;
}

function decodeURIComponentSafe(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function classifyText(ref, fileDir, skillDir) {
  if (ref.kind === 'absolute') return 'absolute path';
  if (ref.kind === 'parent') {
    return isInside(skillDir, resolve(fileDir, ref.token)) ? null : 'leaves the skill folder';
  }
  const local = ref.token.replace(/^\.\//, '');
  if (existsSync(join(skillDir, local)) || existsSync(join(fileDir, local))) return null;
  return 'pack document';
}

function hasToc(lines) {
  const top = lines.slice(0, TOC_WINDOW);
  if (top.some((line) => /^#{1,6}\s+(contents|table of contents)\s*$/i.test(line.trim()))) return true;
  const anchors = top.filter((line) => /^\s*(?:[-*+]|\d+\.)\s+\[[^\]]+\]\(#[^)]+\)/.test(line));
  return anchors.length >= 2;
}

function validateEvals(file) {
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return [`evals/evals.json is not valid JSON: ${error.message}`];
  }
  if (!Array.isArray(data)) return ['evals/evals.json must be an array of scenarios'];
  const problems = [];
  let valid = 0;
  data.forEach((scenario, index) => {
    const label = `scenario ${index + 1}`;
    if (!scenario || typeof scenario !== 'object' || Array.isArray(scenario)) {
      problems.push(`${label} is not an object`);
      return;
    }
    const missing = [];
    if (!(typeof scenario.id === 'string' ? scenario.id.trim() : Number.isFinite(scenario.id))) missing.push('id');
    if (!Array.isArray(scenario.skills) || !scenario.skills.length) missing.push('skills');
    if (typeof scenario.query !== 'string' || !scenario.query.trim()) missing.push('query');
    if (!Array.isArray(scenario.files)) missing.push('files');
    const expected = scenario.expected_behavior;
    if (!(Array.isArray(expected) ? expected.length : typeof expected === 'string' && expected.trim())) {
      missing.push('expected_behavior');
    }
    if (missing.length) problems.push(`${label} is missing or has invalid ${missing.join(', ')}`);
    else valid += 1;
  });
  if (valid < MIN_EVALS) problems.unshift(`evals/evals.json has ${valid} valid scenario(s); at least ${MIN_EVALS} required`);
  return problems;
}

function lintSkill(skill, ctx) {
  const out = [];
  const add = (rule, severity, message, file, line) => {
    const violation = { pack: skill.pack, skill: skill.skill, rule, severity, message };
    if (file) violation.file = toPosix(relative(ctx.repoRoot, file));
    if (line) violation.line = line;
    out.push(violation);
  };
  const citations = [];
  const skillFile = join(skill.dir, 'SKILL.md');
  if (!existsSync(skillFile)) {
    add('frontmatter-parse', 'error', 'SKILL.md not found', skillFile);
    return { violations: out, citations };
  }

  const raw = readFileSync(skillFile, 'utf8');
  const split = splitFrontmatter(raw);
  let fm = null;
  let yamlText = '';
  if (!split) {
    add('frontmatter-parse', 'error', 'missing YAML frontmatter (--- block at top of SKILL.md)', skillFile, 1);
  } else {
    yamlText = split.yamlText;
    try {
      const parsed = YAML.parse(yamlText, { merge: false });
      if (parsed == null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        add('frontmatter-parse', 'error', 'frontmatter must be a YAML mapping', skillFile, 2);
      } else {
        fm = parsed;
      }
    } catch (error) {
      const line = error.linePos?.[0]?.line ? error.linePos[0].line + 1 : 2;
      add('frontmatter-parse', 'error', `frontmatter YAML does not parse: ${error.message.split('\n')[0]}`, skillFile, line);
    }
  }
  const body = split ? split.body : raw;
  const bodyLineOffset = split ? split.bodyLineOffset : 0;

  if (fm) {
    for (const key of Object.keys(fm)) {
      if (!ALLOWED_KEYS.has(key)) {
        add('frontmatter-keys', 'error', `unsupported top-level key "${key}"; move custom keys under metadata`, skillFile, keyLine(yamlText, key));
      }
    }

    const nameLine = keyLine(yamlText, 'name');
    const name = fm.name;
    if (typeof name !== 'string' || !name) {
      add('name', 'error', 'name is missing or not a string', skillFile, nameLine);
    } else {
      if (name.length > 64) add('name', 'error', `name is ${name.length} characters (max 64)`, skillFile, nameLine);
      if (!NAME_RE.test(name)) add('name', 'error', `name "${name}" must be lowercase letters, digits and single hyphens`, skillFile, nameLine);
      if (/anthropic|claude/i.test(name)) add('name', 'error', `name "${name}" must not contain "anthropic" or "claude"`, skillFile, nameLine);
      if (XML_TAG_RE.test(name)) add('name', 'error', 'name must not contain XML tags', skillFile, nameLine);
      if (name !== skill.skill) add('name', 'error', `name "${name}" does not match folder "${skill.skill}"`, skillFile, nameLine);
    }

    const descLine = keyLine(yamlText, 'description');
    const desc = fm.description;
    const manual = fm['disable-model-invocation'] === true;
    if (typeof desc !== 'string') {
      add('description', 'error', 'description is missing or not a string', skillFile, descLine);
    } else {
      const text = desc.trim();
      if (!text.length || desc.length > 1024) {
        add('description', 'error', `description is ${desc.length} characters (1-1024 allowed)`, skillFile, descLine);
      }
      if (XML_TAG_RE.test(desc)) add('description', 'error', 'description must not contain XML tags', skillFile, descLine);
      if (FIRST_SECOND_PERSON.some((re) => re.test(text))) {
        add('description', 'warn', 'description should be written in the third person', skillFile, descLine);
      }
      const hasTrigger = /use when/i.test(desc);
      if (!manual && !hasTrigger) {
        add('description', 'error', 'model-invoked skill description must include "Use when <triggers>"', skillFile, descLine);
      }
      if (manual && hasTrigger) {
        add('description', 'warn', 'manual skill (disable-model-invocation: true) should not carry a "Use when" trigger list', skillFile, descLine);
      }
    }
  }

  const bodyLines = body.replace(/\r?\n$/, '').split(/\r?\n/);
  if (bodyLines.length >= BODY_MAX_LINES) {
    add('body-length', 'error', `body is ${bodyLines.length} lines (must be under ${BODY_MAX_LINES}); move detail into reference/`, skillFile);
  }
  const tokens = Math.round(body.length / 4);
  if (tokens > BODY_MAX_TOKENS) {
    add('body-length', 'warn', `body is ~${tokens} tokens (target ~${BODY_MAX_TOKENS})`, skillFile);
  }

  const referenceDir = join(skill.dir, 'reference');
  const referenceFiles = listFilesRecursive(referenceDir);
  const linkFiles = [
    { file: skillFile, lines: bodyLines, offset: bodyLineOffset },
    ...referenceFiles
      .filter((file) => file.endsWith('.md'))
      .map((file) => ({ file, lines: readFileSync(file, 'utf8').split(/\r?\n/), offset: 0 })),
  ];
  let skillRefs = null;
  for (const { file, lines, offset } of linkFiles) {
    const refs = lineRefs(blankFencedCode(lines), offset);
    if (file === skillFile) skillRefs = refs;
    const fileDir = dirname(file);
    const grouped = new Map();
    const note = (target, reason, line) => {
      const key = `${reason}\u0000${target}`;
      if (!grouped.has(key)) grouped.set(key, { target, reason, line, count: 0 });
      grouped.get(key).count += 1;
    };
    for (const ref of refs.links) {
      const reason = classifyLink(ref.target, fileDir, skill.dir);
      if (reason) note(ref.target, reason, ref.line);
    }
    for (const ref of refs.texts) {
      const reason = classifyText(ref, fileDir, skill.dir);
      if (reason) note(ref.token, reason, ref.line);
    }
    for (const { target, reason, line, count } of grouped.values()) {
      const times = count > 1 ? ` (${count} mentions)` : '';
      add('links', 'error', `${target} — ${reason}${times}; keep links inside the skill folder or list pack context in metadata.context`, file, line);
    }
    for (const cite of refs.citations) {
      if (!existsSync(join(skill.dir, cite.token))) citations.push({ ...cite, file: toPosix(relative(ctx.repoRoot, file)) });
    }
  }

  const skillTargets = new Set();
  for (const ref of skillRefs?.links || []) skillTargets.add(ref.target.replace(/[#?].*$/, '').replace(/^\.\//, ''));
  for (const line of blankFencedCode(bodyLines)) {
    for (const match of line.matchAll(/(?<![\w/-])(?:\.\/)?(reference\/[\w./@*{}-]*)/g)) skillTargets.add(trimToken(match[1]));
  }
  for (const file of referenceFiles) {
    const rel = toPosix(relative(skill.dir, file));
    const linked = [...skillTargets].some((target) => {
      if (target === rel) return true;
      const prefix = target.endsWith('/') ? target : `${target}/`;
      return rel.startsWith(prefix);
    });
    if (!linked) add('reference-depth', 'warn', `${rel} is not linked from SKILL.md (reference files must be one level deep)`, file);
    if (file.endsWith('.md')) {
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      if (lines.length > REFERENCE_TOC_LINES && !hasToc(lines)) {
        add('reference-toc', 'error', `${rel} is ${lines.length} lines and has no table of contents near the top`, file);
      }
    }
  }

  const metadata = fm?.metadata;
  if (metadata?.freedom === 'low' && !existsSync(join(referenceDir, 'CONTRACT.md'))) {
    add('contract', 'error', 'metadata.freedom is low but reference/CONTRACT.md is missing', skillFile);
  }

  const evalsFile = join(skill.dir, 'evals', 'evals.json');
  if (!existsSync(evalsFile)) {
    add('evals', 'error', `evals/evals.json is missing (at least ${MIN_EVALS} scenarios required)`, evalsFile);
  } else {
    for (const problem of validateEvals(evalsFile)) add('evals', 'error', problem, evalsFile);
  }

  const registered =
    skill.registrations.length > 0 ||
    Object.entries(ctx.manifests).some(([pack, manifest]) => {
      if (skill.pack !== 'shared' && pack !== skill.pack) return false;
      return (manifest.skills || []).some(
        (entry) => entry.name === skill.skill || (entry.aliases || []).includes(skill.skill)
      );
    });
  if (!registered) add('metadata-manifest', 'warn', 'skill folder is not registered in any manifest (as a name or alias)', skillFile);

  if (metadata !== undefined && fm) {
    const metaLine = keyLine(yamlText, 'metadata');
    if (metadata === null || typeof metadata !== 'object' || Array.isArray(metadata)) {
      add('metadata-manifest', 'error', 'metadata must be a mapping', skillFile, metaLine);
    } else {
      if (metadata.pack !== skill.pack) {
        add('metadata-manifest', 'error', `metadata.pack is ${JSON.stringify(metadata.pack)}; folder lives in "${skill.pack}"`, skillFile, metaLine);
      }
      for (const { pack, entry } of skill.registrations) {
        if (entry.owner && metadata.owner !== entry.owner) {
          add('metadata-manifest', 'error', `metadata.owner is ${JSON.stringify(metadata.owner)}; ${pack} manifest says "${entry.owner}"`, skillFile, metaLine);
        }
      }
      if (!FREEDOM.has(metadata.freedom)) {
        add('metadata-manifest', 'error', `metadata.freedom is ${JSON.stringify(metadata.freedom)}; expected low, medium or high`, skillFile, metaLine);
      }
      if (!STATUS.has(metadata.status)) {
        add('metadata-manifest', 'error', `metadata.status is ${JSON.stringify(metadata.status)}; expected draft, active or deprecated`, skillFile, metaLine);
      }
      if (metadata.context !== undefined) {
        const paths = Array.isArray(metadata.context) ? metadata.context : null;
        if (!paths || paths.some((p) => typeof p !== 'string')) {
          add('metadata-manifest', 'error', 'metadata.context must be a list of paths', skillFile, metaLine);
        } else {
          const roots = skill.registrations.length
            ? skill.registrations.map(({ pack, root }) => ({ pack, root }))
            : [{ pack: skill.pack, root: join(ctx.packRoot, skill.pack) }];
          for (const path of paths) {
            for (const { pack, root } of roots) {
              if (!existsSync(resolve(root, path))) {
                add('metadata-manifest', 'error', `metadata.context path ${path} does not resolve from agent-pack/${pack}/`, skillFile, metaLine);
              }
            }
          }
        }
      }
    }
  }

  blankFencedCode(bodyLines).forEach((line, index) => {
    if (!line) return;
    const hits = TIME_SENSITIVE.map(({ re, label }) => {
      const match = line.match(re);
      return match ? `${label} "${match[0]}"` : null;
    }).filter(Boolean);
    if (hits.length) {
      add('time-sensitive', 'warn', `dated text: ${hits.join(', ')}`, skillFile, bodyLineOffset + index + 1);
    }
  });

  return { violations: out, citations };
}

function summarize(skills, violations, citations) {
  const byRule = {};
  for (const rule of RULES) byRule[rule] = { errors: 0, warnings: 0, skillsWithErrors: 0, skillsWithWarnings: 0 };
  const seen = new Set();
  for (const v of violations) {
    const bucket = byRule[v.rule];
    const key = `${v.rule}|${v.severity}|${v.pack}/${v.skill}`;
    if (v.severity === 'error') {
      bucket.errors += 1;
      if (!seen.has(key)) bucket.skillsWithErrors += 1;
    } else {
      bucket.warnings += 1;
      if (!seen.has(key)) bucket.skillsWithWarnings += 1;
    }
    seen.add(key);
  }
  const perSkill = new Map();
  for (const v of violations) {
    const id = `${v.pack}/${v.skill}`;
    if (!perSkill.has(id)) perSkill.set(id, { pack: v.pack, skill: v.skill, errors: 0, warnings: 0, rules: new Set() });
    const entry = perSkill.get(id);
    entry[v.severity === 'error' ? 'errors' : 'warnings'] += 1;
    entry.rules.add(v.rule);
  }
  const worst = [...perSkill.values()]
    .map((entry) => ({ ...entry, rules: [...entry.rules] }))
    .sort((a, b) => b.errors - a.errors || b.warnings - a.warnings || a.skill.localeCompare(b.skill));
  const citedSkills = new Set(citations.map((c) => `${c.pack}/${c.skill}`));
  return {
    skills: skills.length,
    errors: violations.filter((v) => v.severity === 'error').length,
    warnings: violations.filter((v) => v.severity === 'warn').length,
    byRule,
    worst,
    sourceCitations: { total: citations.length, skills: citedSkills.size },
  };
}

/**
 * @param {object} [options]
 * @param {string} [options.packRoot] agent-pack directory (default: repo agent-pack/)
 * @param {string} [options.repoRoot] base for relative file paths in results
 * @param {string[]} [options.packs] limit to these packs (shared|lighthouse|loom)
 * @param {string[]} [options.skills] limit to these skill folder names
 */
export function lintSkills(options = {}) {
  const packRoot = safeRealpath(options.packRoot || join(repoRoot, 'agent-pack'));
  const base = safeRealpath(options.repoRoot || (options.packRoot ? dirname(packRoot) : repoRoot));
  const packFilter = options.packs?.length ? new Set(options.packs) : null;
  const skillFilter = options.skills?.length ? new Set(options.skills) : null;
  const keep = ({ pack, skill }) => (!packFilter || packFilter.has(pack)) && (!skillFilter || skillFilter.has(skill));

  const { skills, dirFindings, manifests } = discoverSkills(packRoot);
  const ctx = { packRoot, repoRoot: base, manifests };
  const selected = skills.filter(keep).sort((a, b) => a.pack.localeCompare(b.pack) || a.skill.localeCompare(b.skill));

  const violations = dirFindings.filter(keep).map((finding) => ({
    pack: finding.pack,
    skill: finding.skill,
    rule: 'skills-dir',
    severity: 'error',
    message: finding.message,
    file: toPosix(relative(base, finding.file)),
  }));
  const citations = [];
  for (const skill of selected) {
    const result = lintSkill(skill, ctx);
    violations.push(...result.violations);
    citations.push(...result.citations.map((cite) => ({ pack: skill.pack, skill: skill.skill, ...cite })));
  }

  return {
    skills: selected.map(({ pack, skill, dir, registrations }) => ({
      pack,
      skill,
      dir: toPosix(relative(base, dir)),
      registeredBy: registrations.map((r) => r.pack),
    })),
    violations,
    info: { sourceCitations: citations },
    summary: summarize(selected, violations, citations),
  };
}

export function formatReport(result, { strict = false } = {}) {
  const lines = [];
  const groups = new Map();
  for (const v of result.violations) {
    const id = `${v.pack}/${v.skill}`;
    if (!groups.has(id)) groups.set(id, new Map());
    const rules = groups.get(id);
    if (!rules.has(v.rule)) rules.set(v.rule, []);
    rules.get(v.rule).push(v);
  }
  for (const [id, rules] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const all = [...rules.values()].flat();
    const errors = all.filter((v) => v.severity === 'error').length;
    lines.push(`${id}  (${errors} error(s), ${all.length - errors} warning(s))`);
    for (const rule of RULES.filter((r) => rules.has(r))) {
      lines.push(`  ${rule}`);
      for (const v of rules.get(rule)) {
        const where = v.file ? `  ${v.file}${v.line ? `:${v.line}` : ''}` : '';
        lines.push(`    ${v.severity.padEnd(5)} ${v.message}${where}`);
      }
    }
    lines.push('');
  }

  const { summary } = result;
  lines.push('Rule                 skills w/ errors  skills w/ warnings  errors  warnings');
  for (const rule of RULES) {
    const r = summary.byRule[rule];
    lines.push(
      `${rule.padEnd(20)} ${String(r.skillsWithErrors).padStart(16)}  ${String(r.skillsWithWarnings).padStart(18)}  ` +
        `${String(r.errors).padStart(6)}  ${String(r.warnings).padStart(8)}`
    );
  }
  lines.push('');
  lines.push(
    `info: ${summary.sourceCitations.total} source-code citation(s) in ${summary.sourceCitations.skills} skill(s) ` +
      '(shared/src, apps/, mcp/, scripts/ cited in backticks; not counted as link violations)'
  );
  lines.push(
    `skill anatomy: ${summary.skills} skill(s), ${summary.errors} error(s), ${summary.warnings} warning(s)` +
      (strict ? ' [strict]' : ' [report mode]')
  );
  return lines.join('\n');
}

export function parseArgs(argv) {
  const args = { strict: false, json: false, packs: [], skills: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) throw new Error(`${arg} requires a value`);
      i += 1;
      return next;
    };
    if (arg === '--strict') args.strict = true;
    else if (arg === '--json') args.json = true;
    else if (arg === '--skill') args.skills.push(value());
    else if (arg.startsWith('--skill=')) args.skills.push(arg.slice('--skill='.length));
    else if (arg === '--pack-root') args.packRoot = value();
    else if (arg === '--pack') args.packs.push(value());
    else if (arg.startsWith('--pack=')) args.packs.push(arg.slice('--pack='.length));
    else throw new Error(`unknown argument ${arg}`);
  }
  for (const pack of args.packs) {
    if (!PACKS.includes(pack)) throw new Error(`--pack must be one of ${PACKS.join(', ')}`);
  }
  return args;
}

function isMain() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`lint-skill-anatomy: ${error.message}`);
    process.exit(2);
  }
  const result = lintSkills({ packRoot: args.packRoot, packs: args.packs, skills: args.skills });
  if (args.json) console.log(JSON.stringify(result, null, 2));
  else console.log(formatReport(result, { strict: args.strict }));
  process.exit(args.strict && result.summary.errors > 0 ? 1 : 0);
}
