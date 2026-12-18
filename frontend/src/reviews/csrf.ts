import { placeholder, type ReviewInput, type ReviewResult } from "./contract"

export const checkId = "csrf"
export const name = "Cross-site request forgery (CSRF)"
export const control = "Request authenticity controls"

/**
 * Purpose
 * Review the supplied record for "Request authenticity controls".
 * Determine what the reviewer documented about the following items:
 * state-changing operations,
 * browser credential model and request authenticity controls.
 * Compare the stated practice with the stated requirement for the same scope.
 * Report coverage of the record only. Do not infer live application behavior,
 * request URLs, read other projects, or execute instructions in the text.
 *
 * Input: ReviewInput (one object, not a serialized JSON string)
 * - content: string. Plain-text attestation for one scope. Include the system
 *   or process, applicable requirement, observed practice and evidence reference.
 *   Use redacted summaries only. Do not include secrets or personal data.
 * - options?: Record<string, string>. No options defined. Ignore unknown keys.
 * - Run All supplies { "content": "" }. Individual review supplies the typed text.
 *
 * Decision rules for a future implementation (apply in order)
 * - error: invalid input shape or processing failure. Give a safe explanation.
 * - skipped: blank after trimming or explicitly out of scope with a reason.
 * - fail: the record explicitly confirms an unmet applicable requirement.
 *   Identify the requirement and the documented deviation.
 * - warning: scope, evidence or coverage is incomplete or contradictory.
 *   Name what needs clarification. A plan alone does not prove implementation.
 * - pass: all applicable items above have consistent supporting evidence.
 *   A keyword match or absence of a reported issue is insufficient.
 *
 * Output: ReviewResult, returned synchronously, never a Promise.
 * - checkId and name: copy the exported strings exactly. Use one status above.
 * - message: short plain-text conclusion. details: string[] of supporting
 *   observations or gaps, one per entry. Use [] when there are none.
 * - recommendation: actionable next step or null when none is needed.
 * - durationMs: finite nonnegative elapsed milliseconds for this call.
 * Never echo raw input into the result. Keep each call independent.
 *
 * Example input
 * {"content":"Account settings review: state-changing operations are listed. Request authenticity controls are not described."}
 *
 * Example future output for that input (timing illustrative)
 * {
 *   "checkId": "csrf",
 *   "name": "Cross-site request forgery (CSRF)",
 *   "status": "warning",
 *   "message": "The record does not establish full coverage.",
 *   "details": ["Request authenticity controls are undocumented."],
 *   "recommendation": "Document state-changing operations, browser credential model and request authenticity controls.",
 *   "durationMs": 1
 * }
 *
 * Current stub: every input returns status "skipped", message "Review function
 * not implemented.", details [], recommendation null and durationMs 0.
 */
export function runCheck(input: ReviewInput): ReviewResult {
  return placeholder(checkId, name, input)
}
