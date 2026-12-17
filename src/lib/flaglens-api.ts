import type {
  AnalyzeResponse,
  ExplanationsResponse,
  FlagsResponse,
  GeneratedTestsResponse,
  GraphResponse,
  HealthResponse,
  RisksResponse,
  VerificationResultsResponse,
} from "@/lib/flaglens-types";

const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  const base = configured && configured.length > 0 ? configured : DEFAULT_API_BASE_URL;
  return base.replace(/\/+$/, "");
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly url: string;

  constructor(status: number, detail: string, url: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.url = url;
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

async function extractErrorDetail(response: Response): Promise<string> {
  const fallback = `Request failed with status ${response.status} ${response.statusText}`.trim();
  try {
    const text = await response.text();
    if (!text) return fallback;
    const parsed = JSON.parse(text) as { detail?: unknown; message?: unknown };
    if (typeof parsed.detail === "string" && parsed.detail.length > 0) {
      return parsed.detail;
    }
    if (typeof parsed.message === "string" && parsed.message.length > 0) {
      return parsed.message;
    }
    return text;
  } catch {
    return fallback;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) {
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
    const detail = await extractErrorDetail(response);
    throw new ApiError(response.status, detail, url);
  }

  return (await response.json()) as T;
}

export const flaglensApi = {
  getHealth: (): Promise<HealthResponse> => requestJson<HealthResponse>("/health"),

  analyze: (sourceDir?: string): Promise<AnalyzeResponse> =>
    requestJson<AnalyzeResponse>(
      "/analyze",
      sourceDir
        ? {
            method: "POST",
            body: JSON.stringify({ source_dir: sourceDir }),
          }
        : { method: "POST" },
    ),

  getFlags: (): Promise<FlagsResponse> => requestJson<FlagsResponse>("/flags"),

  getGraph: (): Promise<GraphResponse> => requestJson<GraphResponse>("/graph"),

  getRisks: (): Promise<RisksResponse> => requestJson<RisksResponse>("/risks"),

  generateTests: (): Promise<GeneratedTestsResponse> =>
    requestJson<GeneratedTestsResponse>("/generate-tests", { method: "POST" }),

  runTests: (): Promise<VerificationResultsResponse> =>
    requestJson<VerificationResultsResponse>("/run-tests", { method: "POST" }),

  getResults: (): Promise<VerificationResultsResponse> =>
    requestJson<VerificationResultsResponse>("/results"),

  getExplanations: (): Promise<ExplanationsResponse> =>
    requestJson<ExplanationsResponse>("/explanations"),
};
