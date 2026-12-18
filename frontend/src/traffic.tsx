import BrowserControl from "./BrowserControl";
import { trafficStats } from "./trafficStats";
import { snapshot } from "./review10";
import { exportRows } from "./history6";
import FrameReview8 from "./FrameReview8";
import { queueForReview } from "./Organizer9";
import { production } from "./mode";
import React, { useState, useRef, useEffect } from "react";
import { TabulatorFull as Table } from "tabulator-tables";
import "tabulator-tables/dist/css/tabulator.min.css";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import WorkerFactory from "monaco-editor/esm/vs/editor/editor.worker?worker";
import "monaco-editor/esm/vs/basic-languages/xml/xml.contribution";
import "monaco-editor/esm/vs/basic-languages/html/html.contribution";
import {
  Star,
  Pause,
  Play,
  Copy,
  Trash2,
  ArrowRight,
  Folder,
  ChevronLeft,
  ChevronRight,
  Save,
} from "lucide-react";
import { useApp, names, date, time, pref, toast } from "./core";
import { ObservationTools } from "./ObservationTools";
import { Lab } from "./manage";
import { Tag } from "./dashboard";
(self as any).MonacoEnvironment = { getWorker: () => new WorkerFactory() };
monaco.languages.register({ id: "json" });
monaco.languages.setMonarchTokensProvider("json", {
  tokenizer: {
    root: [
      [/".*?"(?=\s*:)/, "keyword"],
      [/".*?"/, "string"],
      [/\d+/, "number"],
      [/true|false|null/, "keyword"],
    ],
  },
});
function Editor({ text, lang }: any) {
  let ref = useRef<HTMLDivElement>(null);
  const { dark } = useApp(),
    [font] = pref("font", 13),
    [wrap] = pref("wrap", true);
  useEffect(() => {
    let editor = monaco.editor.create(ref.current!, {
      value: text,
      language: lang,
      theme: dark ? "vs-dark" : "vs",
      readOnly: true,
      automaticLayout: true,
      minimap: { enabled: false },
      wordWrap: wrap ? "on" : "off",
      fontSize: font,
      scrollBeyondLastLine: false,
      lineNumbersMinChars: 3,
      padding: { top: 14 },
      links: false,
    });
    return () => {
      let model = editor.getModel();
      editor.dispose();
      model?.dispose();
    };
  }, [text, lang, dark]);
  return <div className="editor" ref={ref} />;
}
function Pane({ x, response }: any) {
  const [choice, set] = useState<string | null>(null);
  const tab = choice ?? (x.scheme === "https" && !x.body
    ? "Message"
    : response ? "Body" : "Headers");
  const pairs = response ? x.responseHeaders : x.requestHeaders;
  const headers = pairs?.length
    ? pairs.map(([name, value]: string[]) => name + ": " + value).join("\n")
    : "No retained headers for this message.";

  let body = response
    ? x.body || "Response body unavailable"
    : "No request body stored";
  if (response && x.mime === "application/json" && body)
    try {
      body = JSON.stringify(JSON.parse(body), null, 2);
    } catch {}
  let text = (
    {
      Headers: headers,
      Body: body,
      Message: [
        response
          ? `${x.protocol || "HTTP"} ${x.status}`
          : `${x.method} ${x.scheme}://${x.host}${x.path}`,
        `Source: ${x.source || "Unknown"}`,
        ...(response ? [
          `MIME: ${x.mime || "Unknown"}`,
          `Elapsed: ${x.ms > 0 ? x.ms + " ms" : "Unavailable"}`,
          `Size: ${x.size > 0 ? x.size + " B" : "Unknown or empty"}`,
        ] : []),
        "",
        "Retained headers",
        headers,
        "",
        body,
      ].join("\n"),
      Metadata: JSON.stringify({ ...x, body: undefined }, null, 2),
      Timing:
        x.ms <= 0 ? "Timing unavailable" : "Total elapsed: " + x.ms + " ms",
      Parameters: "Query values and cookies omitted by design.",
    } as any
  )[tab];
  return (
    <div className="pane">
      <h2>
        {response ? "Response" : "Request"}{" "}
        {(tab === "Headers" || tab === "Message") && "· Selected fields"}
        <button
          title="Copy displayed text"
          onClick={() =>
            navigator.clipboard.writeText(text).then(() => toast("Copied"))
          }
        >
          <Copy />
        </button>
      </h2>
      <div className="bar">
        {["Headers", "Body", "Message", "Metadata", "Timing", "Parameters"].map(
          (v) => (
            <button
              key={v}
              className={v === tab ? "chosen" : ""}
              onClick={() => set(v)}
            >
              {v}
            </button>
          ),
        )}
      </div>
      <Editor
        text={text}
        lang={
          tab === "Metadata"
            ? "json"
            : tab === "Body"
              ? x.mime.split("/")[1]
              : "plaintext"
        }
      />
    </div>
  );
}
function Viewer({ x }: any) {
  const { act, select, go, page, send, p } = useApp();
  const first = useRef<any>(null);
  if (!x)
    return (
      <section>
        Select a request in traffic history.{" "}
        <button onClick={() => go(4)}>View history</button>
      </section>
    );
  return (
    <section className="viewer">
      <div className="bar">
        <Tag v={x.method} />
        <code>
          {x.scheme}://{x.host}
          {x.path}
        </code>
        <Tag v={x.status} />
        {x.ms > 0 ? x.ms + " ms" : "Timing unavailable"} ·{" "}
        {x.size > 0 ? x.size + " B" : "Size unknown or empty"}
        <div className="spacer" />
        <button
          title="Bookmark"
          onClick={() => {
            act("Bookmark", x);
            select({ ...x, star: !x.star });
          }}
        >
          <Star fill={x.star ? "orange" : "none"} />
        </button>
        <button
          onClick={() => {
            let note = prompt("Note (no secrets)", x.note);
            if (note !== null) {
              act("Note", x, note);
              select({ ...x, note });
            }
          }}
        >
          Note
        </button>
        <select
          aria-label="Send record to"
          value=""
          onChange={(e) => {
            const n = Number(e.target.value);
            if (n === 19) {
              const left = first.current;
              if (!left) {
                first.current = { body: x.body, ms: x.ms };
                toast(
                  "First response selected. Choose Compare on a second row.",
                );
                return;
              }
              first.current = null;
              const a = left;
              send(19, {
                left: a.body,
                right: x.body,
                latency: x.ms > 0 && a.ms > 0 ? x.ms - a.ms : undefined,
              });
              return;
            }
            send(n, {
              p: x.p,
              path: x.path,
              method: x.method,
              text: x.body,
              source: x.id,
              host: x.host,
            });
          }}
        >
          <option disabled value="">
            Send to…
          </option>
          {(production ? [39, 18, 19, 24] : [39, 12, 18, 19, 24, 22, 15])
            .filter((n) => x.body || ![18, 19].includes(n))
            .map((n) => (
              <option key={n} value={n}>
                {n === 19 ? "Compare responses" : names[n]}
              </option>
            ))}
        </select>
        {page !== 6 && (
          <button onClick={() => go(6)}>
            Expand <ArrowRight />
          </button>
        )}
        <button
          title="Delete record"
          onClick={async () => {
            if (confirm("Remove this record?")) {
              await act("Delete", x);
              select(null);
            }
          }}
        >
          <Trash2 />
        </button>
      </div>
      <div className="panes">
        <Pane x={x} />
        <Pane x={x} response />
      </div>
    </section>
  );
}
const palette = new Map([
  ["Amber", "#e7a119"],
  ["Blue", "#327bee"],
  ["Green", "#13a281"],
  ["Rose", "#e54c78"],
  ["Violet", "#9357dd"],
]);
function Grid({ items, pick, colors, checked, toggle }: any) {
  const ref = useRef<HTMLDivElement>(null);
  const selection = useRef({ checked, toggle });
  selection.current = { checked, toggle };
  const fn = useRef(pick);
  fn.current = pick;
  useEffect(() => {
    const table = new Table(ref.current!, {
      data: items,
      height: "100%",
      layout: "fitColumns",
      movableColumns: true,
      selectableRows: 1,
      columnDefaults: { formatter: "plaintext", minWidth: 78 },
      rowFormatter(row) {
        const color = palette.get(colors?.[row.getData().id]);
        row.getElement().style.borderLeft = color ? "5px solid " + color : "";
      },
      columns: [
        ...(colors
          ? [
              {
                title: "Pick",
                width: 55,
                minWidth: 55,
                headerSort: false,
                formatter: (cell: any) => {
                  const box = document.createElement("input");
                  const id = cell.getRow().getData().id;
                  box.type = "checkbox";
                  box.style.cssText = "width:16px;height:16px;cursor:pointer";
                  box.setAttribute("aria-label", "Pick record " + id);
                  box.checked = selection.current.checked.includes(id);
                  box.onclick = (e) => {
                    e.stopPropagation();
                    selection.current.toggle(id);
                  };
                  return box;
                },
              },
            ]
          : []),
        { title: "#", formatter: "rownum", width: 55, minWidth: 50 },
        ...[
          "t",
          "method",
          "host",
          "path",
          "status",
          "ms",
          "size",
          "mime",
          "scheme",
          "note",
          "star",
          "source",
          "protocol",
        ].map((field, i) => ({
          field,
          title: [
            "Time (UTC)",
            "Method",
            "Host",
            "Path",
            "Status",
            "ms",
            "Bytes",
            "Type",
            "Protocol",
            "Notes",
            "Saved",
            "Source",
            "HTTP version",
          ][i],
          minWidth: [104, 92, 158, 180, 84, 66, 78, 140, 98, 120, 90, 135, 120][
            i
          ],
          formatter: (cell: any) => {
            let el = document.createElement("span"),
              v = cell.getValue();
            el.textContent =
              i === 5 && v <= 0
                ? "—"
                : i === 0
                  ? time(v)
                  : i === 10
                    ? v
                      ? "★"
                      : ""
                    : String(v ?? "");
            if (i === 1 || i === 4)
              el.className =
                "tag t" + String(v)[0] + (v === "POST" ? " post" : "");
            return el;
          },
        })),
      ],
    });
    table.on("rowClick", (_, row) => fn.current(row.getData()));
    table.on("rowContext", (e, row) => {
      e.preventDefault();
      fn.current(row.getData(), true);
    });
    return () => table.destroy();
  }, [items, colors]);
  return (
    <div className="gridwrap">
      <div ref={ref} />
    </div>
  );
}
function Explorer() {
  const { d, go } = useApp(),
    [query, set] = useState(""),
    [sel, pick] = useState<any>(null);
  const tree: any = {};
  for (let x of d.endpoints) {
    if (!(x.host + x.path).includes(query)) continue;
    let node = tree;
    for (let k of [x.scheme + "://" + x.host, ...x.path.slice(1).split("/")])
      node = node[k] ??= {};
    node.$ = x;
  }
  function render(node: any): any {
    return Object.keys(node)
      .filter((k) => k !== "$")
      .map((k) =>
        node[k].$ ? (
          <button
            key={k}
            className={sel === node[k].$ ? "chosen" : ""}
            onClick={() => pick(node[k].$)}
          >
            {k}
          </button>
        ) : (
          <details key={k} open={!!query || k.includes("://")}>
            <summary>
              <Folder />
              {k}
            </summary>
            {render(node[k])}
          </details>
        ),
      );
  }
  const x = sel || d.endpoints[0];
  return (
    <div className="columns">
      <section className="tree">
        <input
          placeholder="Filter endpoints"
          onChange={(e) => set(e.target.value)}
        />
        {render(tree)}
      </section>
      <section>
        <h2>{d.endpoints.length} observed endpoints</h2>
        {x && (
          <>
            <code>
              {x.scheme}://{x.host}
              {x.path}
            </code>
            <p>
              {x.methods} · {x.n} requests ·{" "}
              {x.latency > 0 ? x.latency + " ms average" : "Timing unavailable"}
            </p>
            <p>
              First {date(x.first)} · Last {date(x.last)} UTC
            </p>
            <p>
              {x.types} · Status codes {x.codes}
            </p>
            <button
              onClick={() =>
                navigator.clipboard.writeText(
                  x.scheme + "://" + x.host + x.path,
                )
              }
            >
              <Copy />
              Copy URL
            </button>
            <button onClick={() => go(4, { host: x.host, path: x.path })}>
              View history <ArrowRight />
            </button>
          </>
        )}
        <hr />
        {d.endpoints
          .filter((a: any) => (a.host + a.path).includes(query))
          .map((a: any, i: number) => (
            <button className="wide" key={i} onClick={() => pick(a)}>
              {a.host}
              {a.path}
              <div className="spacer" />
              {a.n}
            </button>
          ))}
      </section>
    </div>
  );
}
export default function Traffic() {
  const {
      page,
      p,
      d,
      go,
      send,
      f,
      change,
      select,
      selected,
      paused,
      pause,
      filter,
      limit,
      exportFile,
    } = useApp(),
    [saved, save] = pref("filter" + p.id, null),
    [presets, store] = pref("trafficPresets:" + p.id, []),
    [marks, mark] = pref("trafficMarks:" + p.id, {}),
    [color, setColor] = useState(""),
    [preset, setPreset] = useState(""),
    [ids, setIds] = useState<string[]>([]);
  const shown = React.useMemo(
    () =>
      page === 4 && color
        ? d.items.filter((r: any) =>
            color === "Any" ? marks[r.id] : marks[r.id] === color,
          )
        : d.items,
    [page, d.items, color, marks],
  );
  const picked = shown.filter((r: any) => ids.includes(r.id));
  const view = JSON.stringify([page, f, color]);
  useEffect(() => {
    setIds([]);
  }, [view]);
  function addFilter() {
    const name = prompt(
      "Filter name · saved locally in this browser. Do not save sensitive searches.",
      preset,
    )?.trim();
    if (!name) return;
    if (name.length > 60) return toast("Use at most 60 characters");
    if (
      presets.some((v: any) => v.name === name) &&
      !confirm("Replace this saved filter?")
    )
      return;
    store([
      ...presets.filter((v: any) => v.name !== name),
      { name, filter: { ...f, page: 0 }, color },
    ]);
    setPreset(name);
  }
  function paint(value: string) {
    const next = { ...marks };
    for (const row of picked)
      if (value === "Clear") delete next[row.id];
      else next[row.id] = value;
    mark(next);
    setIds([]);
  }
  let x = selected || d.items[0],
    ws = page === 7,
    total = ws ? d.channels.messages : d.total;
  const stats = trafficStats(d.codes ?? [], d.latencies ?? []);
  function csv() {
    let keys = Object.keys(exportRows(d.items)[0]);
    exportFile(
      "traffic.csv",
      [
        keys.join(","),
        ...exportRows(d.items).map((row: any) =>
          keys
            .map(
              (k) =>
                '"' +
                String(row[k])
                  .replace(/^[=+@\-\s]/, "'$&")
                  .replaceAll('"', '""') +
                '"',
            )
            .join(","),
        ),
      ].join("\r\n"),
    );
  }
  return (
    <>
      <div className="heading">
        <h1>{names[page]}</h1>
        {[3, 4, 6].includes(page) && (
          <small>
            {(selected || d.items[0])?.source}{" "}
            {(selected || d.items[0])?.protocol}
          </small>
        )}
        <div className="spacer" />
        {[3,4].includes(page) && <BrowserControl key={p.id}/> }
        {!production && [3, 7].includes(page) && <Lab />}
        {[3, 4, 7].includes(page) && (
          <button onClick={() => pause(!paused)}>
            {paused ? <Play /> : <Pause />}
            {paused ? "Resume" : "Pause"}
          </button>
        )}
      </div>
      {page === 3 && <ObservationTools projectId={p.id} />}
      {page === 5 ? (
        <Explorer />
      ) : page === 6 ? (
        <Viewer x={x} />
      ) : (
        <>
          <div className="bar tools">
            <input
              placeholder="Search traffic…"
              value={f.q}
              onChange={(e) => change({ q: e.target.value })}
            />
            {!ws && (
              <>
                {["method", "status"].map((k, i) => (
                  <select
                    key={k}
                    value={f[k]}
                    onChange={(e) => change({ [k]: e.target.value })}
                  >
                    <option value="">All {k}s</option>
                    {(i
                      ? ["2", "3", "4", "5", "[45]"]
                      : ["GET", "POST", "PUT", "PATCH", "DELETE"]
                    ).map((v) => (
                      <option key={v} value={v}>
                        {i ? (v === "[45]" ? "Errors" : v + "xx") : v}
                      </option>
                    ))}
                  </select>
                ))}
                <button
                  title="Bookmarked only"
                  onClick={() => change({ star: !f.star })}
                >
                  <Star fill={f.star ? "orange" : "none"} />
                </button>
              </>
            )}
            <button
              title="Save filter"
              onClick={() => {
                save(f);
                toast("Filter saved");
              }}
            >
              <Save />
            </button>
            {saved && <button onClick={() => filter(saved)}>Restore</button>}
            <button
              onClick={() => {
                setColor("");
                setPreset("");
                go(page);
              }}
            >
              Reset
            </button>
            <div className="spacer" />
            <select
              aria-label="Server order"
              value={f.order || "newest"}
              onChange={(e) => change({ order: e.target.value })}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="slowest">Slowest first</option>
              <option value="largest">Largest first</option>
              <option value="status">Highest status</option>
            </select>
            <button disabled={!d.items.length} onClick={csv}>
              Page CSV
            </button>
            <button
              onClick={() => exportFile("traffic.json", exportRows(d.items))}
            >
              Page JSON
            </button>
          </div>
          {page === 4 && (
            <div className="bar tools">
              <input
                value={f.host}
                placeholder="Exact host"
                onChange={(e) => change({ host: e.target.value })}
              />
              <input
                value={f.path}
                placeholder="Exact path"
                onChange={(e) => change({ path: e.target.value })}
              />
              <input
                value={f.mime}
                placeholder="Content type"
                onChange={(e) => change({ mime: e.target.value })}
              />
              Min. ms
              <input
                type="number"
                min="0"
                value={f.minimum}
                onChange={(e) => change({ minimum: +e.target.value })}
              />
            </div>
          )}
          {page === 4 && (
            <div className="bar tools" style={{ flexWrap: "wrap" }}>
              <select
                aria-label="Named history filters"
                style={{ maxWidth: 200 }}
                value={preset}
                onChange={(e) => {
                  const entry = presets.find(
                    (v: any) => v.name === e.target.value,
                  );
                  setPreset(e.target.value);
                  if (entry) {
                    change(entry.filter);
                    setColor(entry.color);
                  }
                }}
              >
                <option value="">Saved views</option>
                {presets.map((v: any) => (
                  <option key={v.name}>{v.name}</option>
                ))}
              </select>
              <button onClick={addFilter}>Save view</button>
              <button
                disabled={!preset}
                onClick={() => {
                  if (confirm("Remove saved view?")) {
                    store(presets.filter((v: any) => v.name !== preset));
                    setPreset("");
                  }
                }}
              >
                Remove view
              </button>
              <select
                aria-label="Highlights on this page"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              >
                <option value="">All page rows</option>
                <option value="Any">Highlighted on page</option>
                {[...palette.keys()].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <span>
                {shown.length} shown · {picked.length} picked
              </span>
              <select
                aria-label="Highlight picked rows"
                disabled={!picked.length}
                value=""
                onChange={(e) => paint(e.target.value)}
              >
                <option value="" disabled>
                  Highlight…
                </option>
                {[...palette.keys(), "Clear"].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <button
                disabled={!picked.length}
                title="Export picked metadata without notes or bodies"
                onClick={() =>
                  exportFile(
                    "picked-metadata.json",
                    picked.map(
                      ({
                        id,
                        t,
                        method,
                        scheme,
                        host,
                        path,
                        status,
                        ms,
                        size,
                        mime,
                      }: any) => ({
                        id,
                        t,
                        method,
                        scheme,
                        host,
                        path,
                        status,
                        ms,
                        size,
                        mime,
                        highlight: marks[id],
                      }),
                    ),
                  )
                }
              >
                Picked JSON
              </button>
              <button
                disabled={!picked.length}
                onClick={() => send(104, { review: snapshot(picked) })}
              >
                Intercept Review
              </button>
              <button
                disabled={!picked.length}
                onClick={() => {
                  if (queueForReview(p.id, picked)) go(100);
                }}
              >
                Send to Organizer
              </button>
            </div>
          )}
          {ws ? (
            <FrameReview8 key={view} rows={d.items} Editor={Editor} />
          ) : (
            <div className={page === 3 ? "inspect" : ""}>
              {page === 3 && (
                <section className="tree">
                  <h2>Hosts</h2>
                  <button onClick={() => change({ host: "" })}>
                    All hosts
                  </button>
                  {d.hosts.map((h: any) => (
                    <button
                      key={h.host}
                      className={f.host === h.host ? "chosen" : ""}
                      onClick={() => change({ host: h.host })}
                    >
                      {h.host}
                    </button>
                  ))}
                </section>
              )}
              <Grid
                key={view}
                items={shown}
                colors={page === 4 ? marks : undefined}
                checked={ids}
                toggle={(id: string) =>
                  setIds((old) =>
                    old.includes(id)
                      ? old.filter((x) => x !== id)
                      : [...old, id],
                  )
                }
                pick={(row: any, expand: boolean) => {
                  select(row);
                  if (expand) go(6);
                }}
              />
            </div>
          )}
          <div className="bar pager">
            {total} records · Page {f.page + 1}
            {!ws && total > 0 && (
              <span title="All filtered HTTP records across pages. P95 shows the 100 ms interval containing the 95th percentile.">
                4xx {stats.client} · 5xx {stats.server}
                {stats.p95 !== undefined && ` · P95 ${stats.p95}–${stats.p95 + 99} ms`}
              </span>
            )}
            <div className="spacer" />
            <button
              disabled={!f.page}
              onClick={() => change({ page: f.page - 1 })}
            >
              <ChevronLeft />
            </button>
            <button
              disabled={(f.page + 1) * limit >= total}
              onClick={() => change({ page: f.page + 1 })}
            >
              <ChevronRight />
            </button>
          </div>
          {!ws && (page === 3 || selected) && <Viewer x={x} />}
        </>
      )}
    </>
  );
}
