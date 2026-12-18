import { reviewPage } from "./reviewPage";
import { activity, reviewBatch } from "./issueLogic8";
import { useState, useEffect, useMemo } from "react";
import {
  Download,
  Save,
  ArrowRight,
  X,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useApp, api, date, download, names, toast, pref } from "./core";
import "./triage.css";
import { redactExport } from "./privacy";
import {
  deadline,
  localDay,
  matchesQueue,
  queues,
  summaryCsv,
} from "./remediation";

const levels = ["Critical", "High", "Medium", "Low", "Informational"];
const colors = ["#d43b61", "#fb7659", "#e9a02a", "#0ab995", "#5581ee"];
const statuses = [
  "Needs Review",
  "Confirmed",
  "False Positive",
  "Resolved",
  "Retest Required",
  "Observation",
];
const fields = [
  "Title",
  "Severity",
  "Confidence",
  "Category",
  "Endpoint",
  "Status",
  "Assigned",
  "Due",
  "Count",
  "First seen",
  "Last seen",
  "ID",
];
const empty = { q: "", severity: "", status: "", confidence: "", owner: "" };
function initial(x: any) {
  return {
    reviewer: x.reviewer || "",
    notes: x.notes || "",
    status: x.status || "Needs Review",
    confidence: x.confidence || "Requires review",
    tags: x.tags || "",
    severity: x.severity || "Unrated",
    links: x.links || [],
    due: x.due || "",
    reason: "",
  };
}
function Finding({ x, close }: any) {
  const { docs, review, merge, findings, p, go, select, send, assessments } =
    useApp();
  const [draft, change] = useState<any>(() => initial(x)),
    [dest, target] = useState(""),
    [busy, set] = useState(false);
  const evidence = docs.filter((d: any) => d.kind === "evidence");
  const history = x.history || [];
  const candidates = findings.filter(
    (a: any) => a.id !== x.id && a.rule === x.rule && !a.mergedInto,
  );
  const source = history.filter(
    (h: any) =>
      h.transaction &&
      assessments.some((a: any) => a.id === h.run && a.source === "Traffic"),
  );
  const field = (k: string) => ({
    value: draft[k],
    onChange: (e: any) => change({ ...draft, [k]: e.target.value }),
  });
  async function save(status = draft.status) {
    if (
      !draft.reason.trim() &&
      ((status === "Confirmed" && x.status !== status) ||
        draft.severity !== x.severity)
    )
      return toast("Explain your classification in Decision reason.");
    set(true);
    try {
      await review(x.id, { ...draft, status });
      change({ ...draft, status, reason: "" });
      toast("Review saved");
    } catch {
      toast("Unable to save. Check the fields and evidence links.");
    } finally {
      set(false);
    }
  }
  const transaction = (id: string) => api(p.id + "/assess/transaction/" + id);
  const changed = history.filter((h: any) => h.evidence);
  return (
    <>
      <section>
        <div className="bar">
          <span className="badge">{x.id.slice(0, 8)}</span>
          <span className="tri-pill">
            <i style={{ background: colors[levels.indexOf(x.severity)] }} />
            {x.severity}
          </span>
          <b>{x.status}</b>
          {x.synthetic && <span className="badge">Synthetic lab</span>}
          {!x.synthetic && x.provenance && (
            <span className="badge">{x.provenance}</span>
          )}
        </div>
        <h2>{x.title}</h2>
        <p>
          {x.method} {x.endpoint} · {x.category} · {x.rule}
        </p>
        <strong>Review context</strong>
        <p>{x.description}</p>
        <strong>Observed evidence</strong>
        <p>{x.text}</p>
        <p>
          {x.confidence} · {x.count} occurrence(s). Severity reflects the rule
          or reviewer decision. No CVSS score calculated.
        </p>
        <strong>Recommended action</strong>
        <p>{x.remediation}</p>
        {source.length > 0 && (
          <button
            onClick={async () => {
              try {
                const row = await transaction(source[0].transaction);
                go(6);
                select(row);
              } catch {
                toast("Transaction no longer available");
              }
            }}
          >
            Open source transaction
          </button>
        )}
        {source.length > 1 && (
          <button
            onClick={async () => {
              try {
                const a = await transaction(
                    source[source.length - 1].transaction,
                  ),
                  b = await transaction(source[0].transaction);
                send(19, { left: a.body, right: b.body });
              } catch {
                toast("Transaction no longer available");
              }
            }}
          >
            Compare first and latest responses
          </button>
        )}
        <h2>Review timeline</h2>
        <div className="tri-timeline">
          {history.map((h: any, i: number) => (
            <div key={i}>
              <b>
                {h.event} · {h.status}
              </b>
              <p>
                {date(h.t)} UTC · {h.severity}
              </p>
              <p>{h.reason || h.evidence}</p>
            </div>
          ))}
        </div>
        {changed.length > 1 && (
          <button
            onClick={() =>
              send(19, {
                left: changed[changed.length - 1].evidence,
                right: changed[0].evidence,
              })
            }
          >
            Compare evidence
          </button>
        )}
      </section>
      <section>
        <h2>Classification & remediation</h2>
        <div className="tri-form">
          {Object.entries({
            status: statuses,
            severity: [...levels, "Unrated"],
            confidence: Array.from(
              new Set(
                [
                  x.confidence,
                  "Confirmed",
                  "High confidence",
                  "Medium confidence",
                  "Low confidence",
                  "Requires review",
                ].filter(Boolean),
              ),
            ),
          }).map(([k, options]) => (
            <label key={k}>
              {k[0].toUpperCase() + k.slice(1)}
              <select
                aria-label={k[0].toUpperCase() + k.slice(1)}
                {...field(k)}
              >
                {options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            Reviewer
            <input maxLength={80} {...field("reviewer")} />
          </label>
          <label>
            Due date
            <input type="date" {...field("due")} />
          </label>
          <label>
            Tags
            <input maxLength={1000} {...field("tags")} />
          </label>
          <label className="tri-wide">
            Reviewer notes
            <textarea rows={3} maxLength={1000} {...field("notes")} />
          </label>
          <label className="tri-wide">
            Decision reason
            <input
              maxLength={1000}
              placeholder="Required for confirmation or severity changes"
              {...field("reason")}
            />
          </label>
        </div>
        <details>
          <summary>Linked evidence · {draft.links.length}</summary>
          <div className="tri-ev">
            {evidence.map((e: any) => (
              <label key={e.id}>
                <input
                  type="checkbox"
                  checked={draft.links.includes(e.id)}
                  onChange={(a) =>
                    change({
                      ...draft,
                      links: a.target.checked
                        ? [...draft.links, e.id]
                        : draft.links.filter((i: string) => e.id !== i),
                    })
                  }
                />
                {e.title} · {e.id.slice(0, 8)}
              </label>
            ))}
          </div>
        </details>
        <div className="bar">
          <button className="primary" disabled={busy} onClick={() => save()}>
            <Save />
            Save review
          </button>
          <button disabled={busy} onClick={() => save("Retest Required")}>
            Request retest
          </button>
        </div>
        <p>
          Retest requests update the review queue. A new assessment still
          requires approval.
        </p>
        {candidates.length > 0 && (
          <details>
            <summary>Review potential duplicates · {candidates.length}</summary>
            <p>Same rule only. Verify endpoint and evidence before merging.</p>
            <select
              aria-label="Merge destination"
              value={dest}
              onChange={(e) => target(e.target.value)}
            >
              <option value="">Destination</option>
              {candidates.map((a: any) => (
                <option key={a.id} value={a.id}>
                  {a.id.slice(0, 8)} · {a.method} {a.host}
                  {a.path}
                </option>
              ))}
            </select>
            <button
              disabled={!dest || busy}
              onClick={async () => {
                if (confirm("Merge this finding into the selected record?")) {
                  await merge(x.id, dest);
                  close();
                }
              }}
            >
              Merge
            </button>
          </details>
        )}
      </section>
    </>
  );
}

function ActivityPanel({ rows, open }: any) {
  const [event, filter] = useState(""),
    [limit, more] = useState(50);
  const all = activity(rows),
    items = all.filter((x) => !event || x.event === event);
  return (
    <details>
      <summary>Finding activity · {items.length} events</summary>
      <p>
        The export includes decision reasons. Automatic redaction can miss
        sensitive details. Review the file before sharing.
      </p>
      <div className="bar">
        <select
          aria-label="Activity type"
          value={event}
          onChange={(e) => {
            filter(e.target.value);
            more(50);
          }}
        >
          <option value="">All event types</option>
          {Array.from(
            new Set<string>(all.map((x) => x.event).filter(Boolean)),
          ).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button
          disabled={!items.length}
          onClick={() =>
            download(
              "finding-activity.json",
              items.map((item) =>
                Object.fromEntries(
                  Object.entries(item).map(([key, value]) => [
                    key,
                    key !== "id" && typeof value === "string"
                      ? redactExport(value)
                      : value,
                  ]),
                ),
              ),
            )
          }
        >
          Export activity
        </button>
      </div>
      <div
        className="tri-timeline"
        style={{ maxHeight: 300, overflow: "auto" }}
      >
        {items.slice(0, limit).map((h, i) => (
          <div key={i}>
            <button onClick={() => open(h.id)}>
              {h.title} · {h.id.slice(0, 8)}
            </button>
            <p>
              {date(h.t)} UTC · {h.event} · {h.severity} · {h.status}
            </p>
            {h.reason && <p>{h.reason}</p>}
          </div>
        ))}
        {items.length > limit && (
          <button onClick={() => more(limit + 50)}>Show more events</button>
        )}
      </div>
    </details>
  );
}
export default function Triage() {
  const { page, findings, p, send, bridge, go, review } = useApp();
  const [id, open] = useState(""),
    [filter, F] = useState<any>(empty),
    [selected, S] = useState<string[]>([]),
    [tag, put] = useState(""),
    [saved, save] = pref("triage-" + p.id, null),
    [cols, setCols] = pref("tri-cols-" + p.id, fields.slice(0, 8)),
    [pending, setPending] = useState(false);
  const x =
    findings.find((f: any) => f.id === (page === 46 ? bridge?.finding : id)) ||
    (page === 46 && !bridge?.finding ? findings[0] : null);
  const rem = page === 48;
  const [today, setToday] = useState(() => localDay());
  useEffect(() => {
    if (!rem) return;
    const refresh = () => setToday(localDay());
    refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [rem]);
  const rank = (level: string) =>
    levels.includes(level) ? levels.indexOf(level) : levels.length;
  const query = filter.q.toLowerCase();
  const filtered = useMemo(() => findings
    .filter(
      (a: any) =>
        !a.mergedInto &&
        (!rem || !["False Positive", "Resolved"].includes(a.status)) &&
        (!filter.status || a.status === filter.status) &&
        (!filter.severity || a.severity === filter.severity) &&
        (!filter.confidence || a.confidence === filter.confidence) &&
        (!filter.owner || a.reviewer === filter.owner) &&
        (!query || [
          a.id,
          a.endpoint,
          a.method,
          a.category,
          a.title,
          a.text,
          a.notes,
          a.tags,
          a.reviewer,
          a.remediation,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query)),
    )
    .sort(
      (a: any, b: any) =>
        rank(a.severity) - rank(b.severity) ||
        (a.due || "9999").localeCompare(b.due || "9999"),
    ), [findings, filter, rem, query]);
  const rows =
    rem && filter.queue
      ? filtered.filter((row: any) => matchesQueue(row, filter.queue, today))
      : filtered;
  const selectedIds = useMemo(() => new Set(selected), [selected]);
  const seen = rows.filter((a: any) => selectedIds.has(a.id));
  const [number, jump] = useState(1);
  const [size, resize] = useState(100);
  useEffect(() => jump(1), [filter, size, p.id, page]);
  const slice = reviewPage<any>(rows, number, size);
  const close = () => (page === 46 ? go(45) : open(""));
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape" && id) open("");
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [id]);

  const blank = { status: "", reviewer: "", reason: "", due: "" };
  const [edit, update] = useState(blank),
    [message, report] = useState("");
  async function batch() {
    const jobs = reviewBatch(seen, edit);
    if (!jobs.length)
      return toast("Enter a decision reason and change at least one field.");
    if (
      !confirm(
        "Apply " +
          [edit.status, edit.reviewer, edit.due].filter(Boolean).join(" · ") +
          " to " +
          jobs.length +
          " findings? Updates are saved individually.",
      )
    )
      return;
    setPending(true);
    let count = 0;
    try {
      for (const job of jobs) {
        report("Updating " + (count + 1) + " of " + jobs.length);
        await review(job.id, job.patch);
        count++;
      }
      update(blank);
      report("Updated " + count + " findings");
    } catch {
      report(
        "Interrupted after " +
          count +
          " successful updates. Refresh and check the timeline before retrying.",
      );
    } finally {
      S((old) =>
        old.filter((id) => !jobs.slice(0, count).some((x) => x.id === id)),
      );
      setPending(false);
    }
  }
  async function bulk() {
    setPending(true);
    const completed = new Set<string>();
    try {
      for (const a of seen) {
        const tags = (a.tags || "").split(",").map((s: string) => s.trim());
        if (tags.includes(tag.trim())) {
          completed.add(a.id);
          continue;
        }
        await review(a.id, {
          ...initial(a),
          reason: "Bulk tag update",
          tags: [a.tags, tag.trim()].filter(Boolean).join(", "),
        });
        completed.add(a.id);
      }
      put("");
      report("Tag applied to " + completed.size + " selected records");
      toast("Tags updated");
    } catch {
      report(
        completed.size +
          " of " +
          seen.length +
          " records have the tag. Check remaining selections before retrying.",
      );
      toast("Tag update interrupted");
    } finally {
      S((old) => old.filter((key) => !completed.has(key)));
      setPending(false);
    }
  }
  return (
    <div className="triage">
      <div className="heading">
        <h1>{names[page]}</h1>
        <span className="badge">
          {page === 46 ? x?.status : rows.length + " records"}
        </span>
        <div className="spacer" />
        <button onClick={() => go(rem || page === 46 ? 45 : 48)}>
          {rem || page === 46 ? "Vulnerability Center" : "Remediation Center"}{" "}
          <ArrowRight />
        </button>
        {page !== 46 && (
          <button
            onClick={() =>
              download(
                "finding-index.json",
                rows.map(
                  ({
                    id,
                    rule,
                    status,
                    severity,
                    confidence,
                    first,
                    last,
                    count,
                  }: any) => ({
                    id,
                    rule,
                    status,
                    severity,
                    confidence,
                    first,
                    last,
                    count,
                  }),
                ),
              )
            }
          >
            <Download />
            Export index
          </button>
        )}
      </div>
      {page === 46 ? (
        x ? (
          <div className="tri-details">
            <Finding key={x.id} x={x} close={close} />
          </div>
        ) : (
          <section>Select an observation in Vulnerability Center.</section>
        )
      ) : (
        <>
          <div className="tri-count">
            {levels.map((level, i) => {
              const n = rows.filter((a: any) => a.severity === level).length;
              return (
                <button
                  key={level}
                  className={filter.severity === level ? "chosen" : ""}
                  onClick={() =>
                    F({
                      ...filter,
                      severity: level === filter.severity ? "" : level,
                    })
                  }
                >
                  {level}
                  <strong>{n}</strong>
                  <span className="tri-row">
                    <i
                      style={{
                        width: (n / Math.max(1, rows.length)) * 100 + "%",
                        background: colors[i],
                      }}
                    />
                  </span>
                </button>
              );
            })}
          </div>
          <section>
            {rem && (
              <>
                <div className="bar">
                  <strong>Remediation deadlines</strong>
                  <span>Local date · {today}</span>
                  <div className="spacer" />
                  <button
                    onClick={() =>
                      download(
                        "remediation-" + today + ".csv",
                        summaryCsv(rows, today),
                      )
                    }
                  >
                    <Download /> Export summary CSV
                  </button>
                </div>
                <div
                  className="deadline-queues"
                  role="group"
                  aria-label="Remediation filters"
                >
                  {queues.map((queue) => (
                    <button
                      key={queue}
                      aria-pressed={filter.queue === queue}
                      className={filter.queue === queue ? "chosen" : ""}
                      onClick={() =>
                        F({
                          ...filter,
                          queue: filter.queue === queue ? "" : queue,
                        })
                      }
                    >
                      {queue}
                      <strong>
                        {
                          filtered.filter((row: any) =>
                            matchesQueue(row, queue, today),
                          ).length
                        }
                      </strong>
                    </button>
                  ))}
                </div>
                <p aria-live="polite">
                  Showing {rows.length} of {filtered.length} open records.
                  Select a filter again to clear it. The CSV summarizes visible
                  records only. Unassigned and retest counts can overlap.
                </p>
              </>
            )}
            <div className="bar">
              <input
                placeholder="Search findings…"
                value={filter.q}
                onChange={(e) => F({ ...filter, q: e.target.value })}
              />
              {Object.entries({
                status: statuses,
                confidence: findings.map((a: any) => a.confidence),
                owner: findings.map((a: any) => a.reviewer),
              }).map(([k, v]: any) => (
                <select
                  key={k}
                  aria-label={"Filter " + k}
                  value={filter[k]}
                  onChange={(e) => F({ ...filter, [k]: e.target.value })}
                >
                  <option value="">Any {k}</option>
                  {Array.from(new Set<string>(v.filter(Boolean))).map((z) => (
                    <option key={z}>{z}</option>
                  ))}
                </select>
              ))}
              <button onClick={() => F(empty)}>Reset</button>
              <div className="spacer" />
              <button onClick={() => save(filter)}>Save view</button>
              {saved && <button onClick={() => F(saved)}>Restore</button>}
            </div>
            <details>
              <summary>Visible columns</summary>
              <div className="tri-fields">
                {fields.map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={cols.includes(k)}
                      disabled={k === "Title"}
                      onChange={(e) =>
                        setCols(
                          e.target.checked
                            ? [...cols, k]
                            : cols.filter((x: string) => x !== k),
                        )
                      }
                    />
                    {k}
                  </label>
                ))}
              </div>
            </details>
            <ActivityPanel rows={rows} open={open} />
            {message && <p role="status">{message}</p>}
            {!!seen.length && (
              <details>
                <summary>Bulk review · {seen.length} selected</summary>
                <p>
                  Blank fields retain existing values. Changes affect only
                  selected, filtered findings.
                </p>
                <fieldset disabled={pending} className="tri-form">
                  <label>
                    New status
                    <select
                      value={edit.status}
                      onChange={(e) =>
                        update({ ...edit, status: e.target.value })
                      }
                    >
                      <option value="">Keep status</option>
                      {statuses.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Assign reviewer
                    <input
                      maxLength={80}
                      value={edit.reviewer}
                      onChange={(e) =>
                        update({ ...edit, reviewer: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    New due date
                    <input
                      type="date"
                      value={edit.due}
                      onChange={(e) => update({ ...edit, due: e.target.value })}
                    />
                  </label>
                  <label>
                    Batch reason
                    <input
                      maxLength={1000}
                      required
                      value={edit.reason}
                      onChange={(e) =>
                        update({ ...edit, reason: e.target.value })
                      }
                    />
                  </label>
                  <button
                    disabled={
                      !edit.reason.trim() || !reviewBatch(seen, edit).length
                    }
                    onClick={batch}
                  >
                    Apply review
                  </button>
                </fieldset>
              </details>
            )}
            {!!seen.length && (
              <div className="bar">
                {seen.length} selected
                <input
                  maxLength={60}
                  placeholder="Tag"
                  value={tag}
                  onChange={(e) => put(e.target.value)}
                />
                <button onClick={bulk} disabled={!tag.trim() || pending}>
                  Apply tag
                </button>
              </div>
            )}
            <nav aria-label="Review pages" style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
              <label>Rows per page <select value={size} onChange={e => resize(Number(e.target.value))}>
                {[50,100,250].map(n => <option key={n}>{n}</option>)}
              </select></label>
              <button disabled={slice.current === 1} onClick={() => jump(1)}>First</button>
              <button disabled={slice.current === 1} onClick={() => jump(slice.current - 1)}>Previous</button>
              <span role="status">{rows.length ? slice.start + 1 : 0}–{slice.start + slice.items.length} of {rows.length}</span>
              <button disabled={slice.current === slice.pages} onClick={() => jump(slice.current + 1)}>Next</button>
              <button disabled={slice.current === slice.pages} onClick={() => jump(slice.pages)}>Last</button>
              <span>Header checkbox selects all {rows.length} filtered records across pages.</span>
            </nav>
            <div className="tri-grid">
              <table>
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Select all filtered records across pages"
                        checked={!!rows.length && rows.length === seen.length}
                        onChange={(e) =>
                          S(e.target.checked ? rows.map((a: any) => a.id) : [])
                        }
                      />
                    </th>
                    {fields.map(
                      (k) => cols.includes(k) && <th key={k}>{k}</th>,
                    )}
                  </tr>
                </thead>
                <tbody>
                  {slice.items.map((a: any) => (
                    <tr key={a.id} onClick={() => open(a.id)}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={"Select " + a.id}
                          checked={selectedIds.has(a.id)}
                          onChange={(e) =>
                            S(
                              e.target.checked
                                ? [...selected, a.id]
                                : selected.filter((z) => z !== a.id),
                            )
                          }
                        />
                      </td>
                      {[
                        <button>
                          {a.title}
                          {a.synthetic ? " · Lab" : ""}
                        </button>,
                        <span className="tri-pill">
                          <i
                            style={{
                              background: colors[levels.indexOf(a.severity)],
                            }}
                          />
                          {a.severity}
                        </span>,
                        a.confidence,
                        a.category,
                        a.method + " " + a.host + a.path,
                        a.status,
                        a.reviewer || "Unassigned",
                        rem ? (
                          <span
                            className="tri-deadline"
                            data-state={deadline(a.due, today)}
                          >
                            {a.due && <time dateTime={a.due}>{a.due}</time>}
                            {deadline(a.due, today)}
                          </span>
                        ) : (
                          a.due || "—"
                        ),
                        a.count,
                        date(a.first),
                        date(a.last),
                        a.id,
                      ].map(
                        (v, i) =>
                          cols.includes(fields[i]) && <td key={i}>{v}</td>,
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <p>
                No matching observations. Start an assessment or clear your
                filters.
              </p>
            )}
          </section>
          {x && (
            <div className="tri-drawer" onMouseDown={close}>
              <div
                className="tri-panel"
                role="dialog"
                aria-label="Review finding"
                onMouseDown={(e) => e.stopPropagation()}
              >
                <div className="bar">
                  <button onClick={() => send(46, { finding: x.id })}>
                    Full workspace <ArrowRight />
                  </button>
                  <div className="spacer" />
                  <button onClick={close}>
                    <X />
                    Close
                  </button>
                </div>
                <Finding key={x.id} x={x} close={close} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
