import React, { useEffect, useRef, useState } from "react";
import { Star, Plug, Unplug, Send, Download } from "lucide-react";
import { useApp, toast } from "./core";
type Frame = {
  session: string;
  at: string;
  direction: "Sent" | "Received";
  text: string;
  bytes: number;
  star?: boolean;
};
const lengthOf = (s: string) => new TextEncoder().encode(s).length;
const hasSecret = (s: string) =>
  /(?:bearer\s+|-----BEGIN .*PRIVATE KEY|eyJ[\w-]+\.[\w-]+\.|(?:password|authorization|cookie|api[_-]?key|secret|access_token|refresh_token|token)\s*["\\]*\s*[:=])/i.test(
    s,
  );
function formatted(s: string) {
  try {
    return JSON.stringify(JSON.parse(s), null, 2);
  } catch {
    return s;
  }
}
export default function SocketStudio() {
  const { p, send, go, exportFile } = useApp();
  const ws = useRef<WebSocket | null>(null);
  const [status, set] = useState("Offline"),
    [sessions, list] = useState<string[]>([]),
    [session, choose] = useState(""),
    [frames, update] = useState<Frame[]>([]),
    [current, focus] = useState(0),
    [message, write] = useState('{\n  "event": "hello",\n  "sample": 1\n}'),
    [json, syntax] = useState(true),
    [waiting, wait] = useState(false),
    [q, search] = useState(""),
    [starred, stars] = useState(false),
    [errors, log] = useState<string[]>([]),
    [selected, select] = useState<number[]>([]);
  const incoming = frames[current],
    online = status === "Connected";
  useEffect(
    () => () => {
      const socket = ws.current;
      ws.current = null;
      socket?.close();
    },
    [],
  );
  function disconnect() {
    const socket = ws.current;
    ws.current = null;
    socket?.close();
    set("Offline");
    wait(false);
  }
  function connect() {
    if (ws.current || sessions.length >= 5) return;
    set("Connecting");
    const socket = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/studio/" + p.id);
    ws.current = socket;
    let id = "",
      pending = "";
    socket.onopen = () => {
      if (ws.current === socket) socket.send(sessionStorage.keyToken);
    };
    socket.onmessage = (e) => {
      if (ws.current !== socket) return;
      const x = JSON.parse(e.data);
      if (x.id) {
        id = x.id;
        list((old) => [id, ...old]);
        choose(id);
        set("Connected");
        return;
      }
      if (id && typeof x.message === "string") {
        wait(false);
        const pair: Frame[] = [
          {
            session: id,
            at: pending,
            direction: "Sent",
            text: x.message,
            bytes: lengthOf(x.message),
          },
          {
            session: id,
            at: new Date().toISOString(),
            direction: "Received",
            text: x.message,
            bytes: lengthOf(x.message),
          },
        ];
        update((old) => [...old, ...pair]);
        choose(id);
        focus(-1);
      }
    };
    socket.onclose = (e) => {
      if (ws.current !== socket) return;
      disconnect();
      if (e.code !== 1000)
        log((old) =>
          [
            new Date().toISOString().slice(11, 19) +
              " · " +
              e.code +
              " · Check /echo approval, message limits and idle timeout.",
            ...old,
          ].slice(0, 5),
        );
    };
    socket.addEventListener("outbound", () => {
      pending = new Date().toISOString();
    });
  }
  useEffect(() => {
    if (current === -1) focus(frames.length - 1);
  }, [frames, current]);
  function transmit() {
    if (
      !online ||
      waiting ||
      !message ||
      lengthOf(message) > 4096 ||
      !ws.current ||
      ws.current.readyState !== 1
    )
      return;
    let s = message;
    if (json) {
      try {
        s = JSON.stringify(JSON.parse(message));
      } catch {
        return toast("Check JSON syntax.");
      }
    }
    if (hasSecret(s) || hasSecret(message))
      return toast("Use synthetic messages without secrets.");
    if (!confirm("Send this synthetic message to the approved local echo lab?"))
      return;
    if (ws.current.readyState !== 1) return;
    wait(true);
    ws.current.dispatchEvent(new Event("outbound"));
    ws.current.send(message);
  }
  const filtered = frames
    .map((x, i) => ({ ...x, i }))
    .filter(
      (x) =>
        (!session || x.session === session) &&
        (!starred || x.star) &&
        x.text.toLowerCase().includes(q.toLowerCase()),
    )
    .reverse();
  return (
    <>
      <section>
        <div className="bar">
          <span className="badge">{status}</span>
          <code>ws://127.0.0.1:8877/echo</code>
          <span>Local fixture</span>
          <div className="spacer" />
          <button onClick={() => go(10)}>Lab setup</button>
          {status === "Offline" ? (
            <button
              disabled={sessions.length >= 5}
              className="primary"
              onClick={connect}
            >
              <Plug />
              {sessions.length ? "Reconnect" : "Connect"}
            </button>
          ) : (
            <button onClick={disconnect}>
              <Unplug />
              Disconnect
            </button>
          )}
        </div>
        <p>
          Use synthetic data only. Each connection allows 100 messages, 4 KiB
          each, up to four per second. Idle connections close after 120 seconds.
          Clear to reset the five-session limit.
        </p>
        {errors.map((msg, i) => (
          <p key={i}>{msg}</p>
        ))}
      </section>
      <div className="split">
        <section>
          <h2>
            Message timeline <span className="badge">{filtered.length}</span>
            <button
              disabled={status !== "Offline"}
              onClick={() => {
                list([]);
                update([]);
                focus(0);
                choose("");
                select([]);
                log([]);
                write("");
              }}
            >
              Clear
            </button>
          </h2>
          <div className="bar">
            <select
              aria-label="Session"
              value={session}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All sessions</option>
              {sessions.map((x) => (
                <option key={x} value={x}>
                  {x.slice(0, 8)} ·{" "}
                  {x === sessions[0] && online ? "Open" : "Closed"}
                </option>
              ))}
            </select>
            <input
              type="search"
              placeholder="Search messages"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <button title="Bookmarks" onClick={() => stars(!starred)}>
              <Star fill={starred ? "orange" : "none"} />
            </button>
            <button
              disabled={!filtered.length}
              onClick={() => {
                if (confirm("Export visible synthetic messages as JSON?"))
                  exportFile("messages.json", filtered);
              }}
            >
              <Download />
              JSON
            </button>
            <button
              disabled={selected.length !== 2}
              onClick={() =>
                send(19, {
                  left: frames[selected[0]].text,
                  right: frames[selected[1]].text,
                })
              }
            >
              Compare {selected.length}/2
            </button>
          </div>
          <div style={{ height: "45vh", overflow: "auto" }}>
            <table>
              <thead>
                <tr>
                  {["", "UTC", "Direction", "Bytes", "Message", ""].map(
                    (s, i) => (
                      <th key={i}>{s}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {filtered.map((x) => (
                  <tr
                    key={x.i}
                    className={current === x.i ? "chosen" : ""}
                    onClick={() => focus(x.i)}
                  >
                    <td>
                      <input
                        type="checkbox"
                        aria-label={"Compare frame " + x.i}
                        checked={selected.includes(x.i)}
                        onChange={() =>
                          select(
                            selected.includes(x.i)
                              ? selected.filter((i) => i !== x.i)
                              : [...selected.slice(-1), x.i],
                          )
                        }
                      />
                    </td>
                    <td>{x.at.slice(11, 23)}</td>
                    <td>
                      <span
                        className={
                          "tag " + (x.direction === "Sent" ? "post" : "t2")
                        }
                      >
                        {x.direction}
                      </span>
                    </td>
                    <td>{x.bytes}</td>
                    <td>
                      <code>{x.text.slice(0, 32)}</code>
                    </td>
                    <td>
                      <button
                        title="Bookmark message"
                        onClick={() =>
                          update(
                            frames.map((v, i) =>
                              x.i === i ? { ...v, star: !v.star } : v,
                            ),
                          )
                        }
                      >
                        <Star fill={x.star ? "orange" : "none"} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filtered.length && (
              <p>
                Connect and send a message to see acknowledged exchanges here.
              </p>
            )}
          </div>
        </section>
        <section>
          <h2>
            Compose <div className="spacer" />
            <select
              aria-label="Message format"
              value={json ? "JSON" : "Text"}
              onChange={(e) => syntax(e.target.value === "JSON")}
            >
              <option>JSON</option>
              <option>Text</option>
            </select>
          </h2>
          <textarea
            aria-label="Message body"
            style={{
              width: "100%",
              height: "18vh",
              background: "var(--hover)",
              color: "var(--fg)",
              border: "1px solid var(--line)",
              padding: 12,
              font: "13px/1.55 Consolas,monospace",
              borderRadius: 8,
            }}
            maxLength={4096}
            value={message}
            onChange={(e) => write(e.target.value)}
          />
          <div className="bar">
            {lengthOf(message)} / 4096 B<div className="spacer" />
            <button
              className="primary"
              disabled={
                !online || waiting || !message || lengthOf(message) > 4096
              }
              onClick={transmit}
            >
              <Send />
              {waiting ? "Awaiting echo" : "Send message"}
            </button>
          </div>
          <hr />
          <h2>
            Message viewer
            {incoming && (
              <button onClick={() => send(24, { text: incoming.text })}>
                Save evidence
              </button>
            )}
          </h2>
          {incoming ? (
            <>
              <p>
                {incoming.direction} · {incoming.session}
              </p>
              <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {formatted(incoming.text)}
              </pre>
            </>
          ) : (
            <p>Select a message to inspect its contents.</p>
          )}
        </section>
      </div>
    </>
  );
}
