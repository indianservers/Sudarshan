import { expect, it } from "vitest";
import { redactExport } from "./privacy";
it("redacts credentials and contact details in assessment strings", () => {
  for (const raw of [
    "Bearer fake",
    "id_token=fake",
    "-----BEGIN PRIVATE KEY-----\nfake\n-----END PRIVATE KEY-----",
    "fake@example.org",
    "sessionid=fake",
    "https://user:fake@host",
    "/home/fake/source",
    "123-45-6789",
    "+1 (212) 555 0198",
  ]) {
    expect(redactExport(raw)).toContain("[redacted]");
    expect(redactExport(raw)).not.toContain("fake");
  }
  expect(redactExport("http://localhost:8080/myapp")).toBe(
    "http://localhost:8080/myapp",
  );
});

it("keeps deadlines and hides client secrets, session IDs and profile names", () => {
  expect(redactExport("Due 2026-12-18")).toBe("Due 2026-12-18");
  for (const raw of [
    "client_secret=fake",
    "session_id=fake",
    "C:\\Users\\Test fake\\file",
  ]) {
    expect(redactExport(raw)).not.toContain("fake");
  }
});
