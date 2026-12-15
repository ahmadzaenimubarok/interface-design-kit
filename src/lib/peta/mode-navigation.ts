import { useSyncExternalStore } from "react";
import type { Mode } from "@/components/peta/context";

const MODE_CHANGE = "peta:mode-change";

export function modeFromSearch(search: string): Mode {
  const mode = new URLSearchParams(search).get("mode");
  return mode === "impact" || mode === "regression" ? mode : "map";
}

export function modeHref(mode: Mode): string {
  return mode === "map" ? "/" : `/?mode=${mode}`;
}

export function changeMode(mode: Mode): void {
  const href = modeHref(mode);
  if (href === `${window.location.pathname}${window.location.search}${window.location.hash}`)
    return;
  window.history.pushState(null, "", href);
  window.dispatchEvent(new Event(MODE_CHANGE));
}

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(MODE_CHANGE, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(MODE_CHANGE, onChange);
  };
}

export function useMode(): Mode {
  return useSyncExternalStore(subscribe, () => modeFromSearch(window.location.search));
}
