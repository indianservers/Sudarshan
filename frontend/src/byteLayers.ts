import { decode } from "he";
const limit = 131072;
const utf = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
export function readBytes(text: string) {
  const b = new TextEncoder().encode(text);
  if (b.length > limit) throw Error("Input exceeds 128 KiB");
  return b;
}
export function printHex(bytes: Uint8Array) {
  return Array.from(
    bytes,
    (v, i) =>
      (i ? (i % 16 ? " " : "\n") : "") + v.toString(16).padStart(2, "0"),
  ).join("");
}
export function parseHex(input: string) {
  if (input.length > 4 * limit) throw Error("Byte input too long");
  const hex = input.replace(/\s/g, "");
  if (!/^[0-9a-f]*$/i.test(hex) || hex.length % 2)
    throw Error("Enter complete hexadecimal byte pairs");
  if (hex.length > limit * 2) throw Error("Input exceeds 128 KiB");
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++)
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}
export function textValue(bytes: Uint8Array) {
  try {
    return utf.decode(bytes);
  } catch {
    return null;
  }
}
function step(s: string) {
  if (/%[0-9a-f]{2}/i.test(s)) return ["URL", decodeURIComponent(s)];
  if (/&(?:#[xX]?[a-fA-F0-9]+|[a-zA-Z][a-zA-Z0-9]+);/.test(s))
    return ["HTML", decode(s)];
  if (s.length >= 4 && /^[0-9a-f\s]+$/i.test(s)) {
    const v = textValue(parseHex(s));
    if (v !== null && !/\p{Cc}/u.test(v)) return ["Hex", v];
  }
  if (s.length >= 4 && /^[A-Za-z0-9+/_-]+={0,2}$/.test(s)) {
    const raw = s.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = atob(raw);
    if (btoa(bytes).replace(/=+$/, "") === raw.replace(/=+$/, ""))
      return [
        /-|_/.test(s) ? "Base64url" : "Base64",
        utf.decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0))),
      ];
  }
}
export function smartLayers(text: string) {
  readBytes(text);
  const layers: { kind: string; value: string }[] = [];
  while (layers.length < 8) {
    try {
      const pair = step(text);
      if (!pair) break;
      const [kind, value] = pair;
      if (value === text || /[\p{Cc}]/u.test(value.replace(/[\n\r\t]/g, "")))
        break;
      readBytes(value);
      layers.push({ kind, value });
      text = value;
    } catch {
      break;
    }
  }
  return layers;
}
