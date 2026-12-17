import { useMemo, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  Clock3,
  Database,
  Upload,
  TriangleAlert,
} from "lucide-react";
import { analyzeHar, type HarRecord } from "./har";
import { useApp, toast, download, fmt } from "./core";
import { Tag } from "./dashboard";
import "./analyzer.css";
function stats(rows: HarRecord[]) {
  const times = rows
    .map((x) => x.ms)
    .filter((v) => v >= 0)
    .sort((a, b) => a - b);
  const bytes = rows.map((x) => x.bytes).filter((v) => v >= 0);
  return [
    rows.length,
    rows.filter((x) => x.status >= 400).length,
    times.length ? Math.round(times[Math.ceil(times.length * 0.95) - 1]) : -1,
    bytes.length ? Math.round(bytes.reduce((a, b) => a + b, 0) / 1024) : -1,
  ];
}
function group(rows: HarRecord[], field: "notes" | "origin") {
  let counts = new Map<string, number>();
  for (const r of rows)
    for (const key of field === "notes" ? r.notes : [r.origin])
      counts.set(key, (counts.get(key) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
export default function Analyzer() {
  const { d, send, p } = useApp();
  const [imported, set] = useState<HarRecord[] | null>(null),
    [baseline, compare] = useState<HarRecord[] | null>(null),
    [q, search] = useState(""),
    [note, choose] = useState(""),
    [origin, host] = useState(""),
    [order, sort] = useState<"ms" | "bytes" | "status" | "wait" | "id">("ms"),
    [page, jump] = useState(0),
    [selected, pick] = useState<number>();
  const items = useMemo(
    () =>
      imported ??
      d.items.map(
        (x: any, i: number) =>
          ({
            id: i + 1,
            origin: x.scheme + "://" + x.host,
            path: x.path,
            method: x.method,
            status: x.status,
            ms: x.ms > 0 ? x.ms : -1,
            bytes: x.size > 0 ? x.size : -1,
            mime: x.mime,
            protocol: x.scheme,
            notes: [
              ...(x.status >= 400
                ? [x.status >= 500 ? "Server error" : "Client error"]
                : []),
              ...(x.ms >= 1000 ? ["Total time ≥ 1 s"] : []),
              ...(x.scheme === "http" ? ["Plain HTTP"] : []),
            ],
            headers: [],
            dns: -1,
            connect: -1,
            wait: -1,
            tls: -1,
            receive: -1,
          }) as HarRecord,
      ),
    [imported, d.items],
  ) as HarRecord[];
  function reset() {
    jump(0);
    pick(undefined);
  }
  function clear() {
    reset();
    search("");
    host("");
    choose("");
  }
  async function load(file?: File) {
    if (!file) return;
    try {
      if (file.size > 8388608) throw Error();
      const a = analyzeHar(await file.text());
      if (!a.length) throw Error();
      clear();
      set(a);
      toast(a.length + " HTTP records loaded in memory");
    } catch {
      toast("Choose a valid HTTP HAR up to 8 MiB and 10,000 entries.");
    }
  }
  const filter = (x: HarRecord) =>
    (!origin || x.origin === origin) &&
    (!note || x.notes.includes(note)) &&
    (!q ||
      [x.origin, x.path, x.method, x.status, x.mime, x.protocol, ...x.headers]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()));
  const rows = items
    .filter(filter)
    .sort((a, b) => (order === "id" ? a.id - b.id : b[order] - a[order]));
  const list = rows.slice(page * 40, page * 40 + 40),
    row = list.find((x) => x.id === selected) || list[0];
  const values = stats(rows),
    prev = baseline && stats(baseline.filter(filter));
  const bars = group(
    items.filter((x) => !origin || origin === x.origin),
    "notes",
  );
  const origins = group(items, "origin");
  const summary = {
    sampleSize: values[0],
    httpErrors: values[1],
    p95ms: values[2],
    knownSizeKiB: values[3],
    observations: group(rows, "notes"),
    baseline: prev,
  };
  return (
    <div className="analyzer">
      <div className="heading">
        <h1>Traffic Analyzer</h1>
        <span className="badge">
          {imported
            ? "Local HAR"
            : p.demo
              ? "Demo · latest page"
              : "Project · latest page"}
        </span>
        <div className="spacer" />
        <button
          onClick={() => {
            compare(baseline ? null : [...items]);
            toast(
              baseline
                ? "Baseline cleared"
                : "Baseline held in this tab. Import a second HAR to compare.",
            );
          }}
        >
          {baseline ? "Clear baseline" : "Set baseline"}
        </button>
        <button onClick={() => download("summary.json", summary)}>
          <ArrowDownToLine />
          Summary
        </button>
        <label className="control primary">
          <Upload />
          Load HAR
          <input
            type="file"
            hidden
            accept=".har,.json"
            onChange={(e) => {
              load(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <div className="stats">
        {["Requests", "HTTP errors", "P95 time · ms", "Known size · KiB"].map(
          (k, i) => {
            let Icon = [Activity, TriangleAlert, Clock3, Database][i],
              color = ["#317cff", "#f26664", "#8555ef", "#0ab697"][i];
            return (
              <section key={k}>
                <div>
                  <b style={{ color, background: color + "19" }}>
                    <Icon />
                  </b>
                  {k}
                </div>
                <strong>{values[i] < 0 ? "—" : fmt(values[i])}</strong>
                {prev && (
                  <small>
                    {prev[i] < 0 || values[i] < 0
                      ? "Unavailable"
                      : (values[i] >= prev[i] ? "+" : "") +
                        fmt(values[i] - prev[i]) +
                        " vs baseline"}
                  </small>
                )}
              </section>
            );
          },
        )}
      </div>
      <div className="an-grid">
        <section>
          <h2>
            Observations
            <button
              onClick={() => {
                clear();
              }}
            >
              Reset
            </button>
          </h2>
          {bars.map(([k, n]) => (
            <button
              className={"an-bar " + (note === k ? "chosen" : "")}
              key={k}
              onClick={() => {
                reset();
                choose(k === note ? "" : k);
              }}
            >
              <span>{k}</span>
              <b>{n}</b>
              <i style={{ width: (n / bars[0][1]) * 100 + "%" }} />
            </button>
          ))}
          {!bars.length && <p>No observations in this sample.</p>}
          <hr />
          <h2>Origins</h2>
          {origins.slice(0, 10).map(([k, n]) => (
            <button
              key={k}
              className={"an-bar " + (origin === k ? "chosen" : "")}
              onClick={() => {
                reset();
                host(k === origin ? "" : k);
                choose("");
              }}
            >
              <span>{k}</span>
              <b>{n}</b>
              <i
                style={{
                  width: (n / origins[0][1]) * 100 + "%",
                  background: "#10bc9e",
                }}
              />
            </button>
          ))}
          <p>
            Counts can overlap. A missing header in the archive may reflect
            incomplete recording. Review the response before classifying a
            finding.
          </p>
        </section>
        <section className="an-records">
          <div className="bar">
            <input
              placeholder="Search paths, types, status…"
              value={q}
              onChange={(e) => {
                reset();
                search(e.target.value);
              }}
            />
            <select
              aria-label="Sort records"
              value={order}
              onChange={(e) => {
                reset();
                sort(e.target.value as any);
              }}
            >
              {Object.entries({
                ms: "Slowest first",
                bytes: "Largest first",
                status: "Highest status",
                wait: "Longest wait",
                id: "Original order",
              }).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <div className="spacer" />
            {imported && (
              <button
                onClick={() => {
                  clear();
                  set(null);
                  compare(null);
                }}
              >
                Clear HAR
              </button>
            )}
          </div>
          <div className="an-scroll">
            <table>
              <thead>
                <tr>
                  {["Method", "Origin & path", "Status", "Time", "Bytes"].map(
                    (k) => (
                      <th key={k}>{k}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {list.map((x) => (
                  <tr
                    key={x.id}
                    className={x === row ? "chosen" : ""}
                    onClick={() => pick(x.id)}
                  >
                    <td>
                      <Tag v={x.method} />
                    </td>
                    <td>
                      <small>{x.origin}</small>
                      <code>{x.path}</code>
                    </td>
                    <td>
                      <Tag v={x.status || "—"} />
                    </td>
                    <td>{x.ms < 0 ? "—" : Math.round(x.ms) + " ms"}</td>
                    <td>{x.bytes < 0 ? "—" : fmt(x.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bar pager">
            {rows.length} records · Page {page + 1}
            <div className="spacer" />
            <button disabled={!page} onClick={() => jump(page - 1)}>
              Previous
            </button>
            <button
              disabled={page * 40 + 40 >= rows.length}
              onClick={() => jump(page + 1)}
            >
              Next
            </button>
          </div>
          {row && (
            <>
              <hr />
              <h2>
                Record #{row.id} · {row.mime}
                <button
                  onClick={() =>
                    send(24, {
                      text: [
                        row.method,
                        row.path,
                        row.status,
                        row.ms + " ms",
                        ...row.notes,
                      ].join(" · "),
                    })
                  }
                >
                  Record observation
                </button>
              </h2>
              <div className="an-times">
                {(["dns", "connect", "tls", "wait", "receive"] as const).map(
                  (k) => (
                    <div key={k}>
                      {k.toUpperCase()}
                      <b>{row[k] < 0 ? "—" : row[k] + " ms"}</b>
                      <i
                        style={{
                          width:
                            Math.min(
                              100,
                              (100 * Math.max(0, row[k])) / Math.max(1, row.ms),
                            ) + "%",
                        }}
                      />
                    </div>
                  ),
                )}
              </div>
              <p>
                {row.notes.join(" · ") || "No observations for this response."}
              </p>
              <p>
                {row.protocol} ·{" "}
                {row.headers.join(", ") ||
                  "No response header names available."}
              </p>
            </>
          )}
        </section>
      </div>
      <p>
        {imported
          ? "HAR data stays in this tab. Origins remain visible. Sensitive path segments, query strings, header values, cookies and bodies are omitted."
          : "Showing the latest " +
            items.length +
            " stored HTTP records. Load a browser HAR to inspect timings and response header names."}{" "}
        P95 uses the nearest rank. Unknown values are excluded. TLS can overlap
        connection time.
      </p>
    </div>
  );
}
