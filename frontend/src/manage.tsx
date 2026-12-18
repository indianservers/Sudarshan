import { production } from "./mode";
import React, { useState } from "react";
import {
  FolderKanban,
  Plus,
  ArrowRight,
  ShieldCheck,
  Download,
  Trash2,
  Play,
  Square,
  Settings,
} from "lucide-react";
import { useApp, names, api, pref, date, toast } from "./core";
import { Mark } from "./main";
const labBlank = {
  host: "127.0.0.1",
  scheme: "http",
  port: 8877,
  path: "/",
  exclude: "",
  state: "Approved",
  starts: null,
  reference: "",
  contact: "",
  expires: null,
  notes: "",
};
export function Lab() {
  const { d, p, act, refresh, go } = useApp(),
    [sample, set] = useState("products");
  return (
    <div className="bar">
      <button
        className={d.running ? "" : "primary"}
        onClick={() =>
          act(d.running ? "Stop" : "Start").catch((e: Error) =>
            toast(e.message),
          )
        }
      >
        {d.running ? <Square /> : <Play />}
        {d.running ? "Stop lab" : "Start lab"}
      </button>
      <select value={sample} onChange={(e) => set(e.target.value)}>
        {"products xml html redirect error cookies auth delay large echo"
          .split(" ")
          .map((x) => (
            <option key={x}>{x}</option>
          ))}
      </select>
      <button
        disabled={!d.running}
        onClick={async () => {
          await api(p.id + "/lab/" + sample, {});
          await refresh();
          toast("Observed /" + sample);
          if (sample === "echo") go(7);
        }}
      >
        Run fixture
      </button>
    </div>
  );
}
export default function Manage() {
  const {
    page,
    p,
    d,
    go,
    save,
    projects,
    openProject,
    client,
    dark,
    toggle,
    exportFile,
    act,
  } = useApp();
  const blank = production
    ? { ...labBlank, host: "", port: 443, scheme: "https", state: "Pending" }
    : labBlank;
  const [q, search] = useState(""),
    [draft, edit] = useState<any>(p),
    [step, next] = useState(0),
    [rule, setRule] = useState<any>(blank),
    [index, setIndex] = useState(-1),
    [from, since] = useState(""),
    [category, choose] = useState("");
  const [wrap, W] = pref("wrap", true),
    [font, F] = pref("font", 13),
    [limit, L] = pref("limit", 100);
  const logs = d.logs.filter(
    (x: any) =>
      date(x.t) >= from &&
      x.msg.toLowerCase().includes(q.toLowerCase()) &&
      x.msg.startsWith(category),
  );
  const matches = projects.filter((x: any) =>
    x.name.toLowerCase().includes(q.toLowerCase()),
  );
  const authorize = async () => {
    let rules = [...p.rules];
    for (const scheme of ["http", "ws"])
      if (
        !rules.some(
          (x) =>
            x.host === blank.host && x.port === 8877 && x.scheme === scheme,
        )
      )
        rules.push({ ...blank, scheme });
    await save({ ...p, rules });
    next(2);
  };
  return (
    <>
      <div className="heading">
        <h1>{names[page]}</h1>
        <div className="spacer" />
        {[1, 11].includes(page) && (
          <>
            <label className="control">
              Import configuration
              <input
                hidden
                type="file"
                accept=".json"
                onChange={async (e) => {
                  let file = e.target.files?.[0];
                  if (!file || file.size > 65536)
                    return toast("Choose a JSON file under 64 KB");
                  try {
                    let obj = JSON.parse(await file.text());
                    await save(
                      {
                        ...obj,
                        rules: obj.rules.map((x: any) => ({
                          ...x,
                          state: "Pending",
                        })),
                      },
                      true,
                    );
                  } catch {
                    toast("Invalid project configuration");
                  }
                }}
              />
            </label>
            <button
              className="primary"
              onClick={() => {
                if (page === 11) go(1);
                else
                  edit({
                    name: "",
                    rules: [],
                    environment: production ? "Staging" : "Local",
                  });
              }}
            >
              <Plus />
              {page === 11 ? "Manage projects" : "New project"}
            </button>
          </>
        )}
      </div>
      {page === 10 && production && (
        <section className="wizard">
          <Mark />
          <h1>Production · limited capabilities</h1>
          <p>
            Create a project, record approved origins, then open HTTP Inspector
            to add authorized observations. Assessments review stored data.
            Browser proxying, active replay, WebSocket capture and lab workflows
            are unavailable.
          </p>
          <button onClick={() => go(1)}>Projects</button>
          <button onClick={() => go(2)}>Target scope</button>
          <button className="primary" onClick={() => go(3)}>
            HTTP Inspector
          </button>
        </section>
      )}
      {page === 10 && !production && (
        <section className="wizard">
          <Mark />
          <h1>
            {
              [
                "Welcome to SUDARSHANA",
                "Authorize local fixtures",
                "Observe a request",
              ][step]
            }
          </h1>
          <p>
            Step {step + 1} of 3 · {p.name}
          </p>
          {
            [
              <>
                <h2>Precision. Intelligence. Protection.</h2>
                <p>
                  Explore the synthetic demo or create a project. The lab runs
                  inside this application. No system proxy or trusted
                  certificate changes are made.
                </p>
                <button className="primary" onClick={() => next(1)}>
                  Set up local lab <ArrowRight />
                </button>
                <button onClick={() => go(11)}>Select project</button>
              </>,
              <>
                <p>
                  Approve HTTP and WebSocket paths under / for the bundled lab
                  at 127.0.0.1:8877. This is a fixture identifier. No network
                  listener is started there. Existing exclusions remain in
                  effect.
                </p>
                <button onClick={authorize} className="primary">
                  Approve lab scope
                </button>
                <button onClick={() => go(2)}>Review rules</button>
              </>,
              <>
                <Lab />
                <p>
                  Start the lab and run a fixture. Select echo for a WebSocket
                  exchange.
                </p>
                <button onClick={() => go(3)}>Open HTTP Inspector</button>
              </>,
            ][step]
          }
          <hr />
          <p>
            Observe two local HTTPS sites with a temporary lab certificate.{" "}
            <button onClick={() => go(30)}>HTTPS Lab</button>
          </p>
        </section>
      )}
      {page === 11 && (
        <>
          <input
            placeholder="Find a project"
            onChange={(e) => search(e.target.value)}
          />
          <div className="cards">
            {matches.map((x: any) => (
              <section key={x.id}>
                <FolderKanban />
                <h2>{x.name}</h2>
                <p>
                  {x.organization} · {x.demo ? "Synthetic demo" : x.environment}
                </p>
                <p>
                  {x.archived ? "Archived" : "Active"} · {x.rules.length} scope
                  rules
                </p>
                <button onClick={() => openProject(x.id)}>
                  Open project <ArrowRight />
                </button>
              </section>
            ))}
          </div>
        </>
      )}
      {page === 1 && (
        <div className="columns">
          <section>
            <input
              placeholder="Search projects"
              onChange={(e) => search(e.target.value)}
            />
            {matches.map((x: any) => (
              <button
                className={"wide " + (x.id === draft.id ? "chosen" : "")}
                key={x.id}
                onClick={() => {
                  if (x.id === p.id) edit(p);
                  else {
                    openProject(x.id, 1);
                  }
                }}
              >
                <FolderKanban />
                {x.name}
                {x.archived ? " · Archived" : ""}
              </button>
            ))}
          </section>
          <section>
            <h2>{draft.id ? "Project details" : "Create project"}</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await save(draft, !draft.id);
              }}
            >
              <div className="fields">
                {[
                  "name",
                  "organization",
                  "environment",
                  "description",
                  "purpose",
                  "notes",
                  "tags",
                ].map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      required={k === "name"}
                      maxLength={k === "name" ? 80 : 2000}
                      value={draft[k] || ""}
                      onChange={(e) => edit({ ...draft, [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={!!draft.archived}
                  onChange={(e) =>
                    edit({ ...draft, archived: e.target.checked })
                  }
                />{" "}
                Archived
              </label>
              {!production && (
                <p>Saving project changes stops lab observation.</p>
              )}
              <button className="primary">Save project</button>
            </form>
            {draft.id && (
              <>
                <hr />
                <p>
                  Created {date(p.created)} · Updated {date(p.updated)} UTC
                </p>
                <div className="bar">
                  <button
                    onClick={() =>
                      edit({ ...p, id: null, name: p.name + " copy" })
                    }
                  >
                    Duplicate configuration
                  </button>
                  <button
                    onClick={() =>
                      exportFile("project.json", {
                        ...JSON.parse(p.config),
                        name: p.name,
                      })
                    }
                  >
                    Export configuration
                  </button>
                  <button
                    className="danger"
                    onClick={async () => {
                      if (confirm("Delete this project and all its traffic?")) {
                        await api(p.id, undefined, "DELETE");
                        client.removeQueries({ queryKey: [p.id] });
                        await client.invalidateQueries({
                          queryKey: ["projects"],
                        });
                      }
                    }}
                  >
                    <Trash2 />
                    Delete
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {page === 2 && (
        <>
          <section>
            <h2>
              Authorized targets
              <button onClick={() => go(10)}>
                Setup <ArrowRight />
              </button>
            </h2>
            <p>
              Record authorization before reviewing observations. Scope alone
              does not initiate connections. Dates use UTC and include both
              boundary days. Production approval requires an authorization
              reference, responsible contact and expiry. Use Excluded to deny an
              overlapping approval.
            </p>
            <table>
              <thead>
                <tr>
                  {[
                    "Origin",
                    "Allowed prefix",
                    "Excluded prefix",
                    "Expires",
                    "Status",
                    "",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.rules.map((x: any, i: number) => (
                  <tr key={i}>
                    <td>
                      {x.scheme}://{x.host}:{x.port}
                    </td>
                    <td>{x.path}</td>
                    <td>{x.exclude || "—"}</td>
                    <td>{x.expires || "Never"}</td>
                    <td>
                      <span className="badge">
                        {x.state !== "Approved"
                          ? x.state
                          : production &&
                              (!x.contact?.trim() ||
                                !x.reference?.trim() ||
                                !x.expires)
                            ? "Reapprove"
                            : x.expires &&
                                x.expires <
                                  new Date().toISOString().slice(0, 10)
                              ? "Expired"
                              : x.starts &&
                                  x.starts >
                                    new Date().toISOString().slice(0, 10)
                                ? "Scheduled"
                                : x.state}
                      </span>
                    </td>
                    <td>
                      <button
                        onClick={() => {
                          setRule({ ...blank, ...x });
                          setIndex(i);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        title="Remove rule"
                        onClick={() => {
                          if (confirm("Remove scope rule?"))
                            save({
                              ...p,
                              rules: p.rules.filter(
                                (_: any, j: number) => i !== j,
                              ),
                            });
                        }}
                      >
                        <Trash2 />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section>
            <h2>{index < 0 ? "Add rule" : "Edit rule"}</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                let rules = [...p.rules];
                if (
                  production &&
                  rules.some(
                    (r, i) =>
                      i !== index &&
                      r.state === "Approved" &&
                      (!r.reference?.trim() ||
                        !r.contact?.trim() ||
                        !r.expires),
                  )
                ) {
                  if (
                    !confirm(
                      "Other approvals need updated documentation. Mark those rules Pending before saving this change?",
                    )
                  )
                    return;
                  rules = rules.map((r) =>
                    r.state === "Approved" &&
                    (!r.reference?.trim() || !r.contact?.trim() || !r.expires)
                      ? { ...r, state: "Pending" }
                      : r,
                  );
                }
                rules[index < 0 ? rules.length : index] = rule;
                await save({ ...p, rules });
                setRule(blank);
                setIndex(-1);
              }}
            >
              <div className="fields">
                {Object.keys(blank).map((k) => {
                  let opts =
                    k === "scheme"
                      ? ["http", "https", "ws", "wss"]
                      : k === "state"
                        ? ["Approved", "Pending", "Excluded"]
                        : null;
                  return (
                    <label key={k}>
                      {k}
                      {opts ? (
                        <select
                          value={rule[k]}
                          onChange={(e) =>
                            setRule({ ...rule, [k]: e.target.value })
                          }
                        >
                          {opts.map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          required={
                            production &&
                            rule.state === "Approved" &&
                            ["contact", "reference", "expires"].includes(k)
                          }
                          min={
                            k === "expires"
                              ? rule.starts || undefined
                              : undefined
                          }
                          type={
                            k === "expires" || k === "starts"
                              ? "date"
                              : k === "port"
                                ? "number"
                                : "text"
                          }
                          value={rule[k] ?? ""}
                          onChange={(e) =>
                            setRule({
                              ...rule,
                              [k]:
                                (k === "expires" || k === "starts") &&
                                !e.target.value
                                  ? null
                                  : e.target.value,
                            })
                          }
                        />
                      )}
                    </label>
                  );
                })}
              </div>
              <button className="primary">
                <ShieldCheck />
                Save rule
              </button>
            </form>
          </section>
        </>
      )}
      {page === 8 && (
        <section>
          <div className="bar">
            <input
              placeholder="Search activity"
              onChange={(e) => search(e.target.value)}
            />
            <input type="date" onChange={(e) => since(e.target.value)} />
            <select onChange={(e) => choose(e.target.value)}>
              <option value="">All categories</option>
              {Array.from(
                new Set<string>(d.logs.map((x: any) => x.msg.split(" ")[0])),
              ).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <button onClick={() => exportFile("audit.json", logs)}>
              <Download />
              Export JSON
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th>Time (UTC)</th>
                <th>Event</th>
                <th>Project</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((x: any) => (
                <tr key={x.id}>
                  <td>{date(x.t)}</td>
                  <td>{x.msg}</td>
                  <td>{p.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {page === 9 && (
        <div className="split">
          <section>
            <h2>Appearance & editor</h2>
            {[
              [
                "Theme",
                dark ? "Dark" : "Light",
                ["Light", "Dark"],
                (x: string) => toggle(x === "Dark"),
              ],
              ["Editor font size", font, [12, 13, 14, 16, 18], F],
              [
                "Word wrap",
                wrap ? "On" : "Off",
                ["On", "Off"],
                (x: string) => W(x === "On"),
              ],
              ["Rows per page", limit, [25, 50, 100, 250], L],
            ].map(([label, v, opts, fn]: any) => (
              <div className="event" key={label}>
                {label}
                <div className="spacer" />
                <select
                  value={v}
                  onChange={(e) => {
                    fn(
                      typeof v === "number" ? +e.target.value : e.target.value,
                    );
                    act("Settings");
                  }}
                >
                  {opts.map((x: any) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </div>
            ))}
          </section>
          <section>
            <h2>Local inspection</h2>
            <p>Management service · {location.host}</p>
            <p>
              Review records before export. Store only authorized, non-sensitive
              observations.
            </p>
            <label>
              Keep records{" "}
              <select
                value={d.retention}
                onChange={async (e) => {
                  const days = Number(e.target.value);
                  if (
                    days &&
                    !confirm(
                      "Permanently delete records older than " +
                        days +
                        " days?",
                    )
                  )
                    return;
                  await api(p.id + "/retention?days=" + days, {});
                  await client.invalidateQueries({ queryKey: [p.id] });
                }}
              >
                {[0, 1, 7, 30, 90, 365].map((x) => (
                  <option key={x} value={x}>
                    {x ? x + " days" : "Until deleted"}
                  </option>
                ))}
              </select>
            </label>
            <hr />
            <button onClick={() => go(10)}>Setup wizard</button>
            <button onClick={() => go(2)}>Manage scope</button>
          </section>
          <section>
            <h2>About SUDARSHANA</h2>Indian Servers Pvt. Ltd. · v1.0.0 preview
            <p>FastAPI · SQLite · React · Monaco · ECharts</p>
            <p>
              Ctrl K opens search. Drag tabs to reorder. Right-click a tab’s
              close icon to pin it.
            </p>
          </section>
          <section>
            <h2>Workspace preferences</h2>
            <p>
              Assign shortcuts, save tab layouts and transfer display settings.
            </p>
            <button onClick={() => go(103)}>Customize workspace</button>
          </section>
        </div>
      )}
    </>
  );
}
