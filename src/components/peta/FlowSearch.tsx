import { ArrowRight, GitFork, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { indexFeatures, searchFeatures } from "@/lib/peta/feature-search";
import { buildFlowGraph, flowBetween, flowTargets } from "@/lib/peta/flow-path";
import type { GraphHighlight } from "@/lib/peta/graph-highlight";
import { cn } from "@/lib/utils";
import { usePeta } from "./context";

function Endpoint({
  label,
  entries,
  selected,
  disabled,
  choose,
}: {
  label: string;
  entries: ReturnType<typeof indexFeatures>;
  selected: string | undefined;
  disabled?: boolean;
  choose: (id: string) => void;
}) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const name = entries.find(({ feature }) => feature.id === selected)?.feature.name ?? "";
  const results = query.trim()
    ? searchFeatures(entries, query)
    : { hits: entries.slice(0, 30), total: entries.length };
  const current = Math.min(active, results.hits.length - 1);
  const expanded = open && !disabled;
  const pick = (id: string) => {
    choose(id);
    setOpen(false);
  };
  const begin = () => {
    setQuery("");
    setActive(0);
    setOpen(true);
  };
  return (
    <div className="relative min-w-0">
      <label htmlFor={uid} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className="flex items-center gap-2 rounded-lg border border-primary/25 bg-accent/30 px-2.5 text-primary focus-within:ring-2 focus-within:ring-ring has-disabled:opacity-60">
        <Search aria-hidden className="size-4 shrink-0" />
        <input
          id={uid}
          role="combobox"
          type="text"
          autoComplete="off"
          disabled={disabled}
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={`${uid}-list`}
          aria-activedescendant={expanded && current >= 0 ? `${uid}-${current}` : undefined}
          value={expanded ? query : name}
          placeholder="Cari nama atau ID fitur…"
          onFocus={begin}
          onClick={() => {
            if (!expanded) begin();
          }}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && expanded) {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
            }
            if (e.key === "Enter" && expanded && current >= 0) {
              e.preventDefault();
              pick(results.hits[current]!.feature.id);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              if (!expanded) {
                begin();
                return;
              }
              if (!results.hits.length) return;
              const next =
                (current + (e.key === "ArrowDown" ? 1 : -1) + results.hits.length) %
                results.hits.length;
              setActive(next);
              document.getElementById(`${uid}-${next}`)?.scrollIntoView?.({ block: "nearest" });
            }
          }}
          className="min-h-11 w-full min-w-0 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        />
      </div>
      <div
        hidden={!expanded}
        className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-52 overflow-auto rounded-lg border border-border bg-card p-1.5 shadow-lg"
      >
        <ul id={`${uid}-list`} role="listbox" aria-label={label}>
          {results.hits.map(({ feature, page }, i) => (
            <li
              id={`${uid}-${i}`}
              key={feature.id}
              role="option"
              aria-selected={current === i}
              onPointerDown={(e) => {
                if (e.pointerType !== "touch") e.preventDefault();
              }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(feature.id)}
              className="flex min-h-11 cursor-pointer flex-col justify-center rounded-md px-2.5 py-1.5 hover:bg-accent/60 aria-selected:bg-accent"
            >
              <span className="wrap-anywhere text-sm font-semibold">{feature.name}</span>
              <span className="wrap-anywhere text-xs text-muted-foreground">
                {feature.id}
                {page && ` · ${page.name}`}
              </span>
            </li>
          ))}
        </ul>
        <p
          aria-live="polite"
          className={cn(
            "px-2.5 py-1.5 text-xs text-muted-foreground",
            results.total > 0 && results.total <= results.hits.length && "sr-only",
          )}
        >
          {!results.total
            ? "Tidak ada fitur yang cocok."
            : results.total > results.hits.length
              ? `Menampilkan ${results.hits.length} dari ${results.total} fitur. Ketik untuk mempersempit.`
              : `${results.total} fitur tersedia.`}
        </p>
      </div>
    </div>
  );
}

export function FlowSearch({
  busy,
  open,
  onToggle,
}: {
  busy: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { connection } = usePeta();
  return (
    <button
      id="peta-flow-trigger"
      type="button"
      disabled={busy || connection !== null}
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={open ? "peta-flow-panel" : undefined}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-input bg-card px-2.5 text-xs font-semibold whitespace-nowrap text-primary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 aria-expanded:border-primary/50 aria-expanded:bg-accent"
    >
      <GitFork aria-hidden className="size-4" /> Cari Jalur
    </button>
  );
}

export function FlowPanel({
  onHighlight,
  onClose,
}: {
  onHighlight: (value: GraphHighlight | null) => void;
  onClose: () => void;
}) {
  const { state } = usePeta();
  const [from, setFrom] = useState<string>();
  const [to, setTo] = useState<string>();
  const [include, setInclude] = useState(true);
  const graph = useMemo(
    () => buildFlowGraph(state.features, state.deps, include),
    [state.features, state.deps, include],
  );
  const index = useMemo(
    () => indexFeatures(graph.features, state.pages),
    [graph.features, state.pages],
  );
  const targets = useMemo(
    () => (from ? flowTargets(graph, from) : new Set<string>()),
    [graph, from],
  );
  const choices = useMemo(
    () => index.filter(({ feature }) => targets.has(feature.id)),
    [index, targets],
  );
  const selectedEnd = to && targets.has(to) ? to : undefined;
  const result = useMemo(
    () => (from && selectedEnd ? flowBetween(graph, from, selectedEnd) : null),
    [graph, from, selectedEnd],
  );
  useEffect(() => {
    onHighlight(
      result && from && selectedEnd
        ? {
            kind: "route",
            key: JSON.stringify(["route", from, selectedEnd, result.edges.map((edge) => edge.id)]),
            tags: new Map([
              [from, "Awal"],
              [selectedEnd, "Akhir"],
            ]),
            nodes: new Set(result.features.map((feature) => feature.id)),
            pages: new Set(result.features.map((feature) => feature.pageId)),
            edges: new Set(result.edges.map((edge) => edge.id)),
          }
        : null,
    );
  }, [from, onHighlight, result, selectedEnd]);
  return (
    <section
      id="peta-flow-panel"
      aria-label="Cari Jalur"
      className="relative z-30 shrink-0 border-b border-primary/20 bg-card px-3 pt-2 md:px-4"
    >
      <div className="mx-auto max-w-4xl pr-12">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-3.5">
          <Endpoint
            label="Titik awal"
            entries={index}
            selected={from}
            choose={(id) => {
              setFrom(id);
              if (to && !flowTargets(graph, id).has(to)) setTo(undefined);
            }}
          />
          <ArrowRight aria-hidden className="mb-3 hidden size-5 text-primary sm:block" />
          <Endpoint
            key={from ?? "no-start"}
            label="Titik akhir"
            entries={choices}
            selected={selectedEnd}
            disabled={!choices.length}
            choose={setTo}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 text-xs text-muted-foreground">
          <p role="status" className="py-1">
            {result
              ? `${result.features.length} fitur · ${result.edges.length} sambungan`
              : !from
                ? "Pilih titik awal terlebih dahulu."
                : choices.length
                  ? `${choices.length} fitur dapat dicapai dari titik awal.`
                  : "Tidak ada tujuan yang terhubung dengan pilihan ini."}
          </p>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={include}
              onChange={(e) => {
                setInclude(e.target.checked);
                if (
                  from &&
                  to &&
                  !flowTargets(
                    buildFlowGraph(state.features, state.deps, e.target.checked),
                    from,
                  ).has(to)
                )
                  setTo(undefined);
              }}
            />{" "}
            Sertakan dependensi
          </label>
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup Cari Jalur"
        title="Tutup Cari Jalur"
        className="absolute top-3 right-3 grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X aria-hidden className="size-4" />
      </button>
    </section>
  );
}
