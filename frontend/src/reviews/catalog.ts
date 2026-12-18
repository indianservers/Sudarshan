import * as sql_injection from "./sql_injection"
import * as xss from "./xss"
import * as csrf from "./csrf"
import * as clickjacking from "./clickjacking"
import * as command_injection from "./command_injection"
import * as ldap_injection from "./ldap_injection"
import * as nosql_injection from "./nosql_injection"
import * as template_injection from "./template_injection"
import * as log_injection from "./log_injection"
import * as csv_injection from "./csv_injection"
import * as xxe from "./xxe"
import * as ssrf from "./ssrf"
import * as traversal from "./traversal"
import * as uploads from "./uploads"
import * as deserialization from "./deserialization"
import * as redirect from "./redirect"
import * as cors from "./cors"
import * as mixed_content from "./mixed_content"
import * as mime from "./mime"
import * as cache from "./cache"
import * as idor from "./idor"
import * as roles from "./roles"
import * as tenant from "./tenant"
import * as assignment from "./assignment"
import * as exposure from "./exposure"
import * as passwords from "./passwords"
import * as defaults from "./defaults"
import * as mfa from "./mfa"
import * as reset from "./reset"
import * as enumeration from "./enumeration"
import * as throttling from "./throttling"
import * as fixation from "./fixation"
import * as logout from "./logout"
import * as expiry from "./expiry"
import * as cookies from "./cookies"
import * as httponly from "./httponly"
import * as tokens from "./tokens"
import * as tls from "./tls"
import * as hsts from "./hsts"
import * as secrets from "./secrets"
import * as keys from "./keys"
import * as randomness from "./randomness"
import * as errors from "./errors"
import * as debug from "./debug"
import * as listing from "./listing"
import * as backups from "./backups"
import * as logs from "./logs"
import * as dependencies from "./dependencies"
import * as integrity from "./integrity"
import * as resources from "./resources"

import * as api_versions from "./api_versions"
import * as api_inventory from "./api_inventory"
import * as api_schema from "./api_schema"
import * as api_media from "./api_media"
import * as api_methods from "./api_methods"
import * as api_scopes from "./api_scopes"
import * as webhook_auth from "./webhook_auth"
import * as api_errors from "./api_errors"
import * as offboarding from "./offboarding"
import * as access_reviews from "./access_reviews"
import * as step_up from "./step_up"
import * as mfa_recovery from "./mfa_recovery"
import * as service_accounts from "./service_accounts"
import * as sso from "./sso"
import * as admin_grants from "./admin_grants"
import * as idle_lock from "./idle_lock"
import * as concurrent_sessions from "./concurrent_sessions"
import * as credential_change from "./credential_change"
import * as cookie_scope from "./cookie_scope"
import * as refresh_rotation from "./refresh_rotation"
import * as csp from "./csp"
import * as referrer from "./referrer"
import * as permissions_policy from "./permissions_policy"
import * as opener from "./opener"
import * as post_message from "./post_message"
import * as sandbox_frames from "./sandbox_frames"
import * as cloud_storage from "./cloud_storage"
import * as metadata_service from "./metadata_service"
import * as network_zones from "./network_zones"
import * as container_user from "./container_user"
import * as config_drift from "./config_drift"
import * as restore_tests from "./restore_tests"
import * as at_rest from "./at_rest"
import * as retention from "./retention"
import * as key_separation from "./key_separation"
import * as crypto_policy from "./crypto_policy"
import * as test_data from "./test_data"
import * as approval from "./approval"
import * as workflow from "./workflow"
import * as idempotency from "./idempotency"
import * as price_authority from "./price_authority"
import * as reconciliation from "./reconciliation"
import * as sbom from "./sbom"
import * as build_isolation from "./build_isolation"
import * as package_sources from "./package_sources"
import * as branch_policy from "./branch_policy"
import * as audit_integrity from "./audit_integrity"
import * as audit_coverage from "./audit_coverage"
import * as alert_owner from "./alert_owner"
import * as clock_sync from "./clock_sync"
import * as asset_owner from "./asset_owner"
import * as asset_end from "./asset_end"
import * as device_inventory from "./device_inventory"
import * as device_encryption from "./device_encryption"
import * as device_wipe from "./device_wipe"
import * as device_lock from "./device_lock"
import * as device_updates from "./device_updates"
import * as mobile_data from "./mobile_data"
import * as removable_media from "./removable_media"
import * as remote_access from "./remote_access"
import * as guest_access from "./guest_access"
import * as dormant_accounts from "./dormant_accounts"
import * as shared_accounts from "./shared_accounts"
import * as emergency_access from "./emergency_access"
import * as role_changes from "./role_changes"
import * as delegation from "./delegation"
import * as support_access from "./support_access"
import * as account_linking from "./account_linking"
import * as recovery_contacts from "./recovery_contacts"
import * as auth_notifications from "./auth_notifications"
import * as data_map from "./data_map"
import * as data_labels from "./data_labels"
import * as data_minimization from "./data_minimization"
import * as data_export from "./data_export"
import * as data_deletion from "./data_deletion"
import * as data_residency from "./data_residency"
import * as data_transfer from "./data_transfer"
import * as data_sharing from "./data_sharing"
import * as analytics_privacy from "./analytics_privacy"
import * as screen_privacy from "./screen_privacy"
import * as vendor_review from "./vendor_review"
import * as vendor_exit from "./vendor_exit"
import * as vendor_incident from "./vendor_incident"
import * as vendor_subprocessors from "./vendor_subprocessors"
import * as vendor_return from "./vendor_return"
import * as change_approval from "./change_approval"
import * as rollback_plan from "./rollback_plan"
import * as release_promotion from "./release_promotion"
import * as pipeline_access from "./pipeline_access"
import * as pipeline_logs from "./pipeline_logs"
import * as incident_roles from "./incident_roles"
import * as incident_drills from "./incident_drills"
import * as incident_comms from "./incident_comms"
import * as incident_evidence from "./incident_evidence"
import * as incident_actions from "./incident_actions"
import * as recovery_targets from "./recovery_targets"
import * as failover from "./failover"
import * as backup_isolation from "./backup_isolation"
import * as backup_monitoring from "./backup_monitoring"
import * as continuity from "./continuity"
export const reviews = [
  sql_injection,
  xss,
  csrf,
  clickjacking,
  command_injection,
  ldap_injection,
  nosql_injection,
  template_injection,
  log_injection,
  csv_injection,
  xxe,
  ssrf,
  traversal,
  uploads,
  deserialization,
  redirect,
  cors,
  mixed_content,
  mime,
  cache,
  idor,
  roles,
  tenant,
  assignment,
  exposure,
  passwords,
  defaults,
  mfa,
  reset,
  enumeration,
  throttling,
  fixation,
  logout,
  expiry,
  cookies,
  httponly,
  tokens,
  tls,
  hsts,
  secrets,
  keys,
  randomness,
  errors,
  debug,
  listing,
  backups,
  logs,
  dependencies,
  integrity,
  resources,
  api_versions,
  api_inventory,
  api_schema,
  api_media,
  api_methods,
  api_scopes,
  webhook_auth,
  api_errors,
  offboarding,
  access_reviews,
  step_up,
  mfa_recovery,
  service_accounts,
  sso,
  admin_grants,
  idle_lock,
  concurrent_sessions,
  credential_change,
  cookie_scope,
  refresh_rotation,
  csp,
  referrer,
  permissions_policy,
  opener,
  post_message,
  sandbox_frames,
  cloud_storage,
  metadata_service,
  network_zones,
  container_user,
  config_drift,
  restore_tests,
  at_rest,
  retention,
  key_separation,
  crypto_policy,
  test_data,
  approval,
  workflow,
  idempotency,
  price_authority,
  reconciliation,
  sbom,
  build_isolation,
  package_sources,
  branch_policy,
  audit_integrity,
  audit_coverage,
  alert_owner,
  clock_sync,
  asset_owner,
  asset_end,
  device_inventory,
  device_encryption,
  device_wipe,
  device_lock,
  device_updates,
  mobile_data,
  removable_media,
  remote_access,
  guest_access,
  dormant_accounts,
  shared_accounts,
  emergency_access,
  role_changes,
  delegation,
  support_access,
  account_linking,
  recovery_contacts,
  auth_notifications,
  data_map,
  data_labels,
  data_minimization,
  data_export,
  data_deletion,
  data_residency,
  data_transfer,
  data_sharing,
  analytics_privacy,
  screen_privacy,
  vendor_review,
  vendor_exit,
  vendor_incident,
  vendor_subprocessors,
  vendor_return,
  change_approval,
  rollback_plan,
  release_promotion,
  pipeline_access,
  pipeline_logs,
  incident_roles,
  incident_drills,
  incident_comms,
  incident_evidence,
  incident_actions,
  recovery_targets,
  failover,
  backup_isolation,
  backup_monitoring,
  continuity,
]
