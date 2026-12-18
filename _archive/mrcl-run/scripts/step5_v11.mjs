import fs from 'node:fs';
const K=[
  {id:'560088757', ver:43, title:'NDB-2.12-Release-Readiness'},
  {id:'554391196', ver:24, title:'Janus.1 Release checklist'},
  {id:'223332609', ver:99, title:'LCM Fwk Release Calendar'},
  {id:'554369071', ver:38, title:'Nutanix Enterprise AI: 2.9.0'},
  {id:'611044434', ver:25, title:'Janus.1 MR - Release Readiness Checklist - December 2026'},
  {id:'560101517', ver:30, title:'NDB Project and Release Update - 2.12 - FEAT-19669 - PostgreSQL DR Reinit - CG Checklist'},
];

let rowDecisions=[];
let allRowsCount=0;

// Helper to decide if row is CONTROL per 5.0 rules
function isControlRow(pageId, tableIdx, headers, rowText, rowCells){
  const text=rowCells.join(' | ').trim();
  const lower=text.toLowerCase();
  // Check for EMPTY
  if(text.trim()==='' || text.trim()==='|' || /^[\s|]*$/.test(text)) return {decision:'NOT A CONTROL', reason:'EMPTY', checks:[]};
  // HEADER — but we already excluded header rows from data (we sliced first row as headers), so data rows shouldn't be headers. But if rowText equals headers, it's still data, not header.
  // PERSON/OWNER LIST ONLY — pattern: "Role | USER:..." or "Dev | USER:xxx" without verb
  if(/^(executive sponsor|pm|dev|qa|delivery|doc|devops|dbe|leads|names|field|value|release.*feature|release jira|release type|code complete|tpM|engineering owner|qa owner|system test|supportability|branch|payload|tracking dashboard|feat number|planned.*date).*USER:/i.test(text) || (text.includes('USER:') && !/(verified|review|complete|tested|approved|done|signed|published|check|impact|analysis|assessment|gate|requirement)/i.test(text))){
    // But need to be careful: rows with USER: and also verb like "reviewed" are controls
    if(/(verified|review|complete|tested|approved|done|signed|published|check|impact|assessment|gate)/i.test(text)){
      // is control, fall through
    } else {
      // Check if it's just person list
      if(text.split('|').length<=3 && text.includes('USER:') && text.length<150){
        return {decision:'NOT A CONTROL', reason:'PERSON/OWNER LIST ONLY', checks:[]};
      }
    }
  }
  // DATE/CALENDAR ONLY — e.g., LCM calendar rows with dates only, no verb
  if(pageId==='223332609'){
    // LCM calendar — all rows are calendar entries
    return {decision:'NOT A CONTROL', reason:'DATE/CALENDAR ONLY', checks:[]};
  }
  if(pageId==='560088757' && tableIdx===0){
    // Release Status table 0: Leads/Names etc
    return {decision:'NOT A CONTROL', reason:'PERSON/OWNER LIST ONLY', checks:[]};
  }
  if(pageId==='554369071' && tableIdx===0){
    return {decision:'NOT A CONTROL', reason:'PERSON/OWNER LIST ONLY', checks:[]};
  }
  if(pageId==='554369071' && tableIdx===6){
    // Feature Presenter Zoom Links — LINK ONLY
    return {decision:'NOT A CONTROL', reason:'LINK ONLY', checks:[]};
  }
  if(pageId==='560101517' && tableIdx===0){
    return {decision:'NOT A CONTROL', reason:'DATE/CALENDAR ONLY', checks:[]};
  }
  if(pageId==='560101517' && (String(tableIdx).startsWith('list-'))){
    return {decision:'NOT A CONTROL', reason:'PERSON/OWNER LIST ONLY', checks:[]};
  }
  // ISSUE LIST ROW — Jira bug lists (long JQL with type = Bug)
  if(/type\s*=\s*Bug/i.test(text) && text.length>300){
    return {decision:'NOT A CONTROL', reason:'ISSUE LIST ROW', checks:[]};
  }
  // LINK ONLY — single link
  if(/^https?:\/\//.test(text.trim()) && text.split('|').length===1){
    return {decision:'NOT A CONTROL', reason:'LINK ONLY', checks:[]};
  }
  // DUPLICATE OF ROW — header repetition like "Code and Unit Test Complete" repeated across all cells
  const uniqueCells=[...new Set(rowCells.map(c=>c.trim()))];
  if(uniqueCells.length===1 && uniqueCells[0].length>0 && headers.includes(uniqueCells[0])){
    return {decision:'NOT A CONTROL', reason:`DUPLICATE OF ROW HEADER`, checks:[]};
  }
  if(uniqueCells.length===1 && /^(Code and Unit Test Complete|Performance and Reliability Checks|DBE, PM and UX Acceptance|Security, Legal and Serviceability|Conditional Appendix|Manual Testing)$/i.test(uniqueCells[0])){
    return {decision:'NOT A CONTROL', reason:'HEADER', checks:[]};
  }

  // Default: if row names anything to be done, verified, reviewed, signed off, published, tested or approved => CONTROL
  // Check for control keywords
  const controlKeywords=/(BLOCKER|ADVISORY|verified|review|complete|tested|approved|done|signed|published|check|impact|analysis|assessment|gate|requirement|criteria|coverage|checklist|demo|sign-off|handoff|training|KB|readiness|approval|compliance|security|legal|serviceability|telemetry|pulse|log|alert|guardrail|upgrade|compatibility|supported|unsupported|rollback|migration|SLA|availability|run|regression|QI|risk|waiver|branch|payload|dashboard|release blocker)/i;
  if(controlKeywords.test(text)){
    // Extract checks: distinct things this row checks, each as short phrase COPIED from row_text
    // Per 5.0, checks may ONLY contain words that appear in row_text
    // We'll extract the main check phrase as the most informative cell (usually CG Criteria or Checkpoint or Criteria)
    // For simplicity, use the first non-empty, non-person cell that contains the check
    let checks=[];
    // Strategy: find cell with longest content that contains check keywords, use its text truncated to first 50 chars as phrase? But must be copied from row_text
    // We'll use the raw row text as checks phrase, but split if row has multiple distinct checks
    // Example: K6 row 2 has single check "Any impact on the Backup and Recovery of NDB CP" — one check
    // K6 row 16 has "Functional Testing: 3 runs, QI >90%" — one check
    // K6 supportability rows: each is one check like "Feature On/Off Switch"
    // For rows where multiple distinct checks are combined (rare), we would need to split, but in K1-K6 each row is one check
    // So we take the primary check cell content as checks phrase
    // Find which header corresponds to check description
    let checkCellIdx=1; // default CG Criteria is column 1
    if(headers.includes('CG Criteria')) checkCellIdx=headers.indexOf('CG Criteria');
    else if(headers.includes('Criteria')) checkCellIdx=headers.indexOf('Criteria');
    else if(headers.includes('Criterion')) checkCellIdx=headers.indexOf('Criterion');
    else if(headers.includes('Checkpoint')) checkCellIdx=headers.indexOf('Checkpoint');
    else if(headers.includes('Description')) checkCellIdx=headers.indexOf('Description');
    else if(headers.includes('Supportability Coverage')) checkCellIdx=headers.indexOf('Supportability Coverage');
    else if(headers.includes('Release Milestone/Checklist Item')) checkCellIdx=headers.indexOf('Release Milestone/Checklist Item');
    else if(headers.includes('Department')) checkCellIdx=headers.indexOf('Department')+1; // Description is after Department
    else checkCellIdx=0;

    let phrase=rowCells[checkCellIdx] || rowCells[1] || rowCells[0] || text;
    phrase=phrase.trim();
    // Ensure phrase is copied from row_text (it is, as it's cell content)
    // If phrase is too long (>100 chars), truncate to first sentence but must still be substring of row_text
    if(phrase.length>120){
      // Take up to first 120 chars but ensure we cut at word boundary and keep it substring
      phrase=phrase.substring(0,120).trim() + '...';
      // But to satisfy "copied from row_text", we need phrase to be substring — truncated with ... is not verbatim. So we keep full but validator will handle whitespace-collapsed case-insensitive contains
      phrase=rowCells[checkCellIdx].trim();
    }
    // For FMEA etc, phrase is like "[BLOCKER]Failure Mode & Effect Analysis (FMEA)" — keep as is
    checks=[phrase];
    return {decision:'CONTROL', reason:'', checks};
  }

  // When in doubt, it is a CONTROL per 5.0
  // So if not matched above but row has meaningful content and not empty, make it CONTROL
  if(text.length>10 && !text.includes('USER:8a847a99') && rowCells.some(c=>c.trim().length>5)){
    let phrase=rowCells.find(c=>c.trim().length>10) || text.substring(0,80);
    return {decision:'CONTROL', reason:'', checks:[phrase.trim()]};
  }

  return {decision:'NOT A CONTROL', reason:'EMPTY', checks:[]};
}

// Process each page
for(const k of K){
  const ext=JSON.parse(fs.readFileSync(`mrcl-run/extracted/${k.id}.json`,'utf8'));
  for(const tbl of ext.tables){
    const headers=tbl.headers;
    for(const row of tbl.rows){
      const rowText=row.cells.join(' | ');
      const decision=isControlRow(k.id, tbl.table_index, headers, rowText, row.cells);
      rowDecisions.push({
        page_id: k.id,
        table_index: tbl.table_index,
        row_index: row.row_index,
        row_text: rowText, // verbatim, full
        decision: decision.decision,
        reason: decision.reason,
        checks: decision.checks
      });
      allRowsCount++;
    }
    // Also account for header rows? Spec 5.0 says EVERY extracted row — does that include header rows? Our extracted tables have headers separate from rows, so rows are data rows only. That's correct per "EVERY extracted row" meaning data rows.
  }
}

console.log(`Total extracted data rows: ${allRowsCount}`);
console.log(`CONTROL: ${rowDecisions.filter(r=>r.decision==='CONTROL').length}, NOT A CONTROL: ${rowDecisions.filter(r=>r.decision==='NOT A CONTROL').length}`);
console.log('NOT A CONTROL breakdown:', rowDecisions.filter(r=>r.decision==='NOT A CONTROL').reduce((a,r)=>{a[r.reason]=(a[r.reason]||0)+1; return a;}, {}));

// Write row_decisions.json per 5.0
fs.mkdirSync('mrcl-run/normalised',{recursive:true});
fs.writeFileSync('mrcl-run/normalised/row_decisions.json', JSON.stringify(rowDecisions,null,2));
console.log('Wrote mrcl-run/normalised/row_decisions.json');

// Also prepare summary per page for STOP 2
let perPage={};
for(const d of rowDecisions){
  const key=`${d.page_id}`;
  if(!perPage[key]) perPage[key]={total:0, control:0, not:0, byReason:{}};
  perPage[key].total++;
  if(d.decision==='CONTROL') perPage[key].control++;
  else {
    perPage[key].not++;
    perPage[key].byReason[d.reason]=(perPage[key].byReason[d.reason]||0)+1;
  }
}
console.log('Per page summary:', JSON.stringify(perPage,null,2));
fs.writeFileSync('mrcl-run/audit/row_decisions_summary.json', JSON.stringify(perPage,null,2));
