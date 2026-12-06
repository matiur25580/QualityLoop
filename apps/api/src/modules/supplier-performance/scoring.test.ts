import { describe, expect, it } from "vitest";
import { calculateSupplierQualityScore } from "./scoring.js";
describe("supplier quality score methodology v1", () => {
  it("calculates a high score for consistent first-pass quality and no non-conformances", () => {
    expect(calculateSupplierQualityScore({ inspections: 10, passedInspections: 10, failedInspections: 0, criticalNonConformances: 0, majorNonConformances: 0, minorNonConformances: 0 })).toMatchObject({ score: 100, rating: "excellent", firstPassRate: 100 });
  });
  it("weights critical findings more heavily than major and minor findings", () => {
    const base = { inspections: 10, passedInspections: 10, failedInspections: 0, majorNonConformances: 0, minorNonConformances: 0 };
    const critical = calculateSupplierQualityScore({ ...base, criticalNonConformances: 1 });
    const minor = calculateSupplierQualityScore({ ...base, criticalNonConformances: 0, minorNonConformances: 1 });
    expect(critical.score).toBeLessThan(minor.score);
  });
  it("rejects an empty inspection period and inconsistent totals", () => {
    expect(() => calculateSupplierQualityScore({ inspections: 0, passedInspections: 0, failedInspections: 0, criticalNonConformances: 0, majorNonConformances: 0, minorNonConformances: 0 })).toThrow();
    expect(() => calculateSupplierQualityScore({ inspections: 2, passedInspections: 2, failedInspections: 1, criticalNonConformances: 0, majorNonConformances: 0, minorNonConformances: 0 })).toThrow();
  });
});
