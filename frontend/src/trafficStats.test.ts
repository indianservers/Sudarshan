import { expect, it } from "vitest";
import { trafficStats } from "./trafficStats";

it("weights unordered latency buckets by request count across pages", () => {
  expect(trafficStats([{name: 5, value: 10}], [
    {name: 900, value: 10}, {name: 0, value: 190},
  ])).toEqual({client: 0, server: 10, p95: 0});
  expect(trafficStats([], []).p95).toBeUndefined();
});
