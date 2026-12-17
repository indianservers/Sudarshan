import { useState, useRef } from "react";
import { useApp, toast } from "./core";
import { inspect, pointer, type Pair } from "./httpInspect9";
import { smartLayers } from "./byteLayers";
import "./inspector9.css";

function Tree({ value, path = "" }: { value: any; path?: string }) {
  const [show, expand] = useState(25);
  if (value === null || typeof value !== "object")
    return (
      <div>
        <b>{path || "Root"}</b> · <code>{JSON.stringify(value)}</code>
      </div>
    );
  const keys = Object.keys(value);
  return (
    <details open={!path}>
      <summary>
        {path || "Root"} · {Array.isArray(value) ? "Array" : "Object"} (
        {keys.length})
      </summary>
      {keys.slice(0, show).map((k) => (
        <Tree key={k} path={path + "/" + pointer(k)} value={value[k]} />
      ))}
      {keys.length > show && (
        <button onClick={() => expand(show + 25)}>Show more fields</button>
      )}
    </details>
  );
}
function List({
  title,
  rows,
  reveal,
  duplicates,
}: {
  title: string;
  rows: Pair[];
  reveal: boolean;
  duplicates?: Set<string>;
}) {
  const [limit, more] = useState(30);
  return (
    <div>
      <h3>
        {title} · {rows.length}
      </h3>
      {rows.slice(0, limit).map(([k, v], i) => (
        <div className="h9pair" key={i}>
          <b>
            {k || "(empty)"} {duplicates?.has(k) && <small>Repeated</small>}
          </b>
          <code>{reveal ? v : "••••"}</code>
        </div>
      ))}
      {rows.length > limit && (
        <button onClick={() => more(limit + 30)}>Show more</button>
      )}
    </div>
  );
}
export default function Inspector9() {
  const { bridge } = useApp();
  const [raw, set] = useState<string>(
      typeof bridge?.text === "string" ? bridge.text : "",
    ),
    [data, result] = useState<ReturnType<typeof inspect>>(),
    [error, warn] = useState(""),
    [reveal, unmask] = useState(false),
    [layers, decode] = useState<ReturnType<typeof smartLayers>>([]);
  const ref = useRef<HTMLTextAreaElement>(null);
  function change(text: string) {
    set(text);
    result(undefined);
    warn("");
    decode([]);
    unmask(false);
  }
  function run() {
    try {
      result(inspect(raw));
      warn("");
    } catch (e) {
      warn((e as Error).message);
    }
  }
  function selected() {
    const el = ref.current!;
    const value = el.value.slice(el.selectionStart, el.selectionEnd);
    if (!value) return toast("Select encoded text in the message first.");
    try {
      const out = smartLayers(value);
      decode(out);
      if (!out.length) toast("No supported text encoding detected.");
    } catch {
      toast("Selection too large.");
    }
  }
  return (
    <div className="inspect9">
      <h1>Message Inspector</h1>
      <p>
        Paste a text HTTP request or response. Raw input and decoded selections
        stay visible in this tab. Use sanitized examples.
      </p>
      <div className="h9layout">
        <section>
          <div className="bar">
            <h2>HTTP message</h2>
            <div className="spacer" />
            <button onClick={() => change("")}>Clear</button>
          </div>
          <textarea
            ref={ref}
            aria-label="HTTP message"
            spellCheck={false}
            autoComplete="off"
            value={raw}
            onChange={(e) => change(e.target.value)}
            placeholder={"GET /items?page=1 HTTP/1.1\nHost: shop.example"}
          />
          <div className="bar">
            <button className="primary" disabled={!raw} onClick={run}>
              Inspect locally
            </button>
            <button onClick={selected}>Decode selection</button>
          </div>
          {error && <p role="alert">{error}</p>}
          {layers.map(({ kind, value }, i) => (
            <div key={i}>
              <h3>
                {i + 1} · {kind}
              </h3>
              <code>{value}</code>
            </div>
          ))}
          <p>
            128 KiB maximum. Byte counts use UTF-8 and normalized LF line
            endings. No decompression, dechunking or network requests.
          </p>
        </section>
        <section>
          <div className="bar">
            <h2>Parsed message</h2>
            <div className="spacer" />
            {data && (
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      JSON.stringify(data.summary, null, 2),
                    );
                    toast("Copied counts and length status only.");
                  } catch {
                    toast("Clipboard unavailable.");
                  }
                }}
              >
                Copy safe summary
              </button>
            )}
          </div>
          {!data ? (
            <p>
              Inspect a message to see its structure. Field values start masked.
            </p>
          ) : (
            <>
              <div className="bar">
                <strong>
                  {data.summary.kind} · {data.summary.bodyBytes} B body
                </strong>
                <button onClick={() => unmask(!reveal)}>
                  {reveal ? "Hide values" : "Reveal values"}
                </button>
              </div>
              {reveal && <code>{data.line}</code>}
              <p>
                Content-Length · {data.summary.lengthState}{" "}
                {reveal && data.declared.join(", ")}
              </p>
              <List
                title="Header fields"
                rows={data.fields}
                duplicates={data.repeats}
                reveal={reveal}
              />
              <List
                title="Query parameters"
                rows={data.query}
                reveal={reveal}
              />
              <List title="Form fields" rows={data.form} reveal={reveal} />
              <List
                title="Cookie inventory"
                rows={data.cookies}
                reveal={reveal}
              />
              {data.multipart.length > 0 && (
                <List
                  title="Multipart sections"
                  rows={data.multipart.map((m) => [
                    m.name,
                    (reveal ? m.file + " " + m.mime : "Masked") +
                      " · " +
                      m.size +
                      " B",
                  ])}
                  reveal={true}
                />
              )}
              {data.invalid && <p role="alert">Invalid JSON body.</p>}
              {data.json !== undefined && (
                <>
                  <h3>JSON Pointer tree</h3>
                  {reveal ? (
                    <Tree value={data.json} />
                  ) : (
                    <p>Reveal values to browse the JSON tree.</p>
                  )}
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
