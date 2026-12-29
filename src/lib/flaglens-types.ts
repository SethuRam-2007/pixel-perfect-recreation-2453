export interface HealthResponse {
  status: string;
}

export type ProjectSourceType = "sample" | "uploaded";

export interface ProjectEvaluation {
  project_id: string;
  source_type: ProjectSourceType;
  analysis_time_ms: number;
  python_files: number;
  total_lines: number;
  project_size_bytes: number;
  flags_detected: number;
  flag_usages: number;
  pairs_analyzed: number;
  graph_nodes: number;
  graph_edges: number;
  shared_variables: number;
  risk_summary: RiskSummary;
  syntax_errors: Array<{ file_name: string; message: string }>;
  unsupported_patterns: Array<{
    file_name: string;
    line_number: number | null;
    pattern: string;
    summary: string;
  }>;
  unsupported_constructs: string[];
  warnings: string[];
  limitations: string[];
}

export interface ProjectSummary {
  project_id: string;
  project_name: string;
  owner_id?: string | null;
  archive_filename: string | null;
  source_type: ProjectSourceType;
  execution_allowed: boolean;
  upload_status: string;
  uploaded_at: string | null;
  accepted_python_files: number;
  accepted_files: string[];
  skipped_files: string[];
  warnings: string[];
  validation_errors: string[];
  total_bytes: number;
  total_lines: number | null;
  analysis_status: "pending" | "completed" | "failed";
  static_analysis_status: "Pending" | "Completed" | "Failed";
  runtime_verification_status: "Not Executed" | "Executed";
  analyzed_at: string | null;
  analysis_error: string | null;
  evaluation: ProjectEvaluation | null;
}

export interface ProjectsListResponse {
  total: number;
  projects: ProjectSummary[];
}

export interface UploadProjectResponse {
  project_id: string;
  project_name: string;
  owner_id?: string | null;
  archive_filename: string;
  source_type: "uploaded";
  upload_status: string;
  accepted_python_files: number;
  accepted_files: string[];
  skipped_files: string[];
  warnings: string[];
  validation_errors: string[];
  analysis_status: "pending";
}

export interface RiskSummary {
  high: number;
  medium: number;
  low: number;
  test_candidates: number;
}

export interface AnalyzeResponse {
  status: string;
  project_id?: string;
  project_name?: string;
  source_type?: ProjectSourceType;
  source_dir: string;
  static_analysis_status?: string;
  runtime_verification_status?: string;
  flags_discovered: number;
  flags: string[];
  graph: {
    nodes: number;
    edges: number;
    shared_variables: number;
  };
  risks: RiskSummary;
  warnings?: string[];
  evaluation?: ProjectEvaluation | null;
}

export interface FlagUsage {
  flag_name: string;
  file_name: string;
  function_name: string;
  line_number?: number | null;
}

export interface FlagsResponse {
  project_id?: string;
  total: number;
  flags: string[];
  usages: FlagUsage[];
  warnings?: string[];
  syntax_errors?: Array<{ file_name: string; message: string }>;
  unsupported_patterns?: Array<{
    file_name: string;
    line_number: number | null;
    pattern: string;
    summary: string;
  }>;
}

export type GraphNodeKind = "file" | "flag" | "function";

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  file?: string;
}

export type GraphEdgeRelation = "calls" | "checks" | "defined_in" | "dispatches_async";

export interface GraphEdge {
  source: string;
  target: string;
  relation: GraphEdgeRelation;
}

export interface SharedVariableFunction {
  name: string;
  file: string;
}

export interface SharedVariable {
  name: string;
  functions: SharedVariableFunction[];
}

export interface GraphResponse {
  nodes: GraphNode[];
  edges: GraphEdge[];
  shared_variables: SharedVariable[];
}

export type RiskLevel = "HIGH" | "MEDIUM" | "LOW";

export interface RiskEvidence {
  evidence_id: string;
  signal_type: string;
  severity: string;
  points: number;
  file_path: string;
  function_name: string;
  line_number: number | null;
  symbol: string | null;
  involved_flags: string[];
  graph_path: string[];
  summary: string;
  details: Record<string, unknown>;
}

export interface RecommendedTestFocus {
  entry_point: string | null;
  flag_assignments: Record<string, boolean>;
  expected_failure_signals: string[];
}

export interface MultiFlagContext {
  interaction_scope?: string | null;
  requires_third_flag?: boolean;
  condition_logic?: string | null;
  required_conditions?: Array<Record<string, boolean>>;
  additional_required_flags?: Record<string, boolean>;
  positive_guards?: string[];
  negative_guards?: string[];
  uncertain_conditions?: string[];
  summary?: string | null;
}

export interface RiskInteraction {
  pair_id: string;
  flags: string[];
  risk_score: number;
  risk_level: RiskLevel;
  should_generate_tests: boolean;
  priority: number | null;
  score_breakdown: {
    shared_function: number;
    shared_state: number;
    conditional_path: number;
    exception_path: number;
  };
  affected_modules: string[];
  affected_functions: string[];
  shared_symbols: string[];
  reachable_exceptions: string[];
  evidence: RiskEvidence[];
  recommended_test_focus?: RecommendedTestFocus | null;
  multi_flag_context?: MultiFlagContext | null;
}

export interface RisksResponse {
  schema_version: string;
  generated_at: string;
  source_graph: string;
  total_flags: number;
  total_pairs_analyzed: number;
  summary: RiskSummary;
  risks: RiskInteraction[];
  warnings?: string[];
  limitations?: string[];
}

export interface GeneratedTestArtifact {
  kind: "interaction" | "baseline";
  pair: string[];
  flags: string[];
  risk_level: string | null;
  risk_score: number | null;
  entry_point: string;
  expected_exception: string | null;
  test_name: string;
  test_file: string;
}

export interface GeneratedTestsResponse {
  schema_version: string;
  generated_at: string;
  source_risks: string;
  output_dir: string;
  total_tests: number;
  high_risk_tests: number;
  baseline_tests_count: number;
  tests: GeneratedTestArtifact[];
  interaction_tests: GeneratedTestArtifact[];
  baseline_tests: GeneratedTestArtifact[];
}

export interface VerificationResultItem {
  kind: "interaction" | "baseline";
  pair: string[];
  flags: string[];
  test_name: string;
  test_file: string;
  entry_point: string;
  /** Application behavior outcome: "PASS" or "FAIL" */
  status: "PASS" | "FAIL";
  /** Raw pytest runner assertion status: "PASSED" or "FAILED" */
  pytest_status: "PASSED" | "FAILED";
  verification_status: "BASELINE_PASS" | "CONFIRMED_FAILURE" | "UNEXPECTED_FAILURE" | "NO_FAILURE";
  exception_type: string | null;
  exception_message: string | null;
  traceback: string | null;
  duration: number;
}

export interface VerificationSummary {
  total: number;
  passed: number;
  failed: number;
  confirmed_failures: number;
}

export interface VerificationResultsResponse {
  schema_version?: string;
  executed_at?: string;
  source_metadata?: string;
  project_id?: string;
  project_name?: string;
  source_type?: ProjectSourceType;
  static_analysis_status?: string;
  runtime_verification_status?: string;
  execution_allowed?: boolean;
  reason?: string;
  summary: VerificationSummary | null;
  results: VerificationResultItem[];
}

export interface ExplanationItem {
  pair_id: string;
  flags: string[];
  risk_level: RiskLevel;
  risk_score: number;
  verification_status: string;
  test_status: "PASS" | "FAIL" | null;
  exception: {
    type: string | null;
    message: string | null;
  } | null;
  shared_symbols: string[];
  affected_modules: string[];
  affected_functions: string[];
  explanation: string;
  evidence_highlights: string[];
}

export interface ExplanationsResponse {
  schema_version: string;
  generated_at: string;
  source_risks: string;
  source_results: string | null;
  total_explanations: number;
  explanations: ExplanationItem[];
}

export type AnalysisJobStatus =
  "queued" | "running" | "succeeded" | "failed" | "cancelled" | "expired";

export interface AnalysisJobError {
  code: string;
  message: string;
  retryable: boolean;
}

export interface AnalysisJobResponse {
  job_id: string;
  project_id: string;
  owner_id?: string | null;
  status: AnalysisJobStatus;
  stage: string | null;
  attempt: number;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  error: AnalysisJobError | null;
  deduplicated: boolean;
  status_url: string;
}

export interface JobResultsResponse extends AnalyzeResponse {
  job_id: string;
}

export interface AuthUser {
  user_id: string;
  username: string;
}

export interface AuthSessionMeta {
  sid: string;
  expires_at: string;
}

export interface AuthConfigResponse {
  auth_required: boolean;
  auth_ready: boolean;
  registration_enabled: boolean;
  session_ttl_seconds: number;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  expires_at: string;
  user: AuthUser;
}

export interface AuthMeResponse {
  user: AuthUser;
  session: AuthSessionMeta;
}

export interface DeleteProjectResponse {
  status: string;
  project_id: string;
}
