import { expect, test } from "vitest"
import { reviews } from "./reviews/catalog"

test("every control has a unique ID and skips unimplemented reviews", () => {
  expect(reviews).toHaveLength(150)
  expect(new Set(reviews.map(item => item.checkId)).size).toBe(reviews.length)
  for (const item of reviews) {
    for (const content of ["", "Example record"]) {
      expect(item.runCheck({ content })).toEqual({
        checkId: item.checkId, name: item.name, status: "skipped",
        message: expect.any(String), details: [], recommendation: null, durationMs: 0
      })
    }
  }
})
