import { it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ProjectQueue, { activeFindings } from "./ProjectQueue";
import { compareReports } from "./Comparison";
import { parseReport } from "./assessmentImport";

vi.mock("./core", () => ({ useApp: () => ({ p: { id: "demo" } }) }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({
    data: {
      findings: [
        {
          id: "abc",
          title: "Review access",
          severity: "High",
          synthetic: true,
        },
      ],
    },
  }),
}));
it("shows project findings and labels synthetic records", () => {
  const html = renderToStaticMarkup(<ProjectQueue />);
  expect(html).toContain("Sample · Review access");
  expect(html).toContain("High · 1");
});
it("keeps outstanding work in severity and deadline order", () => {
  expect(
    activeFindings([
      { id: 1, severity: "Low" },
      { id: 2, status: "False Positive" },
      { id: 3, status: "Resolved" },
      { id: 4, mergedInto: "1" },
      { id: 5, severity: "High" },
      { id: 6, severity: "High", due: "2026-01-01" },
    ]).map((x) => x.id),
  ).toEqual([6, 5, 1]);
});
it("distinguishes duplicate, changed, new and absent groups", () => {
  const row = {
    rule: "one",
    location: "a",
    summary: "review",
    tool: "tool",
    severity: "High",
    category: 0,
    action: "review",
  };
  const rows = compareReports(
    [row, { ...row, severity: "Low" }, { ...row, location: "c" }],
    [
      { ...row, severity: "Medium" },
      { ...row, location: "b" },
    ],
  );
  expect(rows.map((r) => r.state)).toEqual([
    "Severity changed",
    "New",
    "Absent",
  ]);
  expect(rows[0].currentCount).toBe(2);
  expect(rows[0].severity).toBe("High");
  expect(compareReports([row])[0].state).toBe("Current");
  expect(compareReports([row], [row])[0].state).toBe("Repeated");
});
it("maps supplied CWE tags to remediation guidance", () => {
  const codes = [
    89, 79, 352, 73, 98, 472, 862, 639, 918, 611, 78, 22, 601, 1021, 942, 693,
    200, 614, 384, 287, 434, 502, 1336, 235, 915, 841, 863, 327, 209, 1104, 770,
    307,
  ];
  const rows = parseReport({
    version: "2.1.0",
    runs: [
      {
        tool: { driver: { name: "fixture" } },
        results: codes.map((n) => ({
          ruleId: "CWE-" + n,
          message: { text: "example" },
        })),
      },
    ],
  });
  expect(rows).toHaveLength(codes.length);
  expect(rows.every((i) => i.category !== 10 && i.action.length > 20)).toBe(
    true,
  );
});
