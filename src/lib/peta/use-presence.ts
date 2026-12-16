import { useCallback, useEffect, useRef, useState } from "react";
import type { Peer, PresenceCursor } from "./collaboration";
import { exchangePresence, ProjectApiError } from "./projects-api";

export function usePresence(projectId: number, pull: (version: number) => Promise<void>, openFeature: string | null) {
  const [tab] = useState(() => Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join(""));
  const [peers, setPeers] = useState<Peer[]>([]);
  const [connected, setConnected] = useState(false);
  const cursor = useRef<PresenceCursor | null>(null);
  const wake = useRef<() => void>(() => {});
  const setCursor = useCallback((value: PresenceCursor | null) => {
    if (value === null && cursor.current === null) return;
    cursor.current = value;
    wake.current();
  }, []);

  const featureId = useRef(openFeature);
  useEffect(() => {
    if (featureId.current === openFeature) return;
    featureId.current = openFeature;
    wake.current();
  }, [openFeature]);

  useEffect(() => {
    let stopped = false;
    let suspended = false;
    let timer: number | undefined;
    let pending: AbortController | null = null;
    let attempted = false;
    let failures = 0;
    let last = 0;
    let wakeAfter = false;
    let epoch = 0;
    function schedule(ms: number) {
      window.clearTimeout(timer);
      if (!stopped && !suspended && !document.hidden) timer = window.setTimeout(tick, ms);
    }
    async function tick() {
      if (stopped || suspended || document.hidden || pending) return;
      const controller = new AbortController();
      const currentEpoch = epoch;
      pending = controller;
      attempted = true;
      last = performance.now();
      const timeout = window.setTimeout(() => controller.abort(), 4000);
      try {
        const response = await exchangePresence(projectId, tab, cursor.current, featureId.current, false, controller.signal);
        if (stopped || currentEpoch !== epoch) return;
        if (!Array.isArray(response.peers) || !Number.isInteger(response.version)) throw new Error("Invalid presence response");
        failures = 0;
        setConnected(true);
        setPeers(response.peers);
        await pull(response.version);
      } catch (error) {
        if (stopped || currentEpoch !== epoch) return;
        failures++;
        setConnected(false);
        setPeers([]);
        if (error instanceof ProjectApiError && error.status === 401) suspended = true;
      } finally {
        window.clearTimeout(timeout);
        if (pending === controller) pending = null;
        if (!stopped && currentEpoch === epoch) {
          schedule(failures ? Math.min(10_000, failures * 1800) : wakeAfter ? 250 : 900);
          wakeAfter = false;
        } else if (!stopped && !suspended && !document.hidden) schedule(0);
      }
    }
    wake.current = () => {
      if (!attempted) return;
      if (pending) wakeAfter = true;
      else if (!failures) schedule(Math.max(0, 250 - (performance.now() - last)));
    };
    function leave() {
      epoch++;
      cursor.current = null;
      window.clearTimeout(timer);
      pending?.abort();
      if (attempted) void exchangePresence(projectId, tab, null, null, true).catch(() => {});
    }
    function onVisibility() {
      if (document.hidden) {
        leave();
        setPeers([]);
        setConnected(false);
      } else schedule(0);
    }
    function pageShow(event: PageTransitionEvent) { if (event.persisted) schedule(0); }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", pageShow);
    schedule(1500);
    return () => {
      stopped = true;
      wake.current = () => {};
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", pageShow);
      leave();
    };
  }, [projectId, tab, pull]);

  return { peers, connected, setCursor };
}
