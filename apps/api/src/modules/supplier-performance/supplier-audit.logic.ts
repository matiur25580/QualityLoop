export type SupplierAuditStatus = "draft" | "scheduled" | "in_progress" | "submitted" | "accepted" | "closed";
export function canTransitionSupplierAudit(from: SupplierAuditStatus, to: SupplierAuditStatus): boolean {
  const transitions: Record<SupplierAuditStatus, SupplierAuditStatus[]> = {
    draft: ["scheduled"], scheduled: ["in_progress"], in_progress: ["submitted"], submitted: ["accepted", "in_progress"], accepted: ["closed"], closed: [],
  };
  return transitions[from]?.includes(to) ?? false;
}
export type AuditResult = { key: string; outcome: "pass" | "fail" | "not_applicable"; notes?: string; severity?: "critical" | "major" | "minor"; evidence?: string };
export function validateAuditResults(criteria: { key: string }[], results: AuditResult[]): boolean {
  if (results.length !== criteria.length) return false;
  const expected = new Set(criteria.map(item => item.key));
  const actual = new Set(results.map(item => item.key));
  if (actual.size !== results.length || actual.size !== expected.size) return false;
  if ([...actual].some(key => !expected.has(key))) return false;
  return results.every(item => item.outcome !== "fail" || (!!item.notes?.trim() && !!item.severity));
}

export type FindingRemediation = { key: string; severity?: "critical" | "major" | "minor"; correctiveActionId?: string | null };
export function unresolvedMajorFindingKeys(findings: FindingRemediation[], closedActionIds: Set<string>): string[] {
  return findings.filter(f => (f.severity === "critical" || f.severity === "major") && (!f.correctiveActionId || !closedActionIds.has(f.correctiveActionId))).map(f => f.key);
}
