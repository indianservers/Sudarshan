import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, download, names, useApp, toast, date } from "./core";
import {
  Boxes,
  LockKeyhole,
  Workflow,
  ArrowDown,
  ShieldCheck,
} from "lucide-react";
import "./ext4.css";
export default function Ext4() {
  const { p, page } = useApp();
  return <Workspace key={p.id + page} id={p.id} page={page} />;
}
function Workspace({ id, page }: { id: string; page: number }) {
  const url = id + "/ext";
  const {
    data: d,
    refetch,
    isError,
  } = useQuery({ queryKey: [id, "ext4"], queryFn: () => api(url) });
  const [q, set] = useState(""),
    [category, filter] = useState(""),
    [choices, choose] = useState<string[]>(
      page === 65
        ? ["Status distribution", "Finding review"]
        : ["project_summary"],
    ),
    [output, show] = useState<any>(),
    [token, reveal] = useState(""),
    [system, select] = useState("GitHub"),
    [fid, pick] = useState(""),
    [pending, busy] = useState(false);
  if (!d)
    return (
      <section>
        {isError ? "Workspace unavailable" : "Reading project…"}
      </section>
    );
  const act = async (action: string, extra: any = {}) => {
    if (pending) return;
    if (
      ["Install", "Flow", "Uninstall", "Draft"].includes(action) &&
      !confirm(
        action === "Flow"
          ? "Run the displayed read-only steps and save aggregate counts?"
          : action + " · " + extra.name + "? " + (extra.permission || ""),
      )
    )
      return;
    busy(true);
    try {
      const r = await api(url, {
        action,
        name: extra.name || "",
        digest: extra.digest || "",
        location: extra.location || "",
        choices: extra.choices || [],
        approved: true,
      });
      if (action === "Issue") reveal(r.token);
      if (action === "Revoke") reveal("");
      if (action === "Flow" || action === "Run") show(r);
      await refetch();
    } catch {
      toast("Operation rejected. Review permissions and scope.");
    } finally {
      busy(false);
    }
  };
  const toggle = (item: string) =>
    choose(
      choices.includes(item)
        ? choices.filter((x) => x !== item)
        : [...choices, item],
    );
  const list = d.registry.filter(
    (x: any) =>
      (page === 66 || d.grants.some((g: any) => g.name === x.name)) &&
      (!category || x.category === category) &&
      (x.name + x.description).toLowerCase().includes(q.toLowerCase()),
  );
  const finding = d.findings.find((f: any) => f.id === fid) || d.findings[0];
  return (
    <div className="ex4">
      <div className="heading">
        <h1>{names[page]}</h1>
        <span className="badge">Local · {d.total} scoped HTTP records</span>
      </div>
      <p>
        Latest 500 HTTP records and 250 findings before scope filtering · No
        external actions
      </p>
      {page === 65 && (
        <div className="exgrid">
          <section>
            <h2>
              <Workflow />
              Node library
            </h2>
            <input
              aria-label="Workflow description"
              placeholder="Compare responses or review findings"
              value={q}
              onChange={(e) => set(e.target.value)}
            />
            <button
              disabled={!q.trim()}
              onClick={() =>
                choose(
                  /compar/i.test(q)
                    ? ["Recent requests", "Compare last two"]
                    : /fix|remedi/i.test(q)
                      ? ["Finding review", "Remediation"]
                      : ["Status distribution", "Review coverage"],
                )
              }
            >
              Suggest from keywords
            </button>
            {d.blocks.map((b: string) => (
              <button key={b} onClick={() => toggle(b)}>
                {choices.includes(b) ? "−" : "+"} {b}
              </button>
            ))}
          </section>
          <section className="excanvas">
            <h2>Review sequence</h2>
            {[
              "Load approved records",
              ...choices,
              "Human approval required",
              "Save aggregate counts",
            ].map((v, i) => (
              <div key={v}>
                {i > 0 && <ArrowDown size={16} />}
                <strong>{v}</strong>
              </div>
            ))}
          </section>
          <section>
            <h2>Validation</h2>
            <p>
              {choices.length} of 6 operations ·{" "}
              {choices.length ? "Ready for review" : "Select a step"}
            </p>
            <button
              className="primary"
              disabled={!choices.length || pending}
              onClick={() => act("Flow", { choices })}
            >
              Approve and run
            </button>
            <h2>Execution history</h2>
            {d.flows.map((f: any) => (
              <details key={f.id}>
                <summary>{date(f.t)}</summary>
                {JSON.parse(f.steps).join(" → ")}
                <pre>{f.outcome}</pre>
              </details>
            ))}
          </section>
        </div>
      )}
      {[66, 67, 68].includes(page) && (
        <>
          <section>
            <h2>
              <Boxes />
              Bundled registry
            </h2>
            <p>
              Only built-in aggregate transforms can run. Third-party execution
              is disabled.
            </p>
            <div className="exrow">
              <input
                placeholder="Search extensions"
                aria-label="Search extensions"
                value={q}
                onChange={(e) => set(e.target.value)}
              />
              <select
                aria-label="Category"
                value={category}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">All categories</option>
                {d.registry.map((x: any) => (
                  <option key={x.category}>{x.category}</option>
                ))}
              </select>
            </div>
          </section>
          <div className="exgrid">
            {list.map((x: any) => {
              const g = d.grants.find((g: any) => g.name === x.name);
              return (
                <section key={x.name}>
                  <span className="badge">{x.category}</span>
                  <h2>{x.name}</h2>
                  <p>{x.description}</p>
                  <b>
                    {x.author} · v{x.version}
                  </b>
                  <p>
                    <LockKeyhole size={14} /> {x.permission}
                  </p>
                  <details open={page === 68}>
                    <summary>Integrity and permissions</summary>
                    <p>
                      {x.source} · SDK {x.sdk} · {x.license}
                    </p>
                    Manifest SHA-256 <code>{x.digest}</code>
                    <p>
                      {g?.enabled ? "Enabled" : g ? "Disabled" : "Uninstalled"}{" "}
                      · No network or file access granted
                    </p>
                  </details>
                  <div className="exrow">
                    {(g
                      ? [
                          g.enabled ? "Disable" : "Enable",
                          ...(g.enabled ? ["Run"] : []),
                          "Uninstall",
                        ]
                      : ["Install"]
                    ).map((a, i) => (
                      <button
                        key={a}
                        className={i ? "" : "primary"}
                        disabled={pending}
                        onClick={() => act(a, x)}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                  {d.activity
                    .filter((a: any) => a.name === x.name)
                    .slice(0, 3)
                    .map((a: any) => (
                      <details key={a.id}>
                        <summary>
                          {date(a.t)} · {a.ms} ms
                        </summary>
                        {a.result}
                      </details>
                    ))}
                </section>
              );
            })}
            {!list.length && (
              <section>
                No matching extensions. Check the local marketplace.
              </section>
            )}
          </div>
        </>
      )}
      {page === 69 && (
        <div className="exgrid">
          <section>
            <h2>
              <ShieldCheck />
              Authorize client
            </h2>
            <input
              aria-label="Client name"
              placeholder="Client name"
              value={q}
              onChange={(e) => set(e.target.value)}
            />
            {Object.entries(d.tools).map(([key, value]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={choices.includes(key)}
                  onChange={() => toggle(key)}
                />
                {String(value)}
              </label>
            ))}
            <button
              className="primary"
              disabled={!q.trim() || !choices.length || pending}
              onClick={() => act("Issue", { name: q, choices })}
            >
              Issue token
            </button>
          </section>
          <section>
            <h2>Loopback MCP</h2>
            <code>
              {location.origin}/mcp/{id}
            </code>
            <p>
              Read-only · 30 requests per minute per token · Expires after one
              hour
            </p>
            {token && (
              <>
                <p>
                  Copy once into the authorized client's secure credential
                  store.
                </p>
                <code>{token}</code>
                <button onClick={() => reveal("")}>Hide token</button>
              </>
            )}
          </section>
          <section>
            <h2>Recent clients</h2>
            {!d.clients.length && "No tokens issued"}
            {d.clients.map((c: any) => (
              <div key={c.id}>
                <b>{c.name}</b>
                <p>{c.tools.join(", ")}</p>
                {c.revoked ? (
                  "Revoked"
                ) : c.expires * 1000 < Date.now() ? (
                  "Expired"
                ) : (
                  <button onClick={() => act("Revoke", { name: c.id })}>
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </section>
        </div>
      )}
      {page === 70 && (
        <div className="exgrid">
          <section>
            <h2>Link a source location</h2>
            <select
              aria-label="Destination"
              value={system}
              onChange={(e) => select(e.target.value)}
            >
              {d.systems.map((x: string) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <input
              aria-label="Source location"
              placeholder="owner/repo/file.ts:42"
              value={q}
              onChange={(e) => set(e.target.value)}
            />
            {finding ? (
              <select
                aria-label="Finding"
                value={finding.id}
                onChange={(e) => pick(e.target.value)}
              >
                {d.findings.map((f: any) => (
                  <option key={f.id} value={f.id}>
                    {f.rule} · {f.id.slice(0, 8)}
                  </option>
                ))}
              </select>
            ) : (
              <p>No scoped built-in findings available.</p>
            )}
            <button
              disabled={
                !finding || !/^[\p{L}\p{N}_./:-]{1,160}$/u.test(q) || pending
              }
              onClick={() =>
                act("Draft", {
                  name: system,
                  location: q,
                  choices: [finding.id],
                })
              }
            >
              Save reviewed draft
            </button>
          </section>
          <section>
            <h2>Issue preview</h2>
            {finding && (
              <>
                <p>
                  {finding.status} · {finding.severity}
                </p>
                <b>{finding.rule}</b>
                <p>{finding.remediation}</p>
                <code>Evidence {finding.evidence}</code>
              </>
            )}
            <p>Local drafts only. No connector is authenticated.</p>
          </section>
          <section>
            <h2>Saved tasks</h2>
            {d.drafts.map((x: any) => {
              const f = d.findings.find((y: any) => y.id === x.finding);
              return f ? (
                <button
                  key={x.id}
                  onClick={() =>
                    download("task.json", {
                      ...x,
                      ...f,
                      verification:
                        "Repeat the approved assessment and compare evidence for " +
                        f.rule,
                    })
                  }
                >
                  Export {x.system} · {x.location}
                </button>
              ) : null;
            })}
          </section>
        </div>
      )}
      {output && (
        <section>
          <h2>Local results</h2>
          <pre>{JSON.stringify(output, null, 2)}</pre>
        </section>
      )}
    </div>
  );
}
