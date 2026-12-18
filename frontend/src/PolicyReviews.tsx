import { reportField } from "./reportField";
import { normalizeSite, parseEvidence } from "./websiteEvidence";
import { useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, download } from "./core";

type Entry = { site?: string; id: string; title: string; created: number };
type Rule = {
  group: string;
  label: string;
  options: string[];
  expected: string[];
  action: string;
  priority: string;
};
type History = {
  controls: Record<string, Rule>;
  sites: { site: string | null; total: number; latest: number }[];
  records: Entry[];
  more: boolean;
};
type Report = Entry & {
  previous?: { created: number; id: string };
  source?: string;
  published?: number;
  method: string;
  diagnostics?: Record<string, string>;
  baseline?: number;
  project: string;
  counts: Record<string, number>;
  results: (Omit<Rule, "options"> & {
    before?: { actual: string; status: string };
    key: string;
    actual: string;
    status: string;
  })[];
};
const stamp = (v: Entry) => new Date(v.created * 1000).toLocaleString();
function totals(r: Report) {
  if (r.source === "diagnostics") return "Browser response summary";
  return (
    r.source === "capture"
      ? ["Recorded", "Unknown"]
      : ["Review", "Unknown", "Meets baseline"]
  )
    .map((s) => (r.counts[s] ?? 0) + " " + s)
    .join(" · ");
}
function explanation(i: Report["results"][number]) {
  if (i.status === "Unknown")
    return (
      "Confirm the effective setting with the deployment owner. " + i.action
    );
  return i.action;
}
function changes(r: Report) {
  return r.previous
    ? r.results.filter((i) => i.before).length +
        " changed since " +
        new Date(r.previous.created * 1000).toLocaleString() +
        " · " +
        r.previous.id
    : "No previous website review linked";
}
function safeReport(r: Report) {
  return {
    ...r,
    title: reportField(r.title),
    method: reportField(r.method),
    site: r.site ? reportField(r.site) : undefined,
  };
}
function textReport(r: Report) {
  return [
    r.title,
    r.site ?? "Legacy review",
    ...(r.source === "diagnostics" ? [] : [changes(r)]),
    new Date(r.created * 1000).toISOString(),
    r.project + " / " + r.id,
    ...(r.baseline ? ["Configuration baseline " + r.baseline] : []),
    ...Object.entries(r.diagnostics ?? {}).map(
      ([key, value]) => key + " — " + value,
    ),
    r.method,
    totals(r),
    ...r.results.map((i) =>
      [
        i.group + " / " + i.label + " · " + i.status + " · " + i.priority,
        "Reported value — " + i.actual,
        "Expected — " + i.expected.join(" or "),
        ...(i.before
          ? ["Previously · " + i.before.actual + " · " + i.before.status]
          : []),
        explanation(i),
      ].join("\n"),
    ),
  ].join("\n\n");
}
export default function PolicyReviews({ path }: { path: string }) {
  const [offset, page] = useState(0),
    [site, website] = useState(""),
    [filter, choose] = useState("*"),
    [title, name] = useState(""),
    [values, set] = useState<Record<string, string>>({}),
    [report, show] = useState<Report>(),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  const reportHeading = useId();
  const cache = useQueryClient();
  const { data, isError } = useQuery<History>({
    queryKey: [path, offset, filter],
    refetchInterval: offset === 0 && !report ? 10000 : false,
    queryFn: () =>
      api(
        path +
          "?offset=" +
          offset +
          (filter === "*" ? "" : "&site=" + encodeURIComponent(filter)),
      ),
  });
  const settings = Object.fromEntries(
    Object.entries(values).filter(([, v]) => v),
  );
  async function open(
    id?: string,
    mode: "capture" | "published" | "url" | "manual" = "manual",
  ) {
    lock(true);
    fail("");
    try {
      const result: Report = id
        ? await api(path + "/" + id)
        : mode !== "manual"
          ? await api(path + "/" + mode, { site: normalizeSite(site) })
          : await api(path, { title, settings, site: normalizeSite(site) });
      show(result);
      if (!id) {
        choose(result.site ?? "");
        page(0);
        await cache.invalidateQueries({ queryKey: [path] });
      }
    } catch {
      fail(
        mode === "capture"
          ? "No report saved. Check that the project has an approved, recorded response for this exact URL, including port and path."
          : mode === "published"
            ? "Could not load a current declaration. Check the URL, project and publisher setup. No fallback settings were used."
            : "Could not " +
              (id ? "open" : "save") +
              " the review. Refresh history before retrying.",
      );
    } finally {
      lock(false);
    }
  }
  async function importFile(file: File) {
    if (!data) return;
    lock(true);
    fail("");
    try {
      if (file.size > 65536) throw Error("Maximum evidence size is 64 KB.");
      const imported = parseEvidence(await file.text(), data.controls, site);
      website(imported.site);
      set(imported.values);
      if (!title) name("Deployment review");
    } catch (e) {
      fail(
        e instanceof SyntaxError
          ? "Invalid JSON. Use the evidence template."
          : String(e),
      );
    } finally {
      lock(false);
    }
  }
  return (
    <article style={{ marginBottom: 18 }}>
      <details open>
        <summary style={{ cursor: "pointer" }}>
          <strong>Website assessments</strong> · HTTPS, headers, cookies, CORS
          and CSP
        </summary>
        <p>
          Select a site and a saved entry below. Performance sessions record
          page load timings for approved app paths. Loopback browser sessions
          also save response metadata and aggregate cookie counts.
        </p>
        {isError ? (
          "History unavailable"
        ) : !data ? (
          "Loading…"
        ) : (
          <>
            <h3>Website history</h3>
            <div className="rpBar">
              <select
                aria-label="Website history"
                disabled={busy}
                value={filter}
                onChange={(e) => {
                  choose(e.target.value);
                  page(0);
                  show(undefined);
                  set({});
                  name("");
                  website(e.target.value === "*" ? "" : e.target.value);
                  fail("");
                }}
              >
                <option value="*">
                  All websites ({data.sites.reduce((n, s) => n + s.total, 0)}{" "}
                  reviews)
                </option>
                {data.sites.map((s) => (
                  <option key={s.site ?? ""} value={s.site ?? ""}>
                    {s.site ?? "Legacy reviews"} · {s.total} ·{" "}
                    {new Date(s.latest * 1000).toLocaleString()}
                  </option>
                ))}
              </select>
            </div>
            <div className="rpBar">
              <select
                aria-label="Saved configuration reviews"
                disabled={busy}
                value=""
                onChange={(e) => {
                  if (e.target.value) void open(e.target.value);
                }}
              >
                <option value="">
                  {data.records.length
                    ? "Open saved review"
                    : "No saved reviews"}
                </option>
                {data.records.map((r) => (
                  <option key={r.id} value={r.id}>
                    {filter === "*" && r.site ? r.site + " · " : ""}
                    {stamp(r)} · {r.title} · {r.id.slice(-6)}
                  </option>
                ))}
              </select>
              <button
                disabled={!offset || busy}
                onClick={() => page(offset - 20)}
              >
                Newer
              </button>
              <button
                disabled={!data.more || busy}
                onClick={() => page(offset + 20)}
              >
                Older
              </button>
            </div>
            {!report ? (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    try {
                      normalizeSite(site);
                    } catch {
                      fail(
                        "Enter an HTTP(S) base URL without credentials, query or fragment.",
                      );
                      return;
                    }
                    void open(undefined, "capture");
                  }}
                >
                  <h3>Website URL report</h3>
                  <fieldset
                    disabled={busy}
                    style={{ border: 0, padding: 0, minWidth: 0 }}
                  >
                    <label>
                      Website URL
                      <input
                        type="url"
                        required
                        value={site}
                        placeholder="http://localhost:3000/app"
                        onChange={(e) => {
                          website(e.target.value);
                          fail("");
                          set({});
                        }}
                      />
                    </label>
                    <button type="submit" disabled={!site.trim()}>
                      Review recorded response
                    </button>
                    <p>
                      Uses the latest exact match in this project. Browser
                      history supplies recorded diagnostics. Imported HAR
                      records can also include saved rule results. No live
                      requests are made.
                    </p>
                    <button
                      type="button"
                      disabled={!site.trim()}
                      onClick={() => void open(undefined, "url")}
                    >
                      Save URL report
                    </button>{" "}
                    <small>Address only. All controls unknown.</small>
                    <details>
                      <summary>Optional app declaration</summary>
                      <button
                        type="button"
                        disabled={!site.trim()}
                        onClick={() => void open(undefined, "published")}
                      >
                        Collect and review
                      </button>
                      <p>
                        Install the local Python SDK in the app environment.
                        Call sudarshana_sdk.policy.publish at startup, on
                        changes and at least daily using the deployment
                        configuration. Run under the same account or share a
                        private SUD_POLICY_DIR.
                      </p>
                      <p>
                        Project ID <code>{path.split("/")[0]}</code>
                      </p>
                    </details>
                  </fieldset>
                </form>
                {error && <p role="alert">{error}</p>}
                <details>
                  <summary>Manual settings and file import</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      try {
                        normalizeSite(site);
                      } catch {
                        fail(
                          "Enter an HTTP(S) base URL without credentials, query or fragment.",
                        );
                        return;
                      }
                      void open();
                    }}
                  >
                    <fieldset
                      disabled={busy}
                      style={{ border: 0, padding: 0, minWidth: 0 }}
                    >
                      <p>
                        Enter the website URL above or import a declaration.
                        Import replaces draft settings.
                      </p>
                      <div className="rpBar">
                        <label>
                          Import configuration evidence (.json)
                          <input
                            type="file"
                            accept=".json,application/json"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              if (f) void importFile(f);
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            download("website-evidence.json", {
                              site: reportField(site) === site ? site : "",
                              settings: Object.fromEntries(
                                Object.keys(data.controls).map((k) => [
                                  k,
                                  null,
                                ]),
                              ),
                              choices: Object.fromEntries(
                                Object.entries(data.controls).map(([k, v]) => [
                                  k,
                                  v.options,
                                ]),
                              ),
                            })
                          }
                        >
                          Download evidence template
                        </button>
                      </div>
                      <p>
                        Fill settings with exact values from choices or select
                        them below. Leave unknowns blank.{" "}
                        {Object.keys(settings).length} of{" "}
                        {Object.keys(data.controls).length} supplied.
                      </p>
                      <label>
                        Deployment label
                        <input
                          required
                          maxLength={80}
                          pattern="[a-zA-Z0-9 ._\(\)\-]+"
                          placeholder="Staging 01"
                          value={title}
                          onChange={(e) => name(e.target.value)}
                        />
                      </label>
                      <div className="rpGrid">
                        {Array.from(
                          new Set(
                            Object.values(data.controls).map((i) => i.group),
                          ),
                        ).map((group) => (
                          <section key={group}>
                            <h3>{group}</h3>
                            {Object.entries(data.controls)
                              .filter(([, i]) => i.group === group)
                              .map(([key, i]) => (
                                <label key={key}>
                                  {i.label}
                                  <select
                                    value={values[key] ?? ""}
                                    onChange={(e) =>
                                      set({ ...values, [key]: e.target.value })
                                    }
                                  >
                                    <option value="">Unknown</option>
                                    {i.options.map((v) => (
                                      <option key={v}>{v}</option>
                                    ))}
                                  </select>
                                </label>
                              ))}
                          </section>
                        ))}
                      </div>
                      <button
                        disabled={
                          busy || !title.trim() || !Object.keys(settings).length
                        }
                      >
                        Compare and save review
                      </button>
                    </fieldset>
                  </form>
                </details>
              </>
            ) : (
              <>
                <div
                  className="rpBar"
                  role="group"
                  aria-label="Website assessment actions"
                >
                  <h3 id={reportHeading}>
                    {report.site} {report.title} · {stamp(report)}
                  </h3>
                  <button
                    disabled={busy}
                    onClick={() => {
                      website(report.site ?? "");
                      name(report.title);
                      set(
                        Object.fromEntries(
                          report.results
                            .filter(
                              (i) =>
                                i.status !== "Unknown" &&
                                i.status !== "Recorded",
                            )
                            .map((i) => [i.key, i.actual]),
                        ),
                      );
                      show(undefined);
                    }}
                  >
                    {report.source === "diagnostics"
                      ? "Back to history"
                      : "Review again"}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      website(filter === "*" ? "" : filter);
                      name("");
                      set({});
                      show(undefined);
                    }}
                  >
                    New review
                  </button>
                  <button
                    type="button"
                    aria-describedby={reportHeading}
                    disabled={busy}
                    onClick={() =>
                      download(
                        "configuration-" + report.id + ".txt",
                        textReport(safeReport(report)),
                      )
                    }
                  >
                    Download text
                  </button>
                  <button
                    type="button"
                    aria-describedby={reportHeading}
                    disabled={busy}
                    onClick={() =>
                      download(
                        "configuration-" + report.id + ".json",
                        safeReport(report),
                      )
                    }
                  >
                    Download JSON
                  </button>
                </div>
                <strong role="status">{totals(report)}</strong>
                {report.source !== "diagnostics" && <p>{changes(report)}</p>}
                {report.diagnostics && (
                  <section aria-label="Browser diagnostics">
                    <h3>
                      {report.title === "Page load timings"
                        ? "Page load measurements"
                        : "Response metadata and cookie counts"}
                    </h3>
                    <dl
                      style={{
                        display: "grid",
                        gridTemplateColumns: "minmax(0,1fr) minmax(0,2fr)",
                        gap: "8px 16px",
                      }}
                    >
                      {Object.entries(report.diagnostics).map(
                        ([key, value]) => (
                          <div key={key} style={{ display: "contents" }}>
                            <dt>{key}</dt>
                            <dd style={{ margin: 0, fontWeight: 600 }}>
                              {value}
                            </dd>
                          </div>
                        ),
                      )}
                    </dl>
                  </section>
                )}
                <p>
                  {report.published && (
                    <>
                      Published{" "}
                      {new Date(report.published * 1000).toLocaleString()}{" "}
                      ·{" "}
                    </>
                  )}
                  {report.baseline && <>Baseline {report.baseline} · </>}
                  {report.method}
                </p>
                {report.results.map((i) => (
                  <details
                    key={report.id + i.key}
                    open={
                      i.status === "Review" ||
                      report.source === "url" ||
                      i.status === "Recorded"
                    }
                    style={{
                      borderTop: "1px solid var(--line)",
                      padding: "12px 0",
                    }}
                  >
                    <summary style={{ cursor: "pointer" }}>
                      <b>{i.status}</b> · {i.group} / {i.label} · {i.actual}
                    </summary>
                    <p>
                      Expected {i.expected.join(" or ")}{" "}
                      {i.status === "Review" && " · Priority " + i.priority}
                    </p>
                    {explanation(i)}
                  </details>
                ))}
              </>
            )}
          </>
        )}
        {report && error && <p role="alert">{error}</p>}
      </details>
    </article>
  );
}
