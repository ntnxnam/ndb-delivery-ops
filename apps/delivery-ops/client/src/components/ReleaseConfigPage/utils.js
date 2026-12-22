export function fmt(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${m}/${d}/${y?.slice(2)}`;
}

export function driListEqual(a, b) {
  const norm = (v) =>
    (Array.isArray(v) ? v : String(v || '').split(/[,;\n]+/))
      .map((x) => String(x).trim().toLowerCase().split('@')[0])
      .filter(Boolean)
      .sort()
      .join(',');
  return norm(a) === norm(b);
}

export function formatDriInput(list) {
  if (Array.isArray(list)) return list.join(', ');
  return String(list || '');
}
