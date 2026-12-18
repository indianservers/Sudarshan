import { useState } from "react";
import { levels, categories, type Item } from "./assessmentImport";
import { download } from "./core";

export function compareReports(current: Item[], previous?: Item[]) {
  function group(rows: Item[]) {
    const db = new Map<string, { item: Item; count: number }>();
    for (const item of rows) {
      const key = JSON.stringify([item.tool, item.rule, item.location]);
      const prior = db.get(key);
      db.set(key, {
        item:
          prior &&
          levels.indexOf(prior.item.severity) <= levels.indexOf(item.severity)
            ? prior.item
            : item,
        count: (prior?.count || 0) + 1,
      });
    }
    return db;
  }
  const now = group(current),
    before = group(previous || []);
  return [...new Set([...now.keys(), ...before.keys()])].map((key) => {
    const a = now.get(key),
      b = before.get(key);
    const state = !previous
      ? "Current"
      : !a
        ? "Absent"
        : !b
          ? "New"
          : a.item.severity !== b.item.severity
            ? "Severity changed"
            : "Repeated";
    return {
      ...(a || b)!.item,
      state,
      previousSeverity: b?.item.severity,
      currentCount: a?.count || 0,
      previousCount: b?.count || 0,
    };
  });
}
export default function Comparison({
  current,
  older,
}: {
  current: Item[];
  older: { items: Item[]; file: string; imported: string }[];
}) {
  const [index, select] = useState(0),
    [status, pick] = useState(""),
    [severity, level] = useState(""),
    [query, search] = useState("");
  const before = older[index];
  const rows = compareReports(current, before?.items);
  const shown = rows.filter(
    (x) =>
      (!status || x.state === status) &&
      (!severity || severity === x.severity) &&
      [x.rule, x.location, x.tool, categories[x.category]]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <details open>
      <summary>Grouped findings and changes</summary>
      <p>
        Grouped by tool, rule and displayed location using the highest severity.
        Compare equivalent scopes. Absent means missing from this import and
        does not verify a fix.
      </p>
      {before && (
        <label>
          Baseline{" "}
          <select
            value={index}
            onChange={(e) => {
              select(+e.target.value);
              pick("");
            }}
          >
            {older.map((b, i) => (
              <option key={i} value={i}>
                {b.file} · {b.imported}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="rpBar">
        <input
          placeholder="Rule, tool, category or location"
          aria-label="Search comparison"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Comparison severity"
          value={severity}
          onChange={(e) => level(e.target.value)}
        >
          <option value="">All severities</option>
          {levels.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {before &&
          ["", "New", "Repeated", "Severity changed", "Absent"].map((s) => (
            <button
              aria-pressed={status === s}
              className={status === s ? "primary" : ""}
              key={s}
              onClick={() => pick(s)}
            >
              {s || "All"} · {rows.filter((x) => !s || x.state === s).length}
            </button>
          ))}
        <button
          disabled={!shown.length}
          onClick={() =>
            download("assessment-changes.json", {
              baseline: before?.imported,
              groups: shown.map((x) => ({
                ...x,
                category: categories[x.category],
              })),
            })
          }
        >
          Export {shown.length} groups
        </button>
      </div>
      <div style={{ maxHeight: 280, overflow: "auto" }}>
        {shown.map((x, i) => (
          <details key={i}>
            <summary>
              {x.state} · {x.previousSeverity || "—"} →{" "}
              {x.currentCount ? x.severity : "—"} · {x.rule} · {x.location}
            </summary>
            <p>
              {x.tool} · {categories[x.category]} · {x.previousCount} previous /{" "}
              {x.currentCount} current
            </p>
            <p>{x.summary}</p>
            <p>{x.action}</p>
          </details>
        ))}
      </div>
    </details>
  );
}
