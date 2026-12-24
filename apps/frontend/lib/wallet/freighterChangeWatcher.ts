/**
 * Starts Freighter wallet-change notifications across the SDK's two shapes.
 *
 * `@stellar/freighter-api` v6 exports `WatchWalletChanges` as a class:
 * `new WatchWalletChanges().watch(cb)`, with `.stop()` for cleanup. Older
 * builds and test doubles may expose a plain function that returns an
 * unsubscribe handler, so both forms are supported here.
 */

type WalletWatcher = {
  watch: (cb: (state: unknown) => void) => unknown;
  stop?: () => void;
};

type WatchWalletChangesConstructor = new () => WalletWatcher;
type DirectWatchWalletChanges = (cb: () => void) => unknown;

function asCleanup(registration: unknown): (() => void) | undefined {
  if (typeof registration === "function") {
    return registration as () => void;
  }
  if (
    registration &&
    typeof (registration as { remove?: () => void }).remove === "function"
  ) {
    const removable = registration as { remove: () => void };
    return () => removable.remove();
  }
  return undefined;
}

function startClassWatcher(
  WatchWalletChanges: WatchWalletChangesConstructor,
  onChange: () => void
): (() => void) | undefined {
  let watcher: WalletWatcher;
  try {
    watcher = new WatchWalletChanges();
  } catch {
    return undefined;
  }
  if (typeof watcher.watch !== "function") return undefined;

  try {
    watcher.watch(onChange);
  } catch {
    return undefined;
  }
  return () => {
    watcher.stop?.();
  };
}

export function startWatchWalletChanges(
  WatchWalletChanges: unknown,
  onChange: () => void
): (() => void) | undefined {
  if (typeof WatchWalletChanges !== "function") return undefined;

  const source = Function.prototype.toString.call(WatchWalletChanges);
  const looksLikeClass =
    /^\s*class\b/.test(source) ||
    typeof (WatchWalletChanges as { prototype?: { watch?: unknown } }).prototype
      ?.watch === "function";

  if (looksLikeClass) {
    return startClassWatcher(
      WatchWalletChanges as WatchWalletChangesConstructor,
      onChange
    );
  }

  try {
    const direct = (WatchWalletChanges as DirectWatchWalletChanges)(onChange);
    const cleanup = asCleanup(direct);
    if (cleanup) return cleanup;
    if (direct && typeof (direct as { watch?: unknown }).watch === "function") {
      const watcher = direct as WalletWatcher;
      try {
        watcher.watch(onChange);
      } catch {
        return undefined;
      }
      return () => {
        watcher.stop?.();
      };
    }
  } catch {
    // A class constructor called without `new` throws; retry with `new`.
    return startClassWatcher(
      WatchWalletChanges as WatchWalletChangesConstructor,
      onChange
    );
  }

  return undefined;
}
