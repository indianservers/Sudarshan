import { expect, test } from "vitest"
import { mergePages } from "./PageInventory"

test("deduplicates across imports while preserving distinct paths and queries", () => {
  const first = mergePages([], ["https://EXAMPLE.org:443/a#one", "https://example.org/a"])
  expect(first.duplicates).toBe(1)
  expect(mergePages(first.pages, ["https://example.org/a#two", "https://example.org/a?q=1",
    "https://example.org/A", "/relative", "ftp://example.org", "https://user@example.org"]))
    .toEqual({ pages: ["https://example.org/a", "https://example.org/a?q=1", "https://example.org/A"],
      duplicates: 1, invalid: 3 })
})
