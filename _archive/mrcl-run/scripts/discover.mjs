import axios from 'axios';
import https from 'node:https';
import fs from 'node:fs';
import dotenv from 'dotenv';
dotenv.config({ path: 'apps/delivery-ops/server/.env' });

const baseUrl = (process.env.CONFLUENCE_BASE_URL || 'https://confluence.eng.nutanix.com:8443').replace(/\/+$/, '');
const pat = process.env.CONFLUENCE_PAT || process.env.JIRA_PAT;
if (!pat) { console.error('No PAT'); process.exit(1); }

const agent = new https.Agent({ rejectUnauthorized: false, keepAlive: true });

async function search(cql, limit=50) {
  const url = `${baseUrl}/rest/api/content/search?cql=${encodeURIComponent(cql)}&limit=${limit}&expand=version,space,metadata.labels`;
  console.log(`\nCQL: ${cql}\nURL: ${url}`);
  const res = await axios.get(url, {
    headers: { Authorization: `Bearer ${pat}`, Accept: 'application/json' },
    httpsAgent: agent,
    timeout: 30000,
  });
  return res.data;
}

async function searchTitleExact(title) {
  const cql = `type=page AND title="${title.replace(/"/g,'\\"')}"`;
  return search(cql, 5);
}

async function getPage(id) {
  const url = `${baseUrl}/rest/api/content/${id}?expand=version,space,metadata.labels,body.storage`;
  console.log(`\nGET page ${id}: ${url}`);
  const res = await axios.get(url, {
    headers: { Authorization: `Bearer ${pat}`, Accept: 'application/json' },
    httpsAgent: agent,
    timeout: 30000,
  });
  return res.data;
}

(async () => {
  // 1.1 main CQL
  const mainCql = `type=page AND (title ~ "CG checklist" OR title ~ "PG checklist" OR title ~ "Commit Gate" OR title ~ "Promotion Gate" OR title ~ "Release checklist" OR title ~ "Release Readiness" OR title ~ "GA readiness" OR title ~ "MR readiness" OR title ~ "Release calendar" OR title ~ "Gate checklist" OR title ~ "Serviceability checklist" OR title ~ "Supportability checklist")`;
  let mainResults = [];
  try {
    const data = await search(mainCql, 100);
    console.log(`Main search: size=${data.size} limit=${data.limit} results=${data.results?.length}`);
    mainResults = data.results || [];
    for (const r of mainResults) {
      console.log(`  - id=${r.id} title="${r.title}" space=${r.space?.key || r.space?.name} version=${r.version?.number} modified=${r.version?.when} url=${baseUrl}/pages/viewpage.action?pageId=${r.id}`);
    }
    fs.writeFileSync('mrcl-run/raw/cql_main_raw.json', JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('Main CQL failed:', e.response?.status, e.response?.data || e.message);
  }

  // 1.2 Known pages
  const known = [
    { key: 'K1', title: 'NDB-2.12-Release-Readiness' },
    { key: 'K2', title: 'Janus.1 Release checklist' },
    { key: 'K3', title: 'LCM Fwk Release Calendar' },
    { key: 'K4', id: '554369071', title: 'Nutanix Enterprise AI: 2.9.0' },
    { key: 'K5', title: 'Janus.1 MR - Release Readiness Checklist - December 2026' },
    { key: 'K6', title: 'NDB Project and Release Update - 2.12 - FEAT-19669 - PostgreSQL DR Reinit - CG Checklist' },
  ];
  const knownResults = [];
  for (const k of known) {
    if (k.id) {
      try {
        const p = await getPage(k.id);
        console.log(`K4 resolved: id=${p.id} title="${p.title}" space=${p.space?.key} version=${p.version?.number} when=${p.version?.when}`);
        knownResults.push({ key: k.key, page: p });
        fs.writeFileSync(`mrcl-run/raw/known_${k.key}_raw.json`, JSON.stringify(p, null, 2));
      } catch (e) {
        console.error(`K4 fetch failed:`, e.response?.status, e.response?.data || e.message);
        knownResults.push({ key: k.key, error: String(e.message), status: e.response?.status });
      }
    } else {
      try {
        const data = await searchTitleExact(k.title);
        console.log(`Known ${k.key} "${k.title}" => ${data.results?.length} hits`);
        for (const r of (data.results||[])) {
          console.log(`    hit id=${r.id} title="${r.title}" space=${r.space?.key} v=${r.version?.number}`);
        }
        knownResults.push({ key: k.key, title: k.title, hits: data.results || [], size: data.size });
        fs.writeFileSync(`mrcl-run/raw/known_${k.key}_raw.json`, JSON.stringify(data, null, 2));
      } catch (e) {
        console.error(`Known ${k.key} failed:`, e.response?.status, e.response?.data || e.message);
        knownResults.push({ key: k.key, title: k.title, error: String(e.message), status: e.response?.status });
      }
      // also try fuzzy title ~ search
      try {
        const fuzzyCql = `type=page AND title ~ "${k.title.replace(/"/g,'\\"')}"`;
        const data2 = await search(fuzzyCql, 5);
        if (data2.results?.length) {
          console.log(`  fuzzy ${k.key} => ${data2.results.length} hits`);
          for (const r of data2.results) console.log(`    fuzzy hit id=${r.id} title="${r.title}"`);
        }
      } catch {}
    }
  }

  // Also dump summary for page_list generation
  const summary = {
    main: mainResults.map(r => ({ id: r.id, title: r.title, space: r.space?.key || r.space?.name, url: `${baseUrl}/pages/viewpage.action?pageId=${r.id}`, last_modified: r.version?.when, version: r.version?.number, labels: (r.metadata?.labels?.results||[]).map(l=>l.name) })),
    known: knownResults,
  };
  fs.writeFileSync('mrcl-run/raw/discovery_summary.json', JSON.stringify(summary, null, 2));
  console.log('\nWrote mrcl-run/raw/discovery_summary.json');
})();
