import { usable9, defaults9, type Config9 } from "./prefs9";
import ProjectSearch from "./ProjectSearch";
import { production } from "./mode";
import { configure, mode, labOnly } from "./mode";
import React, { useState as state, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  LayoutDashboard,
  FolderKanban,
  Crosshair,
  Radio,
  History,
  Network,
  FileSearch,
  Waypoints,
  ScrollText,
  Settings,
  Compass,
  Layers,
  Search,
  Sun,
  Moon,
  Bell,
  PanelLeft,
  ChevronDown,
  Database,
  Activity,
  ShieldCheck,
  X,
  Pin,
  Plus,
  Command,
  Box,
  ChevronsUpDown,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import {
  api,
  Context,
  pref,
  notice,
  names,
  initial,
  fmt,
  toast,
  download,
} from "./core";
import Dashboard from "./dashboard";
import Manage from "./manage";
import { WorkbenchNav } from "./benchNav";
const Assistant = lazy(() => import("./Astra"));
const DailyTools = lazy(() => import("./DailyTools"));
const Workbench = lazy(() => import("./bench"));
const Intercept = lazy(() => import("./Intercept10"));
const Traffic = lazy(() => import("./traffic"));
const icons = [
  LayoutDashboard,
  FolderKanban,
  Crosshair,
  Radio,
  History,
  Network,
  FileSearch,
  Waypoints,
  ScrollText,
  Settings,
  Compass,
  Layers,
];
export function Mark() {
  return (
    <svg
      className="mark"
      width="36"
      height="36"
      viewBox="-24 -24 48 48"
      fill="none"
    >
      <circle r="18" stroke="#408bff" strokeWidth="2" />
      {Array.from({ length: 16 }, (_, i) => (
        <path
          key={i}
          transform={"rotate(" + i * 22.5 + ")"}
          d="M0 -24 L5 -14 L0 -6 L2 -15Z"
          fill={i % 2 ? "#42ddff" : "#699dff"}
        />
      ))}
      <circle r="5" stroke="#72ddff" strokeWidth="3" />
    </svg>
  );
}
function App() {
  const client = useQueryClient(),
    [pid, setPid] = pref("project", ""),
    [dark, toggle] = pref("dark", false),
    [mini, collapse] = pref("mini", false);
  const [title, setTitle] = state("");
  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: () => api("projects"),
    retry: false,
  });
  const p = projects.data?.find((x: any) => x.id === pid) || projects.data?.[0];
  const message = notice((s) => s.message);
  return (
    <div className={dark ? "dark" : ""}>
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
      {p ? (
        <Workspace
          key={p.id}
          {...{
            p,
            projects: projects.data,
            client,
            setPid,
            dark,
            toggle,
            mini,
            collapse,
          }}
        />
      ) : (
        <div className="splash">
          <Mark />
          {projects.data?.length === 0 ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const next = await api("projects", {
                  name: title.trim(),
                  environment: production ? "Staging" : "Local",
                  rules: [],
                });
                setPid(next);
                await projects.refetch();
              }}
            >
              <h2>{mode.toUpperCase()} · Create first project</h2>
              <input
                required
                maxLength={80}
                aria-label="Project name"
                placeholder="Project name"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <button
                className="primary"
                disabled={!title.trim() || projects.isFetching}
              >
                Create project
              </button>
            </form>
          ) : (
            projects.error?.message || "SUDARSHANA"
          )}
        </div>
      )}
    </div>
  );
}
function Workspace(props: any) {
  const { p, projects, client, setPid, dark, toggle, mini, collapse } = props,
    id = p.id;
  const [page, setPage] = pref("page" + id, 0),
    [tabs, setTabs] = pref("tabs" + id, [0]),
    [pins, pin] = pref("pins" + id, [0]),
    [config9, configure9] = pref("prefs9:" + id, defaults9),
    [closed9, remember9] = pref("closed9:" + id, []),
    [locator, locate] = state<string | null>(null),
    [palette, show] = state(false),
    [term, search] = state(""),
    [f, filter] = state<any>(initial),
    [selected, select] = state<any>(null),
    [paused, pause] = state(false),
    [online, connect] = state(false);
  const [assistant, ask] = state(false);
  const [daily, setDaily] = state(false);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        ask((x) => !x);
      }
      if (e.key === "Escape") ask(false);
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const [bridge, transfer] = state<any>({});
  const change = (values: any) => {
    select(null);
    filter({ ...f, page: 0, ...values });
  };
  function send(n: number, data: any) {
    if ((data?.p && data.p !== id) || JSON.stringify(data).length > 300000)
      return toast("Transfer declined");
    go(n);
    transfer({ ...data, p: id, stamp: Date.now() });
  }
  const go = (n: number, values: any = {}) => {
    show(false);
    search("");
    transfer({});
    setPage(n);
    if (closed9.includes(n)) remember9(closed9.filter((v: number) => v !== n));
    if (!tabs.includes(n)) setTabs([...tabs, n]);
    filter({ ...initial, hours: n === 0 ? 24 : 87600, ...values });
    pause(false);
    if (n !== 6) select(null);
  };
  const settings: Config9 = config9;
  function reopen9(n: number) {
    if (!usable9(n)) return;
    remember9(closed9.filter((i: number) => i !== n));
    go(n);
  }
  function layout9(next: number[], pinned: number[]) {
    const keep = next.filter(usable9);
    if (!keep.length) return;
    const removed = tabs.filter((n: number) => !keep.includes(n));
    go(keep[0]);
    remember9(
      [...new Set([...removed, ...closed9])]
        .filter((n) => n !== 103 && !keep.includes(n))
        .slice(0, 15),
    );
    setTabs(keep);
    pin(pinned.filter((n) => keep.includes(n)));
  }
  useEffect(() => {
    if (settings.home !== null && usable9(settings.home)) go(settings.home);
  }, []);
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        !e.altKey ||
        !e.shiftKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat ||
        document.querySelector("dialog[open],.shade,[role=dialog]")
      )
        return;
      const index = Number(e.code.match(/^Digit([1-9])$/)?.[1]) - 1;
      const n = settings.keys[index];
      if (n != null && usable9(n)) {
        e.preventDefault();
        go(n);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  const refresh = () => client.invalidateQueries({ queryKey: [id] });
  useEffect(() => {
    let closed = false,
      ws: WebSocket,
      retry: number;
    function open() {
      ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/events/" + id);
      ws.onopen = () => ws.send(sessionStorage.keyToken);
      ws.onmessage = (e) => {
        let event = JSON.parse(e.data);
        if (event.project !== id) return;
        connect(true);
        if (event.type === "refresh" && !paused) {
          refresh();
          client.invalidateQueries({ queryKey: ["projects"] });
        }
      };
      ws.onclose = () => {
        if (!closed) {
          connect(false);
          retry = window.setTimeout(open, 2500);
        }
      };
    }
    open();
    return () => {
      closed = true;
      clearTimeout(retry);
      ws.close();
    };
  }, [paused]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        if (!document.querySelector("dialog[open]")) show(true);
      }
      if (e.key === "Escape") show(false);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const [limit] = pref("limit", 100);
  const result = useQuery({
    queryKey: [id, f, page === 7, limit],
    queryFn: () =>
      api(id + "/data?" + new URLSearchParams({ ...f, ws: page === 7, limit })),
    placeholderData: (prev: any) => prev,
    refetchOnWindowFocus: false,
  });
  const d = result.data;
  async function act(action: string, row?: any, note?: string) {
    await api(id + "/action", { action, id: row?.id, note });
    await refresh();
  }
  async function save(obj: any, create = false) {
    const next = await api("projects" + (create ? "" : "?p=" + id), obj);
    await client.invalidateQueries({ queryKey: ["projects"] });
    await refresh();
    setPid(next);
    toast("Project saved");
  }
  const exportFile = async (name: string, obj: any) => {
    await act("Export");
    download(name, obj);
  };
  const openProject = (x: string, n = 0) => {
    if (x === id) return go(n);
    localStorage.setItem("page" + x, String(n));
    const previous = JSON.parse(localStorage.getItem("tabs" + x) || "[0]");
    localStorage.setItem(
      "tabs" + x,
      JSON.stringify([...new Set([...previous, n])]),
    );
    setPid(x);
  };
  useEffect(() => {
    document
      .querySelector("aside nav .active")
      ?.scrollIntoView({ block: "nearest" });
    document
      .querySelector(".tabs .current")
      ?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [page]);
  const I = icons[page];
  return (
    <Context.Provider
      value={{
        ...props,
        d,
        go,
        page,
        f,
        filter,
        change,
        selected,
        bridge,
        send,
        select,
        act,
        save,
        openProject,
        refresh,
        paused,
        pause,
        exportFile,
        settings,
        configure9,
        layout9,
        reopen9,
        closed9,
        tabs,
        pins,
        limit,
      }}
    >
      <div
        className={"shell " + (mini ? "mini" : "")}
        style={{
          zoom: settings.scale / 100,
          height: 10000 / settings.scale + "vh",
        }}
      >
        <aside>
          <div className="brand">
            <Mark />
            <strong>SUDARSHANA</strong>
          </div>
          <nav>
            {settings.favorites.some(usable9) && <small>Favorites</small>}
            {settings.favorites.filter(usable9).map((n) => (
              <button
                key={n}
                title={"Favorite · " + names[n]}
                onClick={() => go(n)}
              >
                <Pin />
                {names[n]}
              </button>
            ))}
            {names.slice(0, 10).map((name, i) => {
              if (labOnly(i)) return null;
              let Icon = icons[i];
              return (
                <React.Fragment key={name}>
                  {[0, 3, 8].includes(i) && (
                    <small>
                      {i === 0
                        ? "Workspace"
                        : i === 3
                          ? "Inspection"
                          : "System"}
                    </small>
                  )}
                  <button
                    title={name}
                    className={page === i ? "active" : ""}
                    onClick={() => go(i)}
                  >
                    <Icon />
                    {name}
                  </button>
                  {i === 3 && (
                    <button
                      title={names[104]}
                      className={page === 104 ? "active" : ""}
                      onClick={() => go(104)}
                    >
                      <Radio />
                      {names[104]}
                    </button>
                  )}
                  {i === 3 && (
                    <button
                      title="Traffic Analyzer"
                      className={page === 31 ? "active" : ""}
                      onClick={() => go(31)}
                    >
                      <Activity />
                      Traffic Analyzer
                    </button>
                  )}
                </React.Fragment>
              );
            })}
            <WorkbenchNav page={page} go={go} />
          </nav>
          <div className="spacer" />
          <button onClick={() => go(10)} title="Setup wizard">
            <Compass />
            Setup wizard
          </button>
          <div className="company">
            <ShieldCheck />
            <div>
              Indian Servers<small>Private Limited</small>
            </div>
          </div>
        </aside>
        <main>
          <header>
            <button title="Toggle sidebar" onClick={() => collapse(!mini)}>
              <PanelLeft />
            </button>
            <i />
            <button className="project" onClick={() => go(11)}>
              <Layers />
              {p.name}
              <ChevronsUpDown />
            </button>
            <span className="badge">{p.demo ? "Demo" : p.environment}</span>
            <button className="search" onClick={() => show(true)}>
              <Search />
              Search workspace…<kbd>Ctrl K</kbd>
            </button>
            <button onClick={() => go(10)}>
              <em className={d?.running ? "live" : ""} />
              <strong>
                {mode === "demo"
                  ? "DEMO · Synthetic"
                  : mode === "test"
                    ? "TEST · Controlled"
                    : "PRODUCTION · Limited"}
              </strong>
            </button>
            <i />
            <button onClick={() => setDaily(true)}>Daily tools</button>

            <button
              title="Divya Astra · Alt+A"
              onClick={() => ask(!assistant)}
              style={{ color: "var(--blue)" }}
            >
              ✦ AI
            </button>
            <button title="Switch theme" onClick={() => toggle(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
            <button title="Notifications" onClick={() => go(90)}>
              <Bell />
            </button>
            <button
              className="avatar"
              title="Workspace settings"
              onClick={() => go(9)}
            >
              IS
            </button>
          </header>
          {daily && <Suspense fallback="Loading…"><DailyTools close={() => setDaily(false)} /></Suspense>}
          {tabs.length > 1 && (
            <div className="tabs">
              {tabs.map((n: number) => (
                <div
                  key={n}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text", String(n))}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    let v = Number(e.dataTransfer.getData("text"));
                    if (tabs.includes(v)) {
                      let a = tabs.filter((t: number) => t !== v);
                      a.splice(tabs.indexOf(n), 0, v);
                      setTabs(a);
                    }
                  }}
                  className={page === n ? "current" : ""}
                >
                  <button onClick={() => go(n)}>{names[n]}</button>
                  <button
                    title={pins.includes(n) ? "Unpin" : "Close"}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      pin([...pins, n]);
                    }}
                    onClick={() => {
                      if (pins.includes(n))
                        return pin(pins.filter((v: number) => v !== n));
                      let a = tabs.filter((v: number) => v !== n);
                      remember9(
                        [n, ...closed9.filter((i: number) => i !== n)].slice(
                          0,
                          15,
                        ),
                      );
                      setTabs(a);
                      if (page === n) {
                        transfer({});
                        setPage(a[0]);
                        pause(false);
                        select(null);
                        filter(initial);
                      }
                    }}
                  >
                    {pins.includes(n) ? <Pin /> : <X />}
                  </button>
                </div>
              ))}
            </div>
          )}
          <article>
            {!d ? (
              result.error?.message || "Loading workspace…"
            ) : (
              <Suspense fallback="Loading inspector…">
                {labOnly(page) ? (
                  <section>
                    <h2>Lab-only feature</h2>Unavailable in production.
                  </section>
                ) : page === 104 ? (
                  result.isPlaceholderData && !bridge.review ? (
                    "Loading records..."
                  ) : (
                    <Intercept
                      reload={result.refetch}
                      key={bridge.stamp || 0}
                    />
                  )
                ) : page >= 12 ? (
                  <Workbench key={page + ":" + String(bridge.stamp || 0)} />
                ) : page === 0 ? (
                  <Dashboard />
                ) : page >= 3 && page <= 7 ? (
                  <Traffic />
                ) : (
                  <Manage key={page} />
                )}
              </Suspense>
            )}
          </article>
          {assistant && (
            <Suspense fallback="Opening assistant…">
              <Assistant key={p.id} panel close={() => ask(false)} />
            </Suspense>
          )}
          <footer>
            <span>
              <em className={online ? "live" : ""} />
              {online ? "Connected" : "Reconnecting"}
            </span>
            <span>
              <Database />
              SQLite
            </span>
            <span>
              <Activity />
              {fmt(d?.total || 0)} requests
            </span>
            <div className="spacer" />
            {d?.memory} MB <i />
            {p.name}
            <i />
            v1.0.0 preview
          </footer>
        </main>
      </div>
      {locator !== null && (
        <ProjectSearch initial={locator} close={() => locate(null)} />
      )}
      {palette && (
        <div className="shade" onMouseDown={() => show(false)}>
          <section onMouseDown={(e) => e.stopPropagation()}>
            <input
              autoFocus
              value={term}
              placeholder="Find a screen or search traffic"
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") go(4, { q: term });
              }}
            />
            <button
              onClick={() => {
                show(false);
                locate(term);
              }}
            >
              <Search />
              Search project records
            </button>
            {closed9.some(usable9) && (
              <button onClick={() => reopen9(closed9.find(usable9))}>
                Reopen last closed tool · {names[closed9.find(usable9)]}
              </button>
            )}
            {names.map(
              (n, i) =>
                !labOnly(i) &&
                n.toLowerCase().includes(term.toLowerCase()) && (
                  <button key={i} onClick={() => go(i)}>
                    {n}
                  </button>
                ),
            )}
            <button onClick={() => go(4, { q: term })}>
              <Search />
              Search traffic for “{term}”
            </button>
          </section>
        </div>
      )}
    </Context.Provider>
  );
}
document.body.classList.toggle("contrast5", localStorage.contrast5 === "true");
const root = createRoot(document.getElementById("root")!);
if (!sessionStorage.keyToken || sessionStorage.keyToken.startsWith("member_")) {
  import("./Enterprise5").then(({ Member5 }) =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <Member5 />
      </QueryClientProvider>,
    ),
  );
} else
  api("bootstrap")
    .then(({ mode }) => {
      configure(mode);
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <App />
        </QueryClientProvider>,
      );
    })
    .catch(() =>
      root.render(
        <p>
          Unable to verify the application mode. Reopen the workspace from the
          current launcher.
        </p>,
      ),
    );
