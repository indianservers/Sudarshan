import { expect, it } from "vitest";
import { matchingFrames, transcript, displayFrame } from "./frameReview";
const sample = {
  sid: "s",
  scheme: "wss",
  host: "lab",
  path: "/echo",
  size: 4,
  direction: "Sent",
  note: "private",
  body: "PING",
};
const data = [
  { ...sample, id: "2", t: 2 },
  { ...sample, id: "1", t: 1, direction: "Received" },
  { ...sample, id: "0", t: 0, sid: "old" },
];
it("filters frames by session, direction and case insensitive literal payload", () => {
  expect(matchingFrames(data, "s", "Sent", "ping")).toEqual([data[0]]);
  expect(matchingFrames(data, "", "", "[")).toEqual([]);
});
it("exports in time order without notes or mutating rows", () => {
  const x = transcript(data);
  expect(x.map((v) => v.id)).toEqual(["0", "1", "2"]);
  expect(x[0]).not.toHaveProperty("note");
  expect(data[0].id).toBe("2");
});
it("renders plain text payloads safely", () => {
  expect(displayFrame("ping").lang).toBe("plaintext");
  expect(displayFrame("{}").lang).toBe("json");
});
