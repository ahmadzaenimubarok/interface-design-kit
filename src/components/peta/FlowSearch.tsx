import { ArrowRight, GitFork, Search } from "lucide-react";
import { useId, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { indexFeatures, searchFeatures } from "@/lib/peta/feature-search";
import { buildFlowGraph, flowBetween, flowTargets } from "@/lib/peta/flow-path";
import { cn } from "@/lib/utils";
import { usePeta } from "./context";
import { FlowDiagram } from "./FlowDiagram";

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

export function FlowSearch({ busy }: { busy: boolean }) {
  const { connection } = usePeta();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          disabled={busy || connection !== null}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-input bg-card px-2.5 text-xs font-semibold whitespace-nowrap text-primary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          <GitFork aria-hidden className="size-4" /> Cari Jalur
        </button>
      </DialogTrigger>
      <DialogContent
        className="flex max-h-[calc(100dvh-1rem)] max-w-[min(96vw,88rem)] flex-col gap-0 overflow-auto rounded-xl border-border p-0"
        closeLabel="Tutup Cari Jalur"
      >
        <FlowPanel />
      </DialogContent>
    </Dialog>
  );
}

function FlowPanel() {
  const { state } = usePeta();
  const [from, setFrom] = useState<string>();
  const [to, setTo] = useState<string>();
  const [include, setInclude] = useState(false);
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
  const depPresent = result?.edges.some((edge) => edge.type !== "WORKFLOW");
  return (
    <>
      <div className="border-b border-border bg-card px-4 pt-5 pb-2 sm:px-6">
        <DialogTitle className="pr-10 text-xl font-bold sm:text-2xl">Cari Jalur</DialogTitle>
        <DialogDescription className="mt-1 max-w-[65ch]">
          Pilih dua fitur untuk melihat semua jalur yang menghubungkan keduanya.
        </DialogDescription>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end sm:gap-3.5">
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
        <div className="mt-1 flex flex-wrap items-center gap-x-4 text-xs text-muted-foreground">
          <p aria-live="polite" className="py-1">
            {!from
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
      <section
        aria-label="Peta jalur"
        className="peta-flow-board relative min-h-52 px-4 py-4 sm:px-6"
      >
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-1">
          <h3 className="text-base font-bold">Peta jalur</h3>
          {result && (
            <p className="text-xs text-muted-foreground">
              <span className="font-bold text-primary">━</span> Workflow
              {depPresent && (
                <>
                  {" "}
                  <span className="ml-2 font-bold text-impact-foreground">┄</span> Dependensi
                </>
              )}
            </p>
          )}
        </div>
        {result && from && selectedEnd ? (
          <>
            <p role="status" className="text-xs text-muted-foreground">
              {result.features.length} fitur · {result.edges.length} sambungan
            </p>
            <FlowDiagram result={result} from={from} to={selectedEnd} pages={state.pages} />
            {depPresent && (
              <p className="text-xs text-muted-foreground">
                Dependensi menunjukkan hubungan antarfitur, bukan urutan tindakan pengguna.
              </p>
            )}
          </>
        ) : (
          <p className="rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            {from
              ? choices.length
                ? "Pilih titik akhir untuk menampilkan jalur."
                : "Coba titik awal lain atau sertakan dependensi."
              : "Pilih titik awal, lalu pilih salah satu tujuan yang terhubung."}
          </p>
        )}
      </section>
    </>
  );
}
