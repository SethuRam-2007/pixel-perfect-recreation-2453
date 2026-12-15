import { describe, expect, it } from "vitest";

import {
  analysisTotals,
  checkoutCalls,
  featureRelationships,
  flagFunctionMappings,
  flags,
  riskPreviewData,
  sharedVariables,
  workflowStages,
} from "@/lib/flaglens-data";

describe("FlagLens source analysis", () => {
  it("lists the four discovered feature flags", () => {
    expect(flags.map((flag) => flag.id)).toEqual([
      "NEW_PAYMENT",
      "NEW_ORDER_FLOW",
      "DISCOUNT_ENGINE",
      "INVENTORY_SYNC",
    ]);
  });

  it("reports the supplied function, file, node, and relationship counts", () => {
    expect(analysisTotals.discoveredFunctions).toBe(13);
    expect(analysisTotals.analyzedFiles).toBe(7);
    expect(analysisTotals.graphNodes).toBe(24);
    expect(analysisTotals.graphRelationships).toBe(34);
  });

  it("maps the payment flag to charge() in payment.py", () => {
    expect(flagFunctionMappings[0]).toEqual({ flag: "NEW_PAYMENT", functionName: "charge()", file: "payment.py" });
  });

  it("maps the order flag to place_order() in orders.py", () => {
    expect(flagFunctionMappings[1]).toEqual({ flag: "NEW_ORDER_FLOW", functionName: "place_order()", file: "orders.py" });
  });

  it("maps the discount flag to apply_discount() in discount.py", () => {
    expect(flagFunctionMappings[2]).toEqual({ flag: "DISCOUNT_ENGINE", functionName: "apply_discount()", file: "discount.py" });
  });

  it("maps the inventory flag to sync_inventory() in inventory.py", () => {
    expect(flagFunctionMappings[3]).toEqual({ flag: "INVENTORY_SYNC", functionName: "sync_inventory()", file: "inventory.py" });
  });

  it("records the two supplied checkout calls", () => {
    expect(checkoutCalls).toEqual(["charge()", "place_order()"]);
  });

  it("marks sample application, discovery, and dependency analysis complete", () => {
    expect(workflowStages.slice(0, 3).map((stage) => stage.status)).toEqual([
      "complete",
      "complete",
      "complete",
    ]);
  });

  it("leaves risk detection, test generation, and verification pending", () => {
    expect(workflowStages.slice(3, 6).map((stage) => stage.status)).toEqual([
      "pending",
      "pending",
      "pending",
    ]);
  });

  it("keeps the supplied risk example explicitly development-only", () => {
    expect(riskPreviewData.statusLabel).toBe("Preview Data");
    expect([riskPreviewData.firstFlag, riskPreviewData.secondFlag]).toEqual(["NEW_PAYMENT", "NEW_ORDER_FLOW"]);
    expect(riskPreviewData.score).toBe(90);
    expect(riskPreviewData.level).toBe("HIGH");
    expect(riskPreviewData.evidence.map((item) => item.value)).toEqual([
      "payment_token",
      "checkout()",
      "place_order() → charge()",
      'RuntimeError("Payment token missing")',
    ]);
    expect(workflowStages.find((stage) => stage.id === "risks")?.status).toBe("pending");
  });

  it("shows only the supplied payment/order interaction as a preview candidate", () => {
    expect(featureRelationships.find((item) => item.flag === "NEW_PAYMENT")).toEqual({
      flag: "NEW_PAYMENT",
      relatedFunctions: ["charge()"],
      relatedFiles: ["payment.py"],
      connectedVariables: ["payment_token"],
      interactionCandidates: ["NEW_ORDER_FLOW"],
    });
    expect(featureRelationships.find((item) => item.flag === "DISCOUNT_ENGINE")?.interactionCandidates).toEqual([]);
  });

  it("highlights payment_token and lists the other four shared variables", () => {
    expect(sharedVariables).toEqual([
      { name: "payment_token", emphasis: "primary" },
      { name: "total", emphasis: "supporting" },
      { name: "discount", emphasis: "supporting" },
      { name: "items", emphasis: "supporting" },
      { name: "status", emphasis: "supporting" },
    ]);
  });
});