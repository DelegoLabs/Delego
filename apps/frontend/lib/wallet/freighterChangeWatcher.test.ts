import { describe, expect, it, vi } from "vitest";
import { startWatchWalletChanges } from "./freighterChangeWatcher";

describe("startWatchWalletChanges", () => {
  it("instantiates the WatchWalletChanges class, watches and stops it", () => {
    const watch = vi.fn();
    const stop = vi.fn();
    class MockWatchWalletChanges {
      watch = watch;
      stop = stop;
    }
    const onChange = vi.fn();

    const cleanup = startWatchWalletChanges(MockWatchWalletChanges, onChange);

    expect(watch).toHaveBeenCalledWith(onChange);
    cleanup?.();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("supports the legacy function shape returning an unsubscribe handler", () => {
    const unsubscribe = vi.fn();
    const legacyWatch = vi.fn(() => unsubscribe);
    const onChange = vi.fn();

    const cleanup = startWatchWalletChanges(legacyWatch, onChange);

    expect(legacyWatch).toHaveBeenCalledWith(onChange);
    cleanup?.();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("supports listeners that expose a remove() handle", () => {
    const remove = vi.fn();
    const legacyWatch = vi.fn(() => ({ remove }));

    const cleanup = startWatchWalletChanges(legacyWatch, vi.fn());
    cleanup?.();

    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("returns undefined when registration fails or is unavailable", () => {
    class BrokenWalletWatcher {
      watch = vi.fn(() => {
        throw new Error("extension unavailable");
      });
      stop = vi.fn();
    }

    expect(startWatchWalletChanges(undefined, vi.fn())).toBeUndefined();
    expect(
      startWatchWalletChanges(BrokenWalletWatcher, vi.fn())
    ).toBeUndefined();
  });
});
