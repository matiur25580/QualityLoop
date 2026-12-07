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

import { unresolvedMajorFindingKeys } from "./supplier-audit.logic.js";
describe("audit finding remediation", () => {
  it("requires linked, closed corrective actions for critical and major findings", () => {
    const findings = [{ key: "critical-1", severity: "critical" as const, correctiveActionId: "a1" }, { key: "major-1", severity: "major" as const, correctiveActionId: "a2" }, { key: "minor-1", severity: "minor" as const }];
    expect(unresolvedMajorFindingKeys(findings, new Set(["a1"]))).toEqual(["major-1"]);
    expect(unresolvedMajorFindingKeys(findings, new Set(["a1", "a2"]))).toEqual([]);
  });
  it("blocks unlinked major findings but does not require SCARs for minor findings", () => {
    expect(unresolvedMajorFindingKeys([{ key: "major", severity: "major" }, { key: "minor", severity: "minor" }], new Set())).toEqual(["major"]);
  });
});
