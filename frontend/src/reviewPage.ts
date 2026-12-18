export function reviewPage<T>(rows: readonly T[], requested: number, size: number) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.max(1, Math.min(requested, pages));
  const start = (current - 1) * size;
  return { current, pages, start, items: rows.slice(start, start + size) };
}
