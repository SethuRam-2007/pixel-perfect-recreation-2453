export interface HealthResponse {
  status: string;
}

export interface RiskSummary {
  high: number;
  medium: number;
  low: number;
  test_candidates: number;
}

export interface AnalyzeResponse {
  status: string;
  source_dir: string;
  flags_discovered: number;
  flags: string[];
  graph: {
    nodes: number;
    edges: number;
    shared_variables: number;
  };
  risks: RiskSummary;
}

export interface FlagUsage {
  flag_name: string;
  file_name: string;
  function_name: string;
}

export interface FlagsResponse {
  total: number;
  flags: string[];
  usages: FlagUsage[];
}

export type GraphNodeKind = "file" | "flag" | "function";

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  file?: string;
}

export type GraphEdgeRelation = "calls" | "checks" | "defined_in";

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
  entry_point: string;
  flag_assignments: Record<string, boolean>;
  expected_failure_signals: string[];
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
  recommended_test_focus?: RecommendedTestFocus;
}

export interface RisksResponse {
  schema_version: string;
  generated_at: string;
  source_graph: string;
  total_flags: number;
  total_pairs_analyzed: number;
  summary: RiskSummary;
  risks: RiskInteraction[];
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
  verification_status:
    | "BASELINE_PASS"
    | "CONFIRMED_FAILURE"
    | "UNEXPECTED_FAILURE"
    | "NO_FAILURE";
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
  schema_version: string;
  executed_at: string;
  source_metadata: string;
  summary: VerificationSummary;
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
