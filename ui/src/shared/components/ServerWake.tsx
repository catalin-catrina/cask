import { cn } from "cn";
import Container from "../layout/Container";
import { Alert, Button, RefreshIcon, Spinner } from "../ui";
import { formatElapsed, useServerWake, type WakePhase } from "../hooks/useServerWake";

// Designs 10a–10e: what visitors see while the free API instance boots.
//
// Wrap a layout's <Outlet /> in <ServerWakeGate>. It shows:
// - the full waking block in place of the page, while the page has no data yet
// - a slim banner above the page, when the page has data and an action is slow
//
// The page stays MOUNTED while the block covers it (hidden, not removed).
// Unmounting it would drop its queries' observers and start them over when
// the block goes away; hidden, they just keep waiting for the server.

const COPY: Record<Exclude<WakePhase, "hidden">, { title: string; lines: string[] }> = {
  waking: {
    title: "Waking the server",
    lines: ["CASK runs on a free server that naps when nobody's around. It's waking up — usually under a minute."],
  },
  still: {
    title: "Still waking up",
    lines: ["Almost there — the database is warming up too.", "This page will load by itself."],
  },
  slow: {
    title: "This is taking longer than usual",
    lines: ["The server normally wakes in under a minute.", "It may still get there. You can keep waiting, or try again."],
  },
  failed: {
    title: "Couldn't reach the server",
    lines: ["CASK is a demo on a free server, and this request didn't get through.", "Check your connection, then try again."],
  },
};

const RENDER_STATUS_URL = "https://status.render.com";

function ServerWakeGate({ children }: { children: React.ReactNode }) {
  const { phase, mode, elapsedMs } = useServerWake();
  const full = phase !== "hidden" && mode === "full";
  const banner = phase !== "hidden" && mode === "banner";

  return (
    <>
      {banner && <WakeBanner />}
      {full && <WakePanel phase={phase} elapsedMs={elapsedMs} />}
      <div hidden={full}>
        {children}
      </div>
    </>
  );
}

/** 10e: one line under the header. Its own live region. */
function WakeBanner() {
  return (
    <div role="status" aria-live="polite" className="border-b border-border bg-surface-2">
      <Container className="flex min-h-11 items-center gap-3 py-2 text-sm lg:min-h-10">
        <Spinner className="text-accent motion-reduce:animate-none" />
        <span>Waking the server — this can take up to a minute</span>
      </Container>
    </div>
  );
}

/** 10a–10d: replaces the page, centred. */
function WakePanel({ phase, elapsedMs }: { phase: Exclude<WakePhase, "hidden">; elapsedMs: number }) {
  const { title, lines } = COPY[phase];
  const failed = phase === "failed";
  const hasActions = phase === "slow" || failed;

  // "Try again" reloads the page rather than refetching queries: the "who am I"
  // check on load isn't a query, and a reload re-runs it along with everything else.
  const retry = () => window.location.reload();

  return (
    <div
      aria-busy={!hasActions}
      className="flex min-h-155 items-center justify-center px-4 pb-16 pt-14 lg:min-h-170 lg:px-20 lg:py-24"
    >
      <div className="flex w-full max-w-130 animate-wake-in flex-col items-center gap-6 text-center motion-reduce:animate-none">
        <BottleArt live={!failed} />

        {/* Heading + copy: read out once per state change (10a → 10b → 10c) */}
        <div role="status" aria-live="polite" className="flex flex-col gap-2">
          <h1 className="text-[30px] leading-9 lg:text-4xl">{title}</h1>
          {lines.map((line) => (
            <p key={line} className="mx-auto max-w-[44ch] text-muted">
              {line}
            </p>
          ))}
        </div>

        {/* Counter: role=timer, never announced on its own */}
        {!failed && (
          <p
            role="timer"
            aria-live="off"
            className="inline-flex h-7 items-center rounded-full border border-border px-3 text-sm tabular-nums text-muted"
          >
            <span className="sr-only">Waited </span>
            {formatElapsed(elapsedMs)}
          </p>
        )}

        {failed && (
          <Alert title="No response from the server" className="w-full text-left">
            The request ended with a network error before the server answered.
          </Alert>
        )}

        {hasActions && (
          <div className="flex w-full flex-col items-center justify-center gap-4 sm:w-auto sm:flex-row">
            <Button onClick={retry} className="w-full sm:w-auto">
              <RefreshIcon className="size-4" />
              Try again
            </Button>
            {phase === "slow" && (
              <a
                href={RENDER_STATUS_URL}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-semibold underline underline-offset-3"
              >
                Check server status
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** A bottle whose liquid rises and falls; empty and still once we gave up. Decoration. */
function BottleArt({ live }: { live: boolean }) {
  return (
    <div aria-hidden="true" className="flex size-32 items-center justify-center rounded-full bg-surface-2 lg:size-40">
      <svg viewBox="0 0 96 128" fill="none" className="h-24 w-18 lg:h-32 lg:w-24">
        <rect x="41" y="3" width="14" height="9" rx="2" className="fill-border" />
        <path
          d="M42 12h12v20c0 6 18 10 18 22v62a8 8 0 0 1-8 8H32a8 8 0 0 1-8-8V54c0-12 18-16 18-22z"
          strokeWidth="2.5"
          strokeLinejoin="round"
          className="fill-surface stroke-border"
        />
        <rect
          x="28"
          y="58"
          width="40"
          height="62"
          rx="4"
          className={cn(
            "fill-accent origin-bottom [transform-box:fill-box]",
            live
              ? "animate-wake-fill motion-reduce:animate-none motion-reduce:[transform:scaleY(0.5)]"
              : "[transform:scaleY(0)]",
          )}
        />
      </svg>
    </div>
  );
}

export default ServerWakeGate;
