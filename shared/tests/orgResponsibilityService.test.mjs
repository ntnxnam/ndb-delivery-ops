import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const monorepoRoot = join(here, '..', '..');
const teamBoardPath = join(monorepoRoot, 'apps', 'delivery-ops', 'server', 'config', 'teamBoardConfig.json');
const ndbLeaderOrgPath = join(monorepoRoot, 'apps', 'delivery-ops', 'server', 'config', 'ndbLeaderOrgConfig.json');

const teamBoard = JSON.parse(readFileSync(teamBoardPath, 'utf8'));
const ndbLeaderOrg = JSON.parse(readFileSync(ndbLeaderOrgPath, 'utf8'));

const ndbTeam = teamBoard.teams.find(t => t.id === 'ndb');
if (!ndbTeam) throw new Error('ndb team not found in teamBoardConfig');

// Use CJS SoT for test (keeps parity with TS)
const require = createRequire(import.meta.url);
const svc = require('../src/services/orgResponsibilityService.cjs');

function assert(cond, msg){ if(!cond) throw new Error('FAIL: '+msg); console.log('PASS: '+msg); }
function eq(a,b,msg){ if(JSON.stringify(a)!==JSON.stringify(b)) throw new Error(`FAIL: ${msg}\n  got: ${JSON.stringify(a)}\n  want: ${JSON.stringify(b)}`); console.log('PASS: '+msg); }

// ── Test 1: NDB-Backup-Restore → Suseendran → Tarun → Naveen → Ramesh ──
{
  const result = svc.getOrgResponsibilityChain({
    component: 'NDB-Backup-Restore',
    teamId: 'ndb',
    jiraLead: { displayName: 'Suseendran Babu N', name: 'suseendran.babu' },
    componentOwnership: ndbTeam.componentOwnership || {},
    teamLeadership: ndbTeam.leadership,
    ndbLeaderOrg,
  });
  const names = result.chain.map(c => c.displayName);
  eq(names, ['Suseendran Babu N', 'Tarun Mehta', 'Naveen Kumar', 'Ramesh Velureunni'], 'NDB-Backup-Restore chain Suseendran → Tarun → Naveen → Ramesh');
  assert(result.chain[0].cite.includes('lead.displayName') || result.chain[0].cite.includes('jiraLead') || result.chain[0].cite.includes('GET /rest/api'), 'NDB-Backup-Restore owner cite is jiraLead');
  assert(result.chain[1].cite.includes('ndbLeaderOrgConfig.json'), 'NDB-Backup-Restore Tarun cite is ndbLeaderOrgConfig');
  assert(result.chain[2].cite.includes('ndbLeaderOrgConfig.json'), 'NDB-Backup-Restore Naveen cite is ndbLeaderOrgConfig (Tarun→Naveen)');
  assert(result.chain[3].cite.includes('teamBoardConfig.json'), 'NDB-Backup-Restore Ramesh cite is teamBoardConfig (Naveen→Ramesh)');
  assert(result.chain.every(c => typeof c.level === 'number' && typeof c.cite === 'string' && c.cite.length>0), 'NDB-Backup-Restore every entry has level + cite');
  assert(result.chain[0].level===0 && result.chain[result.chain.length-1].level===3, 'NDB-Backup-Restore levels 0..3');
}

// ── Test 2: NDB → Akshay → Naveen → Ramesh ──
{
  const result = svc.getOrgResponsibilityChain({
    component: 'NDB',
    teamId: 'ndb',
    componentOwnership: ndbTeam.componentOwnership || {},
    teamLeadership: ndbTeam.leadership,
    ndbLeaderOrg,
  });
  const names = result.chain.map(c => c.displayName);
  // Akshay may resolve as "Akshay" or "Akshay Chandak" — both acceptable per alias
  assert(names[0] === 'Akshay' || names[0] === 'Akshay Chandak', `NDB owner is Akshay or Akshay Chandak (got ${names[0]})`);
  assert(names.includes('Naveen Kumar') || names.includes('Naveen'), 'NDB chain includes Naveen');
  assert(names[names.length-1] === 'Ramesh Velureunni', 'NDB chain ends at Ramesh Velureunni');
  // Full expected if canonicalized to Akshay Chandak
  if (names[0] === 'Akshay Chandak') {
    eq(names, ['Akshay Chandak', 'Naveen Kumar', 'Ramesh Velureunni'], 'NDB chain Akshay Chandak → Naveen → Ramesh');
  } else {
    eq(names, ['Akshay', 'Naveen Kumar', 'Ramesh Velureunni'], 'NDB chain Akshay → Naveen → Ramesh (short form)');
  }
  assert(result.owner.source === 'componentOwnership', 'NDB owner source is componentOwnership');
  assert(result.owner.cite.includes('teamBoardConfig.json') && result.owner.cite.includes('componentOwnership'), 'NDB owner cite is teamBoardConfig componentOwnership');
}

// ── Test 3: ownerHandle direct ──
{
  const result = svc.getOrgResponsibilityChain({
    ownerHandle: 'akshay',
    teamId: 'ndb',
    teamLeadership: ndbTeam.leadership,
    ndbLeaderOrg,
  });
  assert(result.chain[0].displayName === 'Akshay Chandak' || result.chain[0].displayName === 'akshay', 'ownerHandle akshay resolves');
  assert(result.chain.some(c => c.displayName==='Naveen Kumar'), 'ownerHandle chain includes Naveen');
}

// ── Test 4: Unassigned fallback ──
{
  const result = svc.getOrgResponsibilityChain({
    component: 'Unknown-Component-XYZ',
    teamId: 'ndb',
    componentOwnership: {},
    teamLeadership: ndbTeam.leadership,
    ndbLeaderOrg,
    jiraLead: null,
  });
  assert(result.chain[0].displayName === 'Unassigned', 'Unknown component gives Unassigned');
}

console.log('All orgResponsibilityService tests PASSED');
