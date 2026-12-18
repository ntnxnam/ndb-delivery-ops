import axios from 'axios';
import https from 'node:https';
import fs from 'node:fs';
import dotenv from 'dotenv';
dotenv.config({ path: 'apps/delivery-ops/server/.env' });
const baseUrl = (process.env.CONFLUENCE_BASE_URL || 'https://confluence.eng.nutanix.com:8443').replace(/\/+$/, '');
const pat = process.env.CONFLUENCE_PAT || process.env.JIRA_PAT;
const agent = new https.Agent({ rejectUnauthorized: false, keepAlive: true });
async function searchRaw(cql, start, limit){
  const url=`${baseUrl}/rest/api/content/search?cql=${encodeURIComponent(cql)}&start=${start}&limit=${limit}&expand=version,space,metadata.labels`;
  const res=await axios.get(url,{headers:{Authorization:`Bearer ${pat}`,Accept:'application/json'},httpsAgent:agent,timeout:30000});
  return res.data;
}
const mainCql=`type=page AND (title ~ "CG checklist" OR title ~ "PG checklist" OR title ~ "Commit Gate" OR title ~ "Promotion Gate" OR title ~ "Release checklist" OR title ~ "Release Readiness" OR title ~ "GA readiness" OR title ~ "MR readiness" OR title ~ "Release calendar" OR title ~ "Gate checklist" OR title ~ "Serviceability checklist" OR title ~ "Supportability checklist")`;
let start=1100;
let all=[];
let pages=0;
while(true){
  const data=await searchRaw(mainCql,start,100);
  pages++;
  console.log(`Page start=${data.start} size=${data.size} len=${data.results.length} has_next=${!!data._links?.next}`);
  fs.writeFileSync(`mrcl-run/raw/cql_main_page_${start}.json`,JSON.stringify(data,null,2));
  all.push(...data.results);
  if(!data._links?.next) break;
  start+=100;
  if(pages>20) { console.log('Safety break after 20 more pages'); break; }
}
console.log(`Fetched additional ${all.length} pages`);
const existingIds=new Set(JSON.parse(fs.readFileSync('mrcl-run/raw/page_list.json','utf8')).map(p=>String(p.page_id)));
const newOnes=all.filter(r=>!existingIds.has(String(r.id)));
console.log(`New vs current 1159: ${newOnes.length}`);
if(newOnes.length){
  console.log(newOnes.slice(0,5).map(r=>`  id=${r.id} title="${r.title}"`).join('\n'));
  // merge
  const list=JSON.parse(fs.readFileSync('mrcl-run/raw/page_list.json','utf8'));
  const cutoff=new Date('2025-12-17T00:00:00Z');
  const isStale=w=>w&&new Date(w)<cutoff;
  const spaceToTeam={'ED':'NDB','AE':'AOS / Nutanix (AE)','PERO':'Performance / PERO','RM':'Release Management','INFRA':'Infra / Storage','SPP':'SPP','PRIS':'Prism','LE':'LCM Framework','NET':'Networking / Janus','NA':'NEAI / Enterprise AI','CER':'Core / CER','CDPE':'CDPE','NTC':'NTC / Cluster','CALM':'Calm','AI':'AI Platform','PUI':'Prism UI','CLP':'CLP','FFA':'FFA','NE':'Nutanix Enterprise (NE)','NCM':'NCM','DPRO':'DPRO'};
  function guessTeam(p){ const t=p.title||''; if(t.includes('Janus'))return 'Networking / Janus'; if(t.includes('NDB'))return 'NDB'; if(t.includes('Nutanix Enterprise AI')||t.includes('NEAI'))return 'NEAI / Enterprise AI'; if(t.includes('LCM'))return 'LCM Framework'; if(t.includes('Iris'))return 'Infra / Storage (Iris)'; if(p.space?.key&&spaceToTeam[p.space.key])return spaceToTeam[p.space.key]; return p.space?.key||'UNKNOWN'; }
  const knownSet=new Set(['560088757','554391196','223332609','554369071','611044434','560101517']);
  for(const r of newOnes){
    list.push({page_id:String(r.id),title:r.title,space:r.space?.key||r.space?.name||'UNKNOWN',url:`${baseUrl}/pages/viewpage.action?pageId=${r.id}`,last_modified:r.version?.when||null,version:r.version?.number||null,product_team:guessTeam(r),is_known_K1_K6:knownSet.has(String(r.id)),labels:(r.metadata?.labels?.results||[]).map(l=>l.name),flag:isStale(r.version?.when)?'STALE':'OK',stale_cutoff:cutoff.toISOString()});
  }
  list.sort((a,b)=> a.product_team.localeCompare(b.product_team)||a.title.localeCompare(b.title));
  fs.writeFileSync('mrcl-run/raw/page_list.json',JSON.stringify(list,null,2));
  console.log(`Updated total: ${list.length} STALE=${list.filter(p=>p.flag==='STALE').length} OK=${list.filter(p=>p.flag==='OK').length}`);
  const proof=JSON.parse(fs.readFileSync('mrcl-run/raw/search_proof.json','utf8'));
  proof.main_cql.start1100plus = `Fetched ${all.length} more at start=1100+; new unique ${newOnes.length}; final total ${list.length}`;
  fs.writeFileSync('mrcl-run/raw/search_proof.json',JSON.stringify(proof,null,2));
}
