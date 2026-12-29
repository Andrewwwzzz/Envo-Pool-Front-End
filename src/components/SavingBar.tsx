import { useEffect, useState } from "react";
import { onSavingChange } from "@/lib/api";

// A thin bar across the top of the screen while any save is waiting on the server
// (see apiFetch), so a tap never looks like it did nothing on a slow connection.
// Shown after 150 ms, so instant saves don't flicker.
export function SavingBar() {
  const [active, setActive] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = onSavingChange((n) => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (n > 0) timer = setTimeout(() => setActive(true), 150);
      else setActive(false);
    });
    return () => { stop(); if (timer) clearTimeout(timer); };
  }, []);
  if (!active) return null;
  return (
    <div role="progressbar" aria-label="Saving" className="fixed inset-x-0 top-0 z-[200] h-1 overflow-hidden bg-accent/20 pointer-events-none">
      <div className="saving-bar h-full w-1/3 bg-accent" />
    </div>
  );
}
