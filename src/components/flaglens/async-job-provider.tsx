import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useOptionalAuthContext } from "@/components/flaglens/auth-context";
import { projectsQueryKey } from "@/components/flaglens/project-context";
import {
  AsyncJobContext,
  clearAllPersistedAsyncJobs,
  createIdempotencyKey,
  createIdleSnapshot,
  DEFAULT_JOB_MAX_POLL_ATTEMPTS,
  DEFAULT_JOB_POLL_INTERVAL_MS,
  DEFAULT_JOB_POLL_TIMEOUT_MS,
  persistAsyncJob,
  readPersistedAsyncJobs,
  removePersistedAsyncJob,
  type AsyncAnalysisJobController,
  type AsyncAnalysisJobSnapshot,
  type AsyncJobUiState,
} from "@/hooks/use-async-analysis-job";
import { flaglensKeys } from "@/hooks/use-flaglens";
import {
  ApiError,
  flaglensApi,
  formatAsyncJobErrorMessage,
  getAuthToken,
  isAbortError,
  transformJobResultsToAnalyzeResponse,
} from "@/lib/flaglens-api";
import type { AnalysisJobResponse } from "@/lib/flaglens-types";

interface ProjectRunner {
  epoch: number;
  timerId: number | null;
  abortController: AbortController | null;
  inFlight: boolean;
}

export function AsyncAnalysisJobProvider({
  children,
  pollIntervalMs = DEFAULT_JOB_POLL_INTERVAL_MS,
  maxPollAttempts = DEFAULT_JOB_MAX_POLL_ATTEMPTS,
  timeoutMs = DEFAULT_JOB_POLL_TIMEOUT_MS,
}: {
  children: ReactNode;
  pollIntervalMs?: number;
  maxPollAttempts?: number;
  timeoutMs?: number;
}) {
  const auth = useOptionalAuthContext();
  const isAuthenticated = auth ? auth.isAuthenticated : true;
  const currentUserId = auth?.user?.user_id ?? null;
  const queryClient = useQueryClient();

  const [jobsByProject, setJobsByProject] = useState<Record<string, AsyncAnalysisJobSnapshot>>({});
  const jobsByProjectRef = useRef<Record<string, AsyncAnalysisJobSnapshot>>({});
  jobsByProjectRef.current = jobsByProject;

  const mountedRef = useRef(true);
  const authPresentRef = useRef(Boolean(auth));
  authPresentRef.current = Boolean(auth);
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;
  const currentUserIdRef = useRef<string | null>(currentUserId);
  currentUserIdRef.current = currentUserId;

  const runnersRef = useRef<Map<string, ProjectRunner>>(new Map());

  const getRunner = useCallback((projectId: string): ProjectRunner => {
    let runner = runnersRef.current.get(projectId);
    if (!runner) {
      runner = {
        epoch: 0,
        timerId: null,
        abortController: null,
        inFlight: false,
      };
      runnersRef.current.set(projectId, runner);
    }
    return runner;
  }, []);

  const setProjectSnapshot = useCallback(
    (
      projectId: string,
      updater:
        AsyncAnalysisJobSnapshot | ((prev: AsyncAnalysisJobSnapshot) => AsyncAnalysisJobSnapshot),
    ) => {
      setJobsByProject((prev) => {
        const current = prev[projectId] ?? createIdleSnapshot(projectId);
        const nextSnapshot = typeof updater === "function" ? updater(current) : updater;
        const updated = { ...prev, [projectId]: nextSnapshot };
        jobsByProjectRef.current = updated;
        return updated;
      });
    },
    [],
  );

  const deleteProjectSnapshot = useCallback((projectId: string) => {
    setJobsByProject((prev) => {
      if (!(projectId in prev)) return prev;
      const next = { ...prev };
      delete next[projectId];
      jobsByProjectRef.current = next;
      return next;
    });
  }, []);

  const cancelProjectRunner = useCallback((projectId: string) => {
    const runner = runnersRef.current.get(projectId);
    if (!runner) return;
    runner.epoch += 1;
    runner.inFlight = false;
    if (runner.timerId !== null) {
      window.clearTimeout(runner.timerId);
      runner.timerId = null;
    }
    if (runner.abortController) {
      runner.abortController.abort();
      runner.abortController = null;
    }
  }, []);

  const cancelAllRunners = useCallback(() => {
    for (const projectId of Array.from(runnersRef.current.keys())) {
      cancelProjectRunner(projectId);
    }
  }, [cancelProjectRunner]);

  const isRunCurrent = useCallback((projectId: string, epoch: number): boolean => {
    if (!mountedRef.current || !isAuthenticatedRef.current) return false;
    if (authPresentRef.current && !getAuthToken()) return false;
    return runnersRef.current.get(projectId)?.epoch === epoch;
  }, []);

  const handleFailure = useCallback(
    (
      projectId: string,
      epoch: number,
      error: unknown,
      fallbackJob?: AnalysisJobResponse | null,
      options?: { silentIfNotFound?: boolean },
    ) => {
      if (isAbortError(error) || !isRunCurrent(projectId, epoch)) {
        return;
      }
      const runner = getRunner(projectId);
      if (runner.timerId !== null) {
        window.clearTimeout(runner.timerId);
        runner.timerId = null;
      }
      runner.inFlight = false;
      removePersistedAsyncJob(projectId);

      const status = error instanceof ApiError ? error.status : null;
      if (options?.silentIfNotFound && (status === 404 || status === 403)) {
        deleteProjectSnapshot(projectId);
        return;
      }

      const nextUiState: AsyncJobUiState = status === 410 ? "expired" : "failed";

      setProjectSnapshot(projectId, (prev) => ({
        projectId,
        uiState: nextUiState,
        job: fallbackJob ?? prev.job,
        result: null,
        errorMessage: formatAsyncJobErrorMessage(error),
        errorStatus: status,
        timedOut: false,
        pollCount: prev.pollCount,
      }));
    },
    [deleteProjectSnapshot, getRunner, isRunCurrent, setProjectSnapshot],
  );

  const applyJobResults = useCallback(
    async (job: AnalysisJobResponse, projectId: string, epoch: number) => {
      const runner = getRunner(projectId);
      const controller = runner.abortController;
      if (!controller || !isRunCurrent(projectId, epoch)) return;

      try {
        const rawResults = await flaglensApi.getJobResults(job.job_id, {
          projectId,
          signal: controller.signal,
        });
        if (!isRunCurrent(projectId, epoch)) return;
        if (rawResults.project_id && rawResults.project_id !== projectId) {
          throw new ApiError(
            409,
            "Received job results belonging to a different workspace.",
            `/jobs/${job.job_id}/results`,
          );
        }

        const analyzeResponse = transformJobResultsToAnalyzeResponse(rawResults);
        queryClient.setQueryData(flaglensKeys.analysis(projectId), analyzeResponse);
        void queryClient.invalidateQueries({ queryKey: projectsQueryKey });
        void queryClient.invalidateQueries({ queryKey: flaglensKeys.health });
        void queryClient.invalidateQueries({ queryKey: flaglensKeys.flags(projectId) });
        void queryClient.invalidateQueries({ queryKey: flaglensKeys.graph(projectId) });
        void queryClient.invalidateQueries({ queryKey: flaglensKeys.risks(projectId) });
        void queryClient.invalidateQueries({ queryKey: flaglensKeys.explanations(projectId) });
        void queryClient.invalidateQueries({ queryKey: flaglensKeys.results(projectId) });

        runner.inFlight = false;
        if (runner.timerId !== null) {
          window.clearTimeout(runner.timerId);
          runner.timerId = null;
        }
        removePersistedAsyncJob(projectId);

        setProjectSnapshot(projectId, (prev) => ({
          projectId,
          uiState: "succeeded",
          job,
          result: analyzeResponse,
          errorMessage: null,
          errorStatus: null,
          timedOut: false,
          pollCount: prev.pollCount,
        }));
      } catch (error) {
        handleFailure(projectId, epoch, error, job);
      }
    },
    [getRunner, handleFailure, isRunCurrent, queryClient, setProjectSnapshot],
  );

  const processJobStatus = useCallback(
    async (
      job: AnalysisJobResponse,
      projectId: string,
      epoch: number,
      startedAtMs: number,
      attemptIndex: number,
      scheduleNext: (nextAttempt: number, lastStatus: string) => void,
    ) => {
      if (!isRunCurrent(projectId, epoch)) return;

      if (job.project_id !== projectId) {
        throw new ApiError(
          404,
          `Job '${job.job_id}' does not belong to the active workspace.`,
          `/jobs/${job.job_id}`,
        );
      }

      if (job.status === "succeeded") {
        setProjectSnapshot(projectId, (prev) => ({
          ...prev,
          projectId,
          job,
          pollCount: attemptIndex,
        }));
        await applyJobResults(job, projectId, epoch);
        return;
      }

      const runner = getRunner(projectId);

      if (job.status === "expired") {
        runner.inFlight = false;
        if (runner.timerId !== null) {
          window.clearTimeout(runner.timerId);
          runner.timerId = null;
        }
        removePersistedAsyncJob(projectId);
        setProjectSnapshot(projectId, {
          projectId,
          uiState: "expired",
          job,
          result: null,
          errorMessage:
            job.error?.message ??
            `Analysis job '${job.job_id}' expired before results were retrieved.`,
          errorStatus: null,
          timedOut: false,
          pollCount: attemptIndex,
        });
        return;
      }

      if (job.status === "failed" || job.status === "cancelled") {
        runner.inFlight = false;
        if (runner.timerId !== null) {
          window.clearTimeout(runner.timerId);
          runner.timerId = null;
        }
        removePersistedAsyncJob(projectId);
        setProjectSnapshot(projectId, {
          projectId,
          uiState: "failed",
          job,
          result: null,
          errorMessage:
            job.error?.message ?? `Analysis job '${job.job_id}' ended with '${job.status}'.`,
          errorStatus: null,
          timedOut: false,
          pollCount: attemptIndex,
        });
        return;
      }

      const startAllowed = !authPresentRef.current || Boolean(getAuthToken());
      if (startAllowed) {
        persistAsyncJob(projectId, job.job_id, currentUserIdRef.current);
      }
      const nextState: AsyncJobUiState = job.status === "running" ? "running" : "queued";
      setProjectSnapshot(projectId, (prev) => ({
        ...prev,
        projectId,
        uiState: nextState,
        job,
        errorMessage: null,
        errorStatus: null,
        timedOut: false,
        pollCount: attemptIndex,
      }));

      const elapsedMs = Date.now() - startedAtMs;
      if (attemptIndex >= maxPollAttempts || elapsedMs >= timeoutMs) {
        runner.inFlight = false;
        if (runner.abortController) {
          runner.abortController.abort();
          runner.abortController = null;
        }
        removePersistedAsyncJob(projectId);
        const seconds = Math.max(1, Math.round(timeoutMs / 1000));
        setProjectSnapshot(projectId, (prev) => ({
          ...prev,
          projectId,
          uiState: "failed",
          errorMessage: `Async analysis timed out after ${seconds}s while job ${job.job_id} remained '${job.status}'. Ensure Redis and the FlagLens worker are running and try again.`,
          errorStatus: null,
          timedOut: true,
        }));
        return;
      }

      scheduleNext(attemptIndex, job.status);
    },
    [applyJobResults, getRunner, isRunCurrent, maxPollAttempts, setProjectSnapshot, timeoutMs],
  );

  const schedulePoll = useCallback(
    (
      jobId: string,
      projectId: string,
      epoch: number,
      startedAtMs: number,
      attemptIndex: number,
      lastStatus: string,
    ) => {
      if (!isRunCurrent(projectId, epoch)) return;
      const runner = getRunner(projectId);
      if (runner.timerId !== null) {
        window.clearTimeout(runner.timerId);
        runner.timerId = null;
      }

      const elapsedMs = Date.now() - startedAtMs;
      if (attemptIndex >= maxPollAttempts || elapsedMs >= timeoutMs) {
        runner.inFlight = false;
        if (runner.abortController) {
          runner.abortController.abort();
          runner.abortController = null;
        }
        removePersistedAsyncJob(projectId);
        const seconds = Math.max(1, Math.round(timeoutMs / 1000));
        setProjectSnapshot(projectId, (prev) => ({
          ...prev,
          projectId,
          uiState: "failed",
          errorMessage: `Async analysis timed out after ${seconds}s while job ${jobId} remained '${lastStatus}'. Ensure Redis and the FlagLens worker are running and try again.`,
          errorStatus: null,
          timedOut: true,
        }));
        return;
      }

      runner.timerId = window.setTimeout(() => {
        runner.timerId = null;
        const controller = runner.abortController;
        if (!controller || !isRunCurrent(projectId, epoch)) return;

        void (async () => {
          try {
            const job = await flaglensApi.getJobStatus(jobId, {
              projectId,
              signal: controller.signal,
            });
            await processJobStatus(
              job,
              projectId,
              epoch,
              startedAtMs,
              attemptIndex + 1,
              (nextAttempt, statusText) => {
                schedulePoll(jobId, projectId, epoch, startedAtMs, nextAttempt, statusText);
              },
            );
          } catch (error) {
            handleFailure(projectId, epoch, error);
          }
        })();
      }, pollIntervalMs);
    },
    [
      getRunner,
      handleFailure,
      isRunCurrent,
      maxPollAttempts,
      pollIntervalMs,
      processJobStatus,
      setProjectSnapshot,
      timeoutMs,
    ],
  );

  const startAsyncAnalysis = useCallback(
    async (projectId: string | null) => {
      if (!isAuthenticatedRef.current || !projectId) {
        return;
      }
      const runner = getRunner(projectId);
      if (runner.inFlight) {
        return;
      }

      if (runner.timerId !== null) {
        window.clearTimeout(runner.timerId);
        runner.timerId = null;
      }
      if (runner.abortController) {
        runner.abortController.abort();
      }
      const controller = new AbortController();
      runner.abortController = controller;
      runner.epoch += 1;
      const epoch = runner.epoch;
      runner.inFlight = true;

      setProjectSnapshot(projectId, {
        projectId,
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
          projectId,
          idempotencyKey: createIdempotencyKey(),
          signal: controller.signal,
        });
        await processJobStatus(
          submitted,
          projectId,
          epoch,
          startedAtMs,
          0,
          (nextAttempt, statusText) => {
            schedulePoll(submitted.job_id, projectId, epoch, startedAtMs, nextAttempt, statusText);
          },
        );
      } catch (error) {
        handleFailure(projectId, epoch, error);
      }
    },
    [getRunner, handleFailure, processJobStatus, schedulePoll, setProjectSnapshot],
  );

  const resetJobForProject = useCallback(
    (projectId: string | null) => {
      if (!projectId) return;
      cancelProjectRunner(projectId);
      removePersistedAsyncJob(projectId);
      deleteProjectSnapshot(projectId);
    },
    [cancelProjectRunner, deleteProjectSnapshot],
  );

  const clearProjectJob = useCallback(
    (projectId: string) => {
      cancelProjectRunner(projectId);
      removePersistedAsyncJob(projectId);
      deleteProjectSnapshot(projectId);
    },
    [cancelProjectRunner, deleteProjectSnapshot],
  );

  // Clear all user-owned job state, timers, and persisted recovery entries on logout.
  useEffect(() => {
    if (!isAuthenticated) {
      cancelAllRunners();
      clearAllPersistedAsyncJobs();
      jobsByProjectRef.current = {};
      setJobsByProject({});
    }
  }, [isAuthenticated, cancelAllRunners]);

  // Safely recover any in-progress persisted job after page reload using GET /jobs/{id}.
  useEffect(() => {
    if (!isAuthenticated) return;
    const persisted = readPersistedAsyncJobs();
    const entries = Object.entries(persisted);
    if (entries.length === 0) return;

    for (const [projectId, entry] of entries) {
      if (entry.ownerId && currentUserId && entry.ownerId !== currentUserId) {
        removePersistedAsyncJob(projectId);
        continue;
      }
      const runner = getRunner(projectId);
      const existing = jobsByProjectRef.current[projectId];
      if (runner.inFlight || (existing && existing.uiState !== "idle")) {
        continue;
      }

      const controller = new AbortController();
      runner.abortController = controller;
      runner.epoch += 1;
      const epoch = runner.epoch;
      runner.inFlight = true;
      const startedAtMs = Date.now();

      setProjectSnapshot(projectId, {
        projectId,
        uiState: "queued",
        job: null,
        result: null,
        errorMessage: null,
        errorStatus: null,
        timedOut: false,
        pollCount: 0,
      });

      void (async () => {
        try {
          const recovered = await flaglensApi.getJobStatus(entry.jobId, {
            projectId,
            signal: controller.signal,
          });
          await processJobStatus(
            recovered,
            projectId,
            epoch,
            startedAtMs,
            0,
            (nextAttempt, statusText) => {
              schedulePoll(
                recovered.job_id,
                projectId,
                epoch,
                startedAtMs,
                nextAttempt,
                statusText,
              );
            },
          );
        } catch (error) {
          handleFailure(projectId, epoch, error, null, { silentIfNotFound: true });
        }
      })();
    }
  }, [
    isAuthenticated,
    currentUserId,
    getRunner,
    handleFailure,
    processJobStatus,
    schedulePoll,
    setProjectSnapshot,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelAllRunners();
    };
  }, [cancelAllRunners]);

  const contextValue = useMemo(
    () => ({
      getController: (projectId: string | null): AsyncAnalysisJobController => {
        const snapshot =
          projectId && jobsByProject[projectId]
            ? jobsByProject[projectId]
            : createIdleSnapshot(projectId);
        const isActive =
          snapshot.uiState === "submitting" ||
          snapshot.uiState === "queued" ||
          snapshot.uiState === "running";
        return {
          ...snapshot,
          isActive,
          startAsyncAnalysis: (overrideProjectId?: string) =>
            startAsyncAnalysis(overrideProjectId ?? projectId),
          resetJobState: () => resetJobForProject(projectId),
        };
      },
      clearProjectJob,
    }),
    [clearProjectJob, jobsByProject, resetJobForProject, startAsyncAnalysis],
  );

  return <AsyncJobContext.Provider value={contextValue}>{children}</AsyncJobContext.Provider>;
}
