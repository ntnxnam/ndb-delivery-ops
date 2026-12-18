import fs from 'node:fs';
const lib=JSON.parse(fs.readFileSync('mrcl-run/final/library.json','utf8'));
const rowDecs=JSON.parse(fs.readFileSync('mrcl-run/normalised/row_decisions.json','utf8'));

fs.mkdirSync('mrcl-run/out',{recursive:true});
fs.mkdirSync('out',{recursive:true});

// CSV escape
function esc(v){
  if(v==null) return '';
  let s=String(v);
  if(s.includes('"')||s.includes(',')||s.includes('\n')||s.includes('\r')){
    s=s.replace(/"/g,'""');
    return `"${s}"`;
  }
  return s;
}

// 1. library.csv — all §2.12 fields
const libHeaders=['id','gate','section','control','light_gauge','light_threshold','medium_gauge','medium_threshold','hard_gauge','hard_threshold','R','A','C','I','scope','reviewer','evidence','backing_type','sources','confidence','notes','check_phrase'];
let libLines=[libHeaders.map(esc).join(',')];
for(const c of lib){
  const sourcesFlat=c.sources.map(s=> `${s.page_id}|${s.table_index}|${s.row_index}`).join('; ');
  const row={
    id:c.id, gate:c.gate, section:c.section, control:c.control,
    light_gauge:c.light_gauge, light_threshold:c.light_threshold,
    medium_gauge:c.medium_gauge, medium_threshold:c.medium_threshold,
    hard_gauge:c.hard_gauge, hard_threshold:c.hard_threshold,
    R:c.R, A:c.A, C:c.C, I:c.I, scope:c.scope, reviewer:c.reviewer,
    evidence:c.evidence, backing_type:c.backing_type, sources:sourcesFlat,
    confidence:c.confidence, notes:c.notes, check_phrase:c.check_phrase||''
  };
  libLines.push(libHeaders.map(h=> esc(row[h])).join(','));
}
const libCsv=libLines.join('\n');
fs.writeFileSync('mrcl-run/out/library.csv', libCsv, 'utf8');
fs.writeFileSync('out/library.csv', libCsv, 'utf8');
console.log(`library.csv: ${lib.length} controls + header = ${libLines.length} lines`);

// 2. row_decisions.csv — all rows incl. NOT A CONTROL
const decHeaders=['page_id','table_index','row_index','row_text','decision','reason','checks'];
let decLines=[decHeaders.map(esc).join(',')];
for(const d of rowDecs){
  const row={
    page_id:d.page_id,
    table_index:d.table_index,
    row_index:d.row_index,
    row_text:d.row_text,
    decision:d.decision,
    reason:d.reason||'',
    checks:(d.checks||[]).join(' | ')
  };
  decLines.push(decHeaders.map(h=> esc(row[h])).join(','));
}
const decCsv=decLines.join('\n');
fs.writeFileSync('mrcl-run/out/row_decisions.csv', decCsv, 'utf8');
fs.writeFileSync('out/row_decisions.csv', decCsv, 'utf8');
console.log(`row_decisions.csv: ${rowDecs.length} rows + header = ${decLines.length} lines`);

// Log in run_log
let rl=JSON.parse(fs.readFileSync('mrcl-run/audit/run_log.json','utf8'));
rl.push({
  timestamp: new Date().toISOString(),
  agent: 'orchestrator',
  step: 'EXPORT for external review v1.1',
  files: [
    {path:'mrcl-run/out/library.csv', lines: libLines.length, controls: lib.length, columns: libHeaders.length},
    {path:'mrcl-run/out/row_decisions.csv', lines: decLines.length, rows: rowDecs.length, columns: decHeaders.length},
    {path:'out/library.csv', lines: libLines.length},
    {path:'out/row_decisions.csv', lines: decLines.length}
  ],
  note: 'UTF-8, header row, no truncation, values copied exactly from final/library.json and row_decisions.json; sources flattened; no secrets; local files only',
  status: 'EXPORTED'
});
fs.writeFileSync('mrcl-run/audit/run_log.json', JSON.stringify(rl,null,2));
console.log('Export logged');

// Row counts for user (no samples per instruction)
console.log(`\nRow counts:`);
console.log(`./out/library.csv: ${libLines.length} lines (1 header + ${lib.length} controls)`);
console.log(`./out/row_decisions.csv: ${decLines.length} lines (1 header + ${rowDecs.length} rows: ${rowDecs.filter(r=>r.decision==='CONTROL').length} CONTROL, ${rowDecs.filter(r=>r.decision==='NOT A CONTROL').length} NOT A CONTROL)`);
