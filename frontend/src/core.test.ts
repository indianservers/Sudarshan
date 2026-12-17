// @vitest-environment node
import { it, expect, vi } from "vitest";
it("formats UTC and counts", async () => {
  vi.stubGlobal("location", { hash: "" });
  const { time, date, fmt } = await import("./core");
  expect(time(0)).toBe("00:00:00");
  expect(date(0)).toBe("1970-01-01 00:00:00");
  expect(fmt(100000)).toBe("100,000");
});
