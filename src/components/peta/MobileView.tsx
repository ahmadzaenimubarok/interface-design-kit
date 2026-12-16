import { FeaturePresence } from "./FeaturePresence";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { impactStatusOf, testStatusOf } from "@/lib/peta/impact";
import { usePeta } from "./context";
import { Id, ImpactLabel, TestLabel, TypeTag } from "./labels";
import { Inspector } from "./Inspector";
import { RegressionList } from "./RegressionList";
import { ConnectButton, ConnectHint } from "./ConnectControls";

/** Phone layout: a list instead of the canvas, then a focused view with details below. */
export function MobileView() {
  const {
    state,
    dispatch,
    mode,
    selection,
    select,
    sources,
    impactSourceId,
    showImpactFrom,
    feature,
    connection,
    chooseFeature,
    focusRequest,
  } = usePeta();
  const { featureViewers } = usePeta();
  const focusedLabel = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (mode !== "map" || selection?.kind !== "feature" || selection.id !== focusRequest?.id)
      return;
    const label = focusedLabel.current;
    if (label?.getClientRects().length) label.focus({ preventScroll: true });
  }, [focusRequest, mode, selection]);

  if (selection && !connection) {
    const focus = selection.kind === "feature" ? feature(selection.id) : undefined;
    const incoming = focus ? state.deps.filter((d) => d.active && d.targetId === focus.id) : [];
    const outgoing = focus ? state.deps.filter((d) => d.active && d.sourceId === focus.id) : [];
    const chip = (fid: string, depId: string, type: (typeof incoming)[number]["type"]) => (
      <button
        key={depId}
        type="button"
        onClick={() => select({ kind: "feature", id: fid })}
        className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium"
      >
        {feature(fid)?.name}
        <TypeTag type={type} />
      </button>
    );
    return (
      <div className="flex h-full flex-col">
        <div
          className="canvas-dots border-b border-border px-4 pt-3 pb-4"
          style={{ backgroundSize: "18px 18px" }}
        >
          <button
            type="button"
            onClick={() => select(null)}
            className="inline-flex items-center gap-1 rounded-lg bg-card px-2 py-1 text-xs font-semibold text-accent-foreground"
          >
            <ArrowLeft className="size-3.5" /> Kembali ke daftar
          </button>
          {focus && (
            <div className="mt-3 space-y-2">
              {incoming.length > 0 && (
                <div>
                  <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                    Dipengaruhi oleh
                  </p>
                  <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4">
                    {incoming.map((d) => chip(d.sourceId, d.id, d.type))}
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-primary bg-card px-3 py-2.5 shadow-(--shadow-node)">
                <div className="min-w-0">
                  <Id>{focus.id}</Id>
                  <p ref={focusedLabel} tabIndex={-1} className="truncate text-sm font-bold">
                    {focus.name}
                  </p>
                </div>
                {mode === "map" && state.features.length > 1 && <ConnectButton id={focus.id} />}
              </div>
              {outgoing.length > 0 && (
                <div>
                  <p className="mb-1 text-[11px] font-medium text-muted-foreground">Memengaruhi</p>
                  <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4">
                    {outgoing.map((d) => chip(d.targetId, d.id, d.type))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto bg-card">
          <Inspector />
        </div>
      </div>
    );
  }

  if (mode === "regression")
    return (
      <div className="h-full overflow-y-auto">
        <RegressionList />
      </div>
    );

  const affected = new Set(
    mode === "impact" && impactSourceId
      ? state.impacts
          .filter((i) => i.runId === state.activeRunId && i.sourceFeatureId === impactSourceId)
          .map((i) => i.targetFeatureId)
      : [],
  );

  return (
    <div className="h-full overflow-y-auto px-4 py-4">
      <ConnectHint className="sticky top-0 z-10 mb-4" />
      {mode === "impact" && (
        <div className="mb-4 rounded-xl border border-border bg-card p-2.5">
          <p className="text-xs font-medium text-muted-foreground">Sumber masalah</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {sources.length === 0 && (
              <span className="text-xs">Belum ada hasil Gagal pada run aktif.</span>
            )}
            {sources.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={impactSourceId === id}
                onClick={() => showImpactFrom(id)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-semibold",
                  impactSourceId === id
                    ? "bg-fail-soft text-fail"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {feature(id)?.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-4">
        {state.pages.map((p) => (
          <section key={p.id} className="rounded-2xl border border-border bg-card">
            <header className="px-3.5 pt-3 pb-2">
              <h2 className="text-sm font-bold">{p.name}</h2>
              <p className="font-mono text-[10px] text-muted-foreground">{p.route}</p>
            </header>
            <ul className="divide-y divide-border border-t border-border">
              {state.features
                .filter((f) => f.pageId === p.id)
                .map((f) => {
                  const impact = impactStatusOf(state, f.id);
                  const dim =
                    mode === "impact" &&
                    impactSourceId !== null &&
                    f.id !== impactSourceId &&
                    !affected.has(f.id);
                  return (
                    <li key={f.id}>
                      <button
                        type="button"
                        disabled={connection?.sourceId === f.id}
                        aria-current={connection?.sourceId === f.id || undefined}
                        onClick={() => chooseFeature(f.id)}
                        className={cn(
                          "min-h-11 w-full px-3.5 py-2.5 text-left",
                          dim && "opacity-40",
                          connection &&
                            (connection.sourceId === f.id ? "bg-accent" : "hover:bg-accent/60"),
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <Id>{f.id}</Id>
                          <span className="min-w-0 truncate text-sm font-semibold">{f.name}</span>
                        </span>
                        <span className="mt-1.5 flex flex-wrap gap-1">
                          <TestLabel status={testStatusOf(state, f.id)} />
                          <FeaturePresence count={featureViewers?.get(f.id)} />
                          {impact !== "Tidak terindikasi" && <ImpactLabel status={impact} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
            </ul>
            <form
              className="border-t border-border p-2"
              onSubmit={(e) => {
                e.preventDefault();
                const input = e.currentTarget.elements.namedItem("name") as HTMLInputElement;
                const name = input.value.trim();
                if (!name) return;
                dispatch({ type: "addFeature", pageId: p.id, name });
                input.value = "";
              }}
            >
              <input
                name="name"
                aria-label={`Tambah fitur di ${p.name}`}
                placeholder="+ Tambah fitur, lalu Enter"
                autoComplete="off"
                enterKeyHint="done"
                className="h-9 w-full rounded-lg border border-dashed border-input bg-transparent px-2.5 text-sm outline-hidden focus:border-solid focus:border-ring"
              />
            </form>
          </section>
        ))}
      </div>
    </div>
  );
}
