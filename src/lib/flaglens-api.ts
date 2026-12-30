import type {
  AnalysisJobResponse,
  AnalysisJobStatus,
  AnalyzeResponse,
  AuthConfigResponse,
  AuthMeResponse,
  AuthTokenResponse,
  DeleteProjectResponse,
  ExplanationsResponse,
  FlagsResponse,
  GeneratedTestsResponse,
  GraphResponse,
  HealthResponse,
  JobResultsResponse,
  ProjectSummary,
  ProjectsListResponse,
  RiskLevel,
  RisksResponse,
  UploadProjectResponse,
  VerificationResultsResponse,
} from "@/lib/flaglens-types";

const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";
export const SAMPLE_PROJECT_ID = "sample_app";
const AUTH_TOKEN_STORAGE_KEY = "flaglens.authToken";

let inMemoryAuthToken: string | null = null;
const unauthorizedListeners = new Set<(detail: string) => void>();

export function getAuthToken(): string | null {
  if (typeof window !== "undefined") {
    try {
      const stored = window.sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
      if (stored && stored.trim().length > 0) {
        inMemoryAuthToken = stored;
        return stored;
      }
    } catch {
      // Fall back to in-memory token if sessionStorage is restricted.
    }
  }
  return inMemoryAuthToken;
}

export function setAuthToken(token: string | null): void {
  const cleaned = token && token.trim().length > 0 ? token.trim() : null;
  inMemoryAuthToken = cleaned;
  if (typeof window !== "undefined") {
    try {
      if (cleaned) {
        window.sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, cleaned);
      } else {
        window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }
}

export function subscribeUnauthorized(listener: (detail: string) => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(detail: string): void {
  setAuthToken(null);
  for (const listener of unauthorizedListeners) {
    listener(detail);
  }
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  const base = configured && configured.length > 0 ? configured : DEFAULT_API_BASE_URL;
  return base.replace(/\/+$/, "");
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly url: string;
  readonly validationErrors: string[];
  readonly jobStatus?: AnalysisJobStatus;

  constructor(
    status: number,
    detail: string,
    url: string,
    validationErrors: string[] = [],
    jobStatus?: AnalysisJobStatus,
  ) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.url = url;
    this.validationErrors = validationErrors;
    if (jobStatus !== undefined) {
      this.jobStatus = jobStatus;
    }
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function formatAsyncJobErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 403:
        return `Local access restricted (HTTP 403): ${error.detail}`;
      case 404:
        return `Job or project workspace not found (HTTP 404): ${error.detail}`;
      case 409:
        return `Job results not ready (HTTP 409): ${error.detail}`;
      case 410:
        return `Analysis job expired or workspace was cleaned up (HTTP 410): ${error.detail}`;
      case 503:
        return `Async analysis queue unavailable (HTTP 503): ${error.detail} Ensure Redis and the worker are running, or use synchronous Analyze Project.`;
      default:
        return error.detail;
    }
  }
  return getErrorMessage(error);
}

export function formatDeleteProjectErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 401:
        return `Authentication required to delete this project (HTTP 401): ${error.detail}`;
      case 403:
        return `Permission denied to delete this project (HTTP 403): ${error.detail}`;
      case 404:
        return `Project not found or already deleted (HTTP 404): ${error.detail}`;
      case 409:
        return `Cannot delete project while active work is in progress (HTTP 409): ${error.detail}`;
      default:
        return error.status > 0
          ? `Unable to delete project (HTTP ${error.status}): ${error.detail}`
          : `Unable to delete project: ${getErrorMessage(error)}`;
    }
  }
  return `Unable to delete project: ${getErrorMessage(error)}`;
}

export function transformJobResultsToAnalyzeResponse(results: JobResultsResponse): AnalyzeResponse {
  const transformed: AnalyzeResponse = {
    status: results.status || "analyzed",
    source_dir: results.source_dir,
    flags_discovered: results.flags_discovered ?? 0,
    flags: Array.isArray(results.flags) ? results.flags : [],
    graph: results.graph ?? { nodes: 0, edges: 0, shared_variables: 0 },
    risks: results.risks ?? { high: 0, medium: 0, low: 0, test_candidates: 0 },
  };
  if (results.project_id !== undefined) transformed.project_id = results.project_id;
  if (results.project_name !== undefined) transformed.project_name = results.project_name;
  if (results.source_type !== undefined) transformed.source_type = results.source_type;
  if (results.static_analysis_status !== undefined) {
    transformed.static_analysis_status = results.static_analysis_status;
  }
  if (results.runtime_verification_status !== undefined) {
    transformed.runtime_verification_status = results.runtime_verification_status;
  }
  if (results.warnings !== undefined) transformed.warnings = results.warnings;
  if (results.evaluation !== undefined) transformed.evaluation = results.evaluation;
  return transformed;
}

export function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

export function riskLevelToPillStatus(level: RiskLevel): "High risk" | "Potential risk" | "Low" {
  if (level === "HIGH") return "High risk";
  if (level === "MEDIUM") return "Potential risk";
  return "Low";
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.detail;
  }
  if (error instanceof Error) {
    if (error.message === "Failed to fetch" || error.name === "TypeError") {
      return `Unable to reach the FlagLens backend at ${getApiBaseUrl()}. Verify the FastAPI server is running.`;
    }
    return error.message;
  }
  return "An unexpected error occurred while communicating with the FlagLens backend.";
}

const VALID_JOB_STATUSES = new Set<AnalysisJobStatus>([
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
  "expired",
]);

async function extractErrorInfo(
  response: Response,
): Promise<{ detail: string; validationErrors: string[]; jobStatus?: AnalysisJobStatus }> {
  const fallback = `Request failed with status ${response.status} ${response.statusText}`.trim();
  try {
    const text = await response.text();
    if (!text) return { detail: fallback, validationErrors: [] };
    const parsed = JSON.parse(text) as { detail?: unknown; message?: unknown };
    if (typeof parsed.detail === "string" && parsed.detail.length > 0) {
      return { detail: parsed.detail, validationErrors: [] };
    }
    if (parsed.detail && typeof parsed.detail === "object") {
      const obj = parsed.detail as {
        message?: unknown;
        validation_errors?: unknown;
        status?: unknown;
      };
      const msg =
        typeof obj.message === "string" && obj.message.length > 0 ? obj.message : fallback;
      const errs = Array.isArray(obj.validation_errors)
        ? obj.validation_errors.filter((item): item is string => typeof item === "string")
        : [];
      const parsedStatus =
        typeof obj.status === "string" && VALID_JOB_STATUSES.has(obj.status as AnalysisJobStatus)
          ? (obj.status as AnalysisJobStatus)
          : undefined;
      return parsedStatus
        ? { detail: msg, validationErrors: errs, jobStatus: parsedStatus }
        : { detail: msg, validationErrors: errs };
    }
    if (typeof parsed.message === "string" && parsed.message.length > 0) {
      return { detail: parsed.message, validationErrors: [] };
    }
    return { detail: text, validationErrors: [] };
  } catch {
    return { detail: fallback, validationErrors: [] };
  }
}

function withProjectQuery(path: string, projectId?: string, includeSample = false): string {
  if (!projectId || (!includeSample && projectId === SAMPLE_PROJECT_ID)) {
    return path;
  }
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}project_id=${encodeURIComponent(projectId)}`;
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  options?: { skipAuth?: boolean; triggerUnauthorized?: boolean },
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!options?.skipAuth && !headers.has("Authorization")) {
    const token = getAuthToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    const message =
      error instanceof Error && error.message && error.message !== "Failed to fetch"
        ? error.message
        : `Unable to reach the FlagLens backend at ${baseUrl}. Verify the FastAPI server is running.`;
    throw new ApiError(0, message, url);
  }

  if (!response.ok) {
    const { detail, validationErrors, jobStatus } = await extractErrorInfo(response);
    if (response.status === 401 && options?.triggerUnauthorized !== false) {
      notifyUnauthorized(detail);
    }
    throw new ApiError(response.status, detail, url, validationErrors, jobStatus);
  }

  return (await response.json()) as T;
}

export const flaglensApi = {
  getHealth: (): Promise<HealthResponse> =>
    requestJson<HealthResponse>("/health", undefined, {
      skipAuth: true,
      triggerUnauthorized: false,
    }),

  getAuthConfig: (): Promise<AuthConfigResponse> =>
    requestJson<AuthConfigResponse>("/auth/config", undefined, {
      skipAuth: true,
      triggerUnauthorized: false,
    }),

  register: (username: string, password: string): Promise<AuthTokenResponse> =>
    requestJson<AuthTokenResponse>(
      "/auth/register",
      {
        method: "POST",
        body: JSON.stringify({ username, password }),
      },
      { skipAuth: true, triggerUnauthorized: false },
    ),

  login: (username: string, password: string): Promise<AuthTokenResponse> =>
    requestJson<AuthTokenResponse>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ username, password }),
      },
      { skipAuth: true, triggerUnauthorized: false },
    ),

  logout: (): Promise<{ status: string; user_id: string }> =>
    requestJson<{ status: string; user_id: string }>(
      "/auth/logout",
      { method: "POST" },
      { triggerUnauthorized: false },
    ),

  getMe: (): Promise<AuthMeResponse> =>
    requestJson<AuthMeResponse>("/auth/me", undefined, {
      triggerUnauthorized: false,
    }),

  listProjects: (opts?: { signal?: AbortSignal }): Promise<ProjectsListResponse> =>
    requestJson<ProjectsListResponse>(
      "/projects",
      opts?.signal ? { signal: opts.signal } : undefined,
    ),

  getProject: (projectId: string): Promise<ProjectSummary> =>
    requestJson<ProjectSummary>(`/projects/${encodeURIComponent(projectId)}`),

  deleteProject: (projectId: string): Promise<DeleteProjectResponse> =>
    requestJson<DeleteProjectResponse>(`/projects/${encodeURIComponent(projectId)}`, {
      method: "DELETE",
    }),

  uploadProject: (file: File, projectName?: string): Promise<UploadProjectResponse> => {
    const formData = new FormData();
    formData.append("file", file);
    if (projectName && projectName.trim().length > 0) {
      formData.append("project_name", projectName.trim());
    }
    return requestJson<UploadProjectResponse>("/projects/upload", {
      method: "POST",
      body: formData,
    });
  },

  analyze: (opts?: {
    projectId?: string;
    sourceDir?: string;
    signal?: AbortSignal;
  }): Promise<AnalyzeResponse> => {
    const projectId = opts?.projectId;
    const sourceDir = opts?.sourceDir;
    const path = withProjectQuery("/analyze", projectId);
    const payload: Record<string, string> = {};
    if (projectId && projectId !== SAMPLE_PROJECT_ID) {
      payload["project_id"] = projectId;
    }
    if (sourceDir) {
      payload["source_dir"] = sourceDir;
    }
    const init: RequestInit = { method: "POST" };
    if (Object.keys(payload).length > 0) {
      init.body = JSON.stringify(payload);
    }
    if (opts?.signal) {
      init.signal = opts.signal;
    }
    return requestJson<AnalyzeResponse>(path, init);
  },

  createAnalyzeJob: (opts?: {
    projectId?: string;
    sourceDir?: string;
    idempotencyKey?: string;
    signal?: AbortSignal;
  }): Promise<AnalysisJobResponse> => {
    const projectId = opts?.projectId;
    const sourceDir = opts?.sourceDir;
    const path = withProjectQuery("/jobs/analyze", projectId);
    const payload: Record<string, string> = {};
    if (projectId && projectId !== SAMPLE_PROJECT_ID) {
      payload["project_id"] = projectId;
    }
    if (sourceDir) {
      payload["source_dir"] = sourceDir;
    }
    if (opts?.idempotencyKey) {
      payload["idempotency_key"] = opts.idempotencyKey;
    }
    const headers: Record<string, string> = {};
    if (opts?.idempotencyKey) {
      headers["Idempotency-Key"] = opts.idempotencyKey;
    }
    const init: RequestInit = { method: "POST" };
    if (Object.keys(payload).length > 0) {
      init.body = JSON.stringify(payload);
    }
    if (Object.keys(headers).length > 0) {
      init.headers = headers;
    }
    if (opts?.signal) {
      init.signal = opts.signal;
    }
    return requestJson<AnalysisJobResponse>(path, init);
  },

  getJobStatus: (
    jobId: string,
    opts?: { projectId?: string; signal?: AbortSignal },
  ): Promise<AnalysisJobResponse> => {
    const path = withProjectQuery(`/jobs/${encodeURIComponent(jobId)}`, opts?.projectId, true);
    return requestJson<AnalysisJobResponse>(
      path,
      opts?.signal ? { signal: opts.signal } : undefined,
    );
  },

  getJobResults: (
    jobId: string,
    opts?: { projectId?: string; signal?: AbortSignal },
  ): Promise<JobResultsResponse> => {
    const path = withProjectQuery(
      `/jobs/${encodeURIComponent(jobId)}/results`,
      opts?.projectId,
      true,
    );
    return requestJson<JobResultsResponse>(
      path,
      opts?.signal ? { signal: opts.signal } : undefined,
    );
  },

  getFlags: (projectId?: string, opts?: { signal?: AbortSignal }): Promise<FlagsResponse> =>
    requestJson<FlagsResponse>(
      withProjectQuery("/flags", projectId),
      opts?.signal ? { signal: opts.signal } : undefined,
    ),

  getGraph: (projectId?: string, opts?: { signal?: AbortSignal }): Promise<GraphResponse> =>
    requestJson<GraphResponse>(
      withProjectQuery("/graph", projectId),
      opts?.signal ? { signal: opts.signal } : undefined,
    ),

  getRisks: (projectId?: string, opts?: { signal?: AbortSignal }): Promise<RisksResponse> =>
    requestJson<RisksResponse>(
      withProjectQuery("/risks", projectId),
      opts?.signal ? { signal: opts.signal } : undefined,
    ),

  generateTests: (
    projectId?: string,
    opts?: { signal?: AbortSignal },
  ): Promise<GeneratedTestsResponse> =>
    requestJson<GeneratedTestsResponse>(withProjectQuery("/generate-tests", projectId), {
      method: "POST",
      ...(opts?.signal ? { signal: opts.signal } : {}),
    }),

  runTests: (
    projectId?: string,
    opts?: { signal?: AbortSignal },
  ): Promise<VerificationResultsResponse> =>
    requestJson<VerificationResultsResponse>(withProjectQuery("/run-tests", projectId), {
      method: "POST",
      ...(opts?.signal ? { signal: opts.signal } : {}),
    }),

  getResults: (
    projectId?: string,
    opts?: { signal?: AbortSignal },
  ): Promise<VerificationResultsResponse> =>
    requestJson<VerificationResultsResponse>(
      withProjectQuery("/results", projectId),
      opts?.signal ? { signal: opts.signal } : undefined,
    ),

  getExplanations: (
    projectId?: string,
    opts?: { signal?: AbortSignal },
  ): Promise<ExplanationsResponse> =>
    requestJson<ExplanationsResponse>(
      withProjectQuery("/explanations", projectId),
      opts?.signal ? { signal: opts.signal } : undefined,
    ),
};
