import { it, expect } from "vitest";
import { reviewPage } from "./reviewPage";
it("keeps all records in order across pages", () => {
  const rows = Array.from({length: 10001}, (_, i) => i);
  const pages = Array.from({length: 101}, (_, i) => reviewPage(rows, i+1, 100).items);
  expect(pages.flat()).toEqual(rows);
  expect(pages.every(p => p.length <= 100)).toBe(true);
});
it("clamps stale pages after records disappear", () => {
  expect(reviewPage([1,2,3], 8, 2)).toEqual({current:2,pages:2,start:2,items:[3]});
  expect(reviewPage([], 8, 2)).toEqual({current:1,pages:1,start:0,items:[]});
});
