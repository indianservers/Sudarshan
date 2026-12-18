import { production } from "./mode";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useApp, api, toast, date, names } from "./core";
import { Cpu, ShieldCheck, Cloud, Activity } from "lucide-react";
import "./providers4.css";

const local = ["Ollama", "llama.cpp"],
  remote = ["OpenAI", "Anthropic", "Gemini", "Compatible"];
const blank = (vendor: string) => ({
  vendor,
  model: "",
  port: vendor === "Ollama" ? 11434 : 8080,
  context: 4096,
  output: 512,
  temperature: 0.2,
  timeout: 30,
  inputPrice: 0,
  outputPrice: 0,
  priced: null,
  limit: 0.1,
});

export default function Providers4() {
  const { p, page } = useApp();
  return (
    <Workspace key={p.id + page} page={page} base={p.id + "/providers4"} />
  );
}
function Workspace({ page, base }: any) {
  const cloud = page === 62;
  const vendors = cloud ? remote : local;
  const [form, set] = useState<any>(blank(vendors[0])),
    [found, discover] = useState<any[]>([]),
    [busy, task] = useState(""),
    [status, note] = useState("");
  const { data, error, refetch } = useQuery({
    queryKey: [base],
    queryFn: () => api(base),
    refetchOnMount: "always",
  });
  const { go } = useApp();
  async function run(label: string, fn: () => Promise<string>) {
    task(label);
    note("");
    try {
      note(await fn());
      await refetch();
    } catch {
      note(
        "Operation failed. Verify runtime availability, sharing policy and model limits.",
      );
    } finally {
      task("");
    }
  }
  if (!data)
    return (
      <section>
        {error ? "Unable to read settings" : "Loading settings…"}
      </section>
    );
  const { policy, history, models } = data;
  const entries = models.filter((m: any) => m.cloud === cloud);
  const enabled = policy.enabled && policy.globalEnabled;
  const field = (
    key: string,
    label: string,
    min = 0,
    max = 65536,
    step = "1",
  ) => (
    <label>
      {label}
      <input
        required
        type="number"
        min={min}
        max={max}
        step={step}
        value={form[key] ?? ""}
        onChange={(e) =>
          set({ ...form, [key]: e.target.value === "" ? "" : +e.target.value })
        }
      />
    </label>
  );
  const Icon = [Cpu, Cloud, Activity, ShieldCheck][page - 61];
  return (
    <div className="pv4">
      <div className="heading">
        <Icon />
        <h1>{names[page]}</h1>
        <span className="badge">
          {!enabled
            ? "AI disabled"
            : policy.cloud
              ? "Cloud by approval"
              : "Local only"}
        </span>
        <div className="spacer" />
        <button onClick={() => go(52)}>Open Copilot</button>
      </div>
      <div className="pv4tabs">
        {["Local models", "Cloud providers", "Usage", "Governance"].map(
          (label, i) => (
            <button
              key={i}
              className={page === 61 + i ? "primary" : ""}
              onClick={() => go(61 + i)}
            >
              {label}
            </button>
          ),
        )}
      </div>
      {!production && (
        <p role="status">
          Provider connections are disabled in demo and test modes. Offline
          evidence rules remain available.
        </p>
      )}
      {(busy || status) && <p role="status">{busy || status}</p>}
      {page < 63 ? (
        <div className="pv4cols">
          <section>
            <h2>{cloud ? "Cloud connection" : "Local inference"}</h2>
            <p>
              {cloud
                ? "Keys are resolved by the server. Each project submission requires approval."
                : "Use an installed runtime on this workstation. Discovery never downloads models."}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run("Saving…", async () => {
                  await api(base + "/model", form);
                  return "Configuration saved. Select the model in Copilot.";
                });
              }}
            >
              <label>
                Provider
                <select
                  value={form.vendor}
                  onChange={(e) => {
                    set(blank(e.target.value));
                    discover([]);
                  }}
                >
                  {vendors.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              {cloud ? (
                <p>
                  Credential reference{" "}
                  <code>SUD_{form.vendor.toUpperCase()}_KEY</code>
                  {form.vendor === "Compatible" && " · SUD_COMPATIBLE_URL"}
                </p>
              ) : (
                <div className="pv4pair">
                  {field("port", "Loopback port", 1024, 65535)}
                  <button
                    type="button"
                    disabled={!production || !!busy || !enabled}
                    onClick={() =>
                      run("Checking runtime…", async () => {
                        discover([]);
                        const list = await api(
                          base +
                            "/discover?vendor=" +
                            encodeURIComponent(form.vendor) +
                            "&port=" +
                            form.port,
                        );
                        discover(list);
                        return list.length + " models detected";
                      })
                    }
                  >
                    Discover models
                  </button>
                </div>
              )}
              {found.map((x) => (
                <button
                  key={x.name}
                  type="button"
                  onClick={() => set({ ...form, model: x.name })}
                >
                  {x.name} {x.quant}{" "}
                  {x.size ? Math.round(x.size / 1048576) + " MiB" : ""}
                </button>
              ))}
              <label>
                Model ID
                <input
                  required
                  maxLength={95}
                  value={form.model}
                  onChange={(e) => set({ ...form, model: e.target.value })}
                />
              </label>
              <div className="pv4pair">
                {field("context", "Context budget", 512)}
                {field("output", "Output tokens", 32, 8192)}
                {field("temperature", "Temperature", 0, 1, "0.01")}
                {field("timeout", "Timeout (seconds)", 2, 120)}
              </div>
              {cloud && (
                <>
                  <h3>Pricing · USD per million tokens</h3>
                  <div className="pv4pair">
                    {field("inputPrice", "Input", 0.000001, 10000, "any")}
                    {field("outputPrice", "Output", 0.000001, 10000, "any")}
                    {field(
                      "limit",
                      "Request estimate cap ($)",
                      0.000001,
                      100,
                      "any",
                    )}
                    <label>
                      Price date
                      <input
                        type="date"
                        required
                        value={form.priced || ""}
                        onChange={(e) =>
                          set({ ...form, priced: e.target.value })
                        }
                      />
                    </label>
                  </div>
                </>
              )}
              <button className="primary" disabled={!!busy}>
                Save {form.vendor} configuration
              </button>
            </form>
          </section>
          <div>
            <section>
              <h2>Project models</h2>
              <p>
                One configuration per provider. Saving replaces its previous
                model.
              </p>
              {!cloud && (
                <div className="pv4row">
                  <b>Offline · Evidence rules</b>
                  <p>Built in · No language model required</p>
                </div>
              )}
              {!entries.length && (
                <p>No {cloud ? "cloud" : "runtime"} models configured.</p>
              )}
              {entries.map((m: any) => (
                <div key={m.id} className="pv4row">
                  <b>{m.name}</b>
                  <p>
                    {m.endpoint || "Missing endpoint"} ·{" "}
                    {!m.ready
                      ? "Configuration incomplete"
                      : !enabled || (cloud && !policy.cloud)
                        ? "Blocked by policy"
                        : "Configured"}
                  </p>
                  <button
                    disabled={
                      !!busy || !m.ready || !enabled || (cloud && !policy.cloud)
                    }
                    onClick={() => {
                      if (
                        cloud &&
                        !confirm(
                          "Send a fixed readiness prompt without project data to " +
                            m.name +
                            "? Provider fees may apply.",
                        )
                      )
                        return;
                      run("Running benchmark…", async () => {
                        const result = await api(
                          base + "/test/" + m.id + "?approved=true",
                          {},
                        );
                        return (
                          "Generation completed in " + result.latency + " ms"
                        );
                      });
                    }}
                  >
                    Test generation
                  </button>
                  <button
                    onClick={() => {
                      set(m.config);
                      discover([]);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    disabled={!!busy}
                    onClick={() => {
                      if (confirm("Remove this configuration?"))
                        run("Removing…", async () => {
                          await api(
                            base + "/model/" + m.id,
                            undefined,
                            "DELETE",
                          );
                          return "Removed";
                        });
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </section>
            <section>
              <h2>Privacy and limits</h2>
              <p>
                There is no automatic provider fallback. A test uses a fixed
                prompt and records latency. Unknown usage stays blank. Cloud
                costs are estimates only.
              </p>
              <button onClick={() => go(64)}>Review governance</button>
            </section>
          </div>
        </div>
      ) : page === 63 ? (
        <section>
          <h2>
            Recent executions <button onClick={() => refetch()}>Refresh</button>
          </h2>
          <p>
            Latest 100 operations · Provider-reported token counts · Estimates
            use saved price dates and exclude unpriced runs.
          </p>
          <div className="pv4pair">
            {[
              ["Executions", history.length],
              [
                "Failed",
                history.filter((r: any) => r.status === "Failed").length,
              ],
              [
                "Cloud estimate",
                history.some((r: any) => r.estimate != null)
                  ? "$" +
                    history
                      .reduce((s: number, r: any) => s + (r.estimate || 0), 0)
                      .toFixed(6)
                  : "—",
              ],
              [
                "Local runs",
                history.filter((r: any) => !remote.includes(r.vendor)).length,
              ],
            ].map(([k, v]) => (
              <div className="pv4metric" key={k}>
                {k}
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <div style={{ overflow: "auto" }}>
            <table>
              <thead>
                <tr>
                  {[
                    "UTC",
                    "Provider",
                    "Model",
                    "Result",
                    "First ms",
                    "Total ms",
                    "In",
                    "Out",
                    "Out/s",
                    "USD est.",
                    "Price date",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((r: any, i: number) => (
                  <tr key={i}>
                    {[
                      date(r.t),
                      r.vendor,
                      r.model,
                      r.status,
                      r.first_token,
                      r.latency,
                      r.input,
                      r.output,
                      r.output && r.latency
                        ? ((1000 * r.output) / r.latency).toFixed(1)
                        : null,
                      r.estimate?.toFixed(6),
                      r.priced,
                    ].map((v, j) => (
                      <td key={j}>{v ?? "—"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!history.length && (
            <p>Run Copilot or a model benchmark to see execution details.</p>
          )}
        </section>
      ) : (
        <section>
          <h2>Access policy</h2>
          <p>
            Changes apply to new requests. Stop any running generation
            separately.
          </p>
          {[
            [
              "globalEnabled",
              "System AI",
              "Affects every project on this server.",
            ],
            [
              "enabled",
              "Project AI",
              "Allows new assistant requests for this project.",
            ],
            [
              "cloud",
              "Cloud sharing",
              "Allows provider tests and individually approved cloud submissions.",
            ],
          ].map(([key, title, desc]) => (
            <div key={key} className="pv4row">
              <label>
                <input
                  type="checkbox"
                  checked={policy[key]}
                  disabled={!!busy}
                  onChange={(e) => {
                    const value = e.target.checked;
                    if (
                      (key === "globalEnabled" || (key === "cloud" && value)) &&
                      !confirm(title + " · " + desc + " Confirm change?")
                    )
                      return;
                    run("Saving policy…", async () => {
                      await api(
                        base +
                          (key === "globalEnabled" ? "/global" : "/policy"),
                        key === "globalEnabled"
                          ? { enabled: value }
                          : {
                              enabled: policy.enabled,
                              cloud: policy.cloud,
                              [key]: value,
                            },
                      );
                      return "Policy updated";
                    });
                  }}
                />
                {title}
              </label>
              <p>{desc}</p>
            </div>
          ))}
          <button onClick={() => go(8)}>Open project audit log</button>
        </section>
      )}
    </div>
  );
}
