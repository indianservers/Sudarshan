# Phase 5 local measurements

Reproduce from the repository root with `python -m scripts.benchmark5`. The script starts with a fresh temporary test store and uses the application through an in-process ASGI transport. No external requests are made.

One observed run on Windows 11 AMD64, Intel Family 6 Model 151 Stepping 5, 12 logical CPUs, 31.8 GiB RAM, Python 3.13.14. SQLite main file measured 36.49 MiB after loading 100,000 synthetic transactions and 10,000 synthetic finding documents. Each traffic record contains a two-byte body. The 1,000 unique paths share one approved fixture host and a single prefix scope rule.

| Operation | Observed |
| --- | --- |
| SQL batch insert of 100,000 HTTP records | 1.074 s |
| Concurrent Academy reads with 50 distinct pre-seeded member sessions | 50 successful responses in 95 ms, median 57 ms, p95 75 ms |
| First 50 reviewed-scope finding records returned by v1 | 155 ms |
| Final 50 records, offset 9,950 | 173 ms |
| Stream all 100,000 traffic records to temporary NDJSON | 27.73 MiB in 882 ms |
| Two approved offline header reviews with 10 records each, separate projects and local worker registrations | Both completed in 1.45 s from dispatch |

The concurrency test uses lightweight reads and excludes password checks. The two jobs run as tasks in one process. The harness adds a second project with ten copied rows after measuring export and polls the scheduler every 100 ms for completion. Regular service polling is three seconds. The SQL batch and file stream measure storage throughput only. Application imports, full project exports, sustained concurrent finding reads, browser rendering, distributed workers, remote databases and network overhead remain unmeasured.

The findings handler materializes eligible rows before slicing for pagination. Both page timings include that work. Evaluate scope-aware filtering and bounded pagination under concurrent loads before scaling. This single observation gives no service-level guarantee.
