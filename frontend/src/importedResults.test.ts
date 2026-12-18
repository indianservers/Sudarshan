import { expect, test } from "vitest"
import { readFileSync } from "node:fs"
import { parseResults } from "./ImportedResults"
import { reviews } from "./reviews/catalog"

const template = readFileSync("../docs/page-results-template.json", "utf8")
const [first, second] = JSON.parse(template)

test("template covers the complete registry", () => {
  const pages = parseResults(template)
  expect(pages.size).toBe(1)
  expect(new Set(pages.get(first.url)!.keys())).toEqual(new Set(reviews.map(r => r.checkId)))
})

test("groups fragments, retains queries and looks up omitted names", () => {
  const pages = parseResults(JSON.stringify([first, { ...second, name: undefined, url: first.url + "#top" },
    { ...first, url: first.url + "?page=2" }]))
  expect(pages.size).toBe(2)
  expect(pages.get(first.url)?.get(second.checkId)?.name).toBe(second.name)
})

test("rejects duplicate and malformed rows with row numbers", () => {
  for (const patch of [{}, { status: "ok" }, { url: "file:///a" }, { checkId: "unknown" },
    { details: [123] }, { durationMs: -1 }, { name: "wrong" }]) {
    expect(() => parseResults(JSON.stringify([first, { ...first, ...patch }]))).toThrow(/Row 2/)
  }
})
