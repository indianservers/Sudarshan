export type Row = {
  id: string;
  t: number;
  host: string;
  path: string;
  method: string;
  scheme: string;
  status: number;
  ms: number;
  size: number;
  mime: string;
};
export type State = "Pending" | "Reviewed" | "Deferred";
export type Marks = Record<string, State>;
export function snapshot(rows: Row[]): Row[] {
  return rows.map(
    ({ id, t, host, path, method, scheme, status, ms, size, mime }) => ({
      id,
      t,
      host,
      path: path.split(/[?#]/)[0],
      method,
      scheme,
      status,
      ms,
      size,
      mime,
    }),
  );
}
export function route(x: Row) {
  return JSON.stringify([x.method, x.scheme, x.host, x.path]);
}
export function group(rows: Row[], collapse: boolean) {
  const map = new Map<string, Row[]>();
  for (const x of rows) {
    const key = collapse ? route(x) : x.id;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(x);
  }
  return [...map.values()];
}
export function summary(rows: Row[], marks: Marks) {
  const counts = { Pending: 0, Reviewed: 0, Deferred: 0 };
  for (const x of rows) counts[marks[x.id] ?? "Pending"]++;
  return {
    records: rows.length,
    distinctRoutes: new Set(rows.map(route)).size,
    errors: rows.filter((x) => x.status >= 400).length,
    ...counts,
  };
}
export function previous(rows: Row[], x: Row) {
  return rows
    .slice(rows.indexOf(x) + 1)
    .find((y) => route(y) === route(x) && y.t <= x.t);
}
