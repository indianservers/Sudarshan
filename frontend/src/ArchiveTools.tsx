import { useState } from "react";
import { api, download } from "./core";
import "./archive7.css";

type Entry = {
  id: string;
  url: string;
  method: string;
  mime: string;
  size: number;
  t: number;
  status: number;
  depth: number | null;
};
type Graph = {
  nodes: Entry[];
  edges: { source: string; target: string; kind: string }[];
  start: string;
};
type Change = {
  method: string;
  url: string;
  kind: string;
  fields: (keyof Entry)[];
  before: Entry | null;
  after: Entry | null;
};
type Delta = {
  changes: Change[];
  same: number;
  earlier: number;
  later: number;
  truncated: boolean;
};
const tabs = ["Reachable", "All records", "References", "Compare periods"];
const timestamp = (n: number) => new Date(n * 1000).toISOString().slice(0, 19);
export default function ArchiveTools({
  project,
  graph: g,
}: {
  project: string;
  graph: Graph;
}) {
  const [tab, view] = useState(0),
    [q, query] = useState(""),
    [method, setMethod] = useState(""),
    [mime, setMime] = useState(""),
    [code, status] = useState(""),
    [focus, choose] = useState(""),
    [kind, select] = useState(""),
    [when, time] = useState(timestamp(g.nodes[0]?.t || Date.now() / 1000)),
    [delta, result] = useState<Delta>(),
    [busy, lock] = useState(false),
    [failed, fail] = useState(false);
  const index = new Map(g.nodes.map((x) => [x.id, x])),
    current = index.get(focus) || index.get(g.start);
  const visible = g.nodes
    .filter(
      (n) =>
        (tab === 1 || n.depth !== null) &&
        (!method || n.method === method) &&
        (!mime || n.mime === mime) &&
        String(n.status).startsWith(code) &&
        n.url.toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      tab === 1 ? b.t - a.t : Number(a.depth) - Number(b.depth),
    );
  const subset = delta?.changes.filter((x) => !kind || x.kind === kind) || [];
  async function compare() {
    lock(true);
    fail(false);
    result(undefined);
    try {
      result(
        await api(
          project +
            "/map6/compare?split=" +
            Math.floor(Date.parse(when + "Z") / 1000),
        ),
      );
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  const optionList = (key: "method" | "mime") =>
    Array.from(new Set(g.nodes.map((x) => x[key]).filter(Boolean)))
      .sort()
      .map((v) => <option key={v}>{v}</option>);
  return (
    <div className="archive7">
      <div className="bar">
        {tabs.map((title, i) => (
          <button key={title} aria-pressed={tab === i} onClick={() => view(i)}>
            {title}
          </button>
        ))}
      </div>
      {tab < 2 && (
        <>
          <div className="bar">
            <input
              type="search"
              placeholder="Filter recorded URLs"
              aria-label="Filter recorded URLs"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
            <select
              aria-label="Map method"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option value="">Any method</option>
              {optionList("method")}
            </select>
            <select
              aria-label="Map status"
              value={code}
              onChange={(e) => status(e.target.value)}
            >
              <option value="">Any status</option>
              {[1, 2, 3, 4, 5].map((v) => (
                <option key={v} value={v}>
                  {v}xx
                </option>
              ))}
            </select>
            <select
              aria-label="Map content type"
              value={mime}
              onChange={(e) => setMime(e.target.value)}
            >
              <option value="">Any type</option>
              {optionList("mime")}
            </select>
            <button
              onClick={() => {
                query("");
                status("");
                setMethod("");
                setMime("");
              }}
            >
              Reset filters
            </button>
            <button
              disabled={!visible.length}
              onClick={() =>
                download(
                  "recorded-urls.txt",
                  [...new Set(visible.map((x) => x.url))].join("\n"),
                )
              }
            >
              Export URLs ({visible.length})
            </button>
          </div>
          <div className="a7Rows">
            {visible.map((x) => (
              <div
                key={x.id}
                style={{
                  paddingLeft: tab === 0 ? Math.min(x.depth || 0, 8) * 12 : 0,
                }}
              >
                <b>
                  {x.method} · {x.status}
                </b>
                <code>{x.url}</code>
                <small>{tab === 0 ? "Level " + x.depth : x.mime}</small>
                <button
                  onClick={() => {
                    choose(x.id);
                    view(2);
                  }}
                >
                  Find references
                </button>
              </div>
            ))}
            {!visible.length && <p>No matching records.</p>}
          </div>
        </>
      )}
      {tab === 2 && current && (
        <>
          <label>
            Inspect record{" "}
            <select value={current.id} onChange={(e) => choose(e.target.value)}>
              {g.nodes.map((n) => (
                <option value={n.id} key={n.id}>
                  {n.method} {n.url}
                </option>
              ))}
            </select>
          </label>
          {(["source", "target"] as const).map((dir) => {
            const edges = g.edges.filter((x) => x[dir] === current.id);
            return (
              <div key={dir}>
                <h3>
                  {dir === "source"
                    ? "Links from this page"
                    : "References to this page"}{" "}
                  · {edges.length}
                </h3>
                <div className="a7Rows">
                  {edges.map((x) => {
                    const other = index.get(
                      dir === "source" ? x.target : x.source,
                    )!;
                    return (
                      <div key={other.id}>
                        <b>{x.kind}</b>
                        <code>{other.url}</code>
                        <button onClick={() => choose(other.id)}>
                          Inspect
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <small>
            Only links with a saved destination appear. Metadata-only records
            have no HTML to parse.
          </small>
        </>
      )}
      {tab === 3 && (
        <>
          <p>
            Compare the latest response per method and URL before the cutoff
            with the latest from that second onward. A missing record only means
            it was not observed in that period.
          </p>
          <div className="bar">
            <label>
              Cutoff (UTC){" "}
              <input
                type="datetime-local"
                step="1"
                value={when}
                onChange={(e) => {
                  time(e.target.value);
                  result(undefined);
                }}
              />
            </label>
            <button
              className="primary"
              disabled={!when || busy}
              onClick={compare}
            >
              {busy ? "Comparing…" : "Compare maps"}
            </button>
            {delta && (
              <button onClick={() => download("map-comparison.json", delta)}>
                Export comparison
              </button>
            )}
          </div>
          {failed && (
            <p role="alert">
              Could not compare records. Check the date and project access.
            </p>
          )}
          {delta && (
            <>
              <div className="bar">
                <b>
                  {delta.earlier} earlier · {delta.later} later · {delta.same}{" "}
                  unchanged metadata
                </b>
                <select
                  aria-label="Comparison category"
                  value={kind}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">All differences</option>
                  {["Changed", "Earlier only", "Later only"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </div>
              {delta.truncated && (
                <p role="alert">
                  Archive limits reached. Comparison covers a subset of the
                  records.
                </p>
              )}
              <div className="a7Rows">
                {subset.map((x) => (
                  <div key={x.method + " " + x.url}>
                    <b>{x.kind}</b>
                    <code>
                      {x.method} {x.url}
                    </code>
                    <span>
                      {x.fields
                        .map(
                          (k) => k + " " + x.before?.[k] + " → " + x.after?.[k],
                        )
                        .join(" · ") || "HTTP " + (x.before || x.after)?.status}
                    </span>
                  </div>
                ))}
                {!subset.length && <p>No matching differences.</p>}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
