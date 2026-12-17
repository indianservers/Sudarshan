import { RecordedMap, LabChecks } from "./Verification6";
import { production } from "./mode";
import React, { useState as state, lazy, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useApp,
  Context,
  api,
  names,
  toast,
  date,
  pref,
  download,
} from "./core";
import {
  ShieldCheck,
  ArrowRight,
  Play,
  Pause,
  Square,
  Save,
  FileCheck2,
  RotateCcw,
} from "lucide-react";
import "./assessment.css";
const Insights = lazy(() => import("./insights")),
  Reviews = lazy(() => import("./reviews")),
  Triage = lazy(() => import("./triage"));
const active = (a: any) => a && !a.finished;
function alertError() {
  toast(
    "Check project scope, enabled rules and plan limits. Preview again after changes.",
  );
}
export default function Assessment() {
  const app = useApp(),
    { page, p, go } = app,
    client = useQueryClient(),
    key = p.id + "/assess";
  const [id, chooseRun] = pref("assess:" + p.id, "");
  const result = useQuery({
    queryKey: [p.id, "assessment"],
    queryFn: () => api(key),
    refetchInterval: (q) =>
      q.state.data?.assessments.some(active) ? 800 : false,
  });
  const reload = () =>
    client.invalidateQueries({ queryKey: [p.id, "assessment"] });
  if (!result.data)
    return (
      <section>
        {result.error?.message || "Reading assessment records…"}
      </section>
    );
  const { assessments, findings } = result.data,
    run = assessments.find((a: any) => a.id === id) || assessments[0];
  async function review(i: string, patch: any) {
    const f = findings.find((x: any) => x.id === i);
    const body = Object.fromEntries(
      [
        "status",
        "severity",
        "confidence",
        "reviewer",
        "notes",
        "due",
        "tags",
        "links",
        "reason",
      ].map((k) => [k, patch[k] ?? (k === "reason" ? "" : f[k]) ?? ""]),
    );
    await api(p.id + "/review/" + i, body);
    await reload();
  }
  async function merge(i: string, into: string) {
    await api(p.id + "/merge/" + i + "/" + into, {});
    await reload();
  }
  const groups = [
    [32, 33, 34, 38, 50, 51],
    [35, 36, 37, 47],
    [39, 40, 41, 42, 43, 44],
    [45, 46, 48, 49],
  ];
  const labels = [
    "Overview",
    "New",
    "Profiles",
    "Discovery",
    "Map",
    "Endpoints",
    "Monitor",
    "Passive",
    "API",
    "Source",
    "TLS",
    "Dependencies",
    "Rules",
    "Findings",
    "Details",
    "Coverage",
    "Remediation",
    "Compare",
    "History",
    "Summary",
  ];
  return (
    <Context.Provider
      value={{
        ...app,
        ...result.data,
        run,
        chooseRun,
        review,
        merge,
        reload,
        base: key,
      }}
    >
      <div className="cx-nav">
        {groups
          .filter((g) => g.includes(page))
          .map((g, i) => (
            <div key={i}>
              {g
                .filter((n) => !production || n !== 44)
                .map((n) => (
                  <button
                    key={n}
                    className={n === page ? "chosen" : ""}
                    onClick={() => go(n)}
                  >
                    {labels[n - 32]}
                  </button>
                ))}
            </div>
          ))}
      </div>
      {page === 35 && <RecordedMap />}
      {page === 32 && !production && <LabChecks />}
      {[32, 35, 36, 37, 47, 49, 51].includes(page) ? (
        <Insights />
      ) : [45, 46, 48].includes(page) ? (
        <Triage />
      ) : page >= 40 && page <= 43 ? (
        <Reviews />
      ) : [33, 34].includes(page) ? (
        <Wizard />
      ) : page === 44 ? (
        <Rules />
      ) : (
        <Records />
      )}
    </Context.Provider>
  );
}
function Wizard() {
  const { rules, profiles, base, page, go, p, reload, chooseRun, d, bridge } =
    useApp();
  const sets: any = {
    "Passive review": rules,
    "Configuration review": rules.filter((r: any) =>
      ["Configuration", "Headers", "Cookies"].includes(r.category),
    ),
    "API review": rules.filter((r: any) =>
      ["API", "Authentication", "Exposure"].includes(r.category),
    ),
    "Custom review": [],
  };
  const defaults = (profile: string) => ({
    source: "Traffic",
    title: profile,
    profile,
    host: "",
    transaction: "",
    limit: 25,
    ruleIds: sets[profile].map((r: any) => r.id),
  });
  const [plan, edit] = state<any>(
      bridge.plan || {
        ...defaults("Passive review"),
        transaction: bridge.source || "",
      },
    ),
    [preview, set] = state<any>(null),
    [agree, tick] = state(false),
    [wait, busy] = state(false);
  const selected = rules.filter((r: any) => plan.ruleIds.includes(r.id));
  function replace(obj: any) {
    set(null);
    tick(false);
    edit({ ...plan, ...obj });
  }
  async function submit(path: string) {
    busy(true);
    try {
      const body =
        path === "start"
          ? { plan, approval: { approved: agree, token: preview.token } }
          : plan;
      const res = await api(base + "/" + path, body);
      if (path === "preview") {
        set(res);
        tick(false);
      }
      if (path === "profiles") {
        await reload();
        toast("Saved profile version");
      }
      if (path === "start") {
        chooseRun(res);
        await reload();
        go(38);
      }
    } catch {
      set(null);
      alertError();
    } finally {
      busy(false);
    }
  }
  return (
    <>
      <div className="heading">
        <h1>{names[page]}</h1>
        <span className="badge">{preview ? "Awaiting approval" : "Draft"}</span>
        <div className="spacer" />
        {!production && <button onClick={() => go(44)}>Rule Studio</button>}
        <button onClick={() => go(2)}>Target scope</button>
      </div>
      <div className="cx-layout">
        <section>
          <h2>Profiles</h2>
          {Object.keys(sets).map((k) => (
            <button
              key={k}
              className={"wide " + (plan.profile === k ? "chosen" : "")}
              onClick={() => replace(defaults(k))}
            >
              {k}
            </button>
          ))}
          <button className="wide" onClick={() => go(41)}>
            Code & dependencies <ArrowRight />
          </button>
          <hr />
          <h2>Saved profiles</h2>
          {profiles.length ? (
            profiles.map((x: any) => (
              <button
                key={x.profile}
                className="wide"
                onClick={() => replace(x)}
              >
                {x.profile}
              </button>
            ))
          ) : (
            <p>Save a selection to reuse its rules and limits.</p>
          )}
          <hr />
          <p>
            Scope is checked for every record. This workspace sends no network
            requests to targets.
          </p>
        </section>
        <section>
          <h2>
            01 · Assessment plan <span className="badge">{p.name}</span>
          </h2>
          <div className="fields">
            <label>
              Assessment title
              <input
                value={plan.title}
                onChange={(e) => replace({ title: e.target.value })}
              />
            </label>
            <label>
              Profile name
              <input
                value={plan.profile}
                onChange={(e) => replace({ profile: e.target.value })}
              />
            </label>
            <label>
              Source
              <select
                aria-label="Assessment source"
                value={plan.source}
                onChange={(e) =>
                  replace({ source: e.target.value, host: "", transaction: "" })
                }
              >
                <option value="Traffic">Stored HTTP traffic</option>
                {!production && (
                  <option value="Lab">Synthetic lab fixtures</option>
                )}
              </select>
            </label>
            <label>
              Endpoint limit
              <input
                type="number"
                min={1}
                max={100}
                value={plan.limit}
                onChange={(e) => replace({ limit: +e.target.value })}
              />
            </label>
            {plan.source === "Traffic" && (
              <label>
                Application
                <select
                  value={plan.host}
                  onChange={(e) =>
                    replace({ host: e.target.value, transaction: "" })
                  }
                >
                  <option value="">All approved hosts</option>
                  {d.hosts.map((h: any) => (
                    <option key={h.host}>{h.host}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {plan.transaction && (
            <p>
              One transaction · {plan.transaction}{" "}
              <button onClick={() => replace({ transaction: "" })}>
                Clear
              </button>
            </p>
          )}
          {plan.source === "Lab" ? (
            <p>
              Ten labeled synthetic records at 127.0.0.1:8877. To authorize
              them, use <button onClick={() => go(10)}>Setup wizard</button> and
              approve the local lab. No listener or lab start is needed.
            </p>
          ) : (
            <p>
              Latest authorized transaction per method and path from the last
              1,000 matching records. Missing response headers remain
              unassessed.
            </p>
          )}
          <hr />
          <h2>
            02 · Rule selection{" "}
            <span className="badge">{selected.length} enabled</span>
            <button
              onClick={() =>
                replace({
                  ruleIds: selected.length ? [] : rules.map((r: any) => r.id),
                })
              }
            >
              {selected.length ? "Clear selection" : "Select all"}
            </button>
          </h2>
          <div className="cx-cats">
            {Array.from(new Set<string>(rules.map((r: any) => r.category))).map(
              (c) => {
                const group = rules.filter((r: any) => r.category === c);
                return (
                  <details key={c}>
                    <summary>
                      {c} ·{" "}
                      {selected.filter((r: any) => r.category === c).length}/
                      {group.length}
                    </summary>
                    {group.map((r: any) => (
                      <label key={r.id}>
                        <input
                          type="checkbox"
                          checked={plan.ruleIds.includes(r.id)}
                          onChange={(e) =>
                            replace({
                              ruleIds: e.target.checked
                                ? [...plan.ruleIds, r.id]
                                : plan.ruleIds.filter(
                                    (k: string) => k !== r.id,
                                  ),
                            })
                          }
                        />
                        {r.name}
                      </label>
                    ))}
                  </details>
                );
              },
            )}
          </div>
          <hr />
          <div className="bar">
            <button
              onClick={() => submit("profiles")}
              disabled={wait || !selected.length}
            >
              <Save />
              Save profile
            </button>
            <button
              className="primary"
              disabled={wait || !selected.length}
              onClick={() => submit("preview")}
            >
              <FileCheck2 />
              Preview plan
            </button>
          </div>
          {preview && (
            <div className="cx-preview">
              <h2>03 · Authorization review</h2>
              <p>
                {preview.total} endpoints ·{" "}
                {preview.total * preview.rules.length} rule evaluations · 0
                outbound requests · 120 second limit
              </p>
              <p>
                Stores sanitized observations and evidence in this project. No
                changes to the application under review.
              </p>
              <div className="cx-list">
                {preview.targets.map((x: any, i: number) => (
                  <div key={i}>
                    <code>
                      {x.method} {x.scheme}://{x.host}
                      {x.path}
                    </code>
                  </div>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => tick(e.target.checked)}
                />{" "}
                I approve the displayed scope and checks
              </label>{" "}
              <button
                disabled={!agree || wait}
                className="primary"
                onClick={() => submit("start")}
              >
                <Play />
                Start assessment
              </button>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
function Records() {
  const { page, base, run, go, send, assessments, chooseRun, reload, bridge } =
    useApp();
  const [q, search] = state(""),
    [time, set] = state(Date.now());
  useEffect(() => {
    if (!active(run)) return;
    const t = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(t);
  }, [run?.id, run?.state]);
  async function control(k: string) {
    try {
      await api(base + "/" + run.id + "/" + k, {});
      await reload();
    } catch {
      await reload();
    }
  }
  const checks =
    run?.resources.flatMap((r: any) =>
      r.checks.map((c: any) => ({
        ...c,
        resource: r,
        name: run.rules.find((a: any) => a.id === c.rule)?.name,
      })),
    ) || [];
  const [status, filter] = state("Observed");
  const scoped = checks.filter(
    (x: any) =>
      (!status || x.state === status) &&
      [x.name, x.resource.path, x.evidence]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const heading = (
    <div className="heading">
      <h1>{names[page]}</h1>
      <div className="spacer" />
      {page !== 50 && run && (
        <select value={run.id} onChange={(e) => chooseRun(e.target.value)}>
          {assessments.map((a: any) => (
            <option key={a.id} value={a.id}>
              {a.title} · {date(a.t)}
            </option>
          ))}
        </select>
      )}
      <button
        className="primary"
        onClick={() => send(33, { source: bridge.source })}
      >
        {bridge.source ? "Review selected request" : "New assessment"}
      </button>
    </div>
  );
  if (page === 50)
    return (
      <>
        {heading}
        <section>
          <h2>Latest 50 runs</h2>
          <table>
            <thead>
              <tr>
                {[
                  "Title",
                  "Source",
                  "Started UTC",
                  "Progress",
                  "State",
                  "",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {assessments.map((a: any) => (
                <tr
                  key={a.id}
                  onClick={() => {
                    chooseRun(a.id);
                    go(51);
                  }}
                >
                  <td>{a.title}</td>
                  <td>{a.source}</td>
                  <td>{date(a.t)}</td>
                  <td>
                    {a.resources.length} / {a.total}
                  </td>
                  <td>{a.state}</td>
                  <td>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        chooseRun(a.id);
                        go(38);
                      }}
                    >
                      Monitor
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </>
    );
  if (!run || bridge.source)
    return (
      <>
        {heading}
        <section>
          <h2>Passive review</h2>
          <p>
            {bridge.source
              ? "Selected transaction " + bridge.source
              : "Create an assessment to start reviewing records."}{" "}
            No target requests will be sent.
          </p>
        </section>
      </>
    );
  if (page === 39)
    return (
      <>
        {heading}
        <section>
          <div className="bar">
            <input
              placeholder="Search observations"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <select value={status} onChange={(e) => filter(e.target.value)}>
              <option value="">All outcomes</option>
              {["Observed", "Passed", "Partial", "Manual", "N/A"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            {scoped.length} results ·{" "}
            {run.source === "Lab" ? "Synthetic lab" : "Stored traffic"}
          </div>
          <table>
            <thead>
              <tr>
                <th>Endpoint</th>
                <th>Check</th>
                <th>Outcome</th>
                <th>Evidence</th>
              </tr>
            </thead>
            <tbody>
              {scoped.map((c: any, i: number) => (
                <tr
                  key={i}
                  onClick={() => c.finding && send(46, { finding: c.finding })}
                >
                  <td>{c.resource.path}</td>
                  <td>{c.name}</td>
                  <td>
                    <span className="badge">{c.state}</span>
                  </td>
                  <td>{c.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </>
    );
  return (
    <>
      {heading}
      <section>
        <h2>
          {run.title}
          <span className="badge">{run.state}</span>
          <div className="spacer" />
          {active(run) ? (
            <>
              <button
                onClick={() =>
                  control(run.state === "Paused" ? "resume" : "pause")
                }
              >
                {run.state === "Paused" ? <Play /> : <Pause />}
                {run.state === "Paused" ? "Resume" : "Pause"}
              </button>
              <button className="danger" onClick={() => control("cancel")}>
                <Square />
                Cancel
              </button>
            </>
          ) : (
            <button onClick={() => go(51)}>
              View summary <ArrowRight />
            </button>
          )}
        </h2>
        <p>
          {run.profile} ·{" "}
          {run.source === "Lab" ? "Synthetic lab" : "Stored traffic"} ·{" "}
          {Math.max(0, (run.finished || Math.floor(time / 1000)) - run.t)}{" "}
          seconds · 0 outbound requests
        </p>
        <progress
          style={{ width: "100%" }}
          max={run.total}
          value={run.resources.length}
        />
        <div className="cx-metrics">
          {[
            ["Endpoints", run.resources.length + " / " + run.total],
            ["Rules evaluated", checks.length],
            ["Observations", checks.filter((x: any) => x.finding).length],
            ["Remaining", run.total - run.resources.length],
          ].map(([k, v]) => (
            <div key={k}>
              {k}
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      </section>
      <div className="split">
        <section>
          <h2>Endpoint progress</h2>
          {run.targets.map((t: any, i: number) => (
            <div className="event" key={i}>
              <code>
                {t.method} {t.host}
                {t.path}
              </code>
              <small>
                {run.resources[i]
                  ? run.resources[i].checks.length + " checks"
                  : run.finished
                    ? "Unevaluated"
                    : "Pending"}
              </small>
            </div>
          ))}
        </section>
        <section>
          <h2>Event timeline</h2>
          {[...run.events].reverse().map((e: any, i: number) => (
            <div className="event" key={i}>
              {e.message}
              <small>{date(e.t).slice(11)}</small>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
const blank = {
  name: "",
  header: "",
  expected: "",
  description: "",
  remediation: "",
  severity: "Low",
  enabled: true,
};
function Rules() {
  const { rules, versions, base, reload } = useApp(),
    [draft, edit] = state<any>(blank),
    [out, set] = state<any>(null),
    [q, search] = state("");
  function change(data: any) {
    set(null);
    edit(data);
  }
  async function test(save = false) {
    try {
      const result = await api(base + "/rules?save=" + save, draft);
      if (!production) set(result);
      if (save) {
        await reload();
        toast("Rule version saved");
      }
    } catch {
      toast("Check header, name and guidance. Do not enter secrets.");
    }
  }
  const fields = Object.keys(blank);
  function load(obj: any) {
    change(
      Object.fromEntries(fields.map((k) => [k, obj[k] ?? (blank as any)[k]])),
    );
  }
  return (
    <>
      <div className="heading">
        <h1>Rule Studio</h1>
        <span className="badge">{rules.length} enabled</span>
      </div>
      <div className="split">
        <section>
          <h2>Versioned rules</h2>
          <input
            placeholder="Search rules"
            onChange={(e) => search(e.target.value)}
          />
          {rules
            .filter((x: any) =>
              (x.name + x.category + x.id)
                .toLowerCase()
                .includes(q.toLowerCase()),
            )
            .map((x: any) => (
              <details key={x.id} className="cx-rule">
                <summary>
                  {x.id} · {x.name} · v{x.version}
                </summary>
                <p>
                  {x.category} · {x.severity} · {x.confidence} · {x.owasp}
                </p>
                <p>{x.description}</p>
                <p>{x.remediation}</p>
                {x.header ? (
                  <button onClick={() => load(x)}>Edit version</button>
                ) : (
                  <a href={x.reference} target="_blank" rel="noreferrer">
                    Reference
                  </a>
                )}
              </details>
            ))}
        </section>
        <section>
          <h2>Header rule</h2>
          <p>
            Leave expected blank to check presence. Saving the same name adds a
            version.
          </p>
          <div className="cx-form">
            {fields.map((k) => (
              <label key={k}>
                {k}
                {k === "enabled" ? (
                  <input
                    type="checkbox"
                    checked={draft[k]}
                    onChange={(e) =>
                      change({ ...draft, [k]: e.target.checked })
                    }
                  />
                ) : k === "severity" ? (
                  <select
                    value={draft[k]}
                    onChange={(e) => change({ ...draft, [k]: e.target.value })}
                  >
                    {["Informational", "Low", "Medium"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={draft[k]}
                    onChange={(e) => change({ ...draft, [k]: e.target.value })}
                  />
                )}
              </label>
            ))}
          </div>
          <div className="bar">
            {!production && (
              <button onClick={() => test()}>Test fixtures</button>
            )}
            <button
              className="primary"
              disabled={!production && !out}
              onClick={() => test(true)}
            >
              Save version
            </button>
            <button onClick={() => download("header-rule.json", draft)}>
              Export
            </button>
            <label className="control">
              Import
              <input
                type="file"
                hidden
                accept=".json"
                onChange={async (e) => {
                  try {
                    const f = e.target.files![0];
                    if (f.size > 8192) throw Error();
                    const o = JSON.parse(await f.text());
                    if (
                      !fields.every(
                        (k) => typeof o[k] === typeof (blank as any)[k],
                      )
                    )
                      throw Error();
                    load(o);
                  } catch {
                    toast("Invalid header rule");
                  }
                }}
              />
            </label>
          </div>
          {out?.map((x: any) => (
            <div className="event" key={x.path}>
              {x.path}
              <small>{x.checks[0]?.state}</small>
            </div>
          ))}
          <hr />
          <h2>Version history</h2>
          {versions
            .filter((x: any) => x.kind === "rule")
            .map((v: any) => (
              <button className="wide" key={v.id} onClick={() => load(v.data)}>
                {v.name} · v{v.version} ·{" "}
                {v.data.enabled ? "Enabled" : "Disabled"}
              </button>
            ))}
        </section>
      </div>
    </>
  );
}
