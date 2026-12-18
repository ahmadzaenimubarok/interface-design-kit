import type { DepType, Impact, TestStatus } from "./types";

export type AiConfidence = "tinggi" | "sedang" | "rendah";
export type AiBranchKind = "blocked" | "recovery" | "choice" | "other";
type RelationNotes = Partial<Record<"trigger" | "condition" | "expected", string>>;
export type AiRelation = { id: string; sourceId: string; targetId: string; type: DepType };
export type AiSuggestion = Pick<AiRelation, "sourceId" | "targetId"> & {
  reason: string;
  confidence: AiConfidence;
};
export type AiLiveDetails = {
  testStatuses: Record<string, TestStatus>;
  uncertainDependencies: string[];
  gaps: Record<"untested" | "unverified" | "isolated" | "noDependency", string[]>;
  regression: Pick<
    Impact,
    | "id"
    | "sourceFeatureId"
    | "targetFeatureId"
    | "status"
    | "priority"
    | "distance"
    | "conditionUnknown"
  >[];
};
export type AiCandidate = AiLiveDetails & {
  title: string;
  reason: string;
  narrative: string;
  confidence: AiConfidence;
  entry: string | null;
  levels: string[][];
  edges: string[];
  incoming: string[];
  incomingEdges: string[];
  related: string[];
  outcomes: string[];
  returns: string[];
  explanations: Record<string, string>;
  complete?: boolean;
  missingGoals?: string[];
  milestones?: string[];
  edgeKinds?: Record<string, AiBranchKind>;
  branchRelations?: (AiRelation & { kind: AiBranchKind; notes: RelationNotes })[];
  bounded?: boolean;
  relations: (AiRelation & { notes?: RelationNotes })[];
  summary: {
    text: string;
    entry: string | null;
    steps: number;
    outcomes: string[];
    types: DepType[];
  };
};
export type AiSearchResult = {
  projectId: number;
  graphVersion: number;
  cacheHit: boolean;
  intent?: "flow" | "effect" | "feature";
  status: "ditemukan" | "sebagian" | "tidak_ditemukan";
  answer: {
    text: string;
    evidence: (AiRelation & {
      notes: RelationNotes;
    })[];
  } | null;
  candidates: AiCandidate[];
  related: string[];
  relatedDetails: AiLiveDetails;
  suggestions: AiSuggestion[];
};
export type AiSettingsInput = {
  provider: "cloudflare" | "openai";
  model: string;
  accountId: string;
  endpoint: string;
  temperature: number;
  maxTokens: number;
  language: string;
  dailyLimit: number;
};
export type AiSettings = AiSettingsInput & { ready: boolean; keyMask: string | null };

async function request<T>(
  route: "settings" | "search" | "test",
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`/api/ai/${route}`, {
    method,
    headers: { "X-Peta-Request": "1", "Content-Type": "application/json" },
    cache: "no-store",
    ...(signal && { signal }),
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    if (typeof data?.error === "string") throw new Error(data.error);
    if (response.status === 429)
      throw new Error("Terlalu banyak permintaan AI. Tunggu sebentar lalu coba lagi.");
    if (response.status === 504)
      throw new Error("Provider AI terlalu lama merespons. Coba lagi nanti.");
    throw new Error("Layanan AI sedang tidak tersedia.");
  }
  return data as T;
}

export const getAiSettings = (signal?: AbortSignal) =>
  request<AiSettings>("settings", "GET", undefined, signal);
export const saveAiSettings = (settings: AiSettingsInput & { apiKey: string }) =>
  request<AiSettings>("settings", "PUT", settings);
export const testAiSettings = () => request<{ ok: true }>("test", "POST", {});
export const searchWithAi = (
  projectId: number,
  query: string,
  bypassCache: boolean,
  signal: AbortSignal,
) =>
  request<AiSearchResult>(
    "search",
    "POST",
    bypassCache ? { projectId, query, bypassCache } : { projectId, query },
    signal,
  );

export const suggestionKey = ({
  sourceId,
  targetId,
}: Pick<AiSuggestion, "sourceId" | "targetId">) => `${sourceId}>${targetId}`;
