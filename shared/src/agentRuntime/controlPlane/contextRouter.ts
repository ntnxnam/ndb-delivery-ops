import type {
  ContextArtifact,
  ContextSelection,
  GoalContract,
  OmittedArtifact,
  RouteContextInput,
} from './types.js';
import { looksLikePath, matchesAnyGlob } from './match.js';

function primaryPackFor(contract: GoalContract): 'loom' | 'lighthouse' {
  if (['build', 'fix', 'cleanup', 'deploy', 'docs'].includes(contract.intent)) return 'loom';
  if (contract.intent === 'answer') {
    const text = `${contract.goal} ${contract.scope.join(' ')}`.toLowerCase();
    return /\b(code|react|component|api|rule|skill|agent|test|server|client)\b/.test(text) ? 'loom' : 'lighthouse';
  }
  return 'lighthouse';
}

function scoreArtifact(
  artifact: ContextArtifact,
  contract: GoalContract,
  changedFiles: string[]
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;
  const text = `${contract.goal} ${contract.scope.join(' ')}`.toLowerCase();

  if (artifact.intents?.includes(contract.intent)) {
    score += 8;
    reasons.push(`intent=${contract.intent}`);
  }

  const matchedKeywords = (artifact.keywords || []).filter((keyword) => text.includes(keyword.toLowerCase()));
  if (matchedKeywords.length) {
    score += matchedKeywords.length * 2;
    reasons.push(`keywords=${matchedKeywords.join(',')}`);
  }

  const pathScope = contract.scope.filter(looksLikePath);
  const files = [...changedFiles, ...pathScope];
  const matchedFiles = files.filter((file) => matchesAnyGlob(file, artifact.fileGlobs));
  if (matchedFiles.length) {
    score += 6;
    reasons.push(`files=${matchedFiles.join(',')}`);
  } else if (artifact.fileGlobs?.length && files.length) {
    // A file-scoped artifact must not leak into unrelated file changes just
    // because its broad intent (build/fix) matched.
    return { score: 0, reasons: [] };
  }

  return { score, reasons };
}

export function routeContext(input: RouteContextInput): ContextSelection {
  const requestedPack = primaryPackFor(input.contract);
  const allowedPacks: Array<'loom' | 'lighthouse'> = input.allowedPacks?.length
    ? input.allowedPacks
    : ['loom', 'lighthouse'];
  const availablePacks = new Set(
    input.catalog
      .map((artifact) => artifact.pack)
      .filter((pack): pack is 'loom' | 'lighthouse' => pack === 'loom' || pack === 'lighthouse')
  );
  let primaryPack = allowedPacks.includes(requestedPack) ? requestedPack : allowedPacks[0];
  if (!availablePacks.has(primaryPack)) {
    const fallback = allowedPacks.find((pack) => availablePacks.has(pack));
    if (fallback) primaryPack = fallback;
  }
  const changedFiles = input.changedFiles || [];
  const budget = input.tokenBudget ?? 16000;
  const reasons: Record<string, string> = {};
  const omitted: OmittedArtifact[] = [];

  const candidates = input.catalog
    .filter(
      (artifact) =>
        artifact.pack === 'shared' ||
        (allowedPacks.includes(artifact.pack) && artifact.pack === primaryPack)
    )
    .map((artifact) => {
      const { score, reasons: matchReasons } = scoreArtifact(artifact, input.contract, changedFiles);
      const isPrimaryIdentity =
        artifact.kind === 'identity' && artifact.pack === primaryPack && artifact.always === true;
      const eligible = Boolean(artifact.always || isPrimaryIdentity || score > 0);
      return { artifact, score, matchReasons, isPrimaryIdentity, eligible };
    });

  for (const candidate of candidates) {
    if (!candidate.eligible) {
      omitted.push({ id: candidate.artifact.id, reason: 'no matching intent, keyword, or changed file' });
    }
  }

  const eligible = candidates
    .filter((candidate) => candidate.eligible)
    .sort((a, b) => {
      if (a.isPrimaryIdentity !== b.isPrimaryIdentity) return a.isPrimaryIdentity ? -1 : 1;
      if (Boolean(a.artifact.always) !== Boolean(b.artifact.always)) return a.artifact.always ? -1 : 1;
      const priority = (b.artifact.priority || 0) - (a.artifact.priority || 0);
      if (priority) return priority;
      if (b.score !== a.score) return b.score - a.score;
      return (a.artifact.estimatedTokens || 0) - (b.artifact.estimatedTokens || 0);
    });

  const selected: ContextArtifact[] = [];
  const preloadedIds = new Set<string>();
  let estimatedTokens = 0;

  // Ids are only unique per kind (a skill and a rule can share a name), so match on path first.
  const findSelected = (artifact: ContextArtifact) =>
    selected.find((item) =>
      artifact.path && item.path
        ? item.path === artifact.path
        : item.id === artifact.id && item.kind === artifact.kind
    );

  const trySelect = (artifact: ContextArtifact, reason: string): boolean => {
    const tokens = artifact.estimatedTokens || 0;
    if (estimatedTokens + tokens > budget) {
      omitted.push({
        id: artifact.id,
        reason: `token budget: needs ${tokens}, ${Math.max(0, budget - estimatedTokens)} remaining`,
      });
      return false;
    }
    selected.push(artifact);
    estimatedTokens += tokens;
    reasons[artifact.id] = reason;
    return true;
  };

  for (const candidate of eligible) {
    const reason = candidate.isPrimaryIdentity
      ? `orchestrator for ${primaryPack}`
      : candidate.artifact.always
        ? 'global invariant'
        : candidate.matchReasons.join('; ');
    const already = findSelected(candidate.artifact);
    if (already) {
      reasons[already.id] = `${reasons[already.id]}; ${reason}`;
      continue;
    }
    if (!trySelect(candidate.artifact, reason)) continue;

    const preloadReason = `metadata.context of skill ${candidate.artifact.id}`;
    for (const doc of candidate.artifact.preload || []) {
      const existing = findSelected(doc);
      if (existing) {
        reasons[existing.id] = `${reasons[existing.id]}; ${preloadReason}`;
        continue;
      }
      if (trySelect(doc, preloadReason)) preloadedIds.add(doc.id);
    }
    omitted.push(...(candidate.artifact.preloadMissing || []));
  }

  return {
    primaryPack,
    artifacts: selected,
    // A routed context doc marked unmatched earlier is no longer omitted once a skill pre-loads it.
    omitted: omitted.filter((item) => !preloadedIds.has(item.id)),
    estimatedTokens,
    reasons,
  };
}
