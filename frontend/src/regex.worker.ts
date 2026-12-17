self.onmessage = ({ data: [pattern, text] }) => {
  try {
    const re = new RegExp(pattern, "gu");
    let list = [];
    for (const m of text.matchAll(re)) {
      list.push([m.index, m[0].slice(0, 200)]);
      if (list.length === 100) break;
    }
    self.postMessage(JSON.stringify(list, null, 2));
  } catch {
    self.postMessage("Invalid expression");
  }
};
