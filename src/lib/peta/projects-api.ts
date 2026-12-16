import type { PetaState } from "./types";
import type { Peer, PresenceCursor } from "./collaboration";

export type Project = { id: number; name: string; description: string; seed_key: string | null };
export type ProjectData = { project: Project; version: number; state: PetaState };

export class ProjectApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, method = "GET", data?: unknown, options?: Pick<RequestInit, "keepalive" | "signal">): Promise<T> {
  const response = await fetch(path, {
    method,
    cache: "no-store",
    ...options,
    ...(data !== undefined && {
      headers: { "Content-Type": "application/json", "X-Peta-Request": "1" },
      body: JSON.stringify(data),
    }),
  });
  const value = await response.json().catch(() => null);
  if (!response.ok || value === null) {
    throw new ProjectApiError(
      value?.error ?? "Tidak dapat terhubung ke penyimpanan proyek.",
      response.status,
    );
  }
  return value as T;
}

export const listProjects = async () =>
  (await request<{ projects: Project[] }>("/api/projects")).projects;
export const getProject = (id: number) => request<ProjectData>(`/api/projects/${id}`);
export const createProject = (name: string) =>
  request<ProjectData>("/api/projects", "POST", { name });
export const saveProject = (id: number, version: number, state: PetaState) =>
  request<{ version: number }>(`/api/projects/${id}`, "PUT", { version, state });
export const exchangePresence = (id: number, tab: string, cursor: PresenceCursor | null, featureId: string | null, leave = false, signal?: AbortSignal) =>
  request<{ version: number; peers: Peer[] }>(`/api/projects/${id}?live=1`, "POST", { tab, cursor, featureId, leave }, { keepalive: leave, signal: signal ?? null });
