// Only fixed categories and counts leave the isolated browser process.
function summarize(headers) {
  const d = {
    headerCount: headers.length,
    encoding: "unspecified",
    cache: "unspecified",
    cookies: 0,
    secure: 0,
    httpOnly: 0,
    partitioned: 0,
    lifetime: 0,
    strict: 0,
    lax: 0,
    none: 0,
    other: 0,
  };
  for (const { name, value } of headers) {
    const key = name.toLowerCase();
    if (key === "content-encoding") {
      const encoding = value.trim().toLowerCase();
      d.encoding = ["gzip", "br", "deflate", "identity", "zstd"].includes(
        encoding,
      )
        ? encoding
        : "other";
    }
    if (key === "cache-control") {
      const directives = value
        .toLowerCase()
        .split(",")
        .map((x) => x.trim().split("=")[0]);
      d.cache =
        ["no-store", "no-cache", "private", "public", "max-age"].find((x) =>
          directives.includes(x),
        ) || "other";
    }
    if (key !== "set-cookie") continue;
    d.cookies++;
    const attrs = new Map();
    for (const field of value.split(";").slice(1)) {
      const [k, v = ""] = field.split("=", 2);
      attrs.set(k.trim().toLowerCase(), v.trim().toLowerCase());
    }
    d.secure += Number(attrs.has("secure"));
    d.httpOnly += Number(attrs.has("httponly"));
    d.partitioned += Number(attrs.has("partitioned"));
    d.lifetime += Number(attrs.has("expires") || attrs.has("max-age"));
    const policy = attrs.get("samesite");
    d[["strict", "lax", "none"].includes(policy) ? policy : "other"]++;
  }
  return d;
}
function scriptControls(headers) {
  const values = key => headers.filter(h => h.name.toLowerCase() === key)
    .map(h => h.value.trim().toLowerCase());
  const policy = values("content-security-policy").join(",");
  const options = values("x-content-type-options");
  const result = {
    nosniff: options.length === 1 && options[0] === "nosniff",
    policy: !policy ? "absent" : policy.includes(",") ? "multiple" : "single",
    directives: {},
  };
  if (result.policy === "single") {
    for (const part of policy.split(";")) {
      const [name, ...sources] = part.trim().split(/\s+/);
      if (!["script-src", "default-src", "script-src-elem", "script-src-attr"].includes(name)
          || Object.hasOwn(result.directives, name)) continue;
      result.directives[name] = ["'unsafe-inline'", "'unsafe-eval'", "*", "http:", "https:", "data:"]
        .filter(keyword => sources.includes(keyword));
    }
  }
  return result;
}
module.exports = { summarize, scriptControls };
