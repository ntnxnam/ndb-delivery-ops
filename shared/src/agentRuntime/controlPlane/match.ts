/** Small, dependency-free glob matcher for routing and verification. */
export function globToRegExp(glob: string): RegExp {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '§DOUBLESTAR§')
    .replace(/\*/g, '[^/]*')
    .replace(/§DOUBLESTAR§/g, '.*')
    .replace(/\?/g, '[^/]');
  return new RegExp(`^${escaped}$`);
}

export function matchesAnyGlob(file: string, globs: string[] = []): boolean {
  const normalized = file.replace(/\\/g, '/').replace(/^\.\//, '');
  return globs.some((glob) => globToRegExp(glob.replace(/\\/g, '/')).test(normalized));
}

export function looksLikePath(value: string): boolean {
  return /^(?:\.{0,2}\/)?[\w@.-]+\/[\w@./-]+\.[a-z0-9]+$/i.test(value.trim());
}

export function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}
