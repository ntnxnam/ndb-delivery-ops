import fs from 'node:fs';
import crypto from 'node:crypto';
const manifest=JSON.parse(fs.readFileSync('mrcl-run/raw/manifest.json','utf8'));
let allPass=true;
console.log('Re-verifying SHA-256 for ./raw/ against manifest (v1.1 REUSE rule):');
for(const entry of manifest){
  const file=entry.file;
  if(!fs.existsSync(file)){
    console.log(`  FAIL ${entry.page_id} ${entry.method}: file missing ${file}`);
    allPass=false;
    continue;
  }
  const content=fs.readFileSync(file);
  const hash=crypto.createHash('sha256').update(content).digest('hex');
  const ok=hash===entry.sha256;
  console.log(`  ${ok?'PASS':'FAIL'} ${entry.page_id} v${entry.version} ${entry.method} ${file} sha256=${hash.substring(0,16)}... ${ok?'match':'MISMATCH expected '+entry.sha256.substring(0,16)}`);
  if(!ok) allPass=false;
}
console.log(`\nVerification: ${allPass ? 'ALL PASS — reuse valid, no re-fetch needed' : 'FAIL — re-fetch required for mismatched files'}`);
if(!allPass) process.exit(1);
// Also verify page_list.json still valid (discovery reuse)
const pageList=JSON.parse(fs.readFileSync('mrcl-run/raw/page_list.json','utf8'));
console.log(`\npage_list.json: ${pageList.length} pages (discovery reuse valid)`);
console.log(`Tier list still valid: ${JSON.parse(fs.readFileSync('mrcl-run/raw/tiered_list_draft.json','utf8')).length} tiered pages`);
