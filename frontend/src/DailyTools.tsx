import { useEffect, useRef, useState } from "react";
import "./daily.css";
import { api } from "./core";
const categories = [
  "Web",
  "Network",
  "Crypto",
  "Forensics",
  "Intelligence",
  "Developer",
];
export const catalog = `Web Scraper|Saved HTML source
Endpoint Inventory|OpenAPI JSON or YAML
Directory Inventory|Select a local folder
HTTP Header Analyzer|HTTP headers, one per line
SSL Certificate Viewer|PEM text or DER file
Cookie Analyzer|Set-Cookie headers, one per line
DNS Record Viewer|Managed domain||A AAAA MX TXT NS CNAME SOA
WHOIS Lookup|Managed domain for RDAP registration lookup
IP Information|IPv4 or IPv6 address
CIDR Calculator|Network, e.g. 192.168.1.0/24
HAR File Analyzer|HAR JSON • slowest requests first
Hash Generator|Text or file||SHA-256 SHA-384 SHA-512
Hash Identifier|Hex digests, one per line
Base64 Converter|UTF-8 text or Base64||Encode Decode
JWT Inspector|JWT • decode only, signature unverified
URL Converter|Text or encoded URL component||Encode Decode
AES Encryption|Plaintext or Base64 ciphertext|Passphrase|Encrypt Decrypt
Password Generator|Length from 12 to 256
EXIF Metadata Viewer|Image file
File Signature Detector|Binary file
File Integrity Checker|File to verify|Expected hexadecimal checksum|SHA-256 SHA-384 SHA-512
Timestamp Converter|ISO date or Unix timestamp||Seconds Milliseconds
Log Analyzer|Log lines|Optional filter
URL Reputation Checker|Public HTTP(S) URL|Optional blocklist, one URL per line
File Hash Reputation|MD5, SHA-1 or SHA-256|Optional blocklist, one hash per line
Email Header Analyzer|Raw email headers
IOC Extractor|Report with URLs, domains, IPs or hashes
Regex Tester|Sample text • first 10,000 matches|Pattern without delimiters|g gi gm gim gs gu
JSON Formatter|JSON to validate and format|Optional second JSON to compare
Text Diff Checker|Original text|Revised text`
  .split("\n")
  .map((row, i) => {
    const [name, hint, extra, modes] = row.split("|");
    return {
      name,
      hint,
      extra,
      modes: modes?.split(" "),
      id: i + 1,
      group: categories[[6, 11, 18, 23, 27, 30].findIndex((n) => i < n)],
    };
  });
export default function DailyTools({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null),
    [q, search] = useState(""),
    [group, filter] = useState("All"),
    [id, open] = useState(0);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const items = catalog.filter(
    (t) =>
      (group === "All" || group === t.group) &&
      [t.name, t.hint, t.group, t.modes]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <dialog className="daily" ref={ref} onCancel={close}>
      <div className="dailyTop">
        <strong>SecureIT / Daily tools</strong>
        <button onClick={close}>Close ×</button>
      </div>
      {id ? (
        <Panel id={id} back={() => open(0)} />
      ) : (
        <>
          <input
            autoFocus
            type="search"
            placeholder="Search 30 tools by name or input…"
            value={q}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && items.length) open(items[0].id);
            }}
          />
          <div className="dailyTabs">
            {["All", ...categories].map((c) => (
              <button
                key={c}
                aria-pressed={group === c}
                onClick={() => filter(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="dailyGrid">
            {items.map((t) => (
              <button key={t.id} onClick={() => open(t.id)}>
                <small>
                  {t.group} / {String(t.id).padStart(2, "0")}
                </small>
                <b>{t.name}</b>
                {t.hint}
              </button>
            ))}
          </div>
          {!items.length && "No matches. Try another category or search term."}
        </>
      )}
    </dialog>
  );
}
function Panel({ id, back }: { id: number; back: () => void }) {
  const { name, hint, extra, modes } = catalog[id - 1],
    required = [3, 19, 20, 21].includes(id),
    binary = required || [5, 12].includes(id);
  const [a, setA] = useState(id === 18 ? "24" : ""),
    [b, setB] = useState(""),
    [mode, setMode] = useState(modes?.[0] || ""),
    [files, setFiles] = useState<File[]>([]),
    [result, set] = useState<{
      text?: string;
      error?: string;
    }>({}),
    [busy, start] = useState(false);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  async function execute() {
    start(true);
    set({});
    try {
      if (required && !files.length)
        throw Error("Choose a file or folder first");
      if (id !== 3 && files.some((f) => f.size > 32000000))
        throw Error("Maximum file size is 32 MB");
      const text = files.length && !binary ? await files[0].text() : a;
      if (!files.length && !text && ![12, 14, 16, 30].includes(id))
        throw Error("Enter input first");
      if (id === 28 && !b) throw Error("Enter a pattern");
      const w = new Worker(new URL("./daily.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.current = w;
      const timer = setTimeout(
        () => finish({ error: "Time limit reached. Try a smaller input." }),
        15000,
      );
      function finish(r: typeof result) {
        clearTimeout(timer);
        w.terminate();
        set(r);
        start(false);
      }
      w.onmessage = async ({ data }) => {
        if (!data.lookup) return finish(data);
        clearTimeout(timer);
        w.terminate();
        try {
          const response = await api("daily/lookup", data.lookup);
          if (response.error) return finish({ error: response.error });
          const local = id === 9 ? JSON.parse(data.text) : {};
          delete local.lookup;
          finish({ text: JSON.stringify({ ...local, ...response }, null, 2) });
        } catch (err) {
          finish({ error: String(err) });
        }
      };
      w.onerror = (e) => finish({ error: e.message || "Unable to load tool" });
      w.postMessage([id, text, b, mode, binary ? files : []]);
    } catch (e) {
      set({ error: String(e) });
      start(false);
    }
  }
  return (
    <>
      <button onClick={back}>← All tools</button>
      <h2>{name}</h2>
      <fieldset disabled={busy} onChange={() => set({})}>
        <label>
          {hint}
          {!required && !files.length && (
            <textarea
              spellCheck={false}
              value={a}
              onChange={(e) => setA(e.target.value)}
            />
          )}
        </label>
        {[
          1, 2, 3, 4, 5, 6, 11, 12, 19, 20, 21, 23, 26, 27, 28, 29, 30,
        ].includes(id) && (
          <input
            type="file"
            aria-label="Local file"
            {...(id === 3 ? { webkitdirectory: "" } : {})}
            onChange={(e) => setFiles(Array.from(e.target.files || []))}
          />
        )}
        {extra && (
          <label>
            {extra}
            {id === 17 ? (
              <input
                type="password"
                autoComplete="off"
                value={b}
                onChange={(e) => setB(e.target.value)}
              />
            ) : (
              <textarea
                spellCheck={false}
                value={b}
                onChange={(e) => setB(e.target.value)}
              />
            )}
          </label>
        )}
        {modes && (
          <select
            aria-label="Mode"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            {modes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        )}
        {id === 7 && <p>Shares the managed domain with Google Public DNS.</p>}
        {id === 8 && <p>Queries the domain registry via RDAP.</p>}
        {id === 9 && (
          <p>
            Public addresses are sent to IPinfo for approximate location and
            ownership.
          </p>
        )}
        {id === 24 && !b.trim() && (
          <p>
            SecureIT checks the URL against OpenPhish without sending it to the
            feed provider.
          </p>
        )}
        {id === 25 && !b.trim() && (
          <p>
            Shares only the digest with CIRCL hashlookup for known-file
            information.
          </p>
        )}
        <button className="dailyRun" onClick={execute}>
          {busy
            ? "Working…"
            : [7, 8, 9, 24, 25].includes(id)
              ? "Check now"
              : "Run tool"}
        </button>
      </fieldset>
      <div aria-live="polite">
        {result.error && <p role="alert">{result.error}</p>}
        {result.text !== undefined && (
          <>
            <button
              onClick={() =>
                navigator.clipboard
                  .writeText(result.text!)
                  .catch(() => alert("Select the output to copy manually."))
              }
            >
              Copy result
            </button>
            <pre>{result.text || "(empty)"}</pre>
          </>
        )}
      </div>
    </>
  );
}
