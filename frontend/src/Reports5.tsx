import PolicyReviews from "./PolicyReviews";
import AssessmentImport from "./AssessmentImportPanel";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, names, toast, useApp } from "./core";
import "./reports5.css";

const states = [
  "Passed",
  "Failed",
  "Partially assessed",
  "Not assessed",
  "Not applicable",
  "Requires manual review",
];
export default function Reports5() {
  const { p, page, bridge } = useApp(),
    path = p.id + "/reports5";
  const q = useQuery({ queryKey: [path], queryFn: () => api(path) });
  return (
    <div className="rp5">
      <h1>{names[page]}</h1>
      {page === 80 && (
        <PolicyReviews key={path + "/policy"} path={path + "/policy"} />
      )}
      {page === 80 && <AssessmentImport key={path} expanded={!!bridge?.compareReports} />}
      {q.data ? (
        <Workspace
          key={path + page}
          data={q.data}
          path={path}
          refresh={q.refetch}
        />
      ) : q.isError ? (
        "Records unavailable"
      ) : (
        "Loading records…"
      )}
    </div>
  );
}

function Workspace({
  data: a,
  path,
  refresh,
}: {
  data: {
    controls: any[];
    reports: any[];
    findings: any[];
    gate: any;
    formats: string[];
    sections: string[];
    kinds: string[];
    reasons: string[];
    passed: boolean;
    mode: string;
    coverage: number | null;
  };
  path: string;
  refresh: () => Promise<any>;
}) {
  const { page, go } = useApp();
  const key = path + (page === 89 ? "control" : "design");
  const fresh = {
    title: "Security assessment",
    kind: a.kinds[0],
    header: "Indian Servers Pvt. Ltd.",
    footer: "Confidential",
    sections: a.sections,
    selected: a.findings.slice(0, 100).map((f) => f.id),
    summary: "",
    conclusion: "",
    evidence: true,
  };
  const [d, set] = useState<any>(() =>
    page === 86
      ? a.gate
      : page === 89
        ? a.controls.find((x) => x.id === sessionStorage[key]) || {
            framework: "Internal",
            edition: "",
            ref: "",
            title: "",
            state: "Not assessed",
            notes: "",
            owner: "",
            evidence: "",
            exception: "",
            expiry: "",
            mandatory: true,
          }
        : a.reports.find((x) => x.id === sessionStorage[key]) ||
          a.reports[0] ||
          fresh,
  );
  const [preview, view] = useState<any>(),
    [fmt, format] = useState("pdf"),
    [busy, wait] = useState(false),
    [filter, find] = useState(""),
    [status, select] = useState("");
  const { updated, ...body } = d;
  const [attempt, retry] = useState(0);
  const [exportMessage, showExport] = useState("");
  useEffect(() => {
    if (page !== 81) return;
    let active = true;
    view(undefined);
    showExport("");
    api(path + "/preview", body)
      .then((result) => {
        if (active) view(result);
      })
      .catch(() => {
        if (active) view(false);
      });
    return () => {
      active = false;
    };
  }, [d, attempt, page, path]);
  function update(k: string, v: any) {
    set({ ...d, [k]: v });
  }
  function field(k: string, label: string, options?: string[]) {
    const required =
      page === 89 &&
      (["edition", "ref", "title"].includes(k) ||
        (k === "expiry" && !!d.exception.trim()));
    return (
      <label>
        {label}
        {options ? (
          <select
            aria-label={label}
            value={d[k]}
            onChange={(e) => update(k, e.target.value)}
          >
            {options.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : ["notes", "summary", "conclusion"].includes(k) ? (
          <textarea
            rows={4}
            value={d[k]}
            onChange={(e) => update(k, e.target.value)}
          />
        ) : (
          <input
            required={required}
            type={
              k === "expiry" ? "date" : k === "coverage" ? "number" : "text"
            }
            min={0}
            max={100}
            value={d[k]}
            onChange={(e) =>
              update(
                k,
                k === "coverage" && e.target.value !== ""
                  ? e.target.valueAsNumber
                  : e.target.value,
              )
            }
          />
        )}
      </label>
    );
  }
  const tick = (k: string, label: string) => (
    <label className="rpTick">
      <input
        type="checkbox"
        checked={d[k]}
        onChange={(e) => update(k, e.target.checked)}
      />
      {label}
    </label>
  );
  async function save(kind: string, next: number) {
    wait(true);
    try {
      const id = await api(path + "/" + kind, body);
      if (kind !== "gate") sessionStorage[key] = id;
      const result = (await refresh()).data;
      if (kind === "gate") set(result.gate);
      toast("Saved successfully");
      go(next);
    } catch {
      toast(
        "Unable to save. Review required fields and refresh stale records.",
      );
    } finally {
      wait(false);
    }
  }
  async function output() {
    wait(true);
    showExport("Preparing " + fmt.toUpperCase() + " report…");
    try {
      const r = await fetch("/api/" + path + "/export/" + fmt, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + sessionStorage.keyToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error();
      const blob = await r.blob();
      if (!blob.size) throw Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "assessment." + fmt;
      link.click();
      showExport(
        "Download requested · " +
          link.download +
          " · " +
          Math.ceil(blob.size / 1024) +
          " KB",
      );
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch {
      showExport(
        "Export failed. Check permissions and report sections, then retry.",
      );
    } finally {
      wait(false);
    }
  }
  const invalidCoverage =
    page === 86 &&
    (!Number.isInteger(d.coverage) || d.coverage < 0 || d.coverage > 100);
  const missingFindings =
    page === 81 && fmt === "sarif" && !d.sections.includes("Findings");
  if (page === 86)
    return (
      <div className="rpGrid">
        <article>
          <h2>Release policy</h2>
          {tick("critical", "Block confirmed critical findings")}
          {tick("high", "Block confirmed high findings")}
          {tick("controls", "Require resolution of mandatory controls")}
          {field("coverage", "Minimum coverage (%)")}
          {invalidCoverage && (
            <p role="status">Enter a whole percentage from 0 to 100.</p>
          )}
          <button
            className="primary"
            disabled={busy || invalidCoverage}
            onClick={() => save("gate", 86)}
          >
            Save gate
          </button>
        </article>
        <article>
          <small>{a.mode.toUpperCase()} · SAVED POLICY</small>
          <h2>{a.passed ? "Gate passed" : "Release blocked"}</h2>
          {a.reasons.map((r) => (
            <p key={r}>{r}</p>
          ))}
          <p>
            Latest assessment coverage ·{" "}
            {a.coverage === null ? "Unknown" : a.coverage + "%"}
          </p>
          <button onClick={() => refresh()}>Re-evaluate</button>
          <h3>Local integration</h3>
          <code>GET /api/{path}/gate</code>
          <p>
            Read the authenticated JSON response on this machine. Fail the
            pipeline on errors, a non-production mode or a false passed value.
            Hosted connectors are unavailable.
          </p>
        </article>
      </div>
    );
  if (page === 89) {
    const missing = [
      !d.edition.trim() && "edition",
      !d.ref.trim() && "control ID",
      !d.title.trim() && "control title",
      d.state === "Passed" &&
        !d.evidence &&
        !d.notes.trim() &&
        "review notes or evidence",
      d.exception.trim() && !d.expiry && "exception expiry",
    ].filter(Boolean);
    return (
      <div className="rpGrid">
        <article>
          <h2>Requirement</h2>
          {field("framework", "Framework", [
            "Internal",
            "OWASP ASVS",
            "OWASP WSTG",
            "NIST",
            "ISO 27001",
            "PCI DSS",
          ])}
          {field("edition", "Edition")}
          {field("ref", "Control ID")}
          {field("title", "Control title")}
          {field("owner", "Owner")}
          {tick("mandatory", "Mandatory for release")}
        </article>
        <article>
          <h2>Review</h2>
          {field("state", "Status", states)}
          <label>
            Evidence reference
            <select
              value={d.evidence}
              onChange={(e) => update("evidence", e.target.value)}
            >
              <option value="">Manual review</option>
              {a.findings.map((f) => (
                <option key={f.id} value={f.evidence}>
                  {f.rule} · {f.evidence}
                </option>
              ))}
            </select>
          </label>
          {field("notes", "Review notes (required to pass without evidence)")}
          {field("exception", "Exception rationale")}
          {field("expiry", "Exception expiry")}
          <p role="status">
            {missing.length
              ? "Required before saving — " + missing.join(", ")
              : "Ready to save"}
          </p>
          <button
            disabled={busy || !!missing.length}
            className="primary"
            onClick={() => save("control", 88)}
          >
            Save control
          </button>{" "}
          <button onClick={() => go(88)}>Cancel</button>
        </article>
      </div>
    );
  }
  if (page === 88) {
    const open = (id = "") => {
      sessionStorage[path + "control"] = id;
      go(89);
    };
    const list = a.controls.filter(
      (x) =>
        (!status || x.state === status) &&
        [x.title, x.owner, x.ref, x.framework]
          .join(" ")
          .toLowerCase()
          .includes(filter.toLowerCase()),
    );
    return (
      <>
        <div className="rpStats">
          {["All controls", "Passed", "Failed", "Not assessed"].map((s, i) => (
            <button key={s} onClick={() => select(i ? s : "")}>
              <strong>
                {a.controls.filter((x) => !i || x.state === s).length}
              </strong>
              {s}
            </button>
          ))}
        </div>
        <article>
          <div className="rpBar">
            <input
              aria-label="Search controls"
              placeholder="Search controls or owners"
              value={filter}
              onChange={(e) => find(e.target.value)}
            />
            <select
              aria-label="Filter status"
              value={status}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">All statuses</option>
              {states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button className="primary" onClick={() => open()}>
              Add control
            </button>
          </div>
          <p>
            Manually mapped requirements. Counts describe recorded reviews only
            and do not establish certification.
          </p>
          {!list.length ? (
            "No matching controls."
          ) : (
            <table>
              <thead>
                <tr>
                  {["Control", "Framework", "Owner", "Evidence", "Status"].map(
                    (s) => (
                      <th key={s}>{s}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <button onClick={() => open(x.id)}>
                        {x.ref} · {x.title}
                      </button>
                    </td>
                    <td>
                      {x.framework} {x.edition}
                    </td>
                    <td>{x.owner || "Unassigned"}</td>
                    <td>{x.evidence || "—"}</td>
                    <td>{x.state}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </article>
      </>
    );
  }
  if (page === 81)
    return (
      <>
        <div className="rpBar">
          <button onClick={() => go(80)}>Edit design</button>
          <select
            aria-label="Export format"
            disabled={busy}
            value={fmt}
            onChange={(e) => {
              format(e.target.value);
              showExport("");
            }}
          >
            {a.formats.map((f) => (
              <option key={f} value={f}>
                {f.toUpperCase()}
              </option>
            ))}
          </select>
          <button
            disabled={busy || !preview || missingFindings}
            className="primary"
            onClick={output}
          >
            Export report
          </button>
        </div>
        <p role="status">
          {missingFindings
            ? "Include the Findings section in Edit design to export SARIF."
            : exportMessage ||
              "Exports use current evidence. SARIF includes findings only."}
        </p>
        {preview ? (
          <article className="rpPaper">
            <small>
              {preview.header} · {preview.mode.toUpperCase()}
            </small>
            <h2>{preview.title}</h2>
            {preview.kind}
            {preview.sections.map((s: { name: string; items: string[] }) => (
              <section key={s.name}>
                <h3>{s.name}</h3>
                {s.items.map((v, i) => (
                  <p key={i}>{v}</p>
                ))}
              </section>
            ))}
            <small>{preview.footer}</small>
          </article>
        ) : preview === false ? (
          <div role="alert" className="rpBar">
            Preview unavailable. Retry or review your selection in the designer.
            <button onClick={() => retry((n) => n + 1)}>Retry preview</button>
          </div>
        ) : (
          "Preparing preview…"
        )}
      </>
    );
  function toggle(k: string, v: string) {
    update(
      k,
      d[k].includes(v) ? d[k].filter((x: string) => x !== v) : [...d[k], v],
    );
  }
  function move(v: string, i: number) {
    if (!d.sections.includes(v)) return;
    const order = d.sections.filter((x: string) => x !== v);
    order.splice(i, 0, v);
    update("sections", order);
  }
  return (
    <>
      <div className="rpBar">
        <select
          aria-label="Saved reports"
          value={d.id || ""}
          onChange={(e) =>
            set(a.reports.find((x) => x.id === e.target.value) || fresh)
          }
        >
          <option value="">New report</option>
          {a.reports.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title} · v{x.version}
            </option>
          ))}
        </select>
        <button onClick={() => set(fresh)}>New design</button>
        <button
          className="primary"
          disabled={busy || !d.title.trim() || !d.sections.length}
          onClick={() => save("report", 81)}
        >
          Save &amp; preview
        </button>
      </div>
      {(!d.title.trim() || !d.sections.length) && (
        <p role="status">Enter a title and select at least one section.</p>
      )}
      <div className="rpGrid">
        <article>
          <h2>Report narrative</h2>
          {field("title", "Title")}
          {field("kind", "Report type", a.kinds)}
          {field("header", "Header")}
          {field("summary", "Executive summary")}
          {field("conclusion", "Conclusion")}
          {field("footer", "Footer")}
        </article>
        <article>
          <h2>Section order</h2>
          {[
            ...d.sections,
            ...a.sections.filter((s) => !d.sections.includes(s)),
          ].map((s, i) => (
            <div
              key={s}
              className="rpBar"
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", s)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => move(e.dataTransfer.getData("text/plain"), i)}
            >
              <label className="rpTick">
                <input
                  type="checkbox"
                  checked={d.sections.includes(s)}
                  onChange={() => toggle("sections", s)}
                />
                {s}
              </label>
              <button
                disabled={!i || i >= d.sections.length}
                aria-label={"Move up " + s}
                onClick={() => move(s, i - 1)}
              >
                ↑
              </button>
              <button
                disabled={i >= d.sections.length - 1}
                aria-label={"Move down " + s}
                onClick={() => move(s, i + 1)}
              >
                ↓
              </button>
            </div>
          ))}
          <h2>Selected findings · {d.selected.length}/100</h2>
          {tick("evidence", "Include evidence references")}
          <button onClick={() => update("selected", [])}>
            Clear selection
          </button>
          {!a.findings.length ? (
            <p>No eligible findings in this project.</p>
          ) : (
            a.findings.map((f) => (
              <label key={f.id} className="rpTick">
                <input
                  type="checkbox"
                  checked={d.selected.includes(f.id)}
                  onChange={() => toggle("selected", f.id)}
                />
                {f.severity} · {f.name} · {f.status}
              </label>
            ))
          )}
        </article>
      </div>
    </>
  );
}
