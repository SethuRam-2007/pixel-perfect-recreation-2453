import { useState } from "react";
import { ChevronDown, ChevronRight, FlaskConical, GitBranch, Info } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { MultiFlagContext, RecommendedTestFocus, RiskEvidence } from "@/lib/flaglens-types";
import {
  extractEvidenceDetailRows,
  formatRequiredClause,
  hasMultiFlagContextContent,
} from "@/lib/risk-evidence";

export interface UnsupportedPatternItem {
  file_name: string;
  line_number: number | null;
  pattern: string;
  summary: string;
}

export function EvidenceCard({ ev }: { ev: RiskEvidence }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [rawOpen, setRawOpen] = useState(false);
  const { primaryRows, extraEntries } = extractEvidenceDetailRows(ev);
  const hasDetails = primaryRows.length > 0 || extraEntries.length > 0;

  return (
    <div className="border border-border bg-background p-4" data-evidence-id={ev.evidence_id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-mono text-[10px]">
            {ev.evidence_id}
          </Badge>
          <Badge variant="outline" className="font-mono text-[10px]">
            {ev.signal_type}
          </Badge>
          <span className="font-mono text-[11px] text-primary">
            {ev.file_path}:{ev.function_name}
            {ev.line_number ? `:${ev.line_number}` : ""}
          </span>
        </div>
        <span className="font-mono text-[11px] font-semibold text-foreground">
          {ev.severity} (+{ev.points} pts)
        </span>
      </div>

      <p className="mt-2 text-xs leading-5 text-muted-foreground">{ev.summary}</p>

      {ev.graph_path.length > 0 ? (
        <p className="mt-2 font-mono text-[10px] text-muted-foreground">
          Path: {ev.graph_path.join(" → ")}
        </p>
      ) : null}

      {hasDetails ? (
        <Collapsible open={detailsOpen} onOpenChange={setDetailsOpen} className="mt-3">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary"
            >
              {detailsOpen ? (
                <ChevronDown className="size-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="size-3.5" aria-hidden="true" />
              )}
              <span>Evidence details</span>
              <span className="font-mono text-[10px] text-muted-foreground">
                ({primaryRows.length + extraEntries.length})
              </span>
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2.5 space-y-2 border-t border-border pt-2.5">
            {primaryRows.length > 0 ? (
              <dl className="grid gap-2 sm:grid-cols-2">
                {primaryRows.map((row) => (
                  <div
                    key={`${ev.evidence_id}:${row.label}`}
                    className={`border px-2.5 py-2 text-[11px] ${
                      row.tone === "warning"
                        ? "border-warning/35 bg-warning/5"
                        : row.tone === "primary"
                          ? "border-primary/30 bg-primary/5"
                          : "border-border bg-card"
                    }`}
                  >
                    <dt className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                      {row.label}
                    </dt>
                    <dd className="mt-0.5 break-words font-mono text-[11px] text-foreground">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            {extraEntries.length > 0 ? (
              <Collapsible open={rawOpen} onOpenChange={setRawOpen}>
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground hover:text-foreground"
                  >
                    {rawOpen ? (
                      <ChevronDown className="size-3" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="size-3" aria-hidden="true" />
                    )}
                    Technical details ({extraEntries.length} additional field
                    {extraEntries.length === 1 ? "" : "s"})
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent className="mt-1.5 border border-border bg-card p-2.5">
                  <dl className="space-y-1 font-mono text-[10px]">
                    {extraEntries.map(([key, val]) => (
                      <div key={key} className="flex flex-wrap gap-2">
                        <dt className="text-muted-foreground">{key}:</dt>
                        <dd className="break-all text-foreground">
                          {typeof val === "string" ? val : JSON.stringify(val)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </CollapsibleContent>
              </Collapsible>
            ) : null}
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}

export function AdditionalFlagConditionsSection({
  multiFlagContext,
  unsupportedPatterns = [],
}: {
  multiFlagContext: MultiFlagContext | null | undefined;
  unsupportedPatterns?: UnsupportedPatternItem[];
}) {
  const [open, setOpen] = useState(false);

  if (!hasMultiFlagContextContent(multiFlagContext, unsupportedPatterns.length)) {
    return null;
  }

  const additionalEntries = Object.entries(multiFlagContext?.additional_required_flags ?? {});
  const requiredClauses = multiFlagContext?.required_conditions ?? [];
  const positiveGuards = multiFlagContext?.positive_guards ?? [];
  const negativeGuards = multiFlagContext?.negative_guards ?? [];
  const uncertainConditions = multiFlagContext?.uncertain_conditions ?? [];

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="mt-4 border border-border bg-background"
    >
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/40"
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
            {open ? (
              <ChevronDown className="size-4 text-primary" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-4 text-primary" aria-hidden="true" />
            )}
            <GitBranch className="size-3.5 text-primary" aria-hidden="true" />
            <span>Additional Flag Conditions</span>
          </span>
          <span className="flex flex-wrap items-center gap-1.5">
            {multiFlagContext?.requires_third_flag ? (
              <Badge variant="outline" className="font-mono text-[10px]">
                Requires 3+ flags
              </Badge>
            ) : null}
            {multiFlagContext?.condition_logic ? (
              <Badge variant="outline" className="font-mono text-[10px]">
                Logic: {multiFlagContext.condition_logic}
              </Badge>
            ) : null}
            {uncertainConditions.length > 0 ? (
              <Badge
                variant="outline"
                className="border-warning/40 font-mono text-[10px] text-warning"
              >
                {uncertainConditions.length} uncertain
              </Badge>
            ) : null}
          </span>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 border-t border-border px-4 py-3.5 text-xs">
        {multiFlagContext?.summary ? (
          <p className="leading-5 text-foreground">{multiFlagContext.summary}</p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          {additionalEntries.length > 0 ? (
            <div className="border border-border bg-card p-3">
              <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                Additional relevant flags
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {additionalEntries.map(([flag, val]) => (
                  <Badge key={flag} variant="outline" className="font-mono text-[10px]">
                    {flag} = {val ? "True" : "False"}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}

          {multiFlagContext?.condition_logic || multiFlagContext?.interaction_scope ? (
            <div className="border border-border bg-card p-3">
              <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                Conditional relationship
              </p>
              <p className="mt-1 font-mono text-[11px] text-foreground">
                {[
                  multiFlagContext?.condition_logic
                    ? `Operator: ${multiFlagContext.condition_logic}`
                    : null,
                  multiFlagContext?.interaction_scope
                    ? `Scope: ${multiFlagContext.interaction_scope.replace(/_/g, " ")}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          ) : null}
        </div>

        {requiredClauses.length > 0 ? (
          <div className="border border-border bg-card p-3">
            <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
              Required flag combinations
            </p>
            <ul className="mt-1.5 space-y-1 font-mono text-[11px] text-foreground">
              {requiredClauses.map((clause, idx) => (
                <li key={idx}>{formatRequiredClause(clause)}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {positiveGuards.length > 0 || negativeGuards.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {positiveGuards.length > 0 ? (
              <div className="border border-border bg-card p-3">
                <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                  Positive guards
                </p>
                <p className="mt-1 font-mono text-[11px] text-foreground">
                  {positiveGuards.join(", ")}
                </p>
              </div>
            ) : null}
            {negativeGuards.length > 0 ? (
              <div className="border border-border bg-card p-3">
                <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                  Negative guards
                </p>
                <p className="mt-1 font-mono text-[11px] text-foreground">
                  {negativeGuards.join(", ")}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        {uncertainConditions.length > 0 ? (
          <div className="border border-warning/35 bg-warning/5 p-3">
            <p className="text-[10px] uppercase tracking-[0.08em] text-warning">
              Uncertain static conditions
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-foreground">
              {uncertainConditions.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {unsupportedPatterns.length > 0 ? (
          <div className="border border-warning/35 bg-warning/5 p-3">
            <p className="text-[10px] uppercase tracking-[0.08em] text-warning">
              Unsupported static patterns in affected modules
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 font-mono text-[11px] text-foreground">
              {unsupportedPatterns.map((item, idx) => (
                <li key={`${item.file_name}:${item.line_number ?? idx}:${idx}`}>{item.summary}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </CollapsibleContent>
    </Collapsible>
  );
}

export function SuggestedVerificationSection({
  focus,
  isUploadedProject,
}: {
  focus: RecommendedTestFocus | null | undefined;
  isUploadedProject: boolean;
}) {
  const [open, setOpen] = useState(false);

  if (!focus) {
    return null;
  }

  const assignmentEntries = Object.entries(focus.flag_assignments ?? {});
  const failureSignals = focus.expected_failure_signals ?? [];

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="mt-4 border border-border bg-background"
    >
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/40"
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
            {open ? (
              <ChevronDown className="size-4 text-primary" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-4 text-primary" aria-hidden="true" />
            )}
            <FlaskConical className="size-3.5 text-primary" aria-hidden="true" />
            <span>Suggested Verification</span>
          </span>
          <Badge variant="outline" className="font-mono text-[10px]">
            Static Guidance Only
          </Badge>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 border-t border-border px-4 py-3.5 text-xs">
        <div className="flex items-start gap-2 border border-primary/25 bg-primary/5 px-3 py-2 text-[11px] text-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="font-medium">
              Suggested verification based on static evidence; not an executed test.
            </p>
            {isUploadedProject ? (
              <p className="mt-0.5 text-muted-foreground">
                Uploaded projects remain static-analysis-only; automated test execution is disabled.
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {focus.entry_point ? (
            <div className="border border-border bg-card p-3">
              <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                Entry point
              </p>
              <p className="mt-1 break-all font-mono text-[11px] text-foreground">
                {focus.entry_point}
              </p>
            </div>
          ) : null}

          {assignmentEntries.length > 0 ? (
            <div className="border border-border bg-card p-3">
              <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                Feature-flag assignments
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {assignmentEntries.map(([flag, val]) => (
                  <Badge key={flag} variant="outline" className="font-mono text-[10px]">
                    {flag} = {val ? "True" : "False"}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {failureSignals.length > 0 ? (
          <div className="border border-border bg-card p-3">
            <p className="text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
              Expected failure signals
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 font-mono text-[11px] text-danger">
              {failureSignals.map((sig, idx) => (
                <li key={idx}>{sig}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </CollapsibleContent>
    </Collapsible>
  );
}
