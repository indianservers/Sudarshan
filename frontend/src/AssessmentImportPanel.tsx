import { reportField } from "./reportField";
import Comparison from "./Comparison";
import { useState } from "react";
import { counts, parseReport, type Item, categories } from "./assessmentImport";
import { download } from "./core";
type Report = { file: string; imported: string; items: Item[] };
const note =
  "Imported findings only. Repeated results count separately. Zero does not establish a pass. SARIF levels estimate severity when no security score is available.";
export default function AssessmentImport({expanded=false}:{expanded?:boolean}) {
  const [history, set] = useState<Report[]>([]),
    [index, select] = useState(0),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  const r = history[index];
  async function read(file: File) {
    lock(true);
    fail("");
    try {
      if (file.size > 2000000) throw Error();
      const items = parseReport(JSON.parse(await file.text())).map((i) => ({
        ...i,
        tool: reportField(i.tool),
        summary: reportField(i.summary),
        location: reportField(i.location),
        rule: reportField(i.rule),
      }));
      set((old) =>
        [
          {
            file: reportField(file.name),
            imported: new Date().toISOString(),
            items,
          },
          ...old,
        ].slice(0, 5),
      );
      select(0);
    } catch {
      fail(
        "Import failed. Use SARIF 2.1.0 with rule IDs and messages or npm audit v2 JSON, up to 2 MB and 500 findings. Previous imports are unchanged.",
      );
    } finally {
      lock(false);
    }
  }
  const summary = r && counts(r.items);
  return (
    <article style={{ marginBottom: 18 }}>
      <details open={expanded}>
        <summary style={{ cursor: "pointer" }}>
          <strong>Review external assessments</strong> · SARIF or npm audit JSON
        </summary>
        <p>
          Use sanitized files. The last five imports stay in memory until you
          leave this view. Exports include messages and paths.
        </p>
        <label>
          Import report
          <input
            type="file"
            disabled={busy}
            accept=".json,.sarif"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void read(file);
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {r && (
          <>
            <div className="rpBar">
              <select
                aria-label="Import history"
                value={index}
                onChange={(e) => select(Number(e.target.value))}
              >
                {history.map((v, i) => (
                  <option key={i} value={i}>
                    {v.file} · {v.imported}
                  </option>
                ))}
              </select>
              <button
                onClick={() =>
                  download("assessment.json", {
                    file: r.file,
                    imported: r.imported,
                    note,
                    ...summary,
                    findings: r.items.map((i) => ({
                      ...i,
                      category: categories[i.category],
                    })),
                  })
                }
              >
                Download JSON
              </button>
              <button
                onClick={() =>
                  download(
                    "assessment.txt",
                    [
                      r.file,
                      r.imported,
                      note,
                      JSON.stringify(summary, null, 2),
                      ...r.items.map((i) =>
                        [
                          i.severity + " · " + i.rule + " · " + i.tool,
                          i.location,
                          i.summary,
                          "OWASP 2021 · " + categories[i.category],
                          "Suggested remediation — " + i.action,
                        ].join("\n"),
                      ),
                    ].join("\n\n"),
                  )
                }
              >
                Download text
              </button>
              <button disabled={busy} onClick={() => set([])}>
                Clear imports
              </button>
            </div>
            <Comparison key={r.imported} current={r.items} older={history.slice(index+1)} />
            <h3>{r.items.length} findings</h3>
            <p>{note}</p>
            <strong>
              {Object.entries(summary.severity)
                .map(([l, n]) => l + " " + n)
                .join(" · ")}
            </strong>
            <h3>OWASP Top 10 (2021) · mapped findings</h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))",
                gap: 8,
              }}
            >
              {Object.entries(summary.owasp2021).map(([c, n]) => (
                <span key={c}>
                  <b>{n}</b> {c}
                </span>
              ))}
            </div>
            {r.items.map((i, k) => (
              <details
                key={index + "-" + k}
                style={{
                  borderTop: "1px solid var(--line)",
                  padding: "14px 0",
                }}
              >
                <summary style={{ cursor: "pointer" }}>
                  <strong>{i.severity}</strong> · {i.rule} · {i.location}
                </summary>
                <p>
                  {i.tool} · {categories[i.category]}
                </p>
                <p>{i.summary}</p>
                <b>Suggested remediation</b>
                <p>{i.action}</p>
              </details>
            ))}
          </>
        )}
      </details>
    </article>
  );
}
