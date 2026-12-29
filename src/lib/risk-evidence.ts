import type { MultiFlagContext, RiskEvidence } from "@/lib/flaglens-types";

export interface EvidenceDetailRow {
  label: string;
  value: string;
  tone?: "default" | "warning" | "primary";
}

const KNOWN_DETAIL_KEYS = new Set([
  "access_pattern",
  "symbol",
  "database_layer",
  "model",
  "orm_operation",
  "row_level_certainty",
  "transaction_order_guaranteed",
  "caller_guarded",
  "caller_guard_site",
  "relationship",
  "functions",
  "ordered_flags",
  "async_dispatch",
  "execution_order_guaranteed",
  "dispatchers",
  "targets",
  "precedence_kind",
  "suppression_kind",
  "confidence",
  "confidence_limitation",
  "earlier_flag",
  "later_flag",
  "earlier_line",
  "later_line",
  "suppressed_when",
  "earlier_operation",
  "suppressed_operation",
  "shared_targets",
  "why_it_matters",
  "outer_guards",
  "branch_polarity",
  "exception_type",
  "exception_message",
  "interaction_scope",
  "requires_third_flag",
  "condition_logic",
  "required_conditions",
  "additional_required_flags",
  "positive_guards",
  "negative_guards",
  "uncertain_conditions",
  "summary",
]);

function formatFlagRecord(record: Record<string, unknown>): string {
  return Object.entries(record)
    .map(([flag, val]) => `${flag} = ${val ? "True" : "False"}`)
    .join(", ");
}

function formatAccessPattern(pattern: string): string {
  switch (pattern) {
    case "ORM_WRITE_WRITE":
      return "ORM write / write across shared model";
    case "ORM_WRITE_READ":
      return "ORM write paired with conditional ORM read";
    case "ORM_WRITE_READ_UNCONDITIONAL":
      return "ORM write paired with unconditional ORM read";
    case "WRITE_WRITE":
      return "Concurrent/sequential write / write on shared state";
    case "WRITE_READ":
      return "Conditional write paired with read";
    case "WRITE_READ_UNCONDITIONAL":
      return "Flagged write paired with unconditional read";
    case "CONDITIONAL_OMIT -> READ_REQUIRED":
      return "Conditionally skipped assignment followed by required read";
    default:
      return pattern.replace(/_/g, " ");
  }
}

function formatPrecedenceKind(kind: string): string {
  switch (kind) {
    case "if_else":
      return "Mutually exclusive branches (if / else)";
    case "if_elif":
      return "Mutually exclusive branches (if / elif)";
    case "early_return":
      return "Sequential early return short-circuit";
    case "early_raise":
      return "Sequential early raise short-circuit";
    default:
      return kind.replace(/_/g, " ");
  }
}

function formatRelationship(rel: string): string {
  switch (rel) {
    case "async_task_dispatch":
      return "Asynchronous Celery task dispatch";
    case "shared_orchestrator":
      return "Shared caller pipeline (orchestrator)";
    case "direct_overlap":
      return "Shared downstream callee";
    default:
      return rel.replace(/_/g, " ");
  }
}

export function extractEvidenceDetailRows(evidence: RiskEvidence): {
  primaryRows: EvidenceDetailRow[];
  extraEntries: Array<[string, unknown]>;
} {
  const details = evidence.details ?? {};
  const rows: EvidenceDetailRow[] = [];

  const relationship = details["relationship"];
  if (typeof relationship === "string" && relationship) {
    rows.push({
      label: "Relationship",
      value: formatRelationship(relationship),
    });
  }

  const databaseLayer = details["database_layer"];
  const accessPattern = details["access_pattern"];
  if (typeof accessPattern === "string" && accessPattern) {
    rows.push({
      label: databaseLayer === "django_orm" ? "ORM access pattern" : "State access pattern",
      value: formatAccessPattern(accessPattern),
    });
  }

  const model = details["model"];
  const symbol = details["symbol"];
  const sharedResource =
    typeof model === "string" && model
      ? `${model} (${typeof symbol === "string" ? symbol : "Django ORM"})`
      : typeof symbol === "string" && symbol
        ? symbol
        : null;
  if (sharedResource) {
    const ormOp = details["orm_operation"];
    const op = typeof ormOp === "string" && ormOp ? ` · operation: ${ormOp}` : "";
    rows.push({
      label: databaseLayer === "django_orm" ? "Shared ORM model" : "Shared resource",
      value: `${sharedResource}${op}`,
      tone: "primary",
    });
  }

  const rowLevelCertainty = details["row_level_certainty"];
  if (typeof rowLevelCertainty === "string" && rowLevelCertainty) {
    rows.push({
      label: "Row-level certainty",
      value:
        rowLevelCertainty === "unresolved_static"
          ? "Unresolved statically (same model class, not proven same DB rows)"
          : rowLevelCertainty.replace(/_/g, " "),
      tone: "warning",
    });
  }

  const txOrder = details["transaction_order_guaranteed"];
  if (typeof txOrder === "boolean") {
    rows.push({
      label: "Transaction ordering",
      value: txOrder
        ? "Statically ordered"
        : "Not guaranteed statically (runtime request/transaction order unknown)",
      tone: txOrder ? "default" : "warning",
    });
  }

  const precedenceKind = details["precedence_kind"];
  const suppressionKind = details["suppression_kind"];
  if (typeof precedenceKind === "string" && precedenceKind) {
    const exclusive =
      precedenceKind === "if_else" ||
      precedenceKind === "if_elif" ||
      suppressionKind === "mutually_exclusive_branch";
    rows.push({
      label: exclusive ? "Mutually exclusive branches" : "Branch precedence",
      value: formatPrecedenceKind(precedenceKind),
      tone: "primary",
    });
  }

  const suppressedWhen = details["suppressed_when"];
  if (suppressedWhen && typeof suppressedWhen === "object" && !Array.isArray(suppressedWhen)) {
    rows.push({
      label: "Suppressed when",
      value: formatFlagRecord(suppressedWhen as Record<string, unknown>),
    });
  }

  const whyItMatters = details["why_it_matters"];
  if (typeof whyItMatters === "string" && whyItMatters) {
    rows.push({
      label: "Control-flow impact",
      value: whyItMatters,
    });
  }

  if (details["async_dispatch"] === true) {
    const dispatchersRaw = details["dispatchers"];
    const targetsRaw = details["targets"];
    const dispatchers = Array.isArray(dispatchersRaw)
      ? dispatchersRaw.filter((d): d is string => typeof d === "string")
      : [];
    const targets = Array.isArray(targetsRaw)
      ? targetsRaw.filter((t): t is string => typeof t === "string")
      : [];
    const parts = [
      details["execution_order_guaranteed"] === false
        ? "Queued async task dispatch; execution order and cross-process timing are not guaranteed"
        : "Queued async task dispatch",
    ];
    if (dispatchers.length > 0) parts.push(`Dispatchers: ${dispatchers.join(", ")}`);
    if (targets.length > 0) parts.push(`Targets: ${targets.join(", ")}`);
    rows.push({
      label: "Async dispatch limitation",
      value: parts.join(" · "),
      tone: "warning",
    });
  }

  const orderedFlags = details["ordered_flags"];
  if (Array.isArray(orderedFlags) && orderedFlags.length > 0) {
    rows.push({
      label: "Observed call order",
      value: orderedFlags.map(String).join(" → "),
    });
  }

  if (details["caller_guarded"] === true) {
    const callerGuardSite = details["caller_guard_site"];
    const site =
      typeof callerGuardSite === "string" && callerGuardSite
        ? `at ${callerGuardSite}`
        : "via caller branch context";
    rows.push({
      label: "Caller-guarded path",
      value: `Propagated ${site}`,
    });
  }

  const branchPolarity = details["branch_polarity"];
  if (branchPolarity && typeof branchPolarity === "object" && !Array.isArray(branchPolarity)) {
    rows.push({
      label: "Branch polarity",
      value: formatFlagRecord(branchPolarity as Record<string, unknown>),
    });
  }

  const conditionLogic = details["condition_logic"];
  if (typeof conditionLogic === "string" && conditionLogic) {
    rows.push({
      label: "Condition logic",
      value: conditionLogic,
    });
  }

  const confidence = details["confidence"];
  if (typeof confidence === "string" && confidence) {
    rows.push({
      label: "Evidence confidence level",
      value: confidence,
      tone: confidence === "LOW" ? "warning" : "default",
    });
  }

  const confidenceLimitation = details["confidence_limitation"];
  if (typeof confidenceLimitation === "string" && confidenceLimitation) {
    rows.push({
      label: "Confidence limitation",
      value: confidenceLimitation,
      tone: "warning",
    });
  }

  const uncertainConditions = details["uncertain_conditions"];
  if (Array.isArray(uncertainConditions) && uncertainConditions.length > 0) {
    rows.push({
      label: "Uncertain conditions",
      value: uncertainConditions.map(String).join("; "),
      tone: "warning",
    });
  }

  const exceptionType = details["exception_type"];
  if (typeof exceptionType === "string" && exceptionType) {
    const exceptionMessage = details["exception_message"];
    const msg =
      typeof exceptionMessage === "string" && exceptionMessage ? `: ${exceptionMessage}` : "";
    rows.push({
      label: "Exception signal",
      value: `${exceptionType}${msg}`,
    });
  }

  const extraEntries = Object.entries(details).filter(
    ([key, val]) => !KNOWN_DETAIL_KEYS.has(key) && val !== null && val !== undefined,
  );

  return { primaryRows: rows, extraEntries };
}

export function hasMultiFlagContextContent(
  ctx: MultiFlagContext | null | undefined,
  unsupportedCount = 0,
): boolean {
  if (!ctx && unsupportedCount === 0) return false;
  if (!ctx) return unsupportedCount > 0;
  return Boolean(
    ctx.summary ||
    ctx.condition_logic ||
    (ctx.required_conditions && ctx.required_conditions.length > 0) ||
    (ctx.additional_required_flags && Object.keys(ctx.additional_required_flags).length > 0) ||
    (ctx.positive_guards && ctx.positive_guards.length > 0) ||
    (ctx.negative_guards && ctx.negative_guards.length > 0) ||
    (ctx.uncertain_conditions && ctx.uncertain_conditions.length > 0) ||
    unsupportedCount > 0,
  );
}

export function formatRequiredClause(clause: Record<string, boolean>): string {
  return Object.entries(clause)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([flag, val]) => `${flag}=${val ? "True" : "False"}`)
    .join(" AND ");
}
