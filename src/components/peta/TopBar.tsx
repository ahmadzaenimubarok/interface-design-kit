import { CloudCheck, Inbox, KeyRound, Plus } from "lucide-react";
import type { ReactNode } from "react";
import type { Project } from "@/lib/peta/projects-api";
import type { SaveStatus } from "@/lib/peta/use-saved-project";
import { changeMode, modeHref } from "@/lib/peta/mode-navigation";
import { cn } from "@/lib/utils";
import { regressionQueue } from "@/lib/peta/impact";
import { usePeta, type Mode } from "./context";
import { PageDialog, RunDialog } from "./Dialogs";
import { FeatureSearch } from "./FeatureSearch";
import { FlowSearch } from "./FlowSearch";
import { AiSettingsDialog } from "./AiSettings";

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--primary)" />
      <path
        d="M11 11 C17 11 15 21 21 21"
        fill="none"
        stroke="var(--primary-foreground)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="10" cy="11" r="3.2" fill="var(--primary-foreground)" />
      <circle cx="22" cy="21" r="3.2" fill="var(--impact)" />
    </svg>
  );
}

const MODES: { id: Mode; label: string }[] = [
  { id: "map", label: "Feature map" },
  { id: "impact", label: "Impact" },
  { id: "regression", label: "Regression" },
];

export function TopBar({
  projects,
  projectId,
  busy,
  status,
  peerCount,
  flowOpen,
  onToggleFlow,
  aiActive,
  aiDisabled,
  aiQuestion,
  onToggleAi,
  onProject,
  onNew,
}: {
  projects: Project[];
  projectId: number;
  busy: boolean;
  status: SaveStatus;
  peerCount: number;
  flowOpen: boolean;
  onToggleFlow: () => void;
  aiActive: boolean;
  aiDisabled: boolean;
  aiQuestion: ReactNode;
  onToggleAi: () => void;
  onProject: (id: number) => void;
  onNew: () => void;
}) {
  const { state, mode } = usePeta();
  const run = state.runs.find((r) => r.id === state.activeRunId);
  const revision = state.revisions[state.revisions.length - 1]?.revision ?? 1;
  const queued = regressionQueue(state).length;

  const context = (
    <dl className="flex min-w-0 items-center gap-x-3 overflow-x-auto text-[11px]">
      {[
        ["Run", run?.name.replace("Run ", "") ?? "—"],
        ["Build", run?.build ?? "—"],
        ["Env", run?.environment ?? "—"],
        ["Graph", `rev ${revision}`],
      ].map(([k, v]) => (
        <div key={k} className="flex shrink-0 items-baseline gap-1">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="font-mono font-semibold whitespace-nowrap">{v}</dd>
        </div>
      ))}
    </dl>
  );

  return (
    <header className="shrink-0 border-b border-border bg-card">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5 md:flex md:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Logo className="size-8 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-sm leading-tight font-bold">Peta Testing</p>
            <p className="truncate text-[11px] leading-tight text-muted-foreground">
              {state.project.name}
            </p>
          </div>
        </div>

        <nav
          aria-label="Mode"
          className="order-last col-span-2 flex rounded-xl bg-muted p-1 md:order-none md:ml-4"
        >
          {MODES.map((m) => (
            <a
              key={m.id}
              href={modeHref(m.id)}
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                changeMode(m.id);
              }}
              aria-current={mode === m.id ? "page" : undefined}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors md:flex-none",
                mode === m.id
                  ? "bg-card text-foreground shadow-(--shadow-node)"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m.label}
              {m.id === "regression" && queued > 0 && (
                <span className="rounded-full bg-impact px-1.5 text-[10px] font-bold text-foreground">
                  {queued}
                </span>
              )}
            </a>
          ))}
        </nav>

        <div inert={busy} className="hidden min-w-0 flex-1 items-center justify-end gap-3 xl:flex">
          <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border px-3 py-1.5">
            {context}
            <RunDialog>
              <button
                type="button"
                className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-accent-foreground hover:underline"
              >
                <Plus className="size-3" /> Run baru
              </button>
            </RunDialog>
          </div>
        </div>

        <div inert={busy} className="flex shrink-0 items-center gap-1.5 md:ml-auto xl:ml-0">
          <AiSettingsDialog disabled={busy} />
          <a
            href="/account/password"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-semibold whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <KeyRound aria-hidden className="hidden size-4 sm:block" />
            Ganti password
          </a>
          <PageDialog />
        </div>
      </div>

      <div
        inert={busy}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-border px-3 py-1.5 md:px-4 xl:hidden"
      >
        {context}
        <RunDialog>
          <button
            type="button"
            className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-semibold text-accent-foreground"
          >
            <Plus className="size-3" /> Run baru
          </button>
        </RunDialog>
      </div>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-border px-3 py-1.5 md:px-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <span
          role="status"
          className="row-start-2 flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground lg:row-start-1"
        >
          {status === "saved" && <CloudCheck aria-hidden className="size-3.5" />}
          {status === "saved"
            ? "Tersimpan"
            : status === "saving"
              ? "Menyimpan…"
              : "Belum tersimpan"}
          {peerCount > 0 && (
            <span data-peta-presence className="shrink-0 border-l border-border pl-1.5">
              {peerCount} tab lain aktif
            </span>
          )}
        </span>
        <div
          data-peta-search-tools
          className={cn(
            "col-span-2 row-start-1 flex min-w-0 max-w-full items-center gap-2 justify-self-center lg:col-span-1 lg:col-start-2",
            aiActive && "w-full max-w-md lg:w-auto lg:max-w-none",
          )}
        >
          {aiActive ? aiQuestion : <FeatureSearch busy={busy} />}
          {mode === "map" && (
            <button
              type="button"
              aria-label="Cari fitur dengan AI"
              title="Cari fitur dengan AI"
              aria-pressed={aiActive}
              onClick={onToggleAi}
              disabled={aiDisabled}
              className="min-h-11 min-w-11 shrink-0 rounded-lg border border-input px-2 text-xs font-bold text-primary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-55 aria-pressed:border-primary/50 aria-pressed:bg-accent"
            >
              AI
            </button>
          )}
          <FlowSearch
            busy={busy || status === "conflict"}
            open={flowOpen}
            onToggle={onToggleFlow}
          />
        </div>
        <div className="row-start-2 flex min-w-0 items-center justify-end gap-1.5 lg:col-start-3 lg:row-start-1">
          <a
            href={`/mcp/review?project_id=${projectId}`}
            aria-disabled={busy || undefined}
            tabIndex={busy ? -1 : undefined}
            onClick={(event) => {
              if (busy) event.preventDefault();
            }}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border border-input bg-card px-2.5 text-xs font-semibold whitespace-nowrap hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Inbox aria-hidden className="hidden size-4 sm:block" />
            Usulan agent
          </a>
          <select
            aria-label="Proyek"
            value={projectId}
            disabled={busy || status !== "saved"}
            onChange={(event) => onProject(Number(event.target.value))}
            className="h-10 min-w-0 max-w-24 truncate rounded-md border border-input bg-background px-2 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:max-w-36 xl:max-w-56"
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Tambah proyek"
            title="Tambah proyek"
            disabled={busy || status !== "saved"}
            onClick={onNew}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-input bg-card hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            <Plus aria-hidden className="size-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
