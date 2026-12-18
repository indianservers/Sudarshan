import { it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Ops from "./Ops5";
import Release from "./Release5";
const state = vi.hoisted(() => ({ page: 90, data: {} as any }));
vi.mock("./core", () => ({
  useApp: () => ({ page: state.page, p: { id: "demo" } }),
  date: () => "synthetic time",
  names: [],
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: state.data }),
}));
it("labels notification search and explains an empty inbox", () => {
  state.page = 90;
  state.data = { events: [] };
  const html = renderToStaticMarkup(<Ops />);
  expect(html).toContain('aria-label="Search notifications"');
  expect(html).toContain('role="status">No notifications yet');
});
it("distinguishes missing keys, empty archives and archive actions", () => {
  state.page = 92;
  state.data = { archives: [], backupReady: false };
  const view = () => renderToStaticMarkup(<Release />);
  expect(view()).toContain("Backup key unavailable");
  state.data.backupReady = true;
  expect(view()).toContain("No encrypted archives");
  state.data.archives = [{ time: 1, size: 22, name: "synthetic" }];
  expect(view()).toContain('aria-describedby="archive-synthetic"');
});
