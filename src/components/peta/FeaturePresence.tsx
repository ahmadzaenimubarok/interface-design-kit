import { Eye } from "lucide-react";
import { cn } from "@/lib/utils";

export function FeaturePresence({ count = 0, floating = false }: { count?: number | undefined; floating?: boolean }) {
  if (count < 1) return null;
  const label = `Sedang dicek di ${count} tab lain`;
  return (
    <span data-peta-feature-presence={count} title={label}
      className={cn("inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full border border-primary/40 bg-dep-soft px-1.5 py-0.5 text-[11px] leading-tight font-semibold text-accent-foreground", floating && "pointer-events-none absolute -top-2.5 left-2")}>
      <Eye aria-hidden="true" className="size-3 shrink-0" />
      {floating ? (count > 1 ? `Sedang dicek · ${count}` : "Sedang dicek") : label}
    </span>
  );
}
