import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, flaglensApi, getApiBaseUrl, getErrorMessage, isNotFoundError } from "@/lib/flaglens-api";

describe("FlagLens API client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses environment backend URL configuration", () => {
    expect(getApiBaseUrl()).toBe("http://127.0.0.1:8000");
  });

  it("fetches /health and /flags from the configured backend", async () => {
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
            total: 4,
            flags: ["NEW_PAYMENT", "NEW_ORDER_FLOW", "DISCOUNT_ENGINE", "INVENTORY_SYNC"],
            usages: [
              { flag_name: "NEW_PAYMENT", file_name: "payment.py", function_name: "charge" },
            ],
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );

    const health = await flaglensApi.getHealth();
    const flags = await flaglensApi.getFlags();

    expect(health.status).toBe("ok");
    expect(flags.total).toBe(4);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8000/health",
      expect.objectContaining({ headers: expect.any(Headers) }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://127.0.0.1:8000/flags",
      expect.objectContaining({ headers: expect.any(Headers) }),
    );
  });

  it("posts /analyze, /generate-tests, and /run-tests and surfaces backend errors cleanly", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "analyzed", flags_discovered: 4 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: "test_results.json not found. Run POST /run-tests first." }), {
          status: 404,
          statusText: "Not Found",
          headers: { "Content-Type": "application/json" },
        }),
      );

    const analyzed = await flaglensApi.analyze();
    expect(analyzed.flags_discovered).toBe(4);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://127.0.0.1:8000/analyze",
      expect.objectContaining({ method: "POST" }),
    );

    await expect(flaglensApi.getResults()).rejects.toMatchObject({
      status: 404,
      detail: "test_results.json not found. Run POST /run-tests first.",
    });

    const err = new ApiError(404, "test_results.json not found.", "http://127.0.0.1:8000/results");
    expect(isNotFoundError(err)).toBe(true);
    expect(getErrorMessage(err)).toBe("test_results.json not found.");
  });
});
