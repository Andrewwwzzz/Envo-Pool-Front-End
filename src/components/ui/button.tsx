import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  // active:scale — the button visibly presses on every tap, before any server reply
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-[color,background-color,border-color,opacity,transform] duration-100 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-wait aria-busy:opacity-70 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3",
        lg: "h-11 rounded-md px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Shows a spinner and ignores taps while true — e.g. `loading={save.isPending}`. */
  loading?: boolean;
}

const isPromise = (v: unknown): v is Promise<unknown> => !!v && typeof (v as Promise<unknown>).then === "function";

/** True when the button already draws its own spinner (an element with animate-spin). */
function hasOwnSpinner(node: React.ReactNode): boolean {
  let found = false;
  React.Children.forEach(node, (child) => {
    if (found || !React.isValidElement(child)) return;
    const props = child.props as { className?: unknown; children?: React.ReactNode };
    if (typeof props.className === "string" && props.className.includes("animate-spin")) found = true;
    else if (props.children) found = hasOwnSpinner(props.children);
  });
  return found;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, onClick, children, ...props }, ref) => {
    // An onClick that returns a promise (an async handler, mutateAsync, refetch) keeps the
    // button busy until it settles. The ref blocks a second tap before React re-renders.
    const [waiting, setWaiting] = React.useState(false);
    const inFlight = React.useRef(false);
    const mounted = React.useRef(true);
    React.useEffect(() => () => { mounted.current = false; }, []);
    const busy = loading || waiting;

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (busy || inFlight.current) { e.preventDefault(); return; }
      const result: unknown = onClick?.(e);
      if (isPromise(result)) {
        inFlight.current = true;
        setWaiting(true);
        result.catch(() => {}).finally(() => {
          inFlight.current = false;
          if (mounted.current) setWaiting(false);
        });
      }
    };

    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={asChild ? disabled : disabled || busy}
        aria-busy={busy || undefined}
        onClick={onClick ? handleClick : undefined}
        {...props}
      >
        {asChild ? children : (
          <>
            {busy && !hasOwnSpinner(children) && <Loader2 className="animate-spin" aria-hidden="true" />}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
