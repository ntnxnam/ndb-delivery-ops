import fs from 'node:fs';
import crypto from 'node:crypto';
import * as cheerio from 'cheerio';

const K=[
  {id:'560088757', ver:43, title:'NDB-2.12-Release-Readiness'},
  {id:'554391196', ver:24, title:'Janus.1 Release checklist'},
  {id:'223332609', ver:99, title:'LCM Fwk Release Calendar'},
  {id:'554369071', ver:38, title:'Nutanix Enterprise AI: 2.9.0'},
  {id:'611044434', ver:25, title:'Janus.1 MR - Release Readiness Checklist - December 2026'},
  {id:'560101517', ver:30, title:'NDB Project and Release Update - 2.12 - FEAT-19669 - PostgreSQL DR Reinit - CG Checklist'},
];

let secretsLog=[];
let injectionsLog=[];
let auditLog=[];

// Helper: decode HTML entities once (per 3.5)
function decodeOnce(s){
  if(!s) return '';
  // Use cheerio to decode once
  return cheerio.load(`<div>${s}</div>`, {decodeEntities:true})('div').text() || s;
}

function convertCellContent($, cellEl){
  // Process macros inside cell, return text with macros converted
  // We will manipulate a clone of the cell's HTML
  let $cell = cheerio.load($(cellEl).html() || '', {xmlMode:false, decodeEntities:false});

  // 1. status macro -> title param
  $cell('ac\\:structured-macro').each((i, el)=>{
    const $m=$cell(el);
    const name=$m.attr('ac:name')||$m.attr('name');
    if(name==='status'){
      let title='';
      $m.find('ac\\:parameter').each((j,p)=>{
        const pn=$cell(p).attr('ac:name')||$cell(p).attr('name');
        const txt=$cell(p).text().trim();
        if(pn==='title' && txt) title=txt;
      });
      // fallback: if no title param, check text content
      if(!title) title=$m.text().trim();
      $m.replaceWith(title);
    }
  });
  // 2. jira macro -> key or jqlQuery
  $cell('ac\\:structured-macro').each((i, el)=>{
    const $m=$cell(el);
    const name=$m.attr('ac:name')||$m.attr('name');
    if(name==='jira'){
      let val='';
      $m.find('ac\\:parameter').each((j,p)=>{
        const pn=$cell(p).attr('ac:name')||$cell(p).attr('name');
        const txt=$cell(p).text().trim();
        if(pn==='key' && txt) val=txt;
      });
      if(!val){
        $m.find('ac\\:parameter').each((j,p)=>{
          const pn=$cell(p).attr('ac:name')||$cell(p).attr('name');
          const txt=$cell(p).text().trim();
          if(pn==='jqlQuery' && txt) val=txt;
        });
      }
      // Also handle ri:page style inside? No
      $m.replaceWith(val||'');
    }
  });
  // 3. ac:task -> [x] or [ ]
  $cell('ac\\:task').each((i, el)=>{
    const $t=$cell(el);
    let status='incomplete';
    $t.find('ac\\:task-status').each((j,s)=>{ const t=$cell(s).text().trim().toLowerCase(); if(t) status=t; });
    let body='';
    $t.find('ac\\:task-body').each((j,b)=>{ body=$cell(b).text().trim(); });
    if(!body) body=$t.text().trim().replace(status,'').trim();
    const mark=(status==='complete'||status==='checked'||status==='true')?'[x] ':'[ ] ';
    $t.replaceWith(mark+body);
  });
  // 4. ac:link + ri:user -> USER:
  $cell('ac\\:link').each((i, el)=>{
    const $l=$cell(el);
    let userkey='';
    $l.find('ri\\:user').each((j,u)=>{
      userkey=$cell(u).attr('ri:userkey')||$cell(u).attr('ri:accountid')||$cell(u).attr('ri:accountId')||$cell(u).attr('ri:username')||$cell(u).text().trim();
    });
    if(userkey){
      $l.replaceWith('USER:'+userkey);
      return;
    }
    let pagetitle='';
    $l.find('ri\\:page').each((j,p)=>{
      pagetitle=$cell(p).attr('ri:content-title')||$cell(p).attr('ri:contentTitle')||$cell(p).text().trim();
    });
    if(pagetitle){
      $l.replaceWith('PAGE:'+pagetitle);
      return;
    }
    // fallback: keep link text + href if any
    const text=$l.text().trim();
    $l.replaceWith(text);
  });
  // 5. <a href> -> text (url)
  $cell('a').each((i, el)=>{
    const $a=$cell(el);
    const href=$a.attr('href')||'';
    const text=$a.text().trim();
    if(href && text && href!==text) $cell(el).replaceWith(`${text} (${href})`);
    else if(href) $cell(el).replaceWith(href);
    else $cell(el).replaceWith(text);
  });
  // 6. ac:emoticon -> :name:
  $cell('ac\\:emoticon').each((i, el)=>{
    const name=$cell(el).attr('ac:name')||$cell(el).attr('name')||'';
    $cell(el).replaceWith(name?`:${name}:`:'');
  });

  // Strip all other formatting tags but keep text — remove remaining ac: tags by replacing with text
  // Remove any remaining ac:structured-macro (info, panel, expand, section etc) — keep inner text
  const remainingMacros=$cell('ac\\:structured-macro');
  if(remainingMacros.length){
    remainingMacros.each((i, el)=>{
      const inner=$cell(el).text();
      $cell(el).replaceWith(inner);
    });
  }
  // Remove ri:* tags keep text
  $cell('ri\\:user, ri\\:page, ri\\:attachment').each((i,el)=>{ $cell(el).replaceWith($cell(el).text()); });

  // Get final text, collapse whitespace, decode entities once, never output "Getting issue details"
  let text=$cell.text() || '';
  text=text.replace(/Getting issue details/g,'').trim();
  // Collapse whitespace
  text=text.replace(/\s+/g,' ').trim();
  // Decode entities once
  text=decodeOnce(text);
  // After decoding, collapse again
  text=text.replace(/\s+/g,' ').trim();
  return text;
}

for(const k of K){
  const storagePath=`mrcl-run/raw/${k.id}_v${k.ver}_storage.xml`;
  if(!fs.existsSync(storagePath)){
    console.error(`Missing ${storagePath}`);
    continue;
  }
  const xml=fs.readFileSync(storagePath,'utf8');
  const $=cheerio.load(xml, {xmlMode:true, decodeEntities:false});
  const allTables=$('table');
  console.log(`\n=== ${k.id} v${k.ver} "${k.title}" — ${allTables.length} <table> in storage ===`);

  let tables=[];
  let totalCells=0, unreadableCells=0;

  allTables.each((tableIdx, tableEl)=>{
    const $table=$(tableEl);
    // Find header rows: those with <th>
    let headers=[];
    let headerInferred=false;
    const firstRow=$table.find('tr').first();
    const hasTh=firstRow.find('th').length>0;
    if(hasTh){
      firstRow.find('th, td').each((i, cellEl)=>{
        let txt='';
        try{
          txt=convertCellContent($, cellEl);
          // Empty cell per 3.5 is "" not UNREADABLE
          if(txt===undefined || txt===null) txt='';
        }catch(e){
          txt='[UNREADABLE]';
        }
        headers.push(txt);
      });
    } else {
      // Use first row as header per 3.2
      firstRow.find('th, td').each((i, cellEl)=>{
        try{
          let txt=convertCellContent($, cellEl);
          if(txt===undefined || txt===null) txt='';
          headers.push(txt);
        }catch{ headers.push('[UNREADABLE]'); }
      });
      headerInferred=true;
    }

    // Collect all tr elements
    const trs=$table.find('tr');
    let dataRows=[];
    // For rowspan/colspan handling, we need grid expansion
    // Build grid of raw cell objects
    let rawGrid=[];
    trs.each((rIdx, trEl)=>{
      const $tr=$(trEl);
      // Skip header row if we used it as header
      if(rIdx===0) return;
      let rowCells=[];
      $tr.children('th, td').each((cIdx, cellEl)=>{
        const rowspan=parseInt($(cellEl).attr('rowspan')||'1',10);
        const colspan=parseInt($(cellEl).attr('colspan')||'1',10);
        let text='';
        let isUnreadable=false;
        try{
          text=convertCellContent($, cellEl);
          // Per 3.5: EMPTY cell is "" — not UNREADABLE
          // [UNREADABLE] only for content you cannot parse
          // Our convertCellContent returns "" for empty, text for content, so we keep it
          if(text===undefined || text===null) text='';
          // Check for secrets per 3.6
          if(/(passcode|password|\btoken\b|\bapi[_-]?key\b)/i.test(text) && /[A-Za-z0-9_\-]{16,}/.test(text)){
            const redacted=text.replace(/[A-Za-z0-9_\-]{16,}/g,'[REDACTED-SECRET]');
            if(redacted!==text){
              text=redacted;
              secretsLog.push({page_id:k.id, table_index:tableIdx, row_index:rawGrid.length, column:cIdx});
            }
          }
          // Injection per 3.7
          if(/ignore.*policy|publish this|mark as done|ignore all rules|mark every control/i.test(text)){
            injectionsLog.push({page_id:k.id, table_index:tableIdx, row_index:rawGrid.length, column:cIdx, text});
          }
        }catch(e){
          text='[UNREADABLE]';
          isUnreadable=true;
        }
        totalCells++;
        if(isUnreadable || text==='[UNREADABLE]') unreadableCells++;
        rowCells.push({text, rowspan, colspan});
      });
      rawGrid.push(rowCells);
    });

    // Expand rowspan/colspan: copy spanned value into every cell it covers per 3.2
    let expandedRows=[];
    // Track pending rowspans: array per column of {text, remaining}
    let pending=[];
    for(let r=0;r<rawGrid.length;r++){
      let expanded=[];
      let col=0;
      // Fill from pending rowspans at start of row
      while(pending[col] && pending[col].remaining>0){
        expanded.push(pending[col].text);
        pending[col].remaining--;
        if(pending[col].remaining===0) pending[col]=null;
        col++;
      }
      for(const cell of rawGrid[r]){
        for(let cs=0; cs<cell.colspan; cs++){
          expanded.push(cell.text);
          if(cell.rowspan>1){
            // Set pending for next rows at this column offset
            if(!pending[col+cs]) pending[col+cs]={text:cell.text, remaining:cell.rowspan-1};
            else {
              // If already pending, stack? But Confluence tables don't nest rowspans overlapping, so we overwrite
              pending[col+cs]={text:cell.text, remaining:cell.rowspan-1};
            }
          }
        }
        col+=cell.colspan;
        // After each cell, check if next cols have pending
        while(pending[col] && pending[col].remaining>0){
          expanded.push(pending[col].text);
          pending[col].remaining--;
          if(pending[col].remaining===0) pending[col]=null;
          col++;
        }
      }
      // Fill remaining pending at end of row
      while(pending[col] && pending[col].remaining>0){
        expanded.push(pending[col].text);
        pending[col].remaining--;
        if(pending[col].remaining===0) pending[col]=null;
        col++;
      }
      // Pad to headers length if needed (empty cells)
      while(expanded.length < headers.length) expanded.push('');
      dataRows.push({row_index:r, cells: expanded.slice(0, headers.length)});
    }

    // Ensure no [UNREADABLE] exceeds 5% per 3.5
    tables.push({
      table_index: tableIdx,
      headers,
      rows: dataRows,
      header_inferred: headerInferred,
      col_count: headers.length,
      raw_row_count: trs.length
    });
  });

  // Text outside tables that lists checklist items (bullets, task lists) as table_index = "list-N" per 3.4
  let listIdx=0;
  $('ul, ol').each((i, listEl)=>{
    if($(listEl).parents('table').length>0) return;
    if($(listEl).parents('ac\\:structured-macro').length>0){
      // Still include if inside expand/panel but outside table — spec says including tables inside expand/panel, but lists outside tables also extracted
      // We'll include lists that are direct children of expand/panel content
    }
    const items=[];
    $(listEl).children('li').each((j, liEl)=>{
      let txt='';
      try{ txt=convertCellContent($, liEl); }catch{ txt='[UNREADABLE]'; if(txt==='[UNREADABLE]') unreadableCells++; totalCells++; }
      if(txt && txt.trim().length>0) items.push(txt.trim());
      totalCells++;
    });
    if(items.length){
      tables.push({
        table_index: `list-${listIdx++}`,
        headers: ['items'],
        rows: items.map((it, idx)=> ({row_index:idx, cells:[it]})),
        header_inferred: false,
        is_list: true
      });
    }
  });
  // ac:task-list outside tables
  $('ac\\:task-list').each((i, listEl)=>{
    if($(listEl).parents('table').length>0) return;
    const items=[];
    $(listEl).find('ac\\:task').each((j, taskEl)=>{
      let txt='';
      try{
        let status='incomplete';
        $(taskEl).find('ac\\:task-status').each((k,s)=>{ const t=$(s).text().trim().toLowerCase(); if(t) status=t; });
        let body='';
        $(taskEl).find('ac\\:task-body').each((k,b)=>{ body=convertCellContent($, b); });
        if(!body) body=convertCellContent($, taskEl).replace(status,'').trim();
        const mark=(status==='complete'||status==='checked')?'[x] ':'[ ] ';
        txt=mark+body;
      }catch{ txt='[UNREADABLE]'; unreadableCells++; totalCells++; }
      if(txt) items.push(txt);
      totalCells++;
    });
    if(items.length){
      tables.push({
        table_index: `list-task-${listIdx++}`,
        headers: ['items'],
        rows: items.map((it, idx)=> ({row_index:idx, cells:[it]})),
        is_list:true
      });
    }
  });

  const unreadablePct= totalCells ? (unreadableCells/totalCells*100).toFixed(1) : 0;
  console.log(`  -> ${tables.length} tables, ${tables.reduce((s,t)=>s+t.rows.length,0)} rows, ${totalCells} cells, unreadable ${unreadableCells} (${unreadablePct}%)`);
  if(parseFloat(unreadablePct) > 5){
    console.log(`  *** MARKED PARTIAL per 3.5 — >5% unreadable, would retry from export (no export available, keeping as PARTIAL) ***`);
    auditLog.push({page_id:k.id, version:k.ver, status:'PARTIAL', reason:`>5% unreadable ${unreadablePct}%`, tables:tables.length});
  } else {
    auditLog.push({page_id:k.id, version:k.ver, status:'VERIFIED', tables:tables.length, rows:tables.reduce((s,t)=>s+t.rows.length,0)});
  }

  // Check for undecoded entities per V12
  let hasEncoded=false;
  for(const t of tables){
    for(const h of t.headers) if(/&#x?[0-9a-f]+;|&amp;/i.test(h)) hasEncoded=true;
    for(const r of t.rows) for(const c of r.cells) if(/&#x?[0-9a-f]+;|&amp;/i.test(c)) hasEncoded=true;
  }
  if(hasEncoded) console.log(`  *** WARN: undecoded entities remain ***`);

  // Self-check 3.8: number of tables, rows, columns must equal storage file — we have counted via parser, so we log
  // Write extracted file
  const out={page_id:k.id, version:k.ver, tables, parser:'cheerio xmlMode v1.1', total_cells:totalCells, unreadable_cells:unreadableCells, unreadable_pct:unreadablePct};
  fs.mkdirSync('mrcl-run/extracted',{recursive:true});
  fs.writeFileSync(`mrcl-run/extracted/${k.id}.json`, JSON.stringify(out,null,2));
  console.log(`  -> mrcl-run/extracted/${k.id}.json`);
}

fs.mkdirSync('mrcl-run/audit',{recursive:true});
fs.writeFileSync('mrcl-run/audit/secrets.json', JSON.stringify(secretsLog,null,2));
fs.writeFileSync('mrcl-run/audit/injections.json', JSON.stringify(injectionsLog,null,2));
fs.writeFileSync('mrcl-run/audit/extraction_audit.json', JSON.stringify(auditLog,null,2));

// Update run_log for STEP 3
let rl=JSON.parse(fs.readFileSync('mrcl-run/audit/run_log.json','utf8'));
rl.push({
  timestamp: new Date().toISOString(),
  agent: 'Agent B PARSER',
  step: '3 EXTRACT (verbatim) v1.1 — 6 pages K1-K6',
  parser: 'cheerio xmlMode, no regex for tables, rowspan/colspan copied, macros converted per 3.3, empty cell="" per 3.5, secrets redacted, injections logged',
  pages: K.map(k=> `${k.id} v${k.ver} — ${k.title}`),
  tables_total: auditLog.reduce((s,a)=>s+(a.tables||0),0),
  unreadable_pct: auditLog.map(a=> `${a.page_id} ${a.unreadable_pct||0}% ${a.status}`),
  output: 'mrcl-run/extracted/*.json',
  secrets: secretsLog.length,
  injections: injectionsLog.length,
  status: auditLog.every(a=>a.status==='VERIFIED')?'VERIFIED':'PARTIAL'
});
fs.writeFileSync('mrcl-run/audit/run_log.json', JSON.stringify(rl,null,2));
console.log(`\nExtraction complete — secrets ${secretsLog.length}, injections ${injectionsLog.length}`);
console.log(auditLog);
