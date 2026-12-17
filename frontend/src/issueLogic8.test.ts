import { expect, it } from "vitest";
import { activity, reviewBatch } from "./issueLogic8";
it("requires reasoning, skips unchanged records and preserves unset fields", () => {
  const rows = [
    { id: "a", reviewer: "Pat" },
    { id: "b", status: "Open" },
  ];
  const edit = { reviewer: " Pat ", status: "", due: "", reason: " " };
  expect(reviewBatch(rows, edit)).toEqual([]);
  expect(reviewBatch(rows, { ...edit, reason: "Review" })).toEqual([
    { id: "b", patch: { reviewer: "Pat", reason: "Review" } },
  ]);
});
it("orders events across issues and excludes raw evidence", () => {
  const result = activity([
    { id: "a", history: [{ t: 1, evidence: "test" }] },
    { id: "b", history: [{ t: 3 }] },
    { id: "c" },
  ]);
  expect(result.map((x) => x.id)).toEqual(["b", "a"]);
  expect(result[1]).not.toHaveProperty("evidence");
});
