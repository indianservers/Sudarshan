import { useEffect, useState } from "react";
import { useApp, date, download, toast } from "./core";
import { mode } from "./mode";
import "./Organizer9.css";
export const priorities = ["Urgent", "High", "Normal", "Low"];
export type Card = {
  id: string;
  host: string;
  path: string;
  status: number;
  method: string;
  t: number;
  collection: string;
  priority: string;
  owner: string;
  due: string;
  tags: string[];
  archived: boolean;
  journal: { t: number; text: string }[];
};
export function enqueue(previous: Card[], records: any[]) {
  const ids = new Set(previous.map((x) => x.id));
  const added: Card[] = [];
  for (const { id, host, path, status, method, t } of records) {
    if (ids.has(id)) continue;
    ids.add(id);
    added.push({
      id,
      host: host.split("@").pop(),
      path: path.split(/[?#]/)[0],
      status,
      method,
      t,
      collection: "Inbox",
      priority: "Normal",
      owner: "",
      due: "",
      tags: [],
      archived: false,
      journal: [],
    });
  }
  return [...added, ...previous];
}
export function summary(rows: Card[], today: string) {
  return {
    total: rows.length,
    open: rows.filter((x) => !x.archived).length,
    overdue: rows.filter((x) => late(x, today)).length,
    unassigned: rows.filter((x) => !x.owner).length,
    priorities: Object.fromEntries(
      priorities.map((k) => [k, rows.filter((x) => x.priority === k).length]),
    ),
  };
}
const late = (x: Card, today: string) =>
  !x.archived && !!x.due && x.due < today;
const key = (id: string) => "review9:" + mode + ":" + id;
function read(id: string): Card[] {
  const data = JSON.parse(localStorage.getItem(key(id)) || "[]");
  if (
    !Array.isArray(data) ||
    data.some(
      (x) =>
        !x ||
        [
          "id",
          "host",
          "path",
          "method",
          "collection",
          "priority",
          "owner",
          "due",
        ].some((k) => typeof x[k] !== "string") ||
        !Number.isFinite(x.t) ||
        Math.abs(x.t) > 8640000000000 ||
        !Number.isFinite(x.status) ||
        !Array.isArray(x.tags) ||
        x.tags.some((t: unknown) => typeof t !== "string") ||
        !Array.isArray(x.journal) ||
        x.journal.some(
          (j: any) =>
            !j ||
            typeof j.text !== "string" ||
            !Number.isFinite(j.t) ||
            Math.abs(j.t) > 8640000000000,
        ),
    )
  )
    throw Error("Unreadable review cards");
  return data;
}
function save(id: string, rows: Card[]) {
  if (rows.length > 500)
    throw Error("Remove old cards before adding more. Limit 500.");
  localStorage.setItem(key(id), JSON.stringify(rows));
  return true;
}
export function queueForReview(id: string, items: any[]) {
  if (
    !confirm(
      "Store host, path without query, method, status and timestamp in this browser? Avoid sensitive paths. Cards persist independently of traffic retention.",
    )
  )
    return false;
  try {
    const prev = read(id),
      next = enqueue(prev, items);
    save(id, next);
    toast(
      next.length -
        prev.length +
        " added · Existing cards retain their review state",
    );
    return true;
  } catch {
    toast(
      "Could not store review. Check browser space and the 500 card limit.",
    );
    return false;
  }
}
export default function Organizer9() {
  const { p, go } = useApp();
  return <Board key={p.id} id={p.id} history={() => go(4)} />;
}
function Board({ id, history }: { id: string; history: () => void }) {
  function load() {
    try {
      return read(id);
    } catch {
      return null;
    }
  }
  const [stored, set] = useState<Card[] | null>(load),
    [chosen, pick] = useState(""),
    [category, choose] = useState("Open"),
    [folder, filter] = useState(""),
    [tag, facet] = useState(""),
    [q, find] = useState("");
  useEffect(() => {
    function changed(e: StorageEvent) {
      if (e.key === key(id) || !e.key) set(load());
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [id]);
  if (!stored)
    return (
      <section className="org9">
        <h1>Review Organizer</h1>
        <p role="alert">
          Unable to read the saved review cards in this browser. The saved data
          is unchanged.
        </p>
        <button onClick={() => set(load())}>Retry loading cards</button>
      </section>
    );
  const rows = stored;
  const today = new Date().toISOString().slice(0, 10);
  const visible = rows
    .filter(
      (x) =>
        (category === "Overdue"
          ? late(x, today)
          : category === "All" || x.archived === (category === "Archived")) &&
        (!folder || folder === x.collection) &&
        (!tag || x.tags.includes(tag)) &&
        [
          x.method,
          x.path,
          x.host,
          x.owner,
          x.priority,
          ...x.journal.map((y) => y.text),
        ].some((y) => y.toLowerCase().includes(q.trim().toLowerCase())),
    )
    .sort(
      (a, b) =>
        priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
        (a.due || "~").localeCompare(b.due || "~"),
    );
  const x = visible.find((y) => y.id === chosen) || visible[0];
  const stats = summary(rows, today);
  function commit(next: Card[]) {
    try {
      if (JSON.stringify(rows) !== JSON.stringify(read(id))) {
        set(read(id));
        toast("Records changed. Review the current version.");
        return;
      }
      save(id, next);
      set(next);
      toast("Organizer updated");
    } catch {
      toast("Storage unavailable. Free space and retry.");
    }
  }
  function reset() {
    filter("");
    facet("");
    find("");
    choose("All");
  }
  const folders = [...new Set(rows.map((y) => y.collection))].sort();
  return (
    <div className="org9">
      <div className="bar">
        <h1>Review Organizer</h1>
        <div className="spacer" />
        <button onClick={history}>Traffic History</button>
        <button
          disabled={!visible.length}
          onClick={() =>
            download("review-counts.json", summary(visible, today))
          }
        >
          Export review counts
        </button>
      </div>
      <p>
        Private to this browser profile · {stats.open} open · {stats.overdue}{" "}
        overdue · {rows.length - stats.open} archived. Cards persist after
        source deletion. Remove them separately.
      </p>
      <section>
        <div className="bar">
          <input
            type="search"
            placeholder="Host, path, owner or journal"
            aria-label="Search review cards"
            value={q}
            onChange={(e) => find(e.target.value)}
          />
          <select
            aria-label="Organizer state"
            value={category}
            onChange={(e) => choose(e.target.value)}
          >
            {["Open", "Overdue", "Archived", "All"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <select
            aria-label="Organizer collection"
            value={folder}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All collections</option>
            {folders.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <select
            aria-label="Organizer tag"
            value={tag}
            onChange={(e) => facet(e.target.value)}
          >
            <option value="">All tags</option>
            {[...new Set(rows.flatMap((y) => y.tags))].sort().map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <button onClick={reset}>Show all</button>
          <strong>{visible.length} cards</strong>
        </div>
        {!x ? (
          <p>
            {rows.length
              ? "No matching reviews. Choose Show all to reset filters."
              : "In Traffic History pick records and choose Send to Organizer."}
          </p>
        ) : (
          <div className="o9cols">
            <div>
              {visible.map((y) => (
                <button
                  key={y.id}
                  className="o9row"
                  aria-pressed={y === x}
                  onClick={() => pick(y.id)}
                >
                  <b>
                    {y.method} · {y.status} · {y.collection}
                  </b>
                  <code>
                    {y.host}
                    {y.path}
                  </code>
                  <small>
                    {y.priority} · {y.owner || "Unassigned"} ·{" "}
                    {y.archived
                      ? "Archived"
                      : late(y, today)
                        ? "Overdue"
                        : y.due || "Open"}
                  </small>
                </button>
              ))}
            </div>
            <form
              key={JSON.stringify(x)}
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const get = (k: string) => String(data.get(k) || "").trim();
                const note = get("note");
                const changed = {
                  ...x,
                  collection: get("collection") || "Inbox",
                  priority: get("priority"),
                  owner: get("owner"),
                  due: get("due"),
                  tags: [
                    ...new Set(
                      get("tags")
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean),
                    ),
                  ],
                  journal: note
                    ? [
                        { text: note, t: Math.floor(Date.now() / 1000) },
                        ...x.journal,
                      ]
                    : x.journal,
                };
                commit(rows.map((y) => (y === x ? changed : y)));
                pick(x.id);
              }}
            >
              <b>
                {x.method} {x.host}
                {x.path}
              </b>
              <small>
                {date(x.t)} UTC · {x.id}
              </small>
              <label>
                Collection
                <input
                  list="o9folders"
                  name="collection"
                  maxLength={60}
                  defaultValue={x.collection}
                />
              </label>
              <datalist id="o9folders">
                {folders.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </datalist>
              <label>
                Priority
                <select
                  aria-label="Priority"
                  name="priority"
                  defaultValue={x.priority}
                >
                  {priorities.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Review owner
                <input name="owner" maxLength={80} defaultValue={x.owner} />
              </label>
              <label>
                Due date (UTC)
                <input type="date" name="due" defaultValue={x.due} />
              </label>
              <label>
                Review tags
                <input
                  name="tags"
                  maxLength={250}
                  placeholder="Comma separated"
                  defaultValue={x.tags.join(", ")}
                />
              </label>
              <label>
                Journal entry
                <textarea
                  maxLength={1200}
                  name="note"
                  placeholder="Keep secrets out of notes"
                />
              </label>
              <div className="bar">
                <button className="primary">Save review card</button>
                <button
                  type="button"
                  onClick={() =>
                    commit(
                      rows.map((y) =>
                        y === x ? { ...x, archived: !x.archived } : y,
                      ),
                    )
                  }
                >
                  {x.archived ? "Reopen card" : "Archive card"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      confirm(
                        "Remove this local card and its journal? Source traffic is unchanged.",
                      )
                    )
                      commit(rows.filter((y) => y !== x));
                  }}
                >
                  Remove card
                </button>
              </div>
              {x.journal.map((j, i) => (
                <div key={i}>
                  <small>{date(j.t)} UTC</small>
                  <p>{j.text}</p>
                </div>
              ))}
            </form>
          </div>
        )}
      </section>
    </div>
  );
}
