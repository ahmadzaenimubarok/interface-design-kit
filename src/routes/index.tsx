import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useMemo, useReducer, useState } from "react";
import { toast } from "sonner";
import { GraphCanvas } from "@/components/peta/GraphCanvas";
import { Inspector } from "@/components/peta/Inspector";
import { MobileView } from "@/components/peta/MobileView";
import { RegressionList } from "@/components/peta/RegressionList";
import { TopBar } from "@/components/peta/TopBar";
import { PetaContext, type Mode, type PetaCtx, type Selection } from "@/components/peta/context";
import { traverse } from "@/lib/peta/impact";
import { createInitialState } from "@/lib/peta/seed";
import { nowLabel, reducer } from "@/lib/peta/store";

const TITLE = "Peta Testing — Peta dependency fitur, hasil tes, dan dampak";
const DESCRIPTION =
  "Petakan ketergantungan antarfitur, catat hasil pengujian, telusuri potensi dampak, dan susun antrean regression testing.";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { mode?: "impact" | "regression" } => {
    const mode = search["mode"];
    return mode === "impact" || mode === "regression" ? { mode } : {};
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const mode: Mode = search.mode ?? "map";
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);
  const [selection, setSelection] = useState<Selection>(null);
  const [pickedSource, setPickedSource] = useState<string | null>(null);

  const sources = useMemo(
    () => [
      ...new Set(
        state.impacts.filter((i) => i.runId === state.activeRunId).map((i) => i.sourceFeatureId),
      ),
    ],
    [state.impacts, state.activeRunId],
  );
  const impactSourceId =
    pickedSource && sources.includes(pickedSource)
      ? pickedSource
      : selection?.kind === "feature" && sources.includes(selection.id)
        ? selection.id
        : (sources[0] ?? null);

  const showImpactFrom = useCallback(
    (featureId: string) => {
      setPickedSource(featureId);
      void navigate({ to: "/", search: { mode: "impact" } });
    },
    [navigate],
  );

  const ctx = useMemo<PetaCtx>(
    () => ({
      state,
      dispatch,
      mode,
      selection,
      select: setSelection,
      sources,
      impactSourceId,
      showImpactFrom,
      record: (featureId, status, note) => {
        dispatch({ type: "record", featureId, status, note, at: nowLabel() });
        const name = state.features.find((f) => f.id === featureId)?.name ?? featureId;
        if (status === "Gagal") {
          const n = traverse(state.deps, featureId, "down").length;
          toast.error(`${name}: Gagal dicatat`, {
            description:
              n > 0
                ? `${n} fitur di hilir menjadi kandidat dampak. Hasil tes mereka tidak diubah.`
                : "Tidak ada fitur di hilir yang terdampak.",
          });
        } else toast.success(`${name}: ${status} dicatat`);
      },
      feature: (id) => state.features.find((f) => f.id === id),
      page: (id) => state.pages.find((p) => p.id === id),
      dep: (id) => state.deps.find((d) => d.id === id),
    }),
    [state, mode, selection, sources, impactSourceId, showImpactFrom],
  );

  return (
    <PetaContext.Provider value={ctx}>
      <div className="flex h-dvh flex-col overflow-hidden bg-background">
        <TopBar />
        {/* Desktop: canvas with the inspector at the side */}
        <div className="hidden min-h-0 flex-1 md:flex">
          <main className="min-w-0 flex-1">
            {mode === "regression" ? (
              <div className="h-full overflow-y-auto">
                <RegressionList />
              </div>
            ) : (
              <GraphCanvas />
            )}
          </main>
          <aside
            aria-label="Inspector"
            className="w-[360px] shrink-0 overflow-y-auto border-l border-border bg-card"
          >
            <Inspector />
          </aside>
        </div>
        {/* Phone: focused view with details below */}
        <main className="min-h-0 flex-1 md:hidden">
          <MobileView />
        </main>
      </div>
    </PetaContext.Provider>
  );
}
