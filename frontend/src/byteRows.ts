import { diffArrays } from "diff";
export const maxBytes = 131072;
export function byteRows(a: Uint8Array, b: Uint8Array) {
  if (Math.max(a.length, b.length) > maxBytes) return null;
  const parts = diffArrays(Array.from(a), Array.from(b), {
    maxEditLength: 4096,
    timeout: 250,
  });
  if (!parts) return null;
  const rows: { left: string; right: string; change: number }[] = [];
  const changes: number[] = [];
  let l = 0,
    r = 0;
  const side = (offset: number, v: number[]) =>
    v.length
      ? offset.toString(16).padStart(6, "0") +
        "   " +
        v
          .map((n) => n.toString(16).padStart(2, "0"))
          .join(" ")
          .padEnd(23) +
        "   " +
        v
          .map((n) => (n >= 32 && n <= 126 ? String.fromCharCode(n) : "."))
          .join("")
      : "";
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i],
      changed = p.added || p.removed;
    const left = p.added ? [] : p.value,
      right = p.removed
        ? parts[i + 1]?.added
          ? parts[++i].value
          : []
        : p.value;
    if (changed) changes.push(rows.length);
    for (let j = 0; j < Math.max(left.length, right.length); j += 8) {
      rows.push({
        left: side(l + j, left.slice(j, j + 8)),
        right: side(r + j, right.slice(j, j + 8)),
        change: changed ? changes.length : 0,
      });
    }
    l += left.length;
    r += right.length;
  }
  return { rows, changes };
}
