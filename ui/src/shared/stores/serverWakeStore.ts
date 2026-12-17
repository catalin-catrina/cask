import { create } from "zustand";
import { isAxiosError } from "axios";

// Tracks whether the API is answering. The API runs on a free Render instance
// that sleeps after 15 idle minutes, and the first request after that waits
// 30–60s while it boots. The axios interceptors in shared/services/api.ts feed
// this store; useServerWake turns it into what the screen shows.
//
// An "episode" starts with the first request sent while the server hasn't
// proved it's awake, and ends the moment the server answers anything at all
// (even a 401 or 404: an answer means it's up). Failed attempts and retries
// don't end it, so the elapsed time keeps counting across React Query retries.

type ServerWakeState = {
  /** Requests sent and not answered yet, by id → when they were sent. */
  inFlight: Map<number, number>;
  /** When the current episode started; null = the server is answering. */
  since: number | null;
  /** When the last request died with no answer (network error, 502–504). */
  unreachableAt: number | null;
  requestStarted: (id: number) => void;
  requestEnded: (id: number, outcome: "answered" | "unreachable" | "cancelled") => void;
};

const NEW_EPISODE_AFTER_MS = 35_000;

export const useServerWakeStore = create<ServerWakeState>((set, get) => ({
  inFlight: new Map(),
  since: null,
  unreachableAt: null,

  requestStarted: (id) => {
    const now = Date.now();
    const { inFlight: before, since, unreachableAt } = get();
    const inFlight = new Map(before).set(id, now);
    // A request long after the last failure is a fresh attempt, not a retry
    // (React Query waits at most 30s between retries), so start a new episode.
    const fresh = before.size === 0 && unreachableAt !== null && now - unreachableAt > NEW_EPISODE_AFTER_MS;
    if (fresh) set({ inFlight, since: now, unreachableAt: null });
    else set({ inFlight, since: since ?? now });
  },

  requestEnded: (id, outcome) => {
    const inFlight = new Map(get().inFlight);
    inFlight.delete(id);

    if (outcome === "answered") {
      set({ inFlight, since: null, unreachableAt: null });
      return;
    }
    if (outcome === "unreachable") {
      set({ inFlight, unreachableAt: Date.now() });
      return;
    }
    // cancelled: if nothing else is waiting and nothing failed, the episode is over
    const over = inFlight.size === 0 && get().unreachableAt === null;
    set({ inFlight, since: over ? null : get().since });
  },
}));

/** No answer at all, or the proxy in front of the API saying it's not there. */
export function isServerUnreachable(error: unknown): boolean {
  if (!isAxiosError(error)) return false;
  if (error.code === "ERR_CANCELED") return false;
  const status = error.response?.status;
  return status === undefined || status === 502 || status === 503 || status === 504;
}
