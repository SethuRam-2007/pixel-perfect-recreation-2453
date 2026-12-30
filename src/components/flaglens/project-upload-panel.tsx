import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileArchive,
  FolderGit2,
  Loader2,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";

import { useProjectContext } from "@/components/flaglens/project-context";
import { Panel, SectionHeading } from "@/components/flaglens/visuals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useAnalyzeMutation,
  useDeleteProjectMutation,
  useFlagsQuery,
  useGraphQuery,
  useRisksQuery,
  useUploadProjectMutation,
} from "@/hooks/use-flaglens";
import {
  useAsyncAnalysisJob,
  type AsyncAnalysisJobController,
} from "@/hooks/use-async-analysis-job";
import { ApiError, formatDeleteProjectErrorMessage, getErrorMessage } from "@/lib/flaglens-api";

const MAX_CLIENT_UPLOAD_BYTES = 5 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ProjectUploadPanel({
  asyncJob: providedAsyncJob,
  analyzeMutation: providedAnalyzeMutation,
}: {
  asyncJob?: AsyncAnalysisJobController;
  analyzeMutation?: ReturnType<typeof useAnalyzeMutation>;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelDeleteButtonRef = useRef<HTMLButtonElement | null>(null);
  const deleteInFlightRef = useRef(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customProjectName, setCustomProjectName] = useState("");
  const [clientError, setClientError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const {
    selectedProjectId,
    setSelectedProjectId,
    selectSampleProject,
    projects,
    selectedProject,
    hasSelectedProject,
    isSampleProject,
    isUploadedProject,
  } = useProjectContext();

  const uploadMutation = useUploadProjectMutation();
  const fallbackAnalyzeMutation = useAnalyzeMutation();
  const analyzeMutation = providedAnalyzeMutation ?? fallbackAnalyzeMutation;
  const deleteMutation = useDeleteProjectMutation();
  const fallbackAsyncJob = useAsyncAnalysisJob();
  const asyncJob = providedAsyncJob ?? fallbackAsyncJob;
  const flagsQuery = useFlagsQuery();
  const graphQuery = useGraphQuery();
  const risksQuery = useRisksQuery();

  useEffect(() => {
    if (confirmingDelete) {
      cancelDeleteButtonRef.current?.focus();
    }
  }, [confirmingDelete]);

  useEffect(() => {
    if (uploadMutation.data && selectedProjectId !== uploadMutation.data.project_id) {
      uploadMutation.reset();
    }
    setConfirmingDelete(false);
    deleteInFlightRef.current = false;
    deleteMutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProjectId]);

  const handleConfirmDeleteProject = () => {
    if (!selectedProjectId || deleteMutation.isPending || deleteInFlightRef.current) {
      return;
    }
    deleteInFlightRef.current = true;
    deleteMutation.mutate(selectedProjectId, {
      onSettled: () => {
        deleteInFlightRef.current = false;
      },
    });
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setClientError(null);
    uploadMutation.reset();
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setSelectedFile(file);
      setClientError("Only .zip archives are supported for project uploads.");
      return;
    }
    if (file.size === 0) {
      setSelectedFile(file);
      setClientError("Selected ZIP archive is empty.");
      return;
    }
    if (file.size > MAX_CLIENT_UPLOAD_BYTES) {
      setSelectedFile(file);
      setClientError("Selected ZIP archive exceeds the 5 MB upload limit.");
      return;
    }
    setSelectedFile(file);
    if (!customProjectName.trim()) {
      setCustomProjectName(file.name.replace(/\.zip$/i, ""));
    }
  };

  const handleUpload = () => {
    if (!selectedFile) {
      setClientError("Select a .zip archive containing Python (.py) source files first.");
      return;
    }
    if (clientError) return;
    uploadMutation.mutate(
      {
        file: selectedFile,
        ...(customProjectName.trim() ? { projectName: customProjectName.trim() } : {}),
      },
      {
        onSuccess: (uploaded) => {
          setSelectedFile(null);
          setCustomProjectName("");
          if (fileInputRef.current) {
            fileInputRef.current.value = "";
          }
          // Automatically kick off static analysis for the newly uploaded project
          analyzeMutation.mutate({ projectId: uploaded.project_id });
        },
      },
    );
  };

  const serverErrors =
    uploadMutation.error instanceof ApiError && uploadMutation.error.validationErrors.length > 0
      ? uploadMutation.error.validationErrors
      : [];
  const uploadErrorText =
    clientError ?? (uploadMutation.isError ? getErrorMessage(uploadMutation.error) : null);

  const staticStatus = !hasSelectedProject
    ? "Pending"
    : (selectedProject?.static_analysis_status ??
      (flagsQuery.data && graphQuery.data && risksQuery.data ? "Completed" : "Pending"));
  const runtimeStatus = !hasSelectedProject
    ? "Not Executed"
    : (selectedProject?.runtime_verification_status ?? "Not Executed");

  const riskyCount =
    hasSelectedProject && risksQuery.data
      ? risksQuery.data.summary.high + risksQuery.data.summary.medium
      : 0;

  return (
    <Panel className="mb-5 p-5 sm:p-6">
      <SectionHeading
        title="Project Workspace & Archive Upload"
        detail="Upload a Python project (.zip) for isolated static AST analysis, or choose an existing workspace."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={
                !hasSelectedProject
                  ? "border-border bg-muted/40 font-mono text-[10px] text-muted-foreground"
                  : isUploadedProject
                    ? "border-primary/40 bg-primary/10 font-mono text-[10px] text-primary"
                    : "border-success/40 bg-success/10 font-mono text-[10px] text-success"
              }
            >
              {!hasSelectedProject
                ? "No Project Selected"
                : isUploadedProject
                  ? "Static Analysis Only"
                  : "Trusted Bundled Demo"}
            </Badge>
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        {/* Left: Upload ZIP form */}
        <div className="border border-border bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-foreground">Upload Python Project (.zip)</p>
            <span className="font-mono text-[10px] text-muted-foreground">
              Max 5 MB · .py files only · Static AST parsing
            </span>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
            <label className="block">
              <span className="mb-1 block text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                ZIP Archive
              </span>
              <Input
                ref={fileInputRef}
                type="file"
                accept=".zip,application/zip"
                onChange={handleFileChange}
                aria-label="Select Python project ZIP archive"
                className="h-9 cursor-pointer text-xs file:mr-3 file:rounded-sm file:border-0 file:bg-primary/15 file:px-2.5 file:py-1 file:text-[11px] file:font-medium file:text-primary"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                Project Name (optional)
              </span>
              <Input
                type="text"
                value={customProjectName}
                onChange={(event) => setCustomProjectName(event.target.value)}
                placeholder="e.g. doc-processor"
                aria-label="Project name"
                className="h-9 text-xs"
              />
            </label>
          </div>

          {selectedFile ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-border bg-card px-3 py-2 font-mono text-[11px]">
              <span className="flex items-center gap-2 text-foreground">
                <FileArchive className="size-3.5 text-primary" aria-hidden="true" />
                {selectedFile.name}
              </span>
              <span className="text-muted-foreground">{formatBytes(selectedFile.size)}</span>
            </div>
          ) : null}

          {uploadErrorText ? (
            <div
              className="mt-3 border border-danger/40 bg-danger/5 px-3 py-2.5 text-xs text-danger"
              role="alert"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-medium">{uploadErrorText}</p>
                  {serverErrors.length > 0 ? (
                    <ul className="mt-1 list-disc pl-4 text-[11px]">
                      {serverErrors.map((err, idx) => (
                        <li key={idx}>{err}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {uploadMutation.isSuccess ? (
            <div className="mt-3 border border-success/35 bg-success/5 px-3 py-2.5 text-xs text-foreground">
              <div className="flex items-center gap-2 text-success">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                <span className="font-medium">
                  Uploaded {uploadMutation.data.project_name} (
                  {uploadMutation.data.accepted_python_files} Python file
                  {uploadMutation.data.accepted_python_files === 1 ? "" : "s"})
                </span>
              </div>
              {uploadMutation.data.warnings.length > 0 ? (
                <p className="mt-1 text-[11px] text-warning">
                  {uploadMutation.data.warnings.join(" ")}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handleUpload}
              disabled={!selectedFile || Boolean(clientError) || uploadMutation.isPending}
            >
              {uploadMutation.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
              {uploadMutation.isPending ? "Uploading ZIP..." : "Upload Project"}
            </Button>
            {!isSampleProject ? (
              <Button type="button" size="sm" variant="outline" onClick={selectSampleProject}>
                Load Sample Demo
              </Button>
            ) : null}
          </div>
        </div>

        {/* Right: Active project selection & live status */}
        <div className="border border-border bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <FolderGit2 className="size-4 text-primary" aria-hidden="true" />
              Active Project Workspace
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              ID: {selectedProjectId ?? "None"}
            </span>
          </div>

          <label className="mt-3 block">
            <span className="mb-1 block text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
              Switch Project ({projects.length})
            </span>
            <select
              value={selectedProjectId ?? ""}
              onChange={(event) => setSelectedProjectId(event.target.value || null)}
              aria-label="Select active FlagLens project"
              className="h-9 w-full rounded-md border border-input bg-card px-3 text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
            >
              <option value="">No project selected</option>
              {projects.map((project) => (
                <option key={project.project_id} value={project.project_id}>
                  {project.project_name} (
                  {project.source_type === "sample"
                    ? "Sample Demo"
                    : `${project.accepted_python_files} .py files`}
                  )
                </option>
              ))}
            </select>
          </label>

          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="border border-border bg-card px-3 py-2">
              <p className="text-[10px] text-muted-foreground">Static Analysis</p>
              <p
                className={`mt-0.5 font-mono text-xs font-semibold ${
                  staticStatus === "Completed"
                    ? "text-success"
                    : staticStatus === "Failed"
                      ? "text-danger"
                      : "text-warning"
                }`}
              >
                {staticStatus}
              </p>
            </div>
            <div className="border border-border bg-card px-3 py-2">
              <p className="text-[10px] text-muted-foreground">Runtime Verification</p>
              <p
                className={`mt-0.5 font-mono text-xs font-semibold ${
                  runtimeStatus === "Executed" ? "text-success" : "text-muted-foreground"
                }`}
              >
                {runtimeStatus}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-primary" aria-hidden="true" />
              {!hasSelectedProject
                ? "Select a project or upload a ZIP"
                : selectedProject
                  ? `${selectedProject.accepted_python_files} .py files`
                  : "Ready"}
              {hasSelectedProject
                ? ` · ${flagsQuery.data ? `${flagsQuery.data.total} flags` : "Not analyzed"}`
                : ""}
              {hasSelectedProject && risksQuery.data ? ` · ${riskyCount} risky pair(s)` : ""}
            </span>
            {isUploadedProject && selectedProjectId ? (
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-primary">No code executed</span>
                {!confirmingDelete ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-[11px] text-danger hover:text-danger"
                    disabled={
                      deleteMutation.isPending || asyncJob.isActive || analyzeMutation.isPending
                    }
                    onClick={() => {
                      deleteMutation.reset();
                      setConfirmingDelete(true);
                    }}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Delete
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>

          {confirmingDelete && isUploadedProject && selectedProjectId ? (
            <div
              role="region"
              aria-label="Confirm project deletion"
              onKeyDown={(event) => {
                if (event.key === "Escape" && !deleteMutation.isPending) {
                  setConfirmingDelete(false);
                }
              }}
              className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-danger/35 bg-danger/5 px-3 py-2.5 text-xs"
            >
              <p className="min-w-0 text-[11px] text-foreground">
                Delete{" "}
                <span className="font-mono font-semibold">
                  {selectedProject?.project_name ?? selectedProjectId}
                </span>
                ? This permanently removes the uploaded workspace.
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="h-7 px-2.5 text-[11px]"
                  disabled={deleteMutation.isPending}
                  onClick={handleConfirmDeleteProject}
                >
                  {deleteMutation.isPending ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  )}
                  {deleteMutation.isPending ? "Deleting..." : "Confirm Delete"}
                </Button>
                <Button
                  ref={cancelDeleteButtonRef}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-[11px]"
                  disabled={deleteMutation.isPending}
                  onClick={() => setConfirmingDelete(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          {deleteMutation.isError && hasSelectedProject ? (
            <div
              className="mt-3 border border-danger/40 bg-danger/5 px-3 py-2 text-xs text-danger"
              role="alert"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{formatDeleteProjectErrorMessage(deleteMutation.error)}</span>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </Panel>
  );
}
