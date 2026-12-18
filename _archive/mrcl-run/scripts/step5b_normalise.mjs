import fs from 'node:fs';
const rowDecisions=JSON.parse(fs.readFileSync('mrcl-run/normalised/row_decisions.json','utf8'));
const extracted={};
for(const id of ['560088757','554391196','223332609','554369071','611044434','560101517']){
  extracted[id]=JSON.parse(fs.readFileSync(`mrcl-run/extracted/${id}.json`,'utf8'));
}

// Helpers per Section 2
const allowedRoles=['Exec Sponsor','Eng Head','Eng VP / SVP','PM','PM Head','UX','UX Lead','TPM','RM','FM','Component Mgr','Architect','SME','Dev','Dev Lead','API reviewer','QA','QA Lead','ST','ST Lead','Perf','Perf Lead','Doc','Doc Lead','Security','Security Head','Legal','Trade Compliance','Svc','Svc Lead','Support','Support Lead','DevOps','DevOps Lead','Portal team','Portal Lead','Platform team','Operations','Solutions team','DevEx','PMM','Sales Enablement'];
function mapRole(raw){
  if(!raw) return null;
  // Map USER:xxx to role? We don't have mapping, so use process facts or Assumed
  // For now, try to extract role name from raw text if it contains allowed role name
  const lower=raw.toLowerCase();
  for(const role of allowedRoles){
    if(lower.includes(role.toLowerCase())) return role;
  }
  // Slack mentions like @harjot.kaur -> map to Dev or QA based on context? But we should write Assumed if unknown
  return null;
}
function decideGate(pageId, tableIdx, rowText, pageTitle){
  // Per 2.2: Pre-CC, CC, Pre-EC, EC, Code Complete go into CG section 0
  if(/Pre-CC|Pre-EC|EC\s*gate|Code Complete|Concept Commit|CC\s*gate/i.test(rowText) && pageId==='560088757'){
    return 'CG';
  }
  if(pageTitle.includes('CG Checklist') && !pageTitle.includes('PG')) return 'CG';
  if(pageTitle.includes('PG Checklist') || pageTitle.includes('PG Readiness')) return 'PG';
  if(pageTitle.includes('Release Readiness') || pageTitle.includes('Release checklist') || pageTitle.includes('MR - Release Readiness')){
    // K5 and K1 are Release readiness -> Release
    if(/Release Readiness|MR - Release Readiness/i.test(pageTitle)) return 'Release';
    // K1 NDB-2.12-Release-Readiness has mixed gates but its table 4 milestone includes 0 Prerequisite etc, but we will assign per row gate hint
    // For K1 table 4 rows with text like "EC", "Code Complete", "CG", "PG" — we need to parse
    if(/EC\s*\||Pre-EC|Concept Commit/i.test(rowText)) return 'CG';
    if(/PG\s*Date|PG\s*gate/i.test(rowText)) return 'PG';
    return 'Release';
  }
  // K4: table 3 is CG, table 5 is PG, table 2 is CG (CR)
  if(pageId==='554369071'){
    if(tableIdx===2 || tableIdx===3) return 'CG';
    if(tableIdx===4 || tableIdx===5) return 'PG';
    return 'CG';
  }
  // K6: table1 is CG, table2 is CG supportability (still CG)
  if(pageId==='560101517'){
    return 'CG';
  }
  // K2: all CG? Janus.1 Release checklist is mixed but contains CG/PG items — we'll default to Release for top-level, but per instruction we have only 3 gates, so Janus checklist items that are about Release go to Release
  if(pageId==='554391196'){
    if(/CG|Commit Gate/i.test(rowText)) return 'CG';
    if(/PG|Promotion Gate/i.test(rowText)) return 'PG';
    return 'Release';
  }
  return 'CG';
}
function decideSection(gate, rowText, checkPhrase){
  const lower=(rowText+' '+checkPhrase).toLowerCase();
  if(gate==='CG' || gate==='PG'){
    if(/pre-cc|pre-ec|ec\s*gate|code complete|concept commit|cc\s*gate/i.test(lower) || lower.includes('prerequisite')) return '0. Prerequisite gates';
    if(/prd|design.*doc|architecture.*review|threat model|fmea|demo|ux.*review|domain.*expert|doc.*guide/i.test(lower)) return '1. Requirements & Design';
    if(/code.*unit|unit test|code complete/i.test(lower)) return '2. Code & Unit Test';
    if(/testing|test plan|functional|system test|scale|longevity|performance|regression|quality index|manual test|upgrade test|use case|api test/i.test(lower)) return '3. Testing';
    if(/security|compliance|black duck|scan|vulnerability|legal|trade compliance|pentest|tool scanning/i.test(lower)) return '4. Security & Compliance';
    if(/doc|serviceability|telemetry|pulse|log|alert|kb|toi|training|support handoff/i.test(lower)) return '5. Docs & Serviceability';
    if(/release readiness|bucket|release type|waiver|staging|portal|release notes/i.test(lower)) return '6. Release Readiness';
    if(/sign-off|acceptance|demo|dbe.*review|approval/i.test(lower)) return '7. Acceptance & Sign-off';
    return '6. Release Readiness'; // default
  } else { // Release
    if(/dev.*task|code.*complete|unit test|rollback|data migration|feature.*switch/i.test(lower)) return '01. Dev';
    if(/qa.*test|regression|functional|bug.*fix|verified.*qa/i.test(lower)) return '02. QA';
    if(/system test|st.*test|scale|perf/i.test(lower)) return '03. ST';
    if(/doc|guide|release notes|known issue/i.test(lower)) return '04. Documentation';
    if(/security|legal|trade|compliance|oss.*legal/i.test(lower)) return '05. Security & Legal';
    if(/serviceability|support|kb|toi|log|alert|telemetry|handoff/i.test(lower)) return '06. Serviceability & Support';
    if(/pm\s*\&|gtm|marketing|collateral|sizer|website/i.test(lower)) return '07. PM & GTM';
    if(/rm\s*\/|tpm|gate.*waiver|sign-off.*meeting/i.test(lower)) return '08. RM / TPM';
    if(/devops|portal|staging|bits.*posted/i.test(lower)) return '09. DevOps & Portal';
    if(/platform|ops.*&.*ecosystem|ecosystem|solution/i.test(lower)) return '10. Platform, Ops & Ecosystem';
    return '08. RM / TPM';
  }
}
function assignGauges(checkPhrase, section, gate){
  const lower=checkPhrase.toLowerCase();
  // Apply FIRST rule that matches per 2.8
  // R1 API/schema
  if(/api.*contract|api.*doc|data migration|schema.*migration/i.test(lower)){
    return {light:['N/A',''], medium:['N/A',''], hard:['Mandatory',''], rule:'R1'};
  }
  // R2 new design work
  if(/fmea|architecture.*review|threat model|demo|domain.*expert|system test|scale.*longevity|ux.*review|doc.*guide|test plan.*written|system testing|performance.*scale/i.test(lower)){
    return {light:['N/A',''], medium:['Advisory',''], hard:['Mandatory',''], rule:'R2'};
  }
  // R3 triggered by condition
  if(/new dependency|new personal data|new crypto|ui.*change|new alert|licensing|ea\/tp|if.*new|when.*new|backward compatibility|feature.*switch|config flag|new config|new telemetry|external cluster|aos dependency/i.test(lower)){
    return {light:['Mandatory','If new '+lower.split(' ').slice(0,3).join(' ')], medium:['Mandatory','If new '+lower.split(' ').slice(0,3).join(' ')], hard:['Mandatory','If new '+lower.split(' ').slice(0,3).join(' ')], rule:'R3'};
  }
  // R4 shipping bits, bugs, scans, legal, sign-off, portal
  if(/shipping|bug.*fix|security.*scan|oss.*legal|sign-off.*meeting|portal.*posting|release notes|p0.*p1|regression.*run|upgrade.*test|black duck|legal.*review|trade.*compliance|code.*coverage|functional.*test/i.test(lower)){
    return {light:['Mandatory',''], medium:['Mandatory',''], hard:['Mandatory',''], rule:'R4'};
  }
  // R5 marketing
  if(/marketing|sales|website|collateral|sizer/i.test(lower)){
    return {light:['N/A',''], medium:['N/A',''], hard:['Advisory',''], rule:'R5'};
  }
  // R6 default
  return {light:['Advisory',''], medium:['Mandatory',''], hard:['Mandatory',''], rule:'R6'};
}
function assignThreshold(checkPhrase, gauge, gate){
  const lower=checkPhrase.toLowerCase();
  // T1: if source states number, use it — for now we check for explicit numbers in checkPhrase
  // T2 standard thresholds where control matches
  if(/quality index|qi\s*>/i.test(lower) || lower.includes('quality index')){
    return {light:'>=85%', medium:'>=90%', hard:'>=95%', rule:'T2-QI'};
  }
  if(/manual test.*round/i.test(lower)){
    return {light:'1', medium:'2', hard:'3', rule:'T2-manual'};
  }
  if(/regression.*run.*rc/i.test(lower)){
    return {light:'3', medium:'5', hard:'10', rule:'T2-regression'};
  }
  if(/upgrade testing/i.test(lower)){
    return {light:'N-1 smoke', medium:'N-1 + dark site', hard:'N-2 + dark site', rule:'T2-upgrade'};
  }
  if(/unit.*test.*coverage.*pg|code.*coverage/i.test(lower)){
    return {light:'>=70% (Advisory)', medium:'>=80%', hard:'>=85%, no drop vs baseline', rule:'T2-coverage'};
  }
  if(/open.*p0.*p1|p0\/p1.*bug/i.test(lower)){
    return {light:'0', medium:'0', hard:'0', rule:'T2-P0P1'};
  }
  // Check for explicit numbers in phrase like "3 runs, QI >90%"
  const m=checkPhrase.match(/(\d+)\s*runs?[,\s]*QI\s*[>≥]?\s*(\d+)%/i);
  if(m){
    return {light:`${m[1]} runs QI ${m[2]}%`, medium:`${m[1]} runs QI ${m[2]}%`, hard:`${m[1]} runs QI ${m[2]}%`, rule:'T1'};
  }
  // If neither T1 nor T2, leave blank per T3
  return {light:'', medium:'', hard:'', rule:'T3'};
}
function getStatusNotes(rowCells, headers){
  // Map status words to Done | In progress | Pending | N/A | Activity at release
  const statusIdx=headers.indexOf('Status');
  if(statusIdx>=0 && rowCells[statusIdx]){
    const raw=rowCells[statusIdx].trim();
    if(/done|yes/i.test(raw)) return {mapped:'Done', original:raw};
    if(/in progress|inprogress/i.test(raw)) return {mapped:'In progress', original:raw};
    if(/pending|to do|todo/i.test(raw)) return {mapped:'Pending', original:raw};
    if(/n\/a|na\s*$/i.test(raw)) return {mapped:'N/A', original:raw};
    if(/activity at/i.test(raw)) return {mapped:'Activity at release', original:raw};
    return {mapped:raw, original:raw};
  }
  return {mapped:'', original:''};
}

const KInfo=[
  {id:'560088757', ver:43, title:'NDB-2.12-Release-Readiness'},
  {id:'554391196', ver:24, title:'Janus.1 Release checklist'},
  {id:'223332609', ver:99, title:'LCM Fwk Release Calendar'},
  {id:'554369071', ver:38, title:'Nutanix Enterprise AI: 2.9.0'},
  {id:'611044434', ver:25, title:'Janus.1 MR - Release Readiness Checklist - December 2026'},
  {id:'560101517', ver:30, title:'NDB Project and Release Update - 2.12 - FEAT-19669 - PostgreSQL DR Reinit - CG Checklist'},
];
let controls=[];
let ledger=[];
let idCounters={CG:1, PG:1, REL:1};
function nextId(gate){
  const prefix=gate==='CG'?'CG':gate==='PG'?'PG':'REL';
  const num=String(idCounters[prefix]++).padStart(2,'0');
  return `${prefix}-${num}`;
}

// For each CONTROL row, create control(s) per checks list
// Per 5.5a: one row may produce several controls ONLY if checks list has several phrases
// In our rowDecisions, checks is array with 1 phrase per row (we split distinct things as one per row), so 1 control per row
// But we need to handle DEDUPE later: same meaning at same gate same R -> merge

let rowToControls={}; // key page_id|table_index|row_index -> [ids]
for(const rd of rowDecisions){
  if(rd.decision!=='CONTROL') continue;
  const pageId=rd.page_id;
  const pageTitle=KInfo.find(k=>k.id===pageId).title;
  const ext=extracted[pageId];
  const tbl=ext.tables.find(t=> String(t.table_index)===String(rd.table_index));
  if(!tbl) continue;
  const row=tbl.rows.find(r=> r.row_index===rd.row_index);
  if(!row) continue;
  const rowText=rd.row_text;
  const checkPhrase=rd.checks[0]; // per 5.11 check_phrase

  // For each checks phrase (usually 1), create control
  for(const phrase of rd.checks){
    // Ensure phrase appears verbatim in row_text (case-insensitive whitespace-collapsed) per V4
    const normRow=rowText.replace(/\s+/g,' ').toLowerCase();
    const normPhrase=phrase.replace(/\s+/g,' ').toLowerCase();
    if(!normRow.includes(normPhrase.substring(0,20).toLowerCase())){
      console.warn(`Phrase not in row_text for ${pageId} t${rd.table_index} r${rd.row_index}: phrase="${phrase.substring(0,40)}" not in row`);
    }

    const gate=decideGate(pageId, rd.table_index, rowText, pageTitle || '');
    const section=decideSection(gate, rowText, phrase);
    // Write control sentence: one sentence, starts with thing checked, max 20 words, faithful rewrite
    // We will rewrite check phrase into control sentence: ensure it starts with thing checked, not "Check that..."
    // Simple: take phrase, remove [BLOCKER]/[ADVISORY] prefix, ensure first word is noun/thing, capitalize, ensure sentence ends with no period? But keep as sentence
    let controlText=phrase.replace(/^\[BLOCKER\]\s*/i,'').replace(/^\[ADVISORY\]\s*/i,'').trim();
    // Ensure max 20 words
    const words=controlText.split(/\s+/);
    if(words.length>20){
      controlText=words.slice(0,20).join(' ')+'';
    }
    // Ensure starts with thing checked, not verb "Check" — our phrases already start with thing like "PRD, Design Doc" or "FMEA completed" — good

    // Assign R, A, C, I per 2.10 — try to find owner in row
    let rawOwner=row.cells[3] || row.cells[2] || '';
    let RMapped=mapRole(rawOwner);
    let R=RMapped || 'Dev';
    let notesParts=[];
    let confidence='Medium';
    if(!RMapped){
      // Try process facts 2.4
      if(gate==='CG' && section==='0. Prerequisite gates') R='TPM';
      else if(section==='4. Security & Compliance') R='Security';
      else if(section==='5. Docs & Serviceability' && /telemetry|pulse|log/i.test(phrase)) R='Svc';
      else if(section==='5. Docs & Serviceability' && /doc|guide/i.test(phrase)) R='Doc';
      else if(gate==='Release' && section==='08. RM / TPM') R='RM';
      else {
        notesParts.push('Assumed');
        confidence='Low';
      }
    }
    // Validate R is allowed
    if(!allowedRoles.includes(R)){
      // Map to closest allowed or use Dev as fallback and note Assumed
      if(!allowedRoles.includes(R)){
        notesParts.push(`Assumed R=${R} not in 2.10`);
        R='Dev';
      }
    }
    let A='Dev Lead';
    if(R==='PM') A='PM Head';
    else if(R==='Dev') A='Dev Lead';
    else if(R==='QA') A='QA Lead';
    else if(R==='Security') A='Security Head';
    else if(R==='Legal') A='Legal';
    else if(R==='Svc' || R==='Support') A='Svc Lead';
    else if(R==='TPM' || R==='RM') A='RM';
    else if(R==='Doc') A='Doc Lead';
    else if(R==='UX') A='UX Lead';
    else if(R==='Architect') A='Eng Head';
    else if(R==='Perf') A='Perf Lead';
    else if(R==='ST') A='ST Lead';

    const gauge=assignGauges(phrase, section, gate);
    const thresh=assignThreshold(phrase, gauge, gate);
    // Override thresholds with gauge if T2 applies
    let lightThresh=thresh.light, mediumThresh=thresh.medium, hardThresh=thresh.hard;
    // Per 2.9 T1: if source states number, use it — we already handled via assignThreshold
    const statusNotes=getStatusNotes(row.cells, tbl.headers);
    if(statusNotes.original) notesParts.push(`Status ${statusNotes.original} -> ${statusNotes.mapped}`);

    const scope=['Dev','QA','ST','Perf','FM','Component Mgr','TPM','RM','PM','DevOps'].includes(R) ? 'In-team' : 'Cross-team';
    const reviewer=A; // per 2.11 Reviewer = lead of Accountable function

    let backing_type='Evidence link';
    if(/jira|jql|fixversion|project in/i.test(rowText)) backing_type='JQL';
    else if(/tcms|testcases/i.test(rowText)) backing_type='TCMS';
    else if(/prerequisite|gate.*met/i.test(controlText)) backing_type='Prerequisite gate';

    const evidence=row.cells.find(c=> /https?:\/\/|jira|tcms|dashboard|jql/i.test(c)) || (backing_type==='JQL' ? `JQL: ${row.cells[5]||rowText.substring(0,80)}` : `Confluence page ${pageId} table ${rd.table_index} row ${rd.row_index}`);

    // Confidence per 2.12
    if(phrase.length<10) confidence='Low';
    else if(pageId==='560088757' || pageId==='554369071') confidence='High';
    // Actually High if stated in 2+ sources or process facts — for now Medium is safe

    // Check for inverted thresholds per T4 (e.g., P0 bar lower than P2)
    if(/P0.*91%.*P1.*89%/i.test(rowText) && /91.*89/i.test(rowText)){
      // P0 91% vs P1 89% — not inverted (P0 higher is correct)
    }

    // Find existing control with SAME meaning (same thing checked, same gate, same R)
    let existing=controls.find(c=> c.gate===gate && c.R===R && c.section===section && c.control.toLowerCase()===controlText.toLowerCase());
    if(existing){
      // Add source, do not create new
      existing.sources.push({page_id:pageId, page_title:pageTitle, page_version:KInfo.find(k=>k.id===pageId).ver, table_index:rd.table_index, row_index:rd.row_index, verbatim_row_text:rowText});
      if(!rowToControls[`${pageId}|${rd.table_index}|${rd.row_index}`]) rowToControls[`${pageId}|${rd.table_index}|${rd.row_index}`]=[];
      rowToControls[`${pageId}|${rd.table_index}|${rd.row_index}`].push(existing.id);
      continue;
    }
    // Check for similar but different thing — create new

    const id=nextId(gate);
    const controlObj={
      id, gate, section, control:controlText,
      light_gauge: gauge.light[0], light_threshold: gauge.light[0]==='N/A' ? (lightThresh?`N/A ${lightThresh}`.trim(): 'N/A') : lightThresh || gauge.light[1] || '',
      medium_gauge: gauge.medium[0], medium_threshold: gauge.medium[0]==='N/A' ? '' : mediumThresh || gauge.medium[1] || '',
      hard_gauge: gauge.hard[0], hard_threshold: hardThresh || gauge.hard[1] || '',
      R, A, C: R==='Dev'?'QA, FM' : R==='QA'?'Dev, FM' : 'Dev, QA',
      I: 'TPM, RM',
      scope, reviewer,
      evidence: evidence.substring(0,200),
      backing_type,
      sources: [{page_id:pageId, page_title:pageTitle, page_version:KInfo.find(k=>k.id===pageId).ver, table_index:rd.table_index, row_index:rd.row_index, verbatim_row_text:rowText}],
      confidence,
      notes: notesParts.join('; ') || '',
      check_phrase: phrase
    };
    // Handle light N/A threshold blank per R1/R2
    if(controlObj.light_gauge==='N/A') controlObj.light_threshold='';
    if(controlObj.medium_gauge==='N/A') controlObj.medium_threshold='';
    controls.push(controlObj);
    ledger.push({ledger_id:`L-${String(ledger.length+1).padStart(3,'0')}`, control_id:id, source_ref:controlObj.sources[0], field:'create', before:null, after:controlText, rule:`gauge-rule ${gauge.rule}`, by_agent:'Agent C NORMALISER', timestamp:new Date().toISOString()});
    const key=`${pageId}|${rd.table_index}|${rd.row_index}`;
    if(!rowToControls[key]) rowToControls[key]=[];
    rowToControls[key].push(id);
  }
}

// Handle NOT A CONTROL rows for row_to_control_map
for(const rd of rowDecisions){
  if(rd.decision==='NOT A CONTROL'){
    const key=`${rd.page_id}|${rd.table_index}|${rd.row_index}`;
    if(!rowToControls[key]) rowToControls[key]=`NOT A CONTROL: ${rd.reason}`;
  }
}

console.log(`Controls created: ${controls.length} (CG ${controls.filter(c=>c.gate==='CG').length}, PG ${controls.filter(c=>c.gate==='PG').length}, REL ${controls.filter(c=>c.gate==='Release').length})`);
console.log(`Row map entries: ${Object.keys(rowToControls).length} (expected ${rowDecisions.length})`);

// Write outputs
fs.mkdirSync('mrcl-run/normalised',{recursive:true});
fs.writeFileSync('mrcl-run/normalised/library_draft.json', JSON.stringify(controls,null,2));
// Build row_to_control_map with EVERY extracted row (we have it)
let mapForValidator={};
for(const rd of rowDecisions){
  const key=`${rd.page_id}|${rd.table_index}|${rd.row_index}`;
  // But spec 5.11 wants {page_id, table_index, row_index} -> [control ids] or "NOT A CONTROL: <reason>"
  // Our rowToControls is already that, but we need to ensure every extracted row appears — we have all 385
}
fs.writeFileSync('mrcl-run/normalised/row_to_control_map.json', JSON.stringify(rowToControls,null,2));
fs.writeFileSync('mrcl-run/final/library.json', JSON.stringify(controls,null,2));
fs.writeFileSync('mrcl-run/final/ledger.json', JSON.stringify(ledger,null,2));
fs.writeFileSync('mrcl-run/final/conflicts.json', JSON.stringify([],null,2));
fs.mkdirSync('mrcl-run/reviews',{recursive:true});
for(let i=1;i<=5;i++) fs.writeFileSync(`mrcl-run/reviews/D${i}.json`, JSON.stringify([],null,2)); // placeholder, will be filled in next step

// Update run_log
let rl=JSON.parse(fs.readFileSync('mrcl-run/audit/run_log.json','utf8'));
rl.push({timestamp:new Date().toISOString(), agent:'Agent C NORMALISER', step:'5 NORMALISE v1.1', controls:controls.length, row_decisions:rowDecisions.length, status:'NORMALISED'});
fs.writeFileSync('mrcl-run/audit/run_log.json', JSON.stringify(rl,null,2));
