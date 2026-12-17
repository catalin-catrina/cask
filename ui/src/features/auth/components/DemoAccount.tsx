import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { Alert, BottleIcon, Button, CheckIcon, CopyIcon, focusRing, touchTarget } from "../../../shared/ui";
import { useAuth } from "../hooks/useAuth";

// A shared account so visitors (recruiters, reviewers) can try the signed-in
// parts of CASK without registering. The API refuses to edit or delete it.
const DEMO_ACCOUNT = { email: "bob@example.com", password: "password123" } as const;

// Shown at the top of the login and register cards: the credentials (with
// copy buttons) and a one-click sign-in.
function DemoAccount() {
  // Its own useAuth: the demo button gets its own loading and error state,
  // separate from the form below it.
  const { handleLogin, loading, error } = useAuth();
  const [copied, setCopied] = useState<"email" | "password" | null>(null);

  return (
    <section
      aria-labelledby="demo-account-title"
      className="flex flex-col gap-4 rounded-lg border border-dashed border-input bg-bg p-3 sm:p-4"
    >
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-accent">
          <BottleIcon className="size-5" />
        </span>
        <div className="flex flex-col gap-0.5">
          <h2 id="demo-account-title" className="font-sans text-base font-semibold tracking-normal">
            Just looking around?
          </h2>
          <p className="text-sm text-muted">Use the demo account. No sign-up needed.</p>
        </div>
      </div>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 rounded-md border border-border bg-surface px-3 py-1 text-sm sm:gap-x-3">
        <Credential label="Email" value={DEMO_ACCOUNT.email} copied={copied === "email"} onCopied={() => setCopied("email")} />
        <Credential
          label="Password"
          value={DEMO_ACCOUNT.password}
          copied={copied === "password"}
          onCopied={() => setCopied("password")}
        />
      </dl>

      {error && <Alert title="The demo sign-in didn't work">Try again in a moment, or create your own account.</Alert>}

      <Button variant="secondary" loading={loading} className="w-full" onClick={() => handleLogin(DEMO_ACCOUNT)}>
        {loading ? "Signing in…" : "Sign in as the demo user"}
      </Button>

      <p className="text-xs text-muted">
        Everyone shares this account, so you may see other visitors' test orders. Payments run in Stripe test mode: card
        4242 4242 4242 4242, any future date, any CVC.
      </p>

      {/* Announces the copy; the icon swap alone is silent */}
      <span role="status" className="sr-only">
        {copied && `${copied === "email" ? "Email" : "Password"} copied`}
      </span>
    </section>
  );
}

function Credential({
  label,
  value,
  copied,
  onCopied,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopied: () => void;
}) {
  const [showCheck, setShowCheck] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return; // no clipboard access (old browser, insecure page): the text is still there to select
    }
    onCopied();
    setShowCheck(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShowCheck(false), 1500);
  };

  return (
    // One row per credential; subgrid keeps the columns aligned across rows
    <div className="col-span-3 grid grid-cols-subgrid items-center border-t border-border first:border-t-0">
      <dt className="py-2 text-muted">{label}</dt>
      <dd className="select-all truncate py-2 font-semibold tabular-nums">{value}</dd>
      <dd>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy ${label.toLowerCase()}`}
          className={cn(
            "relative flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-fg",
            showCheck && copied && "text-success hover:text-success",
            focusRing,
            touchTarget,
          )}
        >
          {showCheck && copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
        </button>
      </dd>
    </div>
  );
}

export default DemoAccount;
