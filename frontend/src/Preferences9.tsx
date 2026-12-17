import { useState } from "react";
import { useApp, names, download, pref, toast } from "./core";
import { type Config9, usable9, defaults9, transfer9 } from "./prefs9";
import { Keyboard, PanelsTopLeft, Pin, Settings2 } from "lucide-react";
import "./preferences9.css";

type Layout = { name: string; tabs: number[]; pins: number[] };
const options = () =>
  names.map(
    (x, n) =>
      usable9(n) && (
        <option key={n} value={n}>
          {x}
        </option>
      ),
  );
export default function Preferences9() {
  const {
    p,
    settings: s,
    configure9,
    layout9,
    reopen9,
    closed9,
    tabs,
    pins,
    go,
  } = useApp();
  const current: Config9 = s;
  const [layouts, save] = pref("layouts9:" + p.id, []);
  const [label, set] = useState(""),
    [preview, review] = useState<Config9 | null>(null),
    [error, fail] = useState("");
  function change(patch: Partial<Config9>) {
    configure9({ ...current, ...patch });
  }
  function saveLayout() {
    const title = label.trim();
    if (!title) return;
    const open = tabs.filter((n: number) => usable9(n) && n !== 103);
    if (!open.length) return toast("Open another tool before saving a layout");
    const other = layouts.filter((x: Layout) => x.name !== title);
    if (other.length === layouts.length && other.length >= 12)
      return toast("Remove a layout first");
    if (other.length !== layouts.length && !confirm("Replace this layout?"))
      return;
    save([
      {
        name: title,
        tabs: open,
        pins: pins.filter((n: number) => open.includes(n)),
      },
      ...other,
    ]);
    set("");
  }
  return (
    <div className="pref9">
      <div className="heading">
        <h1>Workspace preferences</h1>
        <div className="spacer" />
        <button onClick={() => go(9)}>Editor settings</button>
      </div>
      <p>
        Saved in this browser for {p.name}. Layouts restore tools and pins.
        Unsaved editor contents are excluded.
      </p>
      <div className="prefsGrid">
        <section>
          <h2>
            <Pin />
            Favorites
          </h2>
          <select
            aria-label="Add favorite"
            value=""
            disabled={current.favorites.length >= 8}
            onChange={(e) =>
              change({ favorites: [...current.favorites, +e.target.value] })
            }
          >
            <option value="" disabled>
              Add a sidebar shortcut…
            </option>
            {names.map(
              (name, i) =>
                usable9(i) &&
                !current.favorites.includes(i) && (
                  <option key={i} value={i}>
                    {name}
                  </option>
                ),
            )}
          </select>
          {current.favorites.map((n, i) => (
            <div className="event" key={n}>
              <b>{names[n]}</b>
              <div className="spacer" />
              <button
                disabled={!i}
                onClick={() => {
                  const a = current.favorites.slice();
                  a.splice(i, 1);
                  a.splice(i - 1, 0, n);
                  change({ favorites: a });
                }}
              >
                Move up
              </button>
              <button
                onClick={() =>
                  change({
                    favorites: current.favorites.filter((x) => x !== n),
                  })
                }
              >
                Remove
              </button>
            </div>
          ))}
          <hr />
          <h2>
            <Settings2 />
            Startup and display
          </h2>
          <label>
            On project open
            <select
              aria-label="On project open"
              value={current.home ?? ""}
              onChange={(e) =>
                change({ home: e.target.value === "" ? null : +e.target.value })
              }
            >
              <option value="">Last active screen</option>
              {options()}
            </select>
          </label>
          <label>
            Workspace zoom
            <select
              aria-label="Workspace zoom"
              value={current.scale}
              onChange={(e) => change({ scale: +e.target.value })}
            >
              {[90, 100, 110, 120].map((n) => (
                <option key={n} value={n}>
                  {n}%
                </option>
              ))}
            </select>
          </label>
        </section>
        <section>
          <h2>
            <Keyboard />
            Keyboard shortcuts
          </h2>
          <p>Use Alt + Shift and a number from the top row.</p>
          {current.keys.map((n, i) => (
            <label key={i}>
              <kbd>Alt + Shift + {i + 1}</kbd>
              <select
                aria-label={"Shortcut " + (i + 1)}
                value={n ?? ""}
                onChange={(e) => {
                  const keys = current.keys.slice();
                  keys[i] = e.target.value === "" ? null : +e.target.value;
                  change({ keys });
                }}
              >
                <option value="">Unassigned</option>
                {options()}
              </select>
            </label>
          ))}
        </section>
        <section>
          <h2>
            <PanelsTopLeft />
            Tab layouts
          </h2>
          <p>
            Save the open tools in their current order, excluding this page.
          </p>
          <form
            className="bar"
            onSubmit={(e) => {
              e.preventDefault();
              saveLayout();
            }}
          >
            <input
              aria-label="Layout name"
              placeholder="Layout name"
              value={label}
              maxLength={60}
              onChange={(e) => set(e.target.value)}
            />
            <button className="primary" disabled={!label.trim()}>
              Save layout
            </button>
          </form>
          {layouts.map((x: Layout) => (
            <div key={x.name} className="event">
              <div>
                <b>{x.name}</b>
                <p>{x.tabs.map((n) => names[n]).join(" · ")}</p>
              </div>
              <div className="spacer" />
              <button
                disabled={!x.tabs.every(usable9)}
                onClick={() => {
                  if (
                    confirm(
                      "Replace open tabs with this layout? Unsaved edits may be lost.",
                    )
                  )
                    layout9(x.tabs, x.pins);
                }}
              >
                Restore
              </button>
              <button
                onClick={() => {
                  if (confirm("Delete this layout?"))
                    save(layouts.filter((a: Layout) => a.name !== x.name));
                }}
              >
                Delete
              </button>
            </div>
          ))}
          <hr />
          <h2>Recently closed</h2>
          {!closed9.some(usable9) && <p>No closed tools yet.</p>}
          {closed9.filter(usable9).map((n: number) => (
            <button key={n} onClick={() => reopen9(n)}>
              Reopen {names[n]}
            </button>
          ))}
        </section>
        <section>
          <h2>Transfer preferences</h2>
          <p>
            Move favorites, shortcuts, startup and zoom between projects. Files
            contain tool numbers and preferences only.
          </p>
          <div className="bar">
            <button
              onClick={() =>
                download("preferences.json", { version: 1, ...current })
              }
            >
              Export preferences
            </button>
            <label className="control">
              Import preferences
              <input
                aria-label="Import preferences"
                type="file"
                hidden
                accept=".json"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  review(null);
                  fail("");
                  if (!f) return;
                  try {
                    if (f.size > 4096) throw Error();
                    review(transfer9(await f.text()));
                  } catch {
                    fail(
                      "Choose a valid preference file under 4 KiB with tools available in this mode.",
                    );
                  }
                }}
              />
            </label>
          </div>
          {error && <p role="alert">{error}</p>}
          {preview && (
            <>
              <h3>Review replacement</h3>
              <p>
                Favorites ·{" "}
                {preview.favorites.map((n) => names[n]).join(", ") || "None"}
              </p>
              <p>
                Startup ·{" "}
                {preview.home === null
                  ? "Last active screen"
                  : names[preview.home]}{" "}
                · {preview.scale}%
              </p>
              <p>
                Shortcuts ·{" "}
                {preview.keys
                  .map((n, i) => (n === null ? "" : i + 1 + " " + names[n]))
                  .filter(Boolean)
                  .join(", ") || "None"}
              </p>
              <button
                onClick={() => {
                  configure9(preview);
                  review(null);
                  toast("Preferences applied");
                }}
              >
                Apply preferences
              </button>
              <button onClick={() => review(null)}>Cancel</button>
            </>
          )}
          <hr />
          <button
            onClick={() => {
              if (
                confirm(
                  "Reset shortcuts, favorites, zoom and startup? Saved layouts will remain.",
                )
              )
                configure9(defaults9);
            }}
          >
            Reset preferences
          </button>
        </section>
      </div>
    </div>
  );
}
