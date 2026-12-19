import { ArrowRight, ChevronDown, History, LocateFixed, Search } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  suggestionKey,
  type AiBranchKind,
  type AiCandidate,
  type AiLiveDetails,
  type AiSearchResult,
  type AiSuggestion,
} from "@/lib/peta/ai-api";
import { matchingAiQueries } from "@/lib/peta/ai-history";
import { cn } from "@/lib/utils";
import { usePeta } from "./context";
import { ImpactLabel, TestLabel, TypeTag } from "./labels";

export function AiQuestion({
  projectId,
  query,
  onQuery,
  onSubmit,
  disabled,
  pending,
}: {
  projectId: number;
  query: string;
  onQuery: (value: string) => void;
  onSubmit: (text: string) => void;
  disabled: boolean;
  pending: boolean;
}) {
  const field = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(-1);
  const choices = open && !disabled && !pending ? matchingAiQueries(projectId, query) : [];
  const close = () => { setOpen(false); setSelected(-1); };
  const submit = (text: string, fromSuggestion = false) => {
    if (!text.trim() || disabled || pending) return;
    if (fromSuggestion) onQuery(text);
    close();
    if (window.matchMedia("(max-width: 767px)").matches) {
      field.current?.setSelectionRange(0, 0);
      field.current?.blur();
    }
    onSubmit(text);
  };
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
  }, []);
  return (
    <form
      aria-label="Pencarian AI"
      className="relative flex min-w-0 flex-1 items-center rounded-lg border border-primary/35 bg-accent/35 focus-within:ring-2 focus-within:ring-ring lg:w-[clamp(12rem,22vw,18rem)] lg:flex-none"
      onSubmit={(e) => {
        e.preventDefault();
        submit(query);
      }}
    >
      <input
        ref={field}
        aria-label="Pertanyaan untuk AI"
        aria-describedby="peta-ai-privacy peta-ai-history-note"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={choices.length > 0}
        aria-controls={choices.length ? listId : undefined}
        aria-activedescendant={choices[selected] ? `${listId}-${selected}` : undefined}
        placeholder="Tanya tentang peta…"
        enterKeyHint="search"
        className="min-h-11 w-full min-w-0 bg-transparent pl-2.5 text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        value={query}
        onChange={(e) => {
          onQuery(e.target.value);
          setSelected(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={close}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape" && choices.length) {
            e.preventDefault();
            close();
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            if (!choices.length) { setOpen(true); return; }
            e.preventDefault();
            const offset = e.key === "ArrowDown" ? 1 : -1;
            setSelected(selected < 0 && offset < 0 ? choices.length - 1 : (selected + offset + choices.length) % choices.length);
          } else if (e.key === "Enter" && choices[selected]) {
            e.preventDefault();
            submit(choices[selected], true);
          }
        }}
        maxLength={500}
        autoComplete="off"
        disabled={disabled}
      />
      <button
        type="submit"
        aria-label="Cari dengan AI"
        title="Cari dengan AI"
        disabled={disabled || pending || !query.trim()}
        className="grid size-11 shrink-0 place-items-center rounded-r-lg text-primary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45"
      >
        <Search aria-hidden className="size-4" />
      </button>
      {choices.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Riwayat pencarian AI" className="absolute inset-x-0 top-full z-30 mt-2 max-h-64 overflow-y-auto rounded-lg border border-border bg-card p-1 text-card-foreground shadow-md">
          {choices.map((text, i) => (
            <li
              key={text}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={selected === i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => submit(text, true)}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm hover:bg-accent aria-selected:bg-accent"
            >
              <History aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 wrap-anywhere">{text}</span>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

export function AiNotice({
  active,
  pending,
  checking,
  error,
}: {
  active: boolean;
  pending: boolean;
  checking: boolean;
  error: string;
}) {
  if (!active && !checking && !error) return null;
  return (
    <div className="shrink-0 border-b border-border bg-card px-3 py-1.5 text-center text-xs leading-relaxed md:px-4">
      {active && (
        <p id="peta-ai-privacy" className="text-muted-foreground">
          Pertanyaan dan bagian peta yang relevan dikirim ke provider AI.
          <span id="peta-ai-history-note" className="sr-only">Pertanyaan yang berhasil diproses disimpan di cookie browser hingga 24 jam untuk saran pencarian.</span>
        </p>
      )}
      {checking && (
        <p role="status" className="text-muted-foreground">
          Memeriksa pengaturan AI…
        </p>
      )}
      {pending && (
        <p role="status" className="font-semibold text-primary">
          Mencari di peta…
        </p>
      )}
      {error && (
        <p role="alert" className="font-medium text-fail">
          {error}
        </p>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2 border-t border-border py-4">
      <h3 className="text-sm font-bold">{title}</h3>
      {children}
    </section>
  );
}

function ResultDetails({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <details className="group border-t border-border">
      <summary aria-label={count === undefined ? title : `${title}, ${count}`} className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-sm text-sm font-semibold hover:text-primary focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {title}
        {count !== undefined && <span className="text-xs font-normal tabular-nums text-muted-foreground">{count}</span>}
        <ChevronDown aria-hidden className="ml-auto size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
      </summary>
      <div className="grid gap-2 pb-4">{children}</div>
    </details>
  );
}

const branchLabel: Record<AiBranchKind, string> = {
  blocked: "Validasi / blokir",
  recovery: "Pemulihan / coba lagi",
  choice: "Pilihan",
  other: "Cabang lain",
};

function ModelText({ children }: { children: string }) {
  if (!children) return null;
  return (
    <p className="wrap-anywhere text-xs leading-relaxed text-muted-foreground">
      <span className="font-semibold">Dibuat AI</span> · {children}
    </p>
  );
}

export function AiInspector({
  result,
  query,
  index,
  suggestions,
  pending,
  canOpen,
  onSelect,
  onIgnore,
  onOpen,
  onRerun,
  onClear,
  onRevealMap,
}: {
  result: AiSearchResult;
  query: string;
  index: number;
  suggestions: AiSuggestion[];
  pending: boolean;
  canOpen: boolean;
  onSelect: (i: number) => void;
  onIgnore: (s: AiSuggestion) => void;
  onOpen: (s: AiSuggestion) => void;
  onRerun: () => void;
  onClear: () => void;
  onRevealMap?: () => void;
}) {
  const { feature, focusFeature, connection } = usePeta();
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const candidate: AiCandidate | undefined = result.candidates[index];
  const details: AiLiveDetails = candidate ?? result.relatedDetails;
  const name = (id: string) => feature(id)?.name ?? id;
  const focus = (id: string) => {
    setSelectedNode(id);
    onRevealMap?.();
    focusFeature(id);
  };
  const shortLink = (id: string) => (
    <button
      type="button"
      disabled={!feature(id) || !!connection}
      onClick={() => focus(id)}
      className="inline-flex min-h-11 items-center gap-2 rounded-sm text-left text-sm font-semibold wrap-anywhere text-primary underline-offset-3 hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-55"
    >
      <span>{name(id)}</span>
      <LocateFixed aria-hidden className="size-3.5 shrink-0 opacity-70" />
    </button>
  );
  const notes = { trigger: "Trigger", condition: "Kondisi", expected: "Ekspektasi" } as const;
  const relationNotes = (values: NonNullable<AiCandidate["relations"][number]["notes"]>) => (
    <dl className="mt-1 grid gap-1 text-xs">
      {(Object.keys(notes) as (keyof typeof notes)[]).map((field) =>
        values[field] ? (
          <div key={field}>
            <dt className="inline font-medium text-muted-foreground">{notes[field]}: </dt>
            <dd className="inline whitespace-pre-wrap wrap-anywhere">{values[field]}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
  const nodeRows = (ids: string[], list: "steps" | "incoming" | "related") =>
    ids.map((id) => {
      const c = candidate;
      const before =
        list === "steps"
          ? (c?.relations ?? []).filter(
              (r) => r.targetId === id && c?.edges.includes(r.id) && !c.returns.includes(r.id),
            )
          : [];
      const back =
        list === "steps" && result.intent !== "flow"
          ? (c?.relations ?? []).filter((r) => r.sourceId === id && c?.returns.includes(r.id))
          : [];
      return (
        <li key={id} className={cn("px-2.5 py-1.5", selectedNode === id && "bg-accent/65")}>
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            {shortLink(id)}
            {details.testStatuses[id] && <TestLabel status={details.testStatuses[id]} />}
          </div>
          {(before.length > 0 || back.length > 0) && (
            <ul className="mb-2 grid gap-2">
              {[...before, ...back].map((r) => (
                <li key={r.id} data-ai-relation={r.id}>
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <TypeTag type={r.type} /> <span className="font-mono wrap-anywhere">{r.id}</span>
                    {r.targetId === id && !c?.returns.includes(r.id)
                      ? `Dari ${name(r.sourceId)}`
                      : `Kembali ke ${name(r.targetId)}`}
                  </p>
                  {c?.edgeKinds?.[r.id] && (
                    <p className="text-xs font-medium text-muted-foreground">{branchLabel[c.edgeKinds[r.id]!]}</p>
                  )}
                  {r.notes && relationNotes(r.notes)}
                </li>
              ))}
            </ul>
          )}
          <ModelText>{c?.explanations[id] ?? ""}</ModelText>
        </li>
      );
    });
  const gapGroups = [
    ["Belum diuji", details.gaps.untested],
    [
      "Belum terverifikasi",
      details.gaps.unverified.filter((id) => !details.gaps.untested.includes(id)),
    ],
    [
      "Terisolasi dalam hasil",
      details.gaps.isolated.filter((id) => !details.gaps.noDependency.includes(id)),
    ],
    ["Tanpa dependency aktif", details.gaps.noDependency],
  ] as const;
  return (
    <div className="bg-card px-4 pb-5 text-sm md:px-5" aria-label="Hasil pencarian AI" data-ai-results>
      <header className="-mx-4 border-b border-border bg-card px-4 pt-3 md:-mx-5 md:px-5 md:sticky md:top-0 md:z-10">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h2 className="text-base font-bold">Hasil pencarian AI</h2>
          <span className="text-xs text-muted-foreground">
            {result.cacheHit ? "Dari cache" : "Hasil baru"}
          </span>
        </div>
        <p className="mt-1 line-clamp-2 wrap-anywhere text-xs text-muted-foreground">{query}</p>
        <div className="mt-1 -ml-2 flex flex-wrap items-center gap-x-2">
          <Button
            variant="ghost"
            type="button"
            size="sm"
            className="min-h-11 text-primary"
            onClick={onRerun}
            disabled={pending || !canOpen}
          >
            Jalankan ulang
          </Button>
          <Button
            variant="ghost"
            type="button"
            size="sm"
            className="min-h-11 text-muted-foreground"
            onClick={onClear}
            disabled={!!connection}
          >
            Hapus hasil
          </Button>
        </div>
      </header>
      <div className="grid gap-2 py-4" aria-live="polite">
        {result.status === "ditemukan" && result.answer ? (
          <>
            <h3 className="text-sm font-bold">Jawaban langsung</h3>
            <p className="wrap-anywhere text-lg leading-snug font-semibold">
              {result.answer.text}
            </p>
            <p className="text-xs font-medium text-muted-foreground">
              Dibuat AI · Didukung catatan relasi
            </p>
            <ul className="mt-1 rounded-lg border border-border bg-muted/45">
              {result.answer.evidence.map((item) => (
                <li key={item.id} className="border-b border-border p-2.5 last:border-0">
                  <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                    <TypeTag type={item.type} /> {name(item.sourceId)}{" "}
                    <ArrowRight aria-label="ke" className="size-3.5" /> {name(item.targetId)}
                  </p>
                  <p className="mt-1 font-mono text-xs wrap-anywhere text-muted-foreground">{item.id}</p>
                  {relationNotes(item.notes)}
                </li>
              ))}
            </ul>
          </>
        ) : result.intent === "flow" && result.status !== "tidak_ditemukan" ? (
          <>
            <h3 className="text-sm font-bold">
              {result.candidates.length > 1
                ? "Ada beberapa kemungkinan jalur"
                : candidate?.complete
                  ? "Jalur tercatat di peta"
                  : "Jalur belum lengkap"}
            </h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Urutan mengikuti relasi aktif. Kondisi cabang dicatat, bukan dievaluasi.
            </p>
          </>
        ) : result.status === "sebagian" ? (
          <>
            <h3 className="text-sm font-bold">Belum bisa dipastikan dari data peta</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Yang ditampilkan adalah hasil terdekat, bukan jawaban yang terverifikasi.
            </p>
          </>
        ) : (
          <>
            <h3 className="text-sm font-bold">Tidak ditemukan</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Coba persempit pertanyaan atau gunakan nama dan kata kunci yang lebih spesifik.
            </p>
          </>
        )}
      </div>
      {result.candidates.length > 1 && (
        <Section title="Pilih jalur">
          <ul className="grid gap-1.5">
            {result.candidates.map((c, i) => (
              <li key={i}>
                <button
                  type="button"
                  aria-pressed={index === i}
                  onClick={() => {
                    setSelectedNode(null);
                    onSelect(i);
                  }}
                  disabled={!!connection}
                  className="grid min-h-11 w-full gap-1 rounded-md border border-border px-2.5 py-2 text-left hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-primary/40 aria-pressed:bg-accent/60"
                >
                  <span className="wrap-anywhere font-semibold">
                    {c.title || `Kandidat ${i + 1}`}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Dibuat AI · Keyakinan {c.confidence}
                    {result.status === "sebagian" && result.intent !== "flow" && " · Inferensi"}
                  </span>
                  {c.reason && (
                    <span className="wrap-anywhere text-xs leading-relaxed text-muted-foreground">
                      {c.reason}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {candidate && (
        <div className="grid gap-2 border-t border-border py-3">
          <p className="wrap-anywhere leading-relaxed">{candidate.summary.text}</p>
          {candidate.summary.entry && (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 text-xs">
              <dt className="text-muted-foreground">Titik awal</dt>
              <dd className="wrap-anywhere font-medium">{candidate.summary.entry}</dd>
              {!!candidate.milestones?.length && (
                <>
                  <dt className="text-muted-foreground">Tonggak</dt>
                  <dd className="wrap-anywhere font-medium">{candidate.milestones.map(name).join(", ")}</dd>
                </>
              )}
              {candidate.summary.steps > 0 && (
                <>
                  <dt className="text-muted-foreground">Outcome</dt>
                  <dd className="wrap-anywhere font-medium">
                    {candidate.summary.outcomes.length
                      ? candidate.summary.outcomes.join(", ")
                      : "Tidak ada outcome terminal"}
                  </dd>
                </>
              )}
            </dl>
          )}
          {!!candidate.missingGoals?.length && (
            <p className="text-xs wrap-anywhere text-muted-foreground">
              Belum tercapai: {candidate.missingGoals.map(name).join(", ")}.
            </p>
          )}
          {candidate.narrative && (
            <details>
              <summary className="cursor-pointer rounded-sm py-2 text-xs font-semibold text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring">Penjelasan AI</summary>
              <ModelText>{candidate.narrative}</ModelText>
            </details>
          )}
        </div>
      )}
      {!!candidate?.levels.length && (
        <Section title="Jalur utama">
          <ol className="grid gap-1">
            {candidate.levels.map((level, i) => (
              <li key={i} className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-2 border-b border-border py-1 last:border-b-0">
                <span aria-label={`Langkah ${i + 1}`} className="mt-3 grid size-6 place-items-center rounded-full bg-accent text-xs font-semibold tabular-nums text-accent-foreground">
                  {i + 1}
                </span>
                <div>
                  {(i === 0 || level.length > 1) && (
                    <p className="px-2.5 pt-1 text-xs font-medium text-muted-foreground">
                      {i === 0 ? "Titik awal" : "Percabangan jalur utama"}
                    </p>
                  )}
                  <ul className="divide-y divide-border">
                    {nodeRows(level, "steps")}
                  </ul>
                </div>
              </li>
            ))}
          </ol>
        </Section>
      )}
      {!!candidate?.branchRelations?.length && (
        <ResultDetails title="Cabang di luar alur utama" count={candidate.branchRelations.length}>
          <p className="text-xs text-muted-foreground">
            Relasi ini tercatat di peta, tapi bukan langkah wajib untuk mencapai tujuan.
          </p>
          <ul className="divide-y divide-border rounded-md border border-border">
            {candidate.branchRelations.map((r) => (
              <li key={r.id} data-ai-branch={r.id} className="p-2.5">
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <TypeTag type={r.type} /> <span className="font-mono wrap-anywhere">{r.id}</span>
                  <span>{branchLabel[r.kind]}</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Dari {name(r.sourceId)}</p>
                {shortLink(r.targetId)}
                {relationNotes(r.notes)}
              </li>
            ))}
          </ul>
        </ResultDetails>
      )}
      {!!candidate?.incoming.length && (
        <ResultDetails title="Masuk dari arah lain" count={candidate.incoming.length}>
          <p className="text-xs text-muted-foreground">
            Mengarah ke flow, tetapi tidak bisa dicapai searah dari titik awal.
          </p>
          <ul className="divide-y divide-border rounded-md border border-border">
            {nodeRows(candidate.incoming, "incoming")}
          </ul>
        </ResultDetails>
      )}
      {!!(candidate?.related ?? result.related).length && (
        <ResultDetails title="Fitur terkait" count={(candidate?.related ?? result.related).length}>
          <p className="text-xs text-muted-foreground">Belum terhubung ke flow yang ditampilkan.</p>
          <ul className="divide-y divide-border rounded-md border border-border">
            {nodeRows(candidate?.related ?? result.related, "related")}
          </ul>
        </ResultDetails>
      )}
      {(gapGroups.some(([, ids]) => ids.length) || details.uncertainDependencies.length > 0) && (
        <ResultDetails title="Gap">
          <dl className="grid gap-2 text-xs">
            {gapGroups
              .filter(([, ids]) => ids.length)
              .map(([label, ids]) => (
                <div key={label}>
                  <dt className="font-semibold">{label}</dt>
                  <dd className="wrap-anywhere text-muted-foreground">
                    {ids.map(name).join(", ")}
                  </dd>
                </div>
              ))}
            {!!details.uncertainDependencies.length && (
              <div>
                <dt className="font-semibold">Kondisi relasi belum dipastikan</dt>
                <dd className="wrap-anywhere text-muted-foreground">
                  {details.uncertainDependencies
                    .map((id) => {
                      const relation = candidate?.relations.find((r) => r.id === id);
                      return relation
                        ? `${name(relation.sourceId)} → ${name(relation.targetId)} (${relation.type})`
                        : id;
                    })
                    .join("; ")}
                </dd>
              </div>
            )}
          </dl>
        </ResultDetails>
      )}
      {!!suggestions.length && (
        <ResultDetails title="Saran relasi" count={suggestions.length}>
          <p className="text-xs text-muted-foreground">
            Garis putus-putus bukan dependency dan tidak dihitung sebagai langkah.
          </p>
          <ul className="divide-y divide-border">
            {suggestions.map((s) => (
              <li className="py-2" key={suggestionKey(s)}>
                <p className="flex flex-wrap items-center gap-1.5 wrap-anywhere font-semibold">
                  {name(s.sourceId)} <ArrowRight aria-label="ke" className="size-3.5 shrink-0" />{" "}
                  {name(s.targetId)}
                </p>
                <p className="my-1 text-xs text-muted-foreground">Keyakinan {s.confidence}</p>
                <ModelText>{s.reason}</ModelText>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    disabled={!canOpen}
                    onClick={() => onOpen(s)}
                  >
                    Buka relasi
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="min-h-11"
                    disabled={!!connection}
                    onClick={() => onIgnore(s)}
                  >
                    Abaikan
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </ResultDetails>
      )}
      {!!details.regression.length && (
        <ResultDetails title="Catatan regresi run aktif" count={details.regression.length}>
          <ul className="grid gap-2 text-xs">
            {details.regression.map((item) => (
              <li key={item.id}>
                <p className="mb-1 wrap-anywhere font-semibold">
                  {name(item.sourceFeatureId)} → {name(item.targetFeatureId)}
                </p>
                <ImpactLabel status={item.status} />
                {item.conditionUnknown && (
                  <p className="mt-1 text-muted-foreground">Kondisi belum dipastikan.</p>
                )}
              </li>
            ))}
          </ul>
        </ResultDetails>
      )}
    </div>
  );
}