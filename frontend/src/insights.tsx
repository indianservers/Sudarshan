import { production } from "./mode";
import { useState, useEffect, useRef } from "react";
import * as ec from "echarts";
import {
  Plus,
  Download,
  Network,
  ArrowRight,
  GitCompareArrows,
  ShieldCheck,
} from "lucide-react";
import { useApp, names, date, download } from "./core";
import "./insights.css";
const levels = ["Critical", "High", "Medium", "Low", "Informational"];
const palette = ["#bd384e", "#fa7459", "#ecab37", "#15ad92", "#4686ff"];
const stateColors: Record<string, string> = {
  Observed: "#f68c73",
  Passed: "#53ceb0",
  Manual: "#ffca63",
  Partial: "#a6bdf7",
  "N/A": "#c3ccdc",
  "Not assessed": "#edf0f6",
};
function Chart({ option, height = 182, pick }: any) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = ec.init(ref.current!);
    c.setOption({
      animation: false,
      tooltip: { renderMode: "richText", confine: true },
      ...option,
    });
    const o = new ResizeObserver(() => c.resize());
    o.observe(ref.current!);
    if (pick) c.on("click", pick);
    return () => {
      o.disconnect();
      c.dispose();
    };
  }, [option]);
  return <div ref={ref} style={{ height, width: "100%" }} />;
}
const key = (r: any) => r.method + " " + r.scheme + "://" + r.host + r.path;
function list(run: any) {
  return run?.resources || [];
}
function ids(run: any) {
  return new Set<string>(
    list(run).flatMap((r: any) =>
      r.checks.map((c: any) => c.finding).filter(Boolean),
    ),
  );
}
const assessed = (r: any) =>
  r.checks.some((c: any) => ["Passed", "Observed"].includes(c.state));
const percent = (x: number, total: number) =>
  total ? Math.round((x / total) * 100) + "%" : "—";
const count = (arr: any[], k: string) =>
  arr.filter((x) => x.status === k).length;
const label = (run: any) => run.title + " · " + date(run.t) + " UTC";
const state = (checks: any[]) =>
  checks.some((c) => c.state === "Observed")
    ? "Observed"
    : checks.some((c) => c.state === "Manual")
      ? "Manual"
      : checks.some((c) => c.state === "Partial")
        ? "Partial"
        : checks.some((c) => c.state === "Passed")
          ? "Passed"
          : checks.length
            ? "N/A"
            : "Not assessed";
function Metrics({ items }: any) {
  return (
    <div className="ix-kpis">
      {items.map(([k, v, c]: any) => (
        <section key={k}>
          {k}
          <strong style={{ color: c }}>{v}</strong>
        </section>
      ))}
    </div>
  );
}
function Bars({ data, title }: any) {
  const m = new Map<string, number>();
  for (const d of data) m.set(d, (m.get(d) || 0) + 1);
  const sorted = [...m].sort((a, b) => b[1] - a[1]);
  return (
    <section>
      <h2>{title}</h2>
      {sorted.slice(0, 7).map(([k, n]) => (
        <div className="ix-row" key={k}>
          <span title={k}>{k}</span>
          <div>
            <i style={{ width: percent(n, sorted[0][1]) }} />
          </div>
          <b>{n}</b>
        </div>
      ))}
      {!sorted.length && <p>No matching records.</p>}
    </section>
  );
}
function Trend() {
  const { assessments, chooseRun } = useApp();
  const series = assessments
    .filter((x: any) => x.state === "Completed")
    .slice(0, 12)
    .reverse();
  return (
    <section>
      <h2>Observations over time</h2>
      {series.length ? (
        <Chart
          pick={(e: any) => chooseRun(series[e.dataIndex].id)}
          option={{
            grid: { left: 32, right: 20, top: 19, bottom: 32 },
            xAxis: {
              type: "category",
              data: series.map((x: any) => date(x.t).slice(5)),
              axisLabel: {
                color: "#8291aa",
                formatter: (s: string) => s.slice(6),
              },
            },
            yAxis: {
              minInterval: 1,
              axisLabel: { color: "#8291aa" },
              splitLine: { lineStyle: { color: "#899fb82b" } },
            },
            series: [
              {
                name: "Unique observations",
                type: "line",
                symbolSize: 9,
                data: series.map((x: any) => ids(x).size),
                areaStyle: { color: "#437cff25" },
                color: "#367afa",
              },
            ],
          }}
        />
      ) : (
        <p>No completed assessments.</p>
      )}
      <p>
        Last 12 completed runs · UTC · Includes all profiles and review states.
      </p>
    </section>
  );
}
function Select({ title, items, value, set }: any) {
  return (
    <select
      aria-label={title}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      <option value="">{title}</option>
      {Array.from(new Set<string>(items)).map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
}
function Overview({ run, found, summary }: any) {
  const { send, go, assessments, p } = useApp();
  const [s, S] = useState(""),
    [host, H] = useState(""),
    [status, T] = useState(""),
    [confidence, C] = useState(""),
    [since, D] = useState("");
  const rows = found
    .filter(
      (x: any) =>
        (!s || s === x.severity) &&
        (!host || x.host === host) &&
        (!status || status === x.status) &&
        (!confidence || x.confidence === confidence) &&
        (!since || date(x.first) >= since),
    )
    .sort(
      (a: any, b: any) =>
        levels.indexOf(a.severity) - levels.indexOf(b.severity),
    );
  const counts = levels.map(
    (l) => rows.filter((x: any) => x.severity === l).length,
  );
  const done = list(run).filter(assessed).length;
  const resolved = count(rows, "Resolved");
  return (
    <>
      <div className="bar">
        <Select
          title="All applications"
          value={host}
          items={found.map((x: any) => x.host)}
          set={H}
        />
        <Select title="All severities" items={levels} value={s} set={S} />
        <Select
          title="All statuses"
          items={found.map((x: any) => x.status)}
          value={status}
          set={T}
        />
        <Select
          title="All confidence levels"
          items={found.map((x: any) => x.confidence)}
          value={confidence}
          set={C}
        />
        <input
          type="date"
          aria-label="First observed since"
          title="First observed since UTC"
          value={since}
          onChange={(e) => D(e.target.value)}
        />
        <button
          onClick={() => {
            S("");
            H("");
            T("");
            C("");
            D("");
          }}
        >
          Reset
        </button>
      </div>
      <Metrics
        items={[
          ["Observations", rows.length],
          ...levels.map((k, i) => [k, counts[i], palette[i]]),
          ["Awaiting review", count(rows, "Needs Review")],
        ]}
      />
      <div className="ix-extra">
        <b>
          {p.name} · {p.environment}
        </b>
        <span>{count(rows, "Confirmed")} confirmed</span>
        <span>{resolved} resolved</span>
        <span>{count(rows, "False Positive")} false positives</span>
        <span>
          {
            assessments.filter((a: any) =>
              ["Queued", "Discovering", "Assessing", "Paused"].includes(
                a.state,
              ),
            ).length
          }{" "}
          active runs
        </span>
      </div>
      <div className="ix-grid">
        <section>
          <h2>Severity distribution</h2>
          {rows.length ? (
            <Chart
              pick={(e: any) => S(e.name)}
              option={{
                color: palette,
                series: [
                  {
                    type: "pie",
                    radius: ["52%", "84%"],
                    padAngle: 2,
                    label: { show: false },
                    data: levels.map((name, i) => ({ name, value: counts[i] })),
                  },
                ],
                graphic: {
                  type: "text",
                  left: "center",
                  top: "middle",
                  style: {
                    text: String(rows.length),
                    fill: "#7c93ba",
                    font: "600 24px sans-serif",
                  },
                },
              }}
            />
          ) : (
            <p>No observations match these filters.</p>
          )}
          <div className="ix-extra">
            {levels.map(
              (l, i) =>
                counts[i] > 0 && (
                  <span className="ix-label" key={l}>
                    <i style={{ background: palette[i] }} />
                    {l}
                  </span>
                ),
            )}
          </div>
        </section>
        <Bars
          data={rows.map((x: any) => x.category)}
          title="Security categories"
        />
        <Trend />
      </div>
      <section>
        <h2>
          {summary ? "Review summary" : "Priority review"}
          <div className="spacer" />
          <button onClick={() => go(45)}>
            Vulnerability Center
            <ArrowRight />
          </button>
        </h2>
        <div className="ix-table">
          <table>
            <thead>
              <tr>
                {[
                  "Observation",
                  "Severity",
                  "Confidence",
                  "Endpoint",
                  "Current status",
                  "Owner",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((x: any) => (
                <tr key={x.id} onClick={() => send(46, { finding: x.id })}>
                  <td>
                    <button className="ix-link">{x.title}</button>
                  </td>
                  <td>
                    <span className="ix-label">
                      <i
                        style={{
                          background: palette[levels.indexOf(x.severity)],
                        }}
                      />
                      {x.severity}
                    </span>
                  </td>
                  <td>{x.confidence}</td>
                  <td>
                    {x.host}
                    {x.path}
                  </td>
                  <td>{x.status}</td>
                  <td>{x.reviewer || "Unassigned"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <p>No matching observations. This does not establish security.</p>
        )}
      </section>
      <div className="ix-grid">
        <section>
          <h2>Run coverage</h2>
          <strong>
            {done} of {run.total} endpoints · {percent(done, run.total)}
          </strong>
          <progress max={run.total || 1} value={done} />
          <p>
            At least one completed check per planned endpoint. Filters apply to
            observations only.
          </p>
          <h2>Remediation</h2>
          <progress max={rows.length || 1} value={resolved} />
          <p>
            {resolved} resolved across {rows.length} filtered observations.
          </p>
        </section>
        <Bars data={rows.map((x: any) => x.host)} title="By application" />
        <Bars data={rows.map((x: any) => x.path)} title="By endpoint" />
      </div>
      {summary && (
        <section>
          <h2>Assessment record</h2>
          <p>
            {run.profile} · {run.state} · {run.rules.length} rules ·{" "}
            {date(run.t)} UTC
          </p>
          <p>
            Review states reflect current triage. Manual checks and missing
            metadata remain open questions.
          </p>
          <button
            onClick={() =>
              download("summary.json", {
                id: run.id,
                profile: run.profile,
                state: run.state,
                total: run.total,
                assessed: done,
                severity: Object.fromEntries(
                  levels.map((k, i) => [k, counts[i]]),
                ),
                resolved,
                observations: rows.map(
                  ({ id, rule, severity, status, confidence }: any) => ({
                    id,
                    rule,
                    severity,
                    status,
                    confidence,
                  }),
                ),
              })
            }
          >
            <Download />
            Export filtered summary
          </button>
        </section>
      )}
    </>
  );
}

function Detail({ r, run, focus }: any) {
  const { send } = useApp();
  if (!r) return <p>No matching endpoint.</p>;
  return (
    <section>
      <h2>
        {r.method} {r.path}
      </h2>
      <p>
        {r.scheme}://{r.host} · HTTP {r.status} · {r.mime}
      </p>
      {["links", "forms", "parameters"].map(
        (k) =>
          r[k]?.length > 0 && (
            <p key={k}>
              <b>{k}</b> · {r[k].join(", ")}
            </p>
          ),
      )}
      {focus && (
        <p>
          {focus} ·{" "}
          {state(
            r.checks.filter(
              (c: any) =>
                run.rules.find((x: any) => x.id === c.rule)?.category === focus,
            ),
          )}
        </p>
      )}
      <div className="ix-scroll">
        {r.checks.map((c: any) => {
          let rule = run.rules.find((x: any) => x.id === c.rule);
          return (
            <details key={c.rule} open={!!focus && rule?.category === focus}>
              <summary>
                <span className="ix-label">
                  <i style={{ background: stateColors[c.state] }} />
                  {rule?.name || c.rule} · {c.state}
                </span>
              </summary>
              <p>{c.evidence}</p>
              {c.finding && (
                <button
                  className="ix-link"
                  onClick={() => send(46, { finding: c.finding })}
                >
                  Review observation →
                </button>
              )}
            </details>
          );
        })}
      </div>
    </section>
  );
}
function Discover({ run }: any) {
  const { page, go } = useApp(),
    [q, Q] = useState(""),
    [id, I] = useState(""),
    [focus, F] = useState("");
  const all = list(run),
    rows = all.filter((r: any) =>
      (key(r) + " " + r.mime).toLowerCase().includes(q.toLowerCase()),
    ),
    r = rows.find((x: any) => x.id === id) || rows[0];
  const hosts = Array.from(new Set<string>(rows.map((x: any) => x.host)));
  const cats = Array.from(
    new Set<string>([
      ...run.rules.map((x: any) => x.category),
      "Headers",
      "Cookies",
      "TLS",
      "Authentication",
      "Authorization",
      "Input validation",
      "Configuration",
      "Dependencies",
    ]),
  );
  const obs = (x: any) =>
    x.checks.filter((a: any) => a.state === "Observed").length;
  const sample = rows.slice(0, 150);
  const origins = Array.from(new Set<string>(sample.map((x: any) => x.host)));
  const nodes = [
    {
      id: "hub",
      name: run.title,
      symbolSize: 48,
      itemStyle: { color: "#427aff" },
    },
    ...origins.map((h) => ({
      id: "host:" + h,
      name: h,
      symbolSize: 32,
      itemStyle: { color: "#31b6ed" },
    })),
    ...sample.map((x: any) => ({
      id: x.id,
      name: x.method + " " + x.path,
      symbolSize: x === r ? 26 : 16,
      itemStyle: { color: obs(x) ? "#ffaf50" : "#31ceb2" },
    })),
  ];
  const edges = [
    ...origins.map((h) => ({ source: "hub", target: "host:" + h })),
    ...sample.flatMap((x: any) => [
      { source: "host:" + x.host, target: x.id },
      ...(x.links || []).flatMap((path: string) =>
        sample
          .filter(
            (z: any) => z.host === x.host && z.path === path && z.id !== x.id,
          )
          .map((z: any) => ({
            source: x.id,
            target: z.id,
            lineStyle: { color: "#ffd46d", width: 2 },
          })),
      ),
    ]),
  ];
  return (
    <>
      <div className="bar">
        <input
          placeholder="Filter host, path or type"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        {[35, 36, 37, 47].map((n) => (
          <button
            key={n}
            className={page === n ? "chosen" : ""}
            onClick={() => go(n)}
          >
            {
              (
                {
                  35: "Inventory",
                  36: "Graph",
                  37: "Endpoints",
                  47: "Matrix",
                } as any
              )[n]
            }
          </button>
        ))}
      </div>
      <Metrics
        items={[
          ["Hosts", hosts.length],
          ["Endpoints", rows.length],
          ["Forms", rows.flatMap((x: any) => x.forms || []).length],
          [
            "JSON responses",
            rows.filter((x: any) => x.mime?.includes("json")).length,
          ],
          ["Assessed", rows.filter(assessed).length],
          ["With observations", rows.filter(obs).length],
        ]}
      />
      {page === 47 && (
        <section>
          <h2>Endpoint × review category</h2>
          <div className="ix-extra">
            {Object.entries(stateColors).map(([name, c]) => (
              <span className="ix-label" key={name}>
                <i style={{ background: c }} />
                {name}
              </span>
            ))}
          </div>
          <div className="ix-table">
            <table className="ix-matrix">
              <thead>
                <tr>
                  <th>Endpoint</th>
                  {cats.map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((x: any) => (
                  <tr key={x.id}>
                    <th>
                      {x.method} {x.host}
                      {x.path}
                    </th>
                    {cats.map((k) => {
                      const s = state(
                        x.checks.filter((c: any) =>
                          run.rules.some(
                            (a: any) => a.id === c.rule && a.category === k,
                          ),
                        ),
                      );
                      return (
                        <td key={k}>
                          <button
                            onClick={() => {
                              I(x.id);
                              F(k);
                            }}
                            style={{
                              background: stateColors[s],
                              color: "#152644",
                              outline:
                                r === x && k === focus
                                  ? "2px solid var(--blue)"
                                  : "",
                            }}
                          >
                            {s}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Each cell shows the highest review priority among executed checks.
            Passing a rule does not establish coverage of the entire category.
          </p>
        </section>
      )}
      <div className="ix-detail">
        {page === 36 ? (
          <section className="ix-map">
            <h2>
              <Network />
              Drishti · relationships
            </h2>
            <Chart
              height={466}
              pick={(e: any) => {
                if (
                  e.dataType === "node" &&
                  sample.some((x: any) => x.id === e.data.id)
                )
                  I(e.data.id);
              }}
              option={{
                series: [
                  {
                    type: "graph",
                    layout: "circular",
                    circular: { rotateLabel: false },
                    roam: true,
                    draggable: true,
                    data: nodes,
                    links: edges,
                    label: {
                      show: sample.length <= 24,
                      color: "#d3e3fe",
                      position: "bottom",
                      fontSize: 11,
                    },
                    labelLayout: { hideOverlap: true },
                    emphasis: { focus: "adjacency" },
                    lineStyle: {
                      color: "#5e97cc",
                      curveness: 0.13,
                      opacity: 0.65,
                    },
                  },
                ],
              }}
            />
            <p>
              Blue · host and run | Amber · observation | Teal · no observation
              | Gold link · page reference. Select an endpoint or zoom in.
              Showing {sample.length} of {rows.length}.
            </p>
          </section>
        ) : page === 47 ? (
          <section>
            <h2>OWASP category mapping · 2021</h2>
            <p>
              Mapped checks are partial. Categories without executed checks
              remain unassessed.
            </p>
            {[
              "Access control",
              "Cryptographic failures",
              "Injection",
              "Insecure design",
              "Security misconfiguration",
              "Components",
              "Authentication",
              "Integrity",
              "Logging & monitoring",
              "Server-side request forgery",
            ].map((k, i) => {
              const code = "A" + String(i + 1).padStart(2, "0") + ":2021";
              const checks = rows.flatMap((x: any) =>
                x.checks.filter((c: any) =>
                  run.rules.some(
                    (a: any) => a.id === c.rule && a.owasp === code,
                  ),
                ),
              );
              return (
                <div className="ix-extra" key={k}>
                  <b>{code}</b>
                  {k}
                  <div className="spacer" />
                  {state(checks) === "Passed" ? "Partial" : state(checks)}
                </div>
              );
            })}
          </section>
        ) : (
          <section>
            <h2>
              {page === 35 ? "Observed resources" : "Endpoint coverage"}
              <button onClick={() => go(36)}>
                Open map <ArrowRight />
              </button>
            </h2>
            <div className="ix-table">
              <table>
                <thead>
                  <tr>
                    <th>Resource</th>
                    <th>Reviewed UTC</th>
                    <th>Method</th>
                    <th>Status</th>
                    <th>Checks</th>
                    <th>Observed</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((x: any) => (
                    <tr
                      className={r === x ? "chosen" : ""}
                      key={x.id}
                      onClick={() => I(x.id)}
                    >
                      <td>
                        <button className="ix-link">
                          {x.host}
                          {x.path}
                        </button>
                      </td>
                      <td>{x.t ? date(x.t).slice(11) : "—"}</td>
                      <td>{x.method}</td>
                      <td>{x.status}</td>
                      <td>{x.checks.length}</td>
                      <td>{obs(x)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Only approved resources recorded in this run appear here. Linked
              resources are never fetched.
            </p>
          </section>
        )}
        <Detail r={r} run={run} focus={focus} />
      </div>
    </>
  );
}
function Compare({ run }: any) {
  const { assessments, findings, send } = useApp();
  const [id, set] = useState("");
  const others = assessments
    .slice(assessments.findIndex((x: any) => x.id === run.id) + 1)
    .filter((x: any) => x.state === "Completed");
  const a = others.find((x: any) => x.id === id) || others[0];
  if (!a)
    return (
      <section>
        Choose a later assessment with at least one earlier completed run.
      </section>
    );
  const before = ids(a),
    after = ids(run),
    all = Array.from(new Set([...before, ...after]));
  const A = new Set(list(a).map(key)),
    B = new Set(list(run).map(key));
  return (
    <>
      <div className="bar">
        <GitCompareArrows />
        Compare against
        <select value={a.id} onChange={(e) => set(e.target.value)}>
          {others.map((x: any) => (
            <option value={x.id} key={x.id}>
              {label(x)}
            </option>
          ))}
        </select>
      </div>
      <Metrics
        items={[
          ["New to comparison", all.filter((x) => !before.has(x)).length],
          ["Repeated", all.filter((x) => before.has(x) && after.has(x)).length],
          ["Not seen again", all.filter((x) => !after.has(x)).length],
          ["New endpoints", [...B].filter((x) => !A.has(x)).length],
          ["Omitted endpoints", [...A].filter((x) => !B.has(x)).length],
        ]}
      />
      <div className="ix-grid">
        {[a, run].map((x) => (
          <section key={x.id}>
            <h2>{x.title}</h2>
            <p>
              {label(x)} · {x.state}
            </p>
            <strong>{ids(x).size} distinct observations</strong>
            <p>
              {list(x).filter(assessed).length} of {x.total} endpoints assessed
            </p>
            <details>
              <summary>Rule versions</summary>
              {x.rules.map((r: any) => (
                <p key={r.id}>
                  {r.id} · {r.version}
                </p>
              ))}
            </details>
          </section>
        ))}
        <Trend />
      </div>
      <section>
        <h2>Observation comparison</h2>
        <p>
          Absence is not resolution. Confirm that both runs evaluated the same
          resources and rules.
        </p>
        <div className="ix-table">
          <table>
            <thead>
              <tr>
                <th>Observation</th>
                <th>Earlier</th>
                <th>Selected</th>
                <th>Current status</th>
              </tr>
            </thead>
            <tbody>
              {all.map((i) => {
                const x = findings.find((f: any) => f.id === i);
                return (
                  <tr key={i}>
                    <td>
                      <button
                        className="ix-link"
                        onClick={() => send(46, { finding: i })}
                      >
                        {x?.title || i} · {x?.path}
                      </button>
                    </td>
                    {[a, run].map((assessment: any, index: number) => {
                      const history = x?.history?.find(
                        (h: any) => h.run === assessment.id,
                      );
                      return (
                        <td key={assessment.id}>
                          {(index ? after : before).has(i) ? (
                            <>
                              {history?.event || "Observed"} ·{" "}
                              {history?.severity || "Unrated"}
                              {history?.version ? " · v" + history.version : ""}
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      );
                    })}
                    <td>{x?.status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
export default function Insights() {
  const { page, run, assessments, chooseRun, go, findings } = useApp();
  const idsInRun = ids(run);
  const found = findings.filter((x: any) => idsInRun.has(x.id));
  return (
    <div className="intel">
      <div className="heading">
        <h1>{names[page]}</h1>
        {run?.source === "Lab" && <span className="badge">Synthetic lab</span>}
        <div className="spacer" />
        {run && (
          <select
            aria-label="Selected assessment"
            value={run.id}
            onChange={(e) => chooseRun(e.target.value)}
          >
            {assessments.map((x: any) => (
              <option key={x.id} value={x.id}>
                {label(x)}
              </option>
            ))}
          </select>
        )}
        <button className="primary" onClick={() => go(33)}>
          <Plus />
          New assessment
        </button>
      </div>
      {!run ? (
        <section className="ix-empty">
          <ShieldCheck />
          <h2>No assessment records yet</h2>
          <p>
            {production
              ? "Review stored traffic to get started."
              : "Review stored traffic or choose the synthetic lab to get started."}
          </p>
        </section>
      ) : page === 32 || page === 51 ? (
        <Overview key={run.id} run={run} found={found} summary={page === 51} />
      ) : page === 49 ? (
        <Compare run={run} />
      ) : (
        <Discover key={run.id} run={run} />
      )}
    </div>
  );
}
