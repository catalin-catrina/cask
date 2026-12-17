import { Fragment } from "react";
import { Link } from "react-router-dom";
import { cn } from "cn";
import { CheckIcon, focusRing, touchTarget } from "../../../shared/ui";

// A step with `to` is a link once it's done (you can go back to it). Only
// "Cart" has one: going back to "Shipping" from Payment isn't possible,
// because creating the order moves the cart's items into it. That's also why
// the Payment page shows no stepper at all.
const STEPS: { label: string; to?: string }[] = [{ label: "Cart", to: "/cart" }, { label: "Shipping" }, { label: "Payment" }];

// Design 5a: Cart → Shipping → Payment. On mobile only the current step's
// name shows, the others are just their circles.
function CheckoutStepper({ current }: { current: 1 | 2 | 3 }) {
  return (
    <nav aria-label="Checkout progress" className="pb-2 pt-6">
      <ol className="flex items-center gap-3 text-sm">
        {STEPS.map(({ label, to }, i) => {
          const n = i + 1;
          const done = n < current;
          const isCurrent = n === current;
          const content = (
            <>
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-full border text-xs font-bold",
                  isCurrent && "border-accent bg-accent text-accent-fg",
                  done && "border-surface-2 bg-surface-2",
                  !isCurrent && !done && "border-input",
                )}
              >
                {done ? <CheckIcon className="size-3" /> : n}
              </span>
              <span className={cn(!isCurrent && "sr-only lg:not-sr-only")}>
                {label}
                {done && <span className="sr-only"> (done)</span>}
              </span>
            </>
          );
          return (
            <Fragment key={label}>
              {i > 0 && <li aria-hidden="true" className="h-px w-6 bg-border" />}
              <li
                aria-current={isCurrent ? "step" : undefined}
                className={cn("flex items-center gap-2", isCurrent ? "font-semibold text-fg" : done ? "text-fg" : "text-muted")}
              >
                {done && to ? (
                  // -m-1.5 p-1.5: room for the hover pill without moving the step
                  <Link
                    to={to}
                    className={cn(
                      "relative -m-1.5 flex items-center gap-2 rounded-md p-1.5 transition-colors hover:bg-surface-2",
                      focusRing,
                      touchTarget,
                    )}
                  >
                    {content}
                  </Link>
                ) : (
                  content
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

export default CheckoutStepper;
