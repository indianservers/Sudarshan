import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import Triage from "./triage";

vi.mock("./core", () => ({
  names: { 48: "Remediation Center" },
  pref: (_key: string, initial: unknown) => [initial, vi.fn()],
  date: () => "",
  useApp: () => ({
    page: 48,
    p: { id: "test" },
    findings: [
      { id: "1", title: "Unrated item", severity: "Unrated" },
      { id: "2", title: "Closed item", status: "Resolved" },
      { id: "3", title: "Dismissed item", status: "False Positive" },
      { id: "4", title: "Merged item", mergedInto: "1" },
      { id: "5", title: "Urgent item", severity: "Critical" },
    ],
  }),
}));

it("renders deadline controls for open, unmerged items in priority order", () => {
  const html = renderToStaticMarkup(<Triage />);
  expect(html).toContain("Export summary CSV");
  expect(html).toContain("2 records");
  expect(html).toContain("Unrated item");
  expect(html).toContain("Urgent item");
  expect(html.indexOf("Urgent item")).toBeLessThan(
    html.indexOf("Unrated item"),
  );
  expect(html).not.toMatch(/(Closed|Dismissed|Merged) item/);
});
