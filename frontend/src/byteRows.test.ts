import { expect, it } from "vitest";
import { byteRows, maxBytes } from "./byteRows";
const u = (...n: number[]) => Uint8Array.from(n);
it("aligns replacement and insertion offsets without decoding binary", () => {
  const result = byteRows(u(0, 255, 3), u(0, 254, 3, 128))!;
  expect(result.changes).toEqual([1, 3]);
  expect(result.rows[1].left).toContain("000001   ff");
  expect(result.rows[3].right).toContain("000003   80");
  expect(result.rows[3].left).toEqual("");
});
it("bounds work and accepts empty inputs", () => {
  expect(byteRows(u(), u())).toEqual({ changes: [], rows: [] });
  expect(byteRows(u(), new Uint8Array(maxBytes + 1))).toBeNull();
  expect(byteRows(u(1, 2), u(1, 2))!.changes).toEqual([]);
});
