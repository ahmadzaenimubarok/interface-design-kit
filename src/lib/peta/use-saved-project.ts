import { useCallback, useEffect, useRef, useState } from "react";
import { captureRecord, rebaseRecords, type PendingRecord } from "./collaboration";
import { getProject, ProjectApiError, saveProject, type ProjectData } from "./projects-api";
import { reducer, type Action } from "./store";

export type SaveStatus = "saved" | "saving" | "error" | "conflict";

export function useSavedProject(project: ProjectData) {
  const id = project.project.id;
  const [state, setState] = useState(project.state);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [conflictData, setConflictData] = useState<{ remote: ProjectData; notes: PendingRecord[] } | null>(null);
  const latest = useRef(project.state);
  const saved = useRef(project.state);
  const version = useRef(project.version);
  const writing = useRef(false);
  const conflict = useRef(false);
  const queued = useRef<(PendingRecord | null)[]>([]);

  const pull = useCallback(async (remoteVersion: number) => {
    if (writing.current || conflict.current || latest.current !== saved.current || remoteVersion <= version.current) return;
    const remote = await getProject(id);
    if (writing.current || conflict.current || latest.current !== saved.current || remote.version <= version.current) return;
    version.current = remote.version;
    latest.current = saved.current = remote.state;
    setState(remote.state);
  }, [id]);

  const flush = useCallback(async () => {
    if (writing.current || conflict.current || latest.current === saved.current) return;
    writing.current = true;
    setStatus("saving");
    try {
      let retries = 0;
      while (latest.current !== saved.current) {
        const snapshot = latest.current;
        const count = queued.current.length;
        try {
          const next = await saveProject(id, version.current, snapshot);
          version.current = next.version;
          saved.current = snapshot;
          queued.current.splice(0, count);
          retries = 0;
        } catch (error) {
          if (!(error instanceof ProjectApiError) || error.status !== 409) throw error;
          const remote = await getProject(id);
          const waiting = queued.current.filter((item): item is PendingRecord => item !== null);
          const rebased = retries < 3 && waiting.length === queued.current.length ? rebaseRecords(remote.state, waiting) : null;
          if (!rebased) {
            conflict.current = true;
            setConflictData({ remote, notes: waiting });
            setStatus("conflict");
            return;
          }
          retries++;
          // Re-capture expected IDs on the latest base before the next CAS attempt.
          let step = remote.state;
          queued.current = waiting.map(({ action }) => {
            const item = captureRecord(step, action);
            step = reducer(step, action);
            return item;
          });
          version.current = remote.version;
          saved.current = remote.state;
          latest.current = rebased;
          setState(rebased);
        }
      }
      setStatus("saved");
    } catch {
      setStatus("error");
    } finally {
      writing.current = false;
    }
  }, [id]);

  const dispatch = useCallback((action: Action) => {
    if (conflict.current) return;
    const current = latest.current;
    const next = reducer(current, action);
    if (next === current) return;
    queued.current.push(action.type === "record" ? captureRecord(current, action) : null);
    latest.current = next;
    setState(next);
    void flush();
  }, [flush]);

  const discardLocal = useCallback(() => {
    if (!conflictData || !conflict.current) return;
    latest.current = saved.current = conflictData.remote.state;
    version.current = conflictData.remote.version;
    queued.current = [];
    conflict.current = false;
    setConflictData(null);
    setState(conflictData.remote.state);
    setStatus("saved");
  }, [conflictData]);

  useEffect(() => {
    function beforeLeave(event: BeforeUnloadEvent) {
      if (latest.current === saved.current) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", beforeLeave);
    return () => window.removeEventListener("beforeunload", beforeLeave);
  }, []);

  return { state, status, dispatch, flush, pull, conflictData, discardLocal };
}
