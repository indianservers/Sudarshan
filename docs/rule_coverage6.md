# Phase 6 passive rule verification

Run from the repository root with the project Python environment.

    python -m pytest backend/test_rule_integrity6.py backend/test_chakra.py backend/test_assessment.py backend/test_intake.py -q --tb=short

Observed 33 passing tests in 7.94 seconds. The matrix uses in-memory data, no network target. Each version 1.0 rule has one positive condition and one applicable negative condition, plus conflicting duplicate archive outcomes, a malformed blank evidence entry and an archive version mismatch. The last three must return Partial and are excluded from the confusion matrix. All positive and negative outputs were checked for rule identity, nonempty evidence and absence of a test sentinel. H06 initially received a loopback IP fixture outside its applicability. A synthetic DNS hostname was substituted for both HTTPS examples and the suite rerun.

| Rule | Condition | TP | FP | TN | FN | Archive cases returning Partial |
|---|---|---:|---:|---:|---:|---:|
| H01 | Content security policy | 1 | 0 | 1 | 0 | 3 |
| H02 | Framing policy | 1 | 0 | 1 | 0 | 3 |
| H03 | MIME sniffing protection | 1 | 0 | 1 | 0 | 3 |
| H04 | Referrer disclosure policy | 1 | 0 | 1 | 0 | 3 |
| H05 | Browser permissions policy | 1 | 0 | 1 | 0 | 3 |
| H06 | Transport policy | 1 | 0 | 1 | 0 | 3 |
| C01 | Secure cookie transport | 1 | 0 | 1 | 0 | 3 |
| C02 | Script access to cookies | 1 | 0 | 1 | 0 | 3 |
| C03 | Cross-site cookie policy | 1 | 0 | 1 | 0 | 3 |
| C04 | Cookie scope | 1 | 0 | 1 | 0 | 3 |
| C05 | Cookie persistence | 1 | 0 | 1 | 0 | 3 |
| D01 | Detailed exception output | 1 | 0 | 1 | 0 | 3 |
| D02 | Software version disclosure | 1 | 0 | 1 | 0 | 3 |
| D03 | Sensitive JSON field names | 1 | 0 | 1 | 0 | 3 |
| D04 | Debug output | 1 | 0 | 1 | 0 | 3 |
| P01 | Personalized response caching | 1 | 0 | 1 | 0 | 3 |
| P02 | Cross-origin access | 1 | 0 | 1 | 0 | 3 |
| P03 | Redirect destination | 1 | 0 | 1 | 0 | 3 |
| B01 | Resource transport | 1 | 0 | 1 | 0 | 3 |
| B02 | Sensitive HTML metadata | 1 | 0 | 1 | 0 | 3 |
| A01 | JSON response validity | 1 | 0 | 1 | 0 | 3 |
| A02 | Product response contract | 1 | 0 | 1 | 0 | 3 |
| A03 | Anonymous fixture policy | 1 | 0 | 1 | 0 | 3 |
| A04 | Deprecated operation | 1 | 0 | 1 | 0 | 3 |
| Total | 24 rules | 24 | 0 | 24 | 0 | 72 |

## Meaning and limitations

These counts concern classification of controlled configuration observations only. They cannot measure accuracy on remote systems. The ambiguous and malformed inputs exercise stored check handling, not arbitrary malformed wire responses. A02 and A03 apply only to fixture contracts. Body-dependent checks cannot establish absence of risk when bodies were omitted. Custom laboratory rules are outside this matrix. No built-in failed the final applicable test set. Independent production validation, broader protocol parser testing and individual severity and confidence justifications remain outstanding.

## Evidence changes

New assessments share the same transaction ID between the assessment result, finding, evidence and history, including generated fixture IDs. Findings retain their first observation details. Later occurrences have distinct history events with transaction reference, capture time where available and rule version. Fingerprints now include rule version and source. Old fingerprints remain unchanged, so reassessing may create a new finding. Backfill is deliberately avoided.

Production confirmation requires reviewer and reason plus a primary evidence record matching the original assessment, capture, record, method, endpoint, rule, version, source and text. Legacy records lacking these fields must be reassessed before confirmation. Retention can remove original records. The confirmation handler now reloads the original observation, checks current scope and compares the stored result to the archived rule outcome. A missing or revoked source blocks confirmation. Direct generic document writes cannot set Confirmed in production. Linked summaries are not independent proof of source authenticity, and the named reviewer is a user-supplied label. The tests check primary evidence mismatches directly and the existing assessment workflow using disposable databases. They do not validate external reviewer identity or end-to-end production signoff.
