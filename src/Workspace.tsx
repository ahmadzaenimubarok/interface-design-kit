import { useEffect, useState, type FormEvent } from "react";
import { App } from "./App";
import {
  createProject,
  getProject,
  listProjects,
  type Project,
  type ProjectData,
} from "@/lib/peta/projects-api";

const selectedKey = "peta.selected-project";
function selection(value?: number): number | undefined {
  try {
    if (value === undefined) return Number(localStorage.getItem(selectedKey));
    localStorage.setItem(selectedKey, String(value));
  } catch {
    /* Project persistence is server-side; last selection is optional. */
  }
  return undefined;
}

export function Workspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [active, setActive] = useState<ProjectData | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const all = await listProjects();
        const pick = all.find((p) => p.id === selection()) ?? all[0];
        const data = pick ? await getProject(pick.id) : null;
        if (!current) return;
        setProjects(all);
        setActive(data);
        if (data) selection(data.project.id);
      } catch (e) {
        if (current) setError(e instanceof Error ? e.message : "Gagal membuka proyek.");
      } finally {
        if (current) setPending(false);
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, [attempt]);

  async function open(id: number) {
    setPending(true);
    setError("");
    try {
      setActive(await getProject(id));
      selection(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuka proyek.");
    } finally {
      setPending(false);
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || pending) return;
    setPending(true);
    setError("");
    try {
      const created = await createProject(name.trim());
      setProjects((previous) => [...previous, created.project]);
      setActive(created);
      selection(created.project.id);
      setAdding(false);
      setName("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuat proyek.");
    } finally {
      setPending(false);
    }
  }

  const form = adding && (
    <form
      onSubmit={(event) => {
        void add(event);
      }}
      className="flex flex-wrap items-end gap-2 border-b border-border bg-card px-4 py-3"
    >
      <label className="flex min-w-44 flex-1 flex-col gap-1 text-xs font-semibold sm:flex-none">
        Nama proyek
        <input
          required
          autoFocus
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
        />
      </label>
      <button
        disabled={pending}
        className="h-10 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
      >
        Buat proyek
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setAdding(false);
          setError("");
        }}
        className="h-10 px-2 text-sm"
      >
        Batal
      </button>
    </form>
  );
  const errorNote = error && (
    <p role="alert" className="border-b border-border bg-fail-soft px-4 py-2 text-sm text-fail">
      {error}
    </p>
  );
  if (active)
    return (
      <App
        key={active.project.id}
        project={active}
        projects={projects}
        busy={pending || adding}
        onProject={(id) => {
          if (!pending) void open(id);
        }}
        onNew={() => {
          setError("");
          setAdding(true);
        }}
        supplement={
          <>
            {form}
            {errorNote}
          </>
        }
      />
    );
  return (
    <main className="mx-auto max-w-lg p-6">
      <h1 className="mb-3 text-lg font-bold">Peta Testing</h1>
      {errorNote}
      {pending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Memuat proyek…
        </p>
      ) : error && !adding ? (
        <button
          className="mt-3 text-sm font-semibold underline"
          onClick={() => {
            setError("");
            setPending(true);
            setAttempt((n) => n + 1);
          }}
        >
          Coba lagi
        </button>
      ) : (
        !adding && (
          <button className="text-sm font-semibold underline" onClick={() => setAdding(true)}>
            Tambah proyek
          </button>
        )
      )}
      {form}
    </main>
  );
}
