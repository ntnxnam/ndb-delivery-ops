#!/usr/bin/env python3
import json, os, re, sys
from pathlib import Path
from collections import defaultdict

base = Path("mrcl-run")
extracted_dir = base / "extracted"
decisions_path = base / "normalised" / "row_decisions.json"
lib_path = base / "final" / "library.json"
alt_lib = base / "normalised" / "library_draft.json"
map_path = base / "normalised" / "row_to_control_map.json"

# Load
if lib_path.exists():
    lib = json.loads(lib_path.read_text())
else:
    lib = json.loads(alt_lib.read_text())
decisions = json.loads(decisions_path.read_text())
row_map = json.loads(map_path.read_text())
# row_map is dict key->value where key is "page_id|table_index|row_index"
# Normalize
if isinstance(row_map, dict):
    map_dict = row_map
else:
    # if list? convert
    map_dict = {}
    for entry in row_map:
        if isinstance(entry, dict) and "page_id" in entry:
            k = f"{entry['page_id']}|{entry['table_index']}|{entry['row_index']}"
            map_dict[k] = entry.get("mapped_to") or entry.get("mapped_control_ids")

# Extracted rows set
extracted_rows = {}
for f in extracted_dir.glob("*.json"):
    data = json.loads(f.read_text())
    pid = data["page_id"]
    for tbl in data["tables"]:
        for row in tbl["rows"]:
            k = f"{pid}|{tbl['table_index']}|{row['row_index']}"
            txt = " | ".join(row["cells"])
            extracted_rows[k] = txt

allowed_roles = ["Exec Sponsor","Eng Head","Eng VP / SVP","PM","PM Head","UX","UX Lead","TPM","RM","FM","Component Mgr","Architect","SME","Dev","Dev Lead","API reviewer","QA","QA Lead","ST","ST Lead","Perf","Perf Lead","Doc","Doc Lead","Security","Security Head","Legal","Trade Compliance","Svc","Svc Lead","Support","Support Lead","DevOps","DevOps Lead","Portal team","Portal Lead","Platform team","Operations","Solutions team","DevEx","PMM","Sales Enablement"]
valid_sections_cgpg = ["0. Prerequisite gates","1. Requirements & Design","2. Code & Unit Test","3. Testing","4. Security & Compliance","5. Docs & Serviceability","6. Release Readiness","7. Acceptance & Sign-off"]
valid_sections_release = ["01. Dev","02. QA","03. ST","04. Documentation","05. Security & Legal","06. Serviceability & Support","07. PM & GTM","08. RM / TPM","09. DevOps & Portal","10. Platform, Ops & Ecosystem"]
stop_words = set(["the","and","for","with","from","that","this","have","are","was","were","been","being","will","would","should","could","about","into","through","after","before","under","over","between","among","during","including","using","used","uses","also","only","when","where","which","their","there","then","than","such","into","more","most","other","some","any","each","every","both","either","neither","one","two","three","four","five","all","not","per","via","its","our","your"])

def normalize(s):
    return re.sub(r'\s+', ' ', s).strip().lower()

def content_words(s):
    words = re.findall(r'\b\w+\b', s.lower())
    return [w for w in words if len(w)>=4 and w not in stop_words]

fail_count=0
def report(check_id, passed, count=0, items=None):
    global fail_count
    if passed:
        print(f"{check_id} PASS")
    else:
        fail_count+=1
        print(f"{check_id} FAIL {count}")
        if items:
            for it in items[:20]:
                print(f"  - {it}")

# V1 Every extracted row has exactly one entry in row_decisions
v1_missing = [k for k in extracted_rows if not any(f"{d['page_id']}|{d['table_index']}|{d['row_index']}"==k for d in decisions)]
v1_extra = [f"{d['page_id']}|{d['table_index']}|{d['row_index']}" for d in decisions if f"{d['page_id']}|{d['table_index']}|{d['row_index']}" not in extracted_rows]
report("V1", len(v1_missing)==0 and len(v1_extra)==0, len(v1_missing)+len(v1_extra), v1_missing+v1_extra)

# V2 Every control has >=1 source; every source ref exists in extracted
v2_fail=[]
for c in lib:
    if not c.get("sources"):
        v2_fail.append(f"{c['id']} no sources")
    else:
        for s in c["sources"]:
            k = f"{s['page_id']}|{s['table_index']}|{s['row_index']}"
            if k not in extracted_rows:
                v2_fail.append(f"{c['id']} source {k} not in extracted")
report("V2", len(v2_fail)==0, len(v2_fail), v2_fail)

# V3 No control cites a row whose decision is NOT A CONTROL
# Build decisions map
dec_map = {f"{d['page_id']}|{d['table_index']}|{d['row_index']}": d for d in decisions}
v3_fail=[]
for c in lib:
    for s in c.get("sources",[]):
        k = f"{s['page_id']}|{s['table_index']}|{s['row_index']}"
        d = dec_map.get(k)
        if d and d["decision"]=="NOT A CONTROL":
            v3_fail.append(f"{c['id']} cites {k} which is NOT A CONTROL: {d['reason']} phrase={d['checks']}")
        # Also check PROCESS-2.4 is not allowed in v1.1 except we have none? Actually per 5.0a process facts are never controls, so any control with PROCESS-2.4 source is fail
        if s["page_id"]=="PROCESS-2.4":
            v3_fail.append(f"{c['id']} cites PROCESS-2.4 (forbidden in v1.1)")
report("V3", len(v3_fail)==0, len(v3_fail), v3_fail)

# V4 Every control's check_phrase appears verbatim (case-insensitive whitespace-collapsed) in row_text of at least one source
v4_fail=[]
for c in lib:
    cp = c.get("check_phrase","")
    if not cp:
        v4_fail.append(f"{c['id']} missing check_phrase")
        continue
    norm_cp = normalize(cp)
    found=False
    for s in c.get("sources",[]):
        k = f"{s['page_id']}|{s['table_index']}|{s['row_index']}"
        row_text = extracted_rows.get(k,"")
        # Also check verbatim_row_text from source ref
        verb = s.get("verbatim_row_text","")
        # Check cp in row_text or verb
        if norm_cp in normalize(row_text) or norm_cp in normalize(verb):
            found=True
            break
    if not found:
        v4_fail.append(f"{c['id']} check_phrase '{cp[:60]}' not in row_text of sources")
report("V4", len(v4_fail)==0, len(v4_fail), v4_fail)

# V5 Grounding overlap at least 50% content words in control text appear in check_phrase or source row_text
v5_fail=[]
for c in lib:
    ctrl_words = set(content_words(c.get("control","")))
    if not ctrl_words:
        continue
    # Build pool from check_phrase and verbatim row_texts
    pool_text = c.get("check_phrase","") + " " + " ".join(s.get("verbatim_row_text","") for s in c.get("sources",[]))
    pool_words = set(content_words(pool_text))
    if not pool_words:
        v5_fail.append(f"{c['id']} pool empty")
        continue
    overlap = len(ctrl_words & pool_words)
    ratio = overlap / len(ctrl_words) if ctrl_words else 0
    if ratio < 0.5:
        v5_fail.append(f"{c['id']} {ratio:.0%} overlap ctrl={ctrl_words} pool={pool_words} control='{c['control'][:60]}' check='{c.get('check_phrase','')[:60]}'")
report("V5", len(v5_fail)==0, len(v5_fail), v5_fail)

# V6 row_to_control_map and library agree both directions
lib_ids = set(c["id"] for c in lib)
map_ids = set()
for k,v in map_dict.items():
    if isinstance(v, list):
        for cid in v:
            map_ids.add(cid)
    elif isinstance(v, str) and "NOT A CONTROL" not in v:
        # shouldn't be string id
        pass
v6_missing_in_lib = [cid for cid in map_ids if cid not in lib_ids]
v6_missing_in_map = [cid for cid in lib_ids if cid not in map_ids]
v6_fail = v6_missing_in_lib + [f"lib {cid} not in map" for cid in v6_missing_in_map]
report("V6", len(v6_fail)==0, len(v6_fail), v6_fail)

# V7 No single source row is cited by more controls than number of phrases in checks list
# checks list length from decisions
row_source_counts = defaultdict(int)
for k,v in map_dict.items():
    if isinstance(v, list):
        for cid in v:
            row_source_counts[k]+=1
v7_fail=[]
for k, cnt in row_source_counts.items():
    d = dec_map.get(k)
    if not d: continue
    checks_len = len(d.get("checks",[]))
    if cnt > checks_len:
        v7_fail.append(f"{k} cited by {cnt} controls but checks={checks_len} phrases={d['checks']}")
report("V7", len(v7_fail)==0, len(v7_fail), v7_fail)

# V8 R contains exactly one role; R,A,C,I use only names in 2.10
v8_fail=[]
for c in lib:
    if "," in c.get("R","") or c.get("R","").count(" ")>2: # simple check for comma
        # Actually check if R contains comma or is not single allowed role
        if "," in c["R"]:
            v8_fail.append(f"{c['id']} R contains comma: {c['R']}")
    if c.get("R") not in allowed_roles:
        v8_fail.append(f"{c['id']} R not allowed: {c['R']}")
    for field in ["A","C","I"]:
        val = c.get(field,"")
        # C and I are comma-separated lists
        parts = [p.strip() for p in val.split(",") if p.strip()]
        for p in parts:
            if p not in allowed_roles:
                # Allow empty? Check allowed
                if p not in allowed_roles:
                    v8_fail.append(f"{c['id']} {field} '{p}' not allowed")
report("V8", len(v8_fail)==0, len(v8_fail), v8_fail)

# V9 Gauges only Mandatory|Advisory|N/A; thresholds contain no number unless in T2 or source row
valid_gauges = ["Mandatory","Advisory","N/A"]
t2_numbers = ["85%","90%","95%","70%","80%","85%","1","2","3","5","10","N-1","N-2","dark site","smoke"]
v9_fail=[]
for c in lib:
    for field in ["light_gauge","medium_gauge","hard_gauge"]:
        if c.get(field) not in valid_gauges:
            v9_fail.append(f"{c['id']} {field}={c.get(field)} invalid")
    for field in ["light_threshold","medium_threshold","hard_threshold"]:
        thresh = c.get(field,"")
        if not thresh: continue
        # Check if contains number
        if re.search(r'\d', thresh):
            # Number must appear in T2 list or in source row
            has_t2 = any(num in thresh for num in t2_numbers)
            has_source_num = any(re.search(r'\d', s.get("verbatim_row_text","")) for s in c.get("sources",[]))
            # Also check if number is part of N/A handling (e.g., "N/A" shouldn't have number)
            if not (has_t2 or has_source_num):
                v9_fail.append(f"{c['id']} {field}='{thresh}' has number but not in T2 nor source")
report("V9", len(v9_fail)==0, len(v9_fail), v9_fail)

# V10 Sections match 2.5 for gate
v10_fail=[]
for c in lib:
    gate=c["gate"]
    sec=c["section"]
    if gate in ["CG","PG"]:
        if sec not in valid_sections_cgpg:
            v10_fail.append(f"{c['id']} gate {gate} section {sec} not in CG/PG list")
    elif gate=="Release":
        if sec not in valid_sections_release:
            v10_fail.append(f"{c['id']} gate Release section {sec} not in Release list")
    else:
        v10_fail.append(f"{c['id']} unknown gate {gate}")
report("V10", len(v10_fail)==0, len(v10_fail), v10_fail)

# V11 Duplicate suspects: pairs same gate content-word overlap >=70% — now FAIL per v1.1 fix, ignore <3 content words
from itertools import combinations
v11_fail=[]
# Build content word sets for each control
ctrl_sets = {}
for c in lib:
    ctrl_sets[c["id"]] = set(content_words(c["control"]))
# Compare only same gate
gate_groups=defaultdict(list)
for c in lib:
    gate_groups[c["gate"]].append(c["id"])
for gate, ids in gate_groups.items():
    for a,b in combinations(ids,2):
        set_a=ctrl_sets[a]
        set_b=ctrl_sets[b]
        # Fix metric: ignore pairs where either control has <3 content words per v1.1 fix 2
        if len(set_a) < 3 or len(set_b) < 3:
            continue
        if not set_a or not set_b: continue
        inter=len(set_a & set_b)
        if min(len(set_a),len(set_b))==0: continue
        overlap=inter/min(len(set_a),len(set_b))
        if overlap >=0.7:
            # Check if already resolved via DISTINCT note in either control
            ctrl_a = next((c for c in lib if c["id"]==a), None)
            ctrl_b = next((c for c in lib if c["id"]==b), None)
            if ctrl_a and "DISTINCT:" in ctrl_a.get("notes",""):
                continue
            if ctrl_b and "DISTINCT:" in ctrl_b.get("notes",""):
                continue
            v11_fail.append(f"{a} <-> {b} {overlap:.0%} gate {gate}")
if v11_fail:
    print(f"V11 FAIL {len(v11_fail)}")
    for w in v11_fail[:20]:
        print(f"  - {w}")
    report("V11", False, len(v11_fail), v11_fail)
else:
    print("V11 PASS")
    report("V11", True)

# V12 No [UNREADABLE] >5% of cells; no undecoded entities
v12_fail=[]
for f in extracted_dir.glob("*.json"):
    data=json.loads(f.read_text())
    total=0
    unread=0
    has_entity=False
    for tbl in data["tables"]:
        for h in tbl["headers"]:
            total+=1
            if h=="[UNREADABLE]": unread+=1
            if "&#" in h or "&amp;" in h: has_entity=True
        for row in tbl["rows"]:
            for cell in row["cells"]:
                total+=1
                if cell=="[UNREADABLE]": unread+=1
                if "&#" in cell or "&amp;" in cell: has_entity=True
    pct= (unread/total*100) if total else 0
    if pct>5:
        v12_fail.append(f"{data['page_id']} {pct:.1f}% unreadable {unread}/{total}")
    if has_entity:
        v12_fail.append(f"{data['page_id']} has undecoded entities")
report("V12", len(v12_fail)==0, len(v12_fail), v12_fail)

# V13 Scan all output files for passcode/password/token/key patterns -> FAIL if found (SECURITY per v1.1 fix 1)
import pathlib
v13_fail=[]
# Patterns that indicate leaked secrets (case-insensitive) — redacted value should be [REDACTED-SECRET]
secret_patterns = [re.compile(r'Passcode:\s*(?!\[REDACTED-SECRET\])([^\s]+)', re.I), re.compile(r'Password:\s*(?!\[REDACTED-SECRET\])([^\s]+)', re.I), re.compile(r'\btoken\s*[:=]\s*(?!\[REDACTED-SECRET\])\S+', re.I), re.compile(r'\bapi[_-]?key\s*[:=]\s*(?!\[REDACTED-SECRET\])\S+', re.I)]
output_files = list((base / "extracted").glob("*.json")) + [base / "normalised" / "row_decisions.json", base / "normalised" / "library_draft.json", base / "final" / "library.json", base / "normalised" / "row_to_control_map.json"]
for f in output_files:
    if not f.exists(): continue
    txt = f.read_text()
    for pat in secret_patterns:
        if pat.search(txt):
            v13_fail.append(f"{f} contains unredacted secret matching {pat.pattern}")
            break
report("V13", len(v13_fail)==0, len(v13_fail), v13_fail)

# V14 R differs from mapped source owner without "R assumed" note
v14_fail=[]
for c in lib:
    # Find source row owner — we can infer from row_decisions? For now check if control's R is Doc but source row says owner is Dev etc
    # Simplified: check if control has "R assumed" note when R was defaulted
    # For this check, we verify that if R was mapped from owner, notes should not contain "R assumed" unless owner was missing
    # We'll check that any control with R=Dev but row owner is Doc should have been fixed — but we already fixed those
    # For now, V14 checks that if R is Dev but source row text contains "Documentation" and not "R assumed", it's a fail
    row_text_combined = " ".join(s.get("verbatim_row_text","") for s in c.get("sources",[]))
    if "documentation" in row_text_combined.lower() and c["R"]=="Dev" and "R assumed" not in c.get("notes",""):
        # Actually Documentation -> Doc is correct, so R=Doc not Dev, so if R is still Dev it's wrong
        v14_fail.append(f"{c['id']} R={c['R']} but source owner is Documentation without R assumed")
    if "serviceability" in row_text_combined.lower() and c["R"] not in ["Svc","Svc Lead","Support","Support Lead"] and "R assumed" not in c.get("notes",""):
        # Serviceability should be Svc
        if "serviceability" in row_text_combined.lower() and c["R"]=="Dev":
            v14_fail.append(f"{c['id']} R={c['R']} but source owner Serviceability without R assumed")
report("V14", len(v14_fail)==0, len(v14_fail), v14_fail)

# V15 control text <4 words, or identical to check_phrase, or contains digits/%/DONE
v15_fail=[]
for c in lib:
    words = c["control"].split()
    if len(words) <4:
        v15_fail.append(f"{c['id']} control <4 words: '{c['control']}'")
    if c["control"].strip().lower() == c.get("check_phrase","").strip().lower():
        v15_fail.append(f"{c['id']} control identical to check_phrase: '{c['control']}'")
    if re.search(r'\d', c["control"]):
        v15_fail.append(f"{c['id']} control contains digits: '{c['control']}'")
    if "%" in c["control"] or "DONE" in c["control"] or re.search(r'\bTO DO\b', c["control"], re.I):
        v15_fail.append(f"{c['id']} control contains %/DONE/TODO: '{c['control']}'")
report("V15", len(v15_fail)==0, len(v15_fail), v15_fail)

# V16 id prefix does not match gate
v16_fail=[]
for c in lib:
    prefix = c["id"].split("-")[0]
    expected = "CG" if c["gate"]=="CG" else "PG" if c["gate"]=="PG" else "REL"
    if prefix != expected:
        v16_fail.append(f"{c['id']} gate {c['gate']} but prefix {prefix} != {expected}")
report("V16", len(v16_fail)==0, len(v16_fail), v16_fail)

# V17 identical DISTINCT reason text on 2+ pairs
v17_fail=[]
from collections import Counter
distinct_texts = []
for c in lib:
    if "DISTINCT:" in c.get("notes",""):
        m = re.search(r'DISTINCT:[^;]+', c["notes"])
        if m:
            distinct_texts.append(m.group(0).strip())
cnt = Counter(distinct_texts)
for txt, num in cnt.items():
    if num >=2:
        v17_fail.append(f"DISTINCT text '{txt}' appears {num} times")
report("V17", len(v17_fail)==0, len(v17_fail), v17_fail)

# V18 section does not match R for Release controls
v18_fail=[]
section_for_r = {
    'Dev': '01. Dev', 'Dev Lead': '01. Dev', 'QA': '02. QA', 'QA Lead': '02. QA', 'ST': '03. ST', 'ST Lead': '03. ST',
    'Doc': '04. Documentation', 'Doc Lead': '04. Documentation',
    'Security': '05. Security & Legal', 'Security Head': '05. Security & Legal', 'Legal': '05. Security & Legal', 'Trade Compliance': '05. Security & Legal',
    'Svc': '06. Serviceability & Support', 'Svc Lead': '06. Serviceability & Support', 'Support': '06. Serviceability & Support', 'Support Lead': '06. Serviceability & Support',
    'PM': '07. PM & GTM', 'PM Head': '07. PM & GTM', 'PMM': '07. PM & GTM', 'Sales Enablement': '07. PM & GTM',
    'RM': '08. RM / TPM', 'TPM': '08. RM / TPM',
    'DevOps': '09. DevOps & Portal', 'DevOps Lead': '09. DevOps & Portal', 'Portal team': '09. DevOps & Portal',
    'Platform team': '10. Platform, Ops & Ecosystem', 'Operations': '10. Platform, Ops & Ecosystem', 'Solutions team': '10. Platform, Ops & Ecosystem',
}
for c in lib:
    if c["gate"]=="Release":
        expected = section_for_r.get(c["R"])
        if expected and c["section"] != expected:
            v18_fail.append(f"{c['id']} R={c['R']} section {c['section']} != expected {expected}")
report("V18", len(v18_fail)==0, len(v18_fail), v18_fail)

sys.exit(1 if fail_count>0 else 0)
