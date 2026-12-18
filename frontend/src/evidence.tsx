import { production } from "./mode";
import { useState } from "react";
import {
  Bookmark,
  Folder,
  Plus,
  Trash2,
  Save,
  Download,
  Paperclip,
  FileText,
} from "lucide-react";
import { api, date, download, names, toast, useApp } from "./core";
import "./evidence.css";

const status = [
  "Observation",
  "Needs Review",
  "Confirmed",
  "False Positive",
  "Resolved",
  "Retest Required",
];
const severity = [
  "Unrated",
  "Informational",
  "Low",
  "Medium",
  "High",
  "Critical",
];
const types = [
  "Text note",
  "HTTP transaction",
  "Request and response",
  "WebSocket message",
  "Input test result",
  "API validation",
  "Comparison",
  "Screenshot",
  "Supporting text",
];
const sensitive =
  /(bearer\s+\S+|-----BEGIN .*PRIVATE KEY|eyJ[\w-]+\.[\w-]+\.|(?:password|authorization|cookie|api[_-]?key|secret|access_token|refresh_token|session[_-]?id)\s*["\\]*\s*[:=])/i;
function safeText(text: any) {
  return typeof text === "string" ? text : "";
}
function fresh(text = "") {
  return {
    id: "",
    title: "",
    data: {
      text,
      folder: "Inbox",
      type: types[0],
      severity: severity[0],
      confidence: "Unassessed",
      status: status[0],
      links: [],
    },
  };
}
async function readFile(file: File) {
  if (file.size > 2_000_000) throw Error("Use a file under 2 MB.");
  if (/\.(txt|md|json|csv|xml|log)$/i.test(file.name)) {
    if (file.size > 30000) throw Error("Text files must be under 30 KB.");
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
    if (sensitive.test(text))
      throw Error("Remove sensitive fields before import.");
    return { type: "Supporting text", text };
  }
  if (!/\.(png|jpg|jpeg)$/i.test(file.name))
    throw Error("Choose PNG, JPEG or a text file.");
  if (
    !confirm(
      "Use only a sanitized screenshot. It will be stored as a reduced JPEG with metadata removed. Continue?",
    )
  )
    return;
  const pic = await createImageBitmap(file, {
    resizeWidth: 600,
    resizeQuality: "high",
  });
  try {
    if (pic.height > 1500) throw Error("Crop this image before attaching.");
    let canvas = document.createElement("canvas");
    for (let width of [600, 480, 360, 240]) {
      canvas.width = width;
      canvas.height = Math.round((pic.height * width) / pic.width);
      canvas
        .getContext("2d")!
        .drawImage(pic, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL("image/jpeg", 0.75);
      if (image.length < 39000) return { type: "Screenshot", image };
    }
    throw Error("Crop this image before attaching.");
  } finally {
    pic.close();
  }
}
export default function Evidence() {
  const { page, p, docs, bridge, store, remove, go, send } = useApp();
  const finding = page === 25,
    kind = finding ? "finding" : "evidence",
    rows = docs.filter((r: any) => r.kind === kind),
    assets = docs.filter((r: any) => r.kind === "evidence");
  const [draft, edit] = useState<any>(() => fresh(safeText(bridge?.text))),
    [search, query] = useState(""),
    [folder, setFolder] = useState(""),
    [stars, only] = useState(false),
    [busy, setBusy] = useState(false),
    [dirty, change] = useState(!!bridge?.text);
  const data = draft.data,
    links = Array.isArray(data.links) ? data.links : [],
    folders = Array.from(
      new Set<string>([
        "Inbox",
        "Review",
        "Archive",
        ...rows.map((r: any) => safeText(r.data.folder) || "Inbox"),
      ]),
    );
  const matches = rows.filter(
    (r: any) =>
      (!folder || folder === (r.data.folder || "Inbox")) &&
      (!stars || r.data.star) &&
      [
        r.title,
        r.data.tags,
        r.data.text,
        r.data.status,
        r.data.folder,
        r.data.endpoint,
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  function patch(fields: any) {
    edit({ ...draft, data: { ...data, ...fields } });
    change(true);
  }
  function open(row: any) {
    if (!dirty || confirm("Discard unsaved changes?")) {
      edit(row);
      change(false);
    }
  }
  function field(name: string, label: string, opts?: string[], area = false) {
    let bind = {
      value: safeText(data[name]),
      onChange: (e: any) => patch({ [name]: e.target.value }),
    };
    return (
      <label>
        {label}
        {opts ? (
          <select {...bind}>
            <option value="">Select</option>
            {opts.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : area ? (
          <textarea {...bind} rows={name === "text" ? 7 : 3} />
        ) : (
          <input {...bind} maxLength={200} />
        )}
      </label>
    );
  }
  async function save() {
    const title = draft.title.trim();
    if (!title) return toast("Enter a title.");
    const payload = {
      ...data,
      folder: data.folder?.trim() || "Inbox",
      links: links.filter((id: string) => assets.some((a: any) => a.id === id)),
    };
    if (
      production &&
      finding &&
      (!safeText(data.rule).trim() || !payload.links.length)
    )
      return toast("Enter an assessment rule and link supporting evidence.");
    if (production && finding && data.status === "Confirmed")
      return toast("Use assessment review to confirm a finding.");
    let raw = JSON.stringify(payload);
    if (sensitive.test(raw + " " + title))
      return toast("Remove sensitive fields before saving.");
    if (new TextEncoder().encode(raw).length > 49000)
      return toast("Reduce this record to under 49 KB.");
    if (
      data.status === "Confirmed" &&
      !confirm("Confirm this finding after manual review?")
    )
      return;
    setBusy(true);
    try {
      const id = await store(kind, title, payload, draft.id || undefined);
      if (id) {
        edit({ ...draft, id, title, data: payload });
        change(false);
        toast("Saved to this project");
      }
    } finally {
      setBusy(false);
    }
  }
  async function move(id: string, target: string) {
    const row = rows.find((x: any) => x.id === id);
    if (!row) return;
    await store(kind, row.title, { ...row.data, folder: target }, id);
    if (draft.id === id) edit({ ...draft, data: { ...data, folder: target } });
    toast("Moved to " + target);
  }
  async function exportIndex() {
    const allow = (list: string[], v: string) =>
      list.includes(v) ? v : undefined;
    const index = matches.map((x: any) => ({
      id: x.id,
      updated: date(x.t),
      kind,
      severity: allow(severity, x.data.severity),
      status: allow(status, x.data.status),
      type: allow(types, x.data.type),
      linkedEvidence: assets
        .filter(
          (a: any) =>
            Array.isArray(x.data.links) && x.data.links.includes(a.id),
        )
        .map((a: any) => a.id),
    }));
    await api(p.id + "/event/Evidence%20export", {});
    download(kind + "-index.json", index);
  }
  const endpoints = p.rules
    .filter(
      (r: any) =>
        r.state === "Approved" &&
        (!r.expires || r.expires >= new Date().toISOString().slice(0, 10)),
    )
    .map((r: any) => r.scheme + "://" + r.host + ":" + r.port + r.path);
  return (
    <div className="ev">
      <div className="heading">
        <h1>{names[page]}</h1>
        <span className="badge">{rows.length} records</span>
        <div className="spacer" />
        <button
          onClick={() => {
            if (!dirty || confirm("Discard unsaved changes?"))
              go(finding ? 24 : 25);
          }}
        >
          {names[finding ? 24 : 25]}
        </button>
        <button
          disabled={!matches.length}
          title="Filtered metadata only. Excludes text, titles and images."
          onClick={exportIndex}
        >
          <Download />
          Export index
        </button>
        <button
          className="primary"
          onClick={() =>
            open({
              ...fresh(),
              data: { ...fresh().data, folder: folder || "Inbox" },
            })
          }
        >
          <Plus />
          New {kind}
        </button>
      </div>
      <div className="evlayout">
        <section>
          <div className="bar">
            <input
              aria-label="Search records"
              placeholder="Search notes, tags, titles…"
              value={search}
              onChange={(e) => query(e.target.value)}
            />
            <button
              title="Bookmarks only"
              className={stars ? "chosen" : ""}
              onClick={() => only(!stars)}
            >
              <Bookmark />
            </button>
          </div>
          <div className="evfolders">
            {["", ...folders].map((v) => (
              <button
                key={v}
                className={folder === v ? "chosen" : ""}
                onClick={() => setFolder(v)}
                onDragOver={(e) => v && e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (v) move(e.dataTransfer.getData("text/plain"), v);
                }}
              >
                <Folder />
                {v || "All"}
              </button>
            ))}
          </div>
          <p>
            Drag manual records onto folders. Chakra records open in the finding
            workspace.
          </p>
          {matches.map((r: any) => (
            <button
              key={r.id}
              className={"evrecord " + (r.id === draft.id ? "chosen" : "")}
              draggable={!r.data.assessmentFinding}
              onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)}
              onClick={() =>
                r.data.assessmentFinding
                  ? send(46, { finding: r.data.assessmentFinding })
                  : open({ ...r, data: { ...fresh().data, ...r.data } })
              }
            >
              {r.data.star ? <Bookmark /> : <FileText />}
              <span>
                {r.title}
                <small>
                  {date(r.t)} UTC · {safeText(r.data.status) || "Observation"}
                </small>
              </span>
            </button>
          ))}
          {!matches.length && (
            <p>No matching records. Save a new {kind} to see it here.</p>
          )}
        </section>
        <section>
          <div className="bar">
            <h2>
              {draft.id ? "Edit" : "New"} {kind}{" "}
              <button onClick={() => go(45)}>Review findings</button>
            </h2>
            <div className="spacer" />
            <button
              title="Bookmark record"
              className={data.star ? "chosen" : ""}
              onClick={() => patch({ star: !data.star })}
            >
              <Bookmark fill={data.star ? "currentColor" : "none"} />
            </button>
            {draft.id && (
              <button
                title="Delete record"
                onClick={async () => {
                  if (confirm("Delete this record permanently?")) {
                    await remove(draft.id);
                    edit(fresh());
                    change(false);
                  }
                }}
              >
                <Trash2 />
              </button>
            )}
            <button className="primary" disabled={busy} onClick={save}>
              <Save />
              Save {kind}
            </button>
          </div>
          <p>
            Use sanitized content only. The export index contains identifiers,
            timestamps and classifications only.
          </p>
          <label>
            Title
            <input
              value={draft.title}
              maxLength={160}
              onChange={(e) => {
                edit({ ...draft, title: e.target.value });
                change(true);
              }}
              placeholder="Name this observation"
            />
          </label>
          <div className="evgrid">
            {field("folder", "Folder")}
            {field("tags", "Tags")}
            {field(
              "status",
              "Review status",
              production && finding
                ? status.filter((x) => x !== "Confirmed")
                : status,
            )}
            {field("severity", "Severity", severity)}
            {field("confidence", "Confidence", [
              "Unassessed",
              "Low",
              "Medium",
              "High",
            ])}
            {finding
              ? field(
                  "endpoint",
                  "Approved scope",
                  Array.from(new Set<string>(endpoints)),
                )
              : field("type", "Evidence type", types)}
          </div>
          {field(
            "text",
            finding ? "Description" : "Observation",
            undefined,
            true,
          )}
          {finding ? (
            <>
              <div className="evgrid">
                {production && field("rule", "Assessment rule")}
                {field("expected", "Expected behavior", undefined, true)}
                {field("observed", "Observed behavior", undefined, true)}
                {field("impact", "Impact", undefined, true)}
                {field("remediation", "Remediation", undefined, true)}
              </div>
              {field("review", "Reviewer notes", undefined, true)}
              <h2>Supporting evidence</h2>
              {!assets.length && <p>Save evidence first, then link it here.</p>}
              {assets.map((a: any) => (
                <label key={a.id} className="evlink">
                  <input
                    type="checkbox"
                    checked={links.includes(a.id)}
                    onChange={(e) =>
                      patch({
                        links: e.target.checked
                          ? [...links, a.id]
                          : links.filter((id: string) => id !== a.id),
                      })
                    }
                  />
                  {a.title}
                </label>
              ))}
            </>
          ) : (
            <>
              {field("review", "Reviewer notes", undefined, true)}
              <label>
                <span>
                  <Paperclip /> Attach sanitized screenshot or replace
                  observation with a text file
                </span>
                <input
                  type="file"
                  accept=".png,.jpeg,.jpg,.txt,.json,.csv,.md,.xml,.log"
                  onChange={async (e) => {
                    let file = e.target.files?.[0];
                    if (!file) return;
                    setBusy(true);
                    try {
                      let update = await readFile(file);
                      if (update) patch(update);
                    } catch (err) {
                      toast((err as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </label>
              {safeText(data.image).startsWith("data:image/jpeg;base64,") && (
                <>
                  <img alt="Sanitized attachment" src={data.image} />
                  <button onClick={() => patch({ image: undefined })}>
                    Remove screenshot
                  </button>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
