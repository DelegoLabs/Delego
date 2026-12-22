"use client";

import { useState } from "react";
import { Card } from "@delegolabs/ui";
import { AssetRevenueCards } from "../../../components/merchant/AssetRevenueCards";
import { LowStockBanner } from "../../../components/merchant/InventoryAlerts";
import { PayoutHistoryTable } from "../../../components/PayoutHistoryTable";
import { RevenueAreaChart } from "../../../components/merchant/RevenueAreaChart";
import { useMerchantCatalog } from "../../../hooks/useMerchantCatalog";
import { useMerchantEscrowOrders } from "../../../hooks/useMerchantEscrowOrders";
import { useMerchantPayouts } from "../../../hooks/useMerchantPayouts";
import { useNetwork } from "../../../hooks/useNetwork";
import {
  computeAssetRevenueBreakdowns,
  normalizeAssetCode,
  stroopsToDisplay,
} from "../../../lib/merchantPayouts";
import { computePayoutProjectionsByAsset } from "../../../lib/merchantEscrowOrders";

export default function MerchantPayoutsPage() {
  const { payouts, loading, error } = useMerchantPayouts();
  const { products } = useMerchantCatalog(0);
  const {
    orders,
    loading: ordersLoading,
    error: ordersError,
  } = useMerchantEscrowOrders();
  const { network } = useNetwork();
  const [selectedAsset, setSelectedAsset] = useState<string | null>(null);

  const fundedEscrows = orders
    .filter((order) => order.status !== "released")
    .map((order) => ({
      amount: order.amountStroops,
      token: order.currency,
      status: "funded" as const,
    }));
  const assetBreakdowns = computeAssetRevenueBreakdowns(payouts, fundedEscrows);
  const projectionsByAsset = computePayoutProjectionsByAsset(orders);
  const filteredPayouts = selectedAsset
    ? payouts.filter(
        (payout) =>
          normalizeAssetCode(payout.assetCode ?? payout.currency) ===
          selectedAsset
      )
    : payouts;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <h1>Payouts</h1>

      <LowStockBanner products={products} />

      <AssetRevenueCards
        breakdowns={assetBreakdowns}
        selectedAsset={selectedAsset}
        onSelectAsset={setSelectedAsset}
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "1rem",
        }}
      >
        {assetBreakdowns.map((asset) => (
          <Card
            key={`settled-${asset.assetCode}`}
            title={`${asset.symbol} net earnings`}
            ariaLabel={`${asset.symbol} net earnings`}
          >
            <p style={{ fontSize: "1.5rem", fontWeight: 700, margin: 0 }}>
              {stroopsToDisplay(asset.settledVolumeStroops)} {asset.symbol}
            </p>
            <p style={{ fontSize: "0.75rem", color: "#6b7280", margin: 0 }}>
              Net of fees from settled payouts in {asset.symbol}.
            </p>
          </Card>
        ))}

        {ordersLoading ? (
          <p role="status" style={{ color: "#6b7280" }}>
            Loading projected payouts…
          </p>
        ) : ordersError && orders.length === 0 ? (
          <p role="alert" style={{ color: "#dc2626" }}>
            Unable to load projected payouts: {ordersError}
          </p>
        ) : (
          <>
            {ordersError && orders.length > 0 && (
              <p role="status" style={{ color: "#92400e" }}>
                Could not refresh orders. Showing projections from the
                previously loaded data.
              </p>
            )}
            {Array.from(projectionsByAsset, ([assetCode, projection]) => (
              <Card
                key={`projected-${assetCode}`}
                title={`${assetCode} projected net payouts`}
                ariaLabel={`${assetCode} projected net payouts`}
              >
                <p
                  style={{ fontSize: "1.5rem", fontWeight: 700, margin: 0 }}
                  title="Estimated net after platform fees"
                >
                  {stroopsToDisplay(projection.projectedNetPayout)} {assetCode}
                </p>
                <p style={{ fontSize: "0.75rem", color: "#6b7280", margin: 0 }}>
                  Gross: {stroopsToDisplay(projection.pendingGrossStroops)}{" "}
                  {assetCode}
                  {" · "}
                  Fees: {stroopsToDisplay(
                    projection.estimatedPlatformFees
                  )}{" "}
                  {assetCode}
                </p>
              </Card>
            ))}
            {!ordersError && projectionsByAsset.size === 0 && (
              <p style={{ color: "#6b7280" }}>
                No active escrow payout projections.
              </p>
            )}
          </>
        )}
      </div>

      <RevenueAreaChart payouts={filteredPayouts} />

      {error && (
        <div role="alert" style={{ color: "#dc2626", fontSize: "0.8125rem" }}>
          {error}
        </div>
      )}

      {loading ? (
        <p style={{ color: "#6b7280" }}>Loading payout history…</p>
      ) : (
        <div>
          {selectedAsset && (
            <p
              style={{
                fontSize: "0.8125rem",
                color: "#4b5563",
                margin: "0 0 0.5rem 0",
              }}
            >
              Showing ledger history filtered for{" "}
              <strong>{selectedAsset}</strong>.
            </p>
          )}
          <PayoutHistoryTable
            payouts={filteredPayouts}
            networkId={network.id}
          />
        </div>
      )}
    </div>
  );
}
