import { useState, type ComponentType } from "react";
import { download, time, date } from "./core";
import {
  type Frame,
  matchingFrames,
  transcript,
  displayFrame,
} from "./frameReview";
export default function FrameReview8({
  rows,
  Editor,
}: {
  rows: Frame[];
  Editor: ComponentType<{ text: string; lang: string }>;
}) {
  const [sid, session] = useState(""),
    [dir, direction] = useState(""),
    [q, find] = useState(""),
    [selected, pick] = useState("");
  const matches = matchingFrames(rows, sid, dir, q);
  const index = Math.max(
    0,
    matches.findIndex((m) => m.id === selected),
  );
  const frame = matches[index];
  const sessions = [...new Set(rows.map((x) => x.sid))];
  const pos =
    frame && q ? frame.body.toLowerCase().indexOf(q.toLowerCase()) : -1;
  function step(offset: number) {
    pick(matches[(index + offset + matches.length) % matches.length].id);
  }
  return (
    <>
      <div className="bar" style={{ flexWrap: "wrap" }}>
        <select
          aria-label="Frame direction"
          value={dir}
          onChange={(e) => {
            direction(e.target.value);
            pick("");
          }}
        >
          <option value="">Both directions</option>
          <option>Sent</option>
          <option>Received</option>
        </select>
        <select
          aria-label="Recorded session"
          value={sid}
          onChange={(e) => {
            session(e.target.value);
            pick("");
          }}
        >
          <option value="">All sessions</option>
          {sessions.map((s) => (
            <option key={s} value={s}>
              {s.slice(0, 8)}
            </option>
          ))}
        </select>
        <input
          aria-label="Find in payloads"
          placeholder="Find in payloads"
          type="search"
          maxLength={256}
          value={q}
          onChange={(e) => {
            find(e.target.value);
            pick("");
          }}
        />
        <button disabled={matches.length < 2} onClick={() => step(-1)}>
          Previous match
        </button>
        <button disabled={matches.length < 2} onClick={() => step(1)}>
          Next match
        </button>
        <button
          disabled={!frame}
          onClick={() => {
            if (
              confirm(
                "Export matching frames on this page with message bodies? They may contain sensitive data.",
              )
            )
              download("websocket-transcript.json", transcript(matches));
          }}
        >
          Export transcript
        </button>
      </div>
      <p role="status">
        {frame ? index + 1 : 0} of {matches.length} matching frames on this page
        · Oldest first in export
      </p>
      <div className="columns">
        <section className="tree">
          {sessions.map((s) => {
            const group = matches.filter((x) => x.sid === s);
            return group.length ? (
              <details open key={s}>
                <summary>
                  Session {s.slice(0, 8)} · {group.length} frames
                </summary>
                {group.map((x) => (
                  <button
                    aria-pressed={x.id === frame.id}
                    style={
                      x.id === frame.id
                        ? { background: "var(--soft)", color: "var(--blue)" }
                        : {}
                    }
                    key={x.id}
                    onClick={() => pick(x.id)}
                  >
                    {time(x.t)} · {x.direction} · {x.size} B
                  </button>
                ))}
              </details>
            ) : null;
          })}
        </section>
        <section>
          {frame ? (
            <>
              <h2>
                {frame.direction} · {frame.host}
                {frame.path}
              </h2>
              <p>
                {date(frame.t)} UTC · {frame.sid}
              </p>
              {pos >= 0 && (
                <p style={{ overflowWrap: "anywhere" }}>
                  <code>
                    {frame.body.slice(Math.max(pos - 48, 0), pos)}
                    <mark>{frame.body.slice(pos, pos + q.length)}</mark>
                    {frame.body.slice(pos + q.length, pos + q.length + 48)}
                  </code>
                </p>
              )}
              <Editor {...displayFrame(frame.body)} />
            </>
          ) : rows.length ? (
            "No matching frames. Adjust the page filters."
          ) : (
            "No recorded frames in this window."
          )}
        </section>
      </div>
    </>
  );
}
