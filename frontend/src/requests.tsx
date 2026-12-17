import React, { useState, useRef, useEffect } from "react";
import { useApp, date, toast, names, download } from "./core";
import {
  methods,
  paths,
  definitions,
  pairs,
  safeSave,
  checkFields,
} from "./requestData";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import Worker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import "monaco-editor/esm/vs/basic-languages/xml/xml.contribution";
import { buildSchema, parse, validate } from "graphql";
import { encodeForm } from "./requestData";
import {
  FolderOpen,
  Play,
  Save,
  Plus,
  Columns2,
  FileClock,
  Trash2,
  Shield,
  Copy,
  ArrowRight,
  BookOpen,
} from "lucide-react";
import "./requests.css";
(self as any).MonacoEnvironment = { getWorker: () => new Worker() };
const gql =
  "type Product { name: String stock: Int } type Query { product: Product }";
const blank = {
  title: "Read products",
  path: "/products",
  method: "GET",
  body: "",
  type: "application/json",
  headers: "Accept: application/json",
  params: "",
  folder: "Lab requests",
  notes: "",
  tags: "",
  expected: 200,
  contains: "",
  maxMs: 3000,
  timeout: 5,
  fields: "",
  variables: "{}",
  schema: gql,
  session: "",
  id: "",
};
function example(path: string) {
  const graphql = path === "/graphql",
    soap = path === "/soap",
    validate = path === "/validate";
  return {
    ...blank,
    path,
    title: path.slice(1) || "Lab request",
    method: graphql || soap || validate ? "POST" : "GET",
    type: soap ? "text/xml" : "application/json",
    body: graphql
      ? "query { product { name stock } }"
      : soap
        ? '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><GetProduct/></soap:Body></soap:Envelope>'
        : validate
          ? '{"value": 42}'
          : "",
  };
}
function Code({ value, edit, lang = "plaintext" }: any) {
  const ref = useRef<HTMLDivElement>(null),
    editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null),
    cb = useRef(edit),
    { dark } = useApp();
  cb.current = edit;
  useEffect(() => {
    const e = monaco.editor.create(ref.current!, {
      value,
      language: lang,
      theme: dark ? "vs-dark" : "vs",
      readOnly: !edit,
      automaticLayout: true,
      minimap: { enabled: false },
      links: false,
      wordWrap: "on",
      scrollBeyondLastLine: false,
      lineNumbersMinChars: 3,
      padding: { top: 12 },
      fontSize: 13,
    });
    editor.current = e;
    e.onDidChangeModelContent(() => cb.current?.(e.getValue()));
    return () => {
      const m = e.getModel();
      e.dispose();
      m?.dispose();
      editor.current = null;
    };
  }, [dark, lang]);
  useEffect(() => {
    if (editor.current?.getValue() !== value) editor.current?.setValue(value);
  }, [value]);
  return <div ref={ref} className="rq-code" />;
}
function Fields({ data, update, keys }: any) {
  return (
    <div className="rq-fields">
      {keys.map((k: string) => (
        <label key={k}>
          {(
            {
              maxMs: "Maximum time (ms)",
              fields: 'Expected JSON fields, e.g. {"stock":"number"}',
              expected: "Expected HTTP status",
              contains: "Required response text",
              timeout: "Timeout (seconds)",
              ttl: "Duration (minutes)",
            } as any
          )[k] || k}
          <input
            value={data[k]}
            type={typeof data[k] === "number" ? "number" : "text"}
            maxLength={200}
            onChange={(e) =>
              update({
                [k]:
                  typeof data[k] === "number"
                    ? +e.target.value
                    : e.target.value,
              })
            }
          />
        </label>
      ))}
    </div>
  );
}
function Sessions() {
  const { docs, store, remove } = useApp();
  const [s, set] = useState({
      name: "Local trial",
      mode: "Bearer",
      ttl: 15,
      environment: "Lab",
      variables: "",
    }),
    [secret, input] = useState(""),
    [tick, clock] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => clock(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="columns">
      <section>
        <h2>
          <Shield />
          Synthetic session
        </h2>
        <Fields
          data={s}
          update={(x: any) => set({ ...s, ...x })}
          keys={["name", "environment", "ttl", "variables"]}
        />
        <select
          value={s.mode}
          onChange={(e) => set({ ...s, mode: e.target.value })}
        >
          {["Bearer", "API key", "Basic", "Test cookie"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input
          type="password"
          autoComplete="off"
          placeholder="Synthetic value"
          value={secret}
          onChange={(e) => input(e.target.value)}
        />
        <p>
          Local simulation. Only the profile and expiry are saved. The value is
          discarded on creation and never sent.
        </p>
        <button
          className="primary"
          disabled={!secret || !s.name || s.ttl < 1 || s.ttl > 1440}
          onClick={async () => {
            try {
              safeSave(s);
              pairs(s.variables);
              await store("session", s.name, {
                ...s,
                expires: Date.now() + s.ttl * 60000,
              });
              input("");
            } catch {
              toast("Check name, variables and credential fields");
            }
          }}
        >
          Create profile
        </button>
      </section>
      <section>
        <h2>Test profiles</h2>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Expires UTC</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {docs
              .filter((x: any) => x.kind === "session")
              .map((x: any) => (
                <tr key={x.id}>
                  <td>
                    {x.title}
                    <p>{x.data.environment}</p>
                  </td>
                  <td>{x.data.mode}</td>
                  <td>
                    {x.data.expires > tick
                      ? date(x.data.expires / 1000)
                      : "Expired"}
                  </td>
                  <td>
                    <button
                      onClick={() =>
                        store(
                          "session",
                          x.title,
                          {
                            ...x.data,
                            expires: Date.now() + x.data.ttl * 60000,
                          },
                          x.id,
                        )
                      }
                    >
                      Refresh
                    </button>
                    <button onClick={() => remove(x.id)}>Revoke</button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
type Sample = {
  status: number;
  ms: number;
  size: number;
  headers: Record<string, string>;
  body: string;
  checks?: {
    expected: number;
    maxMs: number;
    contains: string;
    fields: string;
    valid: boolean;
  };
};
function ResponseAnalysis({
  result: r,
  previous: before,
}: {
  result: Sample;
  previous?: Sample;
}) {
  const format = (x: unknown): string =>
    Array.isArray(x)
      ? "array (" + x.length + " items)"
      : x === null
        ? "null"
        : typeof x === "object"
          ? "object (" + Object.keys(x as object).length + " fields)"
          : typeof x;
  const media = r.headers["content-type"]?.split(";")[0] || "unspecified";
  let shape = r.body ? "Non-JSON body" : "Empty body";
  let fields: [string, string][] = [];
  if (r.body)
    try {
      const decoded = JSON.parse(r.body);
      shape = "JSON " + format(decoded);
      if (decoded && typeof decoded === "object") {
        fields = Object.entries(decoded)
          .slice(0, 12)
          .map(([k, v]) => [k, format(v)]);
      }
    } catch {
      if (media.includes("json")) shape = "Invalid JSON";
    }
  const checks = r.checks;
  const assertions: [string, boolean][] = [];
  if (checks) {
    assertions.push(
      ["Expected HTTP " + checks.expected, r.status === checks.expected],
      ["Within " + checks.maxMs + " ms", r.ms <= checks.maxMs],
    );
    if (checks.contains)
      assertions.push([
        "Contains required text",
        r.body.includes(checks.contains),
      ]);
    if (checks.fields.trim())
      assertions.push(["Required JSON field types", checks.valid]);
  }
  const delta = (n: number) => (n === 0 ? "Unchanged" : (n > 0 ? "+" : "") + n);
  return (
    <div style={{ maxHeight: "45vh", overflow: "auto", marginBottom: 12 }}>
      <table>
        <thead>
          <tr>
            <th>Metric</th>
            <th>Current</th>
            <th>vs. previous</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Status</td>
            <td>{r.status}</td>
            <td>
              {before
                ? before.status === r.status
                  ? "Unchanged"
                  : before.status + " → " + r.status
                : "—"}
            </td>
          </tr>
          <tr>
            <td>Time (ms)</td>
            <td>{r.ms}</td>
            <td>{before ? delta(r.ms - before.ms) : "—"}</td>
          </tr>
          <tr>
            <td>Size (B)</td>
            <td>{r.size}</td>
            <td>{before ? delta(r.size - before.size) : "—"}</td>
          </tr>
        </tbody>
      </table>
      {before && (
        <p>
          {before.body === r.body ? "Body unchanged" : "Body changed"} ·{" "}
          {before.size === r.size
            ? "Same size"
            : delta(r.size - before.size) + " B"}
        </p>
      )}
      <h2>Assertions</h2>
      {checks ? (
        <table>
          <tbody>
            {assertions.map(([name, pass]) => (
              <tr key={name}>
                <td>{name}</td>
                <td>
                  <span className={pass ? "tag t2" : "tag t5"}>
                    {pass ? "Pass" : "Fail"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>Only the overall result is retained for historical runs.</p>
      )}
      <h2>Body structure</h2>
      <p>
        {media} · {shape}
      </p>
      {!!fields.length && (
        <table>
          <thead>
            <tr>
              <th>Top-level key (up to 12)</th>
              <th>Type</th>
            </tr>
          </thead>
          <tbody>
            {fields.map(([name, type]) => (
              <tr key={name}>
                <td>{name}</td>
                <td>{type}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
export default function Requests() {
  const { page, p, docs, history, store, remove, send, bridge, execute } =
    useApp();
  const [list, change] = useState<any[]>([blank]),
    [index, pick] = useState(0),
    [panel, tab] = useState("Body"),
    [view, show] = useState("Body"),
    [filter, search] = useState(""),
    [stack, layout] = useState(false),
    [running, busy] = useState(false),
    [ops, preview] = useState<any[]>([]),
    [error, fail] = useState("");
  const ctrl = useRef<AbortController | null>(null);
  const d = list[index],
    result = d.result,
    isGql = d.path === "/graphql",
    api = page === 22;
  function update(x: any) {
    change((items) => items.map((v, i) => (i === index ? { ...v, ...x } : v)));
  }
  function open(x: any) {
    if (list.length >= 12) return toast("Close a request tab first");
    change([...list, x]);
    pick(list.length);
    tab("Body");
    fail("");
  }
  useEffect(() => () => ctrl.current?.abort(), []);
  useEffect(() => {
    if (!bridge) return;
    const x = bridge.request || bridge;
    if (x.path || x.draft) {
      const path = x.path || "/products";
      change([
        x.draft
          ? { ...blank, ...x.draft }
          : {
              ...example(path),
              method: x.method || "GET",
              body: x.body ?? example(path).body,
            },
      ]);
      pick(0);
    }
  }, [bridge]);
  const matches = (x: string) => x.toLowerCase().includes(filter.toLowerCase());
  const saved = docs.filter(
    (x: any) =>
      x.kind === "request" &&
      x.data.draft &&
      matches(x.title + " " + x.data.draft.folder + " " + x.data.draft.tags),
  );
  const profiles = docs.filter(
    (x: any) => x.kind === "session" && x.data.expires > Date.now(),
  );
  const menu = (
    <>
      <input
        placeholder="Search collections"
        value={filter}
        onChange={(e) => search(e.target.value)}
      />
      {Array.from(
        new Set<string>(saved.map((x: any) => x.data.draft.folder)),
      ).map((folder) => (
        <div key={folder}>
          <h2>
            <FolderOpen />
            {folder}
          </h2>
          {saved
            .filter((x: any) => x.data.draft.folder === folder)
            .map((x: any) => (
              <div className="bar" key={x.id}>
                <button
                  onClick={() => {
                    const draft = { ...x.data.draft, id: x.id };
                    if (page === 13) send(12, { request: { draft } });
                    else open(draft);
                  }}
                >
                  <span className="badge">{x.data.draft.method}</span>
                  {x.title}
                </button>
                {page === 13 && (
                  <button
                    title="Remove request"
                    onClick={() => {
                      if (confirm("Remove request?")) remove(x.id);
                    }}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            ))}
        </div>
      ))}
      {!saved.length && <p>No matching saved requests.</p>}
    </>
  );
  async function run(save = false) {
    fail("");
    try {
      if (!paths.includes(d.path))
        throw Error(
          "Choose a bundled lab path. Imported hosts cannot be contacted.",
        );
      let body = d.body;
      const profile = profiles.find((v: any) => v.id === d.session);
      if (d.session && !profile) throw Error("Session expired or revoked");
      const vars = pairs(profile?.data.variables || "");
      body = body.replace(
        /\{\{([a-zA-Z0-9_-]+)\}\}/g,
        (_: string, k: string) => vars[k] ?? "",
      );
      if (isGql) {
        const issues = validate(buildSchema(d.schema), parse(body));
        if (issues.length)
          throw Error("Query does not match the imported schema");
        body = JSON.stringify({
          query: body,
          variables: JSON.parse(d.variables),
        });
      } else if (body && d.type === "application/json") JSON.parse(body);
      else if (
        body &&
        d.type.includes("xml") &&
        (/<!DOCTYPE/i.test(body) ||
          new DOMParser()
            .parseFromString(body, "application/xml")
            .querySelector("parsererror"))
      )
        throw Error("Invalid XML");
      const encoded = encodeForm(body, d.type);
      body = encoded.body;
      const headers = { ...pairs(d.headers), "Content-Type": encoded.type };
      const request = {
        method: d.method,
        path: d.path,
        body,
        headers,
        params: pairs(d.params),
        confirmed: false,
        timeout: d.timeout,
        expected: d.expected,
        contains: d.contains,
        maxMs: d.maxMs,
      };
      const { result, previous, ...draft } = d;
      safeSave({ request, draft });
      if (save) {
        const id = await store(
          "request",
          d.title,
          { request, draft },
          d.id || undefined,
        );
        update({ id });
        toast("Request saved");
        return;
      }
      if (!["GET", "HEAD", "OPTIONS"].includes(d.method)) {
        if (!confirm("Send " + d.method + " to the local lab?")) return;
        request.confirmed = true;
      }
      ctrl.current = new AbortController();
      busy(true);
      const x = await execute(request, ctrl.current.signal);
      let valid = false;
      try {
        valid = checkFields(x.body, d.fields);
      } catch {}
      const checks = {
        expected: d.expected,
        maxMs: d.maxMs,
        contains: d.contains,
        fields: d.fields,
        valid,
      };
      update({
        result: { ...x, passed: x.passed && valid, checks },
        previous: result,
      });
      show("Body");
    } catch (e: any) {
      fail(
        e.name === "AbortError"
          ? "Cancelled"
          : e instanceof SyntaxError
            ? "Invalid JSON"
            : e.message?.length < 120
              ? e.message
              : "Unable to run this request",
      );
    } finally {
      busy(false);
    }
  }
  async function load(file?: File) {
    if (!file) return;
    try {
      if (file.size > 262144) throw Error();
      const s = await file.text();
      if (/\.graphqls?$|\.gql$/i.test(file.name)) {
        const schema = buildSchema(s);
        update({ ...example("/graphql"), schema: s });
        preview(
          Object.keys(schema.getQueryType()?.getFields() || {}).map(
            (operation) => ({ path: "/graphql", method: "POST", operation }),
          ),
        );
        return;
      }
      if (/\.wsdl$/i.test(file.name)) {
        if (/<!DOCTYPE/i.test(s)) throw Error();
        const xml = new DOMParser().parseFromString(s, "application/xml");
        if (xml.querySelector("parsererror")) throw Error();
        const names = Array.from(xml.getElementsByTagNameNS("*", "operation"))
          .map((x) => x.getAttribute("name"))
          .filter((x) => x && /^\w+$/.test(x));
        if (!names.length) throw Error();
        preview(
          names
            .slice(0, 200)
            .map((operation) => ({ path: "/soap", method: "POST", operation })),
        );
        return;
      }
      preview(definitions(s));
    } catch {
      toast("Cannot preview file. Use a valid definition under 256 KB.");
    }
  }
  const inputTabs = [
    "Body",
    "Headers",
    "Params",
    "Session",
    "Checks",
    "Details",
    ...(isGql ? ["Variables", "Schema"] : []),
  ];
  const key = panel.toLowerCase();
  return (
    <div className="rq">
      <div className="heading">
        <h1>{names[page]}</h1>
        <span className="badge">Local lab</span>
        <div className="spacer" />
        {[
          [12, "Request"],
          [13, "Collections"],
          [14, "History"],
          [21, "Sessions"],
          [22, "API"],
        ].map(([n, label]) => (
          <button
            key={n}
            className={page === n ? "chosen" : ""}
            onClick={() => send(n, {})}
          >
            {label}
          </button>
        ))}
      </div>
      {page === 21 ? (
        <Sessions />
      ) : page === 13 ? (
        <section>{menu}</section>
      ) : page === 14 ? (
        <section>
          <div className="bar">
            <input
              placeholder="Search history"
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
            <button
              onClick={() =>
                download(
                  "checks.json",
                  history.map(({ status, t, path, ms, passed }: any) => ({
                    status,
                    t,
                    path,
                    ms,
                    passed,
                  })),
                )
              }
            >
              Export checks
            </button>
          </div>
          <table>
            <thead>
              <tr>
                {[
                  "Time UTC",
                  "Operation",
                  "Status",
                  "Time",
                  "Checks",
                  "Actions",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history
                .filter((x: any) =>
                  matches(x.method + " " + x.path + " " + x.status),
                )
                .map((x: any) => (
                  <tr key={x.id}>
                    <td>{date(x.t)}</td>
                    <td>
                      {x.method} {x.path}
                    </td>
                    <td>{x.status}</td>
                    <td>{x.ms} ms</td>
                    <td>{x.passed ? "Passed" : "Review"}</td>
                    <td>
                      <button
                        onClick={() =>
                          send(12, { path: x.path, method: x.method })
                        }
                      >
                        Open template
                      </button>
                      <button onClick={() => send(24, { text: x.body })}>
                        Evidence
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {!history.length && <p>Run a lab request to populate history.</p>}
        </section>
      ) : (
        <>
          <div className="bar rq-tabs">
            {list.map((x, i) => (
              <div key={i}>
                <button
                  disabled={running}
                  className={index === i ? "chosen" : ""}
                  onClick={() => {
                    pick(i);
                    tab("Body");
                    fail("");
                  }}
                >
                  {x.title}
                </button>
                {list.length > 1 && (
                  <button
                    disabled={running}
                    onClick={() => {
                      change(list.filter((_, j) => i !== j));
                      pick(0);
                      tab("Body");
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            <button
              title="New request"
              disabled={running}
              onClick={() => open(blank)}
            >
              <Plus />
            </button>
          </div>
          <div className="rq-grid">
            <section className="rq-side">
              {api && (
                <>
                  <h2>
                    <BookOpen />
                    API definitions
                  </h2>
                  <label className="control">
                    Import definition
                    <input
                      type="file"
                      hidden
                      onChange={(e) => load(e.target.files?.[0])}
                    />
                  </label>
                  <p>OpenAPI, Postman, HAR, SDL or WSDL. Preview only.</p>
                  {ops.length > 0 && (
                    <button onClick={() => send(40, { ops })}>
                      Review paths
                    </button>
                  )}
                  {ops.length > 0 && (
                    <button
                      onClick={() =>
                        store("definition", "API preview", { ops })
                      }
                    >
                      Save preview
                    </button>
                  )}
                  {docs
                    .filter((x: any) => x.kind === "definition")
                    .map((x: any) => (
                      <button key={x.id} onClick={() => preview(x.data.ops)}>
                        {x.title}
                      </button>
                    ))}
                  {ops.map((x, i) => (
                    <button
                      key={i}
                      disabled={!paths.includes(x.path)}
                      onClick={() => {
                        const draft = example(x.path);
                        if (x.path === "/soap" && x.operation)
                          draft.body = draft.body.replace(
                            "GetProduct",
                            x.operation,
                          );
                        if (x.path === "/graphql") draft.schema = d.schema;
                        open({ ...draft, method: x.method });
                      }}
                    >
                      {x.method} {x.operation || x.path}
                    </button>
                  ))}
                  <hr />
                </>
              )}
              <h2>
                <FolderOpen />
                Collections
              </h2>
              {menu}
              <hr />
              <h2>
                <FileClock />
                Recent runs
              </h2>
              {history.slice(0, 6).map((x: any) => (
                <button
                  key={x.id}
                  onClick={() =>
                    open({ ...example(x.path), method: x.method, result: x })
                  }
                >
                  {x.status} {x.path}
                </button>
              ))}
            </section>
            <div>
              <section>
                <div className="bar">
                  <input
                    aria-label="Request title"
                    value={d.title}
                    maxLength={80}
                    onChange={(e) => update({ title: e.target.value })}
                  />
                  <div className="spacer" />
                  <button title="Stack editors" onClick={() => layout(!stack)}>
                    <Columns2 />
                  </button>
                  <button
                    disabled={running}
                    onClick={() =>
                      open({ ...d, id: "", title: d.title + " copy" })
                    }
                  >
                    <Copy />
                    Duplicate
                  </button>
                  <button disabled={running} onClick={() => run(true)}>
                    <Save />
                    Save
                  </button>
                </div>
                <div className="bar rq-url">
                  <select
                    aria-label="HTTP method"
                    value={d.method}
                    onChange={(e) => update({ method: e.target.value })}
                  >
                    {methods.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                  <code>http://127.0.0.1:8877</code>
                  <select
                    aria-label="Lab path"
                    value={d.path}
                    onChange={(e) => {
                      update(example(e.target.value));
                      update({ result: null });
                      tab("Body");
                    }}
                  >
                    {!paths.includes(d.path) && <option>{d.path}</option>}
                    {paths.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                  <button
                    className="primary"
                    onClick={() => (running ? ctrl.current?.abort() : run())}
                  >
                    <Play />
                    {running ? "Cancel" : "Send"}
                  </button>
                </div>
                {error && <p role="alert">{error}</p>}
              </section>
              <div className={"rq-panes " + (stack ? "stack" : "")}>
                <section>
                  <h2>Request</h2>
                  <div className="bar">
                    {inputTabs.map((x) => (
                      <button
                        key={x}
                        className={x === panel ? "chosen" : ""}
                        onClick={() => tab(x)}
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                  {panel === "Details" ? (
                    <Fields
                      data={d}
                      update={update}
                      keys={["folder", "notes", "tags"]}
                    />
                  ) : panel === "Session" ? (
                    <>
                      <p>
                        Local test variables only. Use double braces in the
                        request body.
                      </p>
                      <select
                        value={d.session}
                        onChange={(e) => update({ session: e.target.value })}
                      >
                        <option value="">No session</option>
                        {profiles.map((x: any) => (
                          <option value={x.id} key={x.id}>
                            {x.title}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : panel === "Checks" ? (
                    <Fields
                      data={d}
                      update={update}
                      keys={[
                        "expected",
                        "contains",
                        "maxMs",
                        "timeout",
                        "fields",
                      ]}
                    />
                  ) : (
                    <>
                      {panel === "Body" && !isGql && (
                        <div className="bar">
                          <select
                            value={d.type}
                            onChange={(e) => update({ type: e.target.value })}
                          >
                            {[
                              "application/json",
                              "text/xml",
                              "text/plain",
                              "application/x-www-form-urlencoded",
                              "multipart/form-data",
                            ].map((x) => (
                              <option key={x}>{x}</option>
                            ))}
                          </select>
                          <button
                            onClick={() => {
                              try {
                                update({
                                  body: JSON.stringify(
                                    JSON.parse(d.body),
                                    null,
                                    2,
                                  ),
                                });
                              } catch {
                                toast("Enter valid JSON");
                              }
                            }}
                          >
                            Format JSON
                          </button>
                        </div>
                      )}
                      {["Headers", "Params"].includes(panel) && (
                        <p>One name: value per line. No credentials.</p>
                      )}
                      {panel === "Body" && d.type.includes("form") && (
                        <p>
                          One name: value per line. Only text fields are
                          supported.
                        </p>
                      )}
                      <Code
                        key={panel + index}
                        value={d[key] || ""}
                        edit={(v: string) => update({ [key]: v })}
                        lang={
                          panel === "Variables" ||
                          (panel === "Body" &&
                            !isGql &&
                            d.type === "application/json")
                            ? "json"
                            : panel === "Body" && d.type.includes("xml")
                              ? "xml"
                              : "plaintext"
                        }
                      />
                    </>
                  )}
                </section>
                <section>
                  <h2>
                    Response
                    <div className="spacer" />
                    {result && (
                      <span className={"tag t" + String(result.status)[0]}>
                        {result.status} · {result.ms} ms · {result.size} B
                      </span>
                    )}
                  </h2>
                  {result ? (
                    <>
                      <div className="bar">
                        {["Body", "Headers", "Metadata", "Analysis"].map(
                          (x) => (
                            <button
                              className={x === view ? "chosen" : ""}
                              key={x}
                              onClick={() => show(x)}
                            >
                              {x}
                            </button>
                          ),
                        )}
                      </div>
                      <p>
                        {result.passed ? "Checks passed" : "Review checks"} ·{" "}
                        {result.path}
                      </p>
                      {view === "Analysis" ? (
                        <ResponseAnalysis
                          result={result}
                          previous={d.previous}
                        />
                      ) : (
                        <Code
                          value={
                            view === "Body"
                              ? result.body
                              : JSON.stringify(
                                  view === "Headers"
                                    ? result.headers
                                    : {
                                        ...result,
                                        body: undefined,
                                        checks: undefined,
                                      },
                                  null,
                                  2,
                                )
                          }
                          lang="json"
                        />
                      )}
                      <div className="bar">
                        <button
                          disabled={!d.previous}
                          onClick={() =>
                            send(19, {
                              left: d.previous.body,
                              right: result.body,
                            })
                          }
                        >
                          Compare
                        </button>
                        <button onClick={() => send(18, { text: result.body })}>
                          Decode
                        </button>
                        <button onClick={() => send(39, { source: result.id })}>
                          Passive review
                        </button>
                        <button onClick={() => send(24, { text: result.body })}>
                          Evidence
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p>
                        Send a request to inspect the response. The service
                        checks scope before each operation.
                      </p>
                      <button onClick={() => send(10, {})}>
                        Set up lab <ArrowRight />
                      </button>
                    </>
                  )}
                </section>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
