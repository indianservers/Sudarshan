# Project review and distribution

In Professional Report Designer select up to 100 currently eligible findings, edit the narrative and drag or move sections. Save & preview records the design and increments its version. Reopen a design to revise it. Concurrent writes require a refresh. Preview and export each resolve current project data again. Archive the exported file separately if a fixed snapshot is required.

PDF and Word provide formatted readouts. HTML is standalone, JSON is structured and CSV and Excel provide a section table. SARIF 2.1.0 contains selected findings only. Review the file before distribution. Avoid secrets in free text. Evidence links are references, never raw requests. PDF uses standard fonts with limited Unicode coverage. Templates share the same sections. Individual finding requires one finding and historical comparison requires two assessments.

In Compliance Center add versioned framework references manually and record reviewer notes or a traceable evidence reference before passing. Missing evidence reopens review. Exceptions are recorded with expiry and never automatically waive a release check. These reviews confer no certification.

CI/CD Integration Hub stores project policy. GET /api/{project}/reports5/gate requires local authorization. Treat errors, missing coverage, non-production mode or a false passed field as blocked. Coverage uses the latest eligible run's passed and observed checks over those plus partial and manual checks. This gate covers eligible built-in findings and manually recorded controls only. It is advisory and cannot replace a full assessment.

No hosted CI providers, artifact ingestion, automatic framework catalogs, logo upload, theme editor, approval chain, immutable archives or external delivery are implemented in this module. No target traffic is generated.
