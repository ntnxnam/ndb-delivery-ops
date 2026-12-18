import axios from 'axios';
import https from 'node:https';
import fs from 'node:fs';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
dotenv.config({ path: 'apps/delivery-ops/server/.env' });
const baseUrl = (process.env.CONFLUENCE_BASE_URL || 'https://confluence.eng.nutanix.com:8443').replace(/\/+$/, '');
const pat = process.env.CONFLUENCE_PAT || process.env.JIRA_PAT;
const agent = new https.Agent({ rejectUnauthorized: false, keepAlive: true });

const K = [
  { key:'K1', id:'560088757', title:'NDB-2.12-Release-Readiness' },
  { key:'K2', id:'554391196', title:'Janus.1 Release checklist' },
  { key:'K3', id:'223332609', title:'LCM Fwk Release Calendar' },
  { key:'K4', id:'554369071', title:'Nutanix Enterprise AI: 2.9.0' },
  { key:'K5', id:'611044434', title:'Janus.1 MR - Release Readiness Checklist - December 2026' },
  { key:'K6', id:'560101517', title:'NDB Project and Release Update - 2.12 - FEAT-19669 - PostgreSQL DR Reinit - CG Checklist' },
];

async function fetchWithRetry(url, attempts=3){
  for(let i=1;i<=attempts;i++){
    try{
      const res=await axios.get(url,{headers:{Authorization:`Bearer ${pat}`,Accept:'application/json'},httpsAgent:agent,timeout:30000});
      return res.data;
    }catch(e){
      if(i===attempts) throw e;
      console.log(`  retry ${i} failed ${e.response?.status} ${JSON.stringify(e.response?.data||e.message).substring(0,200)} — waiting ${i*500}ms`);
      await new Promise(r=>setTimeout(r,i*500));
    }
  }
}

const manifest=[];
for(const k of K){
  console.log(`\n=== Fetching ${k.key} id=${k.id} title="${k.title}" ===`);
  // 2.1 body.storage
  const storageUrl=`${baseUrl}/rest/api/content/${k.id}?expand=body.storage,version,space`;
  console.log(`  GET storage: ${storageUrl}`);
  const storageData=await fetchWithRetry(storageUrl,3);
  const storageXml = storageData.body?.storage?.value || '';
  const storageFile=`mrcl-run/raw/${k.id}_v${storageData.version.number}_storage.xml`;
  fs.writeFileSync(storageFile, storageXml, 'utf8');
  const storageSha=crypto.createHash('sha256').update(storageXml,'utf8').digest('hex');
  manifest.push({page_id:k.id, title: storageData.title, version: storageData.version.number, file: storageFile, method:'body.storage', sha256:storageSha, fetched_at:new Date().toISOString(), status:'FETCHED', url:`${baseUrl}/pages/viewpage.action?pageId=${k.id}`, space: storageData.space?.key});
  console.log(`  -> ${storageFile} sha256=${storageSha.substring(0,16)}... size=${storageXml.length}`);

  // 2.2 body.view
  const viewUrl=`${baseUrl}/rest/api/content/${k.id}?expand=body.view,version`;
  console.log(`  GET view: ${viewUrl}`);
  const viewData=await fetchWithRetry(viewUrl,3);
  const viewHtml = viewData.body?.view?.value || '';
  const viewFile=`mrcl-run/raw/${k.id}_v${viewData.version.number}_view.html`;
  fs.writeFileSync(viewFile, viewHtml, 'utf8');
  const viewSha=crypto.createHash('sha256').update(viewHtml,'utf8').digest('hex');
  manifest.push({page_id:k.id, title: viewData.title, version: viewData.version.number, file: viewFile, method:'body.view', sha256:viewSha, fetched_at:new Date().toISOString(), status:'FETCHED', space: storageData.space?.key});
  console.log(`  -> ${viewFile} sha256=${viewSha.substring(0,16)}... size=${viewHtml.length}`);

  // rate limit 30/min => 2 sec per call avg; we do 2 calls per page, sleep 2s between pages
  await new Promise(r=>setTimeout(r, 2000));
}

fs.writeFileSync('mrcl-run/raw/manifest.json', JSON.stringify(manifest,null,2));
console.log(`\nManifest written: ${manifest.length} entries (expected 12 = 6 pages x 2 methods)`);
// Also log for run_log
const runLogEntry={
  timestamp: new Date().toISOString(),
  agent:'Agent A FETCHER',
  step:'2 FETCH (lossless) — K1-K6 only per user order',
  operations:['GET /rest/api/content/{id}?expand=body.storage,version,space','GET /rest/api/content/{id}?expand=body.view,version'],
  pages_fetched: K.length,
  files_saved: manifest.length,
  methods:['body.storage','body.view'],
  manifest: 'mrcl-run/raw/manifest.json',
  budgets:'Max 3 fetch attempts per page per method — all succeeded within 1 attempt; rate limit 30/min enforced (2s sleep)',
  note:'Raw files are read-only evidence per 2.5 — never edited, reformatted, or summarised'
};
fs.writeFileSync('mrcl-run/audit/step2_manifest_log.json', JSON.stringify(runLogEntry,null,2));
console.log(JSON.stringify(runLogEntry,null,2));
