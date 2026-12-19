import { ChevronDown, ChevronRight, Maximize2, Minus, Plus } from "lucide-react";
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { impactStatusOf, testStatusOf, traverse } from "@/lib/peta/impact";
import { computeLayout, edgeGeometry, HEAD_H } from "@/lib/peta/layout";
import { usePeta } from "./context";
import { CritLabel, Id, ImpactLabel, TestLabel } from "./labels";
import { ConnectButton, ConnectHint } from "./ConnectControls";

import type { Peer, PresenceCursor } from "@/lib/peta/collaboration";
import type { GraphHighlight } from "@/lib/peta/graph-highlight";
import { suggestionKey } from "@/lib/peta/ai-api";

const MIN_Z = 0.3;
const MAX_Z = 1.8;
const AI_FOCUS_MS = 360;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface View {
  x: number;
  y: number;
  k: number;
}

import { FeaturePresence } from "./FeaturePresence";

export function GraphCanvas({
  peers,
  setCursor,
  flow,
  surface,
}: {
  peers: Peer[];
  setCursor: (cursor: PresenceCursor | null) => void;
  flow: GraphHighlight | null;
  surface: "desktop" | "mobile";
}) {
  const {
    state,
    dispatch,
    mode,
    selection,
    select,
    impactSourceId,
    sources,
    showImpactFrom,
    feature,
    connection,
    chooseFeature,
    focusRequest,
  } = usePeta();
  const picking = connection !== null && connection.targetId === null;
  const markers = useId();
  const [closedPages, setCollapsed] = useState<Set<string>>(() => new Set());
  const collapsed = useMemo(
    () => (flow ? new Set([...closedPages].filter((id) => !flow.pages.has(id))) : closedPages),
    [closedPages, flow],
  );
  const [view, setView] = useState<View>({ x: 40, y: 40, k: 1 });
  const paintedView = useRef(view);
  const focusFrame = useRef<number | null>(null);
  useLayoutEffect(() => { paintedView.current = view; }, [view]);
  const stopFocusMotion = useCallback(() => {
    if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    focusFrame.current = null;
  }, []);
  useEffect(() => stopFocusMotion, [stopFocusMotion]);
  const containerRef = useRef<HTMLDivElement>(null);
  const fitted = useRef(false);
  const lastFocus = useRef<typeof focusRequest>(null);
  const lastFlow = useRef("");
  const beforeFlow = useRef<View | null>(null);
  const flowKey = flow?.key ?? "";
  const smoothFocus = flow?.kind === "ai";
  const minZoom = flow?.kind === "ai" ? 0.03 : MIN_Z;

  const layout = useMemo(
    () => computeLayout(state.pages, state.features, state.deps, collapsed),
    [state.pages, state.features, state.deps, collapsed],
  );

  const fit = useCallback(() => {
    stopFocusMotion();
    const el = containerRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    if (flow) {
      const cards = [...flow.nodes].flatMap((id) => {
        const rect = layout.nodes.get(id);
        return rect ? [rect] : [];
      });
      if (!cards.length) return;
      const bounds = cards.reduce(
        (b, r) => ({
          left: Math.min(b.left, r.x),
          top: Math.min(b.top, r.y),
          right: Math.max(b.right, r.x + r.w),
          bottom: Math.max(b.bottom, r.y + r.h),
        }),
        { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity },
      );
      for (const edge of [
        ...state.deps.filter((d) => flow.edges.has(d.id)),
        ...(flow.suggestions ?? []),
      ]) {
        const a = layout.nodes.get(edge.sourceId),
          b = layout.nodes.get(edge.targetId);
        const geometry = a && b && edgeGeometry(a, b);
        if (!geometry) continue;
        bounds.left = Math.min(bounds.left, geometry.mx - 34);
        bounds.right = Math.max(bounds.right, geometry.mx + 34);
      }
      const bottom = surface === "mobile" ? 72 : 42;
      const k = clamp(
        Math.min(
          (width - 36) / (bounds.right - bounds.left),
          (height - bottom - 18) / (bounds.bottom - bounds.top),
        ),
        minZoom,
        1,
      );
      setView({
        k,
        x: width / 2 - ((bounds.left + bounds.right) * k) / 2,
        y: (height - bottom) / 2 - ((bounds.top + bounds.bottom) * k) / 2,
      });
      return;
    }
    const pad = 56;
    const k = clamp(
      Math.min((width - pad * 2) / (layout.width + 60), (height - pad * 2 - 40) / layout.height),
      MIN_Z,
      1,
    );
    setView({
      k,
      x: (width - (layout.width + 60) * k) / 2,
      y: Math.max(pad + 24, Math.min(120, (height - layout.height * k) / 2)),
    });
  }, [layout, flow, state.deps, minZoom, surface, stopFocusMotion]);

  useEffect(() => {
    if (fitted.current) return;
    const el = containerRef.current;
    if (!el || el.getBoundingClientRect().width === 0) return;
    fitted.current = true;
    fit();
  }, [fit]);

  useEffect(() => {
    if (flowKey === lastFlow.current || !containerRef.current?.clientWidth) return;
    const frame = requestAnimationFrame(() => {
      stopFocusMotion();
      if (flowKey) {
        beforeFlow.current ??= view;
        lastFlow.current = flowKey;
        fit();
      } else {
        const previous = beforeFlow.current;
        beforeFlow.current = null;
        lastFlow.current = "";
        if (previous) setView(previous);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [fit, flowKey, view, stopFocusMotion]);

  useEffect(() => {
    if (
      !focusRequest ||
      lastFocus.current === focusRequest ||
      mode !== "map" ||
      selection?.id !== focusRequest.id
    )
      return;
    const canvas = containerRef.current;
    if (!canvas?.clientWidth || !canvas.clientHeight) return;
    const pageId = state.features.find((f) => f.id === focusRequest.id)?.pageId;
    if (!pageId) return;
    const frame = requestAnimationFrame((startTime) => {
      if (collapsed.has(pageId)) {
        setCollapsed((previous) => new Set([...previous].filter((id) => id !== pageId)));
        return;
      }
      const node = layout.nodes.get(focusRequest.id);
      if (!node) return;
      lastFocus.current = focusRequest;
      stopFocusMotion();
      const from = paintedView.current;
      const fitScale = Math.min(
        (canvas.clientWidth - 36) / node.w,
        (canvas.clientHeight - 36) / node.h,
      );
      const k = clamp(Math.min(fitScale, Math.max(from.k, 1.05)), MIN_Z, MAX_Z);
      const target = {
        k,
        x: canvas.clientWidth / 2 - (node.x + node.w / 2) * k,
        y: canvas.clientHeight / 2 - (node.y + node.h / 2) * k,
      };
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const alreadyCentered = Math.hypot(target.x - from.x, target.y - from.y) < 1 &&
        Math.abs(target.k - from.k) < 0.002;
      if (!smoothFocus || reduceMotion.matches || alreadyCentered) {
        setView(target);
      } else {
        const tick = (now: number) => {
          const progress = reduceMotion.matches ? 1 : Math.min((now - startTime) / AI_FOCUS_MS, 1);
          if (progress >= 1) {
            focusFrame.current = null;
            setView(target);
            return;
          }
          const t = progress * progress * (3 - 2 * progress);
          setView({
            x: from.x + (target.x - from.x) * t,
            y: from.y + (target.y - from.y) * t,
            k: from.k + (target.k - from.k) * t,
          });
          focusFrame.current = requestAnimationFrame(tick);
        };
        focusFrame.current = requestAnimationFrame(tick);
      }
      document
        .getElementById(
          `peta-graph-node-${surface === "mobile" ? "mobile-" : ""}${focusRequest.id}`,
        )
        ?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [collapsed, focusRequest, layout, mode, selection, state.features, surface, smoothFocus, stopFocusMotion]);

  // Wheel zoom anchored at the cursor; native listener so preventDefault works.
  const wheelRef = useRef<(e: WheelEvent) => void>(() => {});
  wheelRef.current = (e) => {
    stopFocusMotion();
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
    setView((v) => {
      const next = clamp(v.k * Math.exp(-dy * 0.0015), minZoom, MAX_Z);
      const r = next / v.k;
      return { k: next, x: px - (px - v.x) * r, y: py - (py - v.y) * r };
    });
  };
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      wheelRef.current(e);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const zoomBy = (factor: number) => {
    stopFocusMotion();
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = rect.width / 2;
    const py = rect.height / 2;
    setView((v) => {
      const next = clamp(v.k * factor, minZoom, MAX_Z);
      const r = next / v.k;
      return { k: next, x: px - (px - v.x) * r, y: py - (py - v.y) * r };
    });
  };

  // Drag to pan, two fingers to pinch.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-nopan]")) return;
    stopFocusMotion();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = 0;
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && mode === "map") {
      const target = (e.target as Element).closest<HTMLElement>("[data-presence-anchor]");
      const anchor = target?.dataset["presenceAnchor"];
      const rect = target?.getBoundingClientRect();
      if (rect?.width && rect.height && anchor) {
        setCursor({
          anchor,
          x: clamp((e.clientX - rect.left) / rect.width, 0, 1),
          y: clamp((e.clientY - rect.top) / rect.height, 0, 1),
        });
      } else {
        const canvas = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - canvas.left - view.x) / view.k;
        const y = (e.clientY - canvas.top - view.y) / view.k;
        setCursor({
          anchor: "_canvas",
          x: clamp((x + 32768) / 65536, 0, 1),
          y: clamp((y + 32768) / 65536, 0, 1),
        });
      }
    }
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    if (pointers.current.size === 1) {
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      moved.current += Math.abs(dx) + Math.abs(dy);
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (pointers.current.size === 2) {
      const other = [...pointers.current.entries()].find(([id]) => id !== e.pointerId)?.[1];
      const rect = containerRef.current?.getBoundingClientRect();
      if (other && rect) {
        const before = Math.hypot(prev.x - other.x, prev.y - other.y);
        const after = Math.hypot(cur.x - other.x, cur.y - other.y);
        const px = (cur.x + other.x) / 2 - rect.left;
        const py = (cur.y + other.y) / 2 - rect.top;
        moved.current += 10;
        if (before > 0)
          setView((v) => {
            const next = clamp(v.k * (after / before), minZoom, MAX_Z);
            const r = next / v.k;
            return { k: next, x: px - (px - v.x) * r, y: py - (py - v.y) * r };
          });
      }
    }
    pointers.current.set(e.pointerId, cur);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    if (moved.current < 4 && !picking) select(null);
  };

  // What to emphasise.
  const hl = useMemo(() => {
    const nodes = new Set<string>();
    const edges = new Set<string>();
    const impactEdges = new Set<string>();
    const tags = new Map<string, string>();
    let active = false;
    if (flow) {
      return { nodes: flow.nodes, edges: flow.edges, impactEdges, tags: flow.tags, active: true };
    }
    if (mode === "impact" && impactSourceId) {
      active = true;
      nodes.add(impactSourceId);
      tags.set(impactSourceId, "Sumber masalah");
      for (const t of traverse(state.deps, impactSourceId, "up")) {
        nodes.add(t.featureId);
        tags.set(t.featureId, "Kandidat penyebab");
        for (const id of t.path) edges.add(id);
      }
      for (const i of state.impacts) {
        if (i.runId !== state.activeRunId || i.sourceFeatureId !== impactSourceId) continue;
        nodes.add(i.targetFeatureId);
        tags.set(
          i.targetFeatureId,
          i.distance === 1 ? "Dampak langsung" : `Tidak langsung · ${i.distance} langkah`,
        );
        for (const id of i.path) {
          impactEdges.add(id);
          edges.add(id);
        }
      }
    } else if (mode === "map" && selection?.kind === "feature") {
      active = true;
      nodes.add(selection.id);
      for (const d of state.deps) {
        if (!d.active) continue;
        if (d.sourceId === selection.id || d.targetId === selection.id) {
          edges.add(d.id);
          nodes.add(d.sourceId);
          nodes.add(d.targetId);
        }
      }
    }
    if (selection?.kind === "dep") {
      const d = state.deps.find((x) => x.id === selection.id);
      if (d) {
        active = true;
        edges.add(d.id);
        nodes.add(d.sourceId);
        nodes.add(d.targetId);
      }
    }
    return { nodes, edges, impactEdges, tags, active };
  }, [flow, mode, impactSourceId, selection, state.deps, state.impacts, state.activeRunId]);

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  useEffect(() => () => setCursor(null), [mode, setCursor]);

  return (
    <div
      ref={containerRef}
      data-peta-canvas={surface}
      className="canvas-dots relative h-full w-full touch-none overflow-hidden select-none"
      style={{
        backgroundSize: `${22 * view.k}px ${22 * view.k}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setCursor(null)}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
      >
        {/* Page containers */}
        {state.pages.map((p) => {
          const r = layout.pages.get(p.id);
          if (!r) return null;
          const isCollapsed = collapsed.has(p.id);
          const count = state.features.filter((f) => f.pageId === p.id).length;
          return (
            <section
              key={p.id}
              aria-label={`Halaman ${p.name}`}
              data-presence-anchor={p.id}
              className={cn(
                "absolute rounded-2xl border border-border bg-card/70 backdrop-blur-sm",
                flow?.emphasisPages && !flow.emphasisPages.has(p.id) && "opacity-30",
              )}
              style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
            >
              <button
                type="button"
                data-nopan
                onClick={() => toggle(p.id)}
                disabled={flow?.pages.has(p.id)}
                aria-expanded={!isCollapsed}
                className="flex w-full items-center gap-2 rounded-t-2xl px-3 text-left hover:bg-accent/60"
                style={{ height: HEAD_H }}
              >
                {isCollapsed ? (
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-bold">{p.name}</span>
                  <span className="block truncate font-mono text-[10px] text-muted-foreground">
                    {p.route}
                  </span>
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">{count} fitur</span>
              </button>
              {!isCollapsed && (
                <form
                  data-nopan
                  className="absolute right-3 bottom-2.5 left-3"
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
                    className="h-8 w-full rounded-lg border border-dashed border-input bg-transparent px-2.5 text-xs outline-hidden placeholder:text-muted-foreground focus:border-solid focus:border-ring focus:bg-card"
                  />
                </form>
              )}
            </section>
          );
        })}

        {/* Dependency edges */}
        <svg
          className="pointer-events-none absolute top-0 left-0 overflow-visible"
          width={1}
          height={1}
          aria-hidden
        >
          <defs>
            <marker
              id={`${markers}-arrow-dep`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="9"
              markerHeight="9"
              markerUnits="userSpaceOnUse"
              orient="auto"
            >
              <path d="M0,0.5 L9,5 L0,9.5 Z" fill="var(--dep)" />
            </marker>
            <marker
              id={`${markers}-arrow-impact`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="10"
              markerHeight="10"
              markerUnits="userSpaceOnUse"
              orient="auto"
            >
              <path d="M0,0.5 L9,5 L0,9.5 Z" fill="var(--impact)" />
            </marker>
            {flow?.suggestions?.length ? (
              <marker
                id={`${markers}-arrow-suggestion`}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="10"
                markerHeight="10"
                markerUnits="userSpaceOnUse"
                orient="auto"
              >
                <path d="M0,0.5 L9,5 L0,9.5 Z" fill="var(--ai-suggestion)" />
              </marker>
            ) : null}
          </defs>
          {state.deps.map((d) => {
            if (!d.active) return null;
            if (flow?.kind === "route" && !flow.edges.has(d.id)) return null;
            const a = layout.nodes.get(d.sourceId);
            const b = layout.nodes.get(d.targetId);
            if (!a || !b) return null;
            const g = edgeGeometry(a, b);
            if (!g) return null;
            const isImpact = hl.impactEdges.has(d.id);
            const flowDep = flow?.kind === "route" && d.type !== "WORKFLOW";
            const on = hl.edges.has(d.id);
            const dim = hl.active && !on;
            const branch = flow?.branches?.has(d.id);
            const animateAi = on && flow?.directedMotion?.has(d.id);
            const secondary = !!flow?.directedMotion && !flow.directedMotion.has(d.id);
            const selected = selection?.kind === "dep" && selection.id === d.id;
            return (
              <g key={d.id} opacity={dim ? 0.13 : 1}
                data-flow-edge={flow && on ? d.id : undefined}
                data-ai-branch-edge={branch ? d.id : undefined}>
                <path
                  d={g.d}
                  fill="none"
                  stroke={isImpact || flowDep ? "var(--impact)" : "var(--dep)"}
                  strokeWidth={secondary ? 1.8 : flow ? 3.2 : isImpact ? 2.4 : on || selected ? 2.2 : 1.5}
                  strokeOpacity={secondary ? 0.65 : isImpact || on ? 1 : 0.7}
                  strokeDasharray={flowDep ? "7 5" : undefined}
                  data-ai-flow-motion={animateAi ? "" : undefined}
                  className={cn((isImpact || animateAi) && "impact-flow", animateAi && "peta-ai-flow-motion")}
                  markerEnd={`url(#${markers}-arrow-${isImpact || flowDep ? "impact" : "dep"})`}
                />
                <path
                  d={g.d}
                  data-nopan
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                  className={
                    picking || flow?.kind === "ai"
                      ? undefined
                      : "pointer-events-auto cursor-pointer"
                  }
                  onClick={() => select({ kind: "dep", id: d.id })}
                >
                  <title>{`${d.id} · ${d.type}`}</title>
                </path>
                {on && !dim && !flow?.directedMotion && (
                  <g transform={`translate(${g.mx}, ${g.my})`}>
                    <rect
                      x={-34}
                      y={-9}
                      width={68}
                      height={18}
                      rx={9}
                      fill="var(--card)"
                      stroke={isImpact || flowDep ? "var(--impact)" : "var(--dep)"}
                      strokeWidth={1}
                    />
                    <text
                      textAnchor="middle"
                      y={3.5}
                      fontSize={9.5}
                      fontWeight={600}
                      fontFamily="var(--font-mono)"
                      fill={isImpact || flowDep ? "var(--impact-ink)" : "var(--accent-foreground)"}
                    >
                      {d.type}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          {flow?.suggestions?.map((s) => {
            const a = layout.nodes.get(s.sourceId);
            const b = layout.nodes.get(s.targetId);
            const g = a && b && edgeGeometry(a, b);
            if (!g) return null;
            return (
              <path
                key={suggestionKey(s)}
                data-ai-suggestion={suggestionKey(s)}
                d={g.d}
                fill="none"
                stroke="var(--ai-suggestion)"
                strokeWidth="2.6"
                strokeDasharray="7 5"
                markerEnd={`url(#${markers}-arrow-suggestion)`}
              />
            );
          })}
        </svg>

        {/* Feature nodes */}
        {state.features.map((f) => {
          const r = layout.nodes.get(f.id);
          if (!r || collapsed.has(f.pageId)) return null;
          const selected = connection
            ? connection.sourceId === f.id
            : selection?.kind === "feature" && selection.id === f.id;
          const dim = !picking && hl.active && !hl.nodes.has(f.id);
          const test = testStatusOf(state, f.id);
          const viewers = peers.filter((peer) => peer.featureId === f.id).length;
          const impact = impactStatusOf(state, f.id);
          const tag = hl.tags.get(f.id);
          const isSource = mode === "impact" && impactSourceId === f.id;
          return (
            <Fragment key={f.id}>
              <button
                id={`peta-graph-node-${surface === "mobile" ? "mobile-" : ""}${f.id}`}
                data-presence-anchor={f.id}
                data-flow-node={flow?.nodes.has(f.id) ? f.id : undefined}
                type="button"
                data-nopan
                aria-pressed={selected}
                disabled={picking && selected}
                aria-label={`${f.id} ${f.name}, ${test}${tag ? `, ${tag}` : ""}${impact !== "Tidak terindikasi" ? `, ${impact}` : ""}${viewers ? `, sedang dicek di ${viewers} tab lain` : ""}`}
                onClick={() => chooseFeature(f.id)}
                className={cn(
                  "absolute flex flex-col justify-between rounded-xl border bg-card px-3 py-2 text-left shadow-(--shadow-node) transition-[opacity,box-shadow,border-color] duration-200 hover:border-primary/50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                  selected ? "border-primary ring-2 ring-primary/25" : "border-border",
                  picking &&
                    (selected ? "bg-accent" : "border-dashed border-primary/65 hover:bg-accent"),
                  isSource && "border-fail ring-2 ring-fail/20",
                  flow?.nodes.has(f.id) && tag !== "Terkait" && "border-primary/65",
                  flow?.kind === "ai" &&
                    tag === "Terkait" &&
                    "border-dashed border-muted-foreground/65",
                  flow?.kind === "ai" && tag === "Masuk" && "border-double border-3",
                  !flow && tag && !isSource && tag !== "Kandidat penyebab" && "border-impact",
                  dim && "opacity-30",
                )}
                style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
              >
                <FeaturePresence count={viewers} floating />
                {tag && (
                  <span
                    className={cn(
                      "absolute -top-2.5 right-2 rounded-full px-2 py-0.5 text-[10px] font-bold",
                      isSource
                        ? "bg-fail text-primary-foreground"
                        : tag === "Terkait"
                          ? "bg-muted text-foreground border border-border"
                          : tag === "Masuk"
                            ? "bg-accent text-accent-foreground border border-primary/35"
                            : flow || tag === "Kandidat penyebab"
                              ? "bg-primary text-primary-foreground"
                              : "bg-impact text-foreground",
                    )}
                  >
                    {tag}
                  </span>
                )}
                <span className="flex items-center justify-between gap-2">
                  <Id>{f.id}</Id>
                  <CritLabel value={f.criticality} />
                </span>
                <span className="truncate text-[13px] font-semibold">{f.name}</span>
                <span className="flex items-center gap-1 overflow-hidden">
                  <TestLabel status={test} />
                  {impact !== "Tidak terindikasi" && <ImpactLabel status={impact} />}
                </span>
              </button>
              {mode === "map" && selected && !connection && !flow && state.features.length > 1 && (
                <ConnectButton
                  id={f.id}
                  iconOnly
                  className="absolute z-10 size-11 shadow-(--shadow-panel)"
                  style={{
                    left: r.x + r.w - 24 / view.k,
                    top: r.y + r.h / 2 - 22 / view.k,
                    transform: `scale(${1 / view.k})`,
                    transformOrigin: "top left",
                  }}
                />
              )}
            </Fragment>
          );
        })}
      </div>

      {mode === "map" &&
        peers.map(({ id, cursor }) => {
          if (!cursor) return null;
          const box = layout.nodes.get(cursor.anchor) ?? layout.pages.get(cursor.anchor);
          if (!box && cursor.anchor !== "_canvas") return null;
          const x = box ? box.x + box.w * cursor.x : cursor.x * 65536 - 32768;
          const y = box ? box.y + box.h * cursor.y : cursor.y * 65536 - 32768;
          const color = `hsl(${parseInt(id.slice(0, 4), 16) % 360} 66% 32%)`;
          return (
            <div
              key={id}
              data-peta-cursor={id}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 z-20 motion-safe:transition-transform motion-safe:duration-150"
              style={{
                color,
                transform: `translate(${view.x + x * view.k}px, ${view.y + y * view.k}px)`,
              }}
            >
              <svg width="16" height="20" viewBox="0 0 16 20" className="drop-shadow-sm">
                <path
                  d="M2 1v16l4.3-4.3 2.6 5.8 2.6-1.2-2.6-5.7h5.5z"
                  fill="currentColor"
                  stroke="white"
                  strokeWidth="1.3"
                />
              </svg>
              <span
                className="ml-3 block w-max rounded px-1.5 py-0.5 text-[11px] font-medium text-white"
                style={{ backgroundColor: color }}
              >
                Pemilik
              </span>
            </div>
          );
        })}
      <ConnectHint className="absolute top-3 right-3 left-3 z-20 max-w-md" />
      {/* Impact source picker */}
      {mode === "impact" && (
        <div
          data-nopan
          className="absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card/95 p-1.5 shadow-(--shadow-panel) backdrop-blur-sm"
        >
          <span className="px-1.5 text-xs font-medium text-muted-foreground">Sumber masalah</span>
          {sources.length === 0 && (
            <span className="px-1.5 py-1 text-xs">Belum ada hasil Gagal pada run aktif.</span>
          )}
          {sources.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={impactSourceId === id}
              onClick={() => showImpactFrom(id)}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                impactSourceId === id
                  ? "bg-fail-soft text-fail"
                  : "text-muted-foreground hover:bg-accent",
              )}
            >
              {feature(id)?.name ?? id}
            </button>
          ))}
        </div>
      )}

      {/* Legend */}
      <div
        data-nopan
        className="absolute bottom-14 left-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-border bg-card/95 px-3 py-2 text-[11px] text-muted-foreground backdrop-blur-sm md:bottom-3"
      >
        <span className="flex items-center gap-1.5">
          <svg width="26" height="6" aria-hidden>
            <line x1="0" y1="3" x2="26" y2="3" stroke="var(--dep)" strokeWidth="2" className={flow?.directedMotion ? "peta-ai-flow-key" : undefined} />
          </svg>
          {flow?.kind === "route" ? "Jalur workflow" : flow?.directedMotion ? "Jalur utama" : "Dependency"}
        </span>
        {flow?.kind !== "ai" && (
          <span className="flex items-center gap-1.5">
            <svg width="26" height="6" aria-hidden>
              <line
                x1="0"
                y1="3"
                x2="26"
                y2="3"
                stroke="var(--impact)"
                strokeWidth="2.4"
                strokeDasharray="6 4"
              />
            </svg>
            {flow ? "Dependensi" : "Potensi dampak"}
          </span>
        )}
        {flow?.directedMotion && [...flow.edges].some((id) => !flow.directedMotion?.has(id)) && (
          <span className="flex items-center gap-1.5">
            <svg width="26" height="6" aria-hidden>
              <line x1="0" y1="3" x2="26" y2="3" stroke="var(--dep)" strokeWidth="1.5" strokeOpacity="0.65" />
            </svg>
            Relasi di luar jalur utama
          </span>
        )}
        {!!flow?.suggestions?.length && (
          <span className="flex items-center gap-1.5">
            <svg width="26" height="6" aria-hidden>
              <line
                x1="0"
                y1="3"
                x2="26"
                y2="3"
                stroke="var(--ai-suggestion)"
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
            </svg>
            Saran relasi
          </span>
        )}
      </div>

      {/* Zoom controls */}
      <div
        data-nopan
        className="absolute right-3 bottom-3 flex items-center rounded-xl border border-border bg-card/95 p-0.5 backdrop-blur-sm"
      >
        <CtlButton label="Perkecil" onClick={() => zoomBy(1 / 1.25)}>
          <Minus className="size-4" />
        </CtlButton>
        <span className="w-11 text-center font-mono text-[11px] text-muted-foreground">
          {Math.round(view.k * 100)}%
        </span>
        <CtlButton label="Perbesar" onClick={() => zoomBy(1.25)}>
          <Plus className="size-4" />
        </CtlButton>
        <CtlButton label="Paskan ke layar" onClick={fit}>
          <Maximize2 className="size-3.5" />
        </CtlButton>
      </div>
    </div>
  );
}

function CtlButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground"
    >
      {children}
    </button>
  );
}
