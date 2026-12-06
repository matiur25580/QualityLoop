import { describe, expect, it } from "vitest";
import { canTransitionSupplierCorrectiveAction, validateSupplierResponse } from "./supplier-corrective-action.logic.js";

describe("supplier corrective action lifecycle", () => {
  it("allows only the defined forward workflow and a controlled review return", () => {
    expect(canTransitionSupplierCorrectiveAction("draft", "issued")).toBe(true);
    expect(canTransitionSupplierCorrectiveAction("under_review", "issued")).toBe(true);
    expect(canTransitionSupplierCorrectiveAction("closed", "issued")).toBe(false);
    expect(canTransitionSupplierCorrectiveAction("issued", "closed")).toBe(false);
  });
  it("requires a complete supplier response before it can be reviewed", () => {
    expect(validateSupplierResponse({ rootCause:"Cause", containment:"Contained", correctiveAction:"Fixed", preventiveAction:"Prevented" })).toBe(true);
    expect(validateSupplierResponse({ rootCause:"Cause", containment:"Contained", correctiveAction:"Fixed" })).toBe(false);
  });
});
