import { stage, trace, readRecipe, type Stage } from "./recipe8";
import ByteView from "./ByteView";
import Decoder7 from "./Decoder7";
import { production } from "./mode";
import React, { useState as state, useRef, useMemo } from "react";
import { Copy, Download, ArrowRight, Play, Star } from "lucide-react";
import {
  timingDiff,
  normalizeDiff,
  stats,
  transform,
  compare,
  checked,
  steps,
  tools,
} from "./toolLogic";
import { useApp, toast, download, pref } from "./core";
import "./utilities.css";
function load(set: (s: string) => void) {
  return (
    <label className="control">
      Import text
      <input
        hidden
        type="file"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f && f.size <= 131072) set(await f.text());
          else toast("Maximum text file 128 KiB");
        }}
      />
    </label>
  );
}
function Select({ value, set, options }: any) {
  return (
    <select value={value} onChange={(e) => set(e.target.value)}>
      {options.map((x: string) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
}
function Transform({ box }: any) {
  const { bridge, docs = [], store, send } = useApp();
  const [text, put] = state(bridge?.text || ""),
    [other, extra] = state(""),
    [key, pick] = state(box ? tools[0] : steps[0]),
    [out, show] = state(""),
    [q, search] = state(""),
    [file, attach] = state<File>(),
    [chain, edit] = state<Stage[]>([]),
    [preview, inspect] = state<Awaited<ReturnType<typeof trace>>>(),
    [undo, before] = state<Stage[][]>([]),
    [redo, after] = state<Stage[][]>([]),
    [favs, fav] = pref("utilityStars", []),
    [history, record] = state<string[]>([]);
  function update(a: Stage[]) {
    before([...undo.slice(-30), chain]);
    edit(a);
    after([]);
  }
  const recipe = chain.length ? chain : [stage(key)];
  const revision = useRef(0);
  React.useEffect(() => {
    revision.current++;
    inspect(undefined);
    show("");
  }, [text, chain, key, file, other]);
  async function run() {
    const id = ++revision.current;
    try {
      if (box) {
        const result = checked(await transform(key, text, other, file));
        if (id === revision.current) {
          show(result);
          record([key, ...history.slice(0, 8)]);
        }
        return;
      }
      const r = await trace(text, recipe);
      if (id !== revision.current) return;
      inspect(r);
      show(r.error ? "" : (r.outputs.at(-1) ?? ""));
      if (!r.error)
        record([
          recipe
            .filter((x) => x.enabled)
            .map((x) => x.name)
            .join(" → "),
          ...history.slice(0, 8),
        ]);
    } catch {
      if (id !== revision.current) return;
      show("");
      toast("Unable to transform. Check input, format and size.");
    }
  }
  const suggestion = /^\s*[\[{]/.test(text)
    ? "JSON formatter"
    : /%[\da-f]{2}/i.test(text)
      ? "URL decode"
      : text.startsWith("<")
        ? "XML formatter"
        : "Base64 decode";
  return (
    <div className="utColumns">
      <section>
        {box ? (
          <>
            <input
              placeholder="Search 25 tools"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {[...tools]
              .sort(
                (a, b) => Number(favs.includes(b)) - Number(favs.includes(a)),
              )
              .filter((x) => x.toLowerCase().includes(q.toLowerCase()))
              .map((k) => (
                <button
                  className={"wide " + (k === key ? "chosen" : "")}
                  key={k}
                  onClick={() => {
                    pick(k);
                    show("");
                  }}
                >
                  {k}
                  {favs.includes(k) && " ★"}
                </button>
              ))}
          </>
        ) : (
          <>
            <h2>Transformation chain</h2>
            <Select value={key} set={pick} options={steps} />
            <button
              className="wide"
              disabled={chain.length >= 10}
              onClick={() => update([...chain, stage(key)])}
            >
              + Add step
            </button>
            {chain.map((x, i) => (
              <div key={i} className="bar">
                <button
                  aria-label={"Toggle step " + (i + 1)}
                  aria-pressed={x.enabled}
                  onClick={() =>
                    update(
                      chain.map((v, j) =>
                        j === i ? { ...v, enabled: !v.enabled } : v,
                      ),
                    )
                  }
                >
                  {x.enabled ? "On" : "Off"}
                </button>
                {i + 1}. {x.name}
                <button
                  disabled={!i}
                  onClick={() => {
                    let a = [...chain];
                    a.splice(i, 1);
                    a.splice(i - 1, 0, x);
                    update(a);
                  }}
                >
                  ↑
                </button>
                <button onClick={() => update(chain.filter((_, j) => j !== i))}>
                  ×
                </button>
              </div>
            ))}
            <hr />
            <div className="bar">
              <button
                disabled={!undo.length}
                onClick={() => {
                  after([...redo, chain]);
                  edit(undo.at(-1)!);
                  before(undo.slice(0, -1));
                }}
              >
                Undo
              </button>
              <button
                disabled={!redo.length}
                onClick={() => {
                  before([...undo, chain]);
                  edit(redo.at(-1)!);
                  after(redo.slice(0, -1));
                }}
              >
                Redo
              </button>
            </div>
            <button
              className="wide"
              onClick={() => {
                let name = prompt("Preset name");
                if (name)
                  store("preset", name, {
                    chain: recipe.map((x) => x.name),
                    disabled: recipe.map((x) => !x.enabled),
                  });
              }}
            >
              Save preset
            </button>
            <button
              className="wide"
              onClick={() =>
                download("recipe.json", { version: 1, steps: recipe })
              }
            >
              Export recipe
            </button>
            <label className="control">
              Import recipe
              <input
                aria-label="Import recipe"
                type="file"
                hidden
                accept=".json"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    if (f.size > 4096) throw Error();
                    update(readRecipe(await f.text()));
                  } catch {
                    toast(
                      "Invalid recipe. Select a version 1 recipe up to 4 KiB.",
                    );
                  }
                }}
              />
            </label>
            {docs
              .filter(
                (d: any) => d.kind === "preset" && Array.isArray(d.data?.chain),
              )
              .map((d: any) => (
                <button
                  className="wide"
                  key={d.id}
                  onClick={() =>
                    update(
                      d.data.chain
                        .slice(0, 10)
                        .map((name: string, j: number) => ({
                          name,
                          enabled: !d.data.disabled?.[j],
                        }))
                        .filter((x: Stage) => steps.includes(x.name)),
                    )
                  }
                >
                  {d.title}
                </button>
              ))}
          </>
        )}
      </section>
      <section>
        <div className="bar">
          <h2>{box ? key : chain.length ? chain.length + " steps" : key}</h2>
          {box && (
            <button
              title="Favorite"
              onClick={() =>
                fav(
                  favs.includes(key)
                    ? favs.filter((x: string) => x !== key)
                    : [...favs, key],
                )
              }
            >
              <Star fill={favs.includes(key) ? "orange" : "none"} />
            </button>
          )}
          <div className="spacer" />
          {load(put)}
          <button
            onClick={() => {
              put("");
              show("");
              extra("");
              record([]);
            }}
          >
            Clear
          </button>
          <button className="primary" onClick={() => run()}>
            <Play />
            {box ? "Run" : "Transform"}
          </button>
        </div>
        {key === "File checksum" && (
          <input type="file" onChange={(e) => attach(e.target.files?.[0])} />
        )}
        {["Regex tester", "Text difference"].includes(key) && (
          <textarea
            className="short"
            placeholder={
              key === "Regex tester"
                ? "Pattern without delimiters"
                : "Second text"
            }
            maxLength={131072}
            value={other}
            onChange={(e) => extra(e.target.value)}
          />
        )}
        <div className="utPair">
          <div>
            <h2>
              Input <small>{text.length} characters</small>
            </h2>
            <textarea
              placeholder={
                key.includes("Certificate")
                  ? "Paste a public PEM certificate"
                  : "Paste or import text"
              }
              maxLength={131072}
              value={text}
              onChange={(e) => put(e.target.value)}
            />
            {!box && (
              <Decoder7
                text={text}
                apply={(value: string) => {
                  put(value);
                  show("");
                }}
              />
            )}
          </div>
          <div>
            <h2>
              Output
              <button onClick={() => navigator.clipboard.writeText(out)}>
                <Copy /> Copy
              </button>
              <button onClick={() => download("output.txt", out)}>
                <Download />
              </button>
            </h2>
            <textarea readOnly value={out} placeholder="Results appear here" />
          </div>
        </div>
        <div className="bar">
          {text && !box && (
            <button onClick={() => pick(suggestion)}>Try {suggestion}</button>
          )}
          <button onClick={() => send(19, { left: text, right: out })}>
            Compare <ArrowRight />
          </button>
        </div>
        {!box && preview && (
          <div className="utMetric">
            <h2>Step previews</h2>
            {preview.outputs.map((v, i) => (
              <details key={i}>
                <summary style={{ cursor: "pointer", paddingBlock: 6 }}>
                  {i + 1} · {recipe[i]?.name} ·{" "}
                  {recipe[i]?.enabled ? v.length + " characters" : "Skipped"}
                </summary>
                <pre
                  style={{
                    overflow: "auto",
                    maxHeight: 140,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                  }}
                >
                  {v}
                </pre>
                <button onClick={() => put(v)}>
                  Use step {i + 1} as input
                </button>
              </details>
            ))}
            {preview.error && <p role="alert">{preview.error}</p>}
          </div>
        )}
        <p>
          Processing stays in this browser. Encoding is reversible. Hashes are
          one-way digests. Neither encrypts input. JWT signatures are not
          verified.
        </p>
        <hr />
        <h2>Operation history</h2>
        {history.map((x, i) => (
          <p key={i}>{x}</p>
        ))}
      </section>
    </div>
  );
}
function TimingDiff() {
  const { d } = useApp();
  const [ids, pick] = state(["", ""]);
  const rows = d.items;
  const [a, b] = ids.map((id) => rows.find((x: any) => x.id === id));
  const delta = a && b ? timingDiff(a, b) : null;
  return (
    <details>
      <summary>
        Compare recorded duration and size · current traffic page
      </summary>
      <div className="bar">
        {ids.map((id, i) => (
          <select
            key={i}
            aria-label={i ? "Revised record" : "Original record"}
            value={rows.some((r: any) => r.id === id) ? id : ""}
            onChange={(e) =>
              pick(ids.map((x, j) => (j === i ? e.target.value : x)))
            }
          >
            <option value="">{i ? "Revised record" : "Original record"}</option>
            {rows.map((r: any) => (
              <option key={r.id} value={r.id}>
                {r.id} · {r.method} · {r.status} · {r.ms} ms · {r.size} B
              </option>
            ))}
          </select>
        ))}
        {delta && (
          <strong>
            Revised minus original · {delta.ms ?? "Unavailable"} ms ·{" "}
            {delta.bytes ?? "Unavailable"} B
          </strong>
        )}
      </div>
      <p>
        Uses stored response metrics independently of pasted text. Size may
        differ from declared Content-Length.
      </p>
    </details>
  );
}
function Diff() {
  const { bridge, store, docs = [], send } = useApp(),
    [a, A] = state<string>(bridge?.left ?? bridge?.text ?? ""),
    [b, B] = state<string>(bridge?.right || ""),
    [mode, M] = state("Lines"),
    [inline, I] = state(false),
    [space, S] = state(false),
    [ends, E] = state(true),
    [collapse, C] = state(false),
    [ignore, G] = state(""),
    [q, Q] = state(""),
    [order, O] = state(true);
  const view = useRef<HTMLDivElement>(null),
    inputs = useRef<(HTMLTextAreaElement | null)[]>([]),
    [bytes, toggleBytes] = state(false),
    [sync, link] = state(false),
    [pos, position] = state(-1);
  const pending = useRef<number[]>([-1, -1]);
  const result = useMemo(() => {
    const norm = (s: string) =>
      normalizeDiff(s, mode, ignore, order, ends, space);
    try {
      return compare(norm(a), norm(b), mode);
    } catch {
      return null;
    }
  }, [a, b, mode, space, ends, ignore, order]);
  const r = result || [],
    n = (v: string) => v.split("\n").length - Number(v.endsWith("\n")),
    added = r.reduce((v, x) => v + (x.added ? n(x.value) : 0), 0),
    removed = r.reduce((v, x) => v + (x.removed ? n(x.value) : 0), 0),
    total = r.reduce((v, x) => v + x.value.length, 0),
    ratio = Math.round(
      100 *
        (1 -
          r.reduce(
            (v, x) => v + (x.removed || x.added ? x.value.length : 0),
            0,
          ) /
            (total || 1)),
    );
  React.useEffect(() => {
    position(-1);
    view.current
      ?.querySelector("[aria-current]")
      ?.removeAttribute("aria-current");
  }, [result, q, inline, collapse]);
  if (bytes) return <ByteView a={a} b={b} close={() => toggleBytes(false)} />;
  function move(dir: number) {
    let nodes = view.current?.querySelectorAll("mark") || [];
    if (!nodes.length) return;
    const next =
      ((pos < 0 && dir < 0 ? 0 : pos) + dir + nodes.length) % nodes.length;
    nodes[pos]?.removeAttribute("aria-current");
    position(next);
    nodes[next].setAttribute("aria-current", "true");
    nodes[next].scrollIntoView({ block: "center" });
  }
  return (
    <>
      <section>
        <div className="bar">
          <Select
            value={mode}
            set={M}
            options={[
              "Lines",
              "Characters",
              "Words",
              "JSON",
              "XML",
              "HTTP headers",
              "HTTP response",
              "HTTP body",
              "Binary metadata",
            ]}
          />
          {[
            ["Link scrolling", sync, link],
            ["Inline", inline, I],
            ["Collapse unchanged", collapse, C],
            ["Ignore spacing", space, S],
            ["Normalize EOL", ends, E],
            ["Sort JSON keys", order, O],
          ].map(([k, v, f]: any) => (
            <label key={k}>
              <input type="checkbox" checked={v} onChange={() => f(!v)} />
              {k}
            </label>
          ))}
          <input
            value={ignore}
            placeholder="Ignore keys or headers, CSV"
            onChange={(e) => G(e.target.value)}
          />
        </div>
        <TimingDiff />
        <div className="utPair">
          {[
            [a, A],
            [b, B],
          ].map(([x, set]: any, i) => (
            <div key={i}>
              <h2>
                {i ? "Revised" : "Original"}
                <div className="spacer" />
                {load(set)}
              </h2>
              <textarea
                maxLength={131072}
                className="short"
                value={x}
                placeholder="Paste response"
                ref={(el) => {
                  inputs.current[i] = el;
                }}
                onScroll={(e) => {
                  const src = e.currentTarget,
                    dst = inputs.current[1 - i];
                  if (!sync || !dst || src.scrollTop === pending.current[i]) {
                    pending.current[i] = -1;
                    return;
                  }
                  dst.scrollTop =
                    (src.scrollTop /
                      Math.max(1, src.scrollHeight - src.clientHeight)) *
                    (dst.scrollHeight - dst.clientHeight);
                  pending.current[1 - i] = dst.scrollTop;
                }}
                onChange={(e) => set(e.target.value)}
              />
            </div>
          ))}
        </div>
        <div className="bar">
          <button
            onClick={() => {
              let title = prompt(
                "Save comparison of non-sensitive samples only",
              );
              if (title) store("comparison", title, { a, b, mode });
            }}
          >
            Save session
          </button>
          <button onClick={() => toggleBytes(true)}>Compare bytes</button>
          <select
            value=""
            onChange={(e) => {
              const d = docs.find((x: any) => x.id === e.target.value)?.data;
              if (d) {
                A(d.a);
                B(d.b);
                M(d.mode);
              }
            }}
          >
            <option value="">Open session</option>
            {docs
              .filter(
                (x: any) =>
                  x.kind === "comparison" &&
                  typeof x.data.a === "string" &&
                  typeof x.data.b === "string",
              )
              .map((x: any) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
          </select>
          <button
            disabled={!result}
            onClick={() =>
              send(24, {
                text: ratio + "% similarity · +" + added + " −" + removed,
              })
            }
          >
            Record metrics
          </button>
        </div>
      </section>
      <section>
        {!result ? (
          "Check the selected format or reduce input size."
        ) : (
          <>
            <div className="bar">
              <strong>{ratio}% similarity</strong> · +{added} / −{removed} line
              fragments · Δ{" "}
              {new TextEncoder().encode(b).length -
                new TextEncoder().encode(a).length}{" "}
              bytes
              <div className="spacer" />
              <input
                placeholder="Find changes"
                value={q}
                onChange={(e) => Q(e.target.value)}
              />
              <small aria-live="polite">
                {pos < 0 ? "" : pos + 1 + " / "}
                {
                  r.filter((x) => (x.added || x.removed) && x.value.includes(q))
                    .length
                }{" "}
                changes
              </small>
              <button onClick={() => move(-1)}>Previous</button>
              <button onClick={() => move(1)}>Next</button>
            </div>
            <div ref={view} className="utDiff">
              {r.map((x, i) =>
                x.added || x.removed
                  ? (!q || x.value.includes(q)) && (
                      <div
                        key={i}
                        style={{
                          display: "grid",
                          gridTemplateColumns: inline ? "1fr" : "1fr 1fr",
                        }}
                      >
                        <mark
                          style={{
                            gridColumn: x.added && !inline ? 2 : 1,
                            background: x.added ? "#0dc88a25" : "#ff505026",
                          }}
                        >
                          {x.added ? "+ " : "− "}
                          {x.value}
                        </mark>
                      </div>
                    )
                  : !collapse && (
                      <div key={i} className={inline ? "" : "utPair"}>
                        <span>{x.value}</span>
                        {!inline && <span>{x.value}</span>}
                      </div>
                    ),
              )}
            </div>
          </>
        )}
      </section>
    </>
  );
}
function Bars({ data }: { data: [string, number][] }) {
  return (
    <>
      {data.slice(0, 14).map(([k, n]) => (
        <div className="utBar" key={k}>
          <code>{k}</code>
          <div style={{ width: (70 * n) / data[0][1] + "%" }} />
          <b>{n}</b>
        </div>
      ))}
    </>
  );
}
function Tokens() {
  const [text, updateText] = state(""),
    [hidden, hide] = state(true),
    [raw, run] = state("");
  function set(v: string) {
    updateText(v);
    run("");
  }
  const s = useMemo(() => stats(raw), [raw]);
  return (
    <>
      <section>
        <div className="bar">
          {load(set)}
          {!production && (
            <button
              onClick={() => {
                set(
                  Array.from({ length: 100 }, () => crypto.randomUUID()).join(
                    "\n",
                  ),
                );
                hide(false);
              }}
            >
              Synthetic UUIDs
            </button>
          )}
          <button onClick={() => hide(!hidden)}>
            {hidden ? "Reveal" : "Mask"}
          </button>
          <button
            onClick={() => {
              set("");
              run("");
            }}
          >
            Clear data
          </button>
          <div className="spacer" />
          <button
            className="primary"
            onClick={() => {
              try {
                run(checked(text));
                hide(true);
              } catch {
                toast("Limit 128 KiB");
              }
            }}
          >
            Analyze
          </button>
        </div>
        <textarea
          className="short"
          maxLength={131072}
          style={hidden ? ({ WebkitTextSecurity: "disc" } as any) : {}}
          placeholder="One authorized sample per line"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        <p>
          Analysis stays in memory. Shannon entropy measures pooled character
          frequencies in bits per character. A high estimate alone cannot
          establish unpredictability or cryptographic security. Small or
          correlated samples can bias estimates. Position counts cover the first
          24 characters.
        </p>
        <div className="bar">
          {Object.entries({
            Samples: s.n,
            Unique: s.unique,
            Duplicates: s.duplicates,
            Entropy: s.entropy.toFixed(3),
            Alphabet: s.freq.length,
            Min: s.min,
            Max: s.max,
            Mean: s.average.toFixed(2),
          }).map(([k, v]) => (
            <div className="utMetric" key={k}>
              {k}
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      </section>
      {raw && (
        <div className="utPair">
          <section>
            <h2>Character frequency · top 14</h2>
            <Bars data={s.freq} />
          </section>
          <section>
            <h2>Position heatmap · first 24</h2>
            <div style={{ overflow: "auto" }}>
              {s.freq.slice(0, 14).map(([c]) => (
                <div
                  key={c}
                  className="bar"
                  style={{ flexWrap: "nowrap", gap: 2 }}
                >
                  <code style={{ width: 20 }}>{c}</code>
                  {s.positions.map((m, i) => {
                    const count = m.find(([v]) => v === c)?.[1] || 0;
                    return (
                      <span
                        key={i}
                        title={"Position " + (i + 1) + " · " + count}
                        style={{
                          height: 16,
                          width: 17,
                          background:
                            "rgba(47,127,255," +
                            (count ? 0.25 + (0.75 * count) / s.n : 0.04) +
                            ")",
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </section>
          <section>
            <h2>Sample length</h2>
            <Bars data={s.lengths} />
          </section>
          <section>
            <h2>Copies per unique sample</h2>
            <Bars data={s.copies} />
          </section>
          <section>
            <h2>Repeated character pairs</h2>
            {s.pairs.length ? (
              <Bars data={s.pairs} />
            ) : (
              <p>No repeated pairs.</p>
            )}
          </section>
          <section>
            <h2>Character balance</h2>
            <p>Observed entropy {s.entropy.toFixed(3)} bits per character</p>
            <progress
              style={{ width: "100%" }}
              value={s.entropy}
              max={Math.log2(s.freq.length) || 1}
            />
            <p>
              Uniform reference {Math.log2(s.freq.length).toFixed(3)} bits
              across the observed alphabet.
            </p>
            <p>
              {s.chi === null
                ? "A chi-square comparison needs two symbols and at least five expected occurrences per symbol."
                : "Pearson χ² = " +
                  s.chi.toFixed(2) +
                  " under equal expected frequencies. This descriptive comparison assumes independent draws. No significance or security verdict is implied."}
            </p>
          </section>
        </div>
      )}
    </>
  );
}
export default function Utilities() {
  const { page } = useApp();
  return (
    <div className="utility" key={page}>
      {page === 19 ? (
        <Diff />
      ) : page === 20 ? (
        <Tokens />
      ) : (
        <Transform box={page === 26} />
      )}
    </div>
  );
}
