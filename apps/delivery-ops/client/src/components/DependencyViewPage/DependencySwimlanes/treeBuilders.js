import { MAX_DEPTH } from './constants';
import { isHomeKey, pickRicherIssue, stubFromLink, resolveOrStub } from './issueHelpers';
import { upstreamKeysFromIssue, linkLooksLikeBlocks, allDependencyLinkKeys } from './linkHelpers';

/**
 * Build a wait tree: node → waitsOn: [child trees…].
 * Multiple children = one ticket waiting on several (fan-out).
 */
export function buildWaitTree(node, resolve, depth, visited, homeProjects) {
  if (!node?.key) return null;
  if (depth >= MAX_DEPTH) {
    return {
      node: { key: '…', summary: 'continues', _truncated: true },
      waitsOn: [],
    };
  }
  if (visited.has(node.key)) {
    return { node, waitsOn: [] };
  }
  const nextVisited = new Set(visited);
  nextVisited.add(node.key);
  const ups = upstreamKeysFromIssue(node).filter((k) => !nextVisited.has(k));
  const waitsOn = ups
    .map((k) => buildWaitTree(resolveOrStub(k, resolve, homeProjects), resolve, depth + 1, nextVisited, homeProjects))
    .filter(Boolean);
  return { node, waitsOn };
}

/**
 * Build trees for "We wait on them":
 * Project → waits on → [them, …] → each may wait on → [someone, …]
 */
export function buildWeWaitTrees(blockers, projects, resolve, homeProjects) {
  const projectByKey = new Map();
  (projects || []).forEach((p) => {
    if (p?.key) projectByKey.set(p.key, p);
  });

  const projectToBlockers = new Map();

  const addPair = (projectKey, blockerKey) => {
    if (!projectKey || !blockerKey) return;
    if (!projectToBlockers.has(projectKey)) projectToBlockers.set(projectKey, new Set());
    projectToBlockers.get(projectKey).add(blockerKey);
  };

  (blockers || []).forEach((blocker) => {
    let paired = false;
    (blocker.links || []).forEach((link) => {
      if (!link?.key || !linkLooksLikeBlocks(link)) return;
      if (!isHomeKey(link.key, link.project, homeProjects)) return;
      addPair(link.key, blocker.key);
      paired = true;
      const fromLink = stubFromLink(link, homeProjects);
      const existing = projectByKey.get(link.key);
      const resolved = resolve(link.key);
      projectByKey.set(link.key, pickRicherIssue(pickRicherIssue(existing, fromLink), resolved));
    });
    (projects || []).forEach((proj) => {
      const hits = (proj.links || []).some(
        (l) => l.key === blocker.key && linkLooksLikeBlocks(l)
      );
      if (hits) {
        addPair(proj.key, blocker.key);
        paired = true;
        const resolved = resolve(proj.key);
        projectByKey.set(proj.key, pickRicherIssue(projectByKey.get(proj.key) || proj, resolved));
      }
    });
    if (!paired) {
      addPair(`_orphan_${blocker.key}`, blocker.key);
      projectByKey.set(`_orphan_${blocker.key}`, {
        key: `_orphan_${blocker.key}`,
        summary: 'Project link not in payload',
        orphan: true,
        links: [],
      });
    }
  });

  const out = [];

  projectToBlockers.forEach((blockerKeys, projectKey) => {
    const project = pickRicherIssue(projectByKey.get(projectKey), resolve(projectKey));
    if (!project) return;
    const visited = new Set([project.key]);
    // Fan-out: project waits on ALL direct blockers at once
    const waitsOn = [...blockerKeys]
      .map((bKey) => {
        const blocker = resolve(bKey);
        if (!blocker) return null;
        return buildWaitTree(blocker, resolve, 1, visited, homeProjects);
      })
      .filter(Boolean);

    out.push({
      project,
      tree: { node: project, waitsOn },
    });
  });

  return out.sort((a, b) =>
    String(a.project.summary || a.project.key).localeCompare(
      String(b.project.summary || b.project.key)
    )
  );
}

/**
 * They wait on us: Partner → waits on → [our tickets…] → each may wait on more.
 *
 * Q4 tickets ARE the waiters ("they"). Resolve "us" via directional upstream only.
 *
 * Peer NDB rules (avoids ERA-54087 ↔ ERA-68686 showing in both tabs, often inverted):
 * - Q3 blockers (we-wait "them") must never be they-wait roots
 * - Home ↔ home edges belong only in "We wait on them"
 */
export function buildTheyWaitTrees(q4Tickets, resolve, weBlockerKeys = null, homeProjects = []) {
  const q3Blockers = weBlockerKeys instanceof Set ? weBlockerKeys : new Set(weBlockerKeys || []);
  // partnerKey → Set of our ticket keys
  const partnerToOurs = new Map();

  const add = (partnerKey, ourKey) => {
    if (!partnerKey || !ourKey) return;
    if (!partnerToOurs.has(partnerKey)) partnerToOurs.set(partnerKey, new Set());
    partnerToOurs.get(partnerKey).add(ourKey);
  };

  (q4Tickets || []).forEach((ticket) => {
    if (!ticket?.key) return;

    // Already a Q3 blocker ("them" we wait on) — not a they-wait root
    if (q3Blockers.has(ticket.key)) return;

    // Directional: who does this Q4 ticket wait on that is on our home?
    let ourKeys = upstreamKeysFromIssue(ticket).filter((k) => isHomeKey(k, null, homeProjects));

    // Non-home partners only: incomplete wording → any home-key dependency link
    if (!ourKeys.length && !isHomeKey(ticket.key, ticket.project, homeProjects)) {
      ourKeys = allDependencyLinkKeys(ticket).filter((k) => isHomeKey(k, null, homeProjects));
    }

    // Peer ↔ Peer: "We wait on them" owns these edges exclusively
    if (isHomeKey(ticket.key, ticket.project, homeProjects)) {
      ourKeys = ourKeys.filter((ok) => !isHomeKey(ok, null, homeProjects));
    }

    if (!ourKeys.length) {
      if (!isHomeKey(ticket.key, ticket.project, homeProjects)) {
        partnerToOurs.set(ticket.key, new Set());
      }
      return;
    }
    ourKeys.forEach((ok) => add(ticket.key, ok));
  });

  const out = [];
  partnerToOurs.forEach((ourKeys, partnerKey) => {
    const solo = String(partnerKey).startsWith('_solo_');
    const partner = solo
      ? {
          key: partnerKey.replace(/^_solo_/, ''),
          summary: resolve(partnerKey.replace(/^_solo_/, ''))?.summary || 'Our ticket',
          orphan: true,
          _solo: true,
        }
      : resolveOrStub(partnerKey, resolve, homeProjects);

    const visited = new Set([partner.key]);
    const waitsOn = [...ourKeys]
      .map((ok) => {
        const ours = resolveOrStub(ok, resolve, homeProjects);
        return buildWaitTree(ours, resolve, 1, visited, homeProjects);
      })
      .filter(Boolean);

    if (!waitsOn.length && !solo) {
      waitsOn.push({
        node: {
          key: `_need_home_${partnerKey}`,
          summary: 'Our NDB ticket not on this partner\'s links',
          orphan: true,
        },
        waitsOn: [],
      });
    }

    out.push({
      project: partner,
      tree: { node: partner, waitsOn },
    });
  });

  return out.sort((a, b) =>
    String(a.project.summary || a.project.key).localeCompare(
      String(b.project.summary || b.project.key)
    )
  );
}
