import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { GraphCanvas } from "@/components/peta/GraphCanvas";
import { Inspector } from "@/components/peta/Inspector";
import { MobileView } from "@/components/peta/MobileView";
import { RegressionList } from "@/components/peta/RegressionList";
import { TopBar } from "@/components/peta/TopBar";
import { ConnectDialog } from "@/components/peta/Dialogs";
import { PetaContext, type Mode, type PetaCtx, type Selection } from "@/components/peta/context";
import { traverse } from "@/lib/peta/impact";
import { changeMode, useMode } from "@/lib/peta/mode-navigation";
import { activeMap, nowLabel } from "@/lib/peta/store";
import type { Project, ProjectData } from "@/lib/peta/projects-api";
import { useSavedProject } from "@/lib/peta/use-saved-project";

export function App({
  project,
  projects,
  busy,
  onProject,
  onNew,
  supplement,
}: {
  project: ProjectData;
  projects: Project[];
  busy: boolean;
  onProject: (id: number) => void;
  onNew: () => void;
  supplement: ReactNode;
}) {
  const mode: Mode = useMode();
  const { state: snapshot, status, dispatch, flush } = useSavedProject(project);
  const state = useMemo(() => activeMap(snapshot), [snapshot]);
  const [selection, setSelection] = useState<Selection>(null);
  const [focusRequest, setFocusRequest] = useState<PetaCtx["focusRequest"]>(null);
  const [pickedSource, setPickedSource] = useState<string | null>(null);
  const [connection, setConnection] = useState<PetaCtx["connection"]>(null);
  if (mode !== "map" && connection) setConnection(null);
  if (mode !== "map" && focusRequest) setFocusRequest(null);
  const picking = connection !== null && connection.targetId === null;
  useEffect(() => {
    if (!picking) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setConnection(null);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [picking]);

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

  const showImpactFrom = useCallback((featureId: string) => {
    setPickedSource(featureId);
    changeMode("impact");
  }, []);

  const ctx = useMemo<PetaCtx>(
    () => ({
      state,
      dispatch,
      mode,
      selection,
      select: setSelection,
      focusRequest,
      focusFeature: (id) => {
        if (!state.features.some((f) => f.id === id)) return;
        changeMode("map");
        setSelection({ kind: "feature", id });
        setFocusRequest({ id });
      },
      connection,
      chooseFeature: (id) => {
        if (!connection) setSelection({ kind: "feature", id });
        else if (connection.targetId === null && id !== connection.sourceId) {
          setConnection({ ...connection, targetId: id });
        }
      },
      startConnection: (id) => {
        setSelection({ kind: "feature", id });
        setConnection({ sourceId: id, targetId: null });
      },
      changeConnectionTarget: () => {
        setConnection((value) => (value ? { ...value, targetId: null } : null));
      },
      cancelConnection: () => setConnection(null),
      canDeleteFeature: !busy && status === "saved" && connection === null,
      deleteFeature: (id) => {
        if (busy || status !== "saved" || connection || !state.features.some((f) => f.id === id))
          return;
        dispatch({ type: "archiveFeature", id, at: nowLabel() });
        setSelection(null);
      },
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
    [
      state,
      mode,
      selection,
      focusRequest,
      connection,
      sources,
      impactSourceId,
      showImpactFrom,
      dispatch,
      busy,
      status,
    ],
  );

  return (
    <PetaContext.Provider value={ctx}>
      <div className="flex h-dvh flex-col overflow-hidden bg-background">
        <TopBar
          projects={projects}
          projectId={project.project.id}
          busy={busy}
          status={status}
          onProject={onProject}
          onNew={onNew}
        />
        {supplement}
        {connection && <ConnectDialog />}
        {status === "error" && (
          <p
            role="alert"
            className="border-b border-border bg-fail-soft px-4 py-2 text-sm text-fail"
          >
            Perubahan belum tersimpan.{" "}
            <button
              className="font-semibold underline"
              onClick={() => {
                void flush();
              }}
            >
              Coba simpan lagi
            </button>
          </p>
        )}
        {status === "conflict" && (
          <p
            role="alert"
            className="border-b border-border bg-fail-soft px-4 py-2 text-sm text-fail"
          >
            Versi di server berubah. Perubahan di tab ini belum tersimpan. Salin catatan yang perlu
            disalin sebelum memuat ulang.
          </p>
        )}
        {/* Desktop: canvas with the inspector at the side */}
        <div inert={busy} className="hidden min-h-0 flex-1 md:flex">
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
        <main inert={busy} className="min-h-0 flex-1 md:hidden">
          <MobileView />
        </main>
      </div>
    </PetaContext.Provider>
  );
}
