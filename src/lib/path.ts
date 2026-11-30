// Display only: keep native paths unchanged for all filesystem commands.
export function displayPath(path: string | null | undefined): string {
  if (!path) return '';
  const prefix = '\\\\?\\';
  if (path.startsWith(prefix + 'UNC\\')) return '\\\\' + path.slice(8);
  if (path.startsWith(prefix) && /^[A-Za-z]:\\/.test(path.slice(4))) return path.slice(4);
  return path;
}

export function displayDirectory(path: string | null | undefined): string {
  const value = displayPath(path);
  const end = value.startsWith('/') ? value.lastIndexOf('/') : Math.max(value.lastIndexOf('\\'), value.lastIndexOf('/'));
  if (end < 0) return value;
  if (end === 0) return value.slice(0, 1);
  if (end === 2 && /^[A-Za-z]:/.test(value)) return value.slice(0, 3);
  return value.slice(0, end);
}
