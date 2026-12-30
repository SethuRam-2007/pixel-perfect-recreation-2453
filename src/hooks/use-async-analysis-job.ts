import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useOptionalAuthContext } from "@/components/flaglens/auth-context";
import { projectsQueryKey, useProjectContext } from "@/components/flaglens/project-context";
import { flaglensKeys } from "@/hooks/use-flaglens";
import {
  ApiError,
  flaglensApi,
  formatAsyncJobErrorMessage,
  isAbortError,
  transformJobResultsToAnalyzeResponse,
} from "@/lib/flaglens-api";
import type { AnalysisJobResponse, AnalyzeResponse } from "@/lib/flaglens-types";

export const DEFAULT_JOB_POLL_INTERVAL_MS = 1000;
export const DEFAULT_JOB_MAX_POLL_ATTEMPTS = 120;
export const DEFAULT_JOB_POLL_TIMEOUT_MS = 120_000;
export const ACTIVE_ASYNC_JOBS_STORAGE_KEY = "flaglens.activeAsyncJobs";

export type AsyncJobUiState =
  "idle" | "submitting" | "queued" | "running" | "succeeded" | "failed" | "expired";

export interface AsyncAnalysisJobSnapshot {
  projectId: string | null;
  uiState: AsyncJobUiState;
  job: AnalysisJobResponse | null;
  result: AnalyzeResponse | null;
  errorMessage: string | null;
  errorStatus: number | null;
  timedOut: boolean;
  pollCount: number;
}

export interface UseAsyncAnalysisJobOptions {
  pollIntervalMs?: number;
  maxPollAttempts?: number;
  timeoutMs?: number;
}

export interface AsyncAnalysisJobController extends AsyncAnalysisJobSnapshot {
  isActive: boolean;
  startAsyncAnalysis: (overrideProjectId?: string) => Promise<void>;
  resetJobState: () => void;
}

export interface AsyncJobContextValue {
  getController: (projectId: string | null) => AsyncAnalysisJobController;
  clearProjectJob: (projectId: string) => void;
}

export const AsyncJobContext = createContext<AsyncJobContextValue | null>(null);

export interface PersistedAsyncJobEntry {
  jobId: string;
  ownerId?: string | null;
}

export function createIdleSnapshot(projectId: string | null): AsyncAnalysisJobSnapshot {
  return {
    projectId,
    uiState: "idle",
    job: null,
    result: null,
    errorMessage: null,
    errorStatus: null,
    timedOut: false,
    pollCount: 0,
  };
}

export function createIdempotencyKey(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `ui_${Date.now()}_${rand}`;
}

export function readPersistedAsyncJobs(): Record<string, PersistedAsyncJobEntry> {
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_ASYNC_JOBS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, PersistedAsyncJobEntry> = {};
    for (const [projectId, entry] of Object.entries(parsed)) {
      if (
        projectId &&
        entry &&
        typeof entry === "object" &&
        typeof (entry as { jobId?: unknown }).jobId === "string" &&
        (entry as { jobId: string }).jobId.trim().length > 0
      ) {
        const ownerIdRaw = (entry as { ownerId?: unknown }).ownerId;
        clean[projectId] = {
          jobId: (entry as { jobId: string }).jobId.trim(),
          ...(typeof ownerIdRaw === "string" ? { ownerId: ownerIdRaw } : {}),
        };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function persistAsyncJob(projectId: string, jobId: string, ownerId?: string | null): void {
  try {
    const existing = readPersistedAsyncJobs();
    existing[projectId] = {
      jobId,
      ...(ownerId ? { ownerId } : {}),
    };
    window.sessionStorage.setItem(ACTIVE_ASYNC_JOBS_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function removePersistedAsyncJob(projectId: string): void {
  try {
    const existing = readPersistedAsyncJobs();
    if (!(projectId in existing)) return;
    delete existing[projectId];
    if (Object.keys(existing).length === 0) {
      window.sessionStorage.removeItem(ACTIVE_ASYNC_JOBS_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(ACTIVE_ASYNC_JOBS_STORAGE_KEY, JSON.stringify(existing));
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function clearAllPersistedAsyncJobs(): void {
  try {
    window.sessionStorage.removeItem(ACTIVE_ASYNC_JOBS_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function useOptionalAsyncJobContext(): AsyncJobContextValue | null {
  return useContext(AsyncJobContext);
}

function useStandaloneAsyncAnalysisJob(
  options?: UseAsyncAnalysisJobOptions,
): AsyncAnalysisJobController {
  const pollIntervalMs = options?.pollIntervalMs ?? DEFAULT_JOB_POLL_INTERVAL_MS;
  const maxPollAttempts = options?.maxPollAttempts ?? DEFAULT_JOB_MAX_POLL_ATTEMPTS;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_JOB_POLL_TIMEOUT_MS;

  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  const queryClient = useQueryClient();

  const [snapshot, setSnapshot] = useState<AsyncAnalysisJobSnapshot>(() =>
    createIdleSnapshot(selectedProjectId),
  );

  const mountedRef = useRef(true);
  const currentProjectRef = useRef(selectedProjectId);
  currentProjectRef.current = selectedProjectId;

  const runEpochRef = useRef(0);
  const inFlightRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const clearPollTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cancelActiveRun = useCallback(() => {
    runEpochRef.current += 1;
    inFlightRef.current = false;
    clearPollTimer();
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, [clearPollTimer]);

  const previousProjectRef = useRef<string | null>(selectedProjectId);
  useEffect(() => {
    if (!isAuthenticated) {
      cancelActiveRun();
      setSnapshot(createIdleSnapshot(selectedProjectId));
    }
  }, [isAuthenticated, selectedProjectId, cancelActiveRun]);

  useEffect(() => {
    if (previousProjectRef.current !== selectedProjectId) {
      previousProjectRef.current = selectedProjectId;
      cancelActiveRun();
      setSnapshot(createIdleSnapshot(selectedProjectId));
    }
  }, [selectedProjectId, cancelActiveRun]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelActiveRun();
    };
  }, [cancelActiveRun]);

  const isRunCurrent = useCallback(
    (epoch: number, targetProjectId: string): boolean =>
      mountedRef.current &&
      runEpochRef.current === epoch &&
      currentProjectRef.current === targetProjectId,
    [],
  );

  const handleFailure = useCallback(
    (
      epoch: number,
      targetProjectId: string,
      error: unknown,
      fallbackJob?: AnalysisJobResponse | null,
    ) => {
      if (isAbortError(error) || !isRunCurrent(epoch, targetProjectId)) {
        return;
      }
      clearPollTimer();
      inFlightRef.current = false;

      const status = error instanceof ApiError ? error.status : null;
      const nextUiState: AsyncJobUiState = status === 410 ? "expired" : "failed";

      setSnapshot((prev) => ({
        projectId: targetProjectId,
        uiState: nextUiState,
        job: fallbackJob ?? prev.job,
        result: null,
        errorMessage: formatAsyncJobErrorMessage(error),
        errorStatus: status,
        timedOut: false,
        pollCount: prev.pollCount,
      }));
    },
    [clearPollTimer, isRunCurrent],
  );

  const applyJobResults = useCallback(
    async (job: AnalysisJobResponse, targetProjectId: string, epoch: number) => {
      const controller = abortControllerRef.current;
      if (!controller || !isRunCurrent(epoch, targetProjectId)) return;

      try {
        const rawResults = await flaglensApi.getJobResults(job.job_id, {
          projectId: targetProjectId,
          signal: controller.signal,
        });
        if (!isRunCurrent(epoch, targetProjectId)) return;
        if (rawResults.project_id && rawResults.project_id !== targetProjectId) {
          throw new ApiError(
            409,
            "Received job results belonging to a different workspace.",
            `/jobs/${job.job_id}/results`,
          );
        }

        const analyzeResponse = transformJobResultsToAnalyzeResponse(rawResults);
        queryClient.setQueryData(flaglensKeys.analysis(targetProjectId), analyzeResponse);
        void queryClient.invalidateQueries({ queryKey: projectsQueryKey });
        void queryClient.invalidateQueries({ queryKey: flaglensKeys.health });
        void queryClient.invalidateQueries({ queryKey: flaglensKeys.flags(targetProjectId) });
        void queryClient.invalidateQueries({ queryKey: flaglensKeys.graph(targetProjectId) });
        void queryClient.invalidateQueries({ queryKey: flaglensKeys.risks(targetProjectId) });
        void queryClient.invalidateQueries({
          queryKey: flaglensKeys.explanations(targetProjectId),
        });
        void queryClient.invalidateQueries({ queryKey: flaglensKeys.results(targetProjectId) });

        inFlightRef.current = false;
        clearPollTimer();
        setSnapshot((prev) => ({
          projectId: targetProjectId,
          uiState: "succeeded",
          job,
          result: analyzeResponse,
          errorMessage: null,
          errorStatus: null,
          timedOut: false,
          pollCount: prev.pollCount,
        }));
      } catch (error) {
        handleFailure(epoch, targetProjectId, error, job);
      }
    },
    [clearPollTimer, handleFailure, isRunCurrent, queryClient],
  );

  const schedulePoll = useCallback(
    (
      jobId: string,
      targetProjectId: string,
      epoch: number,
      startedAtMs: number,
      attemptIndex: number,
      lastStatus: string,
    ) => {
      if (!isRunCurrent(epoch, targetProjectId)) return;
      clearPollTimer();

      const elapsedMs = Date.now() - startedAtMs;
      if (attemptIndex >= maxPollAttempts || elapsedMs >= timeoutMs) {
        inFlightRef.current = false;
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
          abortControllerRef.current = null;
        }
        const seconds = Math.max(1, Math.round(timeoutMs / 1000));
        setSnapshot((prev) => ({
          ...prev,
          projectId: targetProjectId,
          uiState: "failed",
          errorMessage: `Async analysis timed out after ${seconds}s while job ${jobId} remained '${lastStatus}'. Ensure Redis and the FlagLens worker are running and try again.`,
          errorStatus: null,
          timedOut: true,
        }));
        return;
      }

      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        const controller = abortControllerRef.current;
        if (!controller || !isRunCurrent(epoch, targetProjectId)) return;

        void (async () => {
          try {
            const job = await flaglensApi.getJobStatus(jobId, {
              projectId: targetProjectId,
              signal: controller.signal,
            });
            if (!isRunCurrent(epoch, targetProjectId)) return;

            if (job.project_id !== targetProjectId) {
              throw new ApiError(
                404,
                `Job '${job.job_id}' does not belong to the active workspace.`,
                `/jobs/${job.job_id}`,
              );
            }

            const nextPollCount = attemptIndex + 1;

            if (job.status === "succeeded") {
              setSnapshot((prev) => ({
                ...prev,
                job,
                pollCount: nextPollCount,
              }));
              await applyJobResults(job, targetProjectId, epoch);
              return;
            }

            if (job.status === "expired") {
              inFlightRef.current = false;
              clearPollTimer();
              setSnapshot({
                projectId: targetProjectId,
                uiState: "expired",
                job,
                result: null,
                errorMessage:
                  job.error?.message ??
                  `Analysis job '${job.job_id}' expired before results were retrieved.`,
                errorStatus: null,
                timedOut: false,
                pollCount: nextPollCount,
              });
              return;
            }

            if (job.status === "failed" || job.status === "cancelled") {
              inFlightRef.current = false;
              clearPollTimer();
              setSnapshot({
                projectId: targetProjectId,
                uiState: "failed",
                job,
                result: null,
                errorMessage:
                  job.error?.message ?? `Analysis job '${job.job_id}' ended with '${job.status}'.`,
                errorStatus: null,
                timedOut: false,
                pollCount: nextPollCount,
              });
              return;
            }

            const nextState: AsyncJobUiState = job.status === "running" ? "running" : "queued";
            setSnapshot((prev) => ({
              ...prev,
              projectId: targetProjectId,
              uiState: nextState,
              job,
              pollCount: nextPollCount,
            }));

            schedulePoll(
              job.job_id,
              targetProjectId,
              epoch,
              startedAtMs,
              nextPollCount,
              job.status,
            );
          } catch (error) {
            handleFailure(epoch, targetProjectId, error);
          }
        })();
      }, pollIntervalMs);
    },
    [
      applyJobResults,
      clearPollTimer,
      handleFailure,
      isRunCurrent,
      maxPollAttempts,
      pollIntervalMs,
      timeoutMs,
    ],
  );

  const startAsyncAnalysis = useCallback(
    async (overrideProjectId?: string) => {
      const targetProjectId = overrideProjectId ?? currentProjectRef.current;
      if (!isAuthenticated || !targetProjectId) {
        return;
      }
      if (inFlightRef.current) {
        return;
      }

      clearPollTimer();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      runEpochRef.current += 1;
      const epoch = runEpochRef.current;
      inFlightRef.current = true;

      setSnapshot({
        projectId: targetProjectId,
        uiState: "submitting",
        job: null,
        result: null,
        errorMessage: null,
        errorStatus: null,
        timedOut: false,
        pollCount: 0,
      });

      const startedAtMs = Date.now();
      try {
        const submitted = await flaglensApi.createAnalyzeJob({
          projectId: targetProjectId,
          idempotencyKey: createIdempotencyKey(),
          signal: controller.signal,
        });
        if (!isRunCurrent(epoch, targetProjectId)) return;

        if (submitted.status === "succeeded") {
          setSnapshot((prev) => ({
            ...prev,
            job: submitted,
          }));
          await applyJobResults(submitted, targetProjectId, epoch);
          return;
        }

        if (submitted.status === "expired") {
          inFlightRef.current = false;
          setSnapshot({
            projectId: targetProjectId,
            uiState: "expired",
            job: submitted,
            result: null,
            errorMessage: submitted.error?.message ?? `Analysis job '${submitted.job_id}' expired.`,
            errorStatus: null,
            timedOut: false,
            pollCount: 0,
          });
          return;
        }

        if (submitted.status === "failed" || submitted.status === "cancelled") {
          inFlightRef.current = false;
          setSnapshot({
            projectId: targetProjectId,
            uiState: "failed",
            job: submitted,
            result: null,
            errorMessage:
              submitted.error?.message ?? `Analysis job '${submitted.job_id}' ${submitted.status}.`,
            errorStatus: null,
            timedOut: false,
            pollCount: 0,
          });
          return;
        }

        const nextState: AsyncJobUiState = submitted.status === "running" ? "running" : "queued";
        setSnapshot({
          projectId: targetProjectId,
          uiState: nextState,
          job: submitted,
          result: null,
          errorMessage: null,
          errorStatus: null,
          timedOut: false,
          pollCount: 0,
        });

        schedulePoll(submitted.job_id, targetProjectId, epoch, startedAtMs, 0, submitted.status);
      } catch (error) {
        handleFailure(epoch, targetProjectId, error);
      }
    },
    [applyJobResults, clearPollTimer, handleFailure, isAuthenticated, isRunCurrent, schedulePoll],
  );

  const resetJobState = useCallback(() => {
    cancelActiveRun();
    setSnapshot(createIdleSnapshot(currentProjectRef.current));
  }, [cancelActiveRun]);

  const effectiveSnapshot =
    snapshot.projectId === selectedProjectId ? snapshot : createIdleSnapshot(selectedProjectId);

  const isActive =
    effectiveSnapshot.uiState === "submitting" ||
    effectiveSnapshot.uiState === "queued" ||
    effectiveSnapshot.uiState === "running";

  return {
    ...effectiveSnapshot,
    isActive,
    startAsyncAnalysis,
    resetJobState,
  };
}

export function useAsyncAnalysisJob(
  options?: UseAsyncAnalysisJobOptions,
): AsyncAnalysisJobController {
  const { selectedProjectId } = useProjectContext();
  const sharedContext = useOptionalAsyncJobContext();
  const standalone = useStandaloneAsyncAnalysisJob(options);

  if (sharedContext) {
    return sharedContext.getController(selectedProjectId);
  }
  return standalone;
}
