import type { Dependency, Feature, Page } from "./types";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const PAGE_W = 288;
export const HEAD_H = 52;
export const NODE_H = 78;
const NODE_GAP = 10;
const PAD = 12;
const ADD_H = 40;
const COL_GAP = 128;
const ROW_GAP = 36;

export interface GraphLayout {
  pages: Map<string, Rect>;
  nodes: Map<string, Rect>;
  width: number;
  height: number;
}

/** Automatic layout: pages are placed in columns by their depth in the cross-page flow. */
export function computeLayout(
  pages: Page[],
  features: Feature[],
  deps: Dependency[],
  collapsed: ReadonlySet<string>,
): GraphLayout {
  const pageOf = new Map(features.map((f) => [f.id, f.pageId]));
  const out = new Map<string, Set<string>>();
  const hasIncoming = new Set<string>();
  for (const d of deps) {
    if (!d.active) continue;
    const a = pageOf.get(d.sourceId);
    const b = pageOf.get(d.targetId);
    if (!a || !b || a === b) continue;
    out.set(a, (out.get(a) ?? new Set()).add(b));
    hasIncoming.add(b);
  }
  const depth = new Map<string, number>();
  let frontier = pages.filter((p) => !hasIncoming.has(p.id)).map((p) => p.id);
  if (frontier.length === 0 && pages[0]) frontier = [pages[0].id];
  for (const id of frontier) depth.set(id, 0);
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const to of out.get(id) ?? []) {
        if (depth.has(to)) continue;
        depth.set(to, (depth.get(id) ?? 0) + 1);
        next.push(to);
      }
    }
    frontier = next;
  }

  const pageRects = new Map<string, Rect>();
  const nodeRects = new Map<string, Rect>();
  const colY = new Map<number, number>();
  let width = 0;
  let height = 0;
  for (const p of pages) {
    const col = depth.get(p.id) ?? 0;
    const x = col * (PAGE_W + COL_GAP);
    const y = colY.get(col) ?? 0;
    const own = features.filter((f) => f.pageId === p.id);
    const isCollapsed = collapsed.has(p.id);
    const h = isCollapsed
      ? HEAD_H
      : HEAD_H + own.length * (NODE_H + NODE_GAP) + ADD_H + PAD;
    pageRects.set(p.id, { x, y, w: PAGE_W, h });
    own.forEach((f, i) => {
      nodeRects.set(
        f.id,
        isCollapsed
          ? { x, y, w: PAGE_W, h: HEAD_H }
          : {
              x: x + PAD,
              y: y + HEAD_H + i * (NODE_H + NODE_GAP),
              w: PAGE_W - PAD * 2,
              h: NODE_H,
            },
      );
    });
    colY.set(col, y + h + ROW_GAP);
    width = Math.max(width, x + PAGE_W);
    height = Math.max(height, y + h);
  }
  return { pages: pageRects, nodes: nodeRects, width, height };
}

export function edgeGeometry(a: Rect, b: Rect): { d: string; mx: number; my: number } | null {
  if (a.x === b.x && a.y === b.y) return null;
  const ay = a.y + a.h / 2;
  const by = b.y + b.h / 2;
  if (b.x > a.x + a.w) {
    const sx = a.x + a.w;
    const tx = b.x - 3;
    const dx = Math.max(40, (tx - sx) / 2);
    return {
      d: `M${sx},${ay} C${sx + dx},${ay} ${tx - dx},${by} ${tx},${by}`,
      mx: (sx + tx) / 2,
      my: (ay + by) / 2,
    };
  }
  if (b.x + b.w < a.x) {
    const sx = a.x;
    const tx = b.x + b.w + 3;
    const dx = Math.max(40, (sx - tx) / 2);
    return {
      d: `M${sx},${ay} C${sx - dx},${ay} ${tx + dx},${by} ${tx},${by}`,
      mx: (sx + tx) / 2,
      my: (ay + by) / 2,
    };
  }
  // Same column: loop out on the right side.
  const sx = a.x + a.w;
  const tx = b.x + b.w + 3;
  const sy = ay - 9;
  const ty = by + 9;
  const bulge = 34 + Math.abs(ty - sy) * 0.2;
  return {
    d: `M${sx},${sy} C${sx + bulge},${sy} ${tx + bulge},${ty} ${tx},${ty}`,
    mx: Math.max(sx, tx) + bulge * 0.75,
    my: (sy + ty) / 2,
  };
}
