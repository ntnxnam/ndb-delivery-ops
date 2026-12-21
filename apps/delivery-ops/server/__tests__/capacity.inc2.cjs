const fs = require('fs');
const path = require('path');
const os = require('os');

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-inc2-'));
  process.env.CAPACITY_DATA_DIR = tmp;
  process.env.FEATURE_CAPACITY_PLANNING = 'true';
  process.env.CAPACITY_ALLOW_ANY_TEAM = 'true';
  const store = require('../utils/capacityStore');
  const svc = require('../services/capacityService');

  console.log('tmpDir', tmp, 'dataDir', store.getDataDir());
  console.assert(store.getDataDir() === tmp, 'env dir used');

  // atomic write
  const p = store.planPath('team-a', 'FY27-H1');
  console.log('planPath', p);
  store.savePlan('team-a', 'FY27-H1', { roster: [{id:'m1',role:'SWE',allocationPct:100}], calendar:{holidays:[],teamEvents:[]}, releases:[], items:[] });
  console.assert(fs.existsSync(p), 'file exists');
  const leftover = fs.readdirSync(path.join(tmp, 'team-a')).filter(f=>f.endsWith('.tmp'));
  console.assert(leftover.length===0, 'no tmp left');
  console.log('✓ atomic write');

  // 404 when flag off
  process.env.FEATURE_CAPACITY_PLANNING='false';
  console.assert(svc.isEnabledOrBypass('team-a')===false, 'flag off → not enabled');
  process.env.FEATURE_CAPACITY_PLANNING='true';
  console.assert(svc.isEnabledOrBypass('team-a')===true, 'flag on → enabled with bypass');
  console.log('✓ 404 flag check');

  // round-trip
  const roster = [{id:'m1',role:'SWE',allocationPct:100},{id:'m2',role:'SWE',allocationPct:100},{id:'m3',role:'TL',allocationPct:100}];
  store.updateSection('team-a','FY27-H1','roster', roster);
  store.updateSection('team-a','FY27-H1','calendar', {holidays:['2026-08-15'], teamEvents:[]});
  store.updateSection('team-a','FY27-H1','releases', [{id:'rel-a', name:'Release A', gates:{allocationStart:'2026-08-03',commitGate:'2026-09-15',codeComplete:'2026-10-30',ship:'2026-12-18'}}]);
  store.updateSection('team-a','FY27-H1','items', [
    {id:'work-1', title:'Work 1', kind:'build', releaseId:'rel-a', priority:1, estimate:{mode:'tshirt', size:'M'}, bufferPct:0.2, qaEffortDays:2},
    {id:'work-2', title:'Work 2', kind:'build', releaseId:'rel-a', priority:2, estimate:{mode:'tshirt', size:'S'}, bufferPct:0, qaEffortDays:1},
  ]);

  const list = svc.listPlans('team-a');
  console.assert(list.length===1 && list[0].fyHalf==='FY27-H1', 'list ok');
  console.log('✓ list', list);

  const plan = svc.getPlan('team-a','FY27-H1');
  console.assert(plan, 'plan found');
  const full = await svc.derivePlan(plan);
  const derived = full.derived || full;
  console.log('derived halfCap', derived.halfCapacity, 'ktlo', derived.ktloReserve, 'build', derived.buildCapacity);
  console.assert(derived.halfCapacity>0, 'halfCap');
  console.assert(derived.releasesDerived[0].bandwidth.devBW>0, 'devBW');
  const w1 = derived.releasesDerived[0].itemsDerived.find(i=>i.id==='work-1');
  console.assert(Math.abs(w1.effortDays-24)<0.51, 'effort M 24: '+w1.effortDays);
  console.assert(w1.commitStatus==='Commit', 'commit');
  console.assert(w1.projectedFinish, 'finish');
  console.assert(w1.fySplit, 'fySplit');
  console.log('✓ round-trip derived', w1);

  // copy-from
  const copied = svc.copyFrom('team-a','FY27-H1','FY27-H2');
  console.assert(copied.fyHalf==='FY27-H2', 'copy');
  console.assert(svc.listPlans('team-a').length===2, '2 plans');
  console.log('✓ copy-from');

  // export csv
  const csv = svc.exportCsv(full);
  console.assert(csv.includes('work-1') && csv.includes('Commit'), 'csv');
  console.log('✓ export.csv', csv.split('\n')[0]);

  // invalid sanitization
  console.assert(store.sanitizeTeamId('../etc')===null, 'sanitize team');
  console.assert(store.sanitizeFyHalf('BAD')===null, 'sanitize fy');

  console.log('=== Inc2 AC PASS ===');
  fs.rmSync(tmp, {recursive:true, force:true});
}

main().catch(e=>{ console.error(e); process.exit(1); });
