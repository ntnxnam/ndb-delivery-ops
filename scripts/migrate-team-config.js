#!/usr/bin/env node
/**
 * migrate-team-config.js — merge repo config into server config, server wins.
 *
 * For teamBoardConfig.json:
 *   Merge per team id: server values win; repo only fills keys missing on the server
 *   (e.g. releaseProjects, gapProjectPrefixes, suggestedComponents, dedicatedComponents).
 *   Top-level keys also server-wins, repo fills missing.
 *   Teams present only in repo are added; teams only in server are kept.
 *
 * For kpiConfig.json / allowedUsers.json / any other runtime config (releaseVersions*, dependencyView, schedules, teamOrg, JIRA-fields-history):
 *   Server wins entirely — no key-level merging. Diff is reported; --apply just
 *   ensures server file is kept (or repo copied if server missing). The same script works for all 10 runtime configs by passing the file paths; --type is auto-detected.
 *
 * Usage:
 *   node scripts/migrate-team-config.js --repo <repoFile> --server <serverFile> [--target <outFile>] [--apply]
 *   node scripts/migrate-team-config.js --repo apps/delivery-ops/server/config/teamBoardConfig.json --server /tmp/server-teamBoardConfig.json
 *   node scripts/migrate-team-config.js --repo apps/delivery-ops/server/config/teamBoardConfig.json --server /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/config/teamBoardConfig.json --apply
 *
 * Default is dry-run: prints diff, does not write. --apply writes merged to --target (or --server) after backing up the existing target.
 * Exit 0 on dry-run (even if diff exists), 1 on error.
 */

const fs = require('fs');
const path = require('path');

function parseArgs() {
  const args = process.argv.slice(2);
  const out = { repo: null, server: null, target: null, apply: false, type: null, help: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--repo' && args[i + 1]) out.repo = args[++i];
    else if (a.startsWith('--repo=')) out.repo = a.slice('--repo='.length);
    else if (a === '--server' && args[i + 1]) out.server = args[++i];
    else if (a.startsWith('--server=')) out.server = a.slice('--server='.length);
    else if (a === '--target' && args[i + 1]) out.target = args[++i];
    else if (a.startsWith('--target=')) out.target = a.slice('--target='.length);
    else if (a === '--apply') out.apply = true;
    else if (a === '--type' && args[i + 1]) out.type = args[++i];
    else if (a.startsWith('--type=')) out.type = a.slice('--type='.length);
    else if (a === '--help' || a === '-h') out.help = true;
    else if (!a.startsWith('-') && !out.repo) out.repo = a;
    else if (!a.startsWith('-') && !out.server) out.server = a;
    else if (!a.startsWith('-') && !out.target) out.target = a;
  }
  return out;
}

function showHelp() {
  console.log(`
migrate-team-config.js — merge repo config into server config (server wins)

Usage:
  node scripts/migrate-team-config.js --repo <repoFile> --server <serverFile> [--target <outFile>] [--apply]
  node scripts/migrate-team-config.js --repo <repoFile> --server <serverFile> --apply

Options:
  --repo <path>     Repo file (source of missing keys, e.g. apps/delivery-ops/server/config/teamBoardConfig.json)
  --server <path>   Server file (authoritative, e.g. /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/config/teamBoardConfig.json)
  --target <path>   Where to write merged file (default: --server path)
  --apply           Write merged file (default: dry-run, print diff only)
  --type <name>     Force type: teamBoardConfig | kpiConfig | allowedUsers (auto-detected from filename if omitted)
  --help, -h        Show this help

Behavior:
  teamBoardConfig.json — per-team merge: server values win, repo fills keys missing on server.
  kpiConfig.json / allowedUsers.json — server wins entirely (no merging); diff reported.

Examples:
  # Dry-run for teamBoardConfig
  node scripts/migrate-team-config.js --repo apps/delivery-ops/server/config/teamBoardConfig.json --server /tmp/server-teamBoardConfig.json

  # Apply with backup
  node scripts/migrate-team-config.js --repo apps/delivery-ops/server/config/teamBoardConfig.json --server /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/config/teamBoardConfig.json --apply
`);
}

function readJson(filePath) {
  if (!filePath) return null;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw && raw.trim() ? JSON.parse(raw) : {};
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    console.error(`Failed to read ${filePath}: ${e.message}`);
    process.exit(1);
  }
}

function detectType(repoPath, serverPath, explicit) {
  if (explicit) {
    const t = explicit.toLowerCase();
    if (t.includes('team')) return 'teamBoardConfig';
    if (t.includes('kpi')) return 'kpiConfig';
    if (t.includes('allowed')) return 'allowedUsers';
    return explicit;
  }
  const p = (serverPath || repoPath || '').toLowerCase();
  if (p.includes('teambord') || p.includes('team_board') || p.includes('teamboardconfig')) return 'teamBoardConfig';
  if (p.includes('kpiconfig')) return 'kpiConfig';
  if (p.includes('allowedusers')) return 'allowedUsers';
  // fallback: inspect content
  const sample = readJson(repoPath) || readJson(serverPath);
  if (sample && Array.isArray(sample.teams) && sample.teams.length && sample.teams[0].boardId !== undefined) return 'teamBoardConfig';
  if (sample && sample.teams && sample.standardKpis) return 'kpiConfig';
  if (sample && (sample.allowedUsers || sample.superAdminUsers)) return 'allowedUsers';
  return 'teamBoardConfig';
}

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function diffTeamBoard(repoCfg, serverCfg) {
  const repoTeams = new Map((repoCfg.teams || []).map(t => [t.id, t]));
  const serverTeams = new Map((serverCfg.teams || []).map(t => [t.id, t]));
  const lines = [];
  const warnLines = [];
  let addedKeysCount = 0;
  let newTeamsCount = 0;

  // Top-level keys — server wins, but warn if repo changed an existing key (will be dropped)
  const topRepoKeys = Object.keys(repoCfg).filter(k => k !== 'teams');
  const topServerKeys = new Set(Object.keys(serverCfg).filter(k => k !== 'teams'));
  const topMissing = topRepoKeys.filter(k => !topServerKeys.has(k));
  if (topMissing.length) {
    lines.push(`Top-level keys only in repo (will be added): ${topMissing.join(', ')}`);
    for (const k of topMissing) lines.push(`  + ${k}: ${JSON.stringify(repoCfg[k]).slice(0, 200)}`);
  }
  const topShared = topRepoKeys.filter(k => topServerKeys.has(k));
  for (const k of topShared) {
    if (!deepEqual(repoCfg[k], serverCfg[k])) {
      warnLines.push(`WARN: top-level "${k}" changed in repo but server wins — will be DROPPED; set via Admin UI if needed: value=${JSON.stringify(repoCfg[k]).slice(0, 160)} (server=${JSON.stringify(serverCfg[k]).slice(0, 100)})`);
    }
  }

  // Per team
  for (const [id, serverTeam] of serverTeams) {
    const repoTeam = repoTeams.get(id);
    if (!repoTeam) {
      lines.push(`Team "${id}" only in server — kept as-is (server wins).`);
      continue;
    }
    const missingKeys = Object.keys(repoTeam).filter(k => !(k in serverTeam));
    if (missingKeys.length) {
      lines.push(`Team "${id}": ${missingKeys.length} key(s) only in repo — will be added:`);
      for (const k of missingKeys) {
        lines.push(`  + ${k}: ${JSON.stringify(repoTeam[k]).slice(0, 200)}${JSON.stringify(repoTeam[k]).length > 200 ? '…' : ''}`);
        addedKeysCount++;
      }
    } else {
      lines.push(`Team "${id}": no missing keys (server has all repo keys).`);
    }
    // Also report if server has keys repo doesn't (expected for prod edits)
    const serverOnlyKeys = Object.keys(serverTeam).filter(k => !(k in repoTeam));
    if (serverOnlyKeys.length) {
      lines.push(`  (server-only keys kept: ${serverOnlyKeys.join(', ')})`);
    }
    // Detect differing values for shared keys — server wins, WARN for every changed existing key
    const sharedKeys = Object.keys(repoTeam).filter(k => k in serverTeam);
    for (const k of sharedKeys) {
      if (!deepEqual(repoTeam[k], serverTeam[k])) {
        warnLines.push(`WARN: team "${id}" key "${k}" changed in repo but server wins — will be DROPPED; set via Admin UI: ${id} ${k} = ${JSON.stringify(repoTeam[k]).slice(0, 300)}`);
      }
    }
  }

  for (const [id, repoTeam] of repoTeams) {
    if (!serverTeams.has(id)) {
      lines.push(`Team "${id}" only in repo — will be added to server (new team).`);
      newTeamsCount++;
    }
  }

  // Prepend WARNs so dry-run is obvious
  if (warnLines.length) {
    lines.unshift('--- WARN: server-wins drops (existing-key changes not applied) — see post-migration checklist ---');
    lines.splice(1, 0, ...warnLines);
    lines.splice(1 + warnLines.length, 0, '--- end WARN ---');
  }

  if (lines.length === 0) lines.push('No diff — server already contains all repo keys.');
  return { lines, addedKeysCount, newTeamsCount, topMissingCount: topMissing.length, warnCount: warnLines.length };
}

function mergeTeamBoard(repoCfg, serverCfg) {
  const repoTeamsById = new Map((repoCfg.teams || []).map(t => [t.id, t]));
  const serverTeamsById = new Map((serverCfg.teams || []).map(t => [t.id, t]));

  const mergedTeams = [];

  // Preserve server order first
  for (const serverTeam of (serverCfg.teams || [])) {
    const id = serverTeam.id;
    const repoTeam = repoTeamsById.get(id);
    if (!repoTeam) {
      mergedTeams.push(serverTeam);
      continue;
    }
    // server wins: spread repo then server
    const merged = { ...repoTeam, ...serverTeam };
    mergedTeams.push(merged);
  }
  // Add repo-only teams
  for (const repoTeam of (repoCfg.teams || [])) {
    if (!serverTeamsById.has(repoTeam.id)) {
      mergedTeams.push(repoTeam);
    }
  }

  // Top-level: server wins, repo fills missing
  const merged = { ...repoCfg, ...serverCfg, teams: mergedTeams };
  return merged;
}

function diffGeneric(repoCfg, serverCfg, type) {
  const lines = [];
  if (!serverCfg) {
    lines.push(`Server file missing — would create from repo (${type}).`);
    return { lines };
  }
  if (!repoCfg) {
    lines.push(`Repo file missing — would keep server (${type}).`);
    return { lines };
  }
  const repoStr = JSON.stringify(repoCfg, null, 2);
  const serverStr = JSON.stringify(serverCfg, null, 2);
  if (repoStr === serverStr) {
    lines.push(`No diff — ${type} files are identical (server wins, already in sync).`);
    return { lines };
  }
  // For kpiConfig: compare teams
  if (type === 'kpiConfig') {
    const repoTeams = Object.keys(repoCfg.teams || {});
    const serverTeams = Object.keys(serverCfg.teams || {});
    const onlyRepo = repoTeams.filter(k => !serverTeams.includes(k));
    const onlyServer = serverTeams.filter(k => !repoTeams.includes(k));
    const both = repoTeams.filter(k => serverTeams.includes(k));
    if (onlyRepo.length) lines.push(`Teams only in repo (would be added if missing on server, but server wins — currently would add): ${onlyRepo.join(', ')}`);
    if (onlyServer.length) lines.push(`Teams only in server (kept): ${onlyServer.join(', ')}`);
    for (const tid of both) {
      if (!deepEqual(repoCfg.teams[tid], serverCfg.teams[tid])) {
        lines.push(`Team "${tid}" KPI list differs — server wins (repo=${(repoCfg.teams[tid]||[]).length} entries, server=${(serverCfg.teams[tid]||[]).length} entries)`);
      }
    }
    if (JSON.stringify(repoCfg.standardKpis) !== JSON.stringify(serverCfg.standardKpis)) {
      lines.push(`standardKpis differ — server wins (repo ${repoCfg.standardKpis?.length||0}, server ${serverCfg.standardKpis?.length||0})`);
    }
    if (lines.length === 0) lines.push(`kpiConfig differs but no team-level diff detected — server wins entirely.`);
    lines.push(`Note: For kpiConfig, server wins entirely — no keys merged from repo.`);
  } else if (type === 'allowedUsers') {
    const allKeys = new Set([...Object.keys(repoCfg), ...Object.keys(serverCfg)]);
    for (const k of allKeys) {
      if (!deepEqual(repoCfg[k], serverCfg[k])) {
        const repoVal = Array.isArray(repoCfg[k]) ? `${repoCfg[k].length} users` : JSON.stringify(repoCfg[k]).slice(0, 100);
        const serverVal = Array.isArray(serverCfg[k]) ? `${serverCfg[k].length} users` : JSON.stringify(serverCfg[k]).slice(0, 100);
        lines.push(`Key "${k}" differs — server wins: repo=${repoVal} server=${serverVal}`);
      }
    }
    if (lines.length === 0) lines.push(`allowedUsers differs but no key diff — server wins entirely.`);
    lines.push(`Note: For allowedUsers, server wins entirely — no keys merged from repo.`);
  }
  return { lines };
}

function mergeGeneric(repoCfg, serverCfg) {
  // server wins entirely
  if (serverCfg) return serverCfg;
  return repoCfg;
}

function main() {
  const args = parseArgs();
  if (args.help || !args.repo || !args.server) {
    showHelp();
    if (!args.help) {
      console.error('\nError: --repo and --server are required.');
      process.exit(1);
    }
    process.exit(0);
  }

  const type = detectType(args.repo, args.server, args.type);
  console.log(`migrate-team-config: type=${type}`);
  console.log(`  repo   = ${args.repo}`);
  console.log(`  server = ${args.server}`);
  console.log(`  target = ${args.target || args.server} ${args.apply ? '(will write)' : '(dry-run)'}`);
  console.log('');

  const repoCfg = readJson(args.repo);
  const serverCfg = readJson(args.server);

  if (!repoCfg && !serverCfg) {
    console.error('Both repo and server files missing — nothing to do.');
    process.exit(1);
  }
  if (!repoCfg) {
    console.log('Repo file missing — keeping server file as-is.');
    if (args.apply) {
      console.log('No write needed (server wins).');
    }
    process.exit(0);
  }
  if (!serverCfg) {
    console.log('Server file missing — would use repo file.');
    if (args.apply) {
      const target = args.target || args.server;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      // backup if target exists (it doesn't, but for consistency)
      if (fs.existsSync(target)) {
        const ts = new Date().toISOString().replace(/[:.]/g, '-');
        const backup = `${target}.backup_${ts}`;
        fs.copyFileSync(target, backup);
        console.log(`Backup created: ${backup}`);
      }
      fs.writeFileSync(target, JSON.stringify(repoCfg, null, 2), 'utf8');
      console.log(`Wrote repo config to ${target} (server was missing).`);
    } else {
      console.log('Dry-run: would write repo file to target. Use --apply to write.');
    }
    process.exit(0);
  }

  let diffLines = [];
  let merged = null;

  if (type === 'teamBoardConfig') {
    const diff = diffTeamBoard(repoCfg, serverCfg);
    diffLines = diff.lines;
    merged = mergeTeamBoard(repoCfg, serverCfg);
    console.log('Diff (teamBoardConfig — per-team, server wins):');
    for (const l of diffLines) console.log(l);
    console.log('');
    console.log(`Summary: ${diff.addedKeysCount} missing key(s) would be added, ${diff.newTeamsCount} new team(s), ${diff.topMissingCount} top-level key(s).`);
  } else {
    const diff = diffGeneric(repoCfg, serverCfg, type);
    diffLines = diff.lines;
    merged = mergeGeneric(repoCfg, serverCfg);
    console.log(`Diff (${type} — server wins entirely):`);
    for (const l of diffLines) console.log(l);
    console.log('');
  }

  const needsWrite = JSON.stringify(merged) !== JSON.stringify(serverCfg);
  if (!needsWrite) {
    console.log('No changes needed — server already contains all required data (server wins).');
    process.exit(0);
  }

  if (!args.apply) {
    console.log('Dry-run: changes not written. Use --apply to write after backup.');
    console.log('');
    // Show what would be written (truncated)
    const preview = JSON.stringify(merged, null, 2);
    console.log(`Would write ${preview.length} bytes to ${args.target || args.server}`);
    process.exit(0);
  }

  // --apply: backup then write
  const target = args.target || args.server;
  // Ensure target dir exists
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (fs.existsSync(target)) {
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const backup = `${target}.backup_${ts}`;
    try {
      fs.copyFileSync(target, backup);
      console.log(`Backup created: ${backup}`);
    } catch (e) {
      console.error(`Backup failed: ${e.message}`);
      process.exit(1);
    }
  }
  fs.writeFileSync(target, JSON.stringify(merged, null, 2), 'utf8');
  console.log(`Wrote merged config to ${target} (${JSON.stringify(merged).length} bytes).`);
  console.log('Done. Verify with: cat ' + target + ' | head -100');
  if (type === 'teamBoardConfig') {
    console.log('Next: restart server (pm2 restart delivery-ops) and verify admin page.');
  }
}

main();
