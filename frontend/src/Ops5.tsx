import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, names, useApp, toast, date, download } from "./core";
import "./ops5.css";

export default function Ops5() {
  const { page, p } = useApp();
  return <Workspace key={p.id + ":" + page} />;
}
function Workspace() {
  const { page, p, go } = useApp(),
    base = p.id + "/ops5";
  const {
    data: d,
    refetch,
    isError,
  } = useQuery({
    queryKey: [p.id, "ops5", page],
    queryFn: () => api(base + (page === 95 ? "/academy" : "")),
    refetchInterval: page === 95 ? false : 4000,
    retry: false,
  });
  const [due, setDue] = useState(() =>
    new Date(Date.now() + 300000).toISOString().slice(0, 16),
  );
  const [limit, cap] = useState(10),
    [profile, choose] = useState("Headers"),
    [preview, show] = useState<any>(null),
    [filter, search] = useState(""),
    [unread, only] = useState(false),
    [lesson, open] = useState(0),
    [choice, select] = useState(-1),
    [feedback, say] = useState(""),
    [busy, lock] = useState(false);
  async function submit(body: any, path = "") {
    lock(true);
    try {
      const result = await api(base + path, body);
      if (path === "/schedule") {
        if (!body.approved) {
          show(result);
          return;
        }
        go(82);
      }
      if (path === "/quiz")
        say(
          result
            ? "Correct. Lesson completed."
            : "Review the note and try again.",
        );
      else toast("Saved");
      await refetch();
    } catch {
      if (path === "/schedule") {
        show(null);
        toast("Check scope, traffic, capacity and the UTC start time.");
      }
    } finally {
      lock(false);
    }
  }
  function act(action: string, id = "", text = action) {
    return (
      <button
        key={action}
        disabled={busy}
        onClick={() => submit({ action, id })}
      >
        {text}
      </button>
    );
  }
  const w = d?.worker,
    plan = { due: Date.parse(due + "Z") / 1000, limit, profile };
  const matches = (x: any) =>
    JSON.stringify(x).toLowerCase().includes(filter.toLowerCase());
  const events = d?.events?.filter(
    (e: any) => matches(e) && (!unread || !e.seen),
  );
  const item = d?.lessons?.[lesson];
  return (
    <section className="ops5">
      <h1>{names[page]}</h1>
      {isError ? (
        <p role="alert">Workspace unavailable. Check project access.</p>
      ) : !d ? (
        <p>Loading…</p>
      ) : (
        <>
          {page >= 82 && page <= 85 && (
            <div className="bar">
              <span className="badge">
                Local worker · {w?.state || "Unregistered"}
              </span>
              {Object.entries(d.services ?? {}).map(
                ([name, record]: [string, any]) => (
                  <span
                    key={name}
                    title={
                      record.lastSuccess
                        ? "Last success UTC " + date(record.lastSuccess)
                        : "No successful cycle yet"
                    }
                  >
                    {name} · {record.state}
                    {record.error
                      ? " (" +
                        record.error +
                        ", " +
                        record.failures +
                        " failures)"
                      : ""}
                  </span>
                ),
              )}
              {[82, 83, 84, 85]
                .filter((x) => x !== page)
                .map((x) => (
                  <button key={x} onClick={() => go(x)}>
                    {names[x]}
                  </button>
                ))}
            </div>
          )}
          {page === 82 && (
            <>
              <div className="bar">
                <h2>Upcoming reviews and history</h2>
                <input
                  type="search"
                  placeholder="Filter reviews"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
              </div>
              {!d.schedules.some(matches) && (
                <article>
                  No matching reviews. Register a worker and approve a schedule
                  to start.
                </article>
              )}
              {d.schedules
                .filter(matches)
                .sort((a: any, b: any) => a.due - b.due)
                .map((s: any) => (
                  <article key={s.id}>
                    <div className="bar">
                      <strong>{date(s.due)} UTC</strong>
                      <span className="badge">{s.state}</span>
                      {s.profile} · up to {s.cap} records
                      {s.state === "Pending" && act("Pause", s.id)}
                      {s.state === "Paused" && act("Resume", s.id)}
                      {["Paused", "Pending", "Running"].includes(s.state) &&
                        act("Cancel", s.id)}
                    </div>
                    {s.reason}
                    {s.job && <p>Chakra review · {s.job}</p>}
                  </article>
                ))}
            </>
          )}
          {page === 83 && (
            <article>
              <h2>One-time review of stored traffic</h2>
              <p>
                Choose a time within 90 days, at least three minutes from other
                reviews. Changes to scope, selected records or worker invalidate
                approval. No requests leave this device.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit(
                    {
                      ...plan,
                      ...(preview
                        ? { approved: true, token: preview.token }
                        : {}),
                    },
                    "/schedule",
                  );
                }}
              >
                <fieldset disabled={busy || !!preview}>
                  <label>
                    Start in UTC
                    <input
                      type="datetime-local"
                      required
                      value={due}
                      onChange={(e) => setDue(e.target.value)}
                    />
                  </label>
                  <label>
                    Profile
                    <select
                      value={profile}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {["Headers", "Cookies", "All built-ins"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Record limit
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={limit}
                      required
                      onChange={(e) => cap(+e.target.value)}
                    />
                  </label>
                </fieldset>
                {preview && (
                  <>
                    <h3>Review these records before approval</h3>
                    {preview.targets.map((r: any, i: number) => (
                      <p key={i}>
                        {r.method} {r.scheme}://{r.host}
                        {r.path}
                      </p>
                    ))}
                    <button type="button" onClick={() => show(null)}>
                      Edit
                    </button>
                  </>
                )}
                {w?.state !== "Online" && (
                  <p>Register or resume a local worker to continue.</p>
                )}
                <button
                  className="primary"
                  disabled={busy || w?.state !== "Online"}
                >
                  {preview ? "Approve schedule" : "Preview schedule"}
                </button>
              </form>
            </article>
          )}
          {(page === 84 || page === 85) && (
            <article>
              <h2>Local review engine</h2>
              <p>
                One concurrent review per project. Registration expires when
                this service stops. Draining blocks new starts. Revocation
                expires approvals and cancels active scheduled reviews.
              </p>
              {w && (
                <>
                  <strong>{w.id}</strong>
                  <p>
                    Registered {date(w.t)} UTC · Last heartbeat{" "}
                    {date(w.heartbeat)} UTC
                  </p>
                </>
              )}
              <div className="bar">
                {!w || ["Offline", "Revoked"].includes(w.state) ? (
                  act("Register", "", "Register worker")
                ) : (
                  <>
                    {act(w.state === "Online" ? "Drain" : "Resume worker")}
                    {act("Revoke")}
                  </>
                )}
              </div>
              {page === 85 && (
                <>
                  <h3>Service resources</h3>
                  <p>
                    Host CPU · {d.cpu}% &nbsp; Process memory · {d.memory} MiB
                  </p>
                  <h3>Scheduled assignments</h3>
                  {d.schedules
                    .filter((s: any) => s.job)
                    .map((s: any) => (
                      <p key={s.id}>
                        {date(s.due)} UTC · {s.job} · {s.state}
                      </p>
                    ))}
                  {!d.schedules.some((s: any) => s.job) &&
                    "No assignments yet."}
                </>
              )}
            </article>
          )}
          {page === 90 && (
            <>
              <div className="bar">
                <input
                  aria-label="Search notifications"
                  placeholder="Search latest 100 events"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
                <label>
                  <input
                    type="checkbox"
                    checked={unread}
                    onChange={(e) => only(e.target.checked)}
                  />{" "}
                  Unread only
                </label>
                {act("Test", "", "Test notification")}
              </div>
              <p role="status">
                {!d.events.length
                  ? "No notifications yet. Use Test notification to check delivery."
                  : !events.length
                    ? "No matching notifications."
                    : events.length +
                      " of " +
                      d.events.length +
                      " notifications shown"}
              </p>
              {(filter || unread) && (
                <button
                  type="button"
                  onClick={() => {
                    search("");
                    only(false);
                  }}
                >
                  Clear notification filters
                </button>
              )}
              {events.map((e: any) => (
                <article
                  key={e.id}
                  className="bar"
                  aria-label={"Notification from " + date(e.t) + " UTC"}
                >
                  <span>{date(e.t)} UTC</span>
                  <strong>{e.msg}</strong>
                  {e.seen ? "Read" : act("Read", e.id, "Mark read")}
                </article>
              ))}
            </>
          )}
          {page === 95 && (
            <>
              <div className="bar">
                <strong>
                  {d.passed.length} of {d.lessons.length} completed
                </strong>
                <progress max={d.lessons.length} value={d.passed.length} />
              </div>
              <div className="course">
                <div>
                  {d.lessons.map((l: any, i: number) => (
                    <button
                      key={i}
                      className={lesson === i ? "primary" : ""}
                      disabled={busy}
                      onClick={() => {
                        open(i);
                        select(-1);
                        say("");
                      }}
                    >
                      {d.passed.includes(i) ? "✓" : i + 1} · {l[0]}
                    </button>
                  ))}
                </div>
                <article>
                  <h2>{item[0]}</h2>
                  <p>{item[1]}</p>
                  {lesson === 3 && <CookieLab />}
                  <h3>{item[2]}</h3>
                  {item[3].map((v: string, i: number) => (
                    <label key={i}>
                      <input
                        type="radio"
                        name="answer"
                        checked={choice === i}
                        onChange={() => {
                          select(i);
                          say("");
                        }}
                      />
                      {v}
                    </label>
                  ))}
                  <button
                    className="primary"
                    disabled={busy || choice < 0}
                    onClick={() => submit({ lesson, choice }, "/quiz")}
                  >
                    Submit answer
                  </button>
                  <p role="status">{feedback}</p>
                </article>
              </div>
            </>
          )}
          {page === 96 && (
            <>
              <div className="bar">
                <h2>Project learners</h2>
                <button
                  disabled={!d.progress.length}
                  onClick={() => download("learning.json", d.progress)}
                >
                  Export progress
                </button>
              </div>
              {!d.progress.length && <p>No attempts recorded.</p>}
              {d.progress.map((x: any) => (
                <article key={x.member}>
                  <strong>{x.member}</strong>
                  <p>
                    {x.attempts} attempts · Last active {date(x.latest)} UTC
                  </p>
                  <progress value={x.completed} max={12} /> {x.completed} / 12
                  passed
                </article>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}

function CookieLab() {
  const [flags, change] = useState<string[]>([]);
  const options = ["Secure", "HttpOnly", "SameSite=Lax"];
  return (
    <details>
      <summary>Practice · Configure a fictional session</summary>
      <p>
        For this exercise, protect a first-party session from script access and
        insecure transport. Limit cross-site transmission with a Lax policy.
      </p>
      <code>
        Set-Cookie: lesson=example; Path=/{flags.map((f) => "; " + f)}
      </code>
      {options.map((f) => (
        <label key={f}>
          <input
            type="checkbox"
            checked={flags.includes(f)}
            onChange={(e) =>
              change(
                e.target.checked ? [...flags, f] : flags.filter((x) => x !== f),
              )
            }
          />
          {f}
        </label>
      ))}
      <p role="status">
        {flags.length === 3
          ? "Exercise complete. No real cookie was set."
          : "Still required · " +
            options.filter((x) => !flags.includes(x)).join(", ")}
      </p>
      <button onClick={() => change([])}>Reset exercise</button>
    </details>
  );
}
