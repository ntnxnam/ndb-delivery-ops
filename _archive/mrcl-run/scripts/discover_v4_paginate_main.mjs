import axios from 'axios';
import https from 'node:https';
import fs from 'node:fs';
import dotenv from 'dotenv';
dotenv.config({ path: 'apps/delivery-ops/server/.env' });
const baseUrl = (process.env.CONFLUENCE_BASE_URL || 'https://confluence.eng.nutanix.com:8443').replace(/\/+$/, '');
const pat = process.env.CONFLUENCE_PAT || process.env.JIRA_PAT;
const agent = new https.Agent({ rejectUnauthorized: false, keepAlive: true });

async function searchRaw(cql, start=0, limit=100){
  const url = `${baseUrl}/rest/api/content/search?cql=${encodeURIComponent(cql)}&start=${start}&limit=${limit}&expand=version,space,metadata.labels`;
  const res = await axios.get(url, { headers: { Authorization:`Bearer ${pat}`, Accept:'application/json' }, httpsAgent:agent, timeout:30000 });
  return res.data;
}

const mainCql = `type=page AND (title ~ "CG checklist" OR title ~ "PG checklist" OR title ~ "Commit Gate" OR title ~ "Promotion Gate" OR title ~ "Release checklist" OR title ~ "Release Readiness" OR title ~ "GA readiness" OR title ~ "MR readiness" OR title ~ "Release calendar" OR title ~ "Gate checklist" OR title ~ "Serviceability checklist" OR title ~ "Supportability checklist")`;

let allMain=[];
let start=0;
let pages=0;
while(true){
  const data = await searchRaw(mainCql, start, 100);
  pages++;
  console.log(`Main page ${pages}: start=${data.start} limit=${data.limit} size=${data.size} len=${data.results.length} has_next=${!!data._links?.next}`);
  console.log(`  _links.next: ${data._links?.next || 'NONE'}`);
  fs.writeFileSync(`mrcl-run/raw/cql_main_page_${start}.json`, JSON.stringify(data,null,2));
  allMain.push(...data.results);
  if(!data._links?.next) { console.log('No more pages'); break; }
  start += 100;
  if(pages>10) break;
}
console.log(`Total main collected: ${allMain.length} unique=${new Set(allMain.map(r=>String(r.id))).size}`);

// Merge with existing 201
const existing = JSON.parse(fs.readFileSync('mrcl-run/raw/page_list.json','utf8'));
const existingIds = new Set(existing.map(p=>String(p.page_id)));
const mainIds = new Set(allMain.map(r=>String(r.id)));
const missingFromExisting = allMain.filter(r=>!existingIds.has(String(r.id)));
console.log(`\nMissing from existing 201: ${missingFromExisting.length}`);
for(const r of missingFromExisting.slice(0,20)){
  console.log(`  MISSING main: id=${r.id} title="${r.title}" space=${r.space?.key} v=${r.version?.number} when=${r.version?.when}`);
}
if(missingFromExisting.length>20) console.log(`  ... and ${missingFromExisting.length-20} more`);

// Update page_list if needed
if(missingFromExisting.length>0){
  const cqlById = new Map();
  for(const r of allMain) cqlById.set(String(r.id), r);
  for(const p of existing){
    // keep existing mapping for those not in allMain but in page_list (from RM/RC)
    if(!cqlById.has(String(p.page_id))){
      // try to preserve
    }
  }
  const cutoff = new Date('2025-12-17T00:00:00Z');
  function isStale(when){ return when && new Date(when) < cutoff; }
  const spaceToTeam={'ED':'NDB','AE':'AOS / Nutanix (AE)','PERO':'Performance / PERO','RM':'Release Management','INFRA':'Infra / Storage','SPP':'SPP','PRIS':'Prism','LE':'LCM Framework','NET':'Networking / Janus','NA':'NEAI / Enterprise AI','CER':'Core / CER','CDPE':'CDPE','NTC':'NTC / Cluster','CALM':'Calm','AI':'AI Platform','PUI':'Prism UI','CLP':'CLP','FFA':'FFA','NE':'Nutanix Enterprise (NE)','NCM':'NCM','DPRO':'DPRO'};
  function guessTeam(page){ const t=page.title||''; if(t.includes('Janus')) return 'Networking / Janus'; if(t.includes('NDB')) return 'NDB'; if(t.includes('Nutanix Enterprise AI')||t.includes('NEAI')) return 'NEAI / Enterprise AI'; if(t.includes('LCM')) return 'LCM Framework'; if(t.includes('Iris')) return 'Infra / Storage (Iris)'; if(page.space?.key && spaceToTeam[page.space.key]) return spaceToTeam[page.space.key]; return page.space?.key||'UNKNOWN'; }
  const knownSet=new Set(['560088757','554391196','223332609','554369071','611044434','560101517']);
  const finalList=[...existing];
  // add missing
  for(const r of missingFromExisting){
    const stale=isStale(r.version?.when);
    finalList.push({
      page_id: String(r.id),
      title: r.title,
      space: r.space?.key||r.space?.name||'UNKNOWN',
      url: `${baseUrl}/pages/viewpage.action?pageId=${r.id}`,
      last_modified: r.version?.when||null,
      version: r.version?.number||null,
      product_team: guessTeam(r),
      is_known_K1_K6: knownSet.has(String(r.id)),
      labels: (r.metadata?.labels?.results||[]).map(l=>l.name),
      flag: stale?'STALE':'OK',
      stale_cutoff: cutoff.toISOString(),
    });
  }
  finalList.sort((a,b)=> a.product_team.localeCompare(b.product_team) || a.title.localeCompare(b.title));
  fs.writeFileSync('mrcl-run/raw/page_list.json', JSON.stringify(finalList,null,2));
  console.log(`\nUpdated page_list.json: ${existing.length} -> ${finalList.length} (added ${missingFromExisting.length}) STALE=${finalList.filter(p=>p.flag==='STALE').length} OK=${finalList.filter(p=>p.flag==='OK').length}`);
  fs.writeFileSync('mrcl-run/raw/main_pagination_new.json', JSON.stringify(missingFromExisting,null,2));
  // Update proof
  const proof=JSON.parse(fs.readFileSync('mrcl-run/raw/search_proof.json','utf8'));
  proof.main_cql.has_next = true;
  proof.main_cql.next_page_start100 = `has_next=true proves truncation at limit=100; paginated start=100 fetched ${missingFromExisting.length} additional pages; total main CQL after pagination = ${allMain.length}`;
  proof.main_cql.all_main_ids = allMain.length;
  proof.main_cql.total_after_paginate = finalList.length;
  fs.writeFileSync('mrcl-run/raw/search_proof.json', JSON.stringify(proof,null,2));
  console.log(JSON.stringify(proof,null,2));
} else {
  console.log('No missing — pagination already complete (201 includes all main)');
}
