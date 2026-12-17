import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ApiError,
  flaglensApi,
  getApiBaseUrl,
  getErrorMessage,
  isNotFoundError,
} from "@/lib/flaglens-api";

describe("FlagLens API client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses environment backend URL configuration", () => {
    expect(getApiBaseUrl()).toBe("http://127.0.0.1:8000");
  });

  it("fetches /health, /projects, and project-scoped /flags from the configured backend", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            total: 1,
            projects: [{ project_id: "sample_app", project_name: "Sample" }],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            total: 3,
            flags: ["ENABLE_WATERMARK", "OCR_FAST_PATH", "REDACT_PII"],
            usages: [
              {
                flag_name: "ENABLE_WATERMARK",
                file_name: "exporter.py",
                function_name: "export_pdf",
                line_number: 18,
              },
            ],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );

    const health = await flaglensApi.getHealth();
    const projects = await flaglensApi.listProjects();
    const flags = await flaglensApi.getFlags("proj_doc_1");

    expect(health.status).toBe("ok");
    expect(projects.total).toBe(1);
    expect(flags.total).toBe(3);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8000/health",
      expect.objectContaining({ headers: expect.any(Headers) }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:8000/projects",
      expect.objectContaining({ headers: expect.any(Headers) }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "http://127.0.0.1:8000/flags?project_id=proj_doc_1",
      expect.objectContaining({ headers: expect.any(Headers) }),
    );
  });

  it("uploads a ZIP project via multipart FormData and handles validation errors", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            project_id: "proj_123",
            project_name: "doc_processor",
            upload_status: "accepted",
            accepted_python_files: 4,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            detail: {
              message: "Path traversal ('..') is not allowed in archives.",
              validation_errors: ["Path traversal ('..') is not allowed in archives."],
            },
          }),
          {
            status: 400,
            statusText: "Bad Request",
            headers: { "Content-Type": "application/json" },
          },
        ),
      );

    const file = new File(["fakezip"], "doc_processor.zip", { type: "application/zip" });
    const uploaded = await flaglensApi.uploadProject(file, "doc_processor");
    expect(uploaded.project_id).toBe("proj_123");
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8000/projects/upload",
      expect.objectContaining({
        method: "POST",
        body: expect.any(FormData),
      }),
    );

    await expect(flaglensApi.uploadProject(file)).rejects.toMatchObject({
      status: 400,
      detail: "Path traversal ('..') is not allowed in archives.",
    });

    const err = new ApiError(404, "test_results.json not found.", "http://127.0.0.1:8000/results");
    expect(isNotFoundError(err)).toBe(true);
    expect(getErrorMessage(err)).toBe("test_results.json not found.");
  });
});
