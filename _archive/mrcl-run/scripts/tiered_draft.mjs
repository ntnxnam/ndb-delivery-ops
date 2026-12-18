import fs from 'node:fs';
const list=JSON.parse(fs.readFileSync('mrcl-run/raw/page_list.json','utf8'));

const excludePatterns=[/NOT NEEDED/i,/NOT needed/i,/\bN\/A\b/i,/not required/i,/\.JPG/i,/still too early/i];
const exclusions=[];
const includedTier1=[];
const includedTier2=[];

// Tier 1: all Template pages + all Release/GA/EA/MR Readiness pages (any date) + all OK (non-STALE) pages
for(const p of list){
  const title=p.title;
  const isExcluded=excludePatterns.some(re=>re.test(title));
  if(isExcluded){
    exclusions.push({page_id:p.page_id, title, space:p.space, reason: excludePatterns.find(re=>re.test(title)).toString(), tier:'excluded'});
    continue;
  }
  const isTemplate=title.toLowerCase().includes('template');
  const isReadiness=/(release|ga|ea|mr)\s*readiness/i.test(title);
  const isOK=p.flag==='OK';
  if(isTemplate || isReadiness || isOK){
    includedTier1.push(p);
  }
}

// Tier 2: STALE feature pages, max 3 most recent per product_team
const byTeam={};
for(const p of list){
  if(excludePatterns.some(re=>re.test(p.title))) continue;
  if(p.flag!=='STALE') continue;
  if(p.title.toLowerCase().includes('template')) continue;
  if(/(release|ga|ea|mr)\s*readiness/i.test(p.title)) continue;
  if(!byTeam[p.product_team]) byTeam[p.product_team]=[];
  byTeam[p.product_team].push(p);
}
for(const [team,pages] of Object.entries(byTeam)){
  // sort by last_modified desc (most recent first)
  pages.sort((a,b)=> new Date(b.last_modified||0) - new Date(a.last_modified||0));
  const top3=pages.slice(0,3);
  for(const p of top3) includedTier2.push(p);
  if(pages.length>3){
    for(const p of pages.slice(3)){
      exclusions.push({page_id:p.page_id, title:p.title, space:p.space, reason:'Tier2 cap 3 per team — lower recency', tier:'excluded_by_cap', product_team:team});
    }
  }
}

// Deduplicate Tier1+Tier2 (some OK templates already in Tier1)
const seen=new Set();
const tiered=[];
for(const p of [...includedTier1, ...includedTier2]){
  if(seen.has(p.page_id)) continue;
  seen.add(p.page_id);
  tiered.push({...p, tier: includedTier1.some(x=>x.page_id===p.page_id) ? (includedTier2.some(x=>x.page_id===p.page_id)?'Tier1+Tier2':'Tier1') : 'Tier2'});
}
tiered.sort((a,b)=> a.product_team.localeCompare(b.product_team) || a.title.localeCompare(b.title));

console.log(`Tier1: ${includedTier1.length} (templates + readiness + OK)`);
console.log(`Tier2: ${includedTier2.length} (stale feature max3 per team)`);
console.log(`Tiered unique total: ${tiered.length}`);
console.log(`Exclusions: ${exclusions.length} (including ${exclusions.filter(e=>e.tier==='excluded').length} by pattern, ${exclusions.filter(e=>e.tier==='excluded_by_cap').length} by cap)`);

// Saturation rule: process by product_team; when batch of 10 pages adds 0 new controls, stop
// Draft only — log plan
const saturationPlan=[];
for(const team of Object.keys(byTeam).sort()){
  saturationPlan.push({product_team:team, batches: Math.ceil((byTeam[team]?.length||0)/10), rule:'When batch of 10 adds 0 new controls, stop that team and log it'});
}

fs.writeFileSync('mrcl-run/raw/tiered_list_draft.json', JSON.stringify(tiered,null,2));
fs.writeFileSync('mrcl-run/audit/exclusions.json', JSON.stringify(exclusions,null,2));
fs.writeFileSync('mrcl-run/audit/saturation_plan.json', JSON.stringify(saturationPlan,null,2));
fs.writeFileSync('mrcl-run/raw/new_pages_only.json', JSON.stringify(list.filter(p=> !includedTier1.some(x=>x.page_id===p.page_id) && !includedTier2.some(x=>x.page_id===p.page_id)).slice(0,10),null,2)); // keep existing but not overwrite tiered
console.log('Wrote tiered_list_draft.json', tiered.length, 'exclusions.json', exclusions.length);

// Update run_log with exclusions and rate limit
const runLog=JSON.parse(fs.readFileSync('mrcl-run/audit/run_log.json','utf8'));
runLog.push({
  timestamp:new Date().toISOString(),
  agent:'orchestrator',
  step:'Tiered list draft (post-STOP1, pre-STOP2)',
  tier1: includedTier1.length,
  tier2: includedTier2.length,
  tiered_total: tiered.length,
  exclusions: exclusions.length,
  exclusion_patterns: excludePatterns.map(r=>r.toString()),
  saturation_rule:'process by product_team; when batch of 10 pages adds 0 new controls, stop that team and log it',
  rate_limit:'max 30 Confluence calls per minute enforced for all future FETCH operations (2s delay per call)',
  note:'Draft only — not fetched. Exclusions logged in audit/exclusions.json per instruction 3. Saturation to be enforced during full run Steps 5-8.'
});
fs.writeFileSync('mrcl-run/audit/run_log.json', JSON.stringify(runLog,null,2));
console.log('Tiered draft stats:', {tier1:includedTier1.length, tier2:includedTier2.length, total:tiered.length, exclusions:exclusions.length});
