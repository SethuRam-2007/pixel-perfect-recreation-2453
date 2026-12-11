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
  { id: "sample", label: "Sample application", status: "complete" },
  { id: "discovery", label: "Feature discovery", status: "complete" },
  { id: "dependencies", label: "Dependency analysis", status: "complete" },
  { id: "risks", label: "Risk detection", status: "pending" },
  { id: "tests", label: "Test generation", status: "pending" },
  { id: "verification", label: "Verification", status: "pending" },
  { id: "explanation", label: "Explanation", status: "pending" },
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