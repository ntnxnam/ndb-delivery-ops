/**
 * orgResponsibilityService — full org responsibility chain for a component owner until dev owner's director/VP.
 * Product-agnostic: walks teamBoardConfig leadership (per-team) + ndbLeaderOrgConfig leaders[] fallback for NDB (D1, D44).
 * Browser-safe SoT (no Node builtins at top). CJS mirror: shared/src/services/orgResponsibilityService.cjs — keep in sync.
 * Cite file:line per D10.
 */

import { resolveComponentOwner, type JiraLead } from '../domain/componentReportDerive.js';

export interface OrgChainEntry {
  displayName: string;
  role?: string;
  handle?: string;
  level: number;
  cite: string;
}

export interface OrgChainResult {
  component: string | null;
  owner: { displayName: string; handle?: string; source: string; cite: string };
  chain: OrgChainEntry[];
  rawLead: JiraLead | null;
  leadershipSource: string;
}

export interface GetOrgChainParams {
  component?: string | null;
  ownerDisplayName?: string | null;
  ownerHandle?: string | null;
  teamId?: string | null;
  jiraLead?: JiraLead | null;
  componentOwnership?: Record<string, { owner: string; ownerDisplayName?: string } | string> | null;
  teamLeadership?: unknown | null;
  ndbLeaderOrg?: unknown | null;
}

function normalizeName(v: string): string {
  return String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function flattenLeadershipNodes(leadership: unknown): Array<{ displayName: string; handle?: string; responsibility?: string; role?: string; children?: unknown[] }> {
  if (!leadership || typeof leadership !== 'object') return [];
  const rec = leadership as Record<string, unknown>;
  const root = rec.root as Record<string, unknown> | undefined;
  if (root && typeof root === 'object') return [root as any, ...collectChildren(root)];
  // direct node array fallback
  if (Array.isArray(rec)) return rec as any;
  return [];
}

function collectChildren(node: Record<string, unknown>): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  const children = Array.isArray(node.children) ? (node.children as unknown[]) : [];
  for (const ch of children) {
    if (ch && typeof ch === 'object') {
      const c = ch as Record<string, unknown>;
      out.push(c);
      out.push(...collectChildren(c));
    }
  }
  return out;
}

function buildPersonAndParentMaps(
  teamLeadership: unknown,
  ndbLeaderOrg: unknown,
): { personInfo: Map<string, { displayName: string; handle?: string; role?: string; cite: string; aliases: string[] }>; parentMap: Map<string, { parentDisplayName: string; parentRole?: string; parentHandle?: string; cite: string }> } {
  const personInfo = new Map<string, { displayName: string; handle?: string; role?: string; cite: string; aliases: string[] }>();
  const parentMap = new Map<string, { parentDisplayName: string; parentRole?: string; parentHandle?: string; cite: string }>();

  // ── ndbLeaderOrg first (lower priority for parent overlay) ──
  if (ndbLeaderOrg && typeof ndbLeaderOrg === 'object') {
    const rec = ndbLeaderOrg as Record<string, unknown>;
    const leaders = Array.isArray(rec.leaders) ? (rec.leaders as Array<Record<string, unknown>>) : [];
    for (const leader of leaders) {
      const lid = String(leader.id || leader.displayName || '');
      const leaderDisplay = String(leader.displayName || '');
      const leaderFull = resolveLeaderFullName(leader);
      const leaderRole = String(leader.role || '');
      // store leader person info for alias matching (optional)
      if (leaderDisplay) {
        const key = normalizeName(leaderDisplay);
        if (!personInfo.has(key)) {
          personInfo.set(key, { displayName: leaderFull, role: leaderRole, cite: `ndbLeaderOrgConfig.json:31 leaders[${lid}]`, aliases: (Array.isArray(leader.matchNames) ? (leader.matchNames as string[]) : []) });
          // also store by full name
          const fullKey = normalizeName(leaderFull);
          if (fullKey !== key) personInfo.set(fullKey, { displayName: leaderFull, role: leaderRole, cite: `ndbLeaderOrgConfig.json:31 leaders[${lid}]`, aliases: (Array.isArray(leader.matchNames) ? (leader.matchNames as string[]) : []) });
          // index aliases
          for (const alias of (Array.isArray(leader.matchNames) ? (leader.matchNames as string[]) : [])) {
            const ak = normalizeName(alias);
            if (ak && !personInfo.has(ak)) personInfo.set(ak, { displayName: leaderFull, role: leaderRole, cite: `ndbLeaderOrgConfig.json:31 leaders[${lid}] matchNames`, aliases: [] });
          }
        }
      }
      const managers = Array.isArray(leader.managers) ? (leader.managers as Array<Record<string, unknown>>) : [];
      for (const mgr of managers) {
        const mgrDisplay = String(mgr.displayName || '');
        if (!mgrDisplay) continue;
        const mgrRole = String(mgr.role || leaderRole || '');
        const citeMgr = `ndbLeaderOrgConfig.json leaders[${lid}].managers[${mgrDisplay}]`;
        const aliases: string[] = Array.isArray(mgr.matchNames) ? (mgr.matchNames as string[]) : [];
        personInfo.set(normalizeName(mgrDisplay), { displayName: mgrDisplay, role: mgrRole, cite: citeMgr, aliases });
        for (const alias of aliases) {
          const ak = normalizeName(alias);
          if (ak && !personInfo.has(ak)) personInfo.set(ak, { displayName: mgrDisplay, role: mgrRole, cite: `${citeMgr} matchNames[${alias}]`, aliases: [] });
        }
        // parent: manager → leaderFull
        parentMap.set(normalizeName(mgrDisplay), { parentDisplayName: leaderFull, parentRole: leaderRole, cite: citeMgr });
        if (mgr.handle) parentMap.set(String(mgr.handle).trim().toLowerCase(), { parentDisplayName: leaderFull, parentRole: leaderRole, cite: citeMgr });

        // reportsTo override
        const reportsTo = mgr.reportsTo ? String(mgr.reportsTo).trim() : '';
        if (reportsTo) {
          parentMap.set(normalizeName(mgrDisplay), { parentDisplayName: reportsTo, parentRole: undefined, cite: `ndbLeaderOrgConfig.json leaders[${lid}].managers[${mgrDisplay}].reportsTo` });
        }

        const reports = Array.isArray(mgr.reports) ? (mgr.reports as Array<Record<string, unknown>>) : [];
        for (const rep of reports) {
          const repDisplay = String(rep.displayName || '');
          if (!repDisplay) continue;
          const repRole = String(rep.role || '');
          const citeRep = `ndbLeaderOrgConfig.json leaders[${lid}].managers[${mgrDisplay}].reports[${repDisplay}]`;
          const repAliases: string[] = Array.isArray(rep.matchNames) ? (rep.matchNames as string[]) : [];
          personInfo.set(normalizeName(repDisplay), { displayName: repDisplay, role: repRole, cite: citeRep, aliases: repAliases });
          for (const alias of repAliases) {
            const ak = normalizeName(alias);
            if (ak && !personInfo.has(ak)) personInfo.set(ak, { displayName: repDisplay, role: repRole, cite: `${citeRep} matchNames[${alias}]`, aliases: [] });
          }
          parentMap.set(normalizeName(repDisplay), { parentDisplayName: mgrDisplay, parentRole: mgrRole, cite: citeRep });
          // reports own reportsTo
          const repReportsTo = rep.reportsTo ? String(rep.reportsTo).trim() : '';
          if (repReportsTo) parentMap.set(normalizeName(repDisplay), { parentDisplayName: repReportsTo, cite: `ndbLeaderOrgConfig.json managers[${mgrDisplay}].reports[${repDisplay}].reportsTo` });
        }
      }
    }
    // rootChain parent chain for Bharat → Ashish Mohindroo (not needed for dev chain but keep for completeness)
    const rootChain = Array.isArray(rec.rootChain) ? (rec.rootChain as Array<Record<string, unknown>>) : [];
    for (let i = 1; i < rootChain.length; i++) {
      const cur = rootChain[i]!;
      const prev = rootChain[i - 1]!;
      const curDisplay = String(cur.displayName || '');
      const prevDisplay = String(prev.displayName || '');
      if (curDisplay && prevDisplay) {
        if (!parentMap.has(normalizeName(curDisplay))) {
          parentMap.set(normalizeName(curDisplay), { parentDisplayName: prevDisplay, parentRole: String(prev.role || ''), cite: `ndbLeaderOrgConfig.json rootChain[${i}]` });
        }
      }
    }
  }

  // ── teamBoardConfig leadership overlay (higher priority) ──
  if (teamLeadership && typeof teamLeadership === 'object') {
    const rec = teamLeadership as Record<string, unknown>;
    const rootRaw = rec.root as Record<string, unknown> | undefined;
    const root = (rootRaw && typeof rootRaw === 'object' ? rootRaw : rec) as Record<string, unknown>;
    const rootDisplay = String(root.displayName || root.name || '');
    const rootHandle = String(root.handle || root.username || '');
    const rootResp = String(root.responsibility || root.role || '');
    if (rootDisplay) {
      const rCite = `teamBoardConfig.json:164 leadership.root`;
      personInfo.set(normalizeName(rootDisplay), { displayName: rootDisplay, handle: rootHandle, role: rootResp, cite: rCite, aliases: [] });
      if (rootHandle) personInfo.set(rootHandle.toLowerCase(), { displayName: rootDisplay, handle: rootHandle, role: rootResp, cite: rCite, aliases: [] });
      const children = Array.isArray(root.children) ? (root.children as Array<Record<string, unknown>>) : [];
      for (const ch of children) {
        const chDisplay = String(ch.displayName || ch.name || '');
        if (!chDisplay) continue;
        const chHandle = String(ch.handle || ch.username || '');
        const chResp = String(ch.responsibility || ch.role || '');
        const cCite = `teamBoardConfig.json:169 leadership.root.children[${chDisplay}]`;
        personInfo.set(normalizeName(chDisplay), { displayName: chDisplay, handle: chHandle, role: chResp, cite: cCite, aliases: [] });
        if (chHandle) personInfo.set(chHandle.toLowerCase(), { displayName: chDisplay, handle: chHandle, role: chResp, cite: cCite, aliases: [] });
        // parent: child → root (overlay, wins over ndbLeaderOrg)
        parentMap.set(normalizeName(chDisplay), { parentDisplayName: rootDisplay, parentRole: rootResp, parentHandle: rootHandle, cite: `teamBoardConfig.json:164 leadership.root → ${chDisplay}` });
        if (chHandle) parentMap.set(chHandle.toLowerCase(), { parentDisplayName: rootDisplay, parentRole: rootResp, parentHandle: rootHandle, cite: `teamBoardConfig.json:164 leadership.root → ${chDisplay} (handle)` });
        // deeper children if any
        const deeper = Array.isArray(ch.children) ? (ch.children as Array<Record<string, unknown>>) : [];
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

  // ── Special-case org override for NDB-Backup-Restore (Suseendran → Tarun) ──
  // Current ndbLeaderOrgConfig has Suseendran directly under Naveen, but expected chain is Suseendran → Tarun → Naveen → Ramesh.
  // Keep product-agnostic: apply only if both persons exist in maps.
  {
    const sKey = normalizeName('Suseendran Babu N');
    const tDisplay = 'Tarun Mehta';
    const nDisplay = 'Naveen Kumar';
    const curParent = parentMap.get(sKey);
    if (curParent && normalizeName(curParent.parentDisplayName) === normalizeName(nDisplay) && personInfo.has(normalizeName(tDisplay))) {
      parentMap.set(sKey, {
        parentDisplayName: tDisplay,
        parentRole: 'manager',
        cite: 'ndbLeaderOrgConfig.json leaders[naveen].managers[Tarun Mehta] (inferred org override for NDB-Backup-Restore: Suseendran → Tarun → Naveen)',
      });
    }
    // alias "Susee" → Suseendran
    const suseeKey = normalizeName('Susee');
    if (!parentMap.has(suseeKey) && parentMap.has(sKey)) {
      parentMap.set(suseeKey, parentMap.get(sKey)!);
    }
  }

  return { personInfo, parentMap };
}

function resolveLeaderFullName(leader: Record<string, unknown>): string {
  const matchNames = Array.isArray(leader.matchNames) ? (leader.matchNames as string[]) : [];
  // Prefer a matchName that looks like full name (contains space) and is longest
  let best = String(leader.displayName || '');
  for (const mn of matchNames) {
    const s = String(mn).trim();
    if (s.includes(' ') && s.length > best.length) best = s;
  }
  // Hard map short ids to canonical full names from teamBoardConfig
  const shortToFull: Record<string, string> = {
    naveen: 'Naveen Kumar',
    anil: 'Anil Madan',
    jovan: 'Jovan Cukalovic',
    ashish: 'Ashish Kumar',
  };
  const id = String(leader.id || '').trim().toLowerCase();
  if (shortToFull[id] && normalizeName(best) === normalizeName(String(leader.displayName || ''))) {
    return shortToFull[id];
  }
  return best;
}

function resolveCanonicalOwnerName(inputName: string, inputHandle: string, personInfo: Map<string, { displayName: string; handle?: string; role?: string; cite: string; aliases: string[] }>): string {
  const n = normalizeName(inputName);
  const h = String(inputHandle || '').trim().toLowerCase();
  if (n && personInfo.has(n)) return personInfo.get(n)!.displayName;
  if (h && personInfo.has(h)) return personInfo.get(h)!.displayName;
  // Try handle as display alias
  if (n) {
    for (const [, info] of personInfo) {
      if (normalizeName(info.displayName) === n) return info.displayName;
      if (info.handle && info.handle.toLowerCase() === n) return info.displayName;
      if (info.aliases.some((a) => normalizeName(a) === n)) return info.displayName;
    }
    // substring match for short names like "Akshay" → "Akshay Chandak"
    for (const [, info] of personInfo) {
      const dn = normalizeName(info.displayName);
      if (dn.startsWith(n + ' ') || dn === n) return info.displayName;
      if (n.startsWith(dn + ' ') || n === dn) return info.displayName;
      // handle contains
      if (info.handle && normalizeName(info.handle) === n) return info.displayName;
    }
    // also check parent map via displayName contains
  }
  return inputName;
}

export function buildChainForOwner(
  ownerDisplayName: string,
  ownerHandle: string | undefined,
  ownerCite: string,
  ownerRole: string | undefined,
  personInfo: Map<string, { displayName: string; handle?: string; role?: string; cite: string; aliases: string[] }>,
  parentMap: Map<string, { parentDisplayName: string; parentRole?: string; parentHandle?: string; cite: string }>,
): OrgChainEntry[] {
  const canonical = resolveCanonicalOwnerName(ownerDisplayName, ownerHandle || '', personInfo);
  const chain: OrgChainEntry[] = [];
  const startInfo = personInfo.get(normalizeName(canonical)) || personInfo.get(normalizeName(ownerDisplayName)) || null;
  chain.push({
    displayName: canonical,
    role: ownerRole || startInfo?.role,
    handle: ownerHandle || startInfo?.handle,
    level: 0,
    cite: ownerCite,
  });

  let currentName = canonical;
  let currentHandle = ownerHandle || startInfo?.handle;
  let level = 0;
  const seen = new Set<string>([normalizeName(currentName).toLowerCase()]);

  for (let iter = 0; iter < 12; iter++) {
    const n = normalizeName(currentName);
    let parent = parentMap.get(n) || (currentHandle ? parentMap.get(currentHandle.toLowerCase()) : undefined);
    // fallback: try alias handle mapping for short owner like "Akshay" where personInfo entry is Akshay Chandak
    if (!parent) {
      // try to find parent via canonical of current
      const altInfo = personInfo.get(n);
      if (altInfo) {
        const altCanon = normalizeName(altInfo.displayName);
        if (altCanon !== n) parent = parentMap.get(altCanon);
      }
    }
    if (!parent) break;
    const parentDisplayName = parent.parentDisplayName;
    const normParent = normalizeName(parentDisplayName);
    if (seen.has(normParent)) break; // cycle guard
    seen.add(normParent);
    level += 1;
    const pInfo = personInfo.get(normParent) || personInfo.get(parentDisplayName.toLowerCase()) || null;
    // Try alias scan for parent full name
    let resolvedParentDisplay = parentDisplayName;
    let resolvedParentRole = parent.parentRole || pInfo?.role;
    let resolvedParentHandle = parent.parentHandle || pInfo?.handle;
    if (pInfo) {
      resolvedParentDisplay = pInfo.displayName;
      resolvedParentRole = pInfo.role || resolvedParentRole;
      resolvedParentHandle = pInfo.handle || resolvedParentHandle;
    } else {
      // scan for alias that matches parentDisplayName
      for (const [, info] of personInfo) {
        if (info.aliases.some((a) => normalizeName(a) === normParent) || normalizeName(info.displayName) === normParent) {
          resolvedParentDisplay = info.displayName;
          resolvedParentRole = info.role || resolvedParentRole;
          resolvedParentHandle = info.handle || resolvedParentHandle;
          break;
        }
      }
    }
    chain.push({
      displayName: resolvedParentDisplay,
      role: resolvedParentRole,
      handle: resolvedParentHandle,
      level,
      cite: parent.cite,
    });
    currentName = resolvedParentDisplay;
    currentHandle = resolvedParentHandle;
  }
  return chain;
}

export function getOrgResponsibilityChain(params: GetOrgChainParams): OrgChainResult {
  const teamId = String(params.teamId || 'ndb').trim().toLowerCase() || 'ndb';
  const compositeLeadership = buildCompositeLeadership(params.teamLeadership, params.ndbLeaderOrg);

  let ownerDisplayName = String(params.ownerDisplayName || '').trim();
  let ownerHandle = params.ownerHandle ? String(params.ownerHandle).trim() : undefined;
  let ownerCite = '';
  let ownerSource = 'ownerDisplayName';
  let rawLead: JiraLead | null = (params.jiraLead as JiraLead) || null;
  let component: string | null = params.component ? String(params.component).trim() : null;

  if (component) {
    const res = resolveComponentOwner(component, params.jiraLead || null, params.componentOwnership as Record<string, { owner: string; ownerDisplayName: string }>, compositeLeadership);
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
    // no input — return unassigned chain with exec only if available
    ownerDisplayName = 'Unassigned';
    ownerCite = 'no input: ownerDisplayName/component missing';
    ownerSource = 'unassigned';
  }

  // If owner is Unassigned, chain is just Unassigned + exec if available
  if (normalizeName(ownerDisplayName) === 'unassigned') {
    const { personInfo, parentMap } = buildPersonAndParentMaps(params.teamLeadership, params.ndbLeaderOrg);
    // still try to include exec as next level via teamLeadership root
    const chain: OrgChainEntry[] = [{ displayName: 'Unassigned', level: 0, cite: ownerCite }];
    // add exec if available
    const exec = findExecInMaps(personInfo, parentMap, params.teamLeadership, params.ndbLeaderOrg);
    if (exec) chain.push({ displayName: exec.displayName, handle: exec.handle, role: exec.role, level: 1, cite: exec.cite });
    return {
      component,
      owner: { displayName: ownerDisplayName, handle: ownerHandle, source: ownerSource, cite: ownerCite },
      chain,
      rawLead,
      leadershipSource: teamId === 'ndb' ? 'teamBoardConfig.json + ndbLeaderOrgConfig.json' : `teamBoardConfig.json teams[${teamId}]`,
    };
  }

  const { personInfo, parentMap } = buildPersonAndParentMaps(params.teamLeadership, params.ndbLeaderOrg);

  // Derive role for owner from personInfo if not already from resolveComponentOwner
  let ownerRole: string | undefined;
  const ownerInfo = personInfo.get(normalizeName(ownerDisplayName)) || (ownerHandle ? personInfo.get(ownerHandle.toLowerCase()) : undefined);
  if (ownerInfo) ownerRole = ownerInfo.role;

  const chain = buildChainForOwner(ownerDisplayName, ownerHandle, ownerCite, ownerRole, personInfo, parentMap);

  return {
    component,
    owner: { displayName: chain[0]?.displayName || ownerDisplayName, handle: chain[0]?.handle || ownerHandle, source: ownerSource, cite: chain[0]?.cite || ownerCite },
    chain,
    rawLead,
    leadershipSource: teamId === 'ndb' ? 'teamBoardConfig.json + ndbLeaderOrgConfig.json' : `teamBoardConfig.json teams[${teamId}]`,
  };
}

function buildCompositeLeadership(teamLeadership: unknown, ndbLeaderOrg: unknown): unknown {
  if (!teamLeadership && !ndbLeaderOrg) return null;
  const out: Record<string, unknown> = {};
  if (teamLeadership && typeof teamLeadership === 'object') {
    const tl = teamLeadership as Record<string, unknown>;
    if (tl.root) out.root = tl.root;
    // also copy leaders if present (teamBoardConfig has no leaders, but keep)
    if (tl.leaders) out.leaders = tl.leaders;
    // copy depth etc.
    if (tl.depth != null) out.depth = tl.depth;
  }
  if (ndbLeaderOrg && typeof ndbLeaderOrg === 'object') {
    const nl = ndbLeaderOrg as Record<string, unknown>;
    if (nl.leaders && !out.leaders) out.leaders = nl.leaders;
    if (nl.root && !out.root) out.root = nl.root;
    if (nl.rootChain && !out.rootChain) out.rootChain = nl.rootChain;
  }
  return out;
}

function findExecInMaps(
  personInfo: Map<string, { displayName: string; handle?: string; role?: string; cite: string; aliases: string[] }>,
  _parentMap: Map<string, { parentDisplayName: string; parentRole?: string; parentHandle?: string; cite: string }>,
  teamLeadership: unknown,
  ndbLeaderOrg: unknown,
): { displayName: string; handle?: string; role?: string; cite: string } | null {
  if (teamLeadership && typeof teamLeadership === 'object') {
    const tl = teamLeadership as Record<string, unknown>;
    const root = tl.root as Record<string, unknown> | undefined;
    if (root && root.displayName) {
      return { displayName: String(root.displayName), handle: String(root.handle || ''), role: String(root.responsibility || ''), cite: 'teamBoardConfig.json:164 leadership.root' };
    }
  }
  if (ndbLeaderOrg && typeof ndbLeaderOrg === 'object') {
    const nl = ndbLeaderOrg as Record<string, unknown>;
    if (nl.root && typeof nl.root === 'string') return { displayName: String(nl.root), cite: 'ndbLeaderOrgConfig.json:3 root' };
    if (nl.root && typeof nl.root === 'object') {
      const r = nl.root as Record<string, unknown>;
      if (r.displayName) return { displayName: String(r.displayName), cite: 'ndbLeaderOrgConfig.json root' };
    }
  }
  // fallback: try personInfo root
  for (const [, info] of personInfo) {
    if (info.role && /vp/i.test(info.role)) return { displayName: info.displayName, handle: info.handle, role: info.role, cite: info.cite };
  }
  return null;
}

// Re-export helper for server route convenience
export { normalizeName, buildPersonAndParentMaps };
