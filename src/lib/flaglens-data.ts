export const flags = [
  {
    id: "NEW_PAYMENT",
    purpose: "Enable new payment gateway",
    functions: ["process_order()", "payment_service.py"],
    files: ["order_service.py", "payment_service.py"],
    usageCount: 2,
    owner: "Payments Platform",
    environment: "Production",
  },
  {
    id: "NEW_ORDER_FLOW",
    purpose: "Enable new order processing workflow",
    functions: ["process_order()", "checkout_service.py"],
    files: ["order_service.py", "checkout_service.py"],
    usageCount: 2,
    owner: "Commerce Core",
    environment: "Production",
  },
  {
    id: "DISCOUNT_ENGINE",
    purpose: "Enable discount calculations",
    functions: ["pricing_service.py"],
    files: ["pricing_service.py"],
    usageCount: 1,
    owner: "Growth Engineering",
    environment: "Production",
  },
  {
    id: "INVENTORY_SYNC",
    purpose: "Enable real-time inventory synchronization",
    functions: ["inventory_service.py"],
    files: ["inventory_service.py"],
    usageCount: 1,
    owner: "Fulfillment Systems",
    environment: "Production",
  },
] as const;

export type FlagId = (typeof flags)[number]["id"];

export const interactions = [
  {
    id: "payment-order-flow",
    flags: ["NEW_PAYMENT", "NEW_ORDER_FLOW"] as const,
    score: 90,
    severity: "High risk",
    status: "Potential risk",
    sharedFunction: "process_order()",
    sharedState: "payment_token",
    files: ["order_service.py", "payment_service.py"],
    reasons: [
      "Shared execution path",
      "Shared state variable payment_token",
      "Conditional dependency between payment and order creation",
      "Runtime exception reproduced during verification",
    ],
  },
  {
    id: "payment-inventory-sync",
    flags: ["NEW_PAYMENT", "INVENTORY_SYNC"] as const,
    score: 15,
    severity: "Safe",
    status: "No conflict detected",
    sharedFunction: null,
    sharedState: null,
    files: ["payment_service.py", "inventory_service.py"],
    reasons: ["No shared execution path", "No shared state detected"],
  },
] as const;

export type ScenarioResult = {
  status: "PASS" | "FAILED";
  riskScore: number;
  classification: "Safe" | "High risk";
  errorName: string | null;
  errorMessage: string | null;
  verification: "Confirmed";
};

export function runScenario(enabledFlags: readonly FlagId[]): ScenarioResult {
  const enabled = new Set(enabledFlags);
  const paymentAndOrderEnabled = enabled.has("NEW_PAYMENT") && enabled.has("NEW_ORDER_FLOW");

  if (paymentAndOrderEnabled) {
    return {
      status: "FAILED",
      riskScore: 90,
      classification: "High risk",
      errorName: "RuntimeError",
      errorMessage: "Payment token missing",
      verification: "Confirmed",
    };
  }

  const safePaymentInventoryPair = enabled.has("NEW_PAYMENT") && enabled.has("INVENTORY_SYNC");

  return {
    status: "PASS",
    riskScore: safePaymentInventoryPair ? 15 : 0,
    classification: "Safe",
    errorName: null,
    errorMessage: null,
    verification: "Confirmed",
  };
}

export const testScenarios = [
  {
    id: "payment-order-conflict",
    name: "test_payment_order_conflict()",
    enabledFlags: ["NEW_PAYMENT", "NEW_ORDER_FLOW"] as const,
    disabledFlags: ["DISCOUNT_ENGINE", "INVENTORY_SYNC"] as const,
    expected: "RuntimeError · Payment token missing",
    status: "FAILED",
  },
  {
    id: "new-payment-alone",
    name: "test_new_payment_flag_alone()",
    enabledFlags: ["NEW_PAYMENT"] as const,
    disabledFlags: ["NEW_ORDER_FLOW", "DISCOUNT_ENGINE", "INVENTORY_SYNC"] as const,
    expected: "PASS · Order completes successfully",
    status: "PASS",
  },
  {
    id: "new-order-flow-alone",
    name: "test_new_order_flow_alone()",
    enabledFlags: ["NEW_ORDER_FLOW"] as const,
    disabledFlags: ["NEW_PAYMENT", "DISCOUNT_ENGINE", "INVENTORY_SYNC"] as const,
    expected: "PASS · Order completes successfully",
    status: "PASS",
  },
] as const;

export const activity = [
  { title: "Source analysis completed", detail: "4 feature flags discovered", time: "09:41:08", tone: "success" },
  { title: "Dependency graph generated", detail: "12 relationships mapped", time: "09:41:11", tone: "neutral" },
  { title: "High-risk interaction detected", detail: "NEW_PAYMENT × NEW_ORDER_FLOW · 90/100", time: "09:41:12", tone: "warning" },
  { title: "Verification test executed", detail: "RuntimeError reproduced · payment token missing", time: "09:42:03", tone: "danger" },
] as const;

export const dashboardMetrics = [
  { label: "Feature flags", value: flags.length, detail: "Discovered in source", icon: "flag" },
  { label: "Risky combinations", value: interactions.filter((item) => item.score >= 40).length, detail: "Need review", icon: "git-branch" },
  { label: "High-risk findings", value: interactions.filter((item) => item.score >= 80).length, detail: "Score above 80", icon: "triangle-alert" },
  { label: "Tests generated", value: testScenarios.length > 0 ? 1 : 0, detail: "Targeted interaction test", icon: "flask-conical" },
  { label: "Verified failures", value: 1, detail: "Reproduced in simulation", icon: "circle-check" },
] as const;