import React, { lazy, useState, Suspense } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Layers,
  Activity,
  ClipboardCheck,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";
import { useApp, Context, names, api, notice, toast, download } from "./core";
import { configure, mode } from "./mode";
import "./enterprise5.css";
import { localDay } from "./remediation";
const Reports = lazy(() => import("./Reports5")),
  Ops = lazy(() => import("./Ops5")),
  Release = lazy(() => import("./Release5"));
const groups = [
  [72, 73, 74, 75, 76, 77],
  [78, 79],
  [80, 81],
  [82, 83, 84, 85],
  [86, 87],
  [88, 89],
  [90],
  [91, 92, 93, 94],
  [95, 96],
  [97, 98, 99],
];
function Login() {
  const [error, set] = useState("");
  return (
    <form
      className="eLogin"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          sessionStorage.keyToken = (
            await api(
              "v1/login",
              Object.fromEntries(new FormData(e.currentTarget)),
            )
          ).token;
          location.reload();
        } catch {
          set("Sign-in failed. Check your credentials or try again later.");
        }
      }}
    >
      <ShieldCheck size={34} />
      <h2>SUDARSHANA</h2>
      <p>
        Sign in with a local organization account. This replaces the session in
        this tab.
      </p>
      <label>
        Account
        <input name="login" required autoComplete="username" />
      </label>
      <label>
        Password
        <input
          name="password"
          required
          type="password"
          autoComplete="current-password"
        />
      </label>
      <button className="primary">Sign in</button>
      <small role="alert">{error}</small>
    </form>
  );
}
export function Member5() {
  const [pid, pick] = useState(""),
    [page, go] = useState(74),
    msg = notice((x) => x.message);
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const x = await api("v1/me");
      configure(x.mode);
      return x;
    },
    enabled: !!sessionStorage.keyToken,
    retry: false,
    refetchInterval: 30000,
  });
  const list = useQuery({
    queryKey: ["v1", "projects"],
    queryFn: () => api("v1/projects"),
    enabled: !!me.data,
    retry: false,
    refetchInterval: 15000,
  });
  const p = list.data?.find((x: any) => x.id === pid) || list.data?.[0];
  if (!sessionStorage.keyToken || me.error || list.error)
    return (
      <div className="e5 eMember">
        <Login />
      </div>
    );
  if (!me.data) return <p>Opening workspace…</p>;
  return (
    <div className="eMember">
      <div className="bar">
        <strong>SUDARSHANA · {mode.toUpperCase()}</strong>
        {me.data.user.login} · {me.data.user.role}
        <select
          aria-label="Member project"
          value={p?.id || ""}
          onChange={(e) => pick(e.target.value)}
        >
          {list.data?.map((x: any) => (
            <option value={x.id} key={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        {[74, 78, 79, 95].map((n) => (
          <button key={n} onClick={() => go(n)}>
            {names[n]}
          </button>
        ))}
        <button
          onClick={async () => {
            try {
              await api("v1/logout", {});
            } finally {
              sessionStorage.removeItem("keyToken");
              location.reload();
            }
          }}
        >
          Sign out
        </button>
      </div>
      {msg && <p role="status">{msg}</p>}
      {p ? (
        <Context.Provider value={{ p, page, go, member: me.data }}>
          <Suspense fallback="Opening…">
            <Enterprise key={p.id + page} />
          </Suspense>
        </Context.Provider>
      ) : (
        <p>No projects assigned.</p>
      )}
    </div>
  );
}
export default function Enterprise() {
  const { page, go, member, p } = useApp();
  const tabs = member ? [] : groups.find((a) => a.includes(page)) || [];
  return (
    <>
      <div className="eTabs">
        {tabs.length > 1 &&
          tabs.map((n) => (
            <button key={n} aria-pressed={page === n} onClick={() => go(n)}>
              {names[n]}
            </button>
          ))}
      </div>
      {[80, 81, 86, 88, 89].includes(page) ? (
        <Reports />
      ) : [82, 83, 84, 85, 90, 95, 96].includes(page) ? (
        <Ops />
      ) : page >= 91 && page <= 94 ? (
        <Release />
      ) : (
        <Desk key={page + p.id} />
      )}
    </>
  );
}
function Desk() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const { p, page, member, go } = useApp(),
    client = useQueryClient();
  const [filter, set] = useState(""),
    [taskState, setTaskState] = useState("Open"),
    [q, search] = useState(""),
    [offset, skip] = useState(0),
    [selected, pick] = useState(""),
    [secret, show] = useState(""),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  const useData = (path: string, enabled = true) =>
    useQuery({
      queryKey: ["v1", path],
      queryFn: () => api("v1/" + path),
      enabled,
      retry: false,
      refetchInterval: 15000,
    });
  const list = useData("projects"),
    admin = useData("admin", !member && [76, 77, 87].includes(page)),
    cases = useData(
      "projects/" +
        p.id +
        "/findings?offset=" +
        offset +
        "&q=" +
        encodeURIComponent(q),
      page === 78 || page === 79,
    );
  const data = list.data || [],
    a = admin.data,
    c = cases.data,
    items = c?.items || [],
    item = items.find((x: any) => x.id === selected) || items[0],
    current = data.find((x: any) => x.id === p.id),
    orgs = [
      ...new Set<string>(data.map((x: any) => x.organization).filter(Boolean)),
    ],
    allowed = member?.permissions || ["assign", "comment", "review"];
  async function save(path: string, body: any = {}, method = "POST") {
    lock(true);
    fail("");
    try {
      const x = await api("v1/" + path, body, method);
      if (x.token) show(x.token);
      await client.invalidateQueries({ queryKey: ["v1"] });
      toast("Changes saved");
      return true;
    } catch {
      fail(
        "Could not save. Check permissions, duplicate names and dates, then refresh and retry.",
      );
      return false;
    } finally {
      lock(false);
    }
  }
  function form(path: string, extra: any = {}) {
    return async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const el = e.currentTarget;
      const values = Object.fromEntries(new FormData(el));
      if (!values.due) delete values.due;
      if (await save(path, { ...values, ...extra })) {
        el.reset();
        setTaskState("Open");
      }
    };
  }
  const fields = (labels: string[]) =>
    labels.map((k) => (
      <label key={k}>
        {k[0].toUpperCase() + k.slice(1)}
        <input
          required
          name={k}
          type={k === "password" ? "password" : "text"}
          minLength={k === "password" ? 12 : 1}
          maxLength={128}
        />
      </label>
    ));
  return (
    <div className="e5">
      <div className="bar">
        <h1>{names[page]}</h1>
        <div className="spacer" />
        <small>
          {current?.organization || "Local operator"} / {p.name}
        </small>
      </div>
      {(error || list.error || admin.error || cases.error) && (
        <p role="alert">
          {error || "Records unavailable. Refresh or sign in again."}
        </p>
      )}
      {page === 72 && <Login />}
      {page === 73 && (
        <section>
          <h2>Organization directory</h2>
          {orgs.map((o) => (
            <button
              key={o}
              onClick={() => {
                sessionStorage.org5 = o;
                go(74);
              }}
            >
              {o} · {data.filter((x: any) => x.organization === o).length}{" "}
              projects <ArrowUpRight />
            </button>
          ))}
          <button onClick={() => go(75)}>Link project</button>
        </section>
      )}
      {page === 74 && list.data && <Dashboard data={data} orgs={orgs} />}
      {page === 75 && (
        <div className="ePair">
          <section>
            <h2>Project directory</h2>
            {data.map((x: any) => (
              <div className="eRow" key={x.id}>
                <strong>{x.name}</strong>
                <span>
                  {x.organization || "Unassigned"} / {x.unit} / {x.workspace}
                </span>
                {x.space && (
                  <button
                    onClick={() =>
                      save("archive/" + x.space + "?archived=" + !x.archived)
                    }
                  >
                    {x.archived ? "Restore" : "Archive"} workspace
                  </button>
                )}
              </div>
            ))}
          </section>
          <section>
            <h2>Link {p.name}</h2>
            {current?.space ? (
              <p>This project already belongs to {current.workspace}.</p>
            ) : (
              <form onSubmit={form("spaces", { p: p.id })}>
                {fields(["org", "unit", "workspace", "brand"])}
                <p>
                  All active members of the organization will see this project.
                  Linking is permanent. Reuse exact names to join existing
                  workspaces.
                </p>
                <button className="primary" disabled={busy}>
                  Link project
                </button>
              </form>
            )}
          </section>
        </div>
      )}
      {page === 76 && a && (
        <div className="ePair">
          <section>
            <h2>Local accounts</h2>
            {a.members.map((x: any) => (
              <div key={x.id} className="eRow">
                <b>
                  {x.login} · {x.team}
                </b>
                {a.orgs.find((o: any) => o.id === x.org)?.name}
                <select
                  aria-label={"Role for " + x.login}
                  value={x.role}
                  onChange={(e) =>
                    save("access", {
                      role: e.target.value,
                      id: x.id,
                      active: !!x.active,
                    })
                  }
                >
                  {Object.keys(a.roles).map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
                <button
                  onClick={() =>
                    save("access", {
                      role: x.role,
                      id: x.id,
                      active: !x.active,
                    })
                  }
                >
                  {x.active ? "Disable" : "Enable"}
                </button>
              </div>
            ))}
            <p>Role changes end active sessions.</p>
            <button onClick={() => go(72)}>Member sign-in</button>
          </section>
          <section>
            <h2>New member</h2>
            {a.orgs.length ? (
              <form onSubmit={form("members")}>
                <label>
                  Organization
                  <select name="org">
                    {a.orgs.map((o: any) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </label>
                {fields(["team", "login", "password"])}
                <small>Use 12 or more characters.</small>
                <label>
                  Role
                  <select name="role" defaultValue="Read-only User">
                    {Object.keys(a.roles).map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <button disabled={busy} className="primary">
                  Create member
                </button>
              </form>
            ) : (
              <button onClick={() => go(75)}>Link a project first</button>
            )}
          </section>
        </div>
      )}
      {page === 77 && a && (
        <section>
          <h2>Effective member permissions</h2>
          <p>
            Everyone can read scoped findings and take lessons. The launcher
            operator manages the directory, exports and system settings.
          </p>
          {Object.entries(a.roles).map(([r, perms]: any) => (
            <div key={r} className="eRow">
              <b>{r}</b>
              {perms.join(" · ") || "Read only"}
            </div>
          ))}
          <button onClick={() => go(76)}>Edit assignments</button>
        </section>
      )}
      {c && (
        <>
          <div className="bar">
            <input
              placeholder="Filter rule or severity"
              aria-label="Filter rule or severity"
              maxLength={100}
              value={q}
              onChange={(e) => {
                search(e.target.value);
                skip(0);
              }}
            />
            <span role="status">
              {c.total
                ? `${offset + 1}–${offset + items.length} of ${c.total} findings`
                : "0 findings"}
            </span>
            <button disabled={!offset} onClick={() => skip(offset - 50)}>
              Previous
            </button>
            <button
              disabled={offset + 50 >= c.total}
              onClick={() => skip(offset + 50)}
            >
              Next
            </button>
          </div>
          {page === 79 ? (
            <div className="eBoard">
              {["Open", "In progress", "Review", "Risk accepted", "Closed"].map(
                (s) => (
                  <section key={s}>
                    <h3>{s}</h3>
                    {items
                      .filter((x: any) => (x.task.state || "Open") === s)
                      .map((x: any) => (
                        <button
                          key={x.id}
                          onClick={() => {
                            setTaskState("Open");
                            pick(x.id);
                          }}
                        >
                          <small>
                            {x.severity} · {x.rule}
                          </small>
                          <strong>{x.title}</strong>
                          {x.task.due}
                        </button>
                      ))}
                  </section>
                ),
              )}
            </div>
          ) : null}
          <div className="ePair">
            <section>
              <h2>{page === 79 ? "Selected task" : "Findings"}</h2>
              {!item && <p>No matching evidence in scope.</p>}
              {(page === 79
                ? items.filter((x: any) => x.id === item.id)
                : items
              ).map((x: any) => (
                <button
                  className="eChoice"
                  aria-pressed={x.id === item.id}
                  key={x.id}
                  onClick={() => {
                    setTaskState("Open");
                    pick(x.id);
                  }}
                >
                  {x.title}
                  <small>
                    {x.severity} · {x.task.state || "Open"}
                  </small>
                </button>
              ))}
            </section>
            {item && (
              <section>
                <h2>{item.title}</h2>
                <p>
                  {item.synthetic ? "Lab · " : ""}
                  {item.rule} · {item.status} · Evidence {String(item.evidence)}
                </p>
                <p>
                  {c.members.find((m: any) => m.id === item.task.owner)
                    ?.login || "Unassigned"}{" "}
                  · {item.task.due || "No due date"}
                </p>
                {allowed.length > 0 && (
                  <form
                    key={item.id + item.version}
                    onSubmit={form("projects/" + p.id + "/cases", {
                      finding: item.id,
                      version: item.version,
                    })}
                  >
                    <label>
                      Action
                      <select
                        name="action"
                        value={filter || "comment"}
                        onChange={(e) => {
                          setTaskState("Open");
                          set(e.target.value);
                        }}
                      >
                        {allowed.map((x: string) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                    {filter === "assign" && (
                      <label>
                        Owner
                        <select required name="owner">
                          {c.members.map((x: any) => (
                            <option key={x.id} value={x.id}>
                              {x.login}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {filter === "review" && (
                      <label>
                        Task status
                        <select
                          name="state"
                          value={taskState}
                          onChange={(e) => setTaskState(e.target.value)}
                        >
                          {[
                            "Open",
                            "In progress",
                            "Review",
                            "Risk accepted",
                            "Closed",
                          ].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    {["assign", "review"].includes(filter) && (
                      <label>
                        Due date{" "}
                        {filter === "assign"
                          ? "(required)"
                          : taskState === "Risk accepted"
                            ? "(future date required)"
                            : "(optional)"}
                        <input
                          required={
                            filter === "assign" || taskState === "Risk accepted"
                          }
                          min={
                            filter === "review" && taskState === "Risk accepted"
                              ? localDay(tomorrow)
                              : undefined
                          }
                          type="date"
                          name="due"
                        />
                      </label>
                    )}
                    <label>
                      Review note
                      <textarea required name="note" maxLength={1500} />
                    </label>
                    <button className="primary" disabled={busy}>
                      Record action
                    </button>
                  </form>
                )}
                {item.events.map((x: any, i: number) => (
                  <div className="eEvent" key={i}>
                    <small>
                      {x.author} · {x.action} ·{" "}
                      {new Date(x.t * 1000).toLocaleString()}
                    </small>
                    <p>{x.note}</p>
                  </div>
                ))}
              </section>
            )}
          </div>
        </>
      )}
      {page === 87 && a && (
        <div className="ePair">
          <section>
            <h2>Project read access</h2>
            <p>GET /api/v1/projects</p>
            <code>GET /api/v1/projects/{p.id}/findings</code>
            <p>
              Bearer authentication · 120 requests per minute · 100 rows per
              page
            </p>
            <button
              onClick={async () =>
                download("openapi.json", await api("v1/openapi.json"))
              }
            >
              Download OpenAPI
            </button>
            {a.keys
              .filter((x: any) => x.p === p.id)
              .map((x: any) => (
                <div className="eRow" key={x.id}>
                  {x.name} · expires{" "}
                  {new Date(x.expires * 1000).toLocaleDateString()}
                  <button
                    onClick={() =>
                      save("keys", { name: x.name, p: p.id, replace: x.id })
                    }
                  >
                    Rotate · 30 days
                  </button>
                  <button
                    onClick={() => {
                      show("");
                      save("keys/" + x.id, undefined, "DELETE");
                    }}
                  >
                    Revoke
                  </button>
                </div>
              ))}
          </section>
          <section>
            <h2>Issue a key</h2>
            <form onSubmit={form("keys", { p: p.id })}>
              {fields(["name"])}
              <label>
                Days
                <input
                  min="1"
                  max="90"
                  defaultValue="30"
                  name="days"
                  type="number"
                />
              </label>
              <button disabled={busy}>Issue key</button>
            </form>
            {secret && (
              <label>
                Copy now. This value is shown once.
                <input
                  readOnly
                  value={secret}
                  onFocus={(e) => e.target.select()}
                />
                <button onClick={() => show("")}>Hide</button>
              </label>
            )}
          </section>
        </div>
      )}
      {page === 97 && (
        <section>
          <h2>Display and governance</h2>
          <button
            onClick={() => {
              document.body.classList.toggle("contrast5");
              localStorage.contrast5 = String(
                document.body.classList.contains("contrast5"),
              );
            }}
          >
            Toggle high contrast
          </button>
          {[75, 77, 90, 92, 93].map((n) => (
            <button key={n} onClick={() => go(n)}>
              {names[n]}
            </button>
          ))}
        </section>
      )}
      {page === 98 && (
        <section>
          <ShieldCheck />
          <h2>SUDARSHANA · 1.0.0 preview</h2>
          <p>Indian Servers Pvt. Ltd. · {mode} · Local installation</p>
          <p>
            Single-machine preview. Enterprise hosting, federated identity and
            remote workers remain unavailable.
          </p>
          <button onClick={() => go(93)}>System diagnostics</button>
        </section>
      )}
      {page === 99 && (
        <section>
          <h2>Configure this installation</h2>
          <p>
            Follow these steps for {p.name}. Review permissions before adding
            members.
          </p>
          {[75, 76, 77, 92, 93].map((n, i) => (
            <div className="eRow" key={n}>
              0{i + 1} · {names[n]}
              <button onClick={() => go(n)}>
                Open <ArrowUpRight />
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
function Dashboard({ data, orgs }: any) {
  const { member, go } = useApp(),
    [org, select] = useState(
      !member && orgs.includes(sessionStorage.org5) ? sessionStorage.org5 : "",
    );
  const all = data.filter((x: any) => !org || x.organization === org);
  const sum = (f: any) => all.reduce((n: number, x: any) => n + f(x), 0);
  const total = sum((x: any) => x.total),
    levels = ["Critical", "High", "Medium", "Low", "Informational"];
  const days = Array.from({ length: 14 }, (_, i) =>
      new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10),
    ),
    counts = days.map((d) => sum((x: any) => x.days[d] || 0));
  return (
    <>
      <div className="bar">
        <select
          aria-label="Organization filter"
          value={org}
          onChange={(e) => {
            select(e.target.value);
            sessionStorage.org5 = e.target.value;
          }}
        >
          <option value="">All organizations</option>
          {orgs.map((x: string) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <div className="spacer" />
        {!member && (
          <button className="primary" onClick={() => go(75)}>
            Manage workspaces
          </button>
        )}
      </div>
      <div className="eStats">
        {[
          ["Projects", all.length, Building2],
          ["Traffic records", sum((x: any) => x.traffic), Activity],
          ["Scoped findings", total, Layers],
          [
            "Closed tasks",
            sum((x: any) => x.states.Closed || 0),
            ClipboardCheck,
          ],
        ].map(([name, value, Icon]: any) => (
          <section key={name}>
            <Icon />
            {name}
            <strong>{value.toLocaleString()}</strong>
          </section>
        ))}
      </div>
      <div className="ePair">
        <section>
          <h2>Finding activity</h2>
          <small>Last 14 days · record timestamps in UTC</small>
          <div className="eGraph">
            {counts.map((n, i) => (
              <div
                key={i}
                title={days[i] + " · " + n}
                style={{ height: (n / Math.max(1, ...counts)) * 85 + "%" }}
              >
                {n > 0 && <small>{n}</small>}
              </div>
            ))}
          </div>
          <div className="bar">
            {days[0]}
            <div className="spacer" />
            {days[13]}
          </div>
        </section>
        <section>
          <h2>Severity distribution</h2>
          {levels.map((s, i) => {
            const n = sum((x: any) => x.severity[s] || 0);
            return (
              <div key={s} className="eLevel">
                {s}
                <div>
                  <div
                    style={{
                      width: (100 * n) / Math.max(1, total) + "%",
                      background: [
                        "#c83350",
                        "#ef7646",
                        "#f0ae24",
                        "#179c86",
                        "#4581e9",
                        "#6d63d7",
                      ][i],
                    }}
                  />
                </div>
                {n}
              </div>
            );
          })}
        </section>
      </div>
      <section>
        <h2>Workspace coverage</h2>
        {all.map((x: any) => (
          <div className="eRow" key={x.id}>
            <strong>{x.name}</strong>
            <span>
              {x.workspace || "Unassigned"} {x.archived ? "· Archived" : ""}
            </span>
            <span>{x.traffic} records</span>
            <b>{x.total} findings</b>
          </div>
        ))}
      </section>
    </>
  );
}
