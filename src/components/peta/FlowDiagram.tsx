import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { flowBetween } from "@/lib/peta/flow-path";
import type { Page } from "@/lib/peta/types";
import { cn } from "@/lib/utils";

type Result = NonNullable<ReturnType<typeof flowBetween>>;
type Wire = { id: string; d: string; workflow: boolean };

export function FlowDiagram({
  result,
  from,
  to,
  pages,
}: {
  result: Result;
  from: string;
  to: string;
  pages: Page[];
}) {
  const marker = useId();
  const canvas = useRef<HTMLDivElement>(null);
  const [wires, setWires] = useState<Wire[]>([]);
  const labels = useMemo(() => new Map(pages.map(({ id, name }) => [id, name])), [pages]);
  const names = useMemo(
    () => new Map(result.features.map(({ id, name }) => [id, name])),
    [result.features],
  );
  const placement = useMemo(() => {
    const list = [...result.features].sort(
      (a, b) => result.rank.get(a.id)! - result.rank.get(b.id)!,
    );
    const spans = new Map<number, number>();
    for (const { sourceId, targetId } of result.edges) {
      const a = result.rank.get(sourceId)! + 1,
        b = result.rank.get(targetId)!;
      if (a < b) {
        spans.set(a, (spans.get(a) ?? 0) + 1);
        spans.set(b, (spans.get(b) ?? 0) - 1);
      }
    }
    let previous = -1,
      skipping = 0,
      row = 1;
    return list.map((feature) => {
      const rank = result.rank.get(feature.id)!;
      if (rank !== previous) {
        for (let i = previous + 1; i <= rank; i++) skipping += spans.get(i) ?? 0;
        previous = rank;
        row = skipping ? 2 : 1;
      }
      return { feature, col: rank + 1, row: row++ };
    });
  }, [result]);
  const cols = placement.at(-1)?.col ?? 1;

  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const cards = [...element.querySelectorAll<HTMLElement>("[data-flow-node]")];
    const update = () => {
      const origin = element.getBoundingClientRect();
      if (!origin.width || !origin.height) return;
      const vertical = getComputedStyle(element).getPropertyValue("--flow-vertical").trim() === "1";
      const rects = new Map(
        cards.map((card) => [card.dataset["flowNode"]!, card.getBoundingClientRect()]),
      );
      const parallel = new Map<string, number>();
      setWires(
        result.edges.flatMap((edge) => {
          const a = rects.get(edge.sourceId),
            b = rects.get(edge.targetId);
          if (!a || !b) return [];
          const key = JSON.stringify([edge.sourceId, edge.targetId]);
          const n = parallel.get(key) ?? 0;
          parallel.set(key, n + 1);
          const offset = Math.min(n, 4) * 4;
          let d: string;
          if (vertical) {
            const baseX = (r: DOMRect) => r.left + Math.min(30, r.width / 4) + offset - origin.left;
            const x = baseX(a),
              X = baseX(b),
              y = a.bottom - origin.top,
              Y = b.top - origin.top - 2;
            if (Y > y) {
              const m = (y + Y) / 2;
              d = `M${x} ${y} C${x} ${m} ${X} ${m} ${X} ${Y}`;
            } else {
              const left = Math.min(a.left, b.left) - origin.left - 2;
              const ay = a.top + a.height * 0.65 - origin.top,
                by = b.top + b.height * 0.35 - origin.top;
              d = `M${a.left - origin.left} ${ay} C${left - 18} ${ay} ${left - 18} ${by} ${b.left - origin.left - 2} ${by}`;
            }
          } else {
            const x = a.right - origin.left,
              X = b.left - origin.left - 2;
            const y = a.top + a.height * 0.5 + offset - origin.top,
              Y = b.top + b.height * 0.5 + offset - origin.top;
            if (X > x) {
              const m = (x + X) / 2;
              d = `M${x} ${y} C${m} ${y} ${m} ${Y} ${X} ${Y}`;
            } else {
              const ax = a.left + a.width * 0.65 - origin.left,
                bx = b.left + b.width * 0.35 - origin.left;
              const ay = a.top - origin.top,
                by = b.top - origin.top - 2,
                top = Math.min(ay, by) - 20;
              d = `M${ax} ${ay} C${ax} ${top} ${bx} ${top} ${bx} ${by}`;
            }
          }
          return [{ id: edge.id, d, workflow: edge.type === "WORKFLOW" }];
        }),
      );
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [result]);

  return (
    <>
      <div
        className="overflow-x-auto focus-visible:ring-2 focus-visible:ring-ring"
        role="region"
        aria-label="Diagram sambungan"
        tabIndex={0}
      >
        <div
          ref={canvas}
          className="peta-flow-diagram"
          style={{ "--flow-cols": cols } as CSSProperties}
        >
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 size-full overflow-visible"
            data-flow-wires
          >
            <defs>
              {[true, false].map((workflow) => (
                <marker
                  key={String(workflow)}
                  id={`${marker}-${workflow}`}
                  markerWidth="9"
                  markerHeight="9"
                  markerUnits="userSpaceOnUse"
                  refX="8"
                  refY="4.5"
                  orient="auto"
                >
                  <path
                    d="M0 0L9 4.5L0 9Z"
                    fill={workflow ? "var(--primary)" : "var(--impact-foreground)"}
                  />
                </marker>
              ))}
            </defs>
            {wires.map(({ id, d, workflow }) => (
              <path
                key={id}
                data-flow-edge={id}
                d={d}
                fill="none"
                stroke={workflow ? "var(--primary)" : "var(--impact-foreground)"}
                strokeWidth="2"
                strokeDasharray={workflow ? undefined : "5 4"}
                markerEnd={`url(#${marker}-${workflow})`}
              />
            ))}
          </svg>
          <ul className="peta-flow-cards" aria-label="Fitur dalam jalur">
            {placement.map(({ feature, col, row }) => {
              const isStart = feature.id === from,
                isEnd = feature.id === to;
              return (
                <li
                  key={feature.id}
                  data-flow-node={feature.id}
                  data-branch={row > 1 || undefined}
                  style={{ gridColumn: col, gridRow: row }}
                  className={cn(
                    "relative min-w-0 rounded-lg border border-border bg-card p-3 shadow-(--shadow-node)",
                    (isStart || isEnd) && "border-primary/55",
                    isEnd && "bg-accent/25",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-0.5 text-[11px]">
                    <span className="font-mono text-muted-foreground">{feature.id}</span>
                    {(isStart || isEnd) && (
                      <span
                        className={cn(
                          "rounded px-1.5 font-bold",
                          isStart ? "bg-primary text-primary-foreground" : "bg-accent text-primary",
                        )}
                      >
                        {isStart ? "Awal" : "Akhir"}
                      </span>
                    )}
                  </div>
                  <h4 className="mt-1.5 wrap-anywhere text-sm leading-snug font-bold">
                    {feature.name}
                  </h4>
                  {labels.has(feature.pageId) && (
                    <p className="mt-1 wrap-anywhere text-xs text-muted-foreground">
                      {labels.get(feature.pageId)}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <details className="mb-1 text-xs text-muted-foreground">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold text-primary">
          Rincian sambungan
        </summary>
        <ul className="space-y-2 rounded-lg border border-border bg-card px-4 py-3">
          {result.edges.map((edge) => (
            <li key={edge.id}>
              <p className="wrap-anywhere font-semibold text-foreground">
                {names.get(edge.sourceId)} → {names.get(edge.targetId)} ({edge.type})
              </p>
              {edge.condition && (
                <p className="wrap-anywhere">
                  Kondisi: {edge.condition}
                  {!edge.conditionKnown && " · Perlu konfirmasi"}
                </p>
              )}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}
