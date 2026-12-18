import { run } from "./daily";
self.onmessage = async ({ data }) => {
  try {
    const [id, a, b, m, files] = data;
    const result = await run(id, a, b, m, files);
    const text =
      typeof result === "string" ? result : JSON.stringify(result, null, 2);
    if (text.length > 5000000)
      throw Error("Output exceeds 5 MB. Reduce input.");
    self.postMessage({
      text,
      lookup: [7, 8, 9, 24, 25].includes(id) ? result.lookup : undefined,
    });
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
