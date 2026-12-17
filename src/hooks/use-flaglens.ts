import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { flaglensApi, isNotFoundError } from "@/lib/flaglens-api";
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

export const flaglensKeys = {
  health: ["flaglens", "health"] as const,
  analysis: ["flaglens", "analysis"] as const,
  flags: ["flaglens", "flags"] as const,
  graph: ["flaglens", "graph"] as const,
  risks: ["flaglens", "risks"] as const,
  generatedTests: ["flaglens", "generatedTests"] as const,
  results: ["flaglens", "results"] as const,
  explanations: ["flaglens", "explanations"] as const,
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
  const queryClient = useQueryClient();
  return useQuery<AnalyzeResponse | null>({
    queryKey: flaglensKeys.analysis,
    queryFn: async () =>
      queryClient.getQueryData<AnalyzeResponse | null>(flaglensKeys.analysis) ?? null,
    enabled: false,
    staleTime: Infinity,
  });
}

export function useFlagsQuery() {
  return useQuery<FlagsResponse>({
    queryKey: flaglensKeys.flags,
    queryFn: flaglensApi.getFlags,
    retry: false,
    staleTime: 30_000,
  });
}

export function useGraphQuery() {
  return useQuery<GraphResponse>({
    queryKey: flaglensKeys.graph,
    queryFn: flaglensApi.getGraph,
    retry: false,
    staleTime: 30_000,
  });
}

export function useRisksQuery() {
  return useQuery<RisksResponse>({
    queryKey: flaglensKeys.risks,
    queryFn: flaglensApi.getRisks,
    retry: false,
    staleTime: 30_000,
  });
}

export function useGeneratedTestsQuery() {
  const queryClient = useQueryClient();
  return useQuery<GeneratedTestsResponse | null>({
    queryKey: flaglensKeys.generatedTests,
    queryFn: async () =>
      queryClient.getQueryData<GeneratedTestsResponse | null>(flaglensKeys.generatedTests) ?? null,
    enabled: false,
    staleTime: Infinity,
  });
}

export function useResultsQuery() {
  return useQuery<VerificationResultsResponse | null>({
    queryKey: flaglensKeys.results,
    queryFn: async () => {
      try {
        return await flaglensApi.getResults();
      } catch (error) {
        if (isNotFoundError(error)) {
          return null;
        }
        throw error;
      }
    },
    retry: false,
    staleTime: 30_000,
  });
}

export function useExplanationsQuery() {
  return useQuery<ExplanationsResponse | null>({
    queryKey: flaglensKeys.explanations,
    queryFn: async () => {
      try {
        return await flaglensApi.getExplanations();
      } catch (error) {
        if (isNotFoundError(error)) {
          return null;
        }
        throw error;
      }
    },
    retry: false,
    staleTime: 30_000,
  });
}

export function useAnalyzeMutation() {
  const queryClient = useQueryClient();
  return useMutation<AnalyzeResponse, Error, string | undefined>({
    mutationFn: (sourceDir?: string) => flaglensApi.analyze(sourceDir),
    onSuccess: (data) => {
      queryClient.setQueryData(flaglensKeys.analysis, data);
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.health });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.flags });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.graph });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.risks });
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.explanations });
    },
  });
}

export function useGenerateTestsMutation() {
  const queryClient = useQueryClient();
  return useMutation<GeneratedTestsResponse, Error, void>({
    mutationFn: () => flaglensApi.generateTests(),
    onSuccess: (data) => {
      queryClient.setQueryData(flaglensKeys.generatedTests, data);
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.risks });
    },
  });
}

export function useRunTestsMutation() {
  const queryClient = useQueryClient();
  return useMutation<VerificationResultsResponse, Error, void>({
    mutationFn: () => flaglensApi.runTests(),
    onSuccess: (data) => {
      queryClient.setQueryData(flaglensKeys.results, data);
      void queryClient.invalidateQueries({ queryKey: flaglensKeys.explanations });
    },
  });
}
