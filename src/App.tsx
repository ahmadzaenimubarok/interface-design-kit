import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { List, Map as MapIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { GraphCanvas } from "@/components/peta/GraphCanvas";
import { Inspector } from "@/components/peta/Inspector";
import { MobileView } from "@/components/peta/MobileView";
import { RegressionList } from "@/components/peta/RegressionList";
import { TopBar } from "@/components/peta/TopBar";
import { ConnectDialog } from "@/components/peta/Dialogs";
import { FlowPanel } from "@/components/peta/FlowSearch";
import { AiInspector, AiNotice, AiQuestion } from "@/components/peta/AiSearch";
import { PetaContext, type Mode, type PetaCtx, type Selection } from "@/components/peta/context";
import { latestResult, traverse } from "@/lib/peta/impact";
import { changeMode, useMode } from "@/lib/peta/mode-navigation";
import { activeMap, nowLabel } from "@/lib/peta/store";
import type { Project, ProjectData } from "@/lib/peta/projects-api";
import { useSavedProject } from "@/lib/peta/use-saved-project";

import { usePresence } from "@/lib/peta/use-presence";
import { useAiSearch } from "@/lib/peta/use-ai-search";
import { aiHighlight, type GraphHighlight } from "@/lib/peta/graph-highlight";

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
  const {
    state: snapshot,
    status,
    dispatch,
    flush,
    pull,
    conflictData,
    discardLocal,
  } = useSavedProject(project);
  const state = useMemo(() => activeMap(snapshot), [snapshot]);
  const [selection, setSelection] = useState<Selection>(null);
  const [focusRequest, setFocusRequest] = useState<PetaCtx["focusRequest"]>(null);
  const [pickedSource, setPickedSource] = useState<string | null>(null);
  const [connection, setConnection] = useState<PetaCtx["connection"]>(null);
  const [flowProject, setFlowProject] = useState<number | null>(null);
  const [flow, setFlow] = useState<GraphHighlight | null>(null);
  const graphKey = useMemo(
    () => JSON.stringify([snapshot.pages, snapshot.features, snapshot.deps]),
    [snapshot.pages, snapshot.features, snapshot.deps],
  );
  const ai = useAiSearch(project.project.id, mode === "map", graphKey);
  const [mobileMapResult, setMobileMapResult] = useState<typeof ai.display>(null);
  const showingAiMap = mobileMapResult === ai.display;
  const aiFlow = ai.display
    ? aiHighlight(state, ai.display.result, ai.index, ai.suggestions)
    : null;
  const canvasHighlight = ai.active ? aiFlow : flow;
  const flowOpen = mode === "map" && flowProject === project.project.id && !connection;
  if (flowProject !== null && !flowOpen) {
    setFlowProject(null);
    setFlow(null);
  }
  const closeFlow = () => {
    setFlowProject(null);
    setFlow(null);
    document.getElementById("peta-flow-trigger")?.focus();
  };
  if (mode !== "map" && connection) setConnection(null);
  if (mode !== "map" && focusRequest) setFocusRequest(null);
  const picking = connection !== null && connection.targetId === null;
  const openFeature =
    !connection &&
    selection?.kind === "feature" &&
    state.features.some((f) => f.id === selection.id)
      ? selection.id
      : null;
  const presence = usePresence(project.project.id, pull, openFeature);
  const featureViewers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const peer of presence.peers)
      if (peer.featureId) counts.set(peer.featureId, (counts.get(peer.featureId) ?? 0) + 1);
    return counts;
  }, [presence.peers]);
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
      featureViewers,
      feature: (id) => state.features.find((f) => f.id === id),
      page: (id) => state.pages.find((p) => p.id === id),
      dep: (id) => state.deps.find((d) => d.id === id),
    }),
    [
      state,
      mode,
      selection,
      focusRequest,
      featureViewers,
      connection,
      sources,
      impactSourceId,
      showImpactFrom,
      dispatch,
      busy,
      status,
    ],
  );

  const resetMapFocus = () => {
    setSelection(null);
    setFocusRequest(null);
  };
  const aiBlocked = busy || status !== "saved" || connection !== null;
  const aiPanel = (mobile = false) => ai.display && (
    <AiInspector
      result={ai.display.result}
      query={ai.display.query}
      index={ai.index}
      suggestions={ai.suggestions}
      pending={ai.pending}
      canOpen={!aiBlocked}
      {...(mobile && { onRevealMap: () => setMobileMapResult(ai.display) })}
      onSelect={(index) => {
        resetMapFocus();
        ai.setIndex(index);
      }}
      onIgnore={ai.ignore}
      onOpen={({ sourceId, targetId }) => {
        if (
          aiBlocked ||
          !state.features.some((f) => f.id === sourceId) ||
          !state.features.some((f) => f.id === targetId) ||
          state.deps.some((d) => d.sourceId === sourceId && d.targetId === targetId)
        )
          return;
        setConnection({ sourceId, targetId });
      }}
      onClear={() => {
        resetMapFocus();
        ai.clear();
        document
          .querySelector<HTMLInputElement>('input[aria-label="Pertanyaan untuk AI"]')
          ?.focus();
      }}
      onRerun={() => {
        if (!aiBlocked && ai.display) {
          resetMapFocus();
          void ai.run(ai.display.query, true);
        }
      }}
    />
  );
  return (
    <PetaContext.Provider value={ctx}>
      <div className="flex h-dvh flex-col overflow-hidden bg-background">
        <TopBar
          projects={projects}
          projectId={project.project.id}
          busy={busy}
          status={status}
          peerCount={presence.connected ? presence.peers.length : 0}
          flowOpen={flowOpen}
          onToggleFlow={() => {
            if (flowOpen) closeFlow();
            else {
              ai.exit();
              resetMapFocus();
              setFlowProject(project.project.id);
              changeMode("map");
            }
          }}
          aiActive={ai.active}
          aiDisabled={aiBlocked || ai.checking}
          aiQuestion={
            <AiQuestion
              projectId={project.project.id}
              query={ai.query}
              onQuery={ai.setQuery}
              pending={ai.pending}
              disabled={aiBlocked}
              onSubmit={() => {
                resetMapFocus();
                void ai.run(ai.query);
              }}
            />
          }
          onToggleAi={() => {
            if (ai.active) {
              resetMapFocus();
              ai.exit();
            } else
              void ai.enable(() => {
                setFlowProject(null);
                setFlow(null);
                resetMapFocus();
              });
          }}
          onProject={onProject}
          onNew={onNew}
        />
        <AiNotice
          active={ai.active}
          checking={ai.checking}
          pending={ai.pending && mode === "map"}
          error={ai.error}
        />
        {flowOpen && <FlowPanel onHighlight={setFlow} onClose={closeFlow} />}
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
          <div
            role="alert"
            className="max-h-48 overflow-auto border-b border-border bg-fail-soft px-4 py-2 text-sm text-fail"
          >
            Ada perubahan dari tab lain. Perubahanmu belum tersimpan.
            {conflictData?.notes.map(({ runId, action, optimisticId }) => {
              const current = latestResult(
                conflictData.remote.state.results,
                action.featureId,
                runId,
              );
              return (
                <p key={optimisticId} className="whitespace-pre-wrap break-words">
                  {action.featureId}: catatanmu — {action.status}
                  {action.note && ` · ${action.note}`}. Tersimpan —{" "}
                  {current?.status ?? "Belum diuji"}
                  {current?.note && ` · ${current.note}`}.
                </p>
              );
            })}
            <button
              type="button"
              onClick={discardLocal}
              className="min-h-11 font-semibold underline"
            >
              Buang perubahan lokal dan buka versi tersimpan
            </button>
          </div>
        )}
        {/* Desktop: canvas with the inspector at the side */}
        <div inert={busy || status === "conflict"} className="hidden min-h-0 flex-1 md:flex">
          <main className="min-w-0 flex-1">
            {mode === "regression" ? (
              <div className="h-full overflow-y-auto">
                <RegressionList />
              </div>
            ) : (
              <GraphCanvas
                peers={presence.peers}
                setCursor={presence.setCursor}
                flow={ai.active || flowOpen ? canvasHighlight : null}
                surface="desktop"
              />
            )}
          </main>
          <aside
            aria-label="Inspector"
            className={cn("w-[360px] shrink-0 overflow-y-auto border-l border-border bg-card", ai.display && "xl:w-[392px]")}
          >
            {aiPanel() || <Inspector />}
          </aside>
        </div>
        {/* Keep both panes mounted so switching preserves pan, zoom and reading position. */}
        <main inert={busy || status === "conflict"} className="min-h-0 flex-1 md:hidden">
          {flowOpen || ai.active ? (
            <div className="flex h-full flex-col">
              {ai.display && (
                <div role="group" aria-label="Tampilan hasil AI" className="grid shrink-0 grid-cols-2 gap-1 border-b border-border bg-card px-3 py-1">
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-11 aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-accent-foreground"
                    aria-controls="peta-ai-summary-mobile"
                    aria-pressed={!showingAiMap}
                    onClick={() => setMobileMapResult(null)}
                  >
                    <List aria-hidden />Ringkasan
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-11 aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-accent-foreground"
                    aria-controls="peta-ai-map-mobile"
                    aria-pressed={showingAiMap}
                    onClick={() => setMobileMapResult(ai.display)}
                  >
                    <MapIcon aria-hidden />Peta
                  </Button>
                </div>
              )}
              <div className="relative min-h-0 flex-1">
                <div
                  id="peta-ai-map-mobile"
                  inert={!!ai.display && !showingAiMap}
                  className={cn("absolute inset-0", ai.display && !showingAiMap && "invisible")}
                >
                  <GraphCanvas
                    peers={presence.peers}
                    setCursor={presence.setCursor}
                    flow={canvasHighlight}
                    surface="mobile"
                  />
                </div>
                {ai.display && (
                  <aside
                    id="peta-ai-summary-mobile"
                    aria-label="Inspector AI"
                    inert={showingAiMap}
                    className={cn("absolute inset-0 overflow-y-auto overscroll-contain bg-card", showingAiMap && "invisible")}
                  >
                    {aiPanel(true)}
                  </aside>
                )}
              </div>
            </div>
          ) : (
            <MobileView />
          )}
        </main>
      </div>
    </PetaContext.Provider>
  );
}
