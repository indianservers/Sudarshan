import { production } from "./mode";
import React, { lazy, Suspense, useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Context, names, useApp, api, toast, date, download } from "./core";
import { FixtureWalk } from "./Verification6";
import Analyzer from "./analyzer";
import {
  ShieldCheck,
  Square,
  ExternalLink,
  Download,
  Maximize2,
  Minimize2,
} from "lucide-react";
import "./bench.css";
const Tools9 = [
  lazy(() => import("./Organizer9")),
  lazy(() => import("./Inspector9")),
  lazy(() => import("./Sequence9")),
  lazy(() => import("./Preferences9")),
];
const Enterprise = lazy(() => import("./Enterprise5"));
const Astra = lazy(() => import("./Astra")),
  Analytics4 = lazy(() => import("./Analytics4")),
  Ext4 = lazy(() => import("./Ext4")),
  Providers4 = lazy(() => import("./Providers4"));
const Assessment = lazy(() => import("./assessment"));
const Requests = lazy(() => import("./requests")),
  Utilities = lazy(() => import("./utilities")),
  Jobs = lazy(() => import("./jobs")),
  Evidence = lazy(() => import("./evidence")),
  SocketStudio = lazy(() => import("./socket"));
export default function Workbench() {
  const app = useApp(),
    { p, page, go, paused } = app,
    client = useQueryClient(),
    [full, set] = useState(false);
  const work = useQuery({
    queryKey: [p.id, "work"],
    queryFn: () => api(p.id + "/work"),
    refetchOnWindowFocus: false,
  });
  const refresh = () => client.invalidateQueries({ queryKey: [p.id, "work"] });
  async function store(kind: string, title: string, data: object, id?: string) {
    const r = await api(p.id + "/documents", { kind, title, data, id });
    await refresh();
    return r;
  }
  async function remove(id: string) {
    await api(p.id + "/documents/" + id, undefined, "DELETE");
    await refresh();
  }
  async function execute(request: object, signal: AbortSignal) {
    let r = await fetch(
      "/api/" + p.id + "/replay?source=" + encodeURIComponent(names[page]),
      {
        signal,
        method: "POST",
        body: JSON.stringify(request),
        headers: {
          Authorization: "Bearer " + sessionStorage.keyToken,
          "Content-Type": "application/json",
        },
      },
    );
    if (!r.ok)
      throw Error(
        (
          {
            403: "Approve this lab path in Setup wizard first.",
            422: "Check request fields. Only Accept, Content-Type, Accept-Language and X-Test headers are supported.",
            408: "Request timed out",
            413: "Body exceeds the lab limit.",
          } as any
        )[r.status] || "Request failed",
      );
    let data = await r.json();
    refresh();
    return data;
  }
  useEffect(() => {
    const event = (
      { 18: "Decoder", 19: "Diff", 20: "Token Analyzer", 26: "Toolbox" } as any
    )[page];
    if (event) api(p.id + "/event/" + event, {});
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") set(false);
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  if (!work.data) return <p>{work.error?.message || "Loading workbench…"}</p>;
  const Tool9 = Tools9[page - 100];
  const utility = [18, 19, 20, 26].includes(page);
  return (
    <Context.Provider value={{ ...app, ...work.data, store, remove, execute }}>
      <div className={"bench " + (full ? "zoomed" : "")}>
        <div className="bar benchbar">
          <select
            aria-label="Workbench screen"
            value={page}
            onChange={(e) => go(+e.target.value)}
          >
            {names.slice(12).map(
              (x, i) =>
                !labOnly(12 + i) && (
                  <option value={12 + i} key={x}>
                    {x}
                  </option>
                ),
            )}
          </select>
          <ShieldCheck />
          {production
            ? "Production · limited"
            : mode.toUpperCase() + " · Lab enabled"}
          <div className="spacer" />
          {!production && <button onClick={() => go(10)}>Lab setup</button>}
          <button
            className="danger"
            onClick={async () => {
              await api("emergency/stop", {});
              toast("Stopped background jobs across all projects");
            }}
          >
            <Square />
            Stop all jobs
          </button>
          <button title="Toggle full screen" onClick={() => set(!full)}>
            {full ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
        <Suspense fallback="Loading tool…">
          {Tool9 ? (
            <Tool9 />
          ) : page >= 72 ? (
            <Enterprise />
          ) : page >= 52 ? (
            <>
              <div
                className="bar"
                style={{ flexWrap: "wrap", marginBottom: 14 }}
              >
                {[
                  [52],
                  [53, 54, 55],
                  [56, 57, 58],
                  [59, 60],
                  [61, 62, 63, 64],
                  [65],
                  [66, 67, 68, 69, 70],
                  [71],
                ]
                  .find((g) => g.includes(page))
                  ?.map((n) => (
                    <button
                      key={n}
                      className={page === n ? "primary" : ""}
                      onClick={() => go(n)}
                    >
                      {names[n]}
                    </button>
                  ))}
              </div>
              {page >= 53 && page <= 58 ? (
                <Analytics4 />
              ) : page >= 61 && page <= 64 ? (
                <Providers4 />
              ) : page >= 65 && page <= 70 ? (
                <Ext4 />
              ) : (
                <Astra />
              )}
            </>
          ) : page >= 32 ? (
            <Assessment />
          ) : utility ? (
            <>
              <div className="heading">
                <h1>{names[page]}</h1>
              </div>
              <Utilities />
            </>
          ) : [12, 13, 14, 21, 22].includes(page) ? (
            <Requests />
          ) : [15, 16, 17, 27, 28].includes(page) ? (
            <Jobs />
          ) : page === 23 ? (
            <SocketStudio />
          ) : page === 29 ? (
            <Logger />
          ) : page === 31 ? (
            <Analyzer />
          ) : page === 30 ? (
            <TLS />
          ) : (
            <Evidence />
          )}
        </Suspense>
      </div>
    </Context.Provider>
  );
}
import { mode, labOnly } from "./mode";
function Logger() {
  const { operations, p, d, paused, pause, exportFile } = useApp(),
    [q, search] = useState(""),
    [mod, choose] = useState(""),
    [status, set] = useState("");
  const all = [
    ...operations,
    ...d.logs
      .filter(
        (x: any) =>
          !operations.some(
            (a: any) => x.msg === a.module + " · " + a.state && x.t === a.t,
          ),
      )
      .map((x: any) => ({
        ...x,
        module: "Platform",
        state: x.msg,
        correlation: x.id,
      })),
  ].sort((a, b) => b.t - a.t);
  const visible = all.filter(
    (x: any) =>
      (!mod || x.module === mod) &&
      (!status || x.state === status) &&
      JSON.stringify(x).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="heading">
        <h1>Unified Logger</h1>
        <div className="spacer" />
        <button onClick={() => pause(!paused)}>
          {paused ? "Resume" : "Pause"}
        </button>
        <button onClick={() => exportFile("operations.json", visible)}>
          Export JSON
        </button>
      </div>
      <section>
        <div className="bar">
          <input
            placeholder="Search or correlation ID"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {["module", "state"].map((k, i) => (
            <select
              key={k}
              onChange={(e) => (i ? set : choose)(e.target.value)}
            >
              <option value="">All {k}s</option>
              {Array.from(new Set<string>(all.map((x) => x[k]))).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          ))}
          {visible.length} events
        </div>
        <table>
          <thead>
            <tr>
              {[
                "Time (UTC)",
                "Module",
                "Project",
                "Operation / status",
                "Duration",
                "Correlation",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((x) => (
              <tr key={x.id} onClick={() => search(x.correlation)}>
                <td>{date(x.t)}</td>
                <td>{x.module}</td>
                <td>{p.name}</td>
                <td>{x.state}</td>
                <td>{x.duration ? x.duration + " ms" : "—"}</td>
                <td>
                  <code>{x.correlation.slice(0, 12)}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
function TLS() {
  const { p, save, go, d } = useApp(),
    [filter, search] = useState("");
  const path = p.id + "/sites",
    info = useQuery({ queryKey: [p.id, "sites"], queryFn: () => api(path) }),
    ports = [8878, 8879];
  if (!info.data) return <p>Loading local certificate…</p>;
  const x = info.data;
  const ready = ports.every((port) =>
    p.rules.some(
      (r: any) =>
        r.host === "127.0.0.1" &&
        r.scheme === "https" &&
        r.port === port &&
        r.path === "/" &&
        r.state === "Approved" &&
        (!r.expires || r.expires >= new Date().toISOString().slice(0, 10)),
    ),
  );
  async function authorize() {
    if (
      !confirm(
        "Approve HTTPS on 127.0.0.1 ports 8878 and 8879 for this project?",
      )
    )
      return;
    const rules = [...p.rules];
    for (const port of ports)
      if (
        !rules.some(
          (r) =>
            r.host === "127.0.0.1" &&
            r.scheme === "https" &&
            r.port === port &&
            r.path === "/",
        )
      )
        rules.push({
          host: "127.0.0.1",
          path: "/",
          scheme: "https",
          port,
          state: "Approved",
        });
    await save({ ...p, rules });
    if (rules.length === p.rules.length) go(2);
  }
  return (
    <>
      <div className="heading">
        <h1>HTTPS Lab</h1>
        <div className="spacer" />
        <button onClick={() => go(2)}>Review scope</button>
        <button
          className="primary"
          onClick={async () => {
            if (!ready && !x.active) return authorize();
            try {
              await api(path + (x.active ? "/stop" : "/start"), {});
              info.refetch();
            } catch {
              toast("Check scope, project ownership and available ports.");
            }
          }}
        >
          {x.active
            ? "Stop sites"
            : ready
              ? "Start sites"
              : "Approve both sites"}
        </button>
      </div>
      <div className="split">
        <section>
          <h2>
            Browser test sites{" "}
            <span className="badge">{x.active ? "Serving" : "Offline"}</span>
          </h2>
          <p>
            These loopback servers record their own responses. They cannot see
            other browser traffic.
          </p>
          {ports.map((port, i) => (
            <div className="event" key={port}>
              <ShieldCheck />
              {i ? "Nimbus Weather" : "Orbit Store"}
              <div className="spacer" />
              <code>127.0.0.1:{port}</code>
              <button
                disabled={!x.active}
                onClick={() =>
                  window.open(
                    "https://127.0.0.1:" + port,
                    "_blank",
                    "noopener,noreferrer",
                  )
                }
              >
                Open <ExternalLink />
              </button>
              <button onClick={() => go(4, { host: "127.0.0.1:" + port })}>
                History
              </button>
            </div>
          ))}
          <hr />
          <h2>Verify in a separate Firefox profile</h2>
          <p>
            Start the sites. Download the lab certificate and compare its
            SHA-256 fingerprint with the value shown here. In a disposable
            Firefox profile, open Settings → Privacy & Security → Certificates →
            View Certificates → Authorities. Import the certificate for websites
            only in that profile.
          </p>
          <p>
            Open each site and follow its JSON link. Use History to review the
            recorded responses. Remove the lab authority under Authorities and
            discard the test profile when finished. No system proxy is needed.
          </p>
        </section>
        <section>
          <h2>Temporary lab authority</h2>
          <p>
            One server certificate covers 127.0.0.1. The issuer key is discarded
            after signing. The authority changes on restart and expires after 24
            hours.
          </p>
          <p>Expires {new Date(x.expires).toUTCString()}</p>
          <code style={{ overflowWrap: "anywhere" }}>
            SHA-256 · {x.fingerprint}
          </code>
          <hr />
          <button
            onClick={() => download("Sudarshana-local-lab.crt", x.certificate)}
          >
            <Download />
            Download lab certificate
          </button>
          <p>
            <button onClick={() => download("loopback-server.pem", x.leaf)}>
              View server certificate file
            </button>
          </p>
        </section>
      </div>
      <section>
        <FixtureWalk active={x.active} />
        <h2>Browser archives</h2>
        <button onClick={() => go(31)}>Open Traffic Analyzer</button>
      </section>
    </>
  );
}
