import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowRight, Check, Circle, ShieldOff } from "lucide-react";

import { useProjectContext } from "@/components/flaglens/project-context";
import { Panel, SectionHeading } from "@/components/flaglens/visuals";
import {
  useAnalysisSummaryQuery,
  useExplanationsQuery,
  useFlagsQuery,
  useGeneratedTestsQuery,
  useGraphQuery,
  useResultsQuery,
  useRisksQuery,
} from "@/hooks/use-flaglens";

interface StageItem {
  id: string;
  label: string;
  detail: string;
  status: "complete" | "pending" | "disabled";
  to: "/" | "/flags" | "/graph" | "/risks" | "/tests" | "/results" | "/explain";
}

export function WorkflowVisualization({ variant }: { variant: "dashboard" | "architecture" }) {
  const compact = variant === "dashboard";
  const { hasSelectedProject, isUploadedProject, selectedProject } = useProjectContext();
  const analysisQuery = useAnalysisSummaryQuery();
  const flagsQuery = useFlagsQuery();
  const graphQuery = useGraphQuery();
  const risksQuery = useRisksQuery();
  const generatedTestsQuery = useGeneratedTestsQuery();
  const resultsQuery = useResultsQuery();
  const explanationsQuery = useExplanationsQuery();

  const flagsData = hasSelectedProject ? flagsQuery.data : null;
  const graphData = hasSelectedProject ? graphQuery.data : null;
  const risksData = hasSelectedProject ? risksQuery.data : null;
  const generatedTestsData = hasSelectedProject ? generatedTestsQuery.data : null;
  const resultsData = hasSelectedProject ? resultsQuery.data : null;
  const explanationsData = hasSelectedProject ? explanationsQuery.data : null;
  const analysisSummary = hasSelectedProject ? analysisQuery.data : null;
  const analysisComplete = Boolean(analysisSummary || (flagsData && graphData && risksData));

  const stages: StageItem[] = [
    {
      id: "analyze",
      label: "Analyze Project",
      detail: !hasSelectedProject
        ? "Select or upload a project first"
        : analysisComplete
          ? `${flagsData?.total ?? analysisSummary?.flags_discovered ?? 0} flags · ${graphData?.nodes.length ?? analysisSummary?.graph.nodes ?? 0} nodes`
          : "Run POST /analyze",
      status: analysisComplete ? "complete" : "pending",
      to: "/",
    },
    {
      id: "discovery",
      label: "Feature Discovery",
      detail: !hasSelectedProject
        ? "Awaiting active project"
        : flagsData
          ? `${flagsData.total} flags discovered`
          : "Awaiting /flags",
      status: flagsData ? "complete" : "pending",
      to: "/flags",
    },
    {
      id: "dependencies",
      label: "Dependency Graph",
      detail: !hasSelectedProject
        ? "Awaiting active project"
        : graphData
          ? `${graphData.nodes.length} nodes · ${graphData.edges.length} edges`
          : "Awaiting /graph",
      status: graphData && graphData.nodes.length > 0 ? "complete" : "pending",
      to: "/graph",
    },
    {
      id: "risks",
      label: "Risk Intelligence",
      detail: !hasSelectedProject
        ? "Awaiting active project"
        : risksData
          ? `${risksData.summary.high} high · ${risksData.summary.medium} med · ${risksData.summary.low} low`
          : "Awaiting /risks",
      status: risksData ? "complete" : "pending",
      to: "/risks",
    },
    {
      id: "tests",
      label: "Test Generation",
      detail: !hasSelectedProject
        ? "Demo workspace only"
        : isUploadedProject
          ? "Disabled in static-analysis mode"
          : generatedTestsData
            ? `${generatedTestsData.total_tests} tests generated`
            : resultsData?.summary
              ? `${resultsData.summary.total} tests prepared`
              : "Run POST /generate-tests",
      status: !hasSelectedProject
        ? "pending"
        : isUploadedProject
          ? "disabled"
          : generatedTestsData || resultsData?.summary
            ? "complete"
            : "pending",
      to: "/tests",
    },
    {
      id: "verification",
      label: "Verification",
      detail: !hasSelectedProject
        ? "Demo workspace only"
        : isUploadedProject
          ? "Not Executed (static only)"
          : resultsData?.summary
            ? `${resultsData.summary.passed} pass · ${resultsData.summary.confirmed_failures} confirmed fail`
            : "Run POST /run-tests",
      status: !hasSelectedProject
        ? "pending"
        : isUploadedProject
          ? "disabled"
          : resultsData?.summary
            ? "complete"
            : "pending",
      to: "/results",
    },
    {
      id: "explanation",
      label: "Explainability",
      detail: !hasSelectedProject
        ? "Awaiting active project"
        : explanationsData
          ? `${explanationsData.total_explanations} explanation(s)`
          : "Awaiting /explanations",
      status: explanationsData ? "complete" : "pending",
      to: "/explain",
    },
  ];

  const completedCount = stages.filter((stage) => stage.status === "complete").length;
  const projectLabel = !hasSelectedProject
    ? "No active workspace"
    : (selectedProject?.project_name ?? "Active project");

  return (
    <Panel className="p-5 sm:p-6">
      <SectionHeading
        title={compact ? "Analysis Pipeline" : "Workflow stages"}
        detail={
          compact
            ? `${completedCount} of ${stages.length} stages active for ${projectLabel}`
            : `Live stage status for ${projectLabel} synced from FastAPI`
        }
      />
      <ol
        className={
          compact ? "grid gap-2 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7" : "mx-auto max-w-3xl"
        }
      >
        {stages.map((stage, index) => {
          const completed = stage.status === "complete";
          const disabled = stage.status === "disabled";
          const StageIcon = completed ? Check : disabled ? ShieldOff : Circle;

          return (
            <li className={compact ? "min-w-0" : "flex flex-col items-center"} key={stage.id}>
              <Link
                to={stage.to}
                className={`flex min-w-0 items-center gap-3 border px-3 py-3 transition-colors hover:border-primary/50 sm:px-4 ${compact ? "h-full" : "w-full gap-4 py-4 sm:px-5"} ${completed ? "border-success/30 bg-success/5" : disabled ? "border-border/60 bg-muted/20" : "border-border bg-background"}`}
              >
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-sm ${completed ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}`}
                >
                  <StageIcon className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium text-foreground">{stage.label}</span>
                  <span className="mt-1 block text-[10px] leading-4 text-muted-foreground">
                    {stage.detail}
                  </span>
                </span>
                <span
                  className={`shrink-0 text-[9px] ${completed ? "text-success" : "text-muted-foreground"}`}
                >
                  {completed ? "Complete" : disabled ? "Static Only" : "Pending"}
                </span>
                {compact ? null : (
                  <ArrowRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
              </Link>
              {!compact && index < stages.length - 1 ? (
                <span className="flex h-7 items-center text-muted-foreground" aria-hidden="true">
                  <ArrowDown className="size-4" />
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
