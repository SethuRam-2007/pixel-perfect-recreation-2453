import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useOptionalAuthContext } from "@/components/flaglens/auth-context";
import { flaglensApi, SAMPLE_PROJECT_ID } from "@/lib/flaglens-api";
import type { ProjectSummary, ProjectsListResponse } from "@/lib/flaglens-types";

const STORAGE_KEY = "flaglens.selectedProjectId";

interface ProjectContextValue {
  selectedProjectId: string | null;
  getSelectedProjectId?: () => string | null;
  setSelectedProjectId: (projectId: string | null) => void;
  selectSampleProject: () => void;
  projects: ProjectSummary[];
  selectedProject: ProjectSummary | null;
  hasSelectedProject: boolean;
  isSampleProject: boolean;
  isUploadedProject: boolean;
  isLoadingProjects: boolean;
  refetchProjects: () => void;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export const projectsQueryKey = ["flaglens", "projects"] as const;

export function ProjectProvider({ children }: { children: ReactNode }) {
  const auth = useOptionalAuthContext();
  const isAuthenticated = auth ? auth.isAuthenticated : true;
  const queryClient = useQueryClient();
  const [selectedProjectId, setSelectedProjectIdState] = useState<string | null>(null);
  const selectedProjectRef = useRef<string | null>(selectedProjectId);
  selectedProjectRef.current = selectedProjectId;

  useEffect(() => {
    if (!isAuthenticated) {
      selectedProjectRef.current = null;
      setSelectedProjectIdState(null);
      try {
        window.sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors in restricted environments.
      }
      return;
    }
    try {
      const saved = window.sessionStorage.getItem(STORAGE_KEY);
      if (saved && saved.trim().length > 0) {
        const trimmed = saved.trim();
        selectedProjectRef.current = trimmed;
        setSelectedProjectIdState(trimmed);
      } else {
        selectedProjectRef.current = null;
        setSelectedProjectIdState(null);
      }
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }, [isAuthenticated]);

  const projectsQuery = useQuery<ProjectsListResponse>({
    queryKey: projectsQueryKey,
    queryFn: ({ signal }) => flaglensApi.listProjects({ signal }),
    enabled: isAuthenticated,
    retry: false,
    staleTime: 10_000,
  });

  const projects = useMemo(() => projectsQuery.data?.projects ?? [], [projectsQuery.data]);

  useEffect(() => {
    if (!projectsQuery.data || projectsQuery.isFetching || !selectedProjectId) return;
    const exists = projects.some((p) => p.project_id === selectedProjectId);
    if (!exists) {
      setSelectedProjectIdState(null);
      try {
        window.sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors.
      }
    }
  }, [projectsQuery.data, projectsQuery.isFetching, projects, selectedProjectId]);

  const setSelectedProjectId = useCallback(
    (projectId: string | null) => {
      const nextId = projectId && projectId.trim().length > 0 ? projectId.trim() : null;
      const prevId = selectedProjectRef.current;
      if (prevId && prevId !== nextId) {
        void queryClient.cancelQueries({ queryKey: ["flaglens", prevId] });
      }
      selectedProjectRef.current = nextId;
      setSelectedProjectIdState(nextId);
      try {
        if (nextId) {
          window.sessionStorage.setItem(STORAGE_KEY, nextId);
        } else {
          window.sessionStorage.removeItem(STORAGE_KEY);
        }
      } catch {
        // Ignore storage errors.
      }
    },
    [queryClient],
  );

  const selectSampleProject = useCallback(() => {
    setSelectedProjectId(SAMPLE_PROJECT_ID);
  }, [setSelectedProjectId]);

  const selectedProject = useMemo(
    () =>
      selectedProjectId
        ? (projects.find((item) => item.project_id === selectedProjectId) ?? null)
        : null,
    [projects, selectedProjectId],
  );

  const hasSelectedProject = selectedProjectId !== null;
  const isSampleProject = selectedProjectId === SAMPLE_PROJECT_ID;
  const isUploadedProject = selectedProjectId !== null && selectedProjectId !== SAMPLE_PROJECT_ID;

  const getSelectedProjectId = useCallback(() => selectedProjectRef.current, []);

  const value: ProjectContextValue = {
    selectedProjectId,
    getSelectedProjectId,
    setSelectedProjectId,
    selectSampleProject,
    projects,
    selectedProject,
    hasSelectedProject,
    isSampleProject,
    isUploadedProject,
    isLoadingProjects: projectsQuery.isLoading,
    refetchProjects: () => {
      void projectsQuery.refetch();
    },
  };

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProjectContext(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) {
    throw new Error("useProjectContext must be used inside ProjectProvider.");
  }
  return ctx;
}
