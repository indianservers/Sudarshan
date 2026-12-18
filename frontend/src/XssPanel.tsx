import React, { useState } from "react";

type Sample = {
  direction?: string;
  scheme: string;
  host: string;
  path: string;
  t: number;
  controls: string[] | null;
};
type Finding = {
  url: string;
  name: string;
  severity: string;
  confirmed: boolean;
  events: number[];
};
export function assessment(notes: string[] | null) {
  if (!notes) return { score: "Unassessed", severity: "Unknown", advice: [] };
  const missing = notes.some(
    (n) => n.startsWith("Enforced") || n.startsWith("No script"),
  );
  const manual = notes.some((n) => n.startsWith("Multiple"));
  const sniff = notes.includes("nosniff absent");
  const weak = notes.filter((n) => n.startsWith("Review")).length;
  const advice = [];
  if (missing || weak || manual)
    advice.push(
      "Review effective CSP directives. Restrict scripts to trusted sources, use nonces or hashes for inline scripts and remove unnecessary eval permissions.",
    );
  if (sniff)
    advice.push(
      "Serve accurate Content-Type headers and set X-Content-Type-Options to nosniff.",
    );
  return {
    score: manual
      ? "Manual review"
      : (missing ? 0 : 80 - 20 * weak) + (sniff ? 0 : 20) + "/100",
    severity: manual
      ? "Review"
      : missing
        ? "High"
        : weak
          ? "Medium"
          : sniff
            ? "Low"
            : "No header gaps flagged",
    advice,
  };
}

export function parseReport(xml: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error();
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw Error();
  const findings: Finding[] = [];
  for (const scan of doc.querySelectorAll("Scan")) {
    const base = scan.querySelector("StartURL")?.textContent?.trim();
    for (const item of scan.querySelectorAll("ReportItem")) {
      const field = (key: string) =>
        item.querySelector(key)?.textContent?.trim() || "";
      const name = field("Name");
      if (!/\bxss\b|cross[- ]site scripting/i.test(name) || !field("Affects"))
        continue;
      const u = new URL(field("Affects"), base || undefined);
      if (!["https:", "http:"].includes(u.protocol) || u.username || u.password)
        throw Error();
      const severity = field("Severity");
      findings.push({
        url: u.origin + u.pathname,
        name: name.slice(0, 150),
        severity: /^(critical|high|medium|low|informational)$/i.test(severity)
          ? severity
          : "Unknown",
        confirmed: /^(true|yes|1)$/i.test(
          field("IsConfirmed") || item.getAttribute("confirmed") || "",
        ),
        events: [Date.now()],
      });
    }
  }
  if (!findings.length || findings.length > 2000) throw Error();
  return findings;
}
const identity = (f: Finding) => JSON.stringify([f.url, f.name]);
export function mergeReports(old: Finding[], incoming: Finding[]) {
  const items = new Map(old.map((f) => [identity(f), f]));
  for (const f of incoming) {
    const prior = items.get(identity(f));
    items.set(
      identity(f),
      prior
        ? {
            ...f,
            confirmed: prior.confirmed || f.confirmed,
            events:
              prior.events.length % 2
                ? prior.events
                : [...prior.events, ...f.events],
          }
        : f,
    );
  }
  return [...items.values()];
}
export function XssPanel({
  project,
  history,
  limited,
}: {
  project: string;
  history: Sample[];
  limited: boolean;
}) {
  const key = "secureit.xss.v1." + project;
  const [reports, setReports] = useState<Finding[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  });
  const [notice, message] = useState("");
  const [search, filter] = useState("");
  function save(next: Finding[], msg = "") {
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      setReports(next);
      message(msg);
    } catch {
      message("Browser storage unavailable or full. Changes were not saved.");
    }
  }
  const pages = new Map<string, { samples: Sample[]; issues: Finding[] }>();
  function page(url: string) {
    if (!pages.has(url)) pages.set(url, { samples: [], issues: [] });
    return pages.get(url)!;
  }
  for (const s of history)
    page(s.scheme + "://" + s.host + s.path).samples.push(s);
  for (const r of reports) page(r.url).issues.push(r);
  const open = reports.filter((r) => r.events.length % 2).length;
  const shown = [...pages].filter(([url]) =>
    url.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <section style={{ marginBottom: 16 }}>
      <h2>
        XSS protection <div className="spacer" />
        <small>
          {pages.size} {pages.size === 1 ? "page" : "pages"} · {open} open · {reports.length - open} resolved
        </small>
      </h2>
      <p>
        Header scores use the latest response per URL{" "}
        {limited
          ? "among the newest 1,000 matching HTML responses"
          : "in the current filters"}
        . They cannot confirm or rule out XSS.
      </p>
      <details>
        <summary>Scoring and report storage</summary>
        <p>
          CSP script restrictions earn 80 points, minus 20 per flagged keyword
          or broad source category. Missing restrictions earn zero CSP points.
          nosniff adds 20. Severity indicates header review priority. Multiple
          policies require manual review.
        </p>
        <p>
          Acunetix Scan/ReportItem XML imports are independent of traffic
          filters. This browser stores URL paths, finding names, severity,
          confirmation and status history for this project until cleared.
          Queries and fragments are omitted. Matching page and finding names are
          grouped. Reimporting a resolved finding reopens it.
        </p>
      </details>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          margin: "12px 0",
          alignItems: "center",
        }}
      >
        <input
          placeholder="Filter by page URL"
          aria-label="Filter by page URL"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        <label>
          Acunetix XML{" "}
          <input
            type="file"
            accept=".xml"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                if (file.size > 10000000) throw Error();
                const result = parseReport(await file.text());
                save(
                  mergeReports(reports, result),
                  result.length + " XSS report entries read.",
                );
              } catch {
                message(
                  "No import. Use a valid Scan/ReportItem XML file up to 10 MB with 1–2,000 named XSS entries and affected URLs.",
                );
              }
            }}
          />
        </label>
        {reports.length > 0 && (
          <button
            onClick={() => {
              if (
                confirm(
                  "Clear this project's imported XSS findings and status history in this browser?",
                )
              )
                save([]);
            }}
          >
            Clear imports
          </button>
        )}
      </div>
      <div role="status">{notice}</div>
      {!shown.length && (
        <p>
          {search
            ? "No matching pages."
            : "Visit an approved HTML page in SecureIT’s browser to see automatic header checks."}
        </p>
      )}
      <div style={{ maxHeight: 420, overflow: "auto" }}>
        {shown.map(([url, { samples, issues }]) => {
          const latest = samples[0],
            a = assessment(latest?.controls ?? null);
          return (
            <details
              key={url}
              style={{
                padding: "10px 0",
                borderTop: "1px solid #8491a740",
                overflowWrap: "anywhere",
              }}
            >
              <summary style={{ cursor: "pointer" }}>
                <strong>{url}</strong> · {a.score} · {a.severity} ·{" "}
                {latest?.direction === "Browser" && "SecureIT browser · "}
                {issues.filter((i) => i.events.length % 2).length} open /{" "}
                {issues.length} imported
              </summary>
              <p>
                {latest?.controls?.join(" · ") ||
                  (latest?.controls
                    ? "No selected header gaps observed"
                    : "No header assessment for this response")}
              </p>
              {a.advice.map((t) => (
                <p key={t}>{t}</p>
              ))}
              {issues.map((i) => (
                <div key={identity(i)}>
                  <b>{i.name}</b> · {i.severity} ·{" "}
                  {i.confirmed
                    ? "Confirmed by report"
                    : "Reported, confirmation unavailable"}{" "}
                  · {i.events.length % 2 ? "Open" : "Resolved"}{" "}
                  <button
                    onClick={() =>
                      save(
                        reports.map((r) =>
                          r === i
                            ? { ...r, events: [...r.events, Date.now()] }
                            : r,
                        ),
                      )
                    }
                  >
                    {i.events.length % 2 ? "Mark resolved" : "Reopen"}
                  </button>
                  <p>
                    Use context-specific output encoding and safe DOM APIs.
                    Sanitize intentionally allowed HTML and verify the fix
                    before closing.
                  </p>
                  <small>
                    {i.events
                      .map(
                        (t, j) =>
                          (j % 2
                            ? "Resolved "
                            : j
                              ? "Reopened "
                              : "Imported ") + new Date(t).toLocaleString(),
                      )
                      .join(" → ")}
                  </small>
                </div>
              ))}
              {samples.length > 0 && (
                <details>
                  <summary>
                    Header history · {samples.length} responses, newest first
                  </summary>
                  {samples.map((s, j) => (
                    <p key={j}>
                      {new Date(s.t * 1000).toLocaleString()} ·{" "}
                      {s.direction === "Browser" && "SecureIT browser · "}
                      {assessment(s.controls).score} · {s.controls?.join(", ")}
                    </p>
                  ))}
                </details>
              )}
            </details>
          );
        })}
      </div>
    </section>
  );
}

