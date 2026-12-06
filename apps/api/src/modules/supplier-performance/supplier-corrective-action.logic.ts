export type SupplierCorrectiveActionStatus = "draft" | "issued" | "response_received" | "under_review" | "accepted" | "verified" | "closed";
const transitions: Record<SupplierCorrectiveActionStatus, SupplierCorrectiveActionStatus[]> = {
  draft: ["issued"],
  issued: ["response_received"],
  response_received: ["under_review"],
  under_review: ["accepted", "issued"],
  accepted: ["verified"],
  verified: ["closed", "accepted"],
  closed: [],
};
export function canTransitionSupplierCorrectiveAction(from: SupplierCorrectiveActionStatus, to: SupplierCorrectiveActionStatus): boolean {
  return transitions[from]?.includes(to) ?? false;
}
export function validateSupplierResponse(response: { rootCause?: string; containment?: string; correctiveAction?: string; preventiveAction?: string }): boolean {
  return Boolean(response.rootCause?.trim() && response.containment?.trim() && response.correctiveAction?.trim() && response.preventiveAction?.trim());
}
