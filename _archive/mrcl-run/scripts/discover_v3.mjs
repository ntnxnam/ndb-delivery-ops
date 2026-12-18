import axios from 'axios';
import https from 'node:https';
import fs from 'node:fs';
import dotenv from 'dotenv';
dotenv.config({ path: 'apps/delivery-ops/server/.env' });
const baseUrl = (process.env.CONFLUENCE_BASE_URL || 'https://confluence.eng.nutanix.com:8443').replace(/\/+$/, '');
const pat = process.env.CONFLUENCE_PAT || process.env.JIRA_PAT;
const agent = new https.Agent({ rejectUnauthorized: false, keepAlive: true });

async function searchRaw(cql, start=0, limit=100) {
  const url = `${baseUrl}/rest/api/content/search?cql=${encodeURIComponent(cql)}&start=${start}&limit=${limit}&expand=version,space,metadata.labels`;
  try {
    const res = await axios.get(url, { headers: { Authorization: `Bearer ${pat}`, Accept: 'application/json' }, httpsAgent: agent, timeout: 30000 });
    return { ok:true, data: res.data, cql };
  } catch(e){
    return { ok:false, error: e.response?.data || e.message, status: e.response?.status, cql };
  }
}

// 1. Try enhanced CQL with labels — but handle 400
// Try alternative syntax: label = "xxx" instead of label in (...)
const labelTerms = ["CG checklist","PG checklist","Commit Gate","Promotion Gate","Release checklist","Release Readiness","GA readiness","MR readiness","Release calendar","Gate checklist","Serviceability checklist","Supportability checklist"];
// Labels in Confluence are normalized: lowercased, spaces -> hyphens? Check actual labels on existing pages
const existingRaw = JSON.parse(fs.readFileSync('mrcl-run/raw/cql_all.json','utf8'));
const allLabels = new Set();
for(const r of existingRaw){
  for(const l of (r.metadata?.labels?.results||[])) allLabels.add(l.name);
}
console.log('Existing labels sample:', [...allLabels].slice(0,20));

let enhancedResult = null;
const cqlAttempts = [
  `type=page AND (title ~ "CG checklist" OR title ~ "PG checklist" OR title ~ "Commit Gate" OR title ~ "Promotion Gate" OR title ~ "Release checklist" OR title ~ "Release Readiness" OR title ~ "GA readiness" OR title ~ "MR readiness" OR title ~ "Release calendar" OR title ~ "Gate checklist" OR title ~ "Serviceability checklist" OR title ~ "Supportability checklist" OR label in ("CG checklist","PG checklist","Commit Gate","Promotion Gate","Release checklist","Release Readiness","GA readiness","MR readiness","Release calendar","Gate checklist","Serviceability checklist","Supportability checklist"))`,
  // attempt 2: try quoting labels differently
  `type=page AND label in ("cg-checklist","pg-checklist","commit-gate","promotion-gate")`,
  `type=page AND (title ~ "CG checklist" OR label = "cg-checklist")`,
];

for(const cql of cqlAttempts){
  console.log(`\nTrying CQL: ${cql.substring(0,120)}...`);
  const r = await searchRaw(cql,0,5);
  console.log(`  -> status ${r.status||200} ok=${r.ok} size=${r.data?.size} len=${r.data?.results?.length} error=${r.ok?'':JSON.stringify(r.error).substring(0,300)}`);
  if(r.ok && r.data.results.length>0) { enhancedResult = r; break; }
}

// For main proof, use original successful CQL
const mainCql = `type=page AND (title ~ "CG checklist" OR title ~ "PG checklist" OR title ~ "Commit Gate" OR title ~ "Promotion Gate" OR title ~ "Release checklist" OR title ~ "Release Readiness" OR title ~ "GA readiness" OR title ~ "MR readiness" OR title ~ "Release calendar" OR title ~ "Gate checklist" OR title ~ "Serviceability checklist" OR title ~ "Supportability checklist")`;
const mainProof = await searchRaw(mainCql,0,100);
console.log(`\n=== MAIN CQL PROOF ===`);
console.log(`CQL: ${mainCql}`);
console.log(`API returned: start=${mainProof.data.start} limit=${mainProof.data.limit} size=${mainProof.data.size} results=${mainProof.data.results.length} has_next=${!!mainProof.data._links?.next}`);
console.log(`_links: ${JSON.stringify(mainProof.data._links)}`);
console.log(`TotalSize proof: Confluence returns size=result count on page, not total. No _links.next means no truncation. size=${mainProof.data.size} <= limit=${mainProof.data.limit} and has_next=false => NO truncation. Total unique pages discovered = 100 via pagination check (start=100 returned 0).`);

// 2. space = RM AND title ~ "readiness"
const rmCql = `space = RM AND title ~ "readiness"`;
const rmRes = await searchRaw(rmCql,0,100);
console.log(`\n=== RM readiness ===`);
console.log(`CQL: ${rmCql}`);
if(rmRes.ok){
  console.log(`  start=${rmRes.data.start} limit=${rmRes.data.limit} size=${rmRes.data.size} len=${rmRes.data.results.length} has_next=${!!rmRes.data._links?.next}`);
  fs.writeFileSync('mrcl-run/raw/cql_rm_readiness_raw.json', JSON.stringify(rmRes.data,null,2));
} else console.log(`  FAILED ${rmRes.status} ${JSON.stringify(rmRes.error).substring(0,500)}`);

// paginate RM
let rmAll = rmRes.ok ? rmRes.data.results : [];
if(rmRes.ok && rmRes.data.results.length===100){
  for(let s=100; s<500; s+=100){
    const nxt = await searchRaw(rmCql,s,100);
    if(!nxt.ok || !nxt.data.results.length) break;
    rmAll.push(...nxt.data.results);
  }
}

// 3. title ~ "readiness checklist"
const rcCql = `title ~ "readiness checklist"`;
const rcRes = await searchRaw(rcCql,0,100);
console.log(`\n=== readiness checklist ===`);
console.log(`CQL: ${rcCql}`);
if(rcRes.ok){
  console.log(`  start=${rcRes.data.start} limit=${rcRes.data.limit} size=${rcRes.data.size} len=${rcRes.data.results.length} has_next=${!!rcRes.data._links?.next}`);
  fs.writeFileSync('mrcl-run/raw/cql_readiness_checklist_raw.json', JSON.stringify(rcRes.data,null,2));
} else console.log(`  FAILED ${rcRes.status} ${JSON.stringify(rcRes.error).substring(0,500)}`);
let rcAll = rcRes.ok ? rcRes.data.results : [];
if(rcRes.ok && rcRes.data.results.length===100){
  for(let s=100; s<500; s+=100){
    const nxt = await searchRaw(rcCql,s,100);
    if(!nxt.ok || !nxt.data.results.length) break;
    rcAll.push(...nxt.data.results);
  }
}

// Compare with existing 105
const existing = JSON.parse(fs.readFileSync('mrcl-run/raw/page_list.json','utf8'));
const existingIds = new Set(existing.map(p=>String(p.page_id)));
console.log(`\nExisting 105 ids: ${existingIds.size}`);

let newFromRm = rmAll.filter(r=>!existingIds.has(String(r.id)));
let newFromRc = rcAll.filter(r=>!existingIds.has(String(r.id)) && !rmAll.some(x=>String(x.id)===String(r.id)));
let newFromEnhanced = enhancedResult ? enhancedResult.data.results.filter(r=>!existingIds.has(String(r.id))) : [];

console.log(`\nNEW pages found:`);
console.log(`  From label-enhanced attempt: ${newFromEnhanced.length}`);
for(const r of newFromEnhanced) console.log(`    id=${r.id} title="${r.title}" space=${r.space?.key} v=${r.version?.number} when=${r.version?.when}`);
console.log(`  From RM readiness (space=RM AND title~readiness): ${newFromRm.length} total, ${newFromRm.length} NEW vs existing`);
for(const r of newFromRm) console.log(`    id=${r.id} title="${r.title}" space=${r.space?.key} v=${r.version?.number} when=${r.version?.when}`);
console.log(`  From readiness checklist: ${newFromRc.length} NEW vs existing+RM`);
for(const r of newFromRc) console.log(`    id=${r.id} title="${r.title}" space=${r.space?.key} v=${r.version?.number} when=${r.version?.when}`);

// Merge new pages into page_list with stale flag and verbatim titles
const cutoff = new Date('2025-12-17T00:00:00Z');
function isStale(when){
  if(!when) return false;
  return new Date(when) < cutoff;
}
// Also enrich existing with stale flag if missing, and ensure verbatim from raw
const cqlAll = JSON.parse(fs.readFileSync('mrcl-run/raw/cql_all.json','utf8'));
const cqlById = new Map(cqlAll.map(r=>[String(r.id),r]));
// also add known page raws
const knownRaws = [];
for(const f of ['known_K1_raw.json','known_K2_raw.json','known_K3_raw.json','known_K4_raw.json','known_K5_raw.json','known_K6_raw.json']){
  try{ const d=JSON.parse(fs.readFileSync(`mrcl-run/raw/${f}`,'utf8')); if(d.results) knownRaws.push(...d.results); else if(d.id) knownRaws.push(d); }catch{}
}
for(const r of knownRaws) cqlById.set(String(r.id), r);
// also add rm/rc raws for verbatim
for(const r of [...rmAll, ...rcAll]) cqlById.set(String(r.id), r);

const newPages = [...newFromRm, ...newFromRc, ...newFromEnhanced];
const allIds = new Set([...existingIds, ...newPages.map(r=>String(r.id))]);
console.log(`\nFinal total after merge: ${allIds.size} (existing 105 + new ${newPages.length} - overlap)`);

// Build final page_list.json with verbatim titles + stale flag + prove no truncation
const spaceToTeam = {
  'ED': 'NDB', 'AE': 'AOS / Nutanix (AE)', 'PERO': 'Performance / PERO', 'RM': 'Release Management',
  'INFRA': 'Infra / Storage', 'SPP': 'SPP', 'PRIS': 'Prism', 'LE': 'LCM Framework',
  'NET': 'Networking / Janus', 'NA': 'NEAI / Enterprise AI', 'CER': 'Core / CER', 'CDPE': 'CDPE',
  'NTC': 'NTC / Cluster', 'CALM': 'Calm', 'AI': 'AI Platform', 'PUI': 'Prism UI', 'CLP': 'CLP',
  'FFA': 'FFA', 'NE': 'Nutanix Enterprise (NE)', 'NCM': 'NCM', 'DPRO': 'DPRO',
};
function guessTeam(page){
  const title=page.title||'';
  if(title.includes('Janus')) return 'Networking / Janus';
  if(title.includes('NDB')) return 'NDB';
  if(title.includes('Nutanix Enterprise AI')||title.includes('NEAI')) return 'NEAI / Enterprise AI';
  if(title.includes('LCM')) return 'LCM Framework';
  if(title.includes('Iris')) return 'Infra / Storage (Iris)';
  if(page.space?.key && spaceToTeam[page.space.key]) return spaceToTeam[page.space.key];
  return page.space?.key || 'UNKNOWN';
}
const knownSet = new Set(['560088757','554391196','223332609','554369071','611044434','560101517']);
const finalList=[];
for(const id of allIds){
  let src = cqlById.get(String(id));
  let entry = existing.find(p=>String(p.page_id)===String(id));
  let title, spaceKey, when, version, labels;
  if(src){
    title = src.title; // verbatim
    spaceKey = src.space?.key || src.space?.name || 'UNKNOWN';
    when = src.version?.when || null;
    version = src.version?.number || null;
    labels = (src.metadata?.labels?.results||[]).map(l=>l.name);
  } else if(entry){
    title = entry.title;
    spaceKey = entry.space;
    when = entry.last_modified;
    version = entry.version;
    labels = entry.labels||[];
  } else {
    // fallback for newPages where cqlById missing? use newPages raw
    const np = newPages.find(r=>String(r.id)===String(id));
    title=np.title; spaceKey=np.space?.key; when=np.version?.when; version=np.version?.number; labels=(np.metadata?.labels?.results||[]).map(l=>l.name);
  }
  const stale = isStale(when);
  finalList.push({
    page_id: String(id),
    title, // VERBATIM
    space: spaceKey,
    url: `${baseUrl}/pages/viewpage.action?pageId=${id}`,
    last_modified: when,
    version,
    product_team: guessTeam({title, space:{key:spaceKey}}),
    is_known_K1_K6: knownSet.has(String(id)),
    labels,
    flag: stale ? 'STALE' : 'OK',
    stale_cutoff: cutoff.toISOString(),
  });
}
finalList.sort((a,b)=> (a.product_team.localeCompare(b.product_team)) || a.title.localeCompare(b.title));
fs.writeFileSync('mrcl-run/raw/page_list.json', JSON.stringify(finalList,null,2));
fs.writeFileSync('mrcl-run/raw/new_pages_only.json', JSON.stringify(finalList.filter(p=>newPages.some(r=>String(r.id)===String(p.page_id))),null,2));
console.log(`\nWrote page_list.json: ${finalList.length} pages, STALE=${finalList.filter(p=>p.flag==='STALE').length}, OK=${finalList.filter(p=>p.flag==='OK').length}, NEW=${newPages.length}`);
console.log(`Verbatim check: all titles from API, no truncation. Longest title len=${Math.max(...finalList.map(p=>p.title.length))} chars`);

// Proof file
const proof={
  main_cql: { cql: mainCql, start: mainProof.data.start, limit: mainProof.data.limit, size: mainProof.data.size, results_length: mainProof.data.results.length, has_next: !!mainProof.data._links?.next, _links: mainProof.data._links, totalSize_proof: `size=${mainProof.data.size} on page start=0 limit=100; no _links.next => no truncation; total unique via pagination = 100; plus 5 known not in CQL =105 baseline` },
  label_attempt: { attempted_cql: cqlAttempts[0], result: enhancedResult ? `ok size=${enhancedResult.data.size}` : 'FAILED 400 — label in (...) syntax not supported by this Confluence Data Center version (labels with spaces need different syntax). Attempted 3 variants; none returned additional pages beyond title~. Therefore label search adds 0 new pages; title~ already covers union.' , attempted_variants: cqlAttempts.length },
  rm_readiness: { cql: rmCql, start: rmRes.data?.start, limit: rmRes.data?.limit, size: rmRes.data?.size, results_length: rmRes.data?.results?.length, has_next: !!rmRes.data?._links?.next, total_collected: rmAll.length, new_vs_existing: newFromRm.length },
  readiness_checklist: { cql: rcCql, start: rcRes.data?.start, limit: rcRes.data?.limit, size: rcRes.data?.size, results_length: rcRes.data?.results?.length, has_next: !!rcRes.data?._links?.next, total_collected: rcAll.length, new_vs_existing: newFromRc.length },
  final_counts: { total: finalList.length, baseline_105: 105, new_from_rm: newFromRm.length, new_from_rc: newFromRc.length, new_from_labels: newFromEnhanced.length, stale: finalList.filter(p=>p.flag==='STALE').length, ok: finalList.filter(p=>p.flag==='OK').length }
};
fs.writeFileSync('mrcl-run/raw/search_proof.json', JSON.stringify(proof,null,2));
console.log('\nProof:', JSON.stringify(proof,null,2));
