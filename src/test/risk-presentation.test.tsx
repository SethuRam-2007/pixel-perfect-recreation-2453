import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  RISK_HIGH_THRESHOLD,
  RISK_MEDIUM_THRESHOLD,
  RiskMeter,
  StatusPill,
} from "@/components/flaglens/visuals";
import { riskLevelToPillStatus, setAuthToken } from "@/lib/flaglens-api";
import type {
  ExplanationsResponse,
  FlagsResponse,
  GraphResponse,
  ProjectSummary,
  RiskLevel,
  RisksResponse,
} from "@/lib/flaglens-types";
import { routeTree } from "@/routeTree.gen";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeUploadedProject(projectId: string, name: string): ProjectSummary {
  return {
    project_id: projectId,
    project_name: name,
    owner_id: "usr_alice",
    archive_filename: `${projectId}.zip`,
    source_type: "uploaded",
    execution_allowed: false,
    upload_status: "accepted",
    uploaded_at: "2026-12-29T10:00:00Z",
    accepted_python_files: 2,
    accepted_files: ["app.py"],
    skipped_files: [],
    warnings: [],
    validation_errors: [],
    total_bytes: 512,
    total_lines: 40,
    analysis_status: "completed",
    static_analysis_status: "Completed",
    runtime_verification_status: "Not Executed",
    analyzed_at: "2026-12-29T10:01:00Z",
    analysis_error: null,
    evaluation: null,
  };
}

async function renderRoutedApp(initialPath: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const history = createMemoryHistory({ initialEntries: [initialPath] });
  const router = createRouter({
    routeTree,
    history,
    context: { queryClient },
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() => {
    expect(router.state.status).toBe("idle");
  });
  return { ...view, queryClient, router };
}

describe("Risk presentation labels and threshold alignment", () => {
  afterEach(() => {
    setAuthToken(null);
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("maps backend RiskLevel values to StatusPill labels without labeling LOW as Safe", () => {
    expect(riskLevelToPillStatus("HIGH")).toBe("High risk");
    expect(riskLevelToPillStatus("MEDIUM")).toBe("Potential risk");
    expect(riskLevelToPillStatus("LOW")).toBe("Low");

    const levels: RiskLevel[] = ["HIGH", "MEDIUM", "LOW"];
    for (const level of levels) {
      expect(riskLevelToPillStatus(level)).not.toBe("Safe");
    }

    render(
      <div>
        <StatusPill status={riskLevelToPillStatus("HIGH")} />
        <StatusPill status={riskLevelToPillStatus("MEDIUM")} />
        <StatusPill status={riskLevelToPillStatus("LOW")} />
      </div>,
    );

    expect(screen.getByText("High risk")).toBeInTheDocument();
    expect(screen.getByText("Potential risk")).toBeInTheDocument();
    expect(screen.getByText("Low")).toBeInTheDocument();
    expect(screen.queryByText(/^Safe$/i)).not.toBeInTheDocument();
  });

  it.each([
    { score: 0, barClass: "bg-success", textClass: "text-success", tier: "LOW" },
    { score: 34, barClass: "bg-success", textClass: "text-success", tier: "LOW" },
    { score: 35, barClass: "bg-warning", textClass: "text-warning", tier: "MEDIUM" },
    { score: 39, barClass: "bg-warning", textClass: "text-warning", tier: "MEDIUM" },
    { score: 69, barClass: "bg-warning", textClass: "text-warning", tier: "MEDIUM" },
    { score: 70, barClass: "bg-danger", textClass: "text-danger", tier: "HIGH" },
    { score: 79, barClass: "bg-danger", textClass: "text-danger", tier: "HIGH" },
    { score: 100, barClass: "bg-danger", textClass: "text-danger", tier: "HIGH" },
  ])(
    "renders RiskMeter score $score ($tier) aligned with backend 35/70 thresholds",
    ({ score, barClass, textClass }) => {
      expect(RISK_MEDIUM_THRESHOLD).toBe(35);
      expect(RISK_HIGH_THRESHOLD).toBe(70);

      const { container } = render(<RiskMeter score={score} compact />);
      const meter = screen.getByRole("meter", { name: "Risk score" });
      expect(meter).toHaveAttribute("aria-valuenow", String(score));

      const fill = meter.firstElementChild as HTMLElement;
      expect(fill).toHaveClass(barClass);
      expect(fill.style.width).toBe(`${score}%`);

      const scoreNumber = container.querySelector(`.${textClass}`);
      expect(scoreNumber).not.toBeNull();
      expect(scoreNumber?.textContent).toContain(String(score));
    },
  );

  it("renders Low (never Safe) and aligned RiskMeter colors across /risks and /explain", async () => {
    const projectId = "proj_thresholds";
    setAuthToken("signed.token.alice");
    window.sessionStorage.setItem("flaglens.selectedProjectId", projectId);

    const flagsPayload: FlagsResponse = {
      project_id: projectId,
      total: 4,
      flags: ["FLAG_A", "FLAG_B", "FLAG_C", "FLAG_D"],
      usages: [],
      warnings: [],
      unsupported_patterns: [],
    };
    const graphPayload: GraphResponse = {
      nodes: [
        { id: "flag:FLAG_A", kind: "flag", label: "FLAG_A" },
        { id: "flag:FLAG_B", kind: "flag", label: "FLAG_B" },
      ],
      edges: [],
      shared_variables: [],
    };
    const risksPayload: RisksResponse = {
      schema_version: "1.0",
      generated_at: "2026-12-29T10:01:00Z",
      source_graph: "graph.json",
      total_flags: 4,
      total_pairs_analyzed: 4,
      summary: { high: 1, medium: 1, low: 2, test_candidates: 1 },
      risks: [
        {
          pair_id: "FLAG_A+FLAG_B",
          flags: ["FLAG_A", "FLAG_B"],
          risk_score: 70,
          risk_level: "HIGH",
          should_generate_tests: false,
          priority: 1,
          score_breakdown: {
            shared_function: 15,
            shared_state: 30,
            conditional_path: 10,
            exception_path: 15,
          },
          affected_modules: ["app.py"],
          affected_functions: ["handler"],
          shared_symbols: ["state"],
          reachable_exceptions: ["RuntimeError"],
          evidence: [],
        },
        {
          pair_id: "FLAG_B+FLAG_C",
          flags: ["FLAG_B", "FLAG_C"],
          risk_score: 35,
          risk_level: "MEDIUM",
          should_generate_tests: false,
          priority: 2,
          score_breakdown: {
            shared_function: 20,
            shared_state: 15,
            conditional_path: 0,
            exception_path: 0,
          },
          affected_modules: ["app.py"],
          affected_functions: ["handler"],
          shared_symbols: ["orm:Build"],
          reachable_exceptions: [],
          evidence: [],
        },
        {
          pair_id: "FLAG_C+FLAG_D",
          flags: ["FLAG_C", "FLAG_D"],
          risk_score: 8,
          risk_level: "LOW",
          should_generate_tests: false,
          priority: null,
          score_breakdown: {
            shared_function: 0,
            shared_state: 8,
            conditional_path: 0,
            exception_path: 0,
          },
          affected_modules: ["app.py"],
          affected_functions: ["worker"],
          shared_symbols: ["orm:User"],
          reachable_exceptions: [],
          evidence: [],
        },
        {
          pair_id: "FLAG_A+FLAG_D",
          flags: ["FLAG_A", "FLAG_D"],
          risk_score: 0,
          risk_level: "LOW",
          should_generate_tests: false,
          priority: null,
          score_breakdown: {
            shared_function: 0,
            shared_state: 0,
            conditional_path: 0,
            exception_path: 0,
          },
          affected_modules: [],
          affected_functions: [],
          shared_symbols: [],
          reachable_exceptions: [],
          evidence: [],
        },
      ],
      warnings: [],
      limitations: [],
    };
    const explanationsPayload: ExplanationsResponse = {
      schema_version: "1.0",
      generated_at: "2026-12-29T10:01:00Z",
      source_risks: "risks.json",
      source_results: null,
      total_explanations: 3,
      explanations: [
        {
          pair_id: "FLAG_A+FLAG_B",
          flags: ["FLAG_A", "FLAG_B"],
          risk_level: "HIGH",
          risk_score: 70,
          verification_status: "NOT_EXECUTED",
          test_status: null,
          shared_symbols: ["state"],
          affected_modules: ["app.py"],
          affected_functions: ["handler"],
          evidence_highlights: [],
          explanation: "High static score.",
          exception: null,
        },
        {
          pair_id: "FLAG_B+FLAG_C",
          flags: ["FLAG_B", "FLAG_C"],
          risk_level: "MEDIUM",
          risk_score: 35,
          verification_status: "SKIPPED_LOW_RISK",
          test_status: null,
          shared_symbols: ["orm:Build"],
          affected_modules: ["app.py"],
          affected_functions: ["handler"],
          evidence_highlights: [],
          explanation: "Medium static score.",
          exception: null,
        },
        {
          pair_id: "FLAG_A+FLAG_D",
          flags: ["FLAG_A", "FLAG_D"],
          risk_level: "LOW",
          risk_score: 0,
          verification_status: "SKIPPED_LOW_RISK",
          test_status: null,
          shared_symbols: [],
          affected_modules: [],
          affected_functions: [],
          evidence_highlights: [],
          explanation:
            "LOW score reflects limited static signals rather than proven runtime safety.",
          exception: null,
        },
      ],
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const path = new URL(String(input)).pathname;
      if (path === "/health") return jsonResponse({ status: "ok" });
      if (path === "/auth/config") {
        return jsonResponse({
          auth_required: true,
          auth_ready: true,
          registration_enabled: true,
          session_ttl_seconds: 3600,
        });
      }
      if (path === "/auth/me") {
        return jsonResponse({
          user: { user_id: "usr_alice", username: "alice" },
          session: { sid: "sid_1", expires_at: "2099-01-01T00:00:00+00:00" },
        });
      }
      if (path === "/projects") {
        return jsonResponse({
          total: 1,
          projects: [makeUploadedProject(projectId, "Thresholds App")],
        });
      }
      if (path === "/flags") return jsonResponse(flagsPayload);
      if (path === "/graph") return jsonResponse(graphPayload);
      if (path === "/risks") return jsonResponse(risksPayload);
      if (path === "/explanations") return jsonResponse(explanationsPayload);
      if (path === "/results") {
        return jsonResponse({
          project_id: projectId,
          static_analysis_status: "Completed",
          runtime_verification_status: "Not Executed",
          summary: null,
          results: [],
        });
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    const risksView = await renderRoutedApp("/risks");
    await waitFor(() => {
      expect(screen.getAllByText("Low").length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getAllByText("High risk").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Potential risk")).toBeInTheDocument();
    expect(screen.getByText("Low static score (not proven safe)")).toBeInTheDocument();
    expect(screen.queryByText(/^Safe$/i)).not.toBeInTheDocument();

    const meters = screen.getAllByRole("meter", { name: "Risk score" });
    expect(meters).toHaveLength(4);
    const [mHigh, mMedium, mLow8, mLow0] = meters;
    expect(mHigh).toHaveAttribute("aria-valuenow", "70");
    expect(mHigh?.firstElementChild).toHaveClass("bg-danger");
    expect(mMedium).toHaveAttribute("aria-valuenow", "35");
    expect(mMedium?.firstElementChild).toHaveClass("bg-warning");
    expect(mLow8).toHaveAttribute("aria-valuenow", "8");
    expect(mLow8?.firstElementChild).toHaveClass("bg-success");
    expect(mLow0).toHaveAttribute("aria-valuenow", "0");
    expect(mLow0?.firstElementChild).toHaveClass("bg-success");

    risksView.unmount();

    const explainView = await renderRoutedApp("/explain");
    await waitFor(() => {
      expect(screen.getByText("Low")).toBeInTheDocument();
    });
    expect(screen.getAllByText("High risk").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Potential risk")).toBeInTheDocument();
    expect(screen.queryByText(/^Safe$/i)).not.toBeInTheDocument();
    explainView.unmount();
  });

  it("renders Low (never Safe) on the dashboard summary when highest evaluated pair is LOW 0", async () => {
    const projectId = "proj_low_zero";
    setAuthToken("signed.token.alice");
    window.sessionStorage.setItem("flaglens.selectedProjectId", projectId);

    const flagsPayload: FlagsResponse = {
      project_id: projectId,
      total: 2,
      flags: ["FLAG_X", "FLAG_Y"],
      usages: [],
      warnings: [],
      unsupported_patterns: [],
    };
    const graphPayload: GraphResponse = {
      nodes: [
        { id: "flag:FLAG_X", kind: "flag", label: "FLAG_X" },
        { id: "flag:FLAG_Y", kind: "flag", label: "FLAG_Y" },
      ],
      edges: [],
      shared_variables: [],
    };
    const risksPayload: RisksResponse = {
      schema_version: "1.0",
      generated_at: "2026-12-29T10:01:00Z",
      source_graph: "graph.json",
      total_flags: 2,
      total_pairs_analyzed: 1,
      summary: { high: 0, medium: 0, low: 1, test_candidates: 0 },
      risks: [
        {
          pair_id: "FLAG_X+FLAG_Y",
          flags: ["FLAG_X", "FLAG_Y"],
          risk_score: 0,
          risk_level: "LOW",
          should_generate_tests: false,
          priority: null,
          score_breakdown: {
            shared_function: 0,
            shared_state: 0,
            conditional_path: 0,
            exception_path: 0,
          },
          affected_modules: [],
          affected_functions: [],
          shared_symbols: [],
          reachable_exceptions: [],
          evidence: [],
        },
      ],
      warnings: [],
      limitations: [],
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const path = new URL(String(input)).pathname;
      if (path === "/health") return jsonResponse({ status: "ok" });
      if (path === "/auth/config") {
        return jsonResponse({
          auth_required: true,
          auth_ready: true,
          registration_enabled: true,
          session_ttl_seconds: 3600,
        });
      }
      if (path === "/auth/me") {
        return jsonResponse({
          user: { user_id: "usr_alice", username: "alice" },
          session: { sid: "sid_1", expires_at: "2099-01-01T00:00:00+00:00" },
        });
      }
      if (path === "/projects") {
        return jsonResponse({
          total: 1,
          projects: [makeUploadedProject(projectId, "Low Zero App")],
        });
      }
      if (path === "/flags") return jsonResponse(flagsPayload);
      if (path === "/graph") return jsonResponse(graphPayload);
      if (path === "/risks") return jsonResponse(risksPayload);
      if (path === "/explanations") {
        return jsonResponse({
          schema_version: "1.0",
          generated_at: "2026-12-29T10:01:00Z",
          source_risks: "risks.json",
          source_results: null,
          total_explanations: 0,
          explanations: [],
        });
      }
      if (path === "/results") {
        return jsonResponse({
          project_id: projectId,
          static_analysis_status: "Completed",
          runtime_verification_status: "Not Executed",
          summary: null,
          results: [],
        });
      }
      return jsonResponse({ detail: "Not found" }, 404);
    });

    await renderRoutedApp("/");
    await waitFor(() => {
      expect(screen.getByText(/Score 0\/100/i)).toBeInTheDocument();
    });
    expect(screen.getByText("Low")).toBeInTheDocument();
    expect(screen.queryByText(/^Safe$/i)).not.toBeInTheDocument();
  });
});
