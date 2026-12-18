import { countQuestion, countExample } from "./historyCount";
import { example, inventoryQuestion } from "./inventory";
import { Inventory } from "./InventoryView";
import { useState as state, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Sparkles,
  PanelRightClose,
  Expand,
  ArrowUp,
  BookOpen,
  Plus,
  FileText,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { api, useApp, names, toast, download, date } from "./core";
import "./astra.css";

export default function Astra({ panel = false, close }: any) {
  const { p, page, go } = useApp(),
    client = useQueryClient(),
    base = p.id + "/astra",
    cache = [p.id, "astra"];
  const result = useQuery({ queryKey: cache, queryFn: () => api(base) });
  const refresh = () => client.invalidateQueries({ queryKey: cache });
  async function remove(kind: string, id: string) {
    if (!confirm("Delete this " + kind + " data permanently?")) return false;
    await api(base + "/" + kind + "/" + id, undefined, "DELETE");
    client.removeQueries({ queryKey: [base] });
    await refresh();
    return true;
  }
  if (!result.data)
    return (
      <section>
        {result.isError ? "Unable to load assistant." : "Loading assistant…"}
      </section>
    );
  const props = { ...result.data, base, remove, refresh, panel, close };
  return (
    <div className={"da4 " + (panel ? "daDrawer" : "")}>
      <div className="bar">
        <span className="daMark">
          <Sparkles />
        </span>
        <h1>{panel ? "Divya Astra" : names[page]}</h1>
        <div className="spacer" />
        {panel ? (
          <>
            <button
              title="Open full workspace"
              onClick={() => {
                close();
                go(52);
              }}
            >
              <Expand />
            </button>
            <button title="Close assistant" onClick={close}>
              <PanelRightClose />
            </button>
          </>
        ) : (
          <span className="badge">
            <ShieldCheck size={14} /> {p.name}
          </span>
        )}
      </div>
      {panel || page === 52 ? (
        <Chat {...props} />
      ) : page === 71 ? (
        <Reports {...props} />
      ) : (
        <Library {...props} />
      )}
    </div>
  );
}

function Chat({
  base,
  remove,
  refresh,
  threads,
  findings,
  records,
  options,
  panel,
  close,
}: any) {
  const { go, bridge, send, selected, select } = useApp();
  const [thread, T] = state(""),
    [question, Q] = state("Summarize this assessment."),
    [provider, P] = state("offline"),
    [finding, F] = state(bridge.finding || ""),
    [ids, I] = state<string[]>(selected?.id ? [selected.id] : []),
    [summary, S] = state(true),
    [knowledge, K] = state(false),
    [limit, L] = state(4000),
    [preview, V] = state<any>(),
    [approved, A] = state(false),
    [busy, B] = state(false),
    [part, U] = state(""),
    [error, E] = state("");
  const [local, showInventory] = state(false);
  const pages =
    /browser (page loads?|navigations?)/i.test(question) &&
    /how many|count|total/i.test(question);
  const ajax =
    /\b(ajax|xhr|fetch)\b/i.test(question) &&
    /how many|count|total/i.test(question) &&
    !countQuestion(question);
  const metric = ajax ? "ajax-count" : pages ? "page-count" : "post-count";
  const countMode = ajax || pages || countQuestion(question);
  const [asked, setAsked] = state("");
  const answerKey = JSON.stringify([base, thread, question]);
  const counting = !local && countMode && asked === answerKey;
  const count = useQuery({
    queryKey: [base, metric],
    queryFn: () => api(base + "/" + metric),
    enabled: false,
    retry: false,
  });
  const abort = useRef<AbortController | null>(null);
  const history = useQuery({
    queryKey: [base, thread],
    queryFn: () => api(base + "/thread/" + thread),
    enabled: !!thread,
  });
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [part, history.data]);
  const choice = options.find((x: any) => x.id === provider);
  const context = {
    question,
    provider,
    thread,
    finding,
    records: ids,
    summary,
    knowledge,
    limit,
  };
  useEffect(() => {
    V(null);
    A(false);
    E("");
  }, [JSON.stringify(context)]);
  useEffect(() => () => abort.current?.abort(), []);
  async function submit() {
    if (countMode) {
      setAsked(answerKey);
      if (scroll.current) scroll.current.scrollTop = 0;
      void count.refetch();
      void refresh();
      return;
    }
    if (inventoryQuestion(question)) {
      showInventory(true);
      if (scroll.current) scroll.current.scrollTop = 0;
      return;
    }
    E("");
    if (!preview) {
      try {
        V(await api(base + "/preview", context));
      } catch {
        E(
          "Preview unavailable. Check record scope, context size and governance.",
        );
      }
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    B(true);
    U("");
    try {
      const res = await fetch("/api/" + base + "/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + sessionStorage.keyToken,
        },
        body: JSON.stringify({ ...context, token: preview.token, approved }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw Error();
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = (rest + value).split("\n");
        rest = lines.pop() || "";
        for (const line of lines) {
          const msg = JSON.parse(line);
          if (msg.error) throw Error();
          if (msg.received)
            U("Checking model output · " + msg.received + " characters");
          if (msg.part)
            U((x) => (provider === "offline" ? x + msg.part : msg.part));
          if (msg.thread) {
            if (thread === msg.thread) await history.refetch();
            T(msg.thread);
            await refresh();
            Q("");
          }
        }
      }
    } catch {
      E(
        controller.signal.aborted
          ? "Generation stopped."
          : "Generation unavailable or preview expired. Check provider and preview again.",
      );
    } finally {
      B(false);
      U("");
      V(null);
      A(false);
    }
  }
  async function jump(r: any) {
    if (r.kind === "Finding") send(46, { finding: r.id });
    else if (r.kind === "Document") send(60, { document: r.id });
    else if (r.kind === "HTTP") {
      const x = await api(base + "/record/" + r.id);
      go(6);
      select(x);
    } else {
      localStorage.setItem(
        "assess:" + base.split("/")[0],
        JSON.stringify(r.id),
      );
      go(51);
    }
    close?.();
  }
  return (
    <div className="daGrid">
      <section className="daTalk">
        <div className="bar">
          <select
            aria-label="Conversation"
            disabled={busy}
            value={thread}
            onChange={(e) => T(e.target.value)}
          >
            <option value="">New conversation</option>
            {threads.map((t: any) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <button
            title="New conversation"
            disabled={busy}
            onClick={() => {
              T("");
              Q("");
              V(null);
            }}
          >
            <Plus />
          </button>
          {thread && (
            <button
              disabled={busy}
              title="Delete conversation"
              onClick={async () => {
                if (await remove("thread", thread)) T("");
              }}
            >
              <Trash2 />
            </button>
          )}
          <div className="spacer" />
          <small>
            {countMode && !local
              ? "Local HTTP History"
              : choice?.cloud
                ? "Cloud · Approval required"
                : provider === "offline"
                  ? "Offline · Rule guidance"
                  : "Local model"}
          </small>
        </div>
        <div ref={scroll} className="daScroll" aria-live="polite">
          <div hidden={!local}>
            <Inventory key={base} question={question} />
          </div>
          {counting && (
            <div className="daAnswer">
              <b>
                HTTP History ·{" "}
                {ajax
                  ? "Local AJAX"
                  : pages
                    ? "Browser page loads"
                    : "In-scope POST requests"}
              </b>
              {count.isFetching ? (
                <p>Counting…</p>
              ) : count.isError ? (
                <p role="alert">History unavailable. Try again.</p>
              ) : (
                count.data && (
                  <>
                    {ajax ? (
                      <p>
                        {count.data.total} AJAX requests including{" "}
                        {count.data.posts} POST requests (XHR and fetch).
                      </p>
                    ) : pages ? (
                      <p>
                        {count.data.total} browser page load
                        {count.data.total === 1 ? "" : "s"} ·{" "}
                        {count.data.successful} successful (2xx). Only approved
                        main-tab navigations are recorded.
                      </p>
                    ) : (
                      <>
                        <p>
                          {count.data.checked ? (
                            <strong>
                              {count.data.matches} of {count.data.checked}{" "}
                              assessed requests contained a numeric ID.
                            </strong>
                          ) : (
                            <strong>No assessable POST requests.</strong>
                          )}
                        </p>
                        <p>
                          {count.data.total} total ·{" "}
                          {count.data.total - count.data.checked} unknown
                          (missing or unsupported body data).
                        </p>
                        <p>
                          Each request counts once. Checks JSON and URL-encoded
                          form fields like id, userId and order_id for digits.
                          Query strings are excluded.
                        </p>
                        <label>
                          Inspect a recent POST (all outcomes)
                          <select
                            value=""
                            onChange={(e) => {
                              if (e.target.value)
                                void jump({
                                  kind: "HTTP",
                                  id: e.target.value,
                                }).catch(() => E("Record unavailable."));
                            }}
                          >
                            <option value="">Choose a record…</option>
                            {records
                              .filter((r: any) => r.method === "POST")
                              .map((r: any) => (
                                <option key={r.id} value={r.id}>
                                  {date(r.t)} · {r.status} · {r.id.slice(0, 8)}
                                </option>
                              ))}
                          </select>
                        </label>
                      </>
                    )}
                    <button
                      onClick={() => {
                        go(4);
                        close?.();
                      }}
                    >
                      Open HTTP History
                    </button>
                  </>
                )
              )}
            </div>
          )}
          {!counting && !local && !thread && (
            <div className="daIntro">
              <Sparkles size={30} />
              <h2>What should we review?</h2>
              <p>
                Choose evidence, inspect the prompt and review the answer before
                taking action.
              </p>
              {[
                "Summarize this assessment.",
                "Which findings need manual review?",
                countExample,
                "How many AJAX requests are in HTTP History?",
                "How many browser page loads are in HTTP History?",
                example,
                "Compare the selected responses.",
                "Suggest remediation priorities.",
              ].map((q) => (
                <button key={q} onClick={() => Q(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
          {!local &&
            history.data?.map((m: any) => (
              <div key={m.id}>
                <p className="daUser">{m.question}</p>
                <div className="daAnswer">
                  <b>
                    {m.provider === "offline"
                      ? "Evidence summary"
                      : "Model suggestion · Verify independently"}
                  </b>
                  <pre>{m.answer}</pre>
                  <div className="bar">
                    <button
                      title="Save this answer and evidence IDs without the question or captured traffic"
                      onClick={() =>
                        download("astra-review-" + m.id + ".json", {
                          exportedAt: new Date().toISOString(),
                          messageId: m.id,
                          provider: m.provider,
                          reviewStatus:
                            m.provider === "offline"
                              ? "Evidence summary"
                              : "Model suggestion requiring independent verification",
                          answer: m.answer,
                          references: m.refs.map((r: any, i: number) => ({
                            citation: i + 1,
                            kind: r.kind,
                            id: r.id,
                          })),
                        })
                      }
                    >
                      Export answer (JSON)
                    </button>
                    {m.refs.map((r: any, i: number) => (
                      <button key={i} title={r.id} onClick={() => jump(r)}>
                        [{i + 1}] {r.kind} · {r.id.slice(0, 7)}
                      </button>
                    ))}
                  </div>
                  <small>
                    First output {m.first_ms} ms · Total {m.latency} ms
                  </small>
                </div>
              </div>
            ))}
          {part && <pre>{part}</pre>}
        </div>
        {preview && (
          <div className="daPreview">
            <b>Context preview · {preview.prompt.length} characters</b>
            <pre>{preview.prompt}</pre>
            {preview.cloud && (
              <label>
                <input
                  type="checkbox"
                  checked={approved}
                  onChange={(e) => A(e.target.checked)}
                />{" "}
                I approve this submission to {choice?.name}
              </label>
            )}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <textarea
          aria-label="Ask Divya Astra"
          maxLength={500}
          placeholder="Ask about selected evidence…"
          value={question}
          disabled={busy}
          onChange={(e) => Q(e.target.value)}
        />
        <div className="bar">
          <small>
            {countMode || local || provider === "offline"
              ? "No model tokens"
              : "Usage tracked when supplied"}
          </small>
          <div className="spacer" />
          {!busy && (
            <button
              onClick={() => {
                showInventory(!local);
                Q(local ? "" : example);
                if (scroll.current) scroll.current.scrollTop = 0;
              }}
            >
              {local ? "Back to chat" : "Parameter inventory"}
            </button>
          )}
          {local ? (
            <small>Local · Live filters</small>
          ) : busy ? (
            <button onClick={() => abort.current?.abort()}>Stop</button>
          ) : (
            <button
              className="primary"
              disabled={
                countMode
                  ? count.isFetching
                  : !choice || !question.trim() || (preview?.cloud && !approved)
              }
              onClick={submit}
            >
              {countMode
                ? "Count in HTTP History"
                : inventoryQuestion(question)
                  ? "View inventory"
                  : preview
                    ? "Send question"
                    : "Preview context"}
              <ArrowUp />
            </button>
          )}
        </div>
      </section>
      <section className="daSide">
        <h2>Sources & privacy</h2>
        <label>
          Inference
          <select
            aria-label="Assistant model"
            value={provider}
            onChange={(e) => {
              P(e.target.value);
              K(false);
            }}
          >
            {options.map((o: any) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        {!choice && <p>Disabled or unavailable. Check AI Governance.</p>}
        <label>
          <input
            type="checkbox"
            checked={summary}
            onChange={(e) => S(e.target.checked)}
          />{" "}
          Assessment & priority findings
        </label>
        <label>
          <input
            type="checkbox"
            disabled={choice?.cloud}
            checked={knowledge}
            onChange={(e) => K(e.target.checked)}
          />{" "}
          Approved knowledge · local only
        </label>
        <label>
          Finding
          <select value={finding} onChange={(e) => F(e.target.value)}>
            <option value="">No specific finding</option>
            {findings.map((x: any) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.id.slice(0, 6)}
              </option>
            ))}
          </select>
        </label>
        <label>
          HTTP records · up to two
          <select
            aria-label="HTTP records"
            multiple
            size={5}
            value={ids}
            onChange={(e) =>
              I(Array.from(e.target.selectedOptions, (x) => x.value).slice(-2))
            }
          >
            {records.map((r: any) => (
              <option key={r.id} value={r.id}>
                {r.method} · {r.status} · {r.format} · {r.id.slice(0, 6)}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={() => {
            F("");
            I([]);
            S(false);
            K(false);
          }}
        >
          Clear sources
        </button>
        <label>
          Context budget · {limit} characters
          <input
            type="range"
            min={512}
            max={8000}
            value={limit}
            onChange={(e) => L(+e.target.value)}
          />
        </label>
        <p>
          Each question uses only the preview. History is stored locally. Cloud
          prompts use predefined tasks and minimized facts.
        </p>
        <button
          onClick={() => {
            close?.();
            go(64);
          }}
        >
          Governance settings
        </button>
        {threads.length > 0 && (
          <button
            disabled={busy}
            onClick={async () => {
              if (await remove("thread", "all")) T("");
            }}
          >
            Delete all conversations
          </button>
        )}
      </section>
    </div>
  );
}

function Library({ base, refresh, remove, documents, encoder }: any) {
  const { page, send, bridge, go } = useApp();
  const [q, Q] = state(""),
    [hits, H] = state<any>(),
    [id, I] = state(bridge.document || documents[0]?.id || "");
  const [form, F] = state<any>({
    collection: "Internal guidance",
    title: "",
    source: "",
    verified: "",
    license: "",
    approved: false,
    text: "",
  });
  const doc = documents.find((x: any) => x.id === id);
  const text = useQuery({
    queryKey: [base, "doc", id],
    queryFn: () => api(base + "/library/" + id),
    enabled: !!doc,
  });
  if (page === 60)
    return (
      <section>
        <div className="bar">
          <select
            aria-label="Document version"
            value={id}
            onChange={(e) => I(e.target.value)}
          >
            {documents.map((d: any) => (
              <option key={d.id} value={d.id}>
                {d.title} · v{d.version}
              </option>
            ))}
          </select>
          <button onClick={() => go(59)}>Library</button>
        </div>
        {doc ? (
          <>
            <h2>{doc.title}</h2>
            <p>
              {doc.source} · {doc.license || "License unspecified"} · Imported{" "}
              {date(doc.t)} · Verified {doc.verified} ·{" "}
              {doc.approved ? "Approved" : "Private"}
            </p>
            <pre className="daAnswer">{text.data}</pre>
            <div className="bar">
              <button
                onClick={async () => {
                  await api(base + "/library/" + id, {});
                  toast("Index rebuilt");
                }}
              >
                Reindex
              </button>
              <button
                onClick={async () => {
                  if (await remove("library", id)) go(59);
                }}
              >
                Delete version
              </button>
            </div>
          </>
        ) : (
          <p>Import a document in the library first.</p>
        )}
      </section>
    );
  return (
    <div className="daGrid">
      <section>
        <h2>
          <BookOpen /> Collections · {documents.length} versions
        </h2>
        <form
          className="bar"
          onSubmit={async (e) => {
            e.preventDefault();
            H(await api(base + "/search?q=" + encodeURIComponent(q)));
          }}
        >
          <input
            required
            placeholder="Find approved guidance"
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
          <button>Search knowledge</button>
        </form>
        {hits && (
          <p>
            {hits.hits.length} matches · {hits.ms} ms{" "}
            <button onClick={() => H(null)}>Clear</button>
          </p>
        )}
        {(hits?.hits || documents).map((d: any) => (
          <div key={d.id + ":" + d.ordinal} className="daAnswer">
            <button onClick={() => send(60, { document: d.id })}>
              {d.title} · v{d.version}
            </button>
            <p>
              {d.name || "Matched excerpt"} · {d.verified}{" "}
              {d.stale ? "· Verification overdue" : ""}{" "}
              {d.approved === 0 ? "· Private" : ""}
            </p>
            {d.text}
          </div>
        ))}
        {!documents.length && (
          <p>
            Import a reviewed text document. Reusing its title and collection
            creates a version.
          </p>
        )}
        {!!documents.length && (
          <button
            onClick={async () => {
              if (await remove("library", "all")) H(null);
            }}
          >
            Delete library & indexes
          </button>
        )}
      </section>
      <section>
        <form
          className="daSide"
          onSubmit={async (e) => {
            e.preventDefault();
            const id = await api(base + "/library", form);
            await refresh();
            send(60, { document: id });
          }}
        >
          <h2>Import knowledge</h2>
          <small>Local index · {encoder}</small>
          {["collection", "title", "source", "license", "verified"].map((k) => (
            <label key={k}>
              {k === "verified" ? "Last verified" : k}
              <input
                aria-label={"Document " + k}
                required={k !== "license"}
                type={k === "verified" ? "date" : "text"}
                maxLength={100}
                value={form[k]}
                onChange={(e) => F({ ...form, [k]: e.target.value })}
              />
            </label>
          ))}
          <input
            type="file"
            accept=".txt,.md"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f && f.size <= 28000) F({ ...form, text: await f.text() });
              else toast("Choose a text file under 28 KB");
            }}
          />
          <textarea
            aria-label="Document text"
            required
            maxLength={28000}
            placeholder="Paste authorized text…"
            value={form.text}
            onChange={(e) => F({ ...form, text: e.target.value })}
          />
          <label>
            <input
              type="checkbox"
              checked={form.approved}
              onChange={(e) => F({ ...form, approved: e.target.checked })}
            />{" "}
            Approve for local retrieval
          </label>
          <button className="primary">Index document</button>
        </form>
      </section>
    </div>
  );
}

function Reports({ base, refresh, remove, types, drafts, findings }: any) {
  const [kind, K] = state(types[0]),
    [notes, N] = state(""),
    [finding, F] = state(""),
    [id, I] = state(drafts[0]?.id || "");
  const text = useQuery({
    queryKey: [base, "draft", id],
    queryFn: () => api(base + "/draft/" + id),
    enabled: !!id,
  });
  return (
    <div className="daGrid">
      <section>
        <h2>
          <FileText /> Report preview
        </h2>
        <select
          aria-label="Saved draft"
          value={id}
          onChange={(e) => I(e.target.value)}
        >
          <option value="">Choose saved draft</option>
          {drafts.map((x: any) => (
            <option key={x.id} value={x.id}>
              {date(x.t)} · {x.kind}
            </option>
          ))}
        </select>
        <pre className="daAnswer">
          {text.data ||
            "Generate a draft from scoped Phase 3 records. Counts are calculated from stored evidence."}
        </pre>
        {text.data && (
          <div className="bar">
            <button
              onClick={() => {
                const old = drafts.find((d: any) => d.id === id);
                if (old) K(old.kind);
                N(
                  text.data
                    .split("Reviewer notes\n")
                    .slice(1)
                    .join("Reviewer notes\n"),
                );
                toast("Edit notes and generate a new snapshot.");
              }}
            >
              Revise notes
            </button>
            <button
              onClick={() => download("review-" + id + ".txt", text.data)}
            >
              Export text
            </button>
            <button
              onClick={async () => {
                if (await remove("draft", id)) I("");
              }}
            >
              Delete draft
            </button>
          </div>
        )}
      </section>
      <section className="daSide">
        <h2>Prepare draft</h2>
        <select
          aria-label="Report type"
          value={kind}
          onChange={(e) => K(e.target.value)}
        >
          {types.map((t: string) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {kind === types[3] && (
          <select
            aria-label="Report finding"
            value={finding}
            onChange={(e) => F(e.target.value)}
          >
            <option value="">Select finding</option>
            {findings.map((x: any) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        )}
        <p>
          Deterministic summary · Built-in rules only. Add reviewed
          interpretation below. Metrics remain locked.
        </p>
        <textarea
          aria-label="Reviewer notes"
          value={notes}
          rows={9}
          maxLength={3000}
          onChange={(e) => N(e.target.value)}
        />
        <button
          className="primary"
          disabled={kind === types[3] && !finding}
          onClick={async () => {
            try {
              const next = await api(base + "/draft", { kind, notes, finding });
              await refresh();
              I(next);
            } catch {
              toast("Check eligible findings and completed assessment count.");
            }
          }}
        >
          Generate draft
        </button>
      </section>
    </div>
  );
}
