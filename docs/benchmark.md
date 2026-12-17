# Phase 2 local API measurements

These Windows development measurements used FastAPI TestClient with an isolated SQLite database and fictional records. They include application work and in-process HTTP handling. They exclude network transfer and browser rendering.

| Workload | Measurement | Method |
| --- | ---: | --- |
| 2,500 Astra results across 50 jobs | 41.78 ms | Median of five GET /jobs responses, 227,651 bytes each |
| 2,000 saved request records | 39.52 ms | Median of five GET /work responses, 396,929 bytes each |
| 64 KiB fixture replay | 50.62 ms | Single GET /large through Request Studio |
| Emergency stop | 16.93 ms | Single API call after two 10-case jobs had run for 400 ms. Both were verified cancelled. |
| Resident process memory | 108.66 MiB | Snapshot at the end of the workbench test, including the test client |
| 100,000 HTTP transactions | 657.04 ms | Single Phase 1 combined query for last page and aggregates in pytest |

The collection and result sets were preloaded through SQLite. These runs do not measure ingestion throughput, long-running load, or peak memory. Each script creates a temporary database and leaves the desktop database untouched.

Run from the repository root in PowerShell.

~~~powershell
.venv\Scripts\python -m scripts.workbench_benchmark
.venv\Scripts\python -m pytest -qs backend
~~~

Five backend tests passed on this run in 5.80 s, with a Starlette TestClient deprecation warning. The Phase 2 job test starts a separate interpreter and database so Phase 1 teardown cannot affect its data.
