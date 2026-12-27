import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AsyncJobStatusPanel } from "@/components/flaglens/async-job-panel";
import { AuthGate, AuthProvider, useAuthContext } from "@/components/flaglens/auth-context";
import { ProjectProvider, useProjectContext } from "@/components/flaglens/project-context";
import { useAsyncAnalysisJob } from "@/hooks/use-async-analysis-job";
import { flaglensApi, getAuthToken, setAuthToken } from "@/lib/flaglens-api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function AuthenticatedWorkbench() {
  const { user, logout } = useAuthContext();
  const { projects, selectedProjectId, selectSampleProject } = useProjectContext();
  const asyncJob = useAsyncAnalysisJob({
    pollIntervalMs: 15,
    maxPollAttempts: 10,
    timeoutMs: 5000,
  });

  return (
    <div>
      <span data-testid="signed-in-user">{user?.username}</span>
      <span data-testid="project-count">{projects.length}</span>
      <span data-testid="active-project">{selectedProjectId ?? "none"}</span>
      <button type="button" onClick={selectSampleProject}>
        Select Sample
      </button>
      <button
        type="button"
        onClick={() => {
          if (selectedProjectId) {
            void asyncJob.startAsyncAnalysis(selectedProjectId);
          }
        }}
      >
        Analyze Async
      </button>
      <button type="button" onClick={() => void logout()}>
        Sign out
      </button>
      <AsyncJobStatusPanel
        controller={asyncJob}
        projectName={selectedProjectId ?? "No project selected"}
      />
    </div>
  );
}

function renderAuthApp() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthGate>
            <ProjectProvider>
              <AuthenticatedWorkbench />
            </ProjectProvider>
          </AuthGate>
        </AuthProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("Frontend authentication & session expiration", () => {
  afterEach(() => {
    setAuthToken(null);
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("attaches Bearer token on protected requests and supports login + logout + cache clear", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/config")) {
        return jsonResponse({
          auth_required: true,
          auth_ready: true,
          registration_enabled: true,
          session_ttl_seconds: 3600,
        });
      }
      if (url.endsWith("/auth/login")) {
        return jsonResponse({
          access_token: "signed.token.alice",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: "2099-01-01T00:00:00+00:00",
          user: { user_id: "usr_alice1234", username: "alice_dev" },
        });
      }
      if (url.endsWith("/projects")) {
        return jsonResponse({
          total: 2,
          projects: [
            { project_id: "sample_app", project_name: "Sample" },
            { project_id: "proj_alice_1", project_name: "Alice Private" },
          ],
        });
      }
      if (url.endsWith("/auth/logout")) {
        return jsonResponse({ status: "logged_out", user_id: "usr_alice1234" });
      }
      return jsonResponse({}, 404);
    });

    const { queryClient } = renderAuthApp();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
    });

    // Protected /projects must not fire while unauthenticated
    expect(fetchMock.mock.calls.filter(([u]) => String(u).endsWith("/projects"))).toHaveLength(0);

    fireEvent.change(screen.getByPlaceholderText("e.g. dev.user"), {
      target: { value: "alice_dev" },
    });
    fireEvent.change(screen.getByPlaceholderText("Enter password"), {
      target: { value: "AliceStrongPassword_9!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => {
      expect(screen.getByTestId("signed-in-user")).toHaveTextContent("alice_dev");
      expect(screen.getByTestId("project-count")).toHaveTextContent("2");
    });

    const projectsCall = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/projects"));
    const headers = projectsCall?.[1]?.headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer signed.token.alice");
    expect(getAuthToken()).toBe("signed.token.alice");

    // Sign out revokes server session, clears token & React Query cache, returns to login gate
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
    });
    expect(getAuthToken()).toBeNull();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it("handles HTTP 401 expiration during job polling by stopping polling and returning to login", async () => {
    setAuthToken("expired.or.revoked.token");
    let pollAttempts = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/config")) {
        return jsonResponse({
          auth_required: true,
          auth_ready: true,
          registration_enabled: true,
          session_ttl_seconds: 3600,
        });
      }
      if (url.endsWith("/auth/me")) {
        return jsonResponse({
          user: { user_id: "usr_alice1234", username: "alice_dev" },
          session: { sid: "sid_1", expires_at: "2099-01-01T00:00:00+00:00" },
        });
      }
      if (url.endsWith("/projects")) {
        return jsonResponse({
          total: 1,
          projects: [{ project_id: "sample_app", project_name: "Sample" }],
        });
      }
      if (url.includes("/jobs/analyze")) {
        return jsonResponse(
          {
            job_id: "job_20261223_auth0001",
            project_id: "sample_app",
            owner_id: "usr_alice1234",
            status: "queued",
            stage: "queued",
            attempt: 0,
            created_at: "2026-12-23T12:00:00Z",
            updated_at: "2026-12-23T12:00:00Z",
            started_at: null,
            completed_at: null,
            error: null,
            deduplicated: false,
            status_url: "/jobs/job_20261223_auth0001",
          },
          202,
        );
      }
      if (url.includes("/jobs/job_20261223_auth0001")) {
        pollAttempts += 1;
        return jsonResponse({ detail: "Authentication session has expired." }, 401);
      }
      return jsonResponse({}, 404);
    });

    renderAuthApp();

    await waitFor(() => {
      expect(screen.getByTestId("signed-in-user")).toHaveTextContent("alice_dev");
    });

    fireEvent.click(screen.getByRole("button", { name: "Select Sample" }));
    fireEvent.click(screen.getByRole("button", { name: "Analyze Async" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
      expect(screen.getByText(/Authentication session has expired/i)).toBeInTheDocument();
    });
    expect(getAuthToken()).toBeNull();
    expect(pollAttempts).toBe(1);

    // Ensure DELETE /projects API helper sends DELETE with Authorization
    const delSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ status: "deleted", project_id: "proj_99" }));
    setAuthToken("fresh.token");
    const delRes = await flaglensApi.deleteProject("proj_99");
    expect(delRes.status).toBe("deleted");
    const lastCall = delSpy.mock.calls.at(-1);
    const delHeaders = lastCall?.[1]?.headers as Headers;
    expect(delHeaders.get("Authorization")).toBe("Bearer fresh.token");
    expect(lastCall?.[1]?.method).toBe("DELETE");
  });
});
