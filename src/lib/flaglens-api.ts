import type {
  AnalyzeResponse,
  ExplanationsResponse,
  FlagsResponse,
  GeneratedTestsResponse,
  GraphResponse,
  HealthResponse,
  ProjectSummary,
  ProjectsListResponse,
  RisksResponse,
  UploadProjectResponse,
  VerificationResultsResponse,
} from "@/lib/flaglens-types";

const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";
export const SAMPLE_PROJECT_ID = "sample_app";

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

  constructor(status: number, detail: string, url: string, validationErrors: string[] = []) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.url = url;
    this.validationErrors = validationErrors;
  }
}

export function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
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

async function extractErrorInfo(
  response: Response,
): Promise<{ detail: string; validationErrors: string[] }> {
  const fallback = `Request failed with status ${response.status} ${response.statusText}`.trim();
  try {
    const text = await response.text();
    if (!text) return { detail: fallback, validationErrors: [] };
    const parsed = JSON.parse(text) as { detail?: unknown; message?: unknown };
    if (typeof parsed.detail === "string" && parsed.detail.length > 0) {
      return { detail: parsed.detail, validationErrors: [] };
    }
    if (parsed.detail && typeof parsed.detail === "object") {
      const obj = parsed.detail as { message?: unknown; validation_errors?: unknown };
      const msg = typeof obj.message === "string" && obj.message.length > 0 ? obj.message : fallback;
      const errs = Array.isArray(obj.validation_errors)
        ? obj.validation_errors.filter((item): item is string => typeof item === "string")
        : [];
      return { detail: msg, validationErrors: errs };
    }
    if (typeof parsed.message === "string" && parsed.message.length > 0) {
      return { detail: parsed.message, validationErrors: [] };
    }
    return { detail: text, validationErrors: [] };
  } catch {
    return { detail: fallback, validationErrors: [] };
  }
}

function withProjectQuery(path: string, projectId?: string): string {
  if (!projectId || projectId === SAMPLE_PROJECT_ID) {
    return path;
  }
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}project_id=${encodeURIComponent(projectId)}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
    });
  } catch (error) {
    const message =
      error instanceof Error && error.message && error.message !== "Failed to fetch"
        ? error.message
        : `Unable to reach the FlagLens backend at ${baseUrl}. Verify the FastAPI server is running.`;
    throw new ApiError(0, message, url);
  }

  if (!response.ok) {
    const { detail, validationErrors } = await extractErrorInfo(response);
    throw new ApiError(response.status, detail, url, validationErrors);
  }

  return (await response.json()) as T;
}

export const flaglensApi = {
  getHealth: (): Promise<HealthResponse> => requestJson<HealthResponse>("/health"),

  listProjects: (): Promise<ProjectsListResponse> =>
    requestJson<ProjectsListResponse>("/projects"),

  getProject: (projectId: string): Promise<ProjectSummary> =>
    requestJson<ProjectSummary>(`/projects/${encodeURIComponent(projectId)}`),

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

  analyze: (opts?: { projectId?: string; sourceDir?: string }): Promise<AnalyzeResponse> => {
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
    return requestJson<AnalyzeResponse>(
      path,
      Object.keys(payload).length > 0
        ? { method: "POST", body: JSON.stringify(payload) }
        : { method: "POST" },
    );
  },

  getFlags: (projectId?: string): Promise<FlagsResponse> =>
    requestJson<FlagsResponse>(withProjectQuery("/flags", projectId)),

  getGraph: (projectId?: string): Promise<GraphResponse> =>
    requestJson<GraphResponse>(withProjectQuery("/graph", projectId)),

  getRisks: (projectId?: string): Promise<RisksResponse> =>
    requestJson<RisksResponse>(withProjectQuery("/risks", projectId)),

  generateTests: (projectId?: string): Promise<GeneratedTestsResponse> =>
    requestJson<GeneratedTestsResponse>(withProjectQuery("/generate-tests", projectId), {
      method: "POST",
    }),

  runTests: (projectId?: string): Promise<VerificationResultsResponse> =>
    requestJson<VerificationResultsResponse>(withProjectQuery("/run-tests", projectId), {
      method: "POST",
    }),

  getResults: (projectId?: string): Promise<VerificationResultsResponse> =>
    requestJson<VerificationResultsResponse>(withProjectQuery("/results", projectId)),

  getExplanations: (projectId?: string): Promise<ExplanationsResponse> =>
    requestJson<ExplanationsResponse>(withProjectQuery("/explanations", projectId)),
};
