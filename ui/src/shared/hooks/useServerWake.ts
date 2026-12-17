import { useEffect, useState } from "react";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { useAuthContext } from "../context/auth/AuthContext";
import { useServerWakeStore } from "../stores/serverWakeStore";

// Design 10a–10e. Which waking state to show, from three sources:
// - the server-wake store: is a request waiting, since when, did one fail
// - React Query: is the page still waiting for its FIRST data (full screen)
//   or does it already show data and only an action is slow (banner)
// - auth: the "who am I" call on load isn't a query, so it counts separately

export type WakePhase = "hidden" | "waking" | "still" | "slow" | "failed";

const SHOW_AFTER_MS = 2_000; // fast loads never flash the screen
const STILL_AFTER_MS = 20_000;
const SLOW_AFTER_MS = 60_000;

export function useServerWake() {
  const since = useServerWakeStore((s) => s.since);
  const inFlightCount = useServerWakeStore((s) => s.inFlight.size);
  const unreachableAt = useServerWakeStore((s) => s.unreachableAt);
  const { isInitializing } = useAuthContext();
  const qc = useQueryClient();

  // Queries still fetching, including ones waiting between retries
  const fetching = useIsFetching();
  // ...and the ones among them that have nothing to show yet
  const fetchingFirstData = useIsFetching({ predicate: (q) => q.state.data === undefined });

  // A clock that ticks once a second, only during an episode. It lives in
  // state (not Date.now() during render) so renders stay pure.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since]);

  const elapsedMs = since === null ? 0 : Math.max(0, now - since);

  // Gave up: a request died unanswered and nothing is trying any more
  const gaveUp = unreachableAt !== null && inFlightCount === 0 && fetching === 0;
  // A page with nothing on it: a query ended in an error and never had data
  const pageFailed =
    gaveUp &&
    qc.getQueryCache().findAll({ type: "active", predicate: (q) => q.state.status === "error" && q.state.data === undefined })
      .length > 0;

  const mode: "full" | "banner" = isInitializing || fetchingFirstData > 0 || pageFailed ? "full" : "banner";

  let phase: WakePhase;
  if (since === null) phase = "hidden";
  else if (gaveUp) phase = pageFailed ? "failed" : "hidden"; // the action's own error message covers the banner case
  else if (elapsedMs < SHOW_AFTER_MS) phase = "hidden";
  else if (elapsedMs < STILL_AFTER_MS) phase = "waking";
  else if (elapsedMs < SLOW_AFTER_MS) phase = "still";
  else phase = "slow";

  return { phase, mode, elapsedMs };
}

/** 12_000 → "12s", 72_000 → "1m 12s" */
export function formatElapsed(ms: number) {
  const s = Math.floor(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}
