import { useState, type ComponentType } from "react"
import { reviews } from "./reviews/catalog"
import type { ReviewResult } from "./reviews/contract"

const names = new Map(reviews.map(r => [r.checkId, r.name]))
const statuses = ["pass", "fail", "warning", "error", "skipped"]
export type PageResults = Map<string, Map<string, ReviewResult>>

export function parseResults(text: string): PageResults {
  let rows: unknown
  try { rows = JSON.parse(text.replace(/^\uFEFF/, "")) }
  catch { throw new Error("Invalid JSON. Check the file syntax.") }
  if (!Array.isArray(rows) || !rows.length) throw new Error("Expected a nonempty JSON array.")
  const pages: PageResults = new Map()
  for (const [index, row] of rows.entries()) {
    function invalid(field: string): never {
      throw new Error("Row " + (index + 1) + " — " + field)
    }
    if (typeof row?.url !== "string") invalid("missing url")
    let page: URL
    try { page = new URL(row.url) } catch { invalid("invalid url") }
    if (!["http:", "https:"].includes(page.protocol) || page.username || page.password)
      invalid("expected HTTP(S) URL without credentials")
    page.hash = ""
    const name = names.get(row.checkId)
    if (!name) invalid("unknown checkId")
    if (row.name !== undefined && row.name !== name) invalid("name does not match checkId")
    if (!statuses.includes(row.status)) invalid("invalid status")
    if (typeof row.message !== "string" || !row.message.trim()) invalid("expected a message")
    if (!Array.isArray(row.details) || !row.details.every((v: unknown) => typeof v === "string"))
      invalid("expected details as an array of strings")
    if (row.recommendation !== null && typeof row.recommendation !== "string")
      invalid("expected recommendation as text or null")
    if (!Number.isFinite(row.durationMs) || row.durationMs < 0) invalid("invalid durationMs")
    const results = pages.get(page.href) ?? new Map<string, ReviewResult>()
    if (results.has(row.checkId)) invalid("duplicate checkId for this page")
    const { checkId, status, message, details, recommendation, durationMs } = row
    results.set(checkId, { checkId, name, status, message, details, recommendation, durationMs })
    pages.set(page.href, results)
  }
  return pages
}

export function ImportedResults({ table: Table }: {
  table: ComponentType<{ label: string, results: ReviewResult[] }>
}) {
  const [pages, setPages] = useState<PageResults>(new Map())
  const [selected, select] = useState("")
  const [busy, setBusy] = useState(false)
  const [notice, notify] = useState("")
  async function load(file: File) {
    setBusy(true)
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("Choose a file up to 10 MB.")
      const incoming = parseResults(await file.text())
      const next = new Map(pages)
      let replaced = 0, added = 0
      for (const [url, rows] of incoming) {
        const merged = new Map(next.get(url))
        for (const [id, result] of rows) {
          if (merged.has(id)) replaced++
          else added++
          merged.set(id, result)
        }
        next.set(url, merged)
      }
      setPages(next)
      select(incoming.keys().next().value!)
      notify(added + " added · " + replaced + " updated")
    } catch (error) {
      notify(error instanceof Error ? error.message : "Import failed.")
    } finally { setBusy(false) }
  }
  const results = Array.from(pages.get(selected)?.values() ?? [])
  return <details style={{ marginBottom: 16 }}>
    <summary style={{ cursor: "pointer" }}>Imported results by page ({pages.size})</summary>
    <p>Import a JSON array up to 10 MB. Matching page and check IDs are updated.
      Results stay in this view until you leave or reload. Omit secrets and personal data.</p>
    <label>Import results <input type="file" accept=".json,application/json" disabled={busy}
      onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ""
        if (file) void load(file)
      }} /></label>
    <p role="status">{busy ? "Reading file…" : notice}</p>
    {pages.size > 0 && <>
      <label>Page <select style={{ maxWidth: "100%" }} value={selected}
        onChange={event => select(event.target.value)}>
        {Array.from(pages, ([url, rows]) =>
          <option key={url} value={url}>{url} ({rows.size})</option>)}
      </select></label>
      <p>{results.length} of {reviews.length} checks reported for this page.</p>
      <Table label={selected} results={results} />
    </>}
  </details>
}
