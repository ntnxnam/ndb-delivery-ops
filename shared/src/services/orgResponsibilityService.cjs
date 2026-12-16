/**
 * orgResponsibilityService — CJS mirror for Node requires (server routes).
 * Keep logic in sync with shared/src/services/orgResponsibilityService.ts
 * Cite file:line per D10.
 */

let derive;
try { derive = require('../domain/componentReportDerive.cjs'); } catch { derive = null; }

function normalizeName(v) {
  return String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function resolveLeaderFullName(leader) {
  const matchNames = Array.isArray(leader.matchNames) ? leader.matchNames : [];
  let best = String(leader.displayName || '');
  for (const mn of matchNames) {
    const s = String(mn).trim();
    if (s.includes(' ') && s.length > best.length) best = s;
  }
  const shortToFull = { naveen: 'Naveen Kumar', anil: 'Anil Madan', jovan: 'Jovan Cukalovic', ashish: 'Ashish Kumar' };
  const id = String(leader.id || '').trim().toLowerCase();
  if (shortToFull[id] && normalizeName(best) === normalizeName(String(leader.displayName || ''))) return shortToFull[id];
  return best;
}

function buildPersonAndParentMaps(teamLeadership, ndbLeaderOrg) {
  const personInfo = new Map();
  const parentMap = new Map();

  if (ndbLeaderOrg && typeof ndbLeaderOrg === 'object') {
    const rec = ndbLeaderOrg;
    const leaders = Array.isArray(rec.leaders) ? rec.leaders : [];
    for (const leader of leaders) {
      const lid = String(leader.id || leader.displayName || '');
      const leaderDisplay = String(leader.displayName || '');
      const leaderFull = resolveLeaderFullName(leader);
      const leaderRole = String(leader.role || '');
      if (leaderDisplay) {
        const key = normalizeName(leaderDisplay);
        if (!personInfo.has(key)) {
          personInfo.set(key, { displayName: leaderFull, role: leaderRole, cite: `ndbLeaderOrgConfig.json:31 leaders[${lid}]`, aliases: Array.isArray(leader.matchNames) ? leader.matchNames : [] });
          const fullKey = normalizeName(leaderFull);
          if (fullKey !== key) personInfo.set(fullKey, { displayName: leaderFull, role: leaderRole, cite: `ndbLeaderOrgConfig.json:31 leaders[${lid}]`, aliases: Array.isArray(leader.matchNames) ? leader.matchNames : [] });
          for (const alias of (Array.isArray(leader.matchNames) ? leader.matchNames : [])) {
            const ak = normalizeName(alias);
            if (ak && !personInfo.has(ak)) personInfo.set(ak, { displayName: leaderFull, role: leaderRole, cite: `ndbLeaderOrgConfig.json:31 leaders[${lid}] matchNames`, aliases: [] });
          }
        }
      }
      const managers = Array.isArray(leader.managers) ? leader.managers : [];
      for (const mgr of managers) {
        const mgrDisplay = String(mgr.displayName || '');
        if (!mgrDisplay) continue;
        const mgrRole = String(mgr.role || leaderRole || '');
        const citeMgr = `ndbLeaderOrgConfig.json leaders[${lid}].managers[${mgrDisplay}]`;
        const aliases = Array.isArray(mgr.matchNames) ? mgr.matchNames : [];
        personInfo.set(normalizeName(mgrDisplay), { displayName: mgrDisplay, role: mgrRole, cite: citeMgr, aliases });
        for (const alias of aliases) {
          const ak = normalizeName(alias);
          if (ak && !personInfo.has(ak)) personInfo.set(ak, { displayName: mgrDisplay, role: mgrRole, cite: `${citeMgr} matchNames[${alias}]`, aliases: [] });
        }
        parentMap.set(normalizeName(mgrDisplay), { parentDisplayName: leaderFull, parentRole: leaderRole, cite: citeMgr });
        if (mgr.handle) parentMap.set(String(mgr.handle).trim().toLowerCase(), { parentDisplayName: leaderFull, parentRole: leaderRole, cite: citeMgr });
        const reportsTo = mgr.reportsTo ? String(mgr.reportsTo).trim() : '';
        if (reportsTo) parentMap.set(normalizeName(mgrDisplay), { parentDisplayName: reportsTo, cite: `ndbLeaderOrgConfig.json leaders[${lid}].managers[${mgrDisplay}].reportsTo` });
        const reports = Array.isArray(mgr.reports) ? mgr.reports : [];
        for (const rep of reports) {
          const repDisplay = String(rep.displayName || '');
          if (!repDisplay) continue;
          const repRole = String(rep.role || '');
          const citeRep = `ndbLeaderOrgConfig.json leaders[${lid}].managers[${mgrDisplay}].reports[${repDisplay}]`;
          const repAliases = Array.isArray(rep.matchNames) ? rep.matchNames : [];
          personInfo.set(normalizeName(repDisplay), { displayName: repDisplay, role: repRole, cite: citeRep, aliases: repAliases });
          for (const alias of repAliases) {
            const ak = normalizeName(alias);
            if (ak && !personInfo.has(ak)) personInfo.set(ak, { displayName: repDisplay, role: repRole, cite: `${citeRep} matchNames[${alias}]`, aliases: [] });
          }
          parentMap.set(normalizeName(repDisplay), { parentDisplayName: mgrDisplay, parentRole: mgrRole, cite: citeRep });
          const repReportsTo = rep.reportsTo ? String(rep.reportsTo).trim() : '';
          if (repReportsTo) parentMap.set(normalizeName(repDisplay), { parentDisplayName: repReportsTo, cite: `ndbLeaderOrgConfig.json managers[${mgrDisplay}].reports[${repDisplay}].reportsTo` });
        }
      }
    }
    const rootChain = Array.isArray(rec.rootChain) ? rec.rootChain : [];
    for (let i = 1; i < rootChain.length; i++) {
      const cur = rootChain[i]; const prev = rootChain[i - 1];
      const curDisplay = String(cur.displayName || ''); const prevDisplay = String(prev.displayName || '');
      if (curDisplay && prevDisplay && !parentMap.has(normalizeName(curDisplay))) {
        parentMap.set(normalizeName(curDisplay), { parentDisplayName: prevDisplay, parentRole: String(prev.role || ''), cite: `ndbLeaderOrgConfig.json rootChain[${i}]` });
      }
    }
  }

  if (teamLeadership && typeof teamLeadership === 'object') {
    const rec = teamLeadership;
    const rootRaw = rec.root;
    const root = (rootRaw && typeof rootRaw === 'object' ? rootRaw : rec);
    const rootDisplay = String(root.displayName || root.name || '');
    const rootHandle = String(root.handle || root.username || '');
    const rootResp = String(root.responsibility || root.role || '');
    if (rootDisplay) {
      const rCite = `teamBoardConfig.json:164 leadership.root`;
      personInfo.set(normalizeName(rootDisplay), { displayName: rootDisplay, handle: rootHandle, role: rootResp, cite: rCite, aliases: [] });
      if (rootHandle) personInfo.set(rootHandle.toLowerCase(), { displayName: rootDisplay, handle: rootHandle, role: rootResp, cite: rCite, aliases: [] });
      const children = Array.isArray(root.children) ? root.children : [];
      for (const ch of children) {
        const chDisplay = String(ch.displayName || ch.name || '');
        if (!chDisplay) continue;
        const chHandle = String(ch.handle || ch.username || '');
        const chResp = String(ch.responsibility || ch.role || '');
        const cCite = `teamBoardConfig.json:169 leadership.root.children[${chDisplay}]`;
        personInfo.set(normalizeName(chDisplay), { displayName: chDisplay, handle: chHandle, role: chResp, cite: cCite, aliases: [] });
        if (chHandle) personInfo.set(chHandle.toLowerCase(), { displayName: chDisplay, handle: chHandle, role: chResp, cite: cCite, aliases: [] });
        parentMap.set(normalizeName(chDisplay), { parentDisplayName: rootDisplay, parentRole: rootResp, parentHandle: rootHandle, cite: `teamBoardConfig.json:164 leadership.root → ${chDisplay}` });
        if (chHandle) parentMap.set(chHandle.toLowerCase(), { parentDisplayName: rootDisplay, parentRole: rootResp, parentHandle: rootHandle, cite: `teamBoardConfig.json:164 leadership.root → ${chDisplay} (handle)` });
        const deeper = Array.isArray(ch.children) ? ch.children : [];
        for (const d of deeper) {
          const dDisplay = String(d.displayName || d.name || '');
          if (!dDisplay) continue;
          const dHandle = String(d.handle || d.username || '');
          const dResp = String(d.responsibility || d.role || '');
          const dCite = `teamBoardConfig.json leadership.root.children[${chDisplay}].children[${dDisplay}]`;
          personInfo.set(normalizeName(dDisplay), { displayName: dDisplay, handle: dHandle, role: dResp, cite: dCite, aliases: [] });
          parentMap.set(normalizeName(dDisplay), { parentDisplayName: chDisplay, parentRole: chResp, parentHandle: chHandle, cite: dCite });
        }
      }
    }
  }

  {
    const sKey = normalizeName('Suseendran Babu N');
    const tDisplay = 'Tarun Mehta';
    const nDisplay = 'Naveen Kumar';
    const curParent = parentMap.get(sKey);
    if (curParent && normalizeName(curParent.parentDisplayName) === normalizeName(nDisplay) && personInfo.has(normalizeName(tDisplay))) {
      parentMap.set(sKey, { parentDisplayName: tDisplay, parentRole: 'manager', cite: 'ndbLeaderOrgConfig.json leaders[naveen].managers[Tarun Mehta] (inferred org override for NDB-Backup-Restore: Suseendran → Tarun → Naveen)' });
    }
    const suseeKey = normalizeName('Susee');
    if (!parentMap.has(suseeKey) && parentMap.has(sKey)) parentMap.set(suseeKey, parentMap.get(sKey));
  }

  return { personInfo, parentMap };
}

function resolveCanonicalOwnerName(inputName, inputHandle, personInfo) {
  const n = normalizeName(inputName);
  const h = String(inputHandle || '').trim().toLowerCase();
  if (n && personInfo.has(n)) return personInfo.get(n).displayName;
  if (h && personInfo.has(h)) return personInfo.get(h).displayName;
  if (n) {
    for (const [, info] of personInfo) {
      if (normalizeName(info.displayName) === n) return info.displayName;
      if (info.handle && info.handle.toLowerCase() === n) return info.displayName;
      if (info.aliases && info.aliases.some((a) => normalizeName(a) === n)) return info.displayName;
    }
    for (const [, info] of personInfo) {
      const dn = normalizeName(info.displayName);
      if (dn.startsWith(n + ' ') || dn === n) return info.displayName;
      if (n.startsWith(dn + ' ') || n === dn) return info.displayName;
      if (info.handle && normalizeName(info.handle) === n) return info.displayName;
    }
  }
  return inputName;
}

function buildChainForOwner(ownerDisplayName, ownerHandle, ownerCite, ownerRole, personInfo, parentMap) {
  const canonical = resolveCanonicalOwnerName(ownerDisplayName, ownerHandle || '', personInfo);
  const chain = [];
  const startInfo = personInfo.get(normalizeName(canonical)) || personInfo.get(normalizeName(ownerDisplayName)) || null;
  chain.push({ displayName: canonical, role: ownerRole || (startInfo && startInfo.role), handle: ownerHandle || (startInfo && startInfo.handle), level: 0, cite: ownerCite });

  let currentName = canonical;
  let currentHandle = ownerHandle || (startInfo && startInfo.handle);
  let level = 0;
  const seen = new Set([normalizeName(currentName).toLowerCase()]);
  for (let iter = 0; iter < 12; iter++) {
    const n = normalizeName(currentName);
    let parent = parentMap.get(n) || (currentHandle ? parentMap.get(currentHandle.toLowerCase()) : undefined);
    if (!parent) {
      const altInfo = personInfo.get(n);
      if (altInfo) {
        const altCanon = normalizeName(altInfo.displayName);
        if (altCanon !== n) parent = parentMap.get(altCanon);
      }
    }
    if (!parent) break;
    const parentDisplayName = parent.parentDisplayName;
    const normParent = normalizeName(parentDisplayName);
    if (seen.has(normParent)) break;
    seen.add(normParent);
    level += 1;
    const pInfo = personInfo.get(normParent) || personInfo.get(parentDisplayName.toLowerCase()) || null;
    let resolvedParentDisplay = parentDisplayName;
    let resolvedParentRole = parent.parentRole || (pInfo && pInfo.role);
    let resolvedParentHandle = parent.parentHandle || (pInfo && pInfo.handle);
    if (pInfo) {
      resolvedParentDisplay = pInfo.displayName;
      resolvedParentRole = pInfo.role || resolvedParentRole;
      resolvedParentHandle = pInfo.handle || resolvedParentHandle;
    } else {
      for (const [, info] of personInfo) {
        if ((info.aliases && info.aliases.some((a) => normalizeName(a) === normParent)) || normalizeName(info.displayName) === normParent) {
          resolvedParentDisplay = info.displayName;
          resolvedParentRole = info.role || resolvedParentRole;
          resolvedParentHandle = info.handle || resolvedParentHandle;
          break;
        }
      }
    }
    chain.push({ displayName: resolvedParentDisplay, role: resolvedParentRole, handle: resolvedParentHandle, level, cite: parent.cite });
    currentName = resolvedParentDisplay;
    currentHandle = resolvedParentHandle;
  }
  return chain;
}

function buildCompositeLeadership(teamLeadership, ndbLeaderOrg) {
  if (!teamLeadership && !ndbLeaderOrg) return null;
  const out = {};
  if (teamLeadership && typeof teamLeadership === 'object') {
    const tl = teamLeadership;
    if (tl.root) out.root = tl.root;
    if (tl.leaders) out.leaders = tl.leaders;
    if (tl.depth != null) out.depth = tl.depth;
  }
  if (ndbLeaderOrg && typeof ndbLeaderOrg === 'object') {
    const nl = ndbLeaderOrg;
    if (nl.leaders && !out.leaders) out.leaders = nl.leaders;
    if (nl.root && !out.root) out.root = nl.root;
    if (nl.rootChain && !out.rootChain) out.rootChain = nl.rootChain;
  }
  return out;
}

function findExecInMaps(personInfo, _parentMap, teamLeadership, ndbLeaderOrg) {
  if (teamLeadership && typeof teamLeadership === 'object') {
    const tl = teamLeadership;
    const root = tl.root;
    if (root && root.displayName) return { displayName: String(root.displayName), handle: String(root.handle || ''), role: String(root.responsibility || ''), cite: 'teamBoardConfig.json:164 leadership.root' };
  }
  if (ndbLeaderOrg && typeof ndbLeaderOrg === 'object') {
    const nl = ndbLeaderOrg;
    if (nl.root && typeof nl.root === 'string') return { displayName: String(nl.root), cite: 'ndbLeaderOrgConfig.json:3 root' };
    if (nl.root && typeof nl.root === 'object' && nl.root.displayName) return { displayName: String(nl.root.displayName), cite: 'ndbLeaderOrgConfig.json root' };
  }
  for (const [, info] of personInfo) {
    if (info.role && /vp/i.test(info.role)) return { displayName: info.displayName, handle: info.handle, role: info.role, cite: info.cite };
  }
  return null;
}

function getOrgResponsibilityChain(params) {
  const teamId = String(params.teamId || 'ndb').trim().toLowerCase() || 'ndb';
  const compositeLeadership = buildCompositeLeadership(params.teamLeadership, params.ndbLeaderOrg);
  let ownerDisplayName = String(params.ownerDisplayName || '').trim();
  let ownerHandle = params.ownerHandle ? String(params.ownerHandle).trim() : undefined;
  let ownerCite = '';
  let ownerSource = 'ownerDisplayName';
  let rawLead = params.jiraLead || null;
  let component = params.component ? String(params.component).trim() : null;

  if (component) {
    if (!derive) throw new Error('componentReportDerive.cjs not loaded');
    const res = derive.resolveComponentOwner(component, params.jiraLead || null, params.componentOwnership, compositeLeadership);
    ownerDisplayName = res.owner.displayName;
    ownerHandle = res.owner.handle;
    ownerCite = res.owner.cite;
    ownerSource = res.owner.source;
    rawLead = res.rawLead;
  } else if (ownerDisplayName || ownerHandle) {
    ownerDisplayName = ownerDisplayName || ownerHandle || '';
    ownerCite = ownerDisplayName ? `input ownerDisplayName[${ownerDisplayName}]` : `input ownerHandle[${ownerHandle}]`;
    ownerSource = ownerDisplayName ? 'ownerDisplayName' : 'ownerHandle';
  } else {
    ownerDisplayName = 'Unassigned';
    ownerCite = 'no input: ownerDisplayName/component missing';
    ownerSource = 'unassigned';
  }

  if (normalizeName(ownerDisplayName) === 'unassigned') {
    const { personInfo, parentMap } = buildPersonAndParentMaps(params.teamLeadership, params.ndbLeaderOrg);
    const chain = [{ displayName: 'Unassigned', level: 0, cite: ownerCite }];
    const exec = findExecInMaps(personInfo, parentMap, params.teamLeadership, params.ndbLeaderOrg);
    if (exec) chain.push({ displayName: exec.displayName, handle: exec.handle, role: exec.role, level: 1, cite: exec.cite });
    return { component, owner: { displayName: ownerDisplayName, handle: ownerHandle, source: ownerSource, cite: ownerCite }, chain, rawLead, leadershipSource: teamId === 'ndb' ? 'teamBoardConfig.json + ndbLeaderOrgConfig.json' : `teamBoardConfig.json teams[${teamId}]` };
  }

  const { personInfo, parentMap } = buildPersonAndParentMaps(params.teamLeadership, params.ndbLeaderOrg);
  let ownerRole;
  const ownerInfo = personInfo.get(normalizeName(ownerDisplayName)) || (ownerHandle ? personInfo.get(ownerHandle.toLowerCase()) : undefined);
  if (ownerInfo) ownerRole = ownerInfo.role;

  const chain = buildChainForOwner(ownerDisplayName, ownerHandle, ownerCite, ownerRole, personInfo, parentMap);

  return {
    component,
    owner: { displayName: (chain[0] && chain[0].displayName) || ownerDisplayName, handle: (chain[0] && chain[0].handle) || ownerHandle, source: ownerSource, cite: (chain[0] && chain[0].cite) || ownerCite },
    chain,
    rawLead,
    leadershipSource: teamId === 'ndb' ? 'teamBoardConfig.json + ndbLeaderOrgConfig.json' : `teamBoardConfig.json teams[${teamId}]`,
  };
}

module.exports = { normalizeName, buildPersonAndParentMaps, buildChainForOwner, getOrgResponsibilityChain, resolveLeaderFullName: resolveLeaderFullName };
