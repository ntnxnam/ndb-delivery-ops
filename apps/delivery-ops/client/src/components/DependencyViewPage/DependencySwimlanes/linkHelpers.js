export function linkLooksLikeBlocks(link) {
  const t = `${link?.type || ''} ${link?.typeName || ''}`.toLowerCase();
  if (t.includes('clone') || t.includes('duplicat') || t.includes('relates')) return false;
  if (t.includes('blocked by') || t.includes('is blocked by')) return true;
  if (t.includes('blocks')) return true;
  if (t.includes('depend')) return true;
  if (t.includes('needed for') || t.includes('has to be done')) return true;
  return false;
}

export function linkTypeText(link) {
  return `${link?.type || ''} ${link?.typeName || ''}`.toLowerCase();
}

export function isBlockedByWording(t) {
  return t.includes('blocked by') || t.includes('is blocked by');
}

export function isBlocksWording(t) {
  // "blocks" but not "blocked by"
  return t.includes('blocks') && !isBlockedByWording(t);
}

/** Keys that this ticket waits on (upstream blockers). */
export function upstreamKeysFromIssue(issue) {
  const keys = [];
  (issue?.links || []).forEach((link) => {
    if (!link?.key || !linkLooksLikeBlocks(link)) return;
    const t = linkTypeText(link);
    // Outward "is blocked by" X, or inward "blocks" from X, or depend/needed-for wording
    const waitsOn =
      (link.direction === 'outward' &&
        (isBlockedByWording(t) || t.includes('depend') || t.includes('needed for') || t.includes('has to be done after'))) ||
      (link.direction === 'inward' && (isBlocksWording(t) || t.includes('has to be done before')));
    if (waitsOn) keys.push(link.key);
  });
  return [...new Set(keys)];
}

/** Any dependency-like linked key (direction-agnostic fallback for non-home only). */
export function allDependencyLinkKeys(issue) {
  return [
    ...new Set(
      (issue?.links || [])
        .filter((l) => l?.key && linkLooksLikeBlocks(l))
        .map((l) => l.key)
    ),
  ];
}
