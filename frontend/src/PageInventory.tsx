import { useState } from "react"

export function sitemapLocations(xml: string) {
  if (/<!DOCTYPE/i.test(xml)) throw new Error("Sitemaps with document type declarations are unsupported.")
  const root = new DOMParser().parseFromString(xml, "application/xml").documentElement
  if (root.localName === "sitemapindex") throw new Error("Import the individual URL sitemap files listed in this index.")
  if (root.localName !== "urlset" || root.querySelector("parsererror")) throw new Error("Expected a valid XML urlset.")
  const entries = Array.from(root.children).filter(node => node.localName === "url")
  return entries.map(entry => Array.from(entry.children).find(node =>
    node.localName === "loc" && node.namespaceURI === root.namespaceURI)?.textContent?.trim() || "")
}

export function mergePages(existing: string[], locations: string[]) {
  const pages = new Set(existing)
  let invalid = 0, duplicates = 0
  for (const location of locations) {
    try {
      const url = new URL(location)
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        invalid++
        continue
      }
      url.hash = ""
      if (pages.has(url.href)) duplicates++
      else pages.add(url.href)
    } catch {
      invalid++
    }
  }
  return { pages: [...pages], invalid, duplicates }
}

export default function PageInventory({ project }: { project: string }) {
  const key = "secureit:pages:v1:" + project
  const [pages, setPages] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]")
      return Array.isArray(saved) ? mergePages([], saved).pages : []
    } catch { return [] }
  })
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [limit, setLimit] = useState(100)
  async function load(file: File) {
    setBusy(true)
    setMessage("Reading sitemap…")
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("Choose an XML sitemap up to 10 MB.")
      const locations = sitemapLocations(await file.text())
      const merged = mergePages(pages, locations)
      let summary = (merged.pages.length - pages.length) + " added · " + merged.duplicates + " duplicates · " + merged.invalid + " invalid"
      try { localStorage.setItem(key, JSON.stringify(merged.pages)) }
      catch { summary += " · Browser storage unavailable or full. Changes only available in this view." }
      setPages(merged.pages)
      setMessage(summary)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not read sitemap.")
    } finally { setBusy(false) }
  }
  return <details style={{ marginBottom: 16 }}>
    <summary style={{ cursor: "pointer" }}>Page inventory ({pages.length} unique pages)</summary>
    <p>Import an XML sitemap up to 10 MB. URLs are stored in this browser for this project.
      Fragments are ignored. Query strings are kept. No pages are fetched.</p>
    <label>Import sitemap <input type="file" accept=".xml,application/xml,text/xml" disabled={busy}
      onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ""
        if (file) void load(file)
      }} /></label>
    <p role="status">{message}</p>
    {pages.length > 0 && <div style={{ maxHeight: 320, overflow: "auto", overflowWrap: "anywhere" }}>
      <ol>{pages.slice(0, limit).map(url => <li key={url}>{url}</li>)}</ol>
      {limit < pages.length && <button type="button" onClick={() => setLimit(limit + 100)}>Show more pages</button>}
    </div>}
  </details>
}
