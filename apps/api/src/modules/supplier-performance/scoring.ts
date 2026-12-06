export type SupplierQualityMetrics = {
  inspections: number;
  passedInspections: number;
  failedInspections: number;
  criticalNonConformances: number;
  majorNonConformances: number;
  minorNonConformances: number;
};
export function calculateSupplierQualityScore(metrics: SupplierQualityMetrics): {
  score: number;
  rating: "excellent" | "good" | "watch" | "critical";
  firstPassRate: number;
  weightedNonConformanceBurden: number;
} {
  const values = Object.values(metrics);
  if (values.some(value => !Number.isInteger(value) || value < 0)) throw new Error("Supplier quality metrics must be non-negative integers");
  if (metrics.inspections < 1) throw new Error("At least one submitted inspection is required to calculate a score");
  if (metrics.passedInspections + metrics.failedInspections !== metrics.inspections) throw new Error("Passed and failed inspections must equal the total inspection count");
  const firstPassRate = metrics.passedInspections / metrics.inspections * 100;
  const weightedNonConformanceBurden = metrics.criticalNonConformances * 5 + metrics.majorNonConformances * 3 + metrics.minorNonConformances;
  const normalizedBurden = Math.min(1, weightedNonConformanceBurden / (metrics.inspections * 3));
  const score = Math.round(firstPassRate * 0.7 + (1 - normalizedBurden) * 30);
  const rating = score >= 90 ? "excellent" : score >= 75 ? "good" : score >= 55 ? "watch" : "critical";
  return { score, rating, firstPassRate: Math.round(firstPassRate * 100) / 100, weightedNonConformanceBurden };
}
