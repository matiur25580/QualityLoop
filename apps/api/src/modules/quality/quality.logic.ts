export type CheckpointDefinition = {
  key: string; valueType: "number" | "text" | "boolean"; required: boolean;
  acceptance?: { min?: number; max?: number; expected?: unknown; allowedValues?: string[] };
};
export type InspectionInput = { checkpointKey: string; value?: unknown; notes?: string };
export type CheckpointEvaluation = { checkpointKey: string; outcome: "pass" | "fail" | "not_applicable"; reason: string };
export function evaluateInspection(checkpoints: CheckpointDefinition[], inputs: InspectionInput[]): { outcome: "pass" | "fail"; results: CheckpointEvaluation[] } {
  const inputMap = new Map(inputs.map(input => [input.checkpointKey, input]));
  const results = checkpoints.map(checkpoint => {
    const input = inputMap.get(checkpoint.key);
    if (!input || input.value === null || input.value === undefined || input.value === "") {
      return { checkpointKey: checkpoint.key, outcome: checkpoint.required ? "fail" as const : "not_applicable" as const, reason: checkpoint.required ? "Required checkpoint is missing." : "Optional checkpoint not recorded." };
    }
    if (checkpoint.valueType === "number") {
      if (typeof input.value !== "number" || !Number.isFinite(input.value)) return { checkpointKey: checkpoint.key, outcome: "fail" as const, reason: "A finite numeric value is required." };
      const min = checkpoint.acceptance?.min; const max = checkpoint.acceptance?.max;
      const pass = (min === undefined || input.value >= min) && (max === undefined || input.value <= max);
      return { checkpointKey: checkpoint.key, outcome: pass ? "pass" as const : "fail" as const, reason: pass ? "Value is within the configured acceptance range." : "Value is outside the configured acceptance range." };
    }
    if (checkpoint.valueType === "boolean") {
      const pass = typeof input.value === "boolean" && (checkpoint.acceptance?.expected === undefined || input.value === checkpoint.acceptance.expected);
      return { checkpointKey: checkpoint.key, outcome: pass ? "pass" as const : "fail" as const, reason: pass ? "Boolean checkpoint accepted." : "Boolean checkpoint did not meet its acceptance condition." };
    }
    const pass = typeof input.value === "string" && input.value.trim().length > 0 && (!checkpoint.acceptance?.allowedValues?.length || checkpoint.acceptance.allowedValues.includes(input.value));
    return { checkpointKey: checkpoint.key, outcome: pass ? "pass" as const : "fail" as const, reason: pass ? "Text checkpoint accepted." : "Text value is empty or not in the allowed values." };
  });
  return { outcome: results.every(result => result.outcome !== "fail") ? "pass" : "fail", results };
}
const nonConformanceTransitions: Record<string, readonly string[]> = {
  open: ["containment"], containment: ["investigation"], investigation: ["capa"], capa: ["verification"], verification: ["closed", "capa"], closed: [],
};
export function canTransitionNonConformance(from: string, to: string): boolean { return nonConformanceTransitions[from]?.includes(to) ?? false; }
const capaTransitions: Record<string, readonly string[]> = { open: ["in_progress"], in_progress: ["effectiveness_review"], effectiveness_review: ["closed", "in_progress"], closed: [] };
export function canTransitionCapa(from: string, to: string): boolean { return capaTransitions[from]?.includes(to) ?? false; }
