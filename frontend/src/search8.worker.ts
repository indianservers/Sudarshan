export {};
self.onmessage = ({ data }) => {
  const { items, query, regex, sensitive, invert, part } = data;
  try {
    const expr = new RegExp(
      regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      sensitive ? "u" : "iu",
    );
    const hits = [];
    for (const { id, title, source, fields } of items) {
      let hit = false,
        available = false;
      for (const [name, text] of Object.entries(fields) as [string, string][]) {
        if (part !== "All" && part !== name) continue;
        available = true;
        const m = expr.exec(text);
        if (!m) continue;
        hit = true;
        if (!invert)
          hits.push({
            id,
            title,
            source,
            name,
            left: text.slice(Math.max(0, m.index - 65), m.index),
            match: m[0].slice(0, 120),
            right: text.slice(
              m.index + m[0].length,
              m.index + m[0].length + 65,
            ),
          });
        break;
      }
      if (invert && available && !hit)
        hits.push({ id, title, source, name: "No match" });
    }
    self.postMessage({ hits });
  } catch {
    self.postMessage({ error: "Invalid pattern. Check the expression." });
  }
};
