import { useCallback, useEffect, useRef, useState } from "react";
import { ProjectApiError, saveProject, type ProjectData } from "./projects-api";
import { reducer, type Action } from "./store";

export type SaveStatus = "saved" | "saving" | "error" | "conflict";

export function useSavedProject(project: ProjectData) {
  const [state, setState] = useState(project.state);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const latest = useRef(project.state);
  const saved = useRef(project.state);
  const version = useRef(project.version);
  const writing = useRef(false);
  const conflict = useRef(false);

  const flush = useCallback(async () => {
    if (writing.current || conflict.current || latest.current === saved.current) return;
    writing.current = true;
    setStatus("saving");
    try {
      while (latest.current !== saved.current) {
        const snapshot = latest.current;
        const next = await saveProject(project.project.id, version.current, snapshot);
        version.current = next.version;
        saved.current = snapshot;
      }
      setStatus("saved");
    } catch (error) {
      conflict.current = error instanceof ProjectApiError && error.status === 409;
      setStatus(conflict.current ? "conflict" : "error");
    } finally {
      writing.current = false;
    }
  }, [project.project.id]);

  const dispatch = useCallback(
    (action: Action) => {
      const next = reducer(latest.current, action);
      if (next === latest.current) return;
      latest.current = next;
      setState(next);
      void flush();
    },
    [flush],
  );

  useEffect(() => {
    function beforeLeave(event: BeforeUnloadEvent) {
      if (latest.current === saved.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", beforeLeave);
    return () => window.removeEventListener("beforeunload", beforeLeave);
  }, []);

  return { state, status, dispatch, flush };
}
