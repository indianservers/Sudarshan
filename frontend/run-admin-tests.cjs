const { spawnSync } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");
const cwd = path.resolve(__dirname, "..");
const venv = path.join(
  cwd,
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
const python = existsSync(venv)
  ? venv
  : process.platform === "win32"
    ? "python"
    : "python3";
const run = spawnSync(python, ["-m", "scripts.remediation_e2e", "--firefox"], {
  cwd,
  stdio: "inherit",
});
if (run.error) throw run.error;
process.exitCode = run.status ?? 1;
