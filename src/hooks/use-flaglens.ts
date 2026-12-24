import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useOptionalAuthContext } from "@/components/flaglens/auth-context";
import { projectsQueryKey, useProjectContext } from "@/components/flaglens/project-context";
import { flaglensApi, isNotFoundError, SAMPLE_PROJECT_ID } from "@/lib/flaglens-api";
import type {
  AnalyzeResponse,
  DeleteProjectResponse,
  ExplanationsResponse,
  FlagsResponse,
  GeneratedTestsResponse,
  GraphResponse,
  HealthResponse,
  RisksResponse,
  UploadProjectResponse,
  VerificationResultsResponse,
} from "@/lib/flaglens-types";

export const flaglensKeys = {
  health: ["flaglens", "health"] as const,
  analysis: (projectId: string) => ["flaglens", projectId, "analysis"] as const,
  flags: (projectId: string) => ["flaglens", projectId, "flags"] as const,
  graph: (projectId: string) => ["flaglens", projectId, "graph"] as const,
  risks: (projectId: string) => ["flaglens", projectId, "risks"] as const,
  generatedTests: (projectId: string) => ["flaglens", projectId, "generatedTests"] as const,
  results: (projectId: string) => ["flaglens", projectId, "results"] as const,
  explanations: (projectId: string) => ["flaglens", projectId, "explanations"] as const,
};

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
  const queryClient = useQueryClient();
  return useQuery<AnalyzeResponse | null>({
    queryKey: flaglensKeys.analysis(selectedProjectId),
    queryFn: async () =>
      queryClient.getQueryData<AnalyzeResponse | null>(flaglensKeys.analysis(selectedProjectId)) ??
      null,
    enabled: false,
    staleTime: Infinity,
  });
}

export function useFlagsQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  return useQuery<FlagsResponse | null>({
    queryKey: flaglensKeys.flags(selectedProjectId),
    queryFn: async () => {
      try {
        return await flaglensApi.getFlags(selectedProjectId);
      } catch (error) {
        if (isNotFoundError(error) && selectedProjectId !== SAMPLE_PROJECT_ID) {
          return null;
        }
        throw error;
      }
    },
    enabled: isAuthenticated,
    retry: false,
    staleTime: 30_000,
  });
}

export function useGraphQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  return useQuery<GraphResponse | null>({
    queryKey: flaglensKeys.graph(selectedProjectId),
    queryFn: async () => {
      try {
        return await flaglensApi.getGraph(selectedProjectId);
      } catch (error) {
        if (isNotFoundError(error) && selectedProjectId !== SAMPLE_PROJECT_ID) {
          return null;
        }
        throw error;
      }
    },
    enabled: isAuthenticated,
    retry: false,
    staleTime: 30_000,
  });
}

export function useRisksQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  return useQuery<RisksResponse | null>({
    queryKey: flaglensKeys.risks(selectedProjectId),
    queryFn: async () => {
      try {
        return await flaglensApi.getRisks(selectedProjectId);
      } catch (error) {
        if (isNotFoundError(error) && selectedProjectId !== SAMPLE_PROJECT_ID) {
          return null;
        }
        throw error;
      }
    },
    enabled: isAuthenticated,
    retry: false,
    staleTime: 30_000,
  });
}

export function useGeneratedTestsQuery() {
  const { selectedProjectId } = useProjectContext();
  const queryClient = useQueryClient();
  return useQuery<GeneratedTestsResponse | null>({
    queryKey: flaglensKeys.generatedTests(selectedProjectId),
    queryFn: async () =>
      queryClient.getQueryData<GeneratedTestsResponse | null>(
        flaglensKeys.generatedTests(selectedProjectId),
      ) ?? null,
    enabled: false,
    staleTime: Infinity,
  });
}

export function useResultsQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  return useQuery<VerificationResultsResponse | null>({
    queryKey: flaglensKeys.results(selectedProjectId),
    queryFn: async () => {
      try {
        return await flaglensApi.getResults(selectedProjectId);
      } catch (error) {
        if (isNotFoundError(error)) {
          return null;
        }
        throw error;
      }
    },
    enabled: isAuthenticated,
    retry: false,
    staleTime: 30_000,
  });
}

export function useExplanationsQuery() {
  const { selectedProjectId } = useProjectContext();
  const isAuthenticated = useOptionalAuthContext()?.isAuthenticated ?? true;
  return useQuery<ExplanationsResponse | null>({
    queryKey: flaglensKeys.explanations(selectedProjectId),
    queryFn: async () => {
      try {
        return await flaglensApi.getExplanations(selectedProjectId);
      } catch (error) {
        if (isNotFoundError(error)) {
          return null;
        }
        throw error;
      }
    },
    enabled: isAuthenticated,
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
      queryClient.setQueryData<import("@/lib/flaglens-types").ProjectsListResponse>(
        projectsQueryKey,
        (prev) => {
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
        },
      );
      setSelectedProjectId(data.project_id);
      void queryClient.invalidateQueries({ queryKey: projectsQueryKey });
    },
  });
}

export function useAnalyzeMutation() {
  const { selectedProjectId } = useProjectContext();
  const queryClient = useQueryClient();
  return useMutation<
    AnalyzeResponse,
    Error,
    { projectId?: string; sourceDir?: string } | undefined
  >({
    mutationFn: (opts) =>
      flaglensApi.analyze({
        projectId: opts?.projectId ?? selectedProjectId,
        ...(opts?.sourceDir ? { sourceDir: opts.sourceDir } : {}),
      }),
    onSuccess: (data, vars) => {
      const targetId = vars?.projectId ?? data.project_id ?? selectedProjectId;
      queryClient.setQueryData(flaglensKeys.analysis(targetId), data);
      void queryClient.invalidateQueries({ queryKey: projectsQueryKey });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.health });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.flags(targetId) });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.graph(targetId) });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.risks(targetId) });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.explanations(targetId) });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.results(targetId) });
    },
  });
}

export function useGenerateTestsMutation() {
  const { selectedProjectId } = useProjectContext();
  const queryClient = useQueryClient();
  return useMutation<GeneratedTestsResponse, Error, void>({
    mutationFn: () => flaglensApi.generateTests(selectedProjectId),
    onSuccess: (data) => {
      queryClient.setQueryData(flaglensKeys.generatedTests(selectedProjectId), data);
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.risks(selectedProjectId) });
    },
  });
}

export function useRunTestsMutation() {
  const { selectedProjectId } = useProjectContext();
  const queryClient = useQueryClient();
  return useMutation<VerificationResultsResponse, Error, void>({
    mutationFn: () => flaglensApi.runTests(selectedProjectId),
    onSuccess: (data) => {
      queryClient.setQueryData(flaglensKeys.results(selectedProjectId), data);
      void queryClient.invalidateQueries({ queryKey: projectsQueryKey });
      void queryClient.invalidateQueries({
        queryKey: flaglensKeys.explanations(selectedProjectId),
      });
    },
  });
}

export function useDeleteProjectMutation() {
  const { setSelectedProjectId } = useProjectContext();
  const queryClient = useQueryClient();
  return useMutation<DeleteProjectResponse, Error, string>({
    mutationFn: (projectId) => flaglensApi.deleteProject(projectId),
    onSuccess: (_data, projectId) => {
      setSelectedProjectId(SAMPLE_PROJECT_ID);
      queryClient.removeQueries({ queryKey: ["flaglens", projectId] });
      void queryClient.invalidateQueries({ queryKey: projectsQueryKey });
    },
  });
}
