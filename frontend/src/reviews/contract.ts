export type ReviewInput = { content: string, options?: Record<string, string> }
export type ReviewResult = {
  checkId: string
  name: string
  status: "pass" | "fail" | "warning" | "error" | "skipped"
  message: string
  details: string[]
  recommendation: string | null
  durationMs: number
}

export function placeholder(checkId: string, name: string, _input: ReviewInput): ReviewResult {
  return { checkId, name, status: "skipped", message: "Review function not implemented.",
    details: [], recommendation: null, durationMs: 0 }
}
