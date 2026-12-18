import { expect, test, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import ControlReviews, { ReviewTable, runAll } from "./ControlReviews"
import { reviews } from "./reviews/catalog"

test("Run All uses empty records and displays each result once", async () => {
  expect(renderToStaticMarkup(<ControlReviews project="demo" />)).toContain("Run All")
  const spies = reviews.map(topic => vi.spyOn(topic, "runCheck"))
  try {
    const progress: number[] = []
    const results = await runAll(async rows => { progress.push(rows.length) })
    expect(results.map(row => row.checkId)).toEqual(reviews.map(topic => topic.checkId))
    expect(results).toHaveLength(150)
    expect(progress).toEqual(reviews.map((_, i) => i + 1))
    const html = renderToStaticMarkup(<ReviewTable label="https://example.com" results={results} />)
    expect(html).toContain("<caption style=\"overflow-wrap:anywhere\">https://example.com</caption>")
    expect(html).toContain(reviews.length + " skipped")
    expect(html.match(/<tr>/g)).toHaveLength(reviews.length + 1)
    for (const spy of spies) expect(spy.mock.calls).toEqual([[{ content: "" }]])
    spies[0].mockImplementationOnce(() => { throw new Error() })
    const retry = await runAll()
    expect(retry[0].status).toBe("error")
    expect(retry.at(-1)?.status).toBe("skipped")
  } finally {
    vi.restoreAllMocks()
  }
})
