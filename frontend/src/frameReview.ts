export type Frame = {
  id: string;
  sid: string;
  direction: string;
  t: number;
  body: string;
  size: number;
  host: string;
  path: string;
  scheme: string;
};
export function matchingFrames(
  rows: Frame[],
  sid: string,
  direction: string,
  query: string,
) {
  const needle = query.toLowerCase();
  return rows.filter(
    (x) =>
      (!sid || x.sid === sid) &&
      (!direction || x.direction === direction) &&
      (!needle || x.body.toLowerCase().includes(needle)),
  );
}
export function transcript(matches: Frame[]) {
  return matches
    .slice()
    .reverse()
    .map(({ id, sid, t, direction, size, host, path, scheme, body }) => ({
      id,
      sid,
      t,
      direction,
      size,
      host,
      path,
      scheme,
      body,
    }));
}
export function displayFrame(body: string) {
  try {
    return { text: JSON.stringify(JSON.parse(body), null, 2), lang: "json" };
  } catch {
    return { text: body, lang: "plaintext" };
  }
}
