import { useState, useEffect } from "react";
import { useApp, time } from "./core";
import {
  snapshot,
  group,
  summary,
  previous,
  type Row,
  type Marks,
  type State,
} from "./review10";
import "./intercept10.css";
export default function Intercept({
  reload,
}: {
  reload: () => Promise<{ data?: { items: Row[] }; isError: boolean }>;
}) {
  const [loading, busy] = useState(false);
  const { bridge, d, go, exportFile } = useApp();
  const picked = !!bridge.review;
  const [rows, setRows] = useState<Row[]>(() =>
    snapshot(bridge.review ?? d.items),
  );
  const [marks, setMarks] = useState<Marks>({}),
    [undo, setUndo] = useState<Marks[]>([]);
  const [focus, setFocus] = useState(""),
    [mask, hide] = useState(true),
    [collapse, fold] = useState(false);
  const [filter, setFilter] = useState("All"),
    [watch, setWatch] = useState("Any"),
    [slow, setSlow] = useState(1000);
  const [clock, tick] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  const counts = summary(rows, marks);
  const pending = (r: Row) => marks[r.id] ?? "Pending";
  const hits = rows.filter(
    (r) =>
      watch === "Any" ||
      (watch === "Errors"
        ? r.status >= 400
        : watch === "Slow"
          ? r.ms >= slow
          : r.scheme.toLowerCase() === "http"),
  );
  const visible = hits.filter((r) => filter === "All" || pending(r) === filter);
  const groups = group(visible, collapse);
  const x = visible.find((r) => r.id === focus) ?? visible[0];
  const index = visible.indexOf(x);
  const old = x && previous(rows, x);
  const delta = d.items.filter(
    (r: Row) => !rows.some((y) => y.id === r.id),
  ).length;
  function decide(list: Row[], value: State) {
    setUndo([...undo.slice(-29), marks]);
    const next = { ...marks };
    list.forEach((r) => (next[r.id] = value));
    setMarks(next);
    if (list.length === 1 && filter === "All" && value !== "Pending") {
      const nextRow = [
        ...visible.slice(index + 1),
        ...visible.slice(0, index),
      ].find((y) => pending(y) === "Pending");
      if (nextRow) setFocus(nextRow.id);
    }
  }
  function move(step: number) {
    const r = visible[index + step];
    if (r) setFocus(r.id);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement)?.tagName) ||
        document.querySelector("dialog[open]")
      )
        return;
      if (e.key === "j") move(1);
      if (e.key === "k") move(-1);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function address(r: Row) {
    return mask
      ? "Route " +
          (routes.indexOf(JSON.stringify([r.scheme, r.host, r.path])) + 1)
      : r.host + r.path;
  }
  const routes = [
    ...new Set(rows.map((r) => JSON.stringify([r.scheme, r.host, r.path]))),
  ];
  return (
    <section className="ir10">
      <div className="bar">
        <h1>Intercept Review</h1>
        <span>{picked ? "History selection" : "Latest page"} · Frozen</span>
        <div className="spacer" />
        <button onClick={() => go(4)}>Traffic History</button>
        <button
          disabled={!rows.length}
          onClick={() => exportFile("review-counts.json", counts)}
        >
          Export counts
        </button>
      </div>
      <p>
        Recorded HTTP traffic only. No requests are held or modified. Decisions
        clear when you leave this view.
      </p>
      <div className="bar">
        <strong>{counts.Reviewed} reviewed</strong>
        <progress max={rows.length || 1} value={counts.Reviewed} />
        <span>
          {counts.Pending} pending · {counts.Deferred} deferred ·{" "}
          {counts.records} total
        </span>
        <div className="spacer" />
        {!picked && (
          <button
            disabled={loading}
            onClick={async () => {
              if (
                undo.length &&
                !confirm(
                  "Replace this snapshot? Decisions for records outside the latest page and undo history will be lost.",
                )
              )
                return;
              busy(true);
              const fresh = await reload().finally(() => busy(false));
              if (fresh.isError || !fresh.data) return;
              const latest = snapshot(fresh.data.items);
              setRows(latest);
              setUndo([]);
              hide(true);
              setMarks(
                Object.fromEntries(latest.map((r) => [r.id, pending(r)])),
              );
              setFocus("");
            }}
          >
            Refresh snapshot ({delta} different)
          </button>
        )}
        <button onClick={() => hide(!mask)}>
          {mask ? "Reveal routes" : "Mask routes"}
        </button>
      </div>
      <div className="bar">
        <select
          aria-label="Watch condition"
          value={watch}
          onChange={(e) => setWatch(e.target.value)}
        >
          <option value="Any">All traffic</option>
          <option>Errors</option>
          <option>Slow</option>
          <option value="HTTP">Plain HTTP</option>
        </select>
        {watch === "Slow" && (
          <label>
            Minimum ms{" "}
            <input
              type="number"
              min="0"
              value={slow}
              onChange={(e) => setSlow(Math.max(0, +e.target.value))}
            />
          </label>
        )}
        <select
          aria-label="Review state"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          {["All", "Pending", "Deferred", "Reviewed"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={collapse}
            onChange={(e) => fold(e.target.checked)}
          />{" "}
          Group repeats
        </label>
        <span>{visible.length} matching</span>
        <div className="spacer" />
        <button
          disabled={loading || !visible.length}
          onClick={() => {
            if (confirm("Defer all " + visible.length + " matching records?"))
              decide(visible, "Deferred");
          }}
        >
          Defer matching
        </button>
        <button
          disabled={loading || !undo.length}
          onClick={() => {
            setMarks(undo[undo.length - 1]);
            setUndo(undo.slice(0, -1));
          }}
        >
          Undo
        </button>
      </div>
      {!x ? (
        <p>
          {rows.length
            ? "No matching records. Adjust the filters."
            : "No HTTP records. Import an authorized HAR in HTTP Inspector first."}
        </p>
      ) : (
        <div className="irbody">
          <div className="irlist">
            {groups.map((g) => {
              const r = g.find((y) => y.id === x.id) ?? g[0];
              return (
                <button
                  key={g[0].id}
                  aria-pressed={r.id === x.id}
                  onClick={() =>
                    setFocus(
                      g[(g.indexOf(r) + (r.id === x.id ? 1 : 0)) % g.length].id,
                    )
                  }
                >
                  <small>{time(r.t)}</small>
                  <b>{r.method}</b>
                  <span>{address(r)}</span>
                  <b>{r.status || "—"}</b>
                  <small>{r.ms} ms</small>
                  <span>{g.length > 1 ? "× " + g.length : pending(r)}</span>
                </button>
              );
            })}
          </div>
          <div className="ircard">
            <div className="bar">
              <button disabled={index === 0} onClick={() => move(-1)}>
                Previous · K
              </button>
              {index + 1} / {visible.length}
              <button
                disabled={index === visible.length - 1}
                onClick={() => move(1)}
              >
                Next · J
              </button>
            </div>
            <h2>
              {x.method} {address(x)}
            </h2>
            <p>
              {new Date(x.t * 1000).toISOString()} ·{" "}
              {Math.max(0, Math.floor((clock / 1000 - x.t) / 60))} min ago
            </p>
            <strong>
              {x.scheme.toUpperCase()} · {pending(x)}
            </strong>
            <h3>Previous matching route</h3>
            {!old && <p>No earlier match in this snapshot.</p>}
            <table>
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Selected</th>
                  <th>Earlier</th>
                </tr>
              </thead>
              <tbody>
                {(["status", "ms", "size", "mime"] as const).map((k, i) => (
                  <tr key={k}>
                    <td>{["Status", "Time (ms)", "Bytes", "Type"][i]}</td>
                    <td>{x[k] ?? "—"}</td>
                    <td>{old?.[k] ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="bar">
              {(["Reviewed", "Deferred", "Pending"] as const).map((k) => (
                <button
                  className={k === "Reviewed" ? "primary" : ""}
                  disabled={loading || pending(x) === k}
                  key={k}
                  onClick={() => decide([x], k)}
                >
                  {k === "Reviewed"
                    ? "Mark reviewed"
                    : k === "Deferred"
                      ? "Defer"
                      : "Reset"}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
