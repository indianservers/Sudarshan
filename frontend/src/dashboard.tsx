import { XssPanel } from "./XssPanel";
import ProjectQueue from "./ProjectQueue";
import ControlReviews from "./ControlReviews";
import React, { useRef, useEffect, useState } from "react";
import * as ec from "echarts";
import {
  Radio,
  Network,
  Timer,
  TriangleAlert,
  ArrowRight,
  CalendarDays,
  SlidersHorizontal,
  RefreshCw,
  Activity,
  Check,
  Folder,
  ShieldCheck,
  Layers,
  Waypoints,
} from "lucide-react";
import { useApp, time, fmt } from "./core";
const blue = "#3076fa",
  green = "#0fbc96",
  purple = "#8760f5",
  orange = "#f59841",
  red = "#f2606b",
  colors = [blue, green, purple, orange, red, "#8a9cb5"];
function Chart({ option, h }: any) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let c = ec.init(ref.current!);
    let ob = new ResizeObserver(() => c.resize());
    ob.observe(ref.current!);
    c.setOption({ animation: false, ...option });
    return () => {
      ob.disconnect();
      c.dispose();
    };
  }, [option]);
  return <div ref={ref} style={{ height: h, width: "100%" }} />;
}
function line(data: number[], color: string, small = false) {
  return {
    type: "line",
    data,
    smooth: 0.33,
    showSymbol: false,
    lineStyle: { width: small ? 1.65 : 2.5 },
    color,
    areaStyle: {
      color: new ec.graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: color + "52" },
        { offset: 1, color: color + "02" },
      ]),
    },
  };
}
export function Tag({ v }: any) {
  return (
    <span className={"tag t" + String(v)[0] + (v === "POST" ? " post" : "")}>
      {v}
    </span>
  );
}
export default function Dashboard() {
  const { p, d, go, select, f, change, refresh, projects } = useApp(),
    [filters, set] = useState(false),
    [view, show] = useState("methods");
  let series = Array.from(
    { length: 48 },
    (_, i) =>
      d.series.find((a: any) => a.bucket === i) || {
        n: 0,
        latency: 0,
        errors: 0,
        endpoints: 0,
      },
  );
  let dist = d[view].map((x: any) => ({
    ...x,
    name:
      String(x.name) +
      (view === "codes" ? "xx" : view === "latencies" ? " ms+" : ""),
  }));
  const count = series.reduce((a, x) => a + x.n, 0);
  const stats = [
    ["HTTP requests", d.total, Radio, blue, "n", 4],
    ["Unique endpoints", d.endpoints.length, Network, purple, "endpoints", 5],
    [
      "Avg. latency",
      count
        ? Math.round(series.reduce((a, x) => a + x.n * x.latency, 0) / count)
        : 0,
      Timer,
      green,
      "latency",
      3,
    ],
    [
      "HTTP errors",
      series.reduce((a, x) => a + x.errors, 0),
      TriangleAlert,
      red,
      "errors",
      4,
    ],
  ];
  const muted = "#8491a7";
  return (
    <>
      <div className="heading">
        <h1>Security overview</h1>
        <div className="spacer" />
        <button onClick={() => set(!filters)}>
          <SlidersHorizontal />
          Filters
        </button>
        <label className="control">
          <CalendarDays />
          <select
            aria-label="Time range"
            value={f.hours}
            onChange={(e) => change({ hours: +e.target.value })}
          >
            {[1, 6, 12, 24, 168].map((h) => (
              <option key={h} value={h}>
                Last {h === 168 ? "7 days" : h + " hours"}
              </option>
            ))}
          </select>
        </label>
        <button className="primary" onClick={() => go(3)}>
          <Radio />
          Open inspector
        </button>
      </div>
      {filters && (
        <section className="bar">
          <select
            value={f.host}
            onChange={(e) => change({ host: e.target.value })}
          >
            <option value="">All hosts</option>
            {d.hosts.map((x: any) => (
              <option key={x.host}>{x.host}</option>
            ))}
          </select>
          {["method", "status"].map((k) => (
            <input
              key={k}
              placeholder={k}
              value={f[k]}
              onChange={(e) => change({ [k]: e.target.value })}
            />
          ))}
          <button onClick={() => go(0)}>Reset</button>
        </section>
      )}
      <div className="stats">
        {stats.map(([label, n, Icon, c, key, page]: any) => (
          <section
            key={key}
            onClick={() =>
              go(page, { ...f, status: key === "errors" ? "[45]" : f.status })
            }
          >
            <div>
              <b style={{ color: c, background: c + "17" }}>
                <Icon />
              </b>
              {label}
            </div>
            <strong>
              {key === "latency" && n <= 0 ? "—" : fmt(n)}
              {key === "latency" && n > 0 && <small> ms</small>}
            </strong>
            <div className="spark">
              <Chart
                h={44}
                option={{
                  grid: { top: 4, left: 0, right: 0, bottom: 1 },
                  xAxis: { type: "category", show: false, boundaryGap: false },
                  yAxis: { show: false, scale: true },
                  series: [
                    line(
                      series.slice(-24).map((x) => x[key]),
                      c,
                      true,
                    ),
                  ],
                }}
              />
            </div>
          </section>
        ))}
      </div>
      <ProjectQueue key={"queue-"+p.id} />
      <ControlReviews key={"reviews-"+p.id} project={String(p.id)} />
      <XssPanel key={p.id} project={p.id} history={d.xssHistory || []} limited={d.xssLimited} />
      <div className="split">
        <section>
          <h2>
            Traffic activity
            <div className="spacer" />
            <small>
              <em style={{ background: blue }} />
              Requests
            </small>
            <small>
              <em style={{ background: red }} />
              Errors
            </small>
          </h2>
          <Chart
            h="clamp(205px,25vh,330px)"
            option={{
              tooltip: { trigger: "axis", renderMode: "richText" },
              grid: { top: 14, left: 40, right: 22, bottom: 33 },
              xAxis: {
                type: "category",
                boundaryGap: false,
                data: series.map((_, i) =>
                  time(Date.now() / 1000 - (48 - i) * 75 * f.hours).slice(0, 5),
                ),
                axisLabel: {
                  interval: 5,
                  color: muted,
                  fontSize: 11,
                  margin: 14,
                },
                axisLine: { show: false },
                axisTick: { show: false },
              },
              yAxis: {
                axisLabel: { color: muted, fontSize: 11 },
                splitLine: {
                  lineStyle: { type: "dashed", color: "#9faec43b" },
                },
              },
              series: [
                {
                  ...line(
                    series.map((x) => x.n),
                    blue,
                  ),
                  name: "Requests",
                },
                {
                  ...line(
                    series.map((x) => x.errors),
                    red,
                  ),
                  name: "Errors",
                },
              ],
            }}
          />
        </section>
        <section>
          <h2>
            Distribution
            <div className="spacer" />
            <select value={view} onChange={(e) => show(e.target.value)}>
              {Object.entries({
                methods: "HTTP method",
                codes: "Status code",
                protocols: "Protocol",
                types: "Content type",
                latencies: "Latency",
              }).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </h2>
          <div className="distribution">
            <div>
              <Chart
                h="100%"
                option={{
                  color: colors,
                  tooltip: { renderMode: "richText" },
                  series: [
                    {
                      type: "pie",
                      radius: ["69%", "91%"],
                      padAngle: 2,
                      label: { show: false },
                      data: dist,
                    },
                  ],
                }}
              />
              <strong>
                {fmt(d.total)}
                <small>Requests</small>
              </strong>
            </div>
            <div>
              {dist.map((x: any, i: number) => (
                <p key={i} title={x.name}>
                  <em style={{ background: colors[i % 6] }} />
                  <span>{x.name}</span>
                  <b>{((x.value * 100) / d.total).toFixed(1)}%</b>
                </p>
              ))}
            </div>
          </div>
        </section>
        <section className="flush">
          <h2>
            Recent requests
            <button onClick={() => go(4, f)}>
              View history <ArrowRight />
            </button>
          </h2>
          <table>
            <thead>
              <tr>
                {["Time (UTC)", "Method", "Path", "Status", "Latency"].map(
                  (n) => (
                    <th key={n}>{n}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {d.items.slice(0, 6).map((x: any) => (
                <tr
                  key={x.id}
                  onClick={() => {
                    go(6);
                    select(x);
                  }}
                >
                  <td>{time(x.t)}</td>
                  <td>
                    <Tag v={x.method} />
                  </td>
                  <td>
                    <code>{x.path}</code>
                  </td>
                  <td>
                    <Tag v={x.status} />
                  </td>
                  <td>{x.ms > 0 ? x.ms + " ms" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!d.total && <p>No requests in this range.</p>}
        </section>
        <section>
          <h2>
            Recent activity
            <button onClick={() => go(8)}>
              View all <ArrowRight />
            </button>
          </h2>
          {d.logs.slice(0, 5).map((x: any, i: number) => {
            let Icon = [Check, Waypoints, Layers, ShieldCheck, Folder][i];
            return (
              <div className="event" key={x.id}>
                <b
                  style={{
                    color: colors[(i + 1) % 4],
                    background: colors[(i + 1) % 4] + "16",
                  }}
                >
                  <Icon />
                </b>
                {x.msg}
                <small>{time(x.t)}</small>
              </div>
            );
          })}
        </section>
        <section>
          <h2>Top endpoints</h2>
          {d.endpoints.slice(0, 5).map((x: any, i: number) => (
            <button
              className="wide"
              key={i}
              onClick={() => go(4, { path: x.path, host: x.host })}
            >
              {x.host}
              {x.path}
              <div className="spacer" />
              {x.n}
            </button>
          ))}
        </section>
        <section>
          <h2>Workspace</h2>
          {[
            [
              "Active projects",
              projects.filter((x: any) => !x.archived).length,
            ],
            [
              "Approved rules",
              p.rules.filter(
                (x: any) =>
                  x.state === "Approved" &&
                  (!x.expires ||
                    x.expires >= new Date().toISOString().slice(0, 10)),
              ).length,
            ],
            ["WebSocket sessions", d.channels.n],
          ].map(([k, v]) => (
            <p key={k}>
              {k}
              <b style={{ float: "right" }}>{v}</b>
            </p>
          ))}
        </section>
      </div>
    </>
  );
}

