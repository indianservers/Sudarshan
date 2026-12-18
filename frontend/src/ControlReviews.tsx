import { useEffect, useState } from "react"
import PageInventory from "./PageInventory"
import { ImportedResults } from "./ImportedResults"
import { reviews } from "./reviews/catalog"
import type { ReviewResult } from "./reviews/contract"

function runReview(topic: typeof reviews[number], content: string): ReviewResult {
  try {
    return topic.runCheck({ content })
  } catch {
    return { checkId: topic.checkId, name: topic.name, status: "error",
      message: "Review could not be completed.", details: [], recommendation: null, durationMs: 0 }
  }
}

export async function runAll(report?: (rows: ReviewResult[]) => Promise<void>, signal?: AbortSignal) {
  const rows: ReviewResult[] = []
  for (const topic of reviews) {
    if (signal?.aborted) break
    rows.push(runReview(topic, ""))
    if (report) await report([...rows])
  }
  return rows
}

export function ReviewTable({ label, results }: { label: string, results: ReviewResult[] }) {
  const counts = new Map<string, number>()
  for (const { status } of results) counts.set(status, (counts.get(status) ?? 0) + 1)
  return <>
    <p role="status">{results.length} results · {Array.from(counts, ([status, n]) => n + " " + status).join(" · ")}</p>
    <div style={{ maxHeight: "50vh", overflow: "auto" }}>
      <table style={{ width: "100%" }}>
        <caption style={{ overflowWrap: "anywhere" }}>{label || "Security control reviews"}</caption>
        <thead><tr><th>Control</th><th>Status</th><th>Result</th><th>Recommendation</th><th>Time</th></tr></thead>
        <tbody>{results.map(row => <tr key={row.checkId}>
          <td>{row.name}</td><td>{row.status}</td>
          <td>{row.message}{row.details.map((line, i) => <div key={i}>{line}</div>)}</td>
          <td>{row.recommendation || "—"}</td><td>{row.durationMs} ms</td>
        </tr>)}</tbody>
      </table>
    </div>
  </>
}

export default function ControlReviews({ project }: { project: string }) {
  const [selected, select] = useState(reviews[0])
  const [label, setLabel] = useState("")
  const [results, setResults] = useState<ReviewResult[]>([])
  const [job, setJob] = useState<AbortController | null>(null)
  useEffect(() => () => job?.abort(), [job])
  async function start() {
    const controller = new AbortController()
    setJob(controller)
    setResults([])
    try {
      await runAll(async rows => {
        setResults(rows)
        if (rows.length < reviews.length) await new Promise(resolve => setTimeout(resolve, 16))
      }, controller.signal)
    } finally {
      if (!controller.signal.aborted) setJob(null)
    }
  }
  return <section>
    <PageInventory key={project} project={project} />
    <ImportedResults key={"imports-" + project} table={ReviewTable} />
    <details>
      <summary style={{ cursor: "pointer" }}>Security control reviews ({reviews.length})</summary>
      <p>Run All uses empty records. The URL only labels the table and is never requested or sent to reviews.
        Skipped reviews provide no assurance about the application.</p>
      <label>Project URL (optional) <input type="url" placeholder="https://example.com"
        value={label} onChange={event => setLabel(event.target.value)} /></label>
      <button type="button" disabled={!!job} onClick={start}>{job ? "Running…" : "Run All"}</button>
      {(job || results.length > 0) && <div>
        <progress aria-label="Review progress" value={results.length} max={reviews.length} />
        {" "}{results.length} of {reviews.length} processed · {reviews.length - results.length} pending
      </div>}
      {results.length > 0 && <ReviewTable label={label.trim()} results={results} />}
      <h3>Individual review</h3>
      <p>Review a written control record locally. Entries clear when you switch topics.
        Skipped reviews provide no assurance about the application.</p>
      <select aria-label="Review topic" value={selected.checkId}
        onChange={event => select(reviews.find(item => item.checkId === event.target.value)!)}>
        {reviews.map(item => <option key={item.checkId} value={item.checkId}>{item.name}</option>)}
      </select>
      <RecordReview key={selected.checkId} topic={selected} />
    </details>
  </section>
}

function RecordReview({ topic }: { topic: typeof reviews[number] }) {
  const [content, edit] = useState("")
  const [result, show] = useState<ReviewResult | null>(null)
  return <>
    <p>{topic.control}</p>
    <textarea aria-label="Control record" placeholder="Describe the control. Omit secrets."
      rows={3} style={{ width: "100%" }} value={content}
      onChange={event => { edit(event.target.value); show(null) }} />
    <button type="button" onClick={() => show(runReview(topic, content))}>Review record</button>
    <div role="status">
      {result && <>
        <p><strong>{result.name} · {result.status}</strong> ({result.durationMs} ms)</p>
        <p>{result.message}</p>
        {result.details.map((detail, index) => <p key={index}>{detail}</p>)}
        {result.recommendation && <p>{result.recommendation}</p>}
      </>}
    </div>
  </>
}
