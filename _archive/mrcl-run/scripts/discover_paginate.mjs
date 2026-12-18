import axios from 'axios';
import https from 'node:https';
import fs from 'node:fs';
import dotenv from 'dotenv';
dotenv.config({ path: 'apps/delivery-ops/server/.env' });

const baseUrl = (process.env.CONFLUENCE_BASE_URL || 'https://confluence.eng.nutanix.com:8443').replace(/\/+$/, '');
const pat = process.env.CONFLUENCE_PAT || process.env.JIRA_PAT;
const agent = new https.Agent({ rejectUnauthorized: false, keepAlive: true });

async function search(cql, start=0, limit=100) {
  const url = `${baseUrl}/rest/api/content/search?cql=${encodeURIComponent(cql)}&start=${start}&limit=${limit}&expand=version,space,metadata.labels`;
  const res = await axios.get(url, {
    headers: { Authorization: `Bearer ${pat}`, Accept: 'application/json' },
    httpsAgent: agent, timeout: 30000,
  });
  return res.data;
}

const mainCql = `type=page AND (title ~ "CG checklist" OR title ~ "PG checklist" OR title ~ "Commit Gate" OR title ~ "Promotion Gate" OR title ~ "Release checklist" OR title ~ "Release Readiness" OR title ~ "GA readiness" OR title ~ "MR readiness" OR title ~ "Release calendar" OR title ~ "Gate checklist" OR title ~ "Serviceability checklist" OR title ~ "Supportability checklist")`;

let all = [];
let start=0;
let totalSize=null;
for (let page=0; page < 5; page++) {
  const data = await search(mainCql, start, 100);
  if (totalSize===null) totalSize = data.size;
  console.log(`Batch start=${start} got ${data.results.length} size=${data.size} totalCollected=${all.length}`);
  all.push(...(data.results||[]));
  if ((data.results||[]).length < 100) break;
  start += 100;
  if (all.length >= totalSize) break;
}
console.log(`TOTAL collected: ${all.length} / totalSize reported ${totalSize}`);

fs.writeFileSync('mrcl-run/raw/cql_all.json', JSON.stringify(all, null, 2));

// Deduplicate by id
const byId = new Map();
for (const r of all) byId.set(String(r.id), r);
console.log(`Unique by id after dedupe: ${byId.size}`);

// Add K1-K6 that may not be in main search
const known = [
  { key:'K1', id:'560088757', title:'NDB-2.12-Release-Readiness' },
  { key:'K2', id:'554391196', title:'Janus.1 Release checklist' },
  { key:'K3', id:'223332609', title:'LCM Fwk Release Calendar' },
  { key:'K4', id:'554369071', title:'Nutanix Enterprise AI: 2.9.0' },
  { key:'K5', id:'611044434', title:'Janus.1 MR - Release Readiness Checklist - December 2026' },
  { key:'K6', id:'560101517', title:'NDB Project and Release Update - 2.12 - FEAT-19669 - PostgreSQL DR Reinit - CG Checklist' },
];
for (const k of known) {
  if (!byId.has(k.id)) {
    console.log(`Known ${k.key} id=${k.id} NOT in main CQL results — adding`);
    // fetch minimal metadata for these to get version/space
    const url = `${baseUrl}/rest/api/content/${k.id}?expand=version,space`;
    try {
      const res = await axios.get(url, { headers: { Authorization: `Bearer ${pat}` }, httpsAgent: agent });
      byId.set(k.id, res.data);
    } catch(e){ console.log(`fetch ${k.id} failed`, e.message); }
  } else {
    console.log(`Known ${k.key} id=${k.id} already in main`);
  }
}
console.log(`After adding known: ${byId.size}`);

// Build page_list.json per spec 1.4
const spaceToTeam = {
  'ED': 'NDB',
  'AE': 'AOS / Nutanix (AE)',
  'PERO': 'Performance / PERO',
  'RM': 'Release Management',
  'INFRA': 'Infra / Storage',
  'SPP': 'SPP',
  'PRIS': 'Prism',
  'LE': 'LCM Framework',
  'NET': 'Networking / Janus',
  'NA': 'NEAI / Enterprise AI',
  'CER': 'Core / CER',
  'CDPE': 'CDPE',
  'NTC': 'NTC / Cluster',
  'CALM': 'Calm',
  'AI': 'AI Platform',
  'PUI': 'Prism UI',
  'CLP': 'CLP',
  'FFA': 'FFA',
  'NE': 'Nutanix Enterprise (NE)',
  'NCM': 'NCM',
  'DPRO': 'DPRO',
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

const list = [];
for (const [id, p] of byId) {
  const isKnown = known.some(k => k.id === id);
  list.push({
    page_id: String(id),
    title: p.title,
    space: p.space?.key || p.space?.name || 'UNKNOWN',
    url: `${baseUrl}/pages/viewpage.action?pageId=${id}`,
    last_modified: p.version?.when || null,
    version: p.version?.number || null,
    product_team: guessTeam(p),
    is_known_K1_K6: isKnown,
  });
}
list.sort((a,b) => (a.product_team.localeCompare(b.product_team)) || a.title.localeCompare(b.title));
fs.writeFileSync('mrcl-run/raw/page_list.json', JSON.stringify(list, null, 2));
console.log(`Wrote page_list.json with ${list.length} pages`);
console.log(JSON.stringify(list.slice(0,5), null, 2));
