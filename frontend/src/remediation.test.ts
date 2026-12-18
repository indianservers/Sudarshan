import { expect, it } from "vitest";
import { deadline, localDay, matchesQueue, summaryCsv } from "./remediation";

it("uses local calendar dates and seven full days after today", () => {
  const today = localDay(new Date(2028, 1, 28, 23, 59));
  expect(today).toBe("2028-02-28");
  expect(
    [
      "2028-02-27",
      today,
      "2028-02-29",
      "2028-03-06",
      "2028-03-07",
      "",
      "2027-02-29",
      "bad",
    ].map((d) => deadline(d, today)),
  ).toEqual([
    "Overdue",
    "Due today",
    "Next 7 days",
    "Next 7 days",
    "Later",
    "No date",
    "Invalid date",
    "Invalid date",
  ]);
});

it("reports only aggregate counts including overlapping assignments and retests", () => {
  const today = "2026-12-18";
  const rows = [
    { reviewer: " ", status: "Retest Required", due: today, synthetic: true },
    { reviewer: "private@example.org" },
  ];
  expect(matchesQueue(rows[0], "Unassigned", today)).toBe(true);
  expect(matchesQueue(rows[0], "Retest required", today)).toBe(true);
  const csv = summaryCsv(rows, today);
  expect(csv).toContain("Due today,1,1,1,1");
  expect(csv).toContain("Total,2,1,1,1");
  expect(csv).not.toContain("private");
  expect(summaryCsv([], today)).toContain("Total,0,0,0,0");
});
