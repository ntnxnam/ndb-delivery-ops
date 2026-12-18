import dotenv from 'dotenv';
dotenv.config({ path: 'apps/delivery-ops/server/.env' });
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from './shared/dist/connectors/env.js';
import { ConfluenceConnector } from './shared/dist/connectors/confluenceConnector.js';
const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));
const env = loadEnv({ requirePat: false });
const confluence = new ConfluenceConnector(env);
const PORT = 8766;
const STATE_PATH = path.join(process.cwd(), 'apps/delivery-ops/server/config/releaseReadinessState.json');
function loadState(){ try{ return JSON.parse(fs.readFileSync(STATE_PATH,'utf8')); }catch{ return {}; } }
function saveState(s){ fs.writeFileSync(STATE_PATH, JSON.stringify(s,null,2),'utf8'); }
function escapeXml(s){ return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function smartHtmlToStorage(html){
  const m = html.match(/<table id="smartTable">[\s\S]*?<\/table>/i);
  if(!m) return '<p>(smart table not found)</p>';
  return m[0];
}
function buildStorage(title, smartHtml){
  const date = new Date().toISOString().slice(0,10);
  return `<p><strong>Plan of Record snapshot — ${escapeXml(title)}</strong> — created ${date} from smart GA checklist preview. Source: page 560088757 (NDB-2.12 Release Readiness).</p><p><em>Parent: 560088757 (NDB Project and Release Updates - NDB-2.12) — Space ED</em></p><hr/>${smartHtmlToStorage(smartHtml)}<p><em>Generated via shared ConfluenceConnector.createPage — por-server2.js</em></p>`;
}
app.post('/api/por/create', async (req,res)=>{
  const { title, smartHtml, parentId='560088757', spaceKey='ED' } = req.body||{};
  if(!title) return res.status(400).json({error:'title required'});
  const storage = buildStorage(title, smartHtml||'');
  try{
    const page = await confluence.createPage({ spaceKey, parentId, title, bodyStorage: storage });
    const base = env.confluenceBaseUrl.replace(/\/+$/,'');
    const url = `${base}/pages/viewpage.action?pageId=${page.id}`;
    console.log(`[por] created ${page.id} "${page.title}" under ${parentId}`);
    res.json({ id: page.id, title: page.title, version: page.version, url });
  }catch(e){ console.error('[por] failed', e.statusCode, e.message); res.status(e.statusCode||500).json({ error: e.message, details: e.details }); }
});
app.get('/health', (req,res)=> res.json({ ok:true, confluenceBase: env.confluenceBaseUrl, parent: '560088757' }));
// Release Readiness — RM sign-off store + trail
app.get('/api/release-readiness/:release', (req,res)=>{
  const s = loadState();
  const rel = s[req.params.release];
  if(!rel) return res.status(404).json({ error: `Unknown release ${req.params.release}` });
  res.json(rel);
});
app.get('/api/release-readiness/:release/trail', (req,res)=>{
  const s = loadState();
  const rel = s[req.params.release];
  if(!rel) return res.status(404).json({ error: `Unknown release ${req.params.release}` });
  res.json({ release: req.params.release, trail: rel.trail||[] });
});
function canSignOff(teamId, userHandle){
  try{
    const cfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'apps/delivery-ops/server/config/teamBoardConfig.json'),'utf8'));
    const team = (cfg.teams||[]).find(t=> String(t.id).toLowerCase()===String(teamId).toLowerCase());
    if(!team) return { ok:false, reason:'Team not found' };
    const rm = String(team.releaseManager||'').trim().toLowerCase();
    const pgm = String(team.programManagerLead||'').trim().toLowerCase();
    const tpms = Array.isArray(team.tpmLeads) ? team.tpmLeads.map(s=> String(s||'').trim().toLowerCase()).filter(Boolean) : [];
    const u = String(userHandle||'').trim().toLowerCase();
    if(!u) return { ok:false, reason:'Missing user handle' };
    if(u===rm) return { ok:true, teamId:team.id, role:'releaseManager' };
    if(u===pgm) return { ok:true, teamId:team.id, role:'programManagerLead' };
    if(tpms.includes(u)) return { ok:true, teamId:team.id, role:'tpm' };
    return { ok:false, reason:`Only RM (${rm||'—'}), PGM Lead (${pgm||'—'}) or TPM (${tpms.join(', ')||'—'}) can sign off`, teamId:team.id };
  }catch(e){ return { ok:false, reason:e.message }; }
}
app.post('/api/release-readiness/:release/signoff', (req,res)=>{
  const release = req.params.release;
  const { controlId, met, comment, signedBy, teamId } = req.body||{};
  if(!controlId) return res.status(400).json({ error: 'controlId required' });
  if(typeof met !== 'boolean') return res.status(400).json({ error: 'met boolean required' });
  const by = signedBy || req.headers['x-user'] || 'namratha.singh';
  const teamCheck = canSignOff(teamId||'ndb', by);
  if(!teamCheck.ok) return res.status(403).json({ error: 'Forbidden — only Release Manager or Program Manager Lead can sign off', details: teamCheck.reason, teamId: teamCheck.teamId });
  const s = loadState();
  if(!s[release]) return res.status(404).json({ error: `Unknown release ${release}` });
  const ctrl = s[release].controls[controlId];
  if(!ctrl) return res.status(404).json({ error: `Unknown control ${controlId}` });
  const prevMet = ctrl.met;
  const from = prevMet ? 'MET' : 'NOT_MET';
  const to = met ? 'MET' : 'NOT_MET';
  const now = new Date().toISOString();
  const today = now.slice(0,10);
  // Update control: Actual column records date on MET, cleared on NOT_MET
  ctrl.met = met;
  if(met){
    ctrl.actualDate = today;
    ctrl.signedBy = by;
    ctrl.signedAt = now;
  } else {
    // Keep history but clear actual — RM override
    ctrl.actualDate = null;
    ctrl.signedBy = by;
    ctrl.signedAt = now;
  }
  // Trail entry — immutable append
  s[release].trail.push({ ts: now, control: controlId, from, to, by, actualDate: ctrl.actualDate, comment: comment||'' });
  saveState(s);
  console.log(`[signoff] ${release} ${controlId} ${from}→${to} by ${by} at ${now}`);
  res.json({ ok:true, controlId, met, actualDate: ctrl.actualDate, signedBy: by, signedAt: now, from, to });
});
app.listen(PORT, ()=> console.log(`[por-server] listening on http://127.0.0.1:${PORT}`));
