import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, CircleHelp, type LucideIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function PageHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-primary">
          {eyebrow}
        </p>
        <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      {actions ? (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

export function SectionHeading({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {detail ? <p className="mt-1 text-xs text-muted-foreground">{detail}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function MetricTile({
  label,
  value,
  detail,
  icon: Icon,
  tone = "primary",
  trend,
}: {
  label: string;
  value: number | string;
  detail: string;
  icon: LucideIcon;
  tone?: "primary" | "warning" | "danger" | "success";
  trend?: "up" | "down";
}) {
  const toneClass = {
    primary: "text-primary bg-primary/10",
    warning: "text-warning bg-warning/10",
    danger: "text-danger bg-danger/10",
    success: "text-success bg-success/10",
  }[tone];

  return (
    <section className="min-w-0 border border-border bg-card px-4 py-4 sm:px-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <span
          className={cn(
            "inline-flex size-8 shrink-0 items-center justify-center rounded-md",
            toneClass,
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <p className="text-2xl font-semibold tabular-nums text-foreground">{value}</p>
        {trend ? (
          <span
            className={cn(
              "inline-flex items-center gap-1 text-[11px]",
              trend === "up" ? "text-success" : "text-warning",
            )}
          >
            {trend === "up" ? (
              <ArrowUpRight className="size-3" />
            ) : (
              <ArrowDownRight className="size-3" />
            )}
            live
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">{detail}</p>
    </section>
  );
}

export function StatusPill({
  status,
}: {
  status:
    | "High risk"
    | "Low"
    | "PASS"
    | "FAILED"
    | "Potential risk"
    | "Confirmed"
    | "No conflict detected";
}) {
  const styles = {
    "High risk": "border-danger/30 bg-danger/10 text-danger",
    FAILED: "border-danger/30 bg-danger/10 text-danger",
    "Potential risk": "border-warning/30 bg-warning/10 text-warning",
    Low: "border-success/30 bg-success/10 text-success",
    PASS: "border-success/30 bg-success/10 text-success",
    Confirmed: "border-primary/30 bg-primary/10 text-primary",
    "No conflict detected": "border-success/30 bg-success/10 text-success",
  }[status];

  return (
    <Badge
      variant="outline"
      className={cn("rounded-sm px-2 py-1 text-[10px] font-semibold", styles)}
    >
      {status}
    </Badge>
  );
}

export const RISK_HIGH_THRESHOLD = 70;
export const RISK_MEDIUM_THRESHOLD = 35;

export function RiskMeter({ score, compact = false }: { score: number; compact?: boolean }) {
  const barTone =
    score >= RISK_HIGH_THRESHOLD
      ? "bg-danger"
      : score >= RISK_MEDIUM_THRESHOLD
        ? "bg-warning"
        : "bg-success";
  const textTone =
    score >= RISK_HIGH_THRESHOLD
      ? "text-danger"
      : score >= RISK_MEDIUM_THRESHOLD
        ? "text-warning"
        : "text-success";
  const clampedWidth = Math.max(0, Math.min(100, score));
  return (
    <div className={cn("min-w-0", compact ? "w-24" : "w-full")}>
      <div className="mb-2 flex items-center justify-between gap-2">
        {!compact ? <span className="text-xs text-muted-foreground">Risk score</span> : null}
        <span
          className={cn("font-semibold tabular-nums", compact ? "text-xs" : "text-sm", textTone)}
        >
          {score}
          <span className="font-normal text-muted-foreground"> / 100</span>
        </span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label="Risk score"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score}
      >
        <div
          className={cn("h-full rounded-full transition-[width] duration-500", barTone)}
          style={{ width: `${clampedWidth}%` }}
        />
      </div>
    </div>
  );
}

export function Panel({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLElement> & {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border border-border bg-card", className)} {...props}>
      {children}
    </section>
  );
}

export function EmptyHint({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <CircleHelp className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
