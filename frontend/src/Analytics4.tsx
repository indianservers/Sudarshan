import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, date, download, names, toast, useApp } from "./core";
import "./analytics4.css";

export default function Analytics4() {
  const { p, page } = useApp();
  return <Workspace key={p.id} page={page} base={p.id + "/analytics"} />;
}

function Workspace({ page, base }: any) {
  const { go } = useApp();
  const [model, select] = useState(""),
    [method, choose] = useState("Robust"),
    [features, setFeatures] = useState(["ms", "size"]),
    [consent, allow] = useState(false),
    [busy, work] = useState(false),
    [selected, pick] = useState(""),
    [q, ask] = useState("Show confirmed high-severity findings"),
    [result, show] = useState<any>(),
    [source, edit] = useState(""),
    [language, lang] = useState("Nginx"),
    [offset, move] = useState(0),
    [filter, find] = useState("");
  const {
    data: d,
    refetch,
    error,
  } = useQuery({
    queryKey: [base, model],
    queryFn: () => api(base + (model ? "?model=" + model : "")),
    retry: false,
  });
  useEffect(() => move(0), [page]);
  const title = <h1>{names[page]}</h1>;
  if (!d || error)
    return (
      <section>
        {title}
        {error
          ? "No access. Check project scope and AI governance."
          : "Reading approved records…"}
        <button
          onClick={() => {
            select("");
            refetch();
          }}
        >
          Refresh
        </button>
      </section>
    );
  const current = d.models.find((x: any) => x.id === model) || d.models[0],
    f = d.findings.find((x: any) => x.id === selected) || d.findings[0];
  async function run(action: () => Promise<any>) {
    work(true);
    try {
      await action();
    } catch {
      toast("Action declined. Check scope, sample count and AI settings.");
    } finally {
      work(false);
    }
  }
  function review(source: string, kind: string, decision: string) {
    return run(async () => {
      await api(base + "/review", { source, kind, decision });
      await refetch();
    });
  }
  const version = (
    <select
      aria-label="Model snapshot"
      value={current?.id || ""}
      onChange={(e) => {
        select(e.target.value);
        move(0);
      }}
    >
      {d.models.map((m: any) => (
        <option key={m.id} value={m.id}>
          {m.config.method} · {date(m.t)}
        </option>
      ))}
    </select>
  );
  const list =
    page === 53
      ? d.groups.filter((x: any) =>
          x.name.toLowerCase().includes(filter.toLowerCase()),
        )
      : d.observations;
  const stats = current?.metrics;
  const s =
    page === 53
      ? d.groups
          .slice(0, 24)
          .map((x: any) => ({ label: x.name, value: x.count }))
      : Array.from({ length: 24 }, (_, i) => {
          const ts = d.observations.map((x: any) => x.t),
            min = Math.min(...ts),
            span = Math.max(...ts) - min + 1;
          return {
            label: ts.length ? date(min + (i * span) / 24) : "",
            value: ts.filter(
              (t: number) => Math.floor(((t - min) * 24) / span) === i,
            ).length,
          };
        });
  const advice: Record<string, string> = {
    Nginx: 'add_header X-Content-Type-Options "nosniff" always;',
    Apache: 'Header always set X-Content-Type-Options "nosniff"',
    Express: 'res.set("X-Content-Type-Options", "nosniff");',
    FastAPI: 'response.headers["X-Content-Type-Options"] = "nosniff"',
    Django: "SECURE_CONTENT_TYPE_NOSNIFF = True",
    Flask: 'response.headers["X-Content-Type-Options"] = "nosniff"',
    PHP: 'header("X-Content-Type-Options: nosniff");',
    "ASP.NET": 'Response.Headers["X-Content-Type-Options"] = "nosniff";',
    Java: 'response.setHeader("X-Content-Type-Options", "nosniff");',
  };
  const fix = f?.rule === "H03" ? advice[language] : f?.fix;
  const duplicate = f
    ? d.findings.filter((x: any) => x.rule === f.rule && x.id !== f.id).length
    : 0;
  return (
    <div className="az4">
      <div className="bar">
        {title}
        <div className="spacer" />
        <span className="badge">Local · {d.samples} approved HTTP samples</span>
        <button onClick={() => refetch()}>Refresh</button>
      </div>
      <p>
        Latest 1,500 candidate records · Statistical signals require manual
        verification. No finding status changes automatically.
      </p>
      {page <= 55 && (
        <>
          <div className="azStats">
            {[
              ["Endpoint groups", d.groups.length],
              ["Training samples", stats?.trained ?? "—"],
              ["Evaluation samples", stats?.evaluated ?? "—"],
              ["Review signals", stats?.alerts ?? "—"],
            ].map(([label, v]) => (
              <section key={label}>
                <small>{label}</small>
                <strong>{v}</strong>
              </section>
            ))}
          </div>
          {page === 55 ? (
            <>
              <section>
                <h2>Create a baseline</h2>
                <div className="bar">
                  <select
                    value={method}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {[
                      "Robust",
                      "Isolation Forest",
                      "Local Outlier Factor",
                      "DBSCAN",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                  {["ms", "size", "status", "frequency"].map((k) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        checked={features.includes(k)}
                        onChange={(e) =>
                          setFeatures(
                            e.target.checked
                              ? [...features, k]
                              : features.filter((x) => x !== k),
                          )
                        }
                      />
                      {k}
                    </label>
                  ))}
                </div>
                <p>
                  Minimum 40 samples. Fit the oldest 75% and evaluate the newest
                  25%. All methods include robust thresholds and unseen MIME
                  checks. When available, stable endpoint samples support JSON
                  structure, repeated response and header policy comparisons.
                  Frequency is the host count per minute within this window.
                  Models may mix unrelated endpoints. Alert rate does not
                  measure accuracy.
                </p>
                <div className="bar">
                  <label>
                    <input
                      type="checkbox"
                      aria-label="Authorize training"
                      checked={consent}
                      onChange={(e) => allow(e.target.checked)}
                    />{" "}
                    I authorize local training on this project
                  </label>
                  <button
                    className="primary"
                    disabled={
                      !consent || busy || !features.length || d.samples < 40
                    }
                    onClick={() =>
                      run(async () => {
                        const id = await api(base + "/train", {
                          authorized: true,
                          features,
                          method,
                        });
                        allow(false);
                        select(id);
                        move(0);
                      })
                    }
                  >
                    {busy ? "Evaluating…" : "Train and evaluate"}
                  </button>
                </div>
              </section>
              <section>
                <div className="bar">
                  <h2>Evaluation history</h2>
                  <div className="spacer" />
                  <button
                    disabled={!d.models.length}
                    onClick={() =>
                      confirm("Delete all project model snapshots?") &&
                      run(async () => {
                        await api(base + "/models", undefined, "DELETE");
                        select("");
                        if (!model) await refetch();
                      })
                    }
                  >
                    Reset models
                  </button>
                </div>
                <p>
                  Latest ten snapshots for today's scope. Review decisions
                  survive reset.
                </p>
                {d.models.map((m: any) => (
                  <div className="azRow" key={m.id}>
                    <button onClick={() => select(m.id)}>
                      {m.config.method} · {date(m.t)}
                    </button>
                    <span>{m.config.features.join(", ")}</span>
                    <b>
                      {m.metrics.alerts} / {m.metrics.evaluated} flagged
                    </b>
                    <span>{m.metrics.duration} ms</span>
                  </div>
                ))}
                {current && (
                  <>
                    <h2>{current.config.method} · Baseline</h2>
                    {Object.entries(current.data).map(([k, v]: any) => (
                      <div className="azRow" key={k}>
                        <b>{k}</b>
                        <span>Median {v.median}</span>
                        <span>MAD {v.MAD}</span>
                        <span>IQR {v.IQR}</span>
                      </div>
                    ))}
                    <button onClick={() => go(54)}>Review signals</button>
                  </>
                )}
              </section>
            </>
          ) : (
            <>
              <section>
                <div className="bar">
                  <h2>
                    {page === 53
                      ? "Requests by endpoint · Top 24"
                      : "Signals over time · UTC"}
                  </h2>
                  <div className="spacer" />
                  {page === 54 && current && version}
                  <button onClick={() => go(55)}>Model training</button>
                </div>
                {s.some((x: any) => x.value) ? (
                  <div className="azBars">
                    {s.map((x: any, i: number) => (
                      <div
                        title={x.label + " · " + x.value}
                        key={i}
                        style={{
                          height:
                            (100 * x.value) /
                              Math.max(...s.map((a: any) => a.value)) +
                            "%",
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <p>
                    {page === 53
                      ? "No eligible records in the current scope."
                      : current
                        ? "No signals in the current sample window."
                        : "Train a model to populate the review queue."}
                  </p>
                )}
              </section>
              <section>
                <div className="bar">
                  <h2>{page === 53 ? "Endpoint groups" : "Review queue"}</h2>
                  {page === 53 && (
                    <input
                      placeholder="Filter endpoints"
                      value={filter}
                      onChange={(e) => {
                        find(e.target.value);
                        move(0);
                      }}
                    />
                  )}
                  <div className="spacer" />
                  <button
                    disabled={offset === 0}
                    onClick={() => move(Math.max(0, offset - 20))}
                  >
                    Previous
                  </button>
                  <button
                    disabled={offset + 20 >= list.length}
                    onClick={() => move(offset + 20)}
                  >
                    Next
                  </button>
                </div>
                {list.slice(offset, offset + 20).map((x: any) => (
                  <details key={x.id || x.name}>
                    <summary>
                      {x.name || x.endpoint} ·{" "}
                      {x.name
                        ? x.count + " requests"
                        : date(x.t) + " · " + (d.reviews[x.id] || "Pending")}
                    </summary>
                    {x.name ? (
                      <p>
                        {x.kind} · Median {x.median} ms · {x.errors} errors ·
                        Example {x.example}
                      </p>
                    ) : (
                      <>
                        <p>{x.reason}</p>
                        <p>
                          HTTP {x.status} · {x.ms} ms · {x.size} bytes · {x.id}
                        </p>
                        <div className="bar">
                          {["Accepted for review", "Dismissed"].map((v) => (
                            <button
                              key={v}
                              disabled={busy}
                              onClick={() => review(x.id, "traffic", v)}
                            >
                              {v}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </details>
                ))}
              </section>
            </>
          )}
        </>
      )}
      {[56, 57].includes(page) && (
        <section>
          {!f ? (
            <p>
              No in-scope assessment findings. Complete an assessment first.
            </p>
          ) : (
            <>
              <select
                aria-label="Finding"
                value={f.id}
                onChange={(e) => {
                  pick(e.target.value);
                  edit("");
                }}
              >
                {d.findings.map((x: any) => (
                  <option key={x.id} value={x.id}>
                    {x.title} · {x.endpoint} · {x.method}
                  </option>
                ))}
              </select>
              <h2>{f.title}</h2>
              <p>
                {f.rule} · {f.severity} · {f.confidence} · {f.status} ·{" "}
                {f.synthetic ? "Synthetic" : "Imported"}
              </p>
              <p>{f.reason}</p>
              <p>
                Evidence references · {f.links.join(", ") || "Missing"} ·{" "}
                {f.count} observations · {duplicate} related findings with the
                same rule
              </p>
              <p>{f.fix}</p>
              <p>
                Verify the original response, exposure and business impact
                before changing severity. Related findings may have different
                causes.
              </p>
              {page === 56 ? (
                <div className="bar">
                  <button onClick={() => go(57)}>Prepare remediation</button>
                  {["Accepted for review", "Dismissed"].map((v) => (
                    <button key={v} onClick={() => review(f.id, "finding", v)}>
                      {v}
                    </button>
                  ))}
                  {d.reviews[f.id]}
                </div>
              ) : (
                <>
                  {f.rule === "H03" && (
                    <select
                      value={language}
                      onChange={(e) => lang(e.target.value)}
                    >
                      {Object.keys(advice).map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  )}
                  <div className="azCompare">
                    <label>
                      Current code · stays in browser
                      <textarea
                        value={source}
                        onChange={(e) => edit(e.target.value)}
                        placeholder="Paste a non-sensitive excerpt"
                      />
                    </label>
                    <label>
                      Proposed{" "}
                      {f.rule === "H03" ? "addition" : "review instructions"}
                      <pre>{fix}</pre>
                    </label>
                  </div>
                  <p>
                    Review syntax in context. Add a regression test for {f.rule}
                    , verify expected behavior and retain fresh evidence.
                  </p>
                  <button
                    onClick={() =>
                      confirm(
                        "I reviewed the proposal and approve export of these instructions.",
                      ) &&
                      run(async () => {
                        await api(base + "/review", {
                          source: f.id,
                          kind: "finding",
                          decision: "Patch reviewed",
                        });
                        download(
                          "remediation.txt",
                          f.rule +
                            " · " +
                            f.id +
                            "\n" +
                            fix +
                            "\nVerify with fresh evidence.",
                        );
                        await refetch();
                      })
                    }
                  >
                    Review and export
                  </button>
                </>
              )}
            </>
          )}
        </section>
      )}
      {page === 58 && (
        <section>
          <h2>Search approved records</h2>
          <form
            className="bar"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => show(await api(base + "/search", { q })));
            }}
          >
            <input
              aria-label="Project query"
              maxLength={160}
              style={{ flex: 1 }}
              value={q}
              onChange={(e) => {
                ask(e.target.value);
                show(null);
              }}
            />
            <button disabled={busy} className="primary">
              Search project
            </button>
          </form>
          <div className="bar">
            {[
              "Find HTTP 500 responses",
              "Which endpoints return JSON?",
              "Compare assessments",
              "Show recurring findings",
              "Unassessed endpoints",
            ].map((x) => (
              <button
                key={x}
                onClick={() => {
                  ask(x);
                  show(null);
                }}
              >
                {x}
              </button>
            ))}
          </div>
          <p>
            Allowlisted queries · First 50 matches · Up to 500 generated
            findings and 50 assessments
          </p>
          {result && (
            <>
              <h2>
                {result.operation} {result.filter} · {result.total} matches ·{" "}
                {result.elapsed} ms
              </h2>
              {result.items.map((x: any) => (
                <details key={x.id}>
                  <summary>
                    {x.endpoint || (x.host ? x.host + x.path : x.id)} ·{" "}
                    {x.status || x.state}
                  </summary>
                  <pre>{JSON.stringify(x, null, 2)}</pre>
                </details>
              ))}
            </>
          )}
        </section>
      )}
    </div>
  );
}
