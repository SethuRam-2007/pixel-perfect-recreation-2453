import { describe, expect, it } from "vitest";

import { dashboardMetrics, flags, interactions, runScenario } from "@/lib/flaglens-data";

describe("FlagLens demo analysis", () => {
  it("starts with the five requested dashboard counts", () => {
    expect(dashboardMetrics.map((metric) => metric.value)).toEqual([4, 1, 1, 1, 1]);
  });

  it("reproduces the payment and order-flow failure with a score of 90", () => {
    const result = runScenario(["NEW_PAYMENT", "NEW_ORDER_FLOW"]);

    expect(result.status).toBe("FAILED");
    expect(result.riskScore).toBe(90);
    expect(result.errorMessage).toBe("Payment token missing");
    expect(result.verification).toBe("Confirmed");
  });

  it.each(["NEW_PAYMENT", "NEW_ORDER_FLOW"] as const)("passes when %s is enabled alone", (flag) => {
    expect(runScenario([flag]).status).toBe("PASS");
  });

  it("keeps the payment and inventory combination safe at score 15", () => {
    const result = runScenario(["NEW_PAYMENT", "INVENTORY_SYNC"]);

    expect(result.status).toBe("PASS");
    expect(result.riskScore).toBe(15);
    expect(result.classification).toBe("Safe");
  });

  it("keeps the demo inventory at four flags and two combinations", () => {
    expect(flags).toHaveLength(4);
    expect(interactions).toHaveLength(2);
  });
});