"use client";

import { useEffect, useRef, useState } from "react";
import { useNetwork } from "../../hooks/useNetwork";
import type { NetworkId } from "../../lib/networks";
import { HelpLink } from "../help/HelpLink";
import { ConfirmDialog } from "../ConfirmDialog";

/**
 * Header control for switching between the Stellar test and public networks.
 *
 * Renders a button showing the active network (with a "live" indicator for
 * mainnet) and a dropdown to switch. Mainnet moves real funds, so it is
 * visually flagged. The choice is persisted via the NetworkProvider.
 */
export function NetworkToggle() {
  const { networkId, network, networks, setNetwork } = useNetwork();
  const [open, setOpen] = useState(false);
  const [pendingNetworkId, setPendingNetworkId] = useState<NetworkId | null>(
    null
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handleSelect(id: NetworkId) {
    const next = networks.find((item) => item.id === id);
    if (next?.isLive) {
      // The menu unmounts, so move focus back to the trigger before the
      // dialog opens — the dialog restores focus here when it closes.
      triggerRef.current?.focus();
      setOpen(false);
      setPendingNetworkId(id);
      return;
    }

    setNetwork(id);
    setOpen(false);
  }

  function handleConfirmNetwork() {
    if (pendingNetworkId) setNetwork(pendingNetworkId);
    setPendingNetworkId(null);
  }

  const networkTooltip = network.isLive
    ? "Mainnet is active. This network uses real funds — every transaction spends real XLM."
    : "Testnet is active. This network uses test funds only — no real money is moved.";

  const pillStyle: React.CSSProperties = network.isLive
    ? {
        background: "linear-gradient(135deg, #047857, #10b981)",
        borderColor: "#059669",
        color: "#ffffff",
        boxShadow: "0 0 0 2px rgba(16, 185, 129, 0.25)",
      }
    : {
        background: "linear-gradient(135deg, #0369a1, #38bdf8)",
        borderColor: "#0284c7",
        color: "#ffffff",
        boxShadow: "0 0 0 2px rgba(56, 189, 248, 0.25)",
      };

  return (
    <div className="network-toggle" ref={containerRef}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
        <button
          ref={triggerRef}
          type="button"
          className={`network-toggle-button network-pill ${network.id}${network.isLive ? " live" : ""}`}
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`Active network: ${network.label}${network.isLive ? " (real funds)" : " (test funds)"}. Change network`}
          title={networkTooltip}
          data-testid="active-network-pill"
          data-network={network.id}
          style={pillStyle}
          // Avoid a flash of the wrong value before localStorage is read.
          suppressHydrationWarning
        >
          <span
            className={`network-dot${network.isLive ? " live" : ""}`}
            aria-hidden="true"
            style={{ background: network.isLive ? "#ffffff" : "#e0f2fe" }}
          />
          <span className="network-toggle-label">{network.label}</span>
          {network.isLive && <span className="network-live-badge">LIVE</span>}
          <span
            className="network-toggle-caret"
            aria-hidden="true"
            style={{ color: "inherit" }}
          >
            ▾
          </span>
        </button>
        <HelpLink concept="network" />
      </div>

      {open && (
        <ul className="network-menu" role="listbox" aria-label="Select network">
          {networks.map((net) => {
            const isActive = net.id === networkId;
            return (
              <li key={net.id} role="none">
                <button
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  className={`network-menu-item${isActive ? " active" : ""}`}
                  onClick={() => handleSelect(net.id)}
                >
                  <span
                    className={`network-dot${net.isLive ? " live" : ""}`}
                    aria-hidden="true"
                  />
                  <span className="network-menu-item-text">
                    <span className="network-menu-item-label">{net.label}</span>
                    <span className="network-menu-item-hint">
                      {net.isLive ? "Real funds" : "Test funds only"}
                    </span>
                  </span>
                  {net.isLive && (
                    <span className="network-live-badge">LIVE</span>
                  )}
                  {isActive && (
                    <span className="network-menu-check" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        isOpen={pendingNetworkId !== null}
        title="Switch to Mainnet?"
        description="This network uses real funds. Only continue if you intend to submit live Stellar transactions."
        confirmLabel="Switch to Mainnet"
        cancelLabel="Stay on testnet"
        onConfirm={handleConfirmNetwork}
        onCancel={() => setPendingNetworkId(null)}
      />
    </div>
  );
}
