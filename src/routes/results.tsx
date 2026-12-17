import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Play,
  Sparkles,
  Terminal,
} from "lucide-react";

import { AppShell } from "@/components/flaglens/app-shell";
import { EmptyPanel, ErrorPanel, LoadingPanel } from "@/components/flaglens/state-panels";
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
  useGenerateTestsMutation,
  useResultsQuery,
  useRunTestsMutation,
} from "@/hooks/use-flaglens";
import { ApiError } from "@/lib/flaglens-api";
import type { VerificationResultItem } from "@/lib/flaglens-types";

export const Route = createFileRoute("/results")({
  head: () => ({
    meta: [
      { title: "Verification · FlagLens" },
      {
        name: "description",
        content:
          "Execute generated tests via POST /run-tests and inspect live verification results from GET /results.",
      },
      { property: "og:title", content: "Verification · FlagLens" },
      {
        property: "og:description",
        content:
          "Execute generated tests via POST /run-tests and inspect live verification results from GET /results.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: VerificationResultsPage,
});

function formatVerificationLabel(status: VerificationResultItem["verification_status"]): string {
  switch (status) {
    case "CONFIRMED_FAILURE":
      return "Confirmed interaction failure";
    case "BASELINE_PASS":
      return "Baseline passed";
    case "UNEXPECTED_FAILURE":
      return "Unexpected failure";
    case "NO_FAILURE":
      return "No failure reproduced";
    default:
      return status;
  }
}

function VerificationResultsPage() {
  const resultsQuery = useResultsQuery();
  const runTestsMutation = useRunTestsMutation();
  const generateTestsMutation = useGenerateTestsMutation();
  const [selectedTestName, setSelectedTestName] = useState<string | null>(null);

  const report = resultsQuery.data;
  const results = report?.results ?? [];

  const defaultSelected =
    results.find((item) => item.verification_status === "CONFIRMED_FAILURE") ?? results[0] ?? null;
  const selectedResult =
    results.find((item) => item.test_name === selectedTestName) ?? defaultSelected;

  const confirmedFailure = results.find(
    (item) => item.verification_status === "CONFIRMED_FAILURE",
  );

  const handleGenerateAndRun = () => {
    generateTestsMutation.mutate(undefined, {
      onSuccess: () => {
        runTestsMutation.mutate();
      },
    });
  };

  const needsGenerationFirst =
    runTestsMutation.error instanceof ApiError && runTestsMutation.error.status === 400;

  return (
    <AppShell>
      <PageHeading
        eyebrow="Stage 5 / verification"
        title="Verification"
        description="Execute generated pytest suites via POST /run-tests and inspect observed application failures versus pytest assertion results from GET /results."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => runTestsMutation.mutate()}
              disabled={runTestsMutation.isPending || generateTestsMutation.isPending}
            >
              {runTestsMutation.isPending ? <Loader2 className="animate-spin" /> : <Play />}
              {runTestsMutation.isPending ? "Running Tests..." : "Execute Tests"}
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/explain">
                View Explanations <ArrowRight />
              </Link>
            </Button>
          </div>
        }
      />

      {runTestsMutation.isError ? (
        <div className="mb-4">
          <ErrorPanel
            title="Test execution could not complete"
            error={runTestsMutation.error}
            onRetry={() => runTestsMutation.mutate()}
            isRetrying={runTestsMutation.isPending}
            action={
              needsGenerationFirst ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleGenerateAndRun}
                  disabled={generateTestsMutation.isPending || runTestsMutation.isPending}
                >
                  <Sparkles />
                  Generate & Run Tests
                </Button>
              ) : null
            }
          />
        </div>
      ) : null}

      {resultsQuery.isLoading || runTestsMutation.isPending ? (
        <LoadingPanel title="Running / loading verification results..." rows={5} />
      ) : resultsQuery.isError ? (
        <ErrorPanel
          title="Unable to load verification results"
          error={resultsQuery.error}
          onRetry={() => void resultsQuery.refetch()}
          isRetrying={resultsQuery.isFetching}
        />
      ) : !report || results.length === 0 ? (
        <EmptyPanel
          tone="warning"
          title="Verification Not Run Yet"
          description="No test execution results were found on the backend (GET /results returned 404). Generate tests and execute them to verify flag interactions."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleGenerateAndRun}
                disabled={generateTestsMutation.isPending || runTestsMutation.isPending}
              >
                <Sparkles />
                Generate & Execute Tests
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/tests">Go to Test Generation</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            <MetricTile
              label="Total tests executed"
              value={report.summary.total}
              detail={`Executed ${report.executed_at}`}
              icon={Terminal}
              tone="primary"
            />
            <MetricTile
              label="Baseline tests passed"
              value={report.summary.passed}
              detail="Application succeeded cleanly"
              icon={CheckCircle2}
              tone="success"
            />
            <MetricTile
              label="Application failures"
              value={report.summary.failed}
              detail="Runtime exception reproduced"
              icon={AlertTriangle}
              tone={report.summary.failed > 0 ? "danger" : "success"}
            />
            <MetricTile
              label="Confirmed interaction failures"
              value={report.summary.confirmed_failures}
              detail="Predicted risk confirmed at runtime"
              icon={AlertTriangle}
              tone={report.summary.confirmed_failures > 0 ? "danger" : "success"}
            />
          </div>

          {confirmedFailure ? (
            <Panel className="mb-4 border-danger/35 bg-danger/5 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-danger/15 text-danger">
                  <AlertTriangle className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-xs font-semibold text-foreground">
                    Confirmed Application Failure vs Pytest Assertion
                  </h2>
                  <div className="mt-1 text-xs leading-5 text-muted-foreground">
                    For{" "}
                    <code className="font-mono font-semibold text-foreground">
                      {confirmedFailure.flags.join(" + ")}
                    </code>
                    , the generated pytest test reported{" "}
                    <Badge variant="outline" className="mx-1 font-mono text-[10px]">
                      pytest: {confirmedFailure.pytest_status}
                    </Badge>{" "}
                    because its assertion expected and caught{" "}
                    <code className="font-mono text-danger">
                      {confirmedFailure.exception_type}: {confirmedFailure.exception_message}
                    </code>
                    . This confirms an actual application failure (
                    <code className="font-mono font-semibold text-danger">
                      app status: {confirmedFailure.status}
                    </code>
                    ,{" "}
                    <code className="font-mono text-foreground">
                      {confirmedFailure.verification_status}
                    </code>
                    ).
                  </div>
                </div>
              </div>
            </Panel>
          ) : null}

          <Panel className="mb-4 overflow-hidden">
            <div className="border-b border-border p-4 sm:p-5">
              <SectionHeading
                title="Verification results"
                detail="Distinguishing raw pytest assertion status from observed application behavior"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left">
                <thead className="bg-muted/30 text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-medium">Test & Flags</th>
                    <th className="px-5 py-3 font-medium">Kind</th>
                    <th className="px-5 py-3 font-medium">App Behavior</th>
                    <th className="px-5 py-3 font-medium">Pytest Assertion</th>
                    <th className="px-5 py-3 font-medium">Verification</th>
                    <th className="px-5 py-3 font-medium">Observed Exception</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {results.map((item) => {
                    const isSelected = selectedResult?.test_name === item.test_name;
                    return (
                      <tr
                        key={item.test_name}
                        onClick={() => setSelectedTestName(item.test_name)}
                        className={`cursor-pointer transition-colors hover:bg-accent/40 ${
                          isSelected ? "bg-primary/10" : ""
                        }`}
                      >
                        <td className="px-5 py-4">
                          <code className="block font-mono text-xs font-semibold text-foreground">
                            {item.test_name}
                          </code>
                          <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                            {item.flags.join(" + ")} · {item.entry_point}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <Badge variant="outline" className="font-mono text-[10px] uppercase">
                            {item.kind}
                          </Badge>
                        </td>
                        <td className="px-5 py-4">
                          <StatusPill status={item.status === "FAIL" ? "FAILED" : "PASS"} />
                        </td>
                        <td className="px-5 py-4">
                          <Badge
                            variant="outline"
                            className="border-primary/30 bg-primary/10 font-mono text-[10px] text-primary"
                          >
                            pytest: {item.pytest_status}
                          </Badge>
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`font-mono text-[11px] font-semibold ${
                              item.verification_status === "CONFIRMED_FAILURE"
                                ? "text-danger"
                                : "text-success"
                            }`}
                          >
                            {item.verification_status}
                          </span>
                          <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {formatVerificationLabel(item.verification_status)}
                          </p>
                        </td>
                        <td className="px-5 py-4 font-mono text-[11px]">
                          {item.exception_type ? (
                            <span className="text-danger">
                              {item.exception_type}: {item.exception_message}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">
                              None ({(item.duration * 1000).toFixed(2)} ms)
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>

          {selectedResult ? (
            <Panel className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5">
                <SectionHeading
                  title={`Console output · ${selectedResult.test_name}`}
                  detail={`${selectedResult.test_file} · ${selectedResult.verification_status}`}
                />
                <Terminal className="size-4 text-muted-foreground" />
              </div>
              <div className="bg-background p-4 font-mono text-[11px] leading-6 sm:p-5">
                <p className="text-muted-foreground">
                  Flags: <span className="text-foreground">{selectedResult.flags.join(", ")}</span>{" "}
                  | App Status:{" "}
                  <span
                    className={
                      selectedResult.status === "FAIL" ? "text-danger" : "text-success"
                    }
                  >
                    {selectedResult.status}
                  </span>{" "}
                  | Pytest Assertion:{" "}
                  <span className="text-primary">{selectedResult.pytest_status}</span> | Duration:{" "}
                  {(selectedResult.duration * 1000).toFixed(2)} ms
                </p>
                {selectedResult.traceback ? (
                  <pre className="mt-3 overflow-x-auto whitespace-pre-wrap border border-danger/30 bg-danger/5 p-3 text-danger">
                    {selectedResult.traceback}
                  </pre>
                ) : (
                  <p className="mt-3 text-success">
                    Baseline execution completed without runtime exceptions.
                  </p>
                )}
              </div>
            </Panel>
          ) : null}
        </>
      )}
    </AppShell>
  );
}
