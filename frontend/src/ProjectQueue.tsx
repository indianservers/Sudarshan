import { useState } from "react";
import { api, download, useApp } from "./core";
import { useQuery } from "@tanstack/react-query";
import { localDay, matchesQueue, summaryCsv } from "./remediation";

const levels = [
  "Critical",
  "High",
  "Medium",
  "Low",
  "Informational",
  "Unrated",
];
const rank = (x: any) =>
  levels.includes(x.severity) ? levels.indexOf(x.severity) : 5;
export function activeFindings(items: any[]) {
  return items
    .filter(
      (x) =>
        !x.mergedInto && !["Resolved", "False Positive"].includes(x.status),
    )
    .sort(
      (a, b) =>
        rank(a) - rank(b) || (a.due || "9999").localeCompare(b.due || "9999"),
    );
}
export default function ProjectQueue() {
  const { p, send, go } = useApp();
  const result = useQuery({
    queryKey: [p.id, "assessment"],
    queryFn: () => api(p.id + "/assess"),
  });
  const findings = result.data?.findings;
  const [level, pick] = useState(""),
    [queue, setQueue] = useState(""),
    [query, search] = useState("");
  if (!Array.isArray(findings))
    return (
      <section>{result.error?.message || "Reading project findings…"}</section>
    );
  const today = localDay(),
    items = activeFindings(findings);
  const base = items.filter(
    (x) =>
      matchesQueue(x, queue, today) &&
      [x.endpoint, x.host, x.path, x.title, x.reviewer, x.category]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const shown = base.filter((x) => !level || levels[rank(x)] === level);
  return (
    <section style={{ marginBottom: 16 }}>
      <h2>
        Project remediation <div className="spacer" />
        <button onClick={() => go(48)}>Remediation center</button>
        <button onClick={() => send(80,{compareReports:true})}>Compare reports</button>
      </h2>
      <p>
        Across project findings, independent of traffic filters and external
        imports. {items.filter((x) => x.synthetic).length} synthetic records
        included.
      </p>
      <div
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <input
          aria-label="Search remediation"
          placeholder="Page, issue or reviewer"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Work queue"
          value={queue}
          onChange={(e) => setQueue(e.target.value)}
        >
          <option value="">All open</option>
          {[
            "Overdue",
            "Due today",
            "Next 7 days",
            "Unassigned",
            "Retest required",
            "No date",
          ].map((q) => (
            <option key={q}>{q}</option>
          ))}
        </select>
        <button
          disabled={!shown.length}
          onClick={() =>
            download("remediation-summary.csv", summaryCsv(shown, today))
          }
        >
          Export counts
        </button>
      </div>
      <div
        style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "10px 0" }}
      >
        {["", ...levels].map((l) => (
          <button
            key={l}
            aria-pressed={level === l}
            className={level === l ? "primary" : ""}
            onClick={() => pick(l)}
          >
            {l || "All"} ·{" "}
            {l ? base.filter((x) => levels[rank(x)] === l).length : base.length}
          </button>
        ))}
      </div>
      {!shown.length ? (
        <p>
          {items.length
            ? "No matching findings."
            : "No open project findings recorded."}
        </p>
      ) : (
        <div style={{ maxHeight: 260, overflow: "auto" }}>
          <table>
            <thead>
              <tr>
                {["Priority", "Finding", "Page", "Reviewer", "Due"].map((v) => (
                  <th key={v}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.id}>
                  <td>{levels[rank(x)]}</td>
                  <td>
                    <button
                      style={{
                        whiteSpace: "normal",
                        height: "auto",
                        textAlign: "left",
                      }}
                      onClick={() => send(46, { finding: x.id })}
                    >
                      {x.synthetic ? "Sample · " : ""}
                      {x.title || x.id}
                    </button>
                  </td>
                  <td>{x.endpoint || [x.host,x.path].join("") || "—"}</td>
                  <td>{x.reviewer || "Unassigned"}</td>
                  <td>{x.due || "No date"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
