import type { RiskInteraction, RiskLevel } from "@/lib/flaglens-types";

export const DEFAULT_RISK_PAGE_SIZE = 10;

export type RiskSeverityFilter = "all" | RiskLevel;
export type BooleanFilter = "all" | "yes" | "no";
export type RiskSortOption = "score_desc" | "score_asc" | "flag_asc";

export interface RiskFilterState {
  search: string;
  severity: RiskSeverityFilter;
  testCandidate: BooleanFilter;
  sharedState: BooleanFilter;
  sortBy: RiskSortOption;
}

export const DEFAULT_RISK_FILTERS: RiskFilterState = {
  search: "",
  severity: "all",
  testCandidate: "all",
  sharedState: "all",
  sortBy: "score_desc",
};

export function hasSharedStateEvidence(risk: RiskInteraction): boolean {
  return (
    risk.shared_symbols.length > 0 ||
    risk.score_breakdown.shared_state > 0 ||
    risk.evidence.some((ev) => ev.signal_type === "SHARED_STATE")
  );
}

export function hasActiveRiskFilters(filters: RiskFilterState): boolean {
  return (
    filters.search.trim().length > 0 ||
    filters.severity !== "all" ||
    filters.testCandidate !== "all" ||
    filters.sharedState !== "all" ||
    filters.sortBy !== "score_desc"
  );
}

function matchesSearchQuery(risk: RiskInteraction, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const fields: string[] = [
    risk.pair_id,
    ...risk.flags,
    risk.flags.join(" + "),
    ...risk.shared_symbols,
    ...risk.affected_modules,
    ...risk.affected_functions,
  ];
  for (const ev of risk.evidence) {
    fields.push(ev.file_path, ev.function_name);
    if (ev.symbol) fields.push(ev.symbol);
    const model = ev.details?.["model"];
    if (typeof model === "string") fields.push(model);
  }
  return fields.some((value) => value.toLowerCase().includes(normalizedQuery));
}

export function filterAndSortRisks(
  risks: RiskInteraction[],
  filters: RiskFilterState,
): RiskInteraction[] {
  const normalizedQuery = filters.search.trim().toLowerCase();

  const filtered = risks.filter((risk) => {
    if (!matchesSearchQuery(risk, normalizedQuery)) {
      return false;
    }
    if (filters.severity !== "all" && risk.risk_level !== filters.severity) {
      return false;
    }
    if (filters.testCandidate === "yes" && !risk.should_generate_tests) {
      return false;
    }
    if (filters.testCandidate === "no" && risk.should_generate_tests) {
      return false;
    }
    const sharedPresent = hasSharedStateEvidence(risk);
    if (filters.sharedState === "yes" && !sharedPresent) {
      return false;
    }
    if (filters.sharedState === "no" && sharedPresent) {
      return false;
    }
    return true;
  });

  if (filters.sortBy === "score_desc") {
    return filtered.slice().sort((a, b) => b.risk_score - a.risk_score);
  }
  if (filters.sortBy === "score_asc") {
    return filtered
      .slice()
      .sort((a, b) => a.risk_score - b.risk_score || a.pair_id.localeCompare(b.pair_id));
  }
  return filtered
    .slice()
    .sort(
      (a, b) =>
        a.flags.join(" + ").localeCompare(b.flags.join(" + ")) ||
        a.pair_id.localeCompare(b.pair_id),
    );
}

export function paginateRisks(
  risks: RiskInteraction[],
  page: number,
  pageSize = DEFAULT_RISK_PAGE_SIZE,
): {
  items: RiskInteraction[];
  page: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
} {
  const safeSize = Math.max(1, pageSize);
  const totalItems = risks.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * safeSize;
  const items = risks.slice(startIndex, startIndex + safeSize);
  return {
    items,
    page: safePage,
    totalPages,
    totalItems,
    startIndex,
    endIndex: startIndex + items.length,
  };
}
