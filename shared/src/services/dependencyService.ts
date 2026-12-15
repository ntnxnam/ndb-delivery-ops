/**
 * dependencyService — cross-team dependency graph (per D18).
 *
 * Provides:
 *   - upstreamOf / downstreamOf (BFS walk via issuelinks, with maxDepth + maxNodes budget)
 *   - teamGraph (release-level: aggregated by team via productService component→team mapping)
 *   - classifyCompanionBundle / detectMisusedBlocks (taxonomy helpers per §6 — called by dependency agent)
 *
 * Cross-references:
 *   - DECISIONS.md → D18
 *   - agent-pack/lighthouse/identity/specialists/dependency-specialist.md
 *   - agent-pack/lighthouse/workflows/dependency-graph.md
 *   - agent-pack/lighthouse/context/domain/dependency_rule.md
 *   - agent-pack/lighthouse/skills/dependency-walk/SKILL.md
 *   - docs/plans/lighthouse-rearchitect-plan.md §6
 */

import type { JiraConnector } from '../connectors/jiraConnector.js';
import type { ProductService } from './productService.js';
import type { Citation } from '../types/release.js';

export interface DependencyServiceOptions {
  jira: JiraConnector;
  products: ProductService;
}

export interface DepGraphNode {
  key: string;
  summary: string;
  status: string;
  team?: string;
  release?: string;
  crossRelease?: boolean;
}

export interface DepGraphEdge {
  from: string;
  to: string;
  linkType: string;
  inferred: boolean;
  sourceLink?: string;
  crossRelease?: boolean;
}

export interface DepGraph {
  startKey: string;
  direction: 'upstream' | 'downstream';
  nodes: DepGraphNode[];
  edges: DepGraphEdge[];
  teams: string[];
  maxDepth: number;
  actualDepth: number;
  truncated: boolean;
  cycles: Array<{ from: string; to: string }>;
  inferredCount: number;
  refreshedAt: string;
  citations: Citation[];
}

export interface TeamGraph {
  nodes: string[];
  edges: Array<{ from: string; to: string; weight: number }>;
  citations: Citation[];
}

export interface CompanionBundle {
  parentKey: string;
  members: string[];
  release: string;
  reason: string;
}

export interface HygieneFault {
  kind: 'misusedBlocks';
  edge: DepGraphEdge;
  suggestion: string;
  reason: string;
}

export class DependencyService {
  private jira: JiraConnector;
  private products: ProductService;

  constructor(opts: DependencyServiceOptions) {
    this.jira = opts.jira;
    this.products = opts.products;
  }

  /**
   * Walk upstream from `startKey` following `is blocked by` links.
   * Budget: maxDepth caps BFS depth, maxNodes caps total nodes visited.
   * truncated = true if either cap hit with frontier remaining.
   */
  async upstreamOf(
    startKey: string,
    maxDepth = 5,
    maxNodes = 500,
  ): Promise<DepGraph> {
    return this.walk(startKey, 'upstream', maxDepth, maxNodes);
  }

  /**
   * Walk downstream from `startKey` following `blocks` links.
   */
  async downstreamOf(
    startKey: string,
    maxDepth = 5,
    maxNodes = 500,
  ): Promise<DepGraph> {
    return this.walk(startKey, 'downstream', maxDepth, maxNodes);
  }

  /**
   * Team-aggregated dependency graph for a release.
   *
   * Pulls all open tickets in the release (Group 1 by default — callers may
   * expand to Groups 1+2+3 via payloadJqlService and pass the resulting keys),
   * resolves each ticket's team via productService.getTeamForTicket, and
   * aggregates: which teams block which other teams.
   *
   * Edges weighted by blocker count, sorted most-blocking first.
   */
  async teamGraph(
    productId: string,
    releaseName: string,
  ): Promise<TeamGraph> {
    // Build release base JQL via the 6-bucket union when we have a productId.
    // Fall back to a simple fixVersion scan if productService lookup fails.
    // Build release base JQL via the 6-bucket union — product-scoped when productId is known.
    // Prefer engineering payload (project = <product.projectKey>) to keep JQL tenant-aware
    // per D1/D36; fall back to cross-team release payload, then to fixVersion scan.
    let jql: string;
    try {
      const { buildEngineeringPayloadJql, buildReleasePayloadJql } = await import('./payloadJqlService.js');
      try {
        const product = this.products.getProduct(productId);
        if (product?.projectKey) {
          jql = buildEngineeringPayloadJql(releaseName, { projectKey: product.projectKey });
        } else {
          jql = buildReleasePayloadJql(releaseName);
        }
      } catch (productErr) {
        console.warn(`[dependencyService.teamGraph] product lookup failed for ${productId}:`, productErr);
        jql = buildReleasePayloadJql(releaseName);
      }
    } catch (err) {
      console.warn('[dependencyService.teamGraph] payloadJqlService import/build failed:', err);
      jql = `fixVersion = "${releaseName}" AND statusCategory != Done`;
    }

    const issues = await this.jira.searchAll(jql, 'key,summary,status,issuelinks,components,fixVersions,labels');
    if (!issues.length) {
      return {
        nodes: [],
        edges: [],
        citations: [
          {
            kind: 'data-source',
            label: `dependencyService.teamGraph(${productId}, ${releaseName})`,
            reference: jql,
          },
        ],
      };
    }

    // Aggregate team → team edges
    const teamEdgeCounts = new Map<string, number>(); // "fromTeam|toTeam" → weight
    const allTeams = new Set<string>();

    for (const issue of issues) {
      const fld = (issue.fields ?? {}) as Record<string, unknown>;
      const key = String(issue.key ?? '');
      const components = (fld.components as Array<{ name: string }> | undefined) ?? [];
      const srcTeam = components[0]?.name ?? this.resolveTeam(productId, { key, components } as unknown as Record<string, unknown>);
      if (srcTeam) allTeams.add(srcTeam);

      const issuelinks = (fld.issuelinks as Array<{
        id: string;
        type: { name: string; inward: string; outward: string };
        inwardIssue?: { key: string; fields?: { components?: Array<{ name: string }> } };
        outwardIssue?: { key: string; fields?: { components?: Array<{ name: string }> } };
      }> | undefined) ?? [];

      for (const link of issuelinks) {
        // For teamGraph: count "is blocked by" as edge from blocker team → our team
        // and "blocks" as edge from our team → blocked team. Use inwardIssue/outwardIssue.
        let blockerTeam: string | undefined;
        let blockedTeam: string | undefined;

        if (link.inwardIssue && link.type.inward === 'is blocked by') {
          // This issue is blocked by inwardIssue → inwardIssue blocks us
          const blockerKey = link.inwardIssue.key;
          // Prefer expanded fields, fall back to key prefix heuristic
          const blockerComponents = link.inwardIssue.fields?.components ?? [];
          if (blockerKey) {
            blockerTeam = (blockerComponents as Array<{ name: string }>)[0]?.name ?? blockerKey.split('-')[0];
          }
          blockedTeam = srcTeam;
        } else if (link.outwardIssue && link.type.outward === 'blocks') {
          blockerTeam = srcTeam;
          const blockedKey = link.outwardIssue.key;
          const blockedComponents = link.outwardIssue.fields?.components ?? [];
          blockedTeam = (blockedComponents as Array<{ name: string }>)[0]?.name ?? blockedKey?.split('-')[0];
        }

        if (blockerTeam && blockedTeam && blockerTeam !== blockedTeam) {
          allTeams.add(blockerTeam);
          allTeams.add(blockedTeam);
          const edgeKey = `${blockerTeam}|${blockedTeam}`;
          teamEdgeCounts.set(edgeKey, (teamEdgeCounts.get(edgeKey) ?? 0) + 1);
        }
      }
    }

    const edges = [...teamEdgeCounts.entries()]
      .map(([k, weight]) => {
        const [from, to] = k.split('|');
        return { from, to, weight };
      })
      .sort((a, b) => b.weight - a.weight);

    return {
      nodes: [...allTeams],
      edges,
      citations: [
        {
          kind: 'data-source',
          label: `dependencyService.teamGraph(${productId}, ${releaseName})`,
          reference: jql,
        },
      ],
    };
  }

  /**
   * Classify companion co-development bundles (not dependency edges) per §6.2.
   *
   * Two tickets are companion co-development when all three hold:
   *   1. Same fixVersion
   *   2. Same parent FEAT/Initiative via parent or issuelinks hierarchy
   *   3. Paired team (components map to teams paired on that parent per teamBoardConfig)
   *
   * When matched, the Blocks edge is reclassified as a companion bundle — co-development, not waiting.
   * Returns bundles: { parentKey, members, release, reason } grouped by parent.
   *
   * This is a heuristic, not JQL — caller provides `nodes` (with fixVersions/parent/components)
   * and `edges`; we check each edge against the three conditions.
   */
  classifyCompanionBundle(
    edges: DepGraphEdge[],
    nodes: Map<string, Record<string, unknown>>,
    _teamBoardConfig?: unknown,
  ): CompanionBundle[] {
    const bundles = new Map<string, CompanionBundle>(); // parentKey → bundle

    for (const edge of edges) {
      const fromFields = nodes.get(edge.from);
      const toFields = nodes.get(edge.to);
      if (!fromFields || !toFields) continue;

      const fromFix = ((fromFields.fixVersions as Array<{ name: string }> | undefined) ?? [])[0]?.name;
      const toFix = ((toFields.fixVersions as Array<{ name: string }> | undefined) ?? [])[0]?.name;
      if (!fromFix || !toFix || fromFix !== toFix) continue; // condition 1: same fixVersion

      const fromParent = (fromFields as { parent?: { key?: string } }).parent?.key
        ?? (fromFields as { 'Parent Link'?: string })['Parent Link'];
      const toParent = (toFields as { parent?: { key?: string } }).parent?.key
        ?? (toFields as { 'Parent Link'?: string })['Parent Link'];
      if (!fromParent || !toParent || fromParent !== toParent) continue; // condition 2: same parent

      // Condition 3: paired team — components map to different teams (co-developing)
      const fromComp = ((fromFields.components as Array<{ name: string }> | undefined) ?? [])[0]?.name;
      const toComp = ((toFields.components as Array<{ name: string }> | undefined) ?? [])[0]?.name;
      if (!fromComp || !toComp || fromComp === toComp) continue;

      // All three matched → companion bundle
      const existing = bundles.get(fromParent);
      if (existing) {
        if (!existing.members.includes(edge.from)) existing.members.push(edge.from);
        if (!existing.members.includes(edge.to)) existing.members.push(edge.to);
      } else {
        bundles.set(fromParent, {
          parentKey: fromParent,
          members: [edge.from, edge.to],
          release: fromFix,
          reason: 'same fixVersion + same parent + paired team',
        });
      }
    }

    return [...bundles.values()];
  }

  /**
   * Detect misused Blocks — should probably be Relates per §6.3.
   *
   * Signal: Blocks edge that looks like Relates when:
   *   - No wait semantics (both Done, or target is informational/doc bug referenced as FYI)
   *   - Cross-product doc/config mention without delivery dependency
   *   - Team-internal modelled as Blocks between same team's tickets
   *
   * Returns faults: { kind:'misusedBlocks', edge, suggestion:'Relates to', reason }
   * Never auto-migrates — suggest only, owner approves.
   */
  detectMisusedBlocks(
    edges: DepGraphEdge[],
    nodes: Map<string, Record<string, unknown>>,
  ): HygieneFault[] {
    const faults: HygieneFault[] = [];

    for (const edge of edges) {
      if (edge.linkType !== 'blocks' && edge.linkType !== 'is blocked by') continue;

      const fromFields = nodes.get(edge.from);
      const toFields = nodes.get(edge.to);
      if (!fromFields || !toFields) continue;

      const fromStatus = (fromFields as { status?: { name?: string } }).status?.name;
      const toStatus = (toFields as { status?: { name?: string } }).status?.name;

      // Heuristic 1: both Done — no wait semantics remaining
      if (fromStatus === 'Done' && toStatus === 'Done') {
        faults.push({
          kind: 'misusedBlocks',
          edge,
          suggestion: 'Relates to',
          reason: 'both tickets Done — no wait semantics remaining',
        });
        continue;
      }

      // Heuristic 2: team-internal (same component) modelled as Blocks for tracking convenience
      const fromComp = ((fromFields.components as Array<{ name: string }> | undefined) ?? [])[0]?.name;
      const toComp = ((toFields.components as Array<{ name: string }> | undefined) ?? [])[0]?.name;
      if (fromComp && toComp && fromComp === toComp) {
        const fromSummary = String(fromFields.summary ?? '').toLowerCase();
        const toSummary = String(toFields.summary ?? '').toLowerCase();
        // Only flag if summaries suggest informational reference, not hard wait
        if (fromSummary.includes('see also') || toSummary.includes('see also')
          || fromSummary.includes('fyi') || toSummary.includes('fyi')) {
          faults.push({
            kind: 'misusedBlocks',
            edge,
            suggestion: 'Relates to',
            reason: 'team-internal informational reference modelled as Blocks',
          });
          continue;
        }
      }

      // Heuristic 3: doc/config mention without delivery dependency
      const fromIssueType = (fromFields as { issuetype?: { name?: string } }).issuetype?.name;
      const toIssueType = (toFields as { issuetype?: { name?: string } }).issuetype?.name;
      if ((fromIssueType === 'Documentation' || toIssueType === 'Documentation')
        || (fromIssueType === 'Sub-task' && String(fromFields.summary ?? '').toLowerCase().includes('doc'))) {
        faults.push({
          kind: 'misusedBlocks',
          edge,
          suggestion: 'Relates to',
          reason: 'cross-product doc/config mention without delivery dependency',
        });
      }
    }

    return faults;
  }

  // ── internals ─────────────────────────────────────────────────────────────

  private resolveTeam(_productId: string, _ticket: Record<string, unknown>): string | undefined {
    // TODO(weave/lighthouse-rearchitect#resolveTeam): ProductService.getTeamForTicket not yet
    // implemented — team = components[0].name fallback. When added, wire:
    //   return this.products.getTeamForTicket(productId, ticket)
    // Track: https://jira.nutanix.com/browse/FEAT-XXX (teamBoardConfig component→team mapping).
    return undefined;
  }

  private async walk(
    startKey: string,
    direction: 'upstream' | 'downstream',
    maxDepth: number,
    maxNodes: number,
  ): Promise<DepGraph> {
    const visited = new Set<string>();
    const nodes: Map<string, DepGraphNode> = new Map();
    const edges: DepGraphEdge[] = [];
    const cycles: Array<{ from: string; to: string }> = [];
    const teams = new Set<string>();
    let actualDepth = 0;
    let nodesVisited = 0;

    // BFS frontier
    let frontier: Array<{ key: string; depth: number }> = [{ key: startKey, depth: 0 }];
    let hitMaxNodes = false;

    while (frontier.length) {
      const next: Array<{ key: string; depth: number }> = [];
      for (const { key, depth } of frontier) {
        if (visited.has(key)) {
          // Treat any re-visit during BFS as a cycle indicator.
          cycles.push({ from: 'visited', to: key });
          continue;
        }
        if (nodesVisited >= maxNodes) {
          hitMaxNodes = true;
          continue;
        }
        visited.add(key);
        nodesVisited++;
        actualDepth = Math.max(actualDepth, depth);

        const issue = await this.jira.getIssue(key, [
          'summary',
          'status',
          'issuelinks',
          'components',
          'fixVersions',
        ]);
        const fld = issue.fields ?? {};
        const summary = String(fld.summary ?? '');
        const status = (fld.status as { name?: string } | undefined)?.name ?? '';
        const components = (fld.components as Array<{ name: string }> | undefined) ?? [];
        const release = ((fld.fixVersions as Array<{ name: string }> | undefined) ?? [])[0]?.name;
        // Resolve team via productService if available, else fall back to component name
        const team = components[0]?.name ?? this.resolveTeam('', { key, fields: fld });
        if (team) teams.add(team);
        nodes.set(key, { key, summary, status, team, release });

        if (depth >= maxDepth) continue;

        // Find the right link direction.
        const issuelinks = ((fld.issuelinks as Array<unknown> | undefined) ?? []) as Array<{
          id: string;
          type: { name: string; inward: string; outward: string };
          inwardIssue?: { key: string };
          outwardIssue?: { key: string };
        }>;
        for (const link of issuelinks) {
          let nextKey: string | undefined;
          let linkType = '';
          if (direction === 'upstream' && link.inwardIssue && link.type.inward === 'is blocked by') {
            nextKey = link.inwardIssue.key;
            linkType = 'is blocked by';
          } else if (
            direction === 'downstream' &&
            link.outwardIssue &&
            link.type.outward === 'blocks'
          ) {
            nextKey = link.outwardIssue.key;
            linkType = 'blocks';
          }
          if (!nextKey) continue;
          edges.push({
            from: key,
            to: nextKey,
            linkType,
            inferred: false,
            sourceLink: `issuelink#${link.id}`,
          });
          if (!visited.has(nextKey)) {
            next.push({ key: nextKey, depth: depth + 1 });
          }
        }
      }
      frontier = next;
      if (hitMaxNodes) break;
    }

    // Truncated if either depth cap hit with frontier remaining, or maxNodes hit
    const truncated = (actualDepth >= maxDepth && frontier.length > 0) || hitMaxNodes;
    return {
      startKey,
      direction,
      nodes: [...nodes.values()],
      edges,
      teams: [...teams],
      maxDepth,
      actualDepth,
      truncated,
      cycles,
      inferredCount: 0,
      refreshedAt: new Date().toISOString(),
      citations: [
        { kind: 'data-source', label: `dependencyService.${direction}Of(${startKey})`, reference: startKey },
      ],
    };
  }
}
