import { useCallback, useEffect, useRef, useState } from "react";
import { rememberAiQuery } from "./ai-history";
import {
  getAiSettings,
  searchWithAi,
  suggestionKey,
  type AiSearchResult,
  type AiSuggestion,
} from "./ai-api";

// Tab memory only. Keep one graph scope per project, including across Workspace remounts.
const ignoredByProject = new Map<number, { graph: number; pairs: ReadonlySet<string> }>();
const none: ReadonlySet<string> = new Set();
const message = (error: unknown) =>
  error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : "Tidak dapat terhubung ke layanan AI.";

export function useAiSearch(projectId: number, visible: boolean, graphKey: string) {
  const [active, setActive] = useState(false);
  const [checking, setChecking] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [display, setDisplay] = useState<{
    result: AiSearchResult;
    query: string;
    graphKey: string;
  } | null>(null);
  const [index, setIndex] = useState(0);
  const [ignored, setIgnored] = useState(none);
  const check = useRef<AbortController | null>(null);
  const request = useRef<AbortController | null>(null);

  const clear = useCallback(() => {
    request.current?.abort();
    request.current = null;
    setPending(false);
    setDisplay(null);
    setIndex(0);
    setError("");
  }, []);
  const exit = useCallback(() => {
    check.current?.abort();
    check.current = null;
    setChecking(false);
    setActive(false);
    setQuery("");
    clear();
  }, [clear]);
  useEffect(() => {
    if (!visible) exit();
  }, [visible, exit]);
  useEffect(() => {
    // Graph edits (including a remote pull) invalidate the old highlight, not test-only updates.
    if (request.current) {
      request.current.abort();
      request.current = null;
      setPending(false);
      setError("Peta berubah saat mencari. Kirim pertanyaan lagi.");
    }
  }, [graphKey]);
  useEffect(
    () => () => {
      request.current?.abort();
      check.current?.abort();
    },
    [],
  );

  async function enable(onReady: () => void) {
    if (!visible || check.current) return;
    const controller = new AbortController();
    check.current = controller;
    setChecking(true);
    setError("");
    try {
      const settings = await getAiSettings(controller.signal);
      if (controller.signal.aborted) return;
      if (!settings.ready) setError("AI belum aktif. Lengkapi Pengaturan AI terlebih dahulu.");
      else {
        onReady();
        setActive(true);
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(message(error));
    } finally {
      if (check.current === controller) {
        check.current = null;
        setChecking(false);
      }
    }
  }

  async function run(text: string, bypass = false) {
    if (!active || !visible || !text.trim() || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError("");
    try {
      const result = await searchWithAi(projectId, text, bypass, controller.signal);
      if (controller.signal.aborted) return;
      if (result.projectId !== projectId)
        throw new Error("Hasil bukan untuk proyek ini. Kirim pertanyaan lagi.");
      rememberAiQuery(projectId, text);
      const stored = ignoredByProject.get(projectId);
      if (stored?.graph !== result.graphVersion) ignoredByProject.delete(projectId);
      setIgnored(stored?.graph === result.graphVersion ? stored.pairs : none);
      setIndex(0);
      setDisplay({ result, query: text, graphKey });
    } catch (error) {
      if (!controller.signal.aborted) setError(message(error));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  const shown = active && visible && display?.graphKey === graphKey ? display : null;
  const ignore = (suggestion: AiSuggestion) => {
    if (!shown) return;
    const updated = new Set([...ignored, suggestionKey(suggestion)]);
    ignoredByProject.set(projectId, { graph: shown.result.graphVersion, pairs: updated });
    setIgnored(updated);
  };
  return {
    active: active && visible,
    display: shown,
    index,
    setIndex,
    pending,
    checking,
    error: visible ? error : "",
    query,
    setQuery,
    run,
    exit,
    enable,
    clear,
    ignore,
    suggestions: shown?.result.suggestions.filter((s) => !ignored.has(suggestionKey(s))) ?? [],
  };
}
