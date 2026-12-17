# Local analytics · screens 53–58

The six workspaces use the authenticated project API. The server applies current authorization and project governance on every read and training request. An administrator can reset snapshots even with AI disabled. No remote model, source upload or network transport is involved.

## Training and evaluation

Select Model Training and Evaluation. Choose features, review scope, authorize training and choose Train and evaluate. Training requires 40 eligible requests. A single worker gate bounds concurrent fits. The newest 1,500 candidates are rechecked against scope before use. The oldest 75% of eligible samples fit the baseline. The remainder serve as a chronological holdout. Per-host minute counts are calculated separately by partition. Boundary minutes may be incomplete.

Each feature has a median and a radius equal to the maximum of one unit, 4.45 times MAD and twice IQR. An unseen MIME type also prompts review. Optional scikit-learn estimators use robust scaling fitted only to training data. Isolation Forest uses 60 trees and a 3% contamination prior. Local Outlier Factor uses novelty mode. DBSCAN requires a core within scaled distance 0.7 and at least five neighbors. A fit with no cores is rejected. Pooling endpoints can bias all estimates. Status codes are numeric proxies. Stored zero timings may represent unavailable latency. Review signals independently.

The service saves configuration, numeric baselines, holdout metrics and record-linked explanations. Estimators are discarded after scoring. Selecting a version recalls an evaluation snapshot without loading executable model files. Retrain to score later observations. Only the latest ten snapshots for the current scope and date are shown. Reset deletes all snapshots in this project. Traffic deletion removes linked queue entries. Historic aggregate counts remain until reset.

## Limits and review

The queue and analyst store reviewer disposition separately from findings. Only generated findings with current, authorized origins are included. Related findings use rule identity only. Remediation shows deterministic rule guidance with framework-specific examples for H03. Source is displayed locally beside the suggestion. It is never analyzed by a remote model or automatically patched. Export requires explicit review.

Search supports a bounded English grammar for HTTP status, JSON, selected finding states, recurring observations, missing links, unassessed endpoints and the last two assessments. It reads up to 500 generated finding candidates or 50 recent assessments and returns up to 50 matches. It cannot infer certificate expiration, interpret arbitrary language or execute SQL from input.

For the same method, endpoint, status and MIME, five matching baseline observations enable comparison of stable top-level JSON keys and types or same-version H01–H06 policy outcomes. Three identical consecutive stored responses after five distinct training bodies prompt a caching review. Only bodies up to 8,192 characters and JSON objects with up to 128 fields contribute body or structure features. Imported HAR records lack bodies. Hashes remain transient. A changed policy result may reflect an improvement.

No trained artifact serving, automated patch verification, absolute accuracy score or automatic elevation to a vulnerability is provided. Use deterministic assessment results and fresh evidence for those decisions.
