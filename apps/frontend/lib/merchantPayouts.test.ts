import { describe, expect, it } from "vitest";
import { computeAssetRevenueBreakdowns } from "./merchantPayouts";

describe("computeAssetRevenueBreakdowns", () => {
  it("includes funded USDC orders in pending escrow without changing XLM totals", () => {
    const breakdowns = computeAssetRevenueBreakdowns(
      [
        {
          id: "xlm-payout",
          escrowId: "xlm-escrow",
          amountStroops: "10000000",
          feeStroops: "100000",
          currency: "XLM",
          transactionHash: "hash",
          ledgerClosedAt: "2026-12-22",
        },
      ],
      [{ amount: "25000000", token: "USDC", status: "funded" }]
    );

    expect(breakdowns.find((asset) => asset.assetCode === "XLM")).toMatchObject(
      {
        settledVolumeStroops: "9900000",
        pendingEscrowVolumeStroops: "0",
      }
    );
    expect(
      breakdowns.find((asset) => asset.assetCode === "USDC")
    ).toMatchObject({
      settledVolumeStroops: "0",
      pendingEscrowVolumeStroops: "25000000",
    });
  });
});
