import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Play,
  Pause,
  Square,
  Save,
  ChevronUp,
  Trash2,
  Plus,
  ArrowRight,
} from "lucide-react";
import { api, useApp, date, toast, names, download } from "./core";
import "./jobs.css";

const ops = [
  "Load request",
  "Set value",
  "Send",
  "Assert status",
  "Check JSON",
  "Compare",
  "Uppercase",
  "Record observation",
  "Save evidence",
  "Approval",
  "Stop",
];
const demo = [0, 1, 50, 100, 101, null, "", "東京", true, "2026-02-30"];
type Step = { op: string; value?: any; expected?: number };
const validate = (value: any): Step => ({
  op: "Validate",
  value,
  expected: Number.isInteger(value) && value >= 1 && value <= 100 ? 200 : 422,
});
const seed: Step[] = [
  { op: "Set value", value: 42 },
  { op: "Send", expected: 200 },
  { op: "Assert status", expected: 200 },
  { op: "Check JSON" },
];
function parse(s: string) {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}
function bars(values: number[], suffix: string) {
  const buckets = new Map<number, number>();
  values.forEach((v) => buckets.set(v, (buckets.get(v) || 0) + 1));
  return Array.from(buckets.entries())
    .sort(([a], [b]) => a - b)
    .map(([v, n]) => (
      <div className="jobbar" key={v}>
        <span>
          {v}
          {suffix}
        </span>
        <progress max={values.length} value={n} />
        {n}
      </div>
    ));
}
export default function Jobs() {
  const { page, p, docs, store, remove, go, send, bridge } = useApp();
  const flow = page >= 27,
    key = flow ? "workflow" : "plan",
    kind = flow ? "Workflow" : "Astra",
    base = flow ? 27 : 15,
    editing = page === base;
  const plans = docs.filter((x: any) => x.kind === key),
    requests = docs.filter((x: any) => x.kind === "request");
  const selectionKey = "job:" + p.id + ":" + kind;
  const selected = sessionStorage.getItem(selectionKey);
  const [, redraw] = useState(0);
  function pick(id: string) {
    sessionStorage.setItem(selectionKey, id);
    redraw((n) => n + 1);
  }
  const [title, rename] = useState(
      flow ? "Response checks" : "Quantity boundaries",
    ),
    [steps, set] = useState<Step[]>(flow ? seed : demo.map(validate)),
    [rate, speed] = useState(2),
    [timeout, seconds] = useState(4),
    [stop, halt] = useState(false),
    [input, enter] = useState(""),
    [busy, wait] = useState(false);
  const query = useQuery<any[]>({
    queryKey: ["joblist", p.id],
    queryFn: () => api(p.id + "/jobs"),
    refetchInterval: (q) =>
      q.state.data?.some((x: any) =>
        ["Pending", "Running", "Paused"].includes(x.state),
      )
        ? 600
        : 3000,
  });
  const runs = query.data?.filter((j: any) => j.kind === kind) || [],
    job = runs.find((j: any) => j.id === selected) || runs[0],
    results: any[] = job?.results || [],
    sent = results.filter((r) => r.ms != null),
    ok = results.filter((r) => r.passed).length;
  function patch(i: number, newStep: any) {
    set(steps.map((s, j) => (i === j ? { ...s, ...newStep } : s)));
  }
  function values(data: any[]) {
    if (!Array.isArray(data) || !data.length || data.length > 50)
      return toast("Choose 1–50 synthetic values");
    const raw = data.map((x) => (x && typeof x === "object" ? x.value : x));
    if (
      raw.some(
        (x) =>
          x === undefined ||
          (x !== null && typeof x === "object") ||
          String(x).length > 256,
      )
    )
      return toast("Use primitive values up to 256 characters");
    set(raw.map(validate));
  }
  const active = job && ["Running", "Paused", "Pending"].includes(job.state);
  const config = { kind, steps, rate, timeout, stop };
  const warning = steps.some(
    (s) =>
      s.expected !== undefined &&
      (!Number.isInteger(s.expected) || s.expected < 100 || s.expected > 599),
  )
    ? "Choose a status from 100 through 599."
    : steps.some(
          (s) =>
            (s.value !== null && typeof s.value === "object") ||
            String(s.value).length > 256,
        )
      ? "Use primitive inputs up to 256 characters."
      : steps.length === 0
        ? "Add a step."
        : steps.some((s, i) =>
              s.op === "Load request" &&
              !requests.find((x: any) => x.id === s.value)
                ? true
                : [
                    "Assert status",
                    "Compare",
                    "Check JSON",
                    "Save evidence",
                    "Record observation",
                  ].includes(s.op) &&
                  steps.slice(0, i).filter((x) => x.op === "Send").length <
                    (s.op === "Compare" ? 2 : 1),
            )
          ? "Choose an existing saved request and place response checks after Send."
          : !Number.isInteger(rate) ||
              !Number.isInteger(timeout) ||
              rate < 1 ||
              rate > 4 ||
              timeout < 1 ||
              timeout > 10
            ? "Check execution limits."
            : "";
  async function start() {
    if (
      !confirm(
        "Approve this run of " +
          steps.length +
          " steps against the bundled lab, including any state-changing requests?",
      )
    )
      return;
    wait(true);
    try {
      pick(await api(p.id + "/jobs", { ...config, approved: true }));
      await query.refetch();
      go(base + 1);
    } catch {
      toast("Run unavailable. Check limits and active jobs.");
    } finally {
      wait(false);
    }
  }
  async function control(action: string) {
    try {
      await api(p.id + "/jobs/" + job.id + "/" + action, {});
      await query.refetch();
    } catch {
      toast("This run cannot be changed.");
    }
  }
  return (
    <div className="jobs">
      <div className="heading">
        <h1>{names[page]}</h1>
        <span className="badge">Synthetic lab</span>
        <div className="spacer" />
        {(flow
          ? ["Designer", "Monitor"]
          : ["Configure", "Results", "Analytics"]
        ).map((s, i) => (
          <button
            key={i}
            className={page === base + i ? "chosen" : ""}
            onClick={() => go(base + i)}
          >
            {s}
          </button>
        ))}
      </div>
      {editing ? (
        <>
          <section className="bar">
            <input
              aria-label="Plan name"
              value={title}
              onChange={(e) => rename(e.target.value)}
              maxLength={64}
            />
            <select
              value=""
              aria-label="Load plan"
              onChange={(e) => {
                let doc = plans.find((v: any) => v.id === e.target.value);
                if (!doc) return;
                if (
                  !Array.isArray(doc.data?.steps) ||
                  !doc.data.steps.every(
                    (s: any) =>
                      (s &&
                        (flow ? ops.includes(s.op) : s.op === "Validate") &&
                        typeof s.value !== "object") ||
                      (s?.op === "Validate" && s.value === null),
                  )
                )
                  return toast("Invalid plan");
                rename(doc.title);
                set(doc.data.steps);
                speed(doc.data.rate);
                seconds(doc.data.timeout);
                halt(doc.data.stop);
              }}
            >
              <option value="">Saved plans ({plans.length})</option>
              {plans.map((v: any) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
            <button
              disabled={!title.trim() || !!warning}
              onClick={() => store(key, title, config)}
            >
              <Save />
              Save copy
            </button>
            <div className="spacer" />
            <button
              className="primary"
              disabled={!!warning || busy}
              onClick={start}
            >
              <Play />
              Start {flow ? "workflow" : "test"}
            </button>
          </section>
          <div className="columns">
            <section>
              <h2>{flow ? "Available blocks" : "Test configuration"}</h2>
              {flow ? (
                ops.map((op) => (
                  <button
                    className="wide"
                    key={op}
                    disabled={steps.length >= 20}
                    onClick={() =>
                      set([
                        ...steps,
                        {
                          op,
                          expected: 200,
                          value:
                            op === "Load request" ? requests[0]?.id || "" : 1,
                        },
                      ])
                    }
                  >
                    <Plus />
                    {op}
                  </button>
                ))
              ) : (
                <>
                  <span className="tag post">POST</span> <code>/validate</code>
                  <p>
                    JSON field <code>value</code> accepts integers 1–100. Other
                    inputs should return 422. This lab never contacts the source
                    host.
                  </p>
                  {bridge?.path && (
                    <button
                      className="wide"
                      onClick={() => values([bridge.path])}
                    >
                      Use source path as input
                    </button>
                  )}
                  <h2>Synthetic values</h2>
                  <textarea
                    aria-label="Synthetic values"
                    placeholder="One value per line or JSON array"
                    value={input}
                    onChange={(e) => enter(e.target.value)}
                  />
                  <div className="bar">
                    <button
                      onClick={() =>
                        values(
                          input.trim().startsWith("[")
                            ? parse(input)
                            : input.split(/\r?\n/).map(parse),
                        )
                      }
                    >
                      Preview
                    </button>
                    <button onClick={() => values([...demo, "x".repeat(256)])}>
                      Boundaries
                    </button>
                  </div>
                  <p>Import one-column CSV or JSON. Use fictional data only.</p>
                  <input
                    type="file"
                    accept=".json,.csv"
                    onChange={async (e) => {
                      let file = e.target.files?.[0];
                      if (!file || file.size > 16384)
                        return toast("Use up to 16 KB");
                      let raw = await file.text();
                      values(
                        file.name.endsWith(".json")
                          ? parse(raw)
                          : raw
                              .trim()
                              .split(/\r?\n/)
                              .filter((x, i) => i || x !== "value")
                              .map(parse),
                      );
                    }}
                  />
                </>
              )}
              <hr />
              <h2>Execution limits</h2>
              <label>
                Requests / sec{" "}
                <input
                  type="number"
                  min={1}
                  max={4}
                  value={rate}
                  onChange={(e) => speed(+e.target.value)}
                />
              </label>
              <label>
                Timeout (sec){" "}
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={timeout}
                  onChange={(e) => seconds(+e.target.value)}
                />
              </label>
              <label>
                Stop on mismatch{" "}
                <input
                  type="checkbox"
                  checked={stop}
                  onChange={(e) => halt(e.target.checked)}
                />
              </label>
            </section>
            <section>
              <h2>
                {flow ? "Execution sequence" : "Test cases"}{" "}
                <span className="badge">
                  {steps.length} / {flow ? 20 : 50}
                </span>
              </h2>
              <p>
                {flow
                  ? "Send uses the loaded request or the default /validate template. Set value and Uppercase affect the default template. Approval pauses until resumed. Compare checks body equality."
                  : "Review inputs and expected HTTP status before running. Text values are masked in stored results."}
              </p>
              {warning && <p className="danger">{warning}</p>}
              {steps.map((s, i) => (
                <div key={i} className="event">
                  <span className="badge">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {s.op}
                  {s.op === "Load request" ? (
                    <select
                      value={s.value}
                      onChange={(e) => patch(i, { value: e.target.value })}
                    >
                      <option value="">Select request</option>
                      {requests.map((x: any) => (
                        <option key={x.id} value={x.id}>
                          {x.title}
                        </option>
                      ))}
                    </select>
                  ) : (
                    ["Set value", "Validate"].includes(s.op) && (
                      <input
                        aria-label={"Input " + i}
                        key={JSON.stringify(s.value)}
                        maxLength={256}
                        defaultValue={JSON.stringify(s.value)}
                        onBlur={(e) =>
                          patch(i, { value: parse(e.target.value) })
                        }
                      />
                    )
                  )}
                  <div className="spacer" />
                  {["Send", "Assert status", "Validate"].includes(s.op) && (
                    <>
                      Expected{" "}
                      <input
                        aria-label="Expected status"
                        type="number"
                        value={s.expected}
                        onChange={(e) =>
                          patch(i, { expected: +e.target.value })
                        }
                      />
                    </>
                  )}
                  {flow && (
                    <button
                      title="Move up"
                      disabled={!i}
                      onClick={() => {
                        let a = [...steps];
                        a.splice(i, 1);
                        a.splice(i - 1, 0, s);
                        set(a);
                      }}
                    >
                      <ChevronUp />
                    </button>
                  )}
                  <button
                    title="Remove step"
                    onClick={() => set(steps.filter((_, n) => n !== i))}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              {!flow && (
                <button
                  disabled={steps.length >= 50}
                  onClick={() => set([...steps, validate("")])}
                >
                  <Plus />
                  Add case
                </button>
              )}
            </section>
          </div>
        </>
      ) : !job ? (
        <section>
          <h2>No runs in this project</h2>
          <button onClick={() => go(base)}>
            Configure run <ArrowRight />
          </button>
        </section>
      ) : (
        <>
          <section>
            <div className="bar">
              <select
                aria-label="Run history"
                value={job.id}
                onChange={(e) => pick(e.target.value)}
              >
                {runs.map((x: any) => (
                  <option key={x.id} value={x.id}>
                    {date(x.t)} UTC · {x.id.slice(0, 8)}
                  </option>
                ))}
              </select>
              <span className="badge">{job.state}</span>
              {results.length} / {job.total}
              <div className="spacer" />
              {active && (
                <>
                  <button
                    onClick={() =>
                      control(job.state === "Paused" ? "resume" : "pause")
                    }
                  >
                    {job.state === "Paused" ? (
                      <>
                        <Play />
                        Resume
                      </>
                    ) : (
                      <>
                        <Pause />
                        Pause
                      </>
                    )}
                  </button>
                  <button onClick={() => control("cancel")}>
                    <Square />
                    Cancel
                  </button>
                </>
              )}
              <button onClick={() => download("results.json", job)}>
                Export
              </button>
            </div>
            <progress value={results.length} max={job.total} />
            <p>
              {job.state === "Failed"
                ? "Run stopped. Check target approval, request settings and time limits."
                : job.state === "Paused"
                  ? "Review the next step before resuming."
                  : ok +
                    " matched · " +
                    (results.length - ok) +
                    " unexpected. Differences require review."}
            </p>
          </section>
          {page === 17 ? (
            <div className="split">
              {[
                ["Status codes", "status", ""],
                ["Latency", "ms", " ms"],
                ["Response size", "size", " B"],
                ["Validation rate", "passed", ""],
              ].map(([title, k, unit]) => (
                <section key={k}>
                  <h2>{title}</h2>
                  {k === "passed" ? (
                    <h1>
                      {sent.length
                        ? Math.round((ok / sent.length) * 100) + "%"
                        : "—"}
                    </h1>
                  ) : (
                    bars(
                      sent.map((r) => r[k]),
                      unit,
                    )
                  )}
                </section>
              ))}
            </div>
          ) : (
            <section>
              <h2>Execution timeline</h2>
              <table>
                <thead>
                  <tr>
                    {[
                      "#",
                      "Step",
                      "Input",
                      "Expected",
                      "Status",
                      "Size",
                      "Time",
                      "Result",
                      "Evidence",
                    ].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {results.map((r, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td>{r.op}</td>
                      <td>{JSON.stringify(r.input)}</td>
                      <td>{r.status ? r.expected : "—"}</td>
                      <td>{r.status}</td>
                      <td>{r.size != null ? r.size + " B" : ""}</td>
                      <td>{r.ms != null ? r.ms + " ms" : ""}</td>
                      <td>
                        <span className={"tag " + (r.passed ? "t2" : "t4")}>
                          {r.passed ? "Pass" : "Review"}
                        </span>
                      </td>
                      <td>
                        <button
                          onClick={() =>
                            send(24, {
                              text: JSON.stringify(
                                { run: job.id, step: i + 1, ...r },
                                null,
                                2,
                              ),
                            })
                          }
                        >
                          {r.evidence?.slice(0, 8) || "Collect"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </div>
  );
}
