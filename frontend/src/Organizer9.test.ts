import { expect, it, vi } from "vitest";
vi.mock("./core", () => ({}));
import { enqueue, summary } from "./Organizer9";
it("deduplicates snapshots and omits sensitive fields", () => {
  const row = {
    host: "example.test",
    id: "42",
    path: "/api?key=secret",
    note: "secret",
    body: "secret",
  };
  const cards = enqueue([], [row, row]);
  expect(enqueue(cards, [row])).toHaveLength(1);
  expect(JSON.stringify(cards)).not.toContain("secret");
});
it("excludes archived work from overdue counts and strips free text", () => {
  const cards = enqueue(
    [],
    [
      { id: "one", host: "private", path: "/" },
      { id: "two", host: "private", path: "/" },
    ],
  );
  cards[0].archived = true;
  for (const x of cards) x.due = "2020-02-10";
  const result = summary(cards, "2020-02-11");
  expect(result.overdue).toBe(1);
  expect(JSON.stringify(result)).not.toContain("private");
});
