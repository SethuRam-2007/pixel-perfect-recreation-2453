import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useOptionalAuthContext } from "@/components/flaglens/auth-context";
import { projectsQueryKey, useProjectContext } from "@/components/flaglens/project-context";
import { useOptionalAsyncJobContext } from "@/hooks/use-async-analysis-job";
import { flaglensApi, isNotFoundError, SAMPLE_PROJECT_ID } from "@/lib/flaglens-api";
import type {
  AnalyzeResponse,
  DeleteProjectResponse,
  ExplanationsResponse,
  FlagsResponse,
  GeneratedTestsResponse,
  GraphResponse,
  HealthResponse,
  ProjectsListResponse,
  RisksResponse,
  UploadProjectResponse,
  VerificationResultsResponse,
} from "@/lib/flaglens-types";

const UNSELECTED_KEY = "__no_project__";

export const flaglensKeys = {
  health: ["flaglens", "health"] as const,
  analysis: (projectId: string | null) =>
    ["flaglens", projectId ?? UNSELECTED_KEY, "analysis"] as const,
  flags: (projectId: string | null) => ["flaglens", projectId ?? UNSELECTED_KEY, "flags"] as const,
  graph: (projectId: string | null) => ["flaglens", projectId ?? UNSELECTED_KEY, "graph"] as const,
  risks: (projectId: string | null) => ["flaglens", projectId ?? UNSELECTED_KEY, "risks"] as const,
  generatedTests: (projectId: string | null) =>
    ["flaglens", projectId ?? UNSELECTED_KEY, "generatedTests"] as const,
  results: (projectId: string | null) =>
    ["flaglens", projectId ?? UNSELECTED_KEY, "results"] as const,
  explanations: (projectId: string | null) =>
    ["flaglens", projectId ?? UNSELECTED_KEY, "explanations"] as const,
};

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("The operation was aborted.", "AbortError");
  }
}

export function useHealthQuery() {
  return useQuery<HealthResponse>({
    queryKey: flaglensKeys.health,
    queryFn: flaglensApi.getHealth,
    retry: false,
    staleTime: 15_000,
  });
}

export function useAnalysisSummaryQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  const queryClient = useQueryClient();
  return useQuery<AnalyzeResponse | null>({
    queryKey: flaglensKeys.analysis(selectedProjectId),
    queryFn: async () => {
      if (!selectedProjectId) return null;
      return (
        queryClient.getQueryData<AnalyzeResponse | null>(
          flaglensKeys.analysis(selectedProjectId),
        ) ?? null
      );
    },
    enabled: isAuthenticated && Boolean(selectedProjectId),
    staleTime: Infinity,
  });
}

export function useFlagsQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  return useQuery<FlagsResponse | null>({
    queryKey: flaglensKeys.flags(selectedProjectId),
    queryFn: async ({ signal }) => {
      if (!selectedProjectId) return null;
      try {
        const res = await flaglensApi.getFlags(selectedProjectId, { signal });
        throwIfAborted(signal);
        return res;
      } catch (error) {
        if (isNotFoundError(error)) {
          return null;
        }
        throw error;
      }
    },
    enabled: isAuthenticated && Boolean(selectedProjectId),
    retry: false,
    staleTime: 30_000,
  });
}

export function useGraphQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  return useQuery<GraphResponse | null>({
    queryKey: flaglensKeys.graph(selectedProjectId),
    queryFn: async ({ signal }) => {
      if (!selectedProjectId) return null;
      try {
        const res = await flaglensApi.getGraph(selectedProjectId, { signal });
        throwIfAborted(signal);
        return res;
      } catch (error) {
        if (isNotFoundError(error)) {
          return null;
        }
        throw error;
      }
    },
    enabled: isAuthenticated && Boolean(selectedProjectId),
    retry: false,
    staleTime: 30_000,
  });
}

export function useRisksQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  return useQuery<RisksResponse | null>({
    queryKey: flaglensKeys.risks(selectedProjectId),
    queryFn: async ({ signal }) => {
      if (!selectedProjectId) return null;
      try {
        const res = await flaglensApi.getRisks(selectedProjectId, { signal });
        throwIfAborted(signal);
        return res;
      } catch (error) {
        if (isNotFoundError(error)) {
          return null;
        }
        throw error;
      }
    },
    enabled: isAuthenticated && Boolean(selectedProjectId),
    retry: false,
    staleTime: 30_000,
  });
}

export function useGeneratedTestsQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  const queryClient = useQueryClient();
  return useQuery<GeneratedTestsResponse | null>({
    queryKey: flaglensKeys.generatedTests(selectedProjectId),
    queryFn: async () => {
      if (!selectedProjectId) return null;
      return (
        queryClient.getQueryData<GeneratedTestsResponse | null>(
          flaglensKeys.generatedTests(selectedProjectId),
        ) ?? null
      );
    },
    enabled: isAuthenticated && Boolean(selectedProjectId),
    staleTime: Infinity,
  });
}

export function useResultsQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  return useQuery<VerificationResultsResponse | null>({
    queryKey: flaglensKeys.results(selectedProjectId),
    queryFn: async ({ signal }) => {
      if (!selectedProjectId) return null;
      try {
        const res = await flaglensApi.getResults(selectedProjectId, { signal });
        throwIfAborted(signal);
        return res;
      } catch (error) {
        if (isNotFoundError(error)) {
          return null;
        }
        throw error;
      }
    },
    enabled: isAuthenticated && Boolean(selectedProjectId),
    retry: false,
    staleTime: 30_000,
  });
}

export function useExplanationsQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  return useQuery<ExplanationsResponse | null>({
    queryKey: flaglensKeys.explanations(selectedProjectId),
    queryFn: async ({ signal }) => {
      if (!selectedProjectId) return null;
      try {
        const res = await flaglensApi.getExplanations(selectedProjectId, { signal });
        throwIfAborted(signal);
        return res;
      } catch (error) {
        if (isNotFoundError(error)) {
          return null;
        }
        throw error;
      }
    },
    enabled: isAuthenticated && Boolean(selectedProjectId),
    retry: false,
    staleTime: 30_000,
  });
}

export function useUploadProjectMutation() {
  const queryClient = useQueryClient();
  const { setSelectedProjectId } = useProjectContext();
  return useMutation<UploadProjectResponse, Error, { file: File; projectName?: string }>({
    mutationFn: ({ file, projectName }) => flaglensApi.uploadProject(file, projectName),
    onSuccess: (data) => {
      queryClient.setQueryData<ProjectsListResponse>(projectsQueryKey, (prev) => {
        const summary: import("@/lib/flaglens-types").ProjectSummary = {
          project_id: data.project_id,
          project_name: data.project_name,
          archive_filename: data.archive_filename,
          source_type: "uploaded",
          execution_allowed: false,
          upload_status: data.upload_status,
          uploaded_at: new Date().toISOString(),
          accepted_python_files: data.accepted_python_files,
          accepted_files: data.accepted_files,
          skipped_files: data.skipped_files,
          warnings: data.warnings,
          validation_errors: data.validation_errors,
          total_bytes: 0,
          total_lines: null,
          analysis_status: "pending",
          static_analysis_status: "Pending",
          runtime_verification_status: "Not Executed",
          analyzed_at: null,
          analysis_error: null,
          evaluation: null,
        };
        if (!prev) {
          return { total: 1, projects: [summary] };
        }
        const filtered = prev.projects.filter((p) => p.project_id !== data.project_id);
        return { total: filtered.length + 1, projects: [summary, ...filtered] };
      });
      setSelectedProjectId(data.project_id);
      void queryClient.invalidateQueries({ queryKey: projectsQueryKey });
    },
  });
}

export function useAnalyzeMutation() {
  const { selectedProjectId, getSelectedProjectId } = useProjectContext();
  const queryClient = useQueryClient();
  const currentProjectRef = useRef<string | null>(selectedProjectId);
  currentProjectRef.current = selectedProjectId;
  const getLiveProjectId = () =>
    getSelectedProjectId ? getSelectedProjectId() : currentProjectRef.current;
  const abortRef = useRef<AbortController | null>(null);
  const requestEpochRef = useRef(0);
  const activeTargetProjectRef = useRef<string | null>(null);
  const inFlightPromiseRef = useRef<{
    projectId: string;
    promise: Promise<AnalyzeResponse>;
  } | null>(null);
  const completedProjectRef = useRef<string | null>(null);

  const mutation = useMutation<
    AnalyzeResponse,
    Error,
    { projectId?: string; sourceDir?: string } | undefined
  >({
    mutationFn: async (opts) => {
      const targetId = opts?.projectId ?? getLiveProjectId();
      if (!targetId) {
        throw new Error("Select or upload a Python project before running analysis.");
      }

      if (
        inFlightPromiseRef.current &&
        inFlightPromiseRef.current.projectId === targetId &&
        abortRef.current &&
        !abortRef.current.signal.aborted
      ) {
        return inFlightPromiseRef.current.promise;
      }

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      activeTargetProjectRef.current = targetId;
      requestEpochRef.current += 1;
      const epoch = requestEpochRef.current;

      const runPromise = (async () => {
        try {
          const data = await flaglensApi.analyze({
            projectId: targetId,
            ...(opts?.sourceDir ? { sourceDir: opts.sourceDir } : {}),
            signal: controller.signal,
          });

          if (
            controller.signal.aborted ||
            requestEpochRef.current !== epoch ||
            getLiveProjectId() !== targetId
          ) {
            throw new DOMException("Stale project analysis ignored.", "AbortError");
          }
          return data;
        } finally {
          if (requestEpochRef.current === epoch && abortRef.current === controller) {
            abortRef.current = null;
            activeTargetProjectRef.current = null;
            inFlightPromiseRef.current = null;
          }
        }
      })();

      inFlightPromiseRef.current = { projectId: targetId, promise: runPromise };
      return runPromise;
    },
    onSuccess: async (data, vars) => {
      const targetId = vars?.projectId ?? data.project_id ?? getLiveProjectId();
      if (!targetId || getLiveProjectId() !== targetId) {
        return;
      }
      completedProjectRef.current = targetId;
      await queryClient.cancelQueries({ queryKey: projectsQueryKey });
      if (getLiveProjectId() !== targetId) {
        return;
      }
      queryClient.setQueryData(flaglensKeys.analysis(targetId), data);
      queryClient.setQueryData<ProjectsListResponse>(projectsQueryKey, (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          projects: prev.projects.map((project) =>
            project.project_id === targetId
              ? {
                  ...project,
                  analysis_status: "completed",
                  static_analysis_status: "Completed",
                  runtime_verification_status:
                    project.source_type === "sample"
                      ? project.runtime_verification_status
                      : "Not Executed",
                  analyzed_at: new Date().toISOString(),
                  analysis_error: null,
                  ...(data.evaluation
                    ? {
                        evaluation: data.evaluation,
                        total_lines: data.evaluation.total_lines ?? project.total_lines,
                      }
                    : {}),
                }
              : project,
          ),
        };
      });
      void queryClient.invalidateQueries({ queryKey: projectsQueryKey });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.health });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.flags(targetId) });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.graph(targetId) });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.risks(targetId) });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.explanations(targetId) });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.results(targetId) });
    },
    onError: async (error, vars) => {
      if (error.name === "AbortError") {
        return;
      }
      const targetId = vars?.projectId ?? getLiveProjectId();
      if (!targetId || getLiveProjectId() !== targetId) {
        return;
      }
      completedProjectRef.current = targetId;
      await queryClient.cancelQueries({ queryKey: projectsQueryKey });
      if (getLiveProjectId() !== targetId) {
        return;
      }
      queryClient.setQueryData<ProjectsListResponse>(projectsQueryKey, (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          projects: prev.projects.map((project) =>
            project.project_id === targetId
              ? {
                  ...project,
                  analysis_status: "failed",
                  static_analysis_status: "Failed",
                  analysis_error: error.message || "Static analysis failed.",
                }
              : project,
          ),
        };
      });
      void queryClient.invalidateQueries({ queryKey: projectsQueryKey });
    },
  });

  useEffect(() => {
    const activeTarget = activeTargetProjectRef.current;
    if (activeTarget && selectedProjectId === activeTarget) {
      // Newly uploaded project was just selected right as its auto-analysis started; keep it alive.
      return;
    }

    if (
      !activeTarget &&
      completedProjectRef.current &&
      selectedProjectId === completedProjectRef.current
    ) {
      return;
    }

    requestEpochRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    activeTargetProjectRef.current = null;
    inFlightPromiseRef.current = null;
    completedProjectRef.current = null;
    mutation.reset();
    // Reset only when active workspace changes to a different project so previous status/errors do not leak.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId]);

  return mutation;
}

export function useGenerateTestsMutation() {
  const { selectedProjectId } = useProjectContext();
  const queryClient = useQueryClient();
  const currentProjectRef = useRef<string | null>(selectedProjectId);
  currentProjectRef.current = selectedProjectId;
  const abortRef = useRef<AbortController | null>(null);

  const mutation = useMutation<GeneratedTestsResponse, Error, void>({
    mutationFn: async () => {
      const targetId = currentProjectRef.current;
      if (targetId !== SAMPLE_PROJECT_ID) {
        throw new Error("Test generation is restricted to the trusted bundled sample application.");
      }
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      const data = await flaglensApi.generateTests(targetId, { signal: controller.signal });
      if (controller.signal.aborted || currentProjectRef.current !== targetId) {
        throw new DOMException("Stale test generation ignored.", "AbortError");
      }
      return data;
    },
    onSuccess: (data) => {
      if (currentProjectRef.current !== SAMPLE_PROJECT_ID) return;
      queryClient.setQueryData(flaglensKeys.generatedTests(SAMPLE_PROJECT_ID), data);
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.risks(SAMPLE_PROJECT_ID) });
    },
  });

  useEffect(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    mutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId]);

  return mutation;
}

export function useRunTestsMutation() {
  const { selectedProjectId } = useProjectContext();
  const queryClient = useQueryClient();
  const currentProjectRef = useRef<string | null>(selectedProjectId);
  currentProjectRef.current = selectedProjectId;
  const abortRef = useRef<AbortController | null>(null);

  const mutation = useMutation<VerificationResultsResponse, Error, void>({
    mutationFn: async () => {
      const targetId = currentProjectRef.current;
      if (targetId !== SAMPLE_PROJECT_ID) {
        throw new Error(
          "Runtime test execution is restricted to the trusted bundled sample application.",
        );
      }
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      const data = await flaglensApi.runTests(targetId, { signal: controller.signal });
      if (controller.signal.aborted || currentProjectRef.current !== targetId) {
        throw new DOMException("Stale test execution ignored.", "AbortError");
      }
      return data;
    },
    onSuccess: (data) => {
      if (currentProjectRef.current !== SAMPLE_PROJECT_ID) return;
      queryClient.setQueryData(flaglensKeys.results(SAMPLE_PROJECT_ID), data);
      void queryClient.invalidateQueries({ queryKey: projectsQueryKey });
      void queryClient.invalidateQueries({
        queryKey: flaglensKeys.explanations(SAMPLE_PROJECT_ID),
      });
    },
  });

  useEffect(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    mutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId]);

  return mutation;
}

export function useDeleteProjectMutation() {
  const { selectedProjectId, setSelectedProjectId } = useProjectContext();
  const optionalAsyncJob = useOptionalAsyncJobContext();
  const queryClient = useQueryClient();
  const selectedRef = useRef<string | null>(selectedProjectId);
  selectedRef.current = selectedProjectId;

  return useMutation<DeleteProjectResponse, Error, string>({
    mutationFn: (projectId) => flaglensApi.deleteProject(projectId),
    onMutate: async (projectId) => {
      await queryClient.cancelQueries({ queryKey: ["flaglens", projectId] });
    },
    onSuccess: (_data, projectId) => {
      optionalAsyncJob?.clearProjectJob(projectId);
      if (selectedRef.current === projectId) {
        setSelectedProjectId(null);
      }
      queryClient.removeQueries({ queryKey: ["flaglens", projectId] });
      queryClient.setQueryData<ProjectsListResponse>(projectsQueryKey, (prev) => {
        if (!prev) return prev;
        const filtered = prev.projects.filter((p) => p.project_id !== projectId);
        return { total: filtered.length, projects: filtered };
      });
      void queryClient.invalidateQueries({ queryKey: projectsQueryKey });
    },
  });
}
