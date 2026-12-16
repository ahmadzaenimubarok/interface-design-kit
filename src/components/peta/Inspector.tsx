import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CircleHelp,
  MousePointerClick,
  Route as RouteIcon,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { FeaturePresence } from "./FeaturePresence";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { impactStatusOf, impactsOn, testStatusOf, traverse } from "@/lib/peta/impact";
import { nowLabel } from "@/lib/peta/store";
import type { Dependency, Impact, TestResult } from "@/lib/peta/types";
import { usePeta } from "./context";
import { CritLabel, Id, ImpactLabel, TestLabel, TypeTag } from "./labels";

export function Inspector() {
  const { selection } = usePeta();
  if (!selection)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
          <MousePointerClick className="size-5" />
        </span>
        <p className="text-sm font-semibold">Pilih fitur atau garis dependency</p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Detail, dependency masuk dan keluar, hasil tes, serta catatan akan tampil di sini.
        </p>
      </div>
    );
  return selection.kind === "dep" ? (
    <DepDetail key={selection.id} id={selection.id} />
  ) : (
    <FeatureDetail key={selection.id} id={selection.id} />
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-border px-4 py-4">
      <h3 className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
        {title}
      </h3>
      {hint && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
      <div className="mt-2.5 space-y-2">{children}</div>
    </section>
  );
}

function QuickTest({ featureId }: { featureId: string }) {
  const { record } = usePeta();
  const [pending, setPending] = useState<"Gagal" | "Perlu konfirmasi" | null>(null);
  const [note, setNote] = useState("");
  const submit = () => {
    if (!pending) return;
    record(featureId, pending, note.trim());
    setPending(null);
    setNote("");
  };
  const btn =
    "h-9 rounded-lg border text-xs font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          className={cn(btn, "border-pass/30 bg-pass-soft text-pass hover:border-pass")}
          onClick={() => {
            setPending(null);
            record(featureId, "Lulus", "");
          }}
        >
          Lulus
        </button>
        <button
          type="button"
          aria-expanded={pending === "Gagal"}
          className={cn(
            btn,
            "border-fail/30 text-fail hover:bg-fail-soft",
            pending === "Gagal" && "bg-fail-soft border-fail",
          )}
          onClick={() => setPending(pending === "Gagal" ? null : "Gagal")}
        >
          Gagal
        </button>
        <button
          type="button"
          aria-expanded={pending === "Perlu konfirmasi"}
          className={cn(
            btn,
            "border-confirm/30 text-confirm hover:bg-confirm-soft",
            pending === "Perlu konfirmasi" && "bg-confirm-soft border-confirm",
          )}
          onClick={() => setPending(pending === "Perlu konfirmasi" ? null : "Perlu konfirmasi")}
        >
          Perlu konfirmasi
        </button>
        <button
          type="button"
          className={cn(btn, "border-border text-blocked hover:bg-blocked-soft")}
          onClick={() => {
            setPending(null);
            record(featureId, "Terblokir", "");
          }}
        >
          Terblokir
        </button>
      </div>
      {pending && (
        <div className="mt-2 rounded-lg border border-border bg-muted/50 p-2">
          <textarea
            autoFocus
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            aria-label={`Catatan ${pending}`}
            placeholder="Catatan pendek: apa yang terjadi? (Enter untuk mencatat)"
            className="w-full resize-none rounded-md border border-input bg-card px-2.5 py-2 text-xs outline-hidden focus:border-ring"
          />
          <div className="mt-1.5 flex justify-end gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
              Batal
            </Button>
            <Button size="sm" onClick={submit}>
              Catat {pending}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function PathText({ impact }: { impact: Impact }) {
  const { feature, dep } = usePeta();
  const names = [feature(impact.sourceFeatureId)?.name ?? impact.sourceFeatureId];
  for (const id of impact.path) {
    const d = dep(id);
    if (d) names.push(feature(d.targetId)?.name ?? d.targetId);
  }
  return (
    <p className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-muted-foreground">
      {names.map((n, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && <ArrowRight className="size-3 text-impact" aria-hidden />}
          <span className={i === names.length - 1 ? "font-medium text-foreground" : undefined}>
            {n}
          </span>
        </span>
      ))}
    </p>
  );
}

export function ImpactReason({
  impact,
  showAction = true,
}: {
  impact: Impact;
  showAction?: boolean;
}) {
  const { feature, showImpactFrom } = usePeta();
  return (
    <div className="rounded-lg border border-dashed border-impact/60 bg-impact-soft/40 p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <ImpactLabel status={impact.status} />
        <span className="text-[11px] font-medium text-muted-foreground">
          {impact.distance === 1
            ? "Dampak langsung"
            : `Tidak langsung · ${impact.distance} langkah`}
        </span>
        <span className="ml-auto">
          <CritLabel value={impact.priority} prefix="Prioritas" />
        </span>
      </div>
      <p className="mt-1.5 text-xs">
        Sumber: <span className="font-semibold">{feature(impact.sourceFeatureId)?.name}</span> gagal
      </p>
      <div className="mt-1">
        <PathText impact={impact} />
      </div>
      {impact.conditionUnknown && (
        <p className="mt-1.5 flex items-start gap-1 text-[11px] text-confirm">
          <CircleHelp className="mt-0.5 size-3 shrink-0" aria-hidden />
          Kondisi pada jalur ini belum diketahui, perlu dikonfirmasi.
        </p>
      )}
      {showAction && (
        <button
          type="button"
          onClick={() => showImpactFrom(impact.sourceFeatureId)}
          className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-accent-foreground hover:underline"
        >
          <RouteIcon className="size-3" /> Lihat jalur di mode Impact
        </button>
      )}
    </div>
  );
}

function Contract({ d }: { d: Dependency }) {
  const row = "grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2 text-xs";
  return (
    <dl className="space-y-1.5">
      <div className={row}>
        <dt className="text-muted-foreground">Trigger</dt>
        <dd>{d.trigger || "—"}</dd>
      </div>
      <div className={row}>
        <dt className="text-muted-foreground">Kondisi</dt>
        <dd>
          {d.condition || "—"}
          {!d.conditionKnown && (
            <span className="mt-0.5 block text-[11px] font-medium text-confirm">
              Belum diketahui, perlu konfirmasi
            </span>
          )}
        </dd>
      </div>
      <div className={row}>
        <dt className="text-muted-foreground">Ekspektasi</dt>
        <dd>{d.expected || "—"}</dd>
      </div>
      <div className={row}>
        <dt className="text-muted-foreground">Criticality</dt>
        <dd>
          <CritLabel value={d.criticality} />
        </dd>
      </div>
    </dl>
  );
}

function DepCard({ d, dir }: { d: Dependency; dir: "in" | "out" }) {
  const { feature, page, select } = usePeta();
  const other = feature(dir === "in" ? d.sourceId : d.targetId);
  return (
    <details className="group rounded-lg border border-border bg-card open:shadow-(--shadow-node)">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-2 [&::-webkit-details-marker]:hidden">
        {dir === "in" ? (
          <ArrowDownLeft className="size-3.5 shrink-0 text-dep" aria-hidden />
        ) : (
          <ArrowUpRight className="size-3.5 shrink-0 text-dep" aria-hidden />
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold">{other?.name}</span>
          <span className="block truncate text-[11px] text-muted-foreground">
            {other ? page(other.pageId)?.name : ""} · {d.id}
          </span>
        </span>
        <TypeTag type={d.type} />
      </summary>
      <div className="border-t border-border px-2.5 py-2.5">
        <Contract d={d} />
        <div className="mt-2.5 flex gap-1.5">
          {other && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => select({ kind: "feature", id: other.id })}
            >
              Buka fitur
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => select({ kind: "dep", id: d.id })}>
            Detail kontrak
          </Button>
        </div>
      </div>
    </details>
  );
}

function ResultRow({ r }: { r: TestResult }) {
  const { state } = usePeta();
  const run = state.runs.find((x) => x.id === r.runId);
  return (
    <li className="relative border-l border-border pb-3 pl-3.5 last:pb-0">
      <span className="absolute top-1.5 -left-[3px] size-1.5 rounded-full bg-muted-foreground/50" />
      <div className="flex flex-wrap items-center gap-1.5">
        <TestLabel status={r.status} />
        <span className="text-[11px] text-muted-foreground">
          {run?.name} · build {run?.build}
        </span>
      </div>
      {r.note && <p className="mt-1 text-xs leading-relaxed">“{r.note}”</p>}
      <p className="mt-0.5 text-[11px] text-muted-foreground">
        {r.testedAt} · {r.testedBy}
      </p>
    </li>
  );
}

function DeleteFeature({ id, name, relations }: { id: string; name: string; relations: number }) {
  const { canDeleteFeature, deleteFeature } = usePeta();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={!canDeleteFeature}
          aria-label="Hapus fitur"
          title="Hapus fitur"
          className="size-11 shrink-0 text-fail hover:bg-fail-soft hover:text-fail"
        >
          <Trash2 aria-hidden />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[430px] overflow-y-auto rounded-xl p-4 sm:p-5">
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>Hapus fitur ini?</AlertDialogTitle>
          <p className="wrap-anywhere text-sm font-semibold">
            {id} · {name}
          </p>
          <AlertDialogDescription>
            Fitur akan hilang dari peta aktif
            {relations ? ` dan ${relations} relasi terkait akan dinonaktifkan` : ""}. Riwayat tes
            tetap tersimpan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-row flex-wrap justify-end gap-2 sm:space-x-0">
          <AlertDialogCancel className="mt-0 min-h-11">Batal</AlertDialogCancel>
          <AlertDialogAction
            disabled={!canDeleteFeature}
            className="min-h-11 bg-fail text-white hover:bg-fail/90"
            onClick={() => deleteFeature(id)}
          >
            Hapus fitur
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function FeatureDetail({ id }: { id: string }) {
  const { state, feature, page, sources, showImpactFrom, featureViewers } = usePeta();
  const f = feature(id);
  if (!f) return null;
  const p = page(f.pageId);
  const incoming = state.deps.filter((d) => d.active && d.targetId === id);
  const outgoing = state.deps.filter((d) => d.active && d.sourceId === id);
  const impacts = impactsOn(state, id);
  const history = state.results.filter((r) => r.featureId === id).reverse();
  const isSource = sources.includes(id);
  const upstream = isSource ? traverse(state.deps, id, "up") : [];
  const downstream = isSource
    ? state.impacts.filter((i) => i.runId === state.activeRunId && i.sourceFeatureId === id)
    : [];

  return (
    <div className="pb-6">
      <header className="px-4 pt-4 pb-4">
        <div className="flex items-center justify-between gap-2">
          <span className="mr-auto">
            <Id>{f.id}</Id>
          </span>
          <CritLabel value={f.criticality} prefix="Criticality" />
          <DeleteFeature
            id={id}
            name={f.name}
            relations={
              state.deps.filter((d) => d.active && (d.sourceId === id || d.targetId === id)).length
            }
          />
        </div>
        <h2 className="mt-1 text-lg leading-snug font-bold">{f.name}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {p?.name} · <span className="font-mono">{p?.route}</span>
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <TestLabel status={testStatusOf(state, id)} />
          <ImpactLabel status={impactStatusOf(state, id)} />
          <FeaturePresence count={featureViewers?.get(id)} />
        </div>
      </header>

      <Section title="Quick testing">
        <QuickTest featureId={id} />
      </Section>

      {isSource && (
        <Section
          title="Analisis dampak"
          hint="Kegagalan ini tidak mengubah hasil tes fitur lain. Fitur di hilir hanya menjadi kandidat."
        >
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <div className="rounded-lg bg-impact-soft/60 px-2.5 py-2">
              <span className="block text-base font-bold text-impact-ink">{downstream.length}</span>
              kandidat dampak di hilir
            </div>
            <div className="rounded-lg bg-dep-soft px-2.5 py-2">
              <span className="block text-base font-bold text-accent-foreground">
                {upstream.length}
              </span>
              kandidat penyebab di hulu
            </div>
          </div>
          {upstream.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Hulu: {upstream.map((t) => feature(t.featureId)?.name).join(", ")}. Ini kandidat
              penyebab, bukan bukti root cause.
            </p>
          )}
          <Button size="sm" variant="outline" className="w-full" onClick={() => showImpactFrom(id)}>
            <RouteIcon /> Sorot jalur di mode Impact
          </Button>
        </Section>
      )}

      {impacts.length > 0 && (
        <Section title={`Sumber dampak (${impacts.length})`}>
          {impacts.map((i) => (
            <ImpactReason key={i.id} impact={i} />
          ))}
        </Section>
      )}

      <Section title={`Dependency masuk (${incoming.length})`}>
        {incoming.length === 0 && (
          <p className="text-xs text-muted-foreground">
            Tidak ada fitur yang memengaruhi fitur ini.
          </p>
        )}
        {incoming.map((d) => (
          <DepCard key={d.id} d={d} dir="in" />
        ))}
      </Section>

      <Section title={`Dependency keluar (${outgoing.length})`}>
        {outgoing.length === 0 && (
          <p className="text-xs text-muted-foreground">Fitur ini tidak memengaruhi fitur lain.</p>
        )}
        {outgoing.map((d) => (
          <DepCard key={d.id} d={d} dir="out" />
        ))}
      </Section>

      <Section
        title="Riwayat hasil"
        hint="Hasil baru ditambahkan sebagai catatan baru, tidak menimpa yang lama."
      >
        {history.length === 0 ? (
          <p className="text-xs text-muted-foreground">Belum ada hasil tes.</p>
        ) : (
          <ul className="ml-1">
            {history.map((r) => (
              <ResultRow key={r.id} r={r} />
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function DepDetail({ id }: { id: string }) {
  const { dep, feature, page, select, dispatch } = usePeta();
  const d = dep(id);
  if (!d) return null;
  const s = feature(d.sourceId);
  const t = feature(d.targetId);
  const samePage = s?.pageId === t?.pageId;
  const end = (
    label: string,
    fid: string | undefined,
    name: string | undefined,
    pageId: string | undefined,
  ) => (
    <button
      type="button"
      disabled={!fid}
      onClick={() => fid && select({ kind: "feature", id: fid })}
      className="w-full rounded-lg border border-border bg-card px-3 py-2 text-left hover:border-primary/50"
    >
      <span className="block text-[11px] text-muted-foreground">{label}</span>
      <span className="block truncate text-sm font-semibold">{name}</span>
      <span className="block truncate text-[11px] text-muted-foreground">
        {pageId ? page(pageId)?.name : ""}
      </span>
    </button>
  );
  return (
    <div className="pb-6">
      <header className="px-4 pt-4 pb-4">
        <div className="flex items-center gap-2">
          <Id>{d.id}</Id>
          <TypeTag type={d.type} />
          <span className="ml-auto text-[11px] text-muted-foreground">
            {samePage ? "Halaman sama" : "Lintas halaman"}
          </span>
        </div>
        <h2 className="mt-1 text-lg font-bold">Kontrak dependency</h2>
        {!d.active && (
          <p className="mt-1 text-xs font-medium text-fail">Relasi ini sudah nonaktif.</p>
        )}
      </header>
      <Section title="Arah">
        {end("Sumber perubahan", s?.id, s?.name, s?.pageId)}
        <div className="flex justify-center text-dep">
          <ArrowRight className="size-4 rotate-90" aria-hidden />
        </div>
        {end("Target yang dipengaruhi", t?.id, t?.name, t?.pageId)}
      </Section>
      <Section title="Kontrak perilaku">
        <Contract d={d} />
      </Section>
      {d.active && (
        <Section
          title="Kelola"
          hint="Menonaktifkan relasi membuat revisi graph baru. Graph historis tetap tersimpan."
        >
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              dispatch({ type: "deactivateDep", id: d.id, at: nowLabel() });
              select(null);
            }}
          >
            Nonaktifkan relasi
          </Button>
        </Section>
      )}
    </div>
  );
}
