import { expect, it } from "vitest";
import { readPattern, summarizePattern, statsCSV } from "./sequenceStats";
const rows = readPattern("00\r\n01\n00\n01\n00\n01");
it("distinguishes constant and alternating columns", () => {
  const [a, b] = summarizePattern(rows, 1, 6, 1);
  expect(a).toMatchObject({ rate: 0, runs: 1, longest: 6, correlation: null });
  expect(b).toMatchObject({
    rate: 50,
    runs: 6,
    longest: 1,
    pairs: [0, 3, 2, 0],
    correlation: -1,
  });
  expect(summarizePattern(rows, 1, 6, 2)[1].correlation).toBe(1);
});
it("uses the chosen rows and reports aggregate drift", () => {
  const stats = summarizePattern(["1", "0", "0", "1", "1", "1"], 2, 6, 1);
  expect(stats[0].drift).toBe(100);
  expect(statsCSV(stats, 2, 6, 1)).toContain("2,6,1,1,60,2,3");
});
it("rejects invalid binary rows, windows and lag", () => {
  for (const s of ["", "1\n0\n1\n11", "0\n0\n0\na"])
    expect(() => readPattern(s)).toThrow();
  expect(() => summarizePattern(rows, 0, 4, 1)).toThrow();
  expect(() => summarizePattern(rows, 1, 6, 5)).toThrow();
});
