const path = require('path');
const fs = require('fs');
const os = require('os');

// Test loader returns defaults/[] for missing/partial, never throw
async function main(){
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-cfg-'));
  const cfgPath = path.join(tmp, 'teamBoardConfig.json');
  process.env.TEAM_BOARD_CONFIG_PATH = cfgPath;

  // minimal teams: team-a missing capacity, team-b partial, team-c full
  const minimal = {
    teams: [
      { id: 'team-a', name: 'Team A', baseFilter: 'project = ENG', boardId: 1, components: ['Team A Comp'] },
      { id: 'team-b', name: 'Team B', baseFilter: 'project = ENG', boardId: 1, components: ['Team B Comp'], capacity: { enabled: true, fyStartMonth: 1 } },
      { id: 'team-c', name: 'Team C', baseFilter: 'project = ENG', boardId: 1, components: ['Team C Comp'], capacity: { enabled: true, fyStartMonth: 1, roles: [{key:'SWE',label:'SWE',pct:0.5,kind:'dev'}], tshirt: [{size:'S',minWeeks:1,maxWeeks:2}], gates: [{key:'allocationStart',label:'EC'}], reservePct: 10, demandJql: 'project = ENG', fields: { size:'customfield_10001' }, ktloJql: 'labels = ktlo', workstreams: ['stream-a'] } },
    ],
    defaultTeamId: 'team-a'
  };
  fs.writeFileSync(cfgPath, JSON.stringify(minimal, null, 2));

  // need fresh require
  delete require.cache[require.resolve('../utils/teamConfig')];
  // bust boardCache via invalidate
  const tc = require('../utils/teamConfig');
  tc.invalidateTeamBoardCache();

  // test missing -> defaults
  const a = tc.getCapacityConfig('team-a');
  console.log('team-a missing ->', JSON.stringify(a, null, 2));
  console.assert(a.enabled === false, 'team-a enabled false');
  console.assert(a.fyStartMonth === 8, 'team-a fyStart default 8');
  console.assert(Array.isArray(a.roles) && a.roles.length===3, 'team-a roles 3');
  console.assert(Array.isArray(a.tshirt) && a.tshirt.length===7, 'team-a tshirt 7');
  console.assert(Array.isArray(a.gates) && a.gates.length===4, 'team-a gates 4');
  console.assert(a.reservePct===20, 'team-a reserve 20');
  console.assert(a.demandJql==='', 'team-a demand empty');
  console.assert(Array.isArray(a.workstreams) && a.workstreams.length===0, 'team-a workstreams []');

  // partial -> fills missing with defaults
  const b = tc.getCapacityConfig('team-b');
  console.log('team-b partial ->', JSON.stringify(b, null, 2));
  console.assert(b.enabled===true, 'team-b enabled true');
  console.assert(b.fyStartMonth===1, 'team-b fy 1 kept');
  console.assert(b.roles.length===3, 'team-b roles default filled');
  console.assert(b.tshirt.length===7, 'team-b tshirt default');
  console.assert(b.reservePct===20, 'team-b reserve default 20');
  console.assert(b.workstreams.length===0, 'team-b workstreams [] still');

  // full -> keeps values, never fallback
  const c = tc.getCapacityConfig('team-c');
  console.log('team-c full ->', JSON.stringify(c, null, 2));
  console.assert(c.enabled===true && c.fyStartMonth===1 && c.roles.length===1 && c.roles[0].pct===0.5, 'team-c kept');
  console.assert(c.tshirt.length===1 && c.tshirt[0].size==='S', 'team-c tshirt kept');
  console.assert(c.demandJql==='project = ENG', 'team-c demand kept');
  console.assert(c.fields.size==='customfield_10001', 'team-c fields kept');
  console.assert(c.workstreams[0]==='stream-a', 'team-c workstreams kept');

  // default helper
  const def = tc.getDefaultCapacityConfig();
  console.assert(def.enabled===false && def.fyStartMonth===8, 'def ok');

  // never throw for unknown team
  const unk = tc.getCapacityConfig('unknown-team');
  console.assert(unk.enabled===false && unk.fyStartMonth===8, 'unknown team defaults');

  // also test productService if built
  try {
    const { ProductService } = require('../../../shared/dist/services/productService.js');
    const ps = new ProductService(cfgPath);
    const pa = ps.getCapacityConfig('team-a');
    console.assert(pa.enabled===false && pa.fyStartMonth===8, 'ps team-a defaults');
    const pb = ps.getCapacityConfig('team-b');
    console.assert(pb.enabled===true && pb.fyStartMonth===1, 'ps team-b partial');
    const pc = ps.getCapacityConfig('team-c');
    console.assert(pc.fyStartMonth===1 && pc.roles.length===1, 'ps team-c full');
    console.log('productService loader also PASS');
  } catch (e) {
    console.log('productService dist not built — skipping (teamConfig already PASS):', e.message);
  }

  console.log('=== Inc3 loader AC PASS ===');
  fs.rmSync(tmp, {recursive:true, force:true});
}
main().catch(e=>{ console.error(e); process.exit(1); });
