import "reflect-metadata";
import { X509Certificate } from "@peculiar/x509";
import { parse } from "parse5";
import { parse as yaml } from "yaml";
import ip from "ipaddr.js";
import exifr from "exifr";
import { fileTypeFromBuffer } from "file-type";
import { diffLines } from "diff";
const bytes = (s: string) => new TextEncoder().encode(s);
const decode = (s: string) =>
  new TextDecoder("utf8", { fatal: true }).decode(
    Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
      c.charCodeAt(0),
    ),
  );
function encode(data: Uint8Array) {
  let s = "";
  for (let i = 0; i < data.length; i += 8192)
    s += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(s);
}
function fail(s: string): never {
  throw Error(s);
}
const unique = (a: string[]) => [...new Set(a)];
const hashType = (s: string) =>
  /^[a-f0-9]+$/i.test(s)
    ? (
        {
          32: "MD5 / MD4",
          40: "SHA-1",
          56: "SHA-224",
          64: "SHA-256 / SHA3-256",
          96: "SHA-384",
          128: "SHA-512 / SHA3-512",
        } as Record<number, string>
      )[s.length]
    : undefined;
export async function run(
  id: number,
  input: string,
  b = "",
  mode = "",
  files: File[] = [],
): Promise<any> {
  const s = input.trim(),
    f = files[0],
    lines = s.split(/\r?\n/),
    data = async () =>
      f ? new Uint8Array(await f.arrayBuffer()) : bytes(input);
  const digest = async (alg: string, d: Uint8Array<ArrayBuffer>) =>
    Array.from(new Uint8Array(await crypto.subtle.digest(alg, d)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
  switch (id) {
    case 1: {
      const out: Record<string, string[]> = {
        title: [],
        headings: [],
        paragraphs: [],
        links: [],
        images: [],
      };
      function walk(n: any): string {
        if (["script", "style"].includes(n.tagName)) return "";
        const t = n.value ?? (n.childNodes ?? []).map(walk).join("");
        const k = /^h[1-6]$/.test(n.tagName)
          ? "headings"
          : n.tagName === "p"
            ? "paragraphs"
            : n.tagName === "title"
              ? "title"
              : "";
        if (k) out[k].push(t.trim());
        for (const a of n.attrs ?? [])
          if (n.tagName === "a" && a.name === "href")
            out.links.push(
              t.trim() +
                " → " +
                a.value,
            );
          else if (n.tagName === "img" && a.name === "src")
            out.images.push(a.value);
        return t;
      }
      walk(parse(input));
      return out;
    }
    case 2: {
      const spec = yaml(s, { maxAliasCount: 50 });
      if (!spec?.paths) fail("Expected OpenAPI paths");
      return Object.entries(spec.paths).flatMap(([path, item]) =>
        Object.entries(item as object)
          .filter(([m]) =>
            /^(get|head|post|put|delete|patch|options|trace)$/i.test(m),
          )
          .map(([m, v]: any) => ({
            method: m.toUpperCase(),
            path,
            summary: v.summary ?? v.operationId,
          })),
      );
    }
    case 3:
      return {
        count: files.length,
        bytes: files.reduce((n, x) => n + x.size, 0),
        paths: files.map((x) => x.webkitRelativePath || x.name).sort(),
      };
    case 4:
    case 26: {
      const notes: Record<string, string> = {
        "content-type": "Media type",
        "cache-control": "Caching rules",
        "content-security-policy": "Allowed resource sources",
        "strict-transport-security": "HTTPS enforcement",
        "set-cookie": "Browser cookie",
        location: "Redirect destination",
        "x-frame-options": "Embedding policy",
        "x-content-type-options": "MIME sniffing policy",
        received: "Mail relay, newest first",
        "authentication-results": "Reported authentication outcomes",
        "return-path": "Envelope sender",
        "reply-to": "Reply destination",
        from: "Displayed sender",
        "dkim-signature": "Message signature",
      };
      return s
        .split(/\r?\n\r?\n/)[0]
        .replace(/\r?\n[ \t]+/g, " ")
        .split(/\r?\n/)
        .map((l) => {
          const i = l.indexOf(":"),
            name = l.slice(0, i).trim();
          return i < 0
            ? l
            : {
                name,
                value: l.slice(i + 1).trim(),
                meaning: notes[name.toLowerCase()],
              };
        });
    }
    case 5: {
      const c = new X509Certificate(f ? await f.arrayBuffer() : s);
      return {
        subject: c.subject,
        issuer: c.issuer,
        serial: c.serialNumber,
        from: c.notBefore,
        until: c.notAfter,
        expired: c.notAfter.getTime() < Date.now(),
        algorithm: c.signatureAlgorithm.name,
      };
    }
    case 6:
      return lines.map((l) => {
        const [pair, ...attrs] = l
          .replace(/^set-cookie:\s*/i, "")
          .split(/;\s*/);
        return {
          name: pair.split("=")[0],
          secure: attrs.some((a) => /^secure$/i.test(a)),
          httpOnly: attrs.some((a) => /^httponly$/i.test(a)),
          sameSite:
            attrs.find((a) => /^samesite=/i.test(a))?.split("=")[1] ??
            "unspecified",
          attributes: attrs,
        };
      });
    case 7:
    case 8: {
      if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(s))
        fail("Enter a domain name");
      return {
        lookup: { tool: id, value: s, mode },
        source: id === 7 ? "Google DNS" : "RDAP",
      };
    }
    case 9: {
      const addr = ip.parse(s);
      return {
        address: addr.toString(),
        family: addr.kind(),
        range: addr.range(),
        ...(addr.range() === "unicast"
          ? { lookup: { tool: id, value: addr.toString() }, source: "IPinfo" }
          : {}),
      };
    }
    case 10: {
      const [addr, p] = ip.parseCIDR(s),
        a = addr.toByteArray(),
        mask = a.map(
          (_, i) => (255 << (8 - Math.max(0, Math.min(8, p - i * 8)))) & 255,
        );
      return {
        first: ip.fromByteArray(a.map((x, i) => x & mask[i])).toString(),
        last: ip.fromByteArray(a.map((x, i) => x | (255 ^ mask[i]))).toString(),
        addresses: String(1n << BigInt(a.length * 8 - p)),
      };
    }
    case 11: {
      const requests = JSON.parse(s).log.entries.map((e: any) => ({
        method: e.request.method,
        url: e.request.url,
        status: e.response.status,
        ms: e.time,
        bytes: e.response.bodySize,
      }));
      return {
        count: requests.length,
        requests: requests.sort((a: any, b: any) => b.ms - a.ms),
      };
    }
    case 12:
      return digest(mode, await data());
    case 13:
      return lines.map((value) => ({
        value,
        possible: hashType(value) ?? "Unknown",
      }));
    case 14:
      return mode === "Decode" ? decode(s) : encode(bytes(input));
    case 15: {
      const parts = s.split(".");
      if (parts.length !== 3) fail("Expected a three-part JWT");
      return {
        header: JSON.parse(decode(parts[0])),
        claims: JSON.parse(decode(parts[1])),
        signature: "Not verified",
      };
    }
    case 16:
      return mode === "Decode"
        ? decodeURIComponent(input)
        : encodeURIComponent(input);
    case 17: {
      if (!b) fail("Provide a passphrase");
      const encrypt = mode === "Encrypt",
        raw = encrypt
          ? crypto.getRandomValues(new Uint8Array(28))
          : Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
      const base = await crypto.subtle.importKey(
        "raw",
        bytes(b),
        "PBKDF2",
        false,
        ["deriveKey"],
      );
      const key = await crypto.subtle.deriveKey(
        {
          name: "PBKDF2",
          hash: "SHA-256",
          iterations: 600000,
          salt: raw.slice(0, 16),
        },
        base,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
      const params = { name: "AES-GCM", iv: raw.slice(16, 28) };
      if (!encrypt)
        return new TextDecoder().decode(
          await crypto.subtle.decrypt(params, key, raw.slice(28)),
        );
      const cipher = await crypto.subtle.encrypt(params, key, bytes(input)),
        out = new Uint8Array(28 + cipher.byteLength);
      out.set(raw);
      out.set(new Uint8Array(cipher), 28);
      return encode(out);
    }
    case 18: {
      const n = Number(s);
      if (!Number.isInteger(n) || n < 12 || n > 256)
        fail("Choose 12–256 characters");
      return Array.from(
        crypto.getRandomValues(new Uint8Array(n)),
        (x) =>
          "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[
            x % 64
          ],
      ).join("");
    }
    case 19:
      return (await exifr.parse(await data(), true)) ?? "No metadata found";
    case 20:
      return (await fileTypeFromBuffer(await data())) ?? "Unknown signature";
    case 21: {
      const actual = await digest(mode, await data());
      if (!/^[a-f0-9]+$/i.test(b.trim()) || b.trim().length !== actual.length)
        fail("Check expected digest length and format");
      return { actual, match: b.trim().toLowerCase() === actual };
    }
    case 22: {
      const d = new Date(
        /^-?\d+(\.\d+)?$/.test(s)
          ? Number(s) * (mode === "Milliseconds" ? 1 : 1000)
          : s,
      );
      return {
        utc: d.toISOString(),
        local: d.toString(),
        seconds: d.getTime() / 1000,
        milliseconds: d.getTime(),
      };
    }
    case 23: {
      const matches = lines.filter((l) =>
        l.toLowerCase().includes(b.toLowerCase()),
      );
      return {
        total: lines.length,
        matched: matches.length,
        levels: matches.reduce((r: Record<string, number>, l) => {
          const k =
            l
              .match(/\b(info|warn(?:ing)?|error|debug|fatal|critical)\b/i)?.[0]
              .toUpperCase() ?? "Other";
          r[k] = (r[k] || 0) + 1;
          return r;
        }, {}),
        matches,
      };
    }
    case 24:
    case 25: {
      if (id === 24 && !/^https?:\/\//i.test(s)) fail("Enter an HTTP(S) URL");
      if (id === 25 && (!hashType(s) || ![32, 40, 64].includes(s.length)))
        fail("Expected MD5, SHA-1 or SHA-256");
      const value = id === 24 ? new URL(s).href : s.toLowerCase();
      if (b.trim())
        return {
          value,
          listed: b.split(/\r?\n/).some((l) => {
            try {
              return (
                (id === 24
                  ? new URL(l.trim()).href
                  : l.trim().toLowerCase()) === value
              );
            } catch {
              return false;
            }
          }),
          source: "Provided list only",
        };
      return {
        lookup: { tool: id, value },
        source: id === 24 ? "OpenPhish" : "CIRCL",
      };
    }
    case 27:
      return {
        urls: unique(s.match(/https?:\/\/[^\s<>"']+/gi) ?? []),
        domains: unique(s.match(/\b(?:[\w-]+\.)+[a-z]{2,63}\b/gi) ?? []),
        ips: unique(
          s
            .split(/[^\da-f:.]+/i)
            .filter((x) => /[.:]/.test(x) && ip.isValid(x)),
        ),
        hashes: unique(
          (s.match(/\b[a-f0-9]{32,128}\b/gi) ?? ([] as string[])).filter(
            hashType,
          ),
        ),
      };
    case 28: {
      const re = new RegExp(b, mode),
        out = [];
      for (const m of input.matchAll(re)) {
        out.push({ index: m.index, match: m[0], captures: m.slice(1) });
        if (out.length === 10000) break;
      }
      return out;
    }
    case 29:
      if (!b.trim()) return JSON.stringify(JSON.parse(input), null, 2);
      input = JSON.stringify(JSON.parse(input), null, 2);
      b = JSON.stringify(JSON.parse(b), null, 2);
    case 30:
      return diffLines(input, b).map((c) => ({
        change: c.added ? "Added" : c.removed ? "Removed" : "Unchanged",
        text: c.value,
      }));
  }
}
