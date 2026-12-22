export function browseUrl(base, key) {
  if (!base || !key) return '#';
  return `${String(base).replace(/\/$/, '')}/browse/${encodeURIComponent(key)}`;
}

/** Same chips as outstanding drill — current-release mustfix / deferred labels. */
export function labelChipFlags(row, release) {
  const labels = row?.labels || [];
  const slug = String(release || '')
    .trim()
    .toLowerCase();
  const raw = String(release || '').trim();
  if (!slug && !raw) {
    return { isMustFix: Boolean(row?.isMustFix), isDeferred: Boolean(row?.isDeferred) };
  }
  const mfWant = [`${slug}-mustfix`, `${raw}-mustfix`];
  const defWant = [`${slug}-deferred`, `${raw}-deferred`];
  return {
    isMustFix: Boolean(row?.isMustFix) || labels.some((l) => mfWant.includes(String(l))),
    isDeferred: Boolean(row?.isDeferred) || labels.some((l) => defWant.includes(String(l))),
  };
}

export function formatIssueAge(iso) {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  const mins = Math.max(0, Math.floor((Date.now() - t) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
