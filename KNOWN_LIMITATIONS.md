# Known limitations

[Feature-by-feature limits](PRODUCT_FEATURE_MATRIX.md) and [security review](SECURITY_REVIEW.md) supplement the [earlier production audit](PRODUCTION_READINESS_REPORT.md).

The installed production configuration supports offline review only. No authorized remote staging verification was performed. The machine administrator can access every project. The organization boundary applies to local member sessions and scoped keys. No hosted multi-tenant mode is supported.

Finding lists currently load eligible records before pagination. Dashboard refreshes recompute all visible project summaries. Large datasets and many simultaneous reviews need further load testing. The performance sample covers short in-process fixture operations. Status history is bounded in the interface. A concurrent edit can require re-entry of unsaved content.

Desktop Chrome was used for Phase 5. Accessibility, localization, high-DPI layouts, browser compatibility, container deployments and Linux installation require further checks. Backup restoration needs enough private space for a plaintext recovery file. A Starlette TestClient deprecation warning remains. External distribution requires licensing, signing, dependency and security review.
