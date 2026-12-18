import { expect, it } from "vitest";
import { parseReport, counts } from "./assessmentImport";
it("maps supplied rules and preserves unknowns", () => {
  const items = parseReport({
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "Audit",
            rules: [
              {
                id: "one",
                properties: {
                  tags: ["external/cwe/cwe-089"],
                  "security-severity": "9.4",
                },
              },
            ],
          },
        },
        results: [
          { ruleId: "unknown", message: { text: "Review" } },
          { ruleId: "one", message: { text: "Reported" } },
        ],
      },
    ],
  });
  expect(items[0].action).toContain("prepared");
  expect(counts(items).severity.Critical).toBe(1);
  expect(counts(items).severity.Unrated).toBe(1);
  expect(counts(items).owasp2021.Unmapped).toBe(1);
});
it("normalizes npm severity", () => {
  expect(
    parseReport({
      auditReportVersion: 2,
      vulnerabilities: {
        a: { name: "a", via: ["b"], range: "<2", severity: "moderate" },
      },
    })[0].severity,
  ).toBe("Medium");
});
it("rejects unrelated or incomplete data", () => {
  for (const x of [
    {},
    { auditReportVersion: 2, vulnerabilities: [] },
    { version: "2.1.0", runs: [{}] },
  ])
    expect(() => parseReport(x)).toThrow();
});
