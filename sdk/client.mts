/** Read-only client for server-side Node. Never embed service keys in browser bundles. */
export interface Project {
  id: string;
  name: string;
  total: number;
  severity: Record<string, number>;
}
export interface Finding {
  id: string;
  title: string;
  severity: string;
  rule: string;
}
export interface Page {
  items: Finding[];
  total: number;
}
export class ApiError extends Error {
  status: number;
  constructor(status: number) {
    super("Sudarshana API returned HTTP " + status);
    this.status = status;
  }
}
export class Client {
  #token: string;
  constructor(token: string) {
    if (!/^svc_[a-zA-Z0-9_-]{43}$/.test(token))
      throw Error("Expected project service key");
    this.#token = token;
  }
  async #read<T>(suffix: string): Promise<T> {
    const response = await fetch(
      "http://127.0.0.1:8765/api/v1/projects" + suffix,
      {
        headers: { Authorization: "Bearer " + this.#token },
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (response.status !== 200) throw new ApiError(response.status);
    return (await response.json()) as T;
  }
  projects() {
    return this.#read<Project[]>("");
  }
  findings(project: string, { offset = 0, limit = 50, q = "" } = {}) {
    if (
      !/^[a-zA-Z0-9_-]+$/.test(project) ||
      !Number.isSafeInteger(offset) ||
      !Number.isSafeInteger(limit) ||
      offset < 0 ||
      limit < 1 ||
      limit > 100 ||
      Array.from(q).length > 100
    )
      throw Error("Invalid project, offset, limit or search");
    return this.#read<Page>(
      "/" +
        project +
        "/findings?" +
        new URLSearchParams({
          offset: String(offset),
          limit: String(limit),
          q,
        }),
    );
  }
}
