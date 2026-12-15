import { ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { regressionQueue, testStatusOf } from "@/lib/peta/impact";
import { usePeta } from "./context";
import { CritLabel, Id, TestLabel } from "./labels";
import { ImpactReason } from "./Inspector";

export function RegressionList() {
  const { state, feature, page, select, selection, record } = usePeta();
  const queue = regressionQueue(state);
  const verified = state.impacts.filter(
    (i) => i.runId === state.activeRunId && i.status === "Terverifikasi",
  );
  const verifiedFeatures = [...new Set(verified.map((i) => i.targetFeatureId))].filter(
    (id) => !queue.some((q) => q.featureId === id),
  );

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-8 md:py-8">
      <h1 className="text-xl font-bold md:text-2xl">Antrean regression</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {queue.length > 0
          ? `${queue.length} fitur perlu diperiksa, diurutkan dari prioritas tertinggi, jarak terdekat, lalu yang sebelumnya Lulus.`
          : "Tidak ada fitur yang perlu diperiksa pada run aktif."}
      </p>

      {queue.length === 0 && (
        <div className="mt-6 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-6 py-12 text-center">
          <ListChecks className="size-6 text-muted-foreground" />
          <p className="text-sm font-semibold">Antrean kosong</p>
          <p className="max-w-sm text-xs text-muted-foreground">
            Saat sebuah fitur dicatat Gagal, fitur yang bergantung padanya akan muncul di sini
            beserta alasannya.
          </p>
        </div>
      )}

      <ol className="mt-5 space-y-3">
        {queue.map((q, idx) => {
          const f = feature(q.featureId);
          if (!f) return null;
          const selected = selection?.kind === "feature" && selection.id === f.id;
          return (
            <li
              key={q.featureId}
              className={cn(
                "rounded-2xl border bg-card p-3.5 shadow-(--shadow-node) md:p-4",
                selected ? "border-primary ring-2 ring-primary/20" : "border-border",
              )}
            >
              <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                <span className="flex size-7 items-center justify-center rounded-full bg-accent font-mono text-xs font-bold text-accent-foreground">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Id>{f.id}</Id>
                    <CritLabel value={q.priority} prefix="Prioritas" />
                  </div>
                  <h2 className="mt-0.5 truncate text-[15px] font-bold">{f.name}</h2>
                  <p className="text-xs text-muted-foreground">{page(f.pageId)?.name}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-muted-foreground">Hasil terakhir</span>
                    <TestLabel status={testStatusOf(state, f.id)} />
                  </div>
                  <div className="mt-3 space-y-2">
                    {q.impacts.map((i) => (
                      <ImpactReason key={i.id} impact={i} showAction={false} />
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      aria-label={`Lulus setelah diuji ulang: ${f.name}`}
                      onClick={() => record(f.id, "Lulus", "")}
                    >
                      Lulus setelah diuji ulang
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => select({ kind: "feature", id: f.id })}
                    >
                      Buka detail
                    </Button>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {verifiedFeatures.length > 0 && (
        <section className="mt-8">
          <h2 className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
            Sudah terverifikasi ({verifiedFeatures.length})
          </h2>
          <ul className="mt-2 divide-y divide-border rounded-2xl border border-border bg-card">
            {verifiedFeatures.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => select({ kind: "feature", id })}
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 text-left hover:bg-accent/50"
                >
                  <span className="truncate text-sm font-medium">{feature(id)?.name}</span>
                  <TestLabel status={testStatusOf(state, id)} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-8 text-xs leading-relaxed text-muted-foreground">
        Aturan prioritas (usulan MVP): High bila dependency High dan dampak langsung; Medium bila
        dampak langsung, dependency High, atau dependency Medium berjarak 2 langkah; selain itu Low.
      </p>
    </div>
  );
}
