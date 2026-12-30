import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Info,
  ListTree,
  Loader2,
  RotateCcw,
  Search,
  ShieldAlert,
} from "lucide-react";

import { AnalysisActionButtons } from "@/components/flaglens/analysis-actions";
import { AppShell } from "@/components/flaglens/app-shell";
import { AsyncJobStatusPanel } from "@/components/flaglens/async-job-panel";
import { useProjectContext } from "@/components/flaglens/project-context";
import {
  AdditionalFlagConditionsSection,
  EvidenceCard,
  SuggestedVerificationSection,
} from "@/components/flaglens/risk-evidence-sections";
import {
  EmptyPanel,
  ErrorPanel,
  LoadingPanel,
  NoProjectSelectedPanel,
} from "@/components/flaglens/state-panels";
import {
  MetricTile,
  PageHeading,
  Panel,
  RiskMeter,
  SectionHeading,
  StatusPill,
} from "@/components/flaglens/visuals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAsyncAnalysisJob } from "@/hooks/use-async-analysis-job";
import {
  useAnalyzeMutation,
  useFlagsQuery,
  useGenerateTestsMutation,
  useRisksQuery,
} from "@/hooks/use-flaglens";
import { riskLevelToPillStatus } from "@/lib/flaglens-api";
import {
  DEFAULT_RISK_FILTERS,
  DEFAULT_RISK_PAGE_SIZE,
  filterAndSortRisks,
  hasActiveRiskFilters,
  paginateRisks,
  type BooleanFilter,
  type RiskFilterState,
  type RiskSeverityFilter,
  type RiskSortOption,
} from "@/lib/risk-filters";

export const Route = createFileRoute("/risks")({
  head: () => ({
    meta: [
      { title: "Risk Intelligence · FlagLens" },
      {
        name: "description",
        content: "Inspect live pairwise feature-flag risk scores and evidence from GET /risks.",
      },
      { property: "og:title", content: "Risk Intelligence · FlagLens" },
      {
        property: "og:description",
        content: "Inspect live pairwise feature-flag risk scores and evidence from GET /risks.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RiskAnalysisPage,
});

function RiskAnalysisPage() {
  const navigate = useNavigate();
  const {
    selectedProjectId,
    selectedProject,
    hasSelectedProject,
    isSampleProject,
    isUploadedProject,
    selectSampleProject,
  } = useProjectContext();
  const risksQuery = useRisksQuery();
  const flagsQuery = useFlagsQuery();
  const analyzeMutation = useAnalyzeMutation();
  const asyncJob = useAsyncAnalysisJob();
  const generateTestsMutation = useGenerateTestsMutation();
  const [selectedPairId, setSelectedPairId] = useState<string | null>(null);
  const [filters, setFilters] = useState<RiskFilterState>(DEFAULT_RISK_FILTERS);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setSelectedPairId(null);
    setFilters(DEFAULT_RISK_FILTERS);
    setPage(1);
  }, [selectedProjectId]);

  const risksData = hasSelectedProject ? risksQuery.data : null;
  const flagsData =
    hasSelectedProject &&
    flagsQuery.data &&
    (!flagsQuery.data.project_id || flagsQuery.data.project_id === selectedProjectId)
      ? flagsQuery.data
      : null;
  const risks = useMemo(() => risksData?.risks ?? [], [risksData?.risks]);
  const filteredAndSortedRisks = useMemo(
    () => filterAndSortRisks(risks, filters),
    [risks, filters],
  );
  const paged = useMemo(
    () => paginateRisks(filteredAndSortedRisks, page, DEFAULT_RISK_PAGE_SIZE),
    [filteredAndSortedRisks, page],
  );
  const selectedRisk =
    (selectedPairId ? paged.items.find((item) => item.pair_id === selectedPairId) : null) ??
    paged.items[0] ??
    null;
  const filtersActive = hasActiveRiskFilters(filters);

  const updateFilters = (patch: Partial<RiskFilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const resetAllFilters = () => {
    setFilters(DEFAULT_RISK_FILTERS);
    setPage(1);
  };
  const selectedUnsupportedPatterns = selectedRisk
    ? (flagsData?.unsupported_patterns ?? []).filter(
        (item) =>
          selectedRisk.affected_modules.length === 0 ||
          selectedRisk.affected_modules.includes(item.file_name),
      )
    : [];

  const warnings = risksData?.warnings ?? [];
  const limitations = risksData?.limitations ?? [];

  const handleGenerateTests = () => {
    if (!isSampleProject) return;
    generateTestsMutation.mutate(undefined, {
      onSuccess: () => {
        void navigate({ to: "/tests" });
      },
    });
  };

  return (
    <AppShell>
      <PageHeading
        eyebrow={`Stage 3 / risk intelligence · ${selectedProject?.project_name ?? selectedProjectId ?? "No project selected"}`}
        title="Risk Intelligence"
        description="Pairwise feature-flag interaction heuristic scores, shared-state signals, and supporting source evidence from GET /risks."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AnalysisActionButtons
              selectedProjectId={selectedProjectId}
              analyzeMutation={analyzeMutation}
              asyncJob={asyncJob}
            />
            {isSampleProject ? (
              <Button
                type="button"
                size="sm"
                onClick={handleGenerateTests}
                disabled={generateTestsMutation.isPending || risks.length === 0}
              >
                {generateTestsMutation.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <ArrowRight />
                )}
                {generateTestsMutation.isPending ? "Generating Tests..." : "Generate Tests"}
              </Button>
            ) : isUploadedProject ? (
              <Button asChild size="sm" variant="outline">
                <Link to="/explain">
                  View Explanations <ArrowRight />
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      {hasSelectedProject ? (
        <AsyncJobStatusPanel
          controller={asyncJob}
          projectName={selectedProject?.project_name ?? selectedProjectId ?? "No project selected"}
          onRetry={() => {
            if (selectedProjectId) {
              void asyncJob.startAsyncAnalysis(selectedProjectId);
            }
          }}
        />
      ) : null}

      {analyzeMutation.isError && hasSelectedProject ? (
        <div className="mb-4">
          <ErrorPanel
            title="Project analysis failed"
            error={analyzeMutation.error}
            onRetry={() => {
              if (selectedProjectId) {
                analyzeMutation.mutate({ projectId: selectedProjectId });
              }
            }}
            isRetrying={analyzeMutation.isPending}
          />
        </div>
      ) : null}

      {generateTestsMutation.isError && isSampleProject ? (
        <div className="mb-4">
          <ErrorPanel
            title="Test generation failed"
            error={generateTestsMutation.error}
            onRetry={handleGenerateTests}
            isRetrying={generateTestsMutation.isPending}
          />
        </div>
      ) : null}

      {!hasSelectedProject ? (
        <NoProjectSelectedPanel showWorkspaceLink onLoadSample={selectSampleProject} />
      ) : risksQuery.isLoading ? (
        <LoadingPanel title="Loading live risk intelligence from GET /risks..." rows={5} />
      ) : risksQuery.isError ? (
        <ErrorPanel
          title="Unable to load risk intelligence"
          error={risksQuery.error}
          onRetry={() => void risksQuery.refetch()}
          isRetrying={risksQuery.isFetching}
        />
      ) : !risksData ? (
        <EmptyPanel
          title="Project not analyzed yet"
          description="Run Analyze Project or Analyze Async to evaluate pairwise feature-flag interactions."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <AnalysisActionButtons
                selectedProjectId={selectedProjectId}
                analyzeMutation={analyzeMutation}
                asyncJob={asyncJob}
                syncVariant="default"
              />
            </div>
          }
        />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            <MetricTile
              label="Pairs analyzed"
              value={risksData.total_pairs_analyzed}
              detail={`${risksData.total_flags} flags evaluated`}
              icon={ListTree}
              tone="primary"
            />
            <MetricTile
              label="High risk pairs"
              value={risksData.summary.high}
              detail="Strong static conflict signals"
              icon={ShieldAlert}
              tone={risksData.summary.high > 0 ? "danger" : "success"}
            />
            <MetricTile
              label="Medium risk pairs"
              value={risksData.summary.medium}
              detail="Moderate coupling signals"
              icon={ListTree}
              tone="warning"
            />
            <MetricTile
              label="Low risk pairs"
              value={risksData.summary.low}
              detail="Low static score (not proven safe)"
              icon={ListTree}
              tone="success"
            />
          </div>

          {warnings.length > 0 ? (
            <Panel className="mb-4 border-warning/35 bg-warning/5 p-4">
              <div className="flex items-start gap-2.5 text-xs">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">Analysis warnings</p>
                  {warnings.map((w, idx) => (
                    <p key={idx} className="text-muted-foreground">
                      {w}
                    </p>
                  ))}
                </div>
              </div>
            </Panel>
          ) : null}

          {risks.length === 0 ? (
            <EmptyPanel
              tone="warning"
              title="No feature-flag pairs to evaluate"
              description={`Discovered ${risksData.total_flags} supported feature flag(s). At least two distinct flags are required for pairwise interaction risk scoring.`}
            />
          ) : (
            <>
              <Panel className="overflow-hidden">
                <div className="space-y-3 border-b border-border p-4 sm:p-5">
                  <SectionHeading
                    title="Flag-pair risk ranking"
                    detail="Select any flag pair to inspect score breakdown and source evidence"
                    action={
                      <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                        <ListTree className="size-3.5" />
                        {filteredAndSortedRisks.length} of {risksData.total_pairs_analyzed} pairs ·
                        Static heuristic ranking
                      </span>
                    }
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[220px] flex-1">
                      <Search
                        className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        type="search"
                        value={filters.search}
                        onChange={(e) => updateFilters({ search: e.target.value })}
                        placeholder="Search flag, pair ID, shared symbol, file, or function..."
                        aria-label="Search risk pairs"
                        className="h-8 pl-8 text-xs"
                      />
                    </div>

                    <select
                      aria-label="Filter by severity"
                      value={filters.severity}
                      onChange={(e) =>
                        updateFilters({ severity: e.target.value as RiskSeverityFilter })
                      }
                      className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
                    >
                      <option value="all">All severities</option>
                      <option value="HIGH">HIGH</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="LOW">LOW</option>
                    </select>

                    <select
                      aria-label="Filter by test candidate"
                      value={filters.testCandidate}
                      onChange={(e) =>
                        updateFilters({ testCandidate: e.target.value as BooleanFilter })
                      }
                      className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
                    >
                      <option value="all">All candidates</option>
                      <option value="yes">Test candidate: Yes</option>
                      <option value="no">Test candidate: No</option>
                    </select>

                    <select
                      aria-label="Filter by shared state"
                      value={filters.sharedState}
                      onChange={(e) =>
                        updateFilters({ sharedState: e.target.value as BooleanFilter })
                      }
                      className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
                    >
                      <option value="all">All shared state</option>
                      <option value="yes">Shared state: Yes</option>
                      <option value="no">Shared state: No</option>
                    </select>

                    <select
                      aria-label="Sort risk pairs"
                      value={filters.sortBy}
                      onChange={(e) => updateFilters({ sortBy: e.target.value as RiskSortOption })}
                      className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
                    >
                      <option value="score_desc">Sort: Score (high → low)</option>
                      <option value="score_asc">Sort: Score (low → high)</option>
                      <option value="flag_asc">Sort: Flag name (A → Z)</option>
                    </select>

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2.5 text-xs"
                      onClick={resetAllFilters}
                      disabled={!filtersActive}
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Reset filters
                    </Button>
                  </div>
                </div>

                {paged.items.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <p className="text-xs font-medium text-foreground">
                      No risk pairs match the current search or filter criteria.
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Adjust search terms or clear filters to view all {risks.length} evaluated
                      pair(s).
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="mt-3"
                      onClick={resetAllFilters}
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Reset filters
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[740px] text-left">
                        <thead className="bg-muted/30 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                          <tr>
                            <th className="px-5 py-3 font-medium">Flag Pair</th>
                            <th className="px-5 py-3 font-medium">Risk Score</th>
                            <th className="px-5 py-3 font-medium">Risk Level</th>
                            <th className="px-5 py-3 font-medium">Shared Symbols</th>
                            <th className="px-5 py-3 font-medium">Evidence</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {paged.items.map((risk, rowIndex) => {
                            const isSelected = selectedRisk?.pair_id === risk.pair_id;
                            return (
                              <tr
                                key={risk.pair_id}
                                tabIndex={0}
                                aria-selected={isSelected}
                                onClick={() => setSelectedPairId(risk.pair_id)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setSelectedPairId(risk.pair_id);
                                  } else if (
                                    e.key === "ArrowDown" &&
                                    rowIndex + 1 < paged.items.length
                                  ) {
                                    e.preventDefault();
                                    const nextRow = paged.items[rowIndex + 1];
                                    if (nextRow) setSelectedPairId(nextRow.pair_id);
                                    (
                                      e.currentTarget.nextElementSibling as HTMLElement | null
                                    )?.focus();
                                  } else if (e.key === "ArrowUp" && rowIndex > 0) {
                                    e.preventDefault();
                                    const prevRow = paged.items[rowIndex - 1];
                                    if (prevRow) setSelectedPairId(prevRow.pair_id);
                                    (
                                      e.currentTarget.previousElementSibling as HTMLElement | null
                                    )?.focus();
                                  }
                                }}
                                className={`cursor-pointer transition-colors hover:bg-accent/40 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary ${
                                  isSelected ? "bg-primary/10" : ""
                                }`}
                              >
                                <td className="px-5 py-4">
                                  <code className="font-mono text-xs font-semibold text-foreground">
                                    {risk.flags.join(" + ")}
                                  </code>
                                  <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                                    {risk.affected_modules.join(", ")}
                                  </p>
                                </td>
                                <td className="px-5 py-4">
                                  <RiskMeter score={risk.risk_score} compact />
                                </td>
                                <td className="px-5 py-4">
                                  <StatusPill status={riskLevelToPillStatus(risk.risk_level)} />
                                </td>
                                <td className="px-5 py-4">
                                  {risk.shared_symbols.length > 0 ? (
                                    <div className="flex flex-wrap gap-1">
                                      {risk.shared_symbols.map((symbol) => (
                                        <Badge
                                          key={symbol}
                                          variant="outline"
                                          className="font-mono text-[10px]"
                                        >
                                          {symbol}
                                        </Badge>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-muted-foreground">None</span>
                                  )}
                                </td>
                                <td className="px-5 py-4 text-xs text-muted-foreground">
                                  <span className="font-medium text-foreground">
                                    {risk.evidence.length} signal
                                    {risk.evidence.length === 1 ? "" : "s"}
                                  </span>
                                  {risk.reachable_exceptions[0] ? (
                                    <p className="mt-1 font-mono text-[10px] text-danger">
                                      {risk.reachable_exceptions[0]}
                                    </p>
                                  ) : null}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3 text-[11px] text-muted-foreground">
                      <span>
                        Showing {paged.startIndex + 1}–{paged.endIndex} of {paged.totalItems}{" "}
                        matching pair(s)
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-[11px]"
                          disabled={paged.page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                        >
                          <ChevronLeft className="size-3.5" aria-hidden="true" />
                          Previous
                        </Button>
                        <span className="font-mono text-[11px] text-foreground">
                          Page {paged.page} of {paged.totalPages}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-[11px]"
                          disabled={paged.page >= paged.totalPages}
                          onClick={() => setPage((p) => Math.min(paged.totalPages, p + 1))}
                        >
                          Next
                          <ChevronRight className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </Panel>

              {selectedRisk ? (
                <Panel className="mt-4 p-5 sm:p-6">
                  <SectionHeading
                    title={`Evidence breakdown · ${selectedRisk.flags.join(" + ")}`}
                    detail={`Score ${selectedRisk.risk_score}/100 · ${selectedRisk.risk_level} risk · Modules: ${selectedRisk.affected_modules.join(", ")}`}
                    action={<StatusPill status={riskLevelToPillStatus(selectedRisk.risk_level)} />}
                  />

                  <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      {
                        label: "Shared function",
                        value: selectedRisk.score_breakdown.shared_function,
                      },
                      { label: "Shared state", value: selectedRisk.score_breakdown.shared_state },
                      {
                        label: "Conditional path",
                        value: selectedRisk.score_breakdown.conditional_path,
                      },
                      {
                        label: "Exception path",
                        value: selectedRisk.score_breakdown.exception_path,
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="border border-border bg-background px-3 py-2.5"
                      >
                        <p className="text-[10px] text-muted-foreground">{item.label}</p>
                        <p className="mt-1 font-mono text-sm font-semibold text-foreground">
                          +{item.value} pts
                        </p>
                      </div>
                    ))}
                  </div>

                  {selectedRisk.evidence.length > 0 ? (
                    <div className="space-y-3">
                      {selectedRisk.evidence.map((ev) => (
                        <EvidenceCard key={ev.evidence_id} ev={ev} />
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No structural coupling, shared state, or guarded exception evidence was found
                      between these two flags.
                    </p>
                  )}

                  <AdditionalFlagConditionsSection
                    multiFlagContext={selectedRisk.multi_flag_context}
                    unsupportedPatterns={selectedUnsupportedPatterns}
                  />

                  {flagsQuery.isLoading && !flagsData ? (
                    <p
                      role="status"
                      className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground"
                    >
                      <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                      <span>Loading optional flag metadata for unsupported static patterns...</span>
                    </p>
                  ) : flagsQuery.isError ? (
                    <div
                      role="status"
                      className="mt-3 flex items-start gap-2 border border-warning/35 bg-warning/5 px-3 py-2 text-[11px] text-muted-foreground"
                    >
                      <AlertTriangle
                        className="mt-0.5 size-3.5 shrink-0 text-warning"
                        aria-hidden="true"
                      />
                      <span>
                        Optional flag metadata unavailable (GET /flags failed). Risk findings remain
                        visible, and unsupported static patterns could not be loaded.
                      </span>
                    </div>
                  ) : null}

                  <SuggestedVerificationSection
                    focus={selectedRisk.recommended_test_focus}
                    isUploadedProject={isUploadedProject}
                  />
                </Panel>
              ) : null}
            </>
          )}

          {limitations.length > 0 ? (
            <Panel className="mt-4 border-border bg-muted/20 p-4 sm:p-5">
              <div className="flex items-start gap-2.5 text-xs">
                <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-foreground">
                    Heuristic Scoring & Static Analysis Limitations
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-muted-foreground">
                    {limitations.map((lim, idx) => (
                      <li key={idx}>{lim}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </Panel>
          ) : null}
        </>
      )}
    </AppShell>
  );
}
