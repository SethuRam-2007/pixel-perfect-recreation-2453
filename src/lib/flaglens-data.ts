export const flags = [
  { id: "NEW_PAYMENT", file: "payment.py", entryFunction: "charge()" },
  { id: "NEW_ORDER_FLOW", file: "orders.py", entryFunction: "place_order()" },
  { id: "DISCOUNT_ENGINE", file: "discount.py", entryFunction: "apply_discount()" },
  { id: "INVENTORY_SYNC", file: "inventory.py", entryFunction: "sync_inventory()" },
] as const;

export const analysisTotals = {
  discoveredFlags: flags.length,
  discoveredFunctions: 13,
  analyzedFiles: 7,
  graphNodes: 24,
  graphRelationships: 34,
} as const;

export const workflowStages = [
  { id: "source", label: "Source Code", detail: "Sample application", status: "complete", to: "/" },
  { id: "discovery", label: "Feature Discovery", detail: "4 flags discovered", status: "complete", to: "/flags" },
  { id: "dependencies", label: "Dependency Analysis", detail: "24 nodes · 34 relationships", status: "complete", to: "/graph" },
  { id: "risks", label: "Risk Detection", detail: "Backend integration pending", status: "pending", to: "/risks" },
  { id: "tests", label: "Test Generation", detail: "No generated tests", status: "pending", to: "/tests" },
  { id: "verification", label: "Verification", detail: "Not run", status: "pending", to: "/results" },
  { id: "explanation", label: "Explanation", detail: "Awaiting analysis evidence", status: "pending", to: "/explain" },
] as const;

export const dependencyPath = [
  {
    id: "NEW_ORDER_FLOW",
    label: "NEW_ORDER_FLOW",
    kind: "Feature flag",
    detail: "Discovered in the sample source and connected to place_order().",
  },
  {
    id: "place_order()",
    label: "place_order()",
    kind: "Function",
    detail: "Entry function for NEW_ORDER_FLOW, defined in orders.py.",
  },
  {
    id: "payment_token",
    label: "payment_token",
    kind: "Shared variable",
    detail: "Shared state detected between order creation and payment processing.",
  },
  {
    id: "charge()",
    label: "charge()",
    kind: "Function",
    detail: "Entry function for NEW_PAYMENT, defined in payment.py.",
  },
  {
    id: "NEW_PAYMENT",
    label: "NEW_PAYMENT",
    kind: "Feature flag",
    detail: "Discovered in payment.py and connected to charge().",
  },
] as const;

export const flagFunctionMappings = [
  { flag: "NEW_PAYMENT", functionName: "charge()", file: "payment.py" },
  { flag: "NEW_ORDER_FLOW", functionName: "place_order()", file: "orders.py" },
  { flag: "DISCOUNT_ENGINE", functionName: "apply_discount()", file: "discount.py" },
  { flag: "INVENTORY_SYNC", functionName: "sync_inventory()", file: "inventory.py" },
] as const;

export const checkoutCalls = ["charge()", "place_order()"] as const;

export const sharedVariables = [
  { name: "payment_token", emphasis: "primary" },
  { name: "total", emphasis: "supporting" },
  { name: "discount", emphasis: "supporting" },
  { name: "items", emphasis: "supporting" },
  { name: "status", emphasis: "supporting" },
] as const;

export const riskPreviewData = {
  statusLabel: "Preview Data",
  firstFlag: "NEW_PAYMENT",
  secondFlag: "NEW_ORDER_FLOW",
  score: 90,
  level: "HIGH",
  evidence: [
    { id: "shared-variable", label: "Shared Variable", value: "payment_token", detail: "Shared state between order creation and payment processing." },
    { id: "shared-call-path", label: "Shared Call Path", value: "checkout()", detail: "Call path identified in the supplied development preview." },
    { id: "dependency-chain", label: "Dependency Chain", value: "place_order() → charge()", detail: "Order creation to payment execution." },
    { id: "runtime-failure", label: "Runtime Failure Path", value: 'RuntimeError("Payment token missing")', detail: "Supplied preview failure path; not a live execution result." },
  ],
  impactSummary: "The preview links shared payment state across order creation and payment execution and supplies a missing-token runtime failure path.",
} as const;

export const featureRelationships = [
  { flag: "NEW_PAYMENT", relatedFunctions: ["charge()"], relatedFiles: ["payment.py"], connectedVariables: ["payment_token"], interactionCandidates: ["NEW_ORDER_FLOW"] },
  { flag: "NEW_ORDER_FLOW", relatedFunctions: ["place_order()"], relatedFiles: ["orders.py"], connectedVariables: ["payment_token"], interactionCandidates: ["NEW_PAYMENT"] },
  { flag: "DISCOUNT_ENGINE", relatedFunctions: ["apply_discount()"], relatedFiles: ["discount.py"], connectedVariables: [], interactionCandidates: [] },
  { flag: "INVENTORY_SYNC", relatedFunctions: ["sync_inventory()"], relatedFiles: ["inventory.py"], connectedVariables: [], interactionCandidates: [] },
] as const;