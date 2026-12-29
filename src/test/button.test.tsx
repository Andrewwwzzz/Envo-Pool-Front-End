import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch, onSavingChange } from "@/lib/api";

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => { resolve = r; });
  return { promise, resolve };
};

describe("Button busy state", () => {
  it("an async onClick shows a spinner and ignores taps until it finishes", async () => {
    const d = deferred();
    const onClick = vi.fn(() => d.promise);
    render(<Button onClick={onClick}>Save</Button>);
    const btn = screen.getByRole("button", { name: "Save" });

    fireEvent.click(btn);
    fireEvent.click(btn); // double tap
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    expect(btn.querySelector(".animate-spin")).not.toBeNull();

    await act(async () => { d.resolve(); await d.promise; });
    expect(btn).not.toBeDisabled();
    expect(btn).not.toHaveAttribute("aria-busy");
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("a failed async onClick frees the button again", async () => {
    let reject!: () => void;
    const p = new Promise<void>((_, r) => { reject = r; });
    render(<Button onClick={() => p}>Pay</Button>);
    const btn = screen.getByRole("button", { name: "Pay" });
    fireEvent.click(btn);
    expect(btn).toBeDisabled();
    await act(async () => { reject(); await p.catch(() => {}); });
    expect(btn).not.toBeDisabled();
  });

  it("loading={true} disables it with a spinner; a normal onClick still works every tap", () => {
    const { rerender } = render(<Button loading>Place order</Button>);
    expect(screen.getByRole("button")).toBeDisabled();
    expect(screen.getByRole("button").querySelector(".animate-spin")).not.toBeNull();

    const onClick = vi.fn();
    rerender(<Button onClick={onClick}>+1</Button>);
    fireEvent.click(screen.getByRole("button"));
    fireEvent.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(2); // quantity buttons etc. aren't slowed down
  });

  it("doesn't add a second spinner when the button draws its own", () => {
    render(<Button loading><Loader2 className="h-4 w-4 animate-spin" /> Saving…</Button>);
    expect(screen.getByRole("button").querySelectorAll(".animate-spin")).toHaveLength(1);
  });
});

describe("saving counter (top progress bar)", () => {
  it("counts saves while they wait on the server, not page loads", async () => {
    const seen: number[] = [];
    const stop = onSavingChange((n) => seen.push(n));
    const d = deferred();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => { await d.promise; return new Response("{}"); });
    const save = apiFetch("/api/x", { method: "POST" });
    const load = apiFetch("/api/y");
    expect(seen.at(-1)).toBe(1);
    d.resolve();
    await Promise.all([save, load]);
    expect(seen.at(-1)).toBe(0);
    expect(seen.filter((n) => n > 1)).toHaveLength(0); // the GET never counted
    stop();
    fetchMock.mockRestore();
  });
});
