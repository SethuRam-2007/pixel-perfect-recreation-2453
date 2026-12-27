import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpenCheck,
  FileCode2,
  Loader2,
  Play,
  ShieldOff,
  Sparkles,
} from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { useProjectContext } from "@/components/flaglens/project-context";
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
  SectionHeading,
  StatusPill,
} from "@/components/flaglens/visuals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useGeneratedTestsQuery,
  useGenerateTestsMutation,
  useResultsQuery,
  useRisksQuery,
  useRunTestsMutation,
} from "@/hooks/use-flaglens";

export const Route = createFileRoute("/tests")({
  head: () => ({
    meta: [
      { title: "Test generation · FlagLens" },
      {
        name: "description",
        content:
          "Generate targeted interaction and baseline pytest suites for the trusted sample app.",
      },
      { property: "og:title", content: "Test generation · FlagLens" },
      {
        property: "og:description",
        content:
          "Generate targeted interaction and baseline pytest suites for the trusted sample app.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TestGenerationPage,
});

function TestGenerationPage() {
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
  const generatedTestsQuery = useGeneratedTestsQuery();
  const resultsQuery = useResultsQuery();
  const generateTestsMutation = useGenerateTestsMutation();
  const runTestsMutation = useRunTestsMutation();

  const generated = isSampleProject ? generatedTestsQuery.data : null;
  const risks = hasSelectedProject ? risksQuery.data : null;

  const handleRunTests = () => {
    if (!isSampleProject) return;
    runTestsMutation.mutate(undefined, {
      onSuccess: () => {
        void navigate({ to: "/results" });
      },
    });
  };

  if (!hasSelectedProject) {
    return (
      <AppShell>
        <PageHeading
          eyebrow="Stage 4 / test generation · No project selected"
          title="Test generation"
          description="Targeted pytest generation is available only when the trusted bundled sample demonstration is explicitly selected."
        />
        <NoProjectSelectedPanel showWorkspaceLink onLoadSample={selectSampleProject} />
      </AppShell>
    );
  }

  if (isUploadedProject) {
    const staticDone = selectedProject?.static_analysis_status === "Completed" || Boolean(risks);
    return (
      <AppShell>
        <PageHeading
          eyebrow={`Stage 4 / test generation · ${selectedProject?.project_name ?? selectedProjectId}`}
          title="Test generation"
          description="Runtime test generation and execution are restricted to the trusted bundled sample application."
          actions={
            <Button asChild size="sm" variant="outline">
              <Link to="/explain">
                View Static Explanations <ArrowRight />
              </Link>
            </Button>
          }
        />

        <Panel className="mb-4 border-primary/30 bg-primary/5 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-primary/15 text-primary">
              <ShieldOff className="size-5" aria-hidden="true" />
            </span>
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-foreground">
                Runtime Testing Unavailable in Static-Analysis Mode
              </h2>
              <div className="flex flex-wrap gap-3 font-mono text-xs">
                <span className="text-success">
                  Static Analysis: {staticDone ? "Completed" : "Pending"}
                </span>
                <span className="text-muted-foreground">·</span>
                <span className="text-warning">Runtime Verification: Not Executed</span>
              </div>
              <p className="max-w-2xl text-xs leading-5 text-muted-foreground">
                Uploaded Python projects are never imported or executed. FlagLens does not fabricate
                runtime entry points, test fixtures, or execution outcomes for uploaded projects.
                Runtime verification requires a trusted execution environment and
                application-specific test configuration.
              </p>
            </div>
          </div>
        </Panel>

        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link to="/risks">
              Inspect Static Risk Evidence <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/results">
              View Verification Status <ArrowRight />
            </Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeading
        eyebrow="Stage 4 / test generation · Sample E-Commerce App"
        title="Test generation"
        description="Generate targeted pytest suites for high-risk interaction pairs and baseline single-flag coverage via POST /generate-tests."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => generateTestsMutation.mutate()}
              disabled={generateTestsMutation.isPending}
            >
              {generateTestsMutation.isPending ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Sparkles />
              )}
              {generateTestsMutation.isPending
                ? "Generating..."
                : generated
                  ? "Regenerate Tests"
                  : "Generate Tests"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRunTests}
              disabled={runTestsMutation.isPending || (!generated && !resultsQuery.data?.summary)}
            >
              {runTestsMutation.isPending ? <Loader2 className="animate-spin" /> : <Play />}
              {runTestsMutation.isPending ? "Executing..." : "Execute Tests"}
            </Button>
          </div>
        }
      />

      {generateTestsMutation.isError ? (
        <div className="mb-4">
          <ErrorPanel
            title="Test generation failed"
            error={generateTestsMutation.error}
            onRetry={() => generateTestsMutation.mutate()}
            isRetrying={generateTestsMutation.isPending}
          />
        </div>
      ) : null}

      {runTestsMutation.isError ? (
        <div className="mb-4">
          <ErrorPanel
            title="Test execution failed"
            error={runTestsMutation.error}
            onRetry={handleRunTests}
            isRetrying={runTestsMutation.isPending}
          />
        </div>
      ) : null}

      {generateTestsMutation.isPending ? (
        <LoadingPanel
          title="Generating targeted pytest cases via POST /generate-tests..."
          rows={5}
        />
      ) : !generated ? (
        <EmptyPanel
          title="No tests generated in this session yet"
          description={
            risks
              ? `${risks.summary.high} high-risk interaction(s) and ${risks.total_flags} baseline flags are ready for test generation.`
              : "Click Generate Tests to invoke POST /generate-tests on the FlagLens backend."
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => generateTestsMutation.mutate()}
                disabled={generateTestsMutation.isPending}
              >
                <Sparkles />
                Generate Tests
              </Button>
              {resultsQuery.data?.summary ? (
                <Button asChild size="sm" variant="outline">
                  <Link to="/results">
                    View Last Results <ArrowRight />
                  </Link>
                </Button>
              ) : null}
            </div>
          }
        />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            <MetricTile
              label="Total tests generated"
              value={generated.total_tests}
              detail={`Written to ${generated.output_dir}/`}
              icon={BookOpenCheck}
              tone="primary"
            />
            <MetricTile
              label="High-risk interaction tests"
              value={generated.high_risk_tests}
              detail="Targeted multi-flag combinations"
              icon={BookOpenCheck}
              tone={generated.high_risk_tests > 0 ? "danger" : "success"}
            />
            <MetricTile
              label="Baseline single-flag tests"
              value={generated.baseline_tests_count}
              detail="Isolated flag sanity checks"
              icon={BookOpenCheck}
              tone="success"
            />
            <MetricTile
              label="Source risks"
              value={generated.generated_at ? "Synced" : "Ready"}
              detail={generated.source_risks}
              icon={FileCode2}
              tone="primary"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel className="overflow-hidden">
              <div className="border-b border-border p-4 sm:p-5">
                <SectionHeading
                  title="Interaction tests"
                  detail={`${generated.interaction_tests.length} high-risk pairwise test(s)`}
                />
              </div>
              <div className="divide-y divide-border">
                {generated.interaction_tests.length > 0 ? (
                  generated.interaction_tests.map((test) => (
                    <div key={test.test_name} className="space-y-2 p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <code className="font-mono text-xs font-semibold text-foreground">
                          {test.test_name}
                        </code>
                        <div className="flex items-center gap-2">
                          <StatusPill status="High risk" />
                          {test.risk_score !== null ? (
                            <Badge variant="outline" className="font-mono text-[10px]">
                              Score {test.risk_score}
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                      <p className="font-mono text-[11px] text-primary">
                        Flags: {test.flags.join(" + ")}
                      </p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        File: {test.test_file} · Entry: {test.entry_point}
                      </p>
                      {test.expected_exception ? (
                        <p className="font-mono text-[10px] text-danger">
                          Expected failure signal: {test.expected_exception}
                        </p>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <p className="p-5 text-xs text-muted-foreground">
                    No interaction tests generated.
                  </p>
                )}
              </div>
            </Panel>

            <Panel className="overflow-hidden">
              <div className="border-b border-border p-4 sm:p-5">
                <SectionHeading
                  title="Baseline tests"
                  detail={`${generated.baseline_tests.length} single-flag baseline test(s)`}
                />
              </div>
              <div className="divide-y divide-border">
                {generated.baseline_tests.map((test) => (
                  <div key={test.test_name} className="space-y-1.5 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <code className="font-mono text-xs font-semibold text-foreground">
                        {test.test_name}
                      </code>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        BASELINE
                      </Badge>
                    </div>
                    <p className="font-mono text-[11px] text-primary">
                      Flag: {test.flags.join(", ")}
                    </p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      File: {test.test_file} · Entry: {test.entry_point}
                    </p>
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-[11px] text-muted-foreground">
            <span>{generated.total_tests} generated pytest files ready for execution</span>
            <Button
              type="button"
              size="sm"
              onClick={handleRunTests}
              disabled={runTestsMutation.isPending}
            >
              {runTestsMutation.isPending ? <Loader2 className="animate-spin" /> : <Play />}
              Execute Tests & View Verification <ArrowRight />
            </Button>
          </div>
        </>
      )}
    </AppShell>
  );
}
