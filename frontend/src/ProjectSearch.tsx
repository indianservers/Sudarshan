import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { api, useApp } from "./core";
import "./search8.css";

type Hit = {
  id: string;
  title: string;
  source: string;
  name: string;
  left?: string;
  match?: string;
  right?: string;
};
type Options = {
  query: string;
  source: string;
  part: string;
  regex: boolean;
  sensitive: boolean;
  invert: boolean;
  watch: boolean;
};

export default function ProjectSearch({
  initial,
  close,
}: {
  initial: string;
  close: () => void;
}) {
  const { p, select, go, send } = useApp();
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, set] = useState<Options>({
    query: initial.slice(0, 180),
    source: "Both",
    part: "All",
    regex: false,
    sensitive: false,
    invert: false,
    watch: false,
  });
  const [run, start] = useState<Options | null>(null),
    [hits, update] = useState<Hit[]>([]),
    [info, describe] = useState("Choose a source and enter a search term."),
    [busy, lock] = useState(false);
  const [fresh, mark] = useState(new Set<string>());
  function edit(change: Partial<Options>) {
    start(null);
    set({ ...form, ...change });
    update([]);
    mark(new Set());
    describe("Ready to search.");
    lock(false);
  }
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!run) return;
    const options = run;
    let stopped = false,
      timer = 0,
      deadline = 0,
      previous: Set<string> | undefined;
    const worker = new Worker(new URL("./search8.worker.ts", import.meta.url), {
      type: "module",
    });
    const control = new AbortController();
    const cycle = async () => {
      lock(true);
      const found: Hit[] = [];
      let count = 0,
        limited = false;
      try {
        for (const source of options.source === "Both"
          ? ["Findings", "HTTP"]
          : [options.source]) {
          let before = "";
          for (let page = 0; page < 12; page++) {
            if (stopped) return;
            const res = await fetch(
              "/api/" + p.id + "/search8?source=" + source + before,
              {
                headers: { Authorization: "Bearer " + sessionStorage.keyToken },
                signal: control.signal,
              },
            );
            if (!res.ok)
              throw Error("Search unavailable. Verify access and try again.");
            const data = await res.json();
            if (stopped) return;
            const rows = await new Promise<Hit[]>((resolve, reject) => {
              deadline = window.setTimeout(
                () =>
                  reject(Error("Pattern timed out. Simplify the expression.")),
                1300,
              );
              worker.onmessage = ({ data }) => {
                clearTimeout(deadline);
                if (data.error) reject(Error(data.error));
                else resolve(data.hits);
              };
              worker.onerror = () => reject(Error("Matcher could not start."));
              worker.postMessage({ ...options, items: data.items });
            });
            if (stopped) return;
            count += data.items.length;
            limited ||= data.clipped;
            found.push(...rows);
            if (!data.before) break;
            if (page === 11) limited = true;
            before = "&before=" + data.before;
          }
        }
        const ids = new Set(found.map((x) => x.source + x.id));
        const added = new Set(
          previous ? [...ids].filter((x) => !previous?.has(x)) : [],
        );
        previous = ids;
        mark(added);
        update(found.slice(0, 250));
        describe(
          found.length +
            " matches in " +
            count +
            " scoped records · " +
            new Date().toLocaleTimeString() +
            (limited ? " · Input truncated" : "") +
            (found.length > 250 ? " · First 250 shown" : "") +
            (options.watch
              ? " · Watching every 10 s · " + added.size + " new"
              : ""),
        );
        if (options.watch) timer = window.setTimeout(cycle, 10000);
        else worker.terminate();
      } catch (e) {
        if (!stopped) {
          update([]);
          describe((e as Error).message);
          worker.terminate();
          start(null);
        }
      } finally {
        if (!stopped) lock(false);
      }
    };
    cycle();
    return () => {
      stopped = true;
      control.abort();
      worker.terminate();
      clearTimeout(timer);
      clearTimeout(deadline);
    };
  }, [run, p.id]);
  async function open(x: Hit) {
    if (x.source === "Findings") {
      send(46, { finding: x.id });
      close();
      return;
    }
    try {
      const record = await api(
        p.id + "/search8/record/" + encodeURIComponent(x.id),
      );
      if (!dialog.current?.open) return;
      select(record);
      go(6);
      close();
    } catch {
      describe("Record unavailable. Recheck project scope.");
    }
  }
  return (
    <dialog
      className="search8"
      ref={dialog}
      aria-label="Project search"
      onCancel={close}
    >
      <div className="bar">
        <Search />
        <h2>Project search</h2>
        <span>{p.name}</span>
        <div className="spacer" />
        <button aria-label="Close project search" onClick={close}>
          <X />
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start({ ...form });
        }}
      >
        <div className="bar">
          <input
            autoFocus
            required
            maxLength={180}
            placeholder="Search project records"
            value={form.query}
            onChange={(e) => edit({ query: e.target.value })}
          />
          <select
            aria-label="Search source"
            value={form.source}
            onChange={(e) => edit({ source: e.target.value, part: "All" })}
          >
            <option value="Both">HTTP and findings</option>
            <option>HTTP</option>
            <option>Findings</option>
          </select>
          <select
            aria-label="Search field"
            value={form.part}
            onChange={(e) => edit({ part: e.target.value })}
          >
            {[
              "All",
              "URL",
              "Metadata",
              "Notes",
              ...(form.source !== "Findings" ? ["Body"] : []),
              ...(form.source !== "HTTP" ? ["Evidence"] : []),
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <button className="primary" disabled={busy}>
            Search
          </button>
          {run && (busy || run.watch) && (
            <button
              type="button"
              onClick={() => {
                start(null);
                lock(false);
                describe("Stopped · " + hits.length + " results retained");
              }}
            >
              Stop
            </button>
          )}
        </div>
        <div className="bar">
          {(["regex", "sensitive", "invert", "watch"] as const).map((k, i) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={form[k]}
                onChange={(e) => edit({ [k]: e.target.checked })}
              />
              {
                [
                  "Regular expression",
                  "Match case",
                  "Exclude matches",
                  "Watch for new matches",
                ][i]
              }
            </label>
          ))}
        </div>
      </form>
      <p role="status">{busy ? "Searching…" : info}</p>
      <div className="s8hits">
        {hits.map((x) => (
          <button key={x.source + x.id} onClick={() => open(x)}>
            <span>
              {x.source} · {x.name} {fresh.has(x.source + x.id) && "· New"}
            </span>
            <b>{x.title}</b>
            {x.match !== undefined && (
              <code>
                {x.left}
                <mark>{x.match}</mark>
                {x.right}
              </code>
            )}
          </button>
        ))}
      </div>
      <small>
        Latest 1,536 records per source before scope filtering · First 8,192
        characters per field · Imported metadata has no response body.
      </small>
    </dialog>
  );
}
