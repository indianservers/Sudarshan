import { encode, decode } from "he";
import { md5 } from "js-md5";
import xml from "xml-formatter";
import * as statuses from "statuses";
import { diffChars, diffWordsWithSpace, diffLines } from "diff";
const enc = new TextEncoder(),
  utf = new TextDecoder("utf8", { fatal: true, ignoreBOM: true });
const hex = (x: Uint8Array) =>
  Array.from(x, (v) => v.toString(16).padStart(2, "0")).join("");
const b64 = (x: string) =>
  Uint8Array.from(atob(x.replace(/-/g, "+").replace(/_/g, "/")), (a) =>
    a.charCodeAt(0),
  );
export function jsonGuard() {
  const depth = new WeakMap<object, number>();
  return function (this: any, _: string, v: any) {
    if (v && typeof v === "object") {
      const n = (depth.get(this) ?? 0) + 1;
      if (n > 64) throw Error("JSON nesting exceeds 64");
      depth.set(v, n);
    }
    return v;
  };
}
function pretty(v: any) {
  return checked(JSON.stringify(v, jsonGuard(), 2));
}
export function checked(s: string) {
  if (enc.encode(s).length > 131072) throw Error("128 KiB limit exceeded");
  return s;
}
export const steps =
  "Base64 encode|Base64 decode|Base64url encode|Base64url decode|URL encode|URL decode|HTML encode|HTML decode|Hex encode|Hex decode|Binary encode|Binary decode|Decimal encode|Decimal decode|UTF-8 bytes|Unicode NFC|JSON formatter|XML formatter|HTML formatter|JWT inspector|SHA-256|SHA-512|MD5 (legacy)|SHA-1 (legacy)|GZIP from Base64".split(
    "|",
  );
export const tools = [
  "UUID",
  "Random token",
  "JSON validator",
  "JSON formatter",
  "XML validator",
  "XML formatter",
  "URL parser",
  "HTTP headers",
  "Cookies",
  "Date to Unix",
  "Unix to date",
  "SHA-256",
  "Base64 encode",
  "Hex encode",
  "Unicode inspector",
  "Regex tester",
  "Content-Type",
  "MIME reference",
  "Certificate viewer",
  "Certificate fingerprint",
  "JWT inspector",
  "Text difference",
  "String length",
  "File checksum",
  "HTTP status",
];
export async function transform(
  k: string,
  s: string,
  extra = "",
  file?: File,
): Promise<string> {
  const bytes = enc.encode(checked(s));
  if (k.startsWith("Base64")) {
    if (k.endsWith("decode")) return utf.decode(b64(s));
    let t = btoa(Array.from(bytes, (x) => String.fromCharCode(x)).join(""));
    return k.includes("url")
      ? t.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
      : t;
  }
  if (/^(Hex|Binary|Decimal) /.test(k)) {
    let radix = k.startsWith("Hex") ? 16 : k.startsWith("Binary") ? 2 : 10;
    if (k.endsWith("encode"))
      return Array.from(bytes, (x) =>
        x.toString(radix).padStart(radix === 16 ? 2 : radix === 2 ? 8 : 1, "0"),
      ).join(" ");
    s = s.trim();
    if (!s) return "";
    let values = s.trim().split(/\s+/);
    if (radix !== 10 && values.length === 1)
      values = s.match(radix === 16 ? /.{1,2}/g : /.{1,8}/g) || [];
    if (
      values.some(
        (v) =>
          !(
            radix === 16
              ? /^[\da-f]{2}$/i
              : radix === 2
                ? /^[01]{8}$/
                : /^\d{1,3}$/
          ).test(v) || parseInt(v, radix) > 255,
      )
    )
      throw Error("Invalid byte");
    return utf.decode(Uint8Array.from(values.map((v) => parseInt(v, radix))));
  }
  switch (k) {
    case "UUID":
      return crypto.randomUUID();
    case "Random token":
      return hex(crypto.getRandomValues(new Uint8Array(32)));
    case "URL encode":
      return encodeURIComponent(s);
    case "URL decode":
      return decodeURIComponent(s);
    case "HTML encode":
      return encode(s);
    case "HTML decode":
      return decode(s);
    case "Unicode NFC":
      return s.normalize();
    case "UTF-8 bytes":
      return bytes.join(" ");
    case "JSON validator":
      JSON.parse(s);
      return "Valid JSON";
    case "JSON formatter":
      return pretty(JSON.parse(s));
    case "HTML formatter":
      return s.replace(/>\s*</g, ">\n<");
    case "XML formatter":
    case "XML validator":
      if (
        /<!DOCTYPE|<!ENTITY/i.test(s) ||
        new DOMParser()
          .parseFromString(s, "application/xml")
          .querySelector("parsererror")
      )
        throw Error("Invalid XML or unsupported declaration");
      return k.endsWith("validator")
        ? "Valid XML"
        : xml(s, { indentation: "  " });
    case "JWT inspector": {
      const [a, b, c, ...rest] = s.trim().split(".");
      if (
        c === undefined ||
        rest.length ||
        ![a, b].every((x) => /^[A-Za-z0-9_-]+$/.test(x)) ||
        !/^[A-Za-z0-9_-]*$/.test(c)
      )
        throw Error("Expected three JWT segments");
      const header = JSON.parse(utf.decode(b64(a))),
        payload = JSON.parse(utf.decode(b64(b)));
      if (
        ![header, payload].every(
          (v) => v && typeof v === "object" && !Array.isArray(v),
        ) ||
        typeof header.alg !== "string" ||
        !header.alg ||
        (header.alg === "none") !== !c ||
        c.length % 4 === 1
      )
        throw Error("Invalid JWT structure");
      return (
        "Unverified · signature not checked\n" +
        pretty({
          header,
          payload,
        })
      );
    }
    case "MD5 (legacy)":
      return md5(s);
    case "SHA-256":
    case "SHA-512":
    case "SHA-1 (legacy)":
      return hex(
        new Uint8Array(await crypto.subtle.digest(k.split(" ")[0], bytes)),
      );
    case "GZIP from Base64": {
      const reader = new Blob([b64(s)])
        .stream()
        .pipeThrough(new DecompressionStream("gzip"))
        .getReader();
      const data = new Uint8Array(131072);
      let n = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (n + value.length > data.length) {
          await reader.cancel();
          throw Error("Expanded data exceeds 128 KiB");
        }
        data.set(value, n);
        n += value.length;
      }
      return utf.decode(data.slice(0, n));
    }
    case "URL parser": {
      const u = new URL(s);
      return pretty({
        scheme: u.protocol,
        host: u.host,
        path: u.pathname,
        query: [...u.searchParams],
        fragment: u.hash,
      });
    }
    case "HTTP headers":
    case "Cookies":
    case "Content-Type":
      return pretty(
        s.split(k === "HTTP headers" ? /\r?\n/ : /;\s*/).map((line) => {
          const i = line.indexOf(k === "HTTP headers" ? ":" : "=");
          return i < 0 ? [line] : [line.slice(0, i), line.slice(i + 1).trim()];
        }),
      );
    case "Date to Unix": {
      let t = Date.parse(s);
      if (isNaN(t)) throw Error("Invalid date");
      return String(Math.floor(t / 1000));
    }
    case "Unix to date":
      return new Date(Number(s) * 1000).toISOString();
    case "Unicode inspector":
      return [...s]
        .map(
          (c) =>
            "U+" +
            c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0") +
            " " +
            c,
        )
        .join("\n");
    case "Regex tester":
      return new Promise((resolve, reject) => {
        const worker = new Worker(
          new URL("./regex.worker.ts", import.meta.url),
        );
        let timer = setTimeout(() => {
          worker.terminate();
          reject(Error("Regex time limit exceeded"));
        }, 500);
        worker.onmessage = (e) => {
          clearTimeout(timer);
          worker.terminate();
          resolve(e.data);
        };
        worker.postMessage([extra, s]);
      });
    case "MIME reference":
      return (
        Object.entries({
          json: "application/json",
          xml: "application/xml",
          txt: "text/plain",
          html: "text/html",
          css: "text/css",
          js: "text/javascript",
          pdf: "application/pdf",
          png: "image/png",
          jpg: "image/jpeg",
          zip: "application/zip",
          csv: "text/csv",
          bin: "application/octet-stream",
        })
          .map((x) => x.join(" · "))
          .filter((x) => x.includes(s))
          .join("\n") || "No match"
      );
    case "Certificate viewer":
    case "Certificate fingerprint": {
      const der = b64(s.replace(/-----[^-]+-----/g, ""));
      if (!s.startsWith("-----BEGIN CERTIFICATE-----"))
        throw Error("Public PEM certificate required");
      const { pki, asn1, util } = (await import("node-forge")).default;
      const cert = asn1.fromDer(util.createBuffer(der.buffer));
      const tbs = (cert.value as any[])[0].value;
      let i = tbs[0].tagClass === 128 ? 1 : 0;
      const digest = hex(
        new Uint8Array(await crypto.subtle.digest("SHA-256", der)),
      );
      return k.endsWith("viewer")
        ? pretty({
            issuer: (pki as any).RDNAttributesAsArray(tbs[i + 2]),
            subject: (pki as any).RDNAttributesAsArray(tbs[i + 4]),
            validity: tbs[i + 3].value.map((x: any) => x.value),
            sha256: digest,
          })
        : digest;
    }
    case "String length":
      return pretty({
        characters: [...s].length,
        utf16: s.length,
        bytes: bytes.length,
      });
    case "File checksum":
      if (!file || file.size > 16777216)
        throw Error("Choose a file up to 16 MiB");
      return hex(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
        ),
      );
    case "HTTP status":
      return (
        Object.entries(statuses.message)
          .map((x) => x.join(" "))
          .filter((x) => x.toLowerCase().includes(s.toLowerCase()))
          .join("\n") || "No match"
      );
    case "Text difference":
      return compare(s, extra, "Lines")
        .map((c) => (c.added ? "+ " : c.removed ? "- " : "  ") + c.value)
        .join("\n");
    default:
      throw Error("Unknown operation");
  }
}
export function compare(a: string, b: string, mode: string) {
  const fn =
    mode === "Characters"
      ? diffChars
      : mode === "Words"
        ? diffWordsWithSpace
        : diffLines;
  const out: { value: string; added?: boolean; removed?: boolean }[] = (
    fn as any
  )(checked(a), checked(b), { timeout: 300, maxEditLength: 4096 });
  if (!out) throw Error("Too many changes. Compare smaller samples.");
  return out;
}
export function counts(values: string[]) {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
}
export function stats(input: string) {
  const tokens = checked(input).split(/\r?\n/).filter(Boolean),
    letters = [...tokens.join("")],
    freq = counts(letters),
    lengths = tokens.map((t) => [...t].length),
    unique = counts(tokens);
  const pairs = counts(
    tokens.flatMap((token) => {
      const chars = [...token];
      return chars.slice(1).map((c, i) => chars[i] + c);
    }),
  ).filter(([, n]) => n > 1);
  const expected = letters.length / (freq.length || 1);
  const chi =
    expected >= 5 && freq.length > 1
      ? freq.reduce((sum, [, n]) => sum + (n - expected) ** 2 / expected, 0)
      : null;
  return {
    chi,
    pairs,
    n: tokens.length,
    unique: unique.length,
    duplicates: tokens.length - unique.length,
    freq,
    entropy: freq.reduce(
      (h, [, n]) => h - (n / letters.length) * Math.log2(n / letters.length),
      0,
    ),
    average: letters.length / (tokens.length || 1),
    min: lengths.reduce((a, b) => Math.min(a, b), lengths[0] || 0),
    max: lengths.reduce((a, b) => Math.max(a, b), 0),
    lengths: counts(lengths.map(String)),
    copies: counts(unique.map(([, n]) => String(n))),
    positions: Array.from(
      {
        length: Math.min(
          24,
          lengths.reduce((a, b) => Math.max(a, b), 0),
        ),
      },
      (_, i) =>
        counts(
          tokens.map((t) => Array.from(t.slice(0, 48))[i]).filter(Boolean),
        ),
    ),
  };
}

export function normalizeDiff(
  s: string,
  mode: string,
  ignore = "",
  order = true,
  ends = true,
  space = false,
) {
  checked(s);
  const guard = jsonGuard();
  const skip = ignore
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  if (ends) s = s.replace(/\r\n?/g, "\n");
  if (mode === "JSON")
    s = JSON.stringify(
      JSON.parse(s),
      function (this: any, key: string, v: any) {
        const next =
          v && typeof v === "object" && !Array.isArray(v)
            ? Object.fromEntries(
                (order ? Object.keys(v).sort() : Object.keys(v))
                  .filter((k) => !skip.includes(k.toLowerCase()))
                  .map((k) => [k, v[k]]),
              )
            : v;
        return guard.call(this, key, next);
      },
      2,
    );
  if (mode === "XML") s = s.replace(/>\s*</g, ">\n<");

  if (mode.startsWith("HTTP")) {
    const split = /\r?\n\r?\n/.exec(s);
    const head = split ? s.slice(0, split.index) : s;
    const body = split ? s.slice(split.index + split[0].length) : "";
    if (mode === "HTTP body") {
      if (!split) throw Error("Expected header separator");
      return body;
    }
    const lines = head.trimEnd().split(/\r?\n/);
    const status = lines[0].startsWith("HTTP/") ? lines.shift() : "";
    const fields = lines
      .map((line) => {
        const i = line.indexOf(":");
        if (i <= 0) throw Error("Expected header name");
        return [
          line.slice(0, i).trim().toLowerCase(),
          line.slice(i + 1).trim(),
        ];
      })
      .filter(([k]) => !skip.includes(k))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    s = fields.map(([k, v]) => k + ": " + v).join("\n");
    if (mode === "HTTP response")
      s = (status ? status + "\n" : "") + s + "\n\n" + body;
  }
  if (mode === "Binary metadata")
    s =
      "UTF-8 bytes " +
      new TextEncoder().encode(s).length +
      "\nCharacters " +
      [...s].length;
  return space ? s.replace(/[ \t]+/g, " ").trim() : s;
}

export function timingDiff(
  a: { ms: number; size: number },
  b: { ms: number; size: number },
) {
  const delta = (x: number, y: number) =>
    Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 ? y - x : null;
  return { ms: delta(a.ms, b.ms), bytes: delta(a.size, b.size) };
}
