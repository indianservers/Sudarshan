import { it, expect } from "vitest";
import { group, previous, snapshot, summary } from "./review10";
const raw = {
  id: "1",
  t: 300,
  host: "private.test",
  path: "/orders?secret=1",
  method: "GET",
  status: 404,
  scheme: "https",
  size: 7,
  ms: 120,
  mime: "text/plain",
  note: "secret",
  body: "secret",
};
const rows = snapshot([
  raw,
  { ...raw, t: 250, id: "2", method: "POST" },
  { ...raw, t: 200, id: "3", path: "/orders#secret" },
  { ...raw, t: 100, id: "4", scheme: "http" },
]);
it("drops query, fragment and free text", () =>
  expect(JSON.stringify(rows)).not.toContain("secret"));
it("only groups matching routes and compares older records", () => {
  expect(group(rows, true)).toHaveLength(3);
  expect(group(rows, false)).toHaveLength(4);
  expect(previous(rows, rows[0])?.id).toBe("3");
  expect(previous(rows, rows[2])).toBeUndefined();
});
it("exports only counts", () =>
  expect(summary(rows, { "1": "Reviewed", "3": "Deferred" })).toEqual({
    records: 4,
    errors: 4,
    distinctRoutes: 3,
    Pending: 2,
    Reviewed: 1,
    Deferred: 1,
  }));
