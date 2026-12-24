"use client";

import { InventorySettings } from "../../../components/merchant/InventorySettings";
import { StorefrontPreviewCard } from "../../../components/merchant/StorefrontPreviewCard";
import { useWallet } from "../../../hooks/useWallet";

export default function MerchantSettingsPage() {
  const { address } = useWallet();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", maxWidth: "64rem" }}>
      <header>
        <h1 style={{ margin: 0 }}>Merchant Settings</h1>
        <p style={{ margin: "0.25rem 0 0", color: "#6b7280", fontSize: "0.875rem" }}>
          Manage your storefront, inventory thresholds and automated supplier ERP hooks.
        </p>
      </header>

      <StorefrontPreviewCard merchantId={address ?? undefined} />

      <InventorySettings />
    </div>
  );
}
