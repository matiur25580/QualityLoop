import { describe, expect, it } from "vitest";
import { evaluateInspection, canTransitionCapa, canTransitionNonConformance } from "./quality.logic.js";
import { hasPermission } from "../organizations/permissions.js";
describe("deterministic inspection evaluation", () => {
  const checkpoints = [
    { key: "diameter", valueType: "number" as const, required: true, acceptance: { min: 9.8, max: 10.2 } },
    { key: "label", valueType: "text" as const, required: true, acceptance: { allowedValues: ["approved"] } },
    { key: "seal", valueType: "boolean" as const, required: true, acceptance: { expected: true } },
  ];
  it("passes when all values satisfy their configured criteria", () => {
    expect(evaluateInspection(checkpoints, [{ checkpointKey: "diameter", value: 10 }, { checkpointKey: "label", value: "approved" }, { checkpointKey: "seal", value: true }]).outcome).toBe("pass");
  });
  it("fails when a measurement is outside its acceptance range", () => {
    expect(evaluateInspection(checkpoints, [{ checkpointKey: "diameter", value: 11 }, { checkpointKey: "label", value: "approved" }, { checkpointKey: "seal", value: true }]).outcome).toBe("fail");
  });
  it("fails a missing required checkpoint", () => {
    expect(evaluateInspection(checkpoints, []).results.every(result => result.outcome === "fail")).toBe(true);
  });
});
describe("quality workflow transitions", () => {
  it("prevents skipping non-conformance stages", () => {
    expect(canTransitionNonConformance("open", "containment")).toBe(true);
    expect(canTransitionNonConformance("open", "closed")).toBe(false);
    expect(canTransitionNonConformance("verification", "closed")).toBe(true);
  });
  it("requires effectiveness review before closing a CAPA", () => {
    expect(canTransitionCapa("in_progress", "closed")).toBe(false);
    expect(canTransitionCapa("effectiveness_review", "closed")).toBe(true);
  });
});
describe("quality role permissions", () => {
  it("limits inspectors to inspection execution and defect reporting", () => {
    expect(hasPermission("inspector", "inspections:submit")).toBe(true);
    expect(hasPermission("inspector", "members:invite")).toBe(false);
    expect(hasPermission("inspector", "capas:manage")).toBe(false);
  });
});
