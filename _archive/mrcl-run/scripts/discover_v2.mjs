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
  const res = await axios.get(url, { headers: { Authorization: `Bearer ${pat}`, Accept: 'application/json' }, httpsAgent: agent, timeout: 30000 });
  return { data: res.data, url };
}

function staleFlag(when) {
  if (!when) return { is_stale: false, reason: 'no date' };
  const modified = new Date(when);
  const cutoff = new Date('2025-12-17T00:00:00Z'); // 12 months before 2026-12-17
  return { is_stale: modified < cutoff, cutoff: cutoff.toISOString(), modified: when };
}

// 1. Enhanced 1.1 with labels
const enhancedCql = `type=page AND (title ~ "CG checklist" OR title ~ "PG checklist" OR title ~ "Commit Gate" OR title ~ "Promotion Gate" OR title ~ "Release checklist" OR title ~ "Release Readiness" OR title ~ "GA readiness" OR title ~ "MR readiness" OR title ~ "Release calendar" OR title ~ "Gate checklist" OR title ~ "Serviceability checklist" OR title ~ "Supportability checklist" OR label in ("CG checklist","PG checklist","Commit Gate","Promotion Gate","Release checklist","Release Readiness","GA readiness","MR readiness","Release calendar","Gate checklist","Serviceability checklist","Supportability checklist"))`;

console.log('=== Enhanced 1.1 CQL (with labels) ===');
console.log(enhancedCql);
const r1 = await searchRaw(enhancedCql, 0, 100);
console.log(`\nEnhanced 1.1 result: start=${r1.data.start} limit=${r1.data.limit} size=${r1.data.size} results.length=${r1.data.results.length}`);
console.log(`_links: ${JSON.stringify(r1.data._links||{})}`);
console.log(`TotalSize proof: API returned size=${r1.data.size}, start=${r1.data.start}, limit=${r1.data.limit}, has _links.next=${!!r1.data._links?.next}`);
fs.writeFileSync('mrcl-run/raw/cql_enhanced_raw.json', JSON.stringify(r1.data, null, 2));

let enhancedAll = r1.data.results || [];
// paginate if needed
let start=100;
while (r1.data.results.length === 100) {
  // check for more
  const nxt = await searchRaw(enhancedCql, start, 100);
  console.log(`  paginate start=${start} size=${nxt.data.size} len=${nxt.data.results.length}`);
  if (!nxt.data.results.length) break;
  enhancedAll.push(...nxt.data.results);
  fs.writeFileSync(`mrcl-run/raw/cql_enhanced_page_${start}.json`, JSON.stringify(nxt.data, null, 2));
  if (nxt.data.results.length < 100) break;
  start += 100;
  if (start > 500) break;
}
console.log(`Enhanced total collected: ${enhancedAll.length}`);

// 2. space = RM AND title ~ "readiness"
const rmCql = `space = RM AND title ~ "readiness"`;
console.log('\n=== RM readiness CQL ===');
console.log(rmCql);
const r2 = await searchRaw(rmCql, 0, 100);
console.log(`RM readiness: start=${r2.data.start} limit=${r2.data.limit} size=${r2.data.size} len=${r2.data.results.length} _links.next=${!!r2.data._links?.next}`);
fs.writeFileSync('mrcl-run/raw/cql_rm_readiness_raw.json', JSON.stringify(r2.data, null, 2));
let rmAll = r2.data.results || [];
start=100;
while (r2.data.results.length === 100 && rmAll.length < 500) {
  const nxt = await searchRaw(rmCql, start, 100);
  if (!nxt.data.results.length) break;
  rmAll.push(...nxt.data.results);
  start+=100;
}
console.log(`RM readiness total: ${rmAll.length}`);

// 3. title ~ "readiness checklist"
const rcCql = `title ~ "readiness checklist"`;
console.log('\n=== readiness checklist CQL ===');
console.log(rcCql);
const r3 = await searchRaw(rcCql, 0, 100);
console.log(`readiness checklist: start=${r3.data.start} limit=${r3.data.limit} size=${r3.data.size} len=${r3.data.results.length} _links.next=${!!r3.data._links?.next}`);
fs.writeFileSync('mrcl-run/raw/cql_readiness_checklist_raw.json', JSON.stringify(r3.data, null, 2));
let rcAll = r3.data.results || [];
start=100;
while (r3.data.results.length === 100 && rcAll.length < 500) {
  const nxt = await searchRaw(rcCql, start, 100);
  if (!nxt.data.results.length) break;
  rcAll.push(...nxt.data.results);
  start+=100;
}
console.log(`readiness checklist total: ${rcAll.length}`);

// Compare with existing 105
const existing = JSON.parse(fs.readFileSync('mrcl-run/raw/page_list.json','utf8'));
const existingIds = new Set(existing.map(p => String(p.page_id)));
console.log(`\nExisting count: ${existing.length} ids=${existingIds.size}`);

const enhancedIds = new Set(enhancedAll.map(r => String(r.id)));
const newFromEnhanced = enhancedAll.filter(r => !existingIds.has(String(r.id)));
console.log(`\nEnhanced vs existing: enhanced=${enhancedAll.length} new from enhanced=${newFromEnhanced.length}`);
for (const r of newFromEnhanced) {
  console.log(`  NEW enhanced: id=${r.id} title="${r.title}" space=${r.space?.key} v=${r.version?.number} modified=${r.version?.when} labels=${(r.metadata?.labels?.results||[]).map(l=>l.name).join(',')}`);
}

const rmIds = new Set(rmAll.map(r => String(r.id)));
const newFromRm = rmAll.filter(r => !existingIds.has(String(r.id)) && !enhancedIds.has(String(r.id)));
console.log(`\nRM readiness new vs existing+enhanced: ${newFromRm.length}`);
for (const r of newFromRm) {
  console.log(`  NEW RM: id=${r.id} title="${r.title}" space=${r.space?.key} v=${r.version?.number} modified=${r.version?.when}`);
}

const rcIds = new Set(rcAll.map(r => String(r.id)));
const newFromRc = rcAll.filter(r => !existingIds.has(String(r.id)) && !enhancedIds.has(String(r.id)) && !rmIds.has(String(r.id)));
console.log(`\nreadiness checklist new vs all: ${newFromRc.length}`);
for (const r of newFromRc) {
  console.log(`  NEW RC: id=${r.id} title="${r.title}" space=${r.space?.key} v=${r.version?.number} modified=${r.version?.when}`);
}

// Build merged list with verbatim titles and stale flags
const allById = new Map();
for (const p of existing) {
  // reload original raw to get verbatim? existing already has verbatim from API (we used p.title verbatim)
  // But we will re-fetch verbatim from enhanced+rm+rc if available to ensure verbatim
  allById.set(String(p.page_id), p);
}
for (const r of enhancedAll) {
  if (!allById.has(String(r.id))) {
    allById.set(String(r.id), { _raw: r });
  }
}
for (const r of rmAll) { if (!allById.has(String(r.id))) allById.set(String(r.id), { _raw: r }); }
for (const r of rcAll) { if (!allById.has(String(r.id))) allById.set(String(r.id), { _raw: r }); }

// Need to normalize all entries to have verbatim title + stale flag
// For existing entries, they already have verbatim title, but ensure no shortening was done
// For new entries, extract from _raw

// Rebuild final list from scratch using raw data for verbatim proof
const knownIds = new Set(['560088757','554391196','223332609','554369071','611044434','560101517']);
const spaceToTeam = {
  'ED': 'NDB', 'AE': 'AOS / Nutanix (AE)', 'PERO': 'Performance / PERO', 'RM': 'Release Management',
  'INFRA': 'Infra / Storage', 'SPP': 'SPP', 'PRIS': 'Prism', 'LE': 'LCM Framework',
  'NET': 'Networking / Janus', 'NA': 'NEAI / Enterprise AI', 'CER': 'Core / CER', 'CDPE': 'CDPE',
  'NTC': 'NTC / Cluster', 'CALM': 'Calm', 'AI': 'AI Platform', 'PUI': 'Prism UI', 'CLP': 'CLP',
  'FFA': 'FFA', 'NE': 'Nutanix Enterprise (NE)', 'NCM': 'NCM', 'DPRO': 'DPRO',
};
function guessTeam(page) {
  const title = page.title || '';
  if (title.includes('Janus')) return 'Networking / Janus';
  if (title.includes('NDB')) return 'NDB';
  if (title.includes('Nutanix Enterprise AI') || title.includes('NEAI')) return 'NEAI / Enterprise AI';
  if (title.includes('LCM')) return 'LCM Framework';
  if (title.includes('Iris')) return 'Infra / Storage (Iris)';
  if (page.space?.key && spaceToTeam[page.space.key]) return spaceToTeam[page.space.key];
  return page.space?.key || 'UNKNOWN';
}

// First, verify existing page_list titles are verbatim by comparing to raw cql_all.json
const cqlAll = JSON.parse(fs.readFileSync('mrcl-run/raw/cql_all.json','utf8'));
const cqlById = new Map(cqlAll.map(r => [String(r.id), r]));
let mismatches=0;
for (const e of existing) {
  const raw = cqlById.get(String(e.page_id));
  if (raw && raw.title !== e.title) {
    console.log(`MISMATCH verbatim: id=${e.page_id} stored="${e.title}" raw="${raw.title}"`);
    mismatches++;
  }
}
console.log(`\nVerbatim check: ${mismatches} mismatches (0 = all verbatim)`);

// Now build final page_list with stale flag, verbatim titles guaranteed
const finalList = [];
for (const [id, entry] of allById) {
  let page;
  if (entry._raw) {
    const r = entry._raw;
    page = {
      page_id: String(r.id),
      title: r.title, // verbatim from API, no shortening
      space: r.space?.key || r.space?.name || 'UNKNOWN',
      url: `${baseUrl}/pages/viewpage.action?pageId=${r.id}`,
      last_modified: r.version?.when || null,
      version: r.version?.number || null,
      product_team: guessTeam(r),
      is_known_K1_K6: knownIds.has(String(r.id)),
      labels: (r.metadata?.labels?.results||[]).map(l=>l.name),
    };
  } else {
    // existing entry — ensure verbatim (already is) + add labels if missing
    const raw = cqlById.get(String(entry.page_id));
    page = {
      page_id: entry.page_id,
      title: raw ? raw.title : entry.title, // ensure verbatim from raw
      space: entry.space,
      url: entry.url,
      last_modified: entry.last_modified,
      version: entry.version,
      product_team: entry.product_team,
      is_known_K1_K6: entry.is_known_K1_K6,
      labels: entry.labels || (raw ? (raw.metadata?.labels?.results||[]).map(l=>l.name) : []),
    };
    // if not in cqlAll but known, fetch labels from discovery_summary
    if (!raw && knownIds.has(entry.page_id)) {
      // keep as is
    }
  }
  const stale = staleFlag(page.last_modified);
  page.flag = stale.is_stale ? 'STALE' : 'OK';
  page.stale_reason = stale.is_stale ? `last_modified ${page.last_modified} < cutoff ${stale.cutoff}` : null;
  page.stale_cutoff = '2025-12-17T00:00:00Z';
  finalList.push(page);
}
finalList.sort((a,b) => (a.product_team.localeCompare(b.product_team)) || a.title.localeCompare(b.title));
fs.writeFileSync('mrcl-run/raw/page_list.json', JSON.stringify(finalList, null, 2));
console.log(`\nWrote final page_list.json with ${finalList.length} pages (existing ${existing.length} + new ${finalList.length - existing.length})`);
console.log(`STALE count: ${finalList.filter(p=>p.flag==='STALE').length} / OK ${finalList.filter(p=>p.flag==='OK').length}`);
fs.writeFileSync('mrcl-run/raw/new_pages_only.json', JSON.stringify(finalList.filter(p => !existingIds.has(String(p.page_id))), null, 2));
console.log('New pages only written to new_pages_only.json');

// Also write proof file for totalSize
const proof = {
  cql_main: { cql: enhancedCql, start: r1.data.start, limit: r1.data.limit, size: r1.data.size, results: r1.data.results.length, has_next: !!r1.data._links?.next, _links: r1.data._links },
  rm_readiness: { cql: rmCql, start: r2.data.start, limit: r2.data.limit, size: r2.data.size, results: r2.data.results.length, has_next: !!r2.data._links?.next },
  readiness_checklist: { cql: rcCql, start: r3.data.start, limit: r3.data.limit, size: r3.data.size, results: r3.data.results.length, has_next: !!r3.data._links?.next },
  note: "size = results on this page; has_next indicates truncation. No truncation if has_next=false and size <= limit."
};
fs.writeFileSync('mrcl-run/raw/search_proof.json', JSON.stringify(proof, null, 2));
console.log('\nProof written to search_proof.json');
console.log(JSON.stringify(proof, null, 2));
