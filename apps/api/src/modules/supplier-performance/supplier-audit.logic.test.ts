import { describe, expect, it } from "vitest";
import { canTransitionSupplierAudit, validateAuditResults } from "./supplier-audit.logic.js";
describe("supplier audit lifecycle", () => {
  it("allows only the declared forward and rework transitions", () => {
    expect(canTransitionSupplierAudit("draft", "scheduled")).toBe(true);
    expect(canTransitionSupplierAudit("submitted", "in_progress")).toBe(true);
    expect(canTransitionSupplierAudit("closed", "in_progress")).toBe(false);
    expect(canTransitionSupplierAudit("draft", "accepted")).toBe(false);
  });
  it("requires exactly one result per criterion and documented failures", () => {
    const criteria = [{ key: "qms" }, { key: "traceability" }];
    expect(validateAuditResults(criteria, [{ key: "qms", outcome: "pass" }, { key: "traceability", outcome: "fail", notes: "Missing lot records", severity: "major" }])).toBe(true);
    expect(validateAuditResults(criteria, [{ key: "qms", outcome: "pass" }])).toBe(false);
    expect(validateAuditResults(criteria, [{ key: "qms", outcome: "pass" }, { key: "qms", outcome: "pass" }])).toBe(false);
    expect(validateAuditResults(criteria, [{ key: "qms", outcome: "pass" }, { key: "traceability", outcome: "fail" }])).toBe(false);
  });
});
