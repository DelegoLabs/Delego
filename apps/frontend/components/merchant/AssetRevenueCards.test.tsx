import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AssetRevenueCards } from "./AssetRevenueCards";

const breakdown = {
  assetCode: "USDC",
  symbol: "USDC",
  settledVolumeStroops: "25000000",
  pendingEscrowVolumeStroops: "50000000",
  refundedVolumeStroops: "0",
  fiatEquivalentUsd: 2.5,
};

describe("AssetRevenueCards", () => {
  it("selects an asset with keyboard controls and exposes its pressed state", () => {
    const onSelectAsset = vi.fn();
    render(
      <AssetRevenueCards
        breakdowns={[breakdown]}
        selectedAsset={null}
        onSelectAsset={onSelectAsset}
      />
    );
    const card = screen.getByRole("button", { name: "Filter payouts by USDC" });

    expect(card).toHaveAttribute("aria-pressed", "false");
    fireEvent.keyDown(card, { key: "Enter" });

    expect(onSelectAsset).toHaveBeenCalledWith("USDC");
  });
});
