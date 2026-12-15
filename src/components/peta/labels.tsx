import { Ban, Check, CircleDashed, CircleHelp, RefreshCw, ShieldCheck, TriangleAlert, X } from "lucide-react";
import type { ComponentType } from "react";
import { cn } from "@/lib/utils";
import type { Criticality, DepType, ImpactStatus, TestStatus } from "@/lib/peta/types";

const pill =
  "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap";

const TEST: Record<TestStatus, { cls: string; Icon: ComponentType<{ className?: string }> }> = {
  "Belum diuji": { cls: "bg-untested-soft text-untested", Icon: CircleDashed },
  Lulus: { cls: "bg-pass-soft text-pass", Icon: Check },
  Gagal: { cls: "bg-fail-soft text-fail", Icon: X },
  "Perlu konfirmasi": { cls: "bg-confirm-soft text-confirm", Icon: CircleHelp },
  Terblokir: { cls: "bg-blocked-soft text-blocked", Icon: Ban },
};

export function TestLabel({ status, className }: { status: TestStatus; className?: string }) {
  const { cls, Icon } = TEST[status];
  return (
    <span className={cn(pill, cls, className)}>
      <Icon className="size-3" aria-hidden />
      {status}
    </span>
  );
}

export function ImpactLabel({ status, className }: { status: ImpactStatus; className?: string }) {
  if (status === "Tidak terindikasi")
    return <span className={cn(pill, "bg-muted text-muted-foreground", className)}>{status}</span>;
  if (status === "Terverifikasi")
    return (
      <span className={cn(pill, "border border-pass/30 text-pass", className)}>
        <ShieldCheck className="size-3" aria-hidden />
        {status}
      </span>
    );
  const retest = status === "Perlu diuji ulang";
  return (
    <span
      className={cn(
        pill,
        "border text-impact-ink",
        retest ? "border-impact bg-impact-soft" : "border-dashed border-impact bg-card",
        className,
      )}
    >
      {retest ? (
        <RefreshCw className="size-3" aria-hidden />
      ) : (
        <TriangleAlert className="size-3" aria-hidden />
      )}
      {status}
    </span>
  );
}

export function CritLabel({ value, prefix }: { value: Criticality; prefix?: string }) {
  const bars = value === "High" ? 3 : value === "Medium" ? 2 : 1;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
      <span className="flex items-end gap-0.5" aria-hidden>
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={cn("w-0.5 rounded-full", n <= bars ? "bg-foreground/70" : "bg-border")}
            style={{ height: 3 + n * 2.5 }}
          />
        ))}
      </span>
      {prefix ? `${prefix} ${value}` : value}
    </span>
  );
}

export function TypeTag({ type }: { type: DepType }) {
  return (
    <span className="shrink-0 rounded-md bg-dep-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-accent-foreground">
      {type}
    </span>
  );
}

export function Id({ children }: { children: string }) {
  return <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{children}</span>;
}
